/* ============================================================================
 * Rawabi Notes — AI usage quotas (server side only)
 * ----------------------------------------------------------------------------
 * The AI endpoint is public (no accounts), so usage is capped per UTC day:
 *
 *   - requests per visitor (hashed IP) per day
 *   - requests for the whole site per day
 *   - a site-wide daily usage budget in "input-equivalent tokens": input tokens
 *     + 5 × output tokens (Anthropic prices output at 5× input for Haiku, Sonnet
 *     and Opus), measured from each response's real usage
 *   - a per-visitor burst limit (requests per minute, per instance)
 *
 * Two storage backends:
 *   blobs   Netlify Blobs, strong consistency, atomic compare-and-swap writes
 *           (onlyIfMatch / onlyIfNew ETags). Shared by every function instance
 *           and survives cold starts. Used automatically on Netlify.
 *   memory  In-process Maps: local development, or the fallback when Blobs
 *           fails. Per instance and reset on restart — best effort only.
 *
 * Visitor IPs are never stored: keys hold a SHA-256 hash of the IP salted with
 * the day, so counters cannot be linked back to an address or across days.
 * ========================================================================== */
import { createHash } from 'node:crypto';

const today = () => new Date().toISOString().slice(0, 10);
const hashIp = (ip, day) => createHash('sha256').update(day + '|' + (ip || 'anonymous')).digest('hex').slice(0, 32);
const secondsToMidnightUtc = () => { const n = new Date(); return Math.max(60, Math.ceil((Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() + 1) - n) / 1000)); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------ backends --------------------------------- */
export function memoryBackend() {
  const map = new Map();
  const prune = () => { if (map.size > 50000) { const d = today(); for (const k of map.keys()) if (!k.startsWith(d)) map.delete(k); } };
  return {
    kind: 'memory',
    async get(key) { return map.get(key) || 0; },
    // Adds `by` unless that would pass `limit` (pass Infinity for no limit).
    async incr(key, limit, by = 1) {
      const cur = map.get(key) || 0;
      if (cur + by > limit) return { ok: false, count: cur };
      map.set(key, cur + by); prune();
      return { ok: true, count: cur + by };
    },
    async decr(key, by = 1) { const cur = map.get(key) || 0; map.set(key, Math.max(0, cur - by)); },
  };
}

/**
 * Store adapter with the @netlify/blobs Store surface we use:
 *   getWithMetadata(key, { type: 'json', consistency }) → { data, etag } | null
 *   setJSON(key, value, { onlyIfMatch | onlyIfNew }) → { modified, etag }
 * Every change is read-modify-write with an ETag condition and retried on
 * conflict, so concurrent requests on any instance never lose or double counts.
 */
export function casBackend(store, { retries = 12, log = console } = {}) {
  const read = (key) => store.getWithMetadata(key, { type: 'json', consistency: 'strong' });
  let atomic = true;            // false once the store returns an entry without an ETag
  async function update(key, fn) {
    for (let attempt = 0; attempt < retries; attempt++) {
      const entry = await read(key);
      const cur = entry && Number.isFinite(entry.data?.n) ? entry.data.n : 0;
      const next = fn(cur);
      if (next == null) return { ok: false, count: cur };
      let cond;
      if (!entry) cond = { onlyIfNew: true };
      else if (entry.etag) cond = { onlyIfMatch: entry.etag };
      else {
        // Netlify Blobs returns ETags; the local `netlify dev` sandbox does not.
        // Without one a compare-and-swap is impossible, so write unconditionally
        // (best effort: simultaneous requests may lose a count) and say so.
        if (atomic) { atomic = false; log.error('[ai] quota store returned no ETag; daily counters are not atomic on this store.'); }
        cond = {};
      }
      const res = await store.setJSON(key, { n: next }, cond);
      if (!res || res.modified !== false) return { ok: true, count: next };
      await sleep(5 + Math.random() * 20 * (attempt + 1));      // conflict: back off with jitter
    }
    throw new Error('quota: too much write contention');
  }
  return {
    kind: 'blobs',
    get atomic() { return atomic; },
    // One-time check that the store returns ETags (needed for atomic counters).
    async probe() {
      try {
        await store.setJSON('probe', { at: Date.now() });
        const e = await read('probe');
        if (e && !e.etag && atomic) { atomic = false; log.error('[ai] quota store returned no ETag; daily counters are not atomic on this store.'); }
      } catch (_) {}
      return atomic;
    },
    async get(key) { const e = await read(key); return e && Number.isFinite(e.data?.n) ? e.data.n : 0; },
    incr: (key, limit, by = 1) => update(key, (cur) => (cur + by > limit ? null : cur + by)),
    async decr(key, by = 1) { await update(key, (cur) => (cur > 0 ? Math.max(0, cur - by) : null)); },
  };
}

async function netlifyBlobsBackend(log) {
  // Same detection as @netlify/blobs itself (global, Netlify.env, then process.env).
  const hasContext = globalThis.netlifyBlobsContext || globalThis.Netlify?.env?.get?.('NETLIFY_BLOBS_CONTEXT') || process.env.NETLIFY_BLOBS_CONTEXT;
  if (!hasContext) return null;
  const { getStore } = await import('@netlify/blobs');
  return casBackend(getStore({ name: 'rawabi-ai-quota', consistency: 'strong' }), { log });
}

/* ------------------------------- quotas ---------------------------------- */
const MSG = {
  ip: "You have reached today's AI request limit. Please try again tomorrow — your notes still work normally.",
  site: 'The AI assistant has reached its daily usage limit. Please try again tomorrow — your notes still work normally.',
};

/**
 * createQuota({ perMinute, perIpDaily, globalDaily, dailyBudget, backend, log })
 *   check(ip)        → null when allowed, else { status, code, message, retryAfter }
 *   refund(ip)       give back a request that failed before Claude produced anything
 *   spend(units)     record usage (input-equivalent tokens) after a response
 *   kind()           'blobs' | 'memory'
 */
export function createQuota({ perMinute, perIpDaily, globalDaily, dailyBudget = Infinity, backend = 'auto', log = console }) {
  const minute = new Map();      // ip -> timestamps (burst limit, per instance)
  const memory = memoryBackend();
  let probed = false;
  let durable = typeof backend === 'object' ? backend : null;
  let resolved = typeof backend === 'object' || backend === 'memory';

  async function store() {
    if (!resolved) {
      resolved = true;
      try { durable = await netlifyBlobsBackend(log); }
      catch (e) { log.error('[ai] Netlify Blobs unavailable, using in-memory quotas:', e && e.message); }
      if (!durable && backend === 'blobs') log.error('[ai] AI_QUOTA_STORE=blobs but no Netlify Blobs context; using in-memory quotas.');
    }
    return durable || memory;
  }

  function burst(ip) {
    const now = Date.now(), from = now - 60_000;
    const list = (minute.get(ip) || []).filter((t) => t > from);
    if (list.length >= perMinute) {
      minute.set(ip, list);
      const wait = Math.max(1, Math.ceil((list[0] + 60_000 - now) / 1000));
      return { status: 429, code: 'rate_limited', message: `Too many AI requests. Please wait ${wait}s and try again.`, retryAfter: wait };
    }
    list.push(now); minute.set(ip, list);
    if (minute.size > 5000) for (const [k, v] of minute) if (!v.length || v[v.length - 1] < from) minute.delete(k);
    return null;
  }
  const keys = (ip) => { const day = today(); return { ip: `${day}/ip/${hashIp(ip, day)}`, global: `${day}/global`, budget: `${day}/budget` }; };
  const blockedSite = () => ({ status: 503, code: 'daily_limit', message: MSG.site, retryAfter: secondsToMidnightUtc() });

  // Runs fn on the durable store; on a storage error, retries on memory counters
  // so limits still apply (never "unlimited" because storage is down).
  async function withStore(fn) {
    const s = await store();
    try { return await fn(s); }
    catch (e) {
      if (s === memory) throw e;
      log.error('[ai] quota store error, using in-memory counters for this request:', e && e.message);
      return fn(memory);
    }
  }

  return {
    async kind() { return (await store()).kind; },
    // false when the durable store cannot do atomic updates (no ETags)
    async atomic() { const s = await store(); if (s.probe && !probed) { probed = true; await s.probe(); } return s.atomic !== false; },
    async check(ip) {
      const b = burst(ip);
      if (b) return b;
      const k = keys(ip);
      return withStore(async (s) => {
        if (Number.isFinite(dailyBudget) && (await s.get(k.budget)) >= dailyBudget) return blockedSite();
        const mine = await s.incr(k.ip, perIpDaily);
        if (!mine.ok) return { status: 429, code: 'daily_limit_ip', message: MSG.ip, retryAfter: secondsToMidnightUtc() };
        let all;
        try { all = await s.incr(k.global, globalDaily); }
        catch (e) { try { await s.decr(k.ip); } catch (_) {} throw e; }
        if (!all.ok) {
          try { await s.decr(k.ip); } catch (_) {}   // don't charge the visitor for a refused request
          return blockedSite();
        }
        return null;
      });
    },
    async refund(ip) {
      const k = keys(ip);
      try { await withStore(async (s) => { await s.decr(k.ip); await s.decr(k.global); }); } catch (_) {}
    },
    async spend(units) {
      if (!Number.isFinite(dailyBudget) || !(units > 0)) return;
      const k = keys('');
      try { await withStore((s) => s.incr(k.budget, Infinity, Math.ceil(units))); }
      catch (e) { log.error('[ai] could not record usage:', e && e.message); }
    },
  };
}

export const _internals = { hashIp, today };
