/* ============================================================================
 * Rawabi Notes — AI client (RawabiAI)
 * ----------------------------------------------------------------------------
 * Talks to the app's own backend endpoint (POST /api/ai). The Anthropic API key
 * lives only on the server — nothing secret is ever present in this file.
 *
 *   RawabiAI.run({ action, text, noteTitle, messages, context, onText, onMeta, signal })
 *     action: chat | summarize | key_points | action_items | rewrite | improve
 *             | organize | title | tags
 *     → Promise<string>  (full response text; `onText(full)` fires as it streams,
 *       `onMeta({ model, fallback, stop_reason })` when it finishes). A failed or
 *       stopped request rejects with an AIError whose `partial` holds any text
 *       that had already arrived.
 *
 *   RawabiAI.notesContext(query, { currentId, stickyIds }) → which notes a chat
 *     question sends: the current note, then notes matching the question's
 *     words; the most recent notes only when nothing matches.
 *
 *   RawabiAI.status() → Promise<{ reachable, configured, model }>
 * ========================================================================== */
(function (global) {
  'use strict';

  const ENDPOINT = 'api/ai';
  // Defaults match the server; refreshed from GET /api/ai (limits) when known.
  let SERVER_CONTEXT_MAX = 60000;  // server cap on characters of notes per request
  let PER_NOTE_CAP = 40000;
  // A chat question sends only a focused slice of the workspace.
  const CONTEXT = { maxNotes: 8, maxChars: 24000, perNote: 8000, recentNotes: 5 };

  class AIError extends Error {
    constructor(message, code) { super(message); this.name = 'AIError'; this.code = code || 'error'; }
  }

  const tr = (k, v) => (global.RawabiI18n ? RawabiI18n.t(k, v) : k);

  /* Localized message for a server/client error code. Codes come from
     server/ai-handler.mjs; unknown codes fall back to the server's text. */
  const ERR_CODES = ['unreachable', 'not_configured', 'placeholder_key', 'rate_limited', 'daily_limit', 'daily_limit_ip', 'auth_error',
    'model_not_found', 'overloaded', 'timeout', 'connection_error', 'billing_error', 'upstream_error', 'refusal',
    'forbidden_origin', 'too_large', 'invalid_request', 'bad_request', 'internal_error', 'aborted', 'interrupted',
    'bad_format', 'empty'];
  // Always the interface language: the server's own (English) text is never shown.
  function errorMessage(code) {
    if (code && ERR_CODES.indexOf(code) >= 0) return tr('ai.err_' + code);
    const http = /^http_(\d{3})$/.exec(code || '');
    return http ? tr('ai.err_http', { status: http[1] }) : tr('ai.err_generic');
  }
  // Problems with the site's AI setup (shown in the status banner, not as chat errors).
  const CONFIG_CODES = ['not_configured', 'placeholder_key', 'auth_error', 'billing_error', 'model_not_found', 'unreachable'];
  const isConfigError = (code) => CONFIG_CODES.indexOf(code) >= 0;

  async function status(opts) {
    try {
      const res = await fetch(ENDPOINT + (opts && opts.refresh ? '?refresh=1' : ''), { headers: { Accept: 'application/json' }, cache: 'no-store' });
      if (!res.ok) return { reachable: false, configured: false };
      const data = await res.json();
      if (data.limits) {
        if (data.limits.maxContextChars) SERVER_CONTEXT_MAX = Math.max(1000, data.limits.maxContextChars - 2000);
        if (data.limits.maxNoteChars) PER_NOTE_CAP = data.limits.maxNoteChars;
      }
      return {
        reachable: true,
        configured: !!data.configured,
        verified: !!data.verified,
        error: data.error || '',
        model: data.model || '',
      };
    } catch (_) {
      return { reachable: false, configured: false };
    }
  }

  /* ------------------------- note context selection ----------------------- */
  // Lowercase, strip accents and Arabic diacritics/tatweel, unify Arabic letter
  // variants, so "Réunion" ~ "reunion", "alışveriş" ~ "alisveris" and "الإجتماع" ~ "الاجتماع".
  function norm(s) {
    return String(s || '').toLowerCase().replace(/ı/g, 'i').replace(/ß/g, 'ss').normalize('NFKD')
      .replace(/[̀-ًͯ-ٰٟـ]/g, '')
      .replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
  }
  const CJK = /[぀-ヿ㐀-鿿]/;
  // Light Arabic stemming: common prefixes (article, و/ب/ك/ف/ل) and suffixes.
  function stemAr(w) {
    if (w.length > 4) w = w.replace(/^(وال|بال|كال|فال|لل|ال)/, '');
    if (w.length > 4) w = w.replace(/^[وفب](?=..)/, (m) => (w.length > 5 ? '' : m));
    if (w.length > 4) w = w.replace(/(ات|ون|ين|ها|هم|كم|نا|يه)$/, '');
    if (w.length > 3) w = w.replace(/ه$/, '');
    return w;
  }
  // Words that carry no topic in the app's languages (kept short on purpose).
  const STOP = new Set(('the a an and or of to in on for with my me i is are was were be what which who how when where why do does did can could should would about from this that these those it its your you all any some note notes please tell show list find give get have has had there their them they we our us more most than then also just like want need know ' +
    'le la les un une des et ou de du en sur pour avec mon ma mes est que qui quoi comment dans ce cette ces quel quelle sont ' +
    'der die das ein eine und oder von zu im in auf für mit mein meine ist was wer wie wann wo welche notiz notizen ich habe ' +
    'el los las un una y o de del en para con mi mis es que como donde cual cuál nota notas tengo ' +
    've veya bir bu şu ne nasıl nerede için ile benim notlar notlarım not var mı mi ' +
    'في من على الى إلى عن مع ما ماذا كيف متى أين اين هل هذا هذه ذلك التي الذي و او أو لي عندي ملاحظاتي ملاحظات ملاحظة كل اي أي هو هي ' +
    'の に は を が で と も です ます ノート メモ').split(/\s+/).map((w) => stemAr(norm(w))));
  // Unicode-aware word tokens; CJK runs (no spaces) become character pairs.
  function tokens(s) {
    const out = [];
    for (const w of norm(s).match(/[\p{L}\p{N}]+/gu) || []) {
      if (CJK.test(w)) { for (let i = 0; i < w.length - 1; i++) out.push(w.slice(i, i + 2)); if (w.length === 1) out.push(w); continue; }
      const t = /^[؀-ۿ]+$/.test(w) ? stemAr(w) : w;
      if (t.length >= 2) out.push(t);
    }
    return out;
  }
  const terms = (s) => [...new Set(tokens(s).filter((t) => !STOP.has(t)))];

  // A small multilingual map of everyday note topics, so a question can find a
  // note that uses a different word ("money" → "Budget", «تكاليف» → «الميزانية»).
  const TOPICS = [
    'budget budgets money cost costs expense expenses spending finance finances financial price prices argent cout couts depenses geld kosten ausgaben finanzen haushalt presupuesto dinero costo costos gastos finanzas butce maliyet harcama finans ميزانيه مال اموال تكلفه تكاليف مصاريف نفقات ماليه 予算 お金 費用 経費',
    'meeting meetings call calls sync standup reunion rendezvous besprechung treffen sitzung reunion junta toplanti gorusme اجتماع لقاء 会議 ミーティング 打ち合わせ',
    'task tasks todo todos action actions chore chores tache taches aufgabe aufgaben tarea tareas gorev gorevler yapilacak مهمه مهام 課題 タスク やること',
    'travel trip trips vacation holiday holidays flight flights hotel voyage vacances hotel reise urlaub flug viaje vacaciones vuelo seyahat tatil ucus otel سفر رحله عطله اجازه فندق طيران 旅行 休暇 ホテル 飛行機',
    'groceries grocery shopping buy purchase purchases courses achats einkaufen einkauf compras supermercado alisveris market تسوق مشتريات بقاله 買い物',
    'health doctor medical medicine sante medecin gesundheit arzt salud medico saglik doktor صحه طبيب دكتور 健康 医者 病院',
    'project projects projet projets projekt projekte proyecto proyectos proje projeler مشروع مشاريع プロジェクト',
    'launch release rollout lancement sortie markteinfuhrung lanzamiento lansman اطلاق اصدار ローンチ リリース',
    'idea ideas brainstorm idee idees ideen fikir fikirler فكره افكار アイデア',
    'study learn learning course courses class exam exams etude cours examen lernen kurs prufung estudio curso ders sinav دراسه درس امتحان 勉強 試験 授業',
    'deadline deadlines due date dates echeance frist termin plazo fecha موعد مواعيد تاريخ 締め切り 期限',
    'plan plans planning roadmap strategy schedule planification planung zeitplan planificacion plan خطه خطط جدول 計画 予定',
    'recipe recipes cooking food recette cuisine rezept kochen receta cocina tarif yemek وصفه طبخ طعام レシピ 料理',
    'book books reading livre livres lecture buch bucher lesen libro libros lectura kitap okuma كتاب كتب قراءه 本 読書',
    'family kids children famille enfants familie kinder familia ninos aile cocuk عائله اطفال اولاد 家族 子供',
    'work job office travail bureau arbeit buro trabajo oficina ofis عمل وظيفه مكتب 仕事 会社',
  ].map((g) => g.split(/\s+/).map((w) => (CJK.test(w) ? w : stemAr(norm(w)))));
  const SYN = new Map();
  TOPICS.forEach((g, i) => g.forEach((w) => { if (!SYN.has(w)) SYN.set(w, i); }));

  // One-letter typo check (meetnig ~ meeting).
  function oneEdit(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0, j = 0, edits = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++edits > 1) return false;
      if (a.length > b.length) i++; else if (b.length > a.length) j++; else if (a[i + 1] === b[j] && a[i] === b[j + 1]) { i += 2; j += 2; } else { i++; j++; }
    }
    return edits + (a.length - i) + (b.length - j) <= 1;
  }
  // One word index for the whole workspace (word → notes that contain it, per
  // field), rebuilt only when notes change, so questions stay fast with
  // hundreds of notes.
  let wsIndex = { sig: '', vocab: new Map() };
  function workspaceIndex(all) {
    const sig = all.map((n) => n.id + ':' + (n.updatedAt || '') + ':' + String(n.title || '').length + ':' + String(n.content || '').length).join('|');
    if (sig === wsIndex.sig) return wsIndex.vocab;
    const vocab = new Map();
    const add = (field, id, text) => {
      for (const w of new Set(tokens(text))) {
        let e = vocab.get(w);
        if (!e) vocab.set(w, (e = { title: new Set(), meta: new Set(), body: new Set() }));
        e[field].add(id);
      }
    };
    for (const n of all) {
      const id = String(n.id);
      add('title', id, n.title);
      add('meta', id, (n.tags || []).join(' ') + ' ' + (n.category || ''));
      add('body', id, String(n.content || '').slice(0, 60000));
    }
    wsIndex = { sig, vocab };
    return vocab;
  }
  // Notes containing a word: exact, shared stem, or (for words the user typed,
  // not synonyms) one typo.
  function lookup(vocab, term, fuzzy) {
    const out = { title: new Set(), meta: new Set(), body: new Set() };
    const merge = (e) => { e.title.forEach((x) => out.title.add(x)); e.meta.forEach((x) => out.meta.add(x)); e.body.forEach((x) => out.body.add(x)); };
    const exact = vocab.get(term);
    if (exact) merge(exact);
    if (!CJK.test(term)) {
      for (const [w, e] of vocab) {
        if (w === term || Math.abs(w.length - term.length) > 4) continue;
        const a = term.length < w.length ? term : w, b = a === term ? w : term;
        if ((a.length >= 4 && b.startsWith(a)) || (fuzzy && a.length >= 5 && oneEdit(term, w))) merge(e);
      }
    }
    return out;
  }
  const script = (w) => (/[؀-ۿ]/.test(w) ? 'ar' : CJK.test(w) ? 'cjk' : 'latin');
  /** Scores every note that matches at least one query word (or its synonyms). */
  function rank(all, q) {
    if (!q.length) return [];
    const vocab = workspaceIndex(all);
    const scores = new Map(), matched = new Map();
    for (const { t, alts } of q) {
      const best = new Map();
      const variants = [[t, 1, true]].concat(alts.map((a) => [a, script(a) === script(t) ? 0.5 : 0.25, false]));
      for (const [term, weight, fuzzy] of variants) {
        const hit = lookup(vocab, term, fuzzy);
        const ids = new Set([...hit.title, ...hit.meta, ...hit.body]);
        for (const id of ids) {
          const s = weight * ((hit.title.has(id) ? 6 : 0) + (hit.meta.has(id) ? 4 : 0) + (hit.body.has(id) ? 2 : 0));
          if (s > (best.get(id) || 0)) best.set(id, s);
        }
      }
      for (const [id, s] of best) { scores.set(id, (scores.get(id) || 0) + s); matched.set(id, (matched.get(id) || 0) + 1); }
    }
    const byId = new Map(all.map((n) => [String(n.id), n]));
    return [...scores].map(([id, s]) => ({ n: byId.get(id), s: s * (matched.get(id) / q.length + 0.5) }))
      .filter((x) => x.n && x.s > 0).sort((a, b) => b.s - a.s);
  }
  // Query terms with their topic synonyms.
  function expand(qTerms) {
    return qTerms.map((t) => {
      let g = SYN.get(t);
      // Topic lookup is strict (exact or plural-like forms) so 'marketing' isn't read as 'market'.
      if (g == null && !CJK.test(t)) for (const [w, i] of SYN) { const a = t.length < w.length ? t : w, b = a === t ? w : t; if (!CJK.test(w) && a.length >= 4 && b.startsWith(a) && b.length - a.length <= 2) { g = i; break; } }
      return { t, alts: g == null ? [] : TOPICS[g].filter((w) => w !== t && (w.length >= 3 || CJK.test(w)) && !STOP.has(w)) };
    });
  }
  const pack = (n) => ({
    title: String(n.title || 'Untitled').slice(0, 300),
    content: String(n.content || '').slice(0, Math.min(PER_NOTE_CAP, CONTEXT.perNote)),
    category: String(n.category || '').slice(0, 100),
    tags: Array.isArray(n.tags) ? n.tags.map(String) : [],
    updatedAt: String(n.updatedAt || ''),
  });

  /**
   * notesContext(query, { currentId, stickyIds })
   *  → { notes, ids, titles, total, mode: 'relevant' | 'recent' | 'current', omitted }
   * Only these notes are sent to Claude, and the page shows their titles.
   */
  async function notesContext(query, o) {
    o = o || {};
    const all = (await RawabiApi.notes.list()).slice().sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    const byId = new Map(all.map((n) => [String(n.id), n]));
    const q = expand(terms(query));
    let ranked = rank(all, q);
    // Keep clearly relevant notes only: weak side matches (e.g. a lone synonym in
    // a long body) are dropped when much stronger matches exist.
    if (ranked.length) { const top = ranked[0].s; ranked = ranked.filter((x) => x.s >= top * 0.35); }
    const chosen = [], seen = new Set();
    let used = 0, mode = 'relevant';
    const budget = Math.min(CONTEXT.maxChars, SERVER_CONTEXT_MAX);
    const add = (n) => {
      if (!n || seen.has(String(n.id)) || chosen.length >= CONTEXT.maxNotes) return;
      const p = pack(n), size = p.content.length + p.title.length;
      if (used + size > budget && chosen.length) return;
      seen.add(String(n.id)); chosen.push({ id: n.id, packed: p }); used += size;
    };
    if (o.currentId != null) add(byId.get(String(o.currentId)));
    ranked.forEach((x) => add(x.n));
    // Follow-up questions keep the notes this conversation already used.
    (o.stickyIds || []).forEach((id) => add(byId.get(String(id))));
    if (!ranked.length) {
      if (o.currentId != null && chosen.length) mode = 'current';
      else if (!(o.stickyIds || []).length) { mode = 'recent'; all.slice(0, CONTEXT.recentNotes).forEach(add); }
    }
    return {
      notes: chosen.map((c) => c.packed),
      ids: chosen.map((c) => c.id),
      titles: chosen.map((c) => c.packed.title),
      total: all.length,
      omitted: all.length - chosen.length,
      mode,
    };
  }

  // Server limits (server/ai-handler.mjs). Checked here too so an oversized
  // request is explained right away instead of being sent and rejected.
  const LIMIT = { message: 12000, history: 60000, messages: 30 };
  /**
   * fitHistory(messages) → the most recent part of a conversation that fits the
   * server limits: ≤ 30 messages, each ≤ 12,000 characters, ≤ 48,000 in total,
   * starting with a user message. Long earlier replies are shortened.
   */
  function fitHistory(messages) {
    // Older messages are shortened if needed; the newest (the question being sent)
    // is never cut — run() rejects it with a clear message if it is too long.
    let m = messages.map((x, i) => ({ role: x.role, content: i === messages.length - 1 ? String(x.content || '') : String(x.content || '').slice(0, x.role === 'assistant' ? 8000 : LIMIT.message) }))
      .filter((x) => x.content.trim()).slice(-LIMIT.messages);
    const size = () => m.reduce((s, x) => s + x.content.length, 0);
    while (m.length > 1 && size() > LIMIT.history * 0.8) m = m.slice(1);
    while (m.length && m[0].role !== 'user') m = m.slice(1);
    return m;
  }

  async function run(opts) {
    const action = opts.action;
    const body = { action, locale: global.RawabiI18n ? RawabiI18n.code() : 'en' };
    if (action === 'chat') {
      const last = opts.messages[opts.messages.length - 1];
      if (!last || !String(last.content || '').trim()) throw new AIError(errorMessage('invalid_request'), 'invalid_request');
      if (String(last.content).length > LIMIT.message) throw new AIError(errorMessage('too_large'), 'too_large');
      body.messages = fitHistory(opts.messages);
      const ctx = opts.context || (await notesContext(opts.messages[opts.messages.length - 1].content));
      body.notes = ctx.notes;
      body.notesTotal = ctx.total;
      body.contextMode = ctx.mode;
    } else {
      if (!String(opts.text || '').trim()) throw new AIError(errorMessage('invalid_request'), 'invalid_request');
      if (String(opts.text).length > PER_NOTE_CAP) throw new AIError(errorMessage('too_large'), 'too_large');
      body.text = opts.text;
      if (opts.noteTitle) body.noteTitle = opts.noteTitle;
      if (action === 'tags') body.categories = (await RawabiApi.categories.list()).map((c) => c.name);
    }

    let res;
    try {
      res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson, application/json' },
        body: JSON.stringify(body),
        signal: opts.signal,
      });
    } catch (err) {
      if (err && err.name === 'AbortError') throw new AIError(errorMessage('aborted'), 'aborted');
      throw new AIError(errorMessage('unreachable'), 'unreachable');
    }

    if (!res.ok) {
      if (res.status === 504 || res.status === 502 && !(res.headers.get('content-type') || '').includes('json')) {
        // Platform gateway error (e.g. function time limit) without our JSON body.
        throw new AIError(errorMessage(res.status === 504 ? 'timeout' : 'unreachable'), res.status === 504 ? 'timeout' : 'unreachable');
      }
      let message = '', code = 'http_' + res.status;
      try { const data = await res.json(); message = data.error && data.error.message; code = (data.error && data.error.code) || code; } catch (_) {}
      if (res.status === 404 || res.status === 405) code = 'unreachable';
      // Platform rate limit (Netlify) returns 429 without our JSON body.
      if (res.status === 429 && code.indexOf('http_') === 0) code = 'rate_limited';
      throw new AIError(errorMessage(code), code);
    }
    if (!res.body || !(res.headers.get('content-type') || '').includes('ndjson')) {
      throw new AIError(errorMessage('unreachable'), 'unreachable');
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '', full = '', finished = false;
    const fail = (code) => { const e = new AIError(errorMessage(code), code); e.partial = full; return e; };
    const onEvent = (ev) => {
      if (ev.type === 'delta') { full += ev.text; if (opts.onText) opts.onText(full); }
      else if (ev.type === 'error') throw fail(ev.code);
      else if (ev.type === 'done') {
        finished = true;
        if (ev.stop_reason === 'max_tokens') full += '\n\n_(' + tr('ai.cut_off') + ')_';
        if (opts.onMeta) opts.onMeta({ model: ev.model || '', fallback: !!ev.fallback, stop_reason: ev.stop_reason });
      }
    };
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let nl;
        while ((nl = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (line) onEvent(JSON.parse(line));
        }
      }
      if (buf.trim()) onEvent(JSON.parse(buf.trim()));
    } catch (err) {
      if (err instanceof AIError) throw err;
      if (err && err.name === 'AbortError') throw fail('aborted');
      throw fail('interrupted');
    }
    if (!finished) throw fail('interrupted');
    if (opts.onText) opts.onText(full);
    return full;
  }

  /** Parses the JSON body returned by the `title` / `tags` actions. */
  function parseJson(text) {
    try { return JSON.parse(text); }
    catch (_) {
      const m = String(text).match(/\{[\s\S]*\}/);
      if (m) { try { return JSON.parse(m[0]); } catch (_) {} }
      throw new AIError(errorMessage('bad_format'), 'bad_format');
    }
  }

  global.RawabiAI = { run, status, notesContext, fitHistory, parseJson, errorMessage, isConfigError, AIError, _terms: terms };
})(window);
