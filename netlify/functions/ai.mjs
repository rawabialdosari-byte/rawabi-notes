// Netlify Function: GET/POST /api/ai
// The Anthropic API key comes from the site's environment variables
// (Site configuration → Environment variables → ANTHROPIC_API_KEY, scope
// "Functions") and never reaches the browser.
import { handleAiRequest } from '../../server/ai-handler.mjs';

// The visitor IP comes only from Netlify's context (never from a request header,
// which a client could forge). Without it every request shares one bucket.
export default async (request, context) =>
  handleAiRequest(request, { clientIp: context?.ip || 'unknown' });

export const config = {
  path: '/api/ai',
  // Platform rate limit, applied by Netlify before the function runs: at most
  // 20 requests per minute per visitor (per IP on this domain); extra requests
  // get HTTP 429. Netlify notes it can take up to ~10 s to start blocking.
  // The handler adds durable per-IP and site-wide daily caps stored in Netlify
  // Blobs (server/quota.mjs) and hard input/output/time limits.
  rateLimit: {
    windowLimit: 20,
    windowSize: 60,
    aggregateBy: ['ip', 'domain'],
  },
};
