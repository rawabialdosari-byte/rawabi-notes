<p align="center"><img src="assets/rawabi-notes-mark.svg" alt="" height="72"></p>
<p align="center"><strong>Rawabi Notes · روابي نوت</strong></p>

A modern, private notes workspace with a Claude-powered AI assistant. Open the
site and start writing: no sign-up, no accounts. Your notes are saved in your
own browser.

## Live demo

🔗 https://rawabi-notes.netlify.app/

## Project preview

| Dashboard | All Notes |
|-----------|-----------|
| ![](screenshots/dashboard.png) | ![](screenshots/all-notes.png) |

| AI Assistant | Categories |
|--------------|------------|
| ![](screenshots/ai-assistant.png) | ![](screenshots/categories.png) |

> Screenshots predate the current branding and open-access release.

## Key features

- **Open access:** the app opens straight to your workspace, with no login or registration
- Create, edit, delete, search, pin, favorite and categorize notes, with rich-text formatting
- **Autosave:** the editor saves a moment after you stop typing (and before you leave the page)
- **Undo** for deleting notes and categories, clearing the workspace, and replacing it on import
- Everything persists in browser `localStorage` across refreshes and visits
- **AI assistant powered by Claude:** chat with your notes, summarize, extract key points
  and action items, rewrite / improve / organize, and suggest titles, tags and categories
- Export / import your workspace as JSON (import can **merge** into or **replace** the workspace)
- Keyboard friendly: `/` focuses search, `Ctrl+S` saves, skip link, focus kept inside dialogs and the mobile menu
- Fully localized in 8 language options (English US/UK, Arabic with RTL, French, German, Spanish, Turkish, Japanese)
- Light and dark themes, accent colours, responsive from phone to desktop

## Quick start

Requires **Node.js 20.12+**.

```bash
npm install
cp .env.example .env        # then edit .env and set ANTHROPIC_API_KEY
npm start                   # → http://localhost:5500
```

The notes app itself is static. Only the AI features need the backend (`npm start`
locally, or the Netlify Function in production). Without it, the AI pages say
the service is unavailable, and every other feature keeps working.

## Data & privacy

- Notes, categories, settings and AI history are stored in this browser's
  `localStorage` (`rawabi_ws_notes`, `rawabi_ws_categories`, …). There is no database.
- The workspace belongs to the browser profile: anyone using the same profile can
  see it, and clearing site data deletes it. Use **Settings → Data & Storage → Export**
  for backups.
- Text is sent to Anthropic only when you use an AI feature. A chat question sends
  only the notes that match it (plus the note you have selected, and notes already
  used in that conversation); if none match, the 5 most recent notes. Each answer
  lists the titles of the notes that were sent. Actions send only the selected note
  or the text in the box.
- **Upgrading from an older version:** data saved under the old local accounts is
  copied into the workspace automatically, once, the first time the new version
  loads. The old storage keys are left untouched.

## AI assistant (Claude)

The browser never sees the API key. It calls the app's own endpoint `/api/ai`,
and the server adds the key from an environment variable.

```
browser (js/ai.js) ──POST /api/ai──▶ server/ai-handler.mjs ──Anthropic SDK──▶ Claude
                    ◀── streamed NDJSON ──
```

- `server/ai-handler.mjs`: validates input, builds prompts, streams Claude's
  reply, maps failures (bad key, rate limits, overload, timeout, refusals, empty
  replies) to clear messages, and never forwards upstream error details.
  `GET /api/ai` verifies the key against the Anthropic API (no tokens used), so the
  UI only shows "Connected" when the connection really works.
- `server/quota.mjs`: per-visitor and site-wide daily caps (Netlify Blobs on Netlify).
- `netlify/functions/ai.mjs`: the production entry point (`config.path = "/api/ai"`).
- `js/ai.js`: browser client; picks which notes a question sends (`notesContext`).

**Model:** `claude-sonnet-5-5` by default (fast, multilingual, half the price of
Opus), effort `low`. Change it with `ANTHROPIC_MODEL` (e.g. `claude-opus-5-5`).
If Claude declines a request, the API's server-side fallback (beta) re-runs it on
Anthropic's recommended fallback model, and the answer is labelled with the model
that wrote it (`AI_REFUSAL_FALLBACK=off` disables this; Haiku models don't support it).

**Time limit:** each request is capped at 50 s (`AI_TIMEOUT_MS`), below Netlify's
60 s limit for streamed functions. If a reply is cut short, the text received so
far stays on screen, marked as incomplete.
- `server.mjs`: the local dev server (static files + `/api/ai` on one port).

### Configure the API key

1. Create a key at <https://console.anthropic.com/settings/keys>.
2. **Local:** copy `.env.example` to `.env` **in the project folder** (next to
   `server.mjs`) and set `ANTHROPIC_API_KEY=...`. `.env` is git-ignored; never commit it.
   The running `npm start` server picks up changes to `.env` automatically. Click
   **Check again** on the AI page (or switch back to its tab) to refresh the status.
3. **Netlify:** go to *Site configuration → Environment variables*, add `ANTHROPIC_API_KEY`
   with the **Functions** scope, then redeploy.

The AI page shows a status banner whenever the AI can't be used: no key, the key
is still the `.env.example` placeholder, the key was rejected, or the backend is
unreachable. While setup is the problem, questions aren't sent (your text stays
in the box) instead of adding the same error to the conversation. Failures of a
single request (busy, timeout, connection dropped) appear in the conversation with
**Try again**. All of these messages use the selected interface language; the
server only returns error codes that the page translates.

Troubleshooting `.env`: the server terminal says whether a key was found. The
loader accepts files saved as UTF-8 (with or without BOM) or UTF-16, Windows line
endings, and spaces around `=`. An *empty* `ANTHROPIC_API_KEY` already set in your
shell no longer hides the value in `.env`, but a non-empty one takes priority.

### Cost & abuse protection

Because anyone can use the site without logging in, AI usage is limited in layers:

| Layer | Default | Where |
|---|---|---|
| Netlify platform rate limit per visitor IP, before the function runs | 20 req / min | `netlify/functions/ai.mjs` |
| Same-origin requirement for AI requests | on | handler |
| Per-IP burst limit (per instance) | 10 req / min (`AI_RATE_LIMIT_PER_MIN`) | handler |
| Per-IP daily cap (durable on Netlify) | 100 req / day (`AI_DAILY_LIMIT_PER_IP`) | `server/quota.mjs` |
| Site-wide daily cap (durable on Netlify) | 2000 req / day (`AI_DAILY_LIMIT`) | `server/quota.mjs` |
| Strict validation; invalid requests rejected before using quota | on | handler |
| Input caps | 40k chars per note, 60k chars chat context (the app sends ≤ 24k) | handler |
| Output cap | ≤ 4096 tokens per reply (≤ 2048 summaries, ≤ 1500 titles/tags) | handler |
| Site-wide daily usage budget (durable on Netlify) | 5,000,000 input-equivalent tokens ≈ US$10/day on Sonnet 5.5 (`AI_DAILY_TOKEN_BUDGET`) | `server/quota.mjs` |
| Time limit | 50 s per request | handler |
| Browser checks | same-origin `Origin`/`Referer` and `Sec-Fetch-Site`, JSON content type | handler |

On Netlify the daily counters are stored in **Netlify Blobs** with atomic
(compare-and-swap) writes, so they are shared by every function instance and
survive cold starts; visitor IPs are stored only as daily-salted hashes. The usage
budget counts real token usage from each reply (input + 5 × output tokens, matching
Anthropic's price ratio). Requests that fail before Claude answers are given back
to the visitor. Pressing **Stop** cancels the request to Claude, not just the display.
`GET /api/ai` reports `"quota": "blobs"` when this is active (`"memory"` means
per-instance counters, as in local development). Origin checks stop other websites
from using the endpoint from a browser, but a determined script can still call it;
the caps above bound how much it can spend.
**Before launch, set a monthly spend limit in the Anthropic Console.** It is the
only hard cap on cost. Other options are listed in `.env.example`.

## Screens

| File | Screen |
|---|---|
| `index.html` | Entry: opens the dashboard immediately |
| `dashboard.html` | Welcome, stats, quick actions, recent notes |
| `all-notes.html` | Notes grid: filter, sort, pin / favorite / delete (with undo) |
| `create-note.html` | Rich-text editor (`?id=` to edit) with AI Insights |
| `categories.html` | Category cards + create / rename / delete (with undo) |
| `ai-assistant.html` | Claude assistant: chat with notes + note actions |
| `search-results.html` | Search with match highlighting (`?q=`) |
| `settings.html` | Appearance, language, privacy, data export/import (merge or replace), AI status |
| `empty-state.html` | Note templates (shown inline) |
| `legal.html` | Terms & privacy |
| `404.html` | Not-found page |

## Project structure

```
rawabi-notes/
├── *.html                    # screens (see above)
├── favicon.svg               # official brand mark
├── assets/                   # official mark (light / dark)
├── css/styles.css            # app shell, components, theme tokens, brand colours
├── js/
│   ├── tailwind.config.js    # design tokens from DESIGN.md
│   ├── theme.js              # theme / accent / density before first paint
│   ├── i18n.js               # RawabiI18n: localization engine (t(), plurals, Intl, RTL)
│   ├── i18n/<lang>.js        # dictionaries: en, en-GB, ar, fr, de, es, tr, ja
│   ├── brand.js              # official logo: mark symbols + language names
│   ├── api.js                # RawabiApi: localStorage workspace + migration
│   ├── utils.js              # escaping, HTML sanitizer, safe Markdown renderer
│   ├── ai.js                 # RawabiAI: browser client for /api/ai
│   └── shell.js              # shared sidebar + top bar, toasts
├── server/ai-handler.mjs     # Claude integration (server only, holds the key)
├── server/quota.mjs          # daily usage caps + usage budget (Netlify Blobs / memory)
├── server/env.mjs            # .env loader for the local server (live reload)
├── scripts/build.mjs         # builds dist/ (only the files the site serves)
├── netlify/functions/ai.mjs  # Netlify Function + platform rate limit
├── server.mjs                # local dev server
├── netlify.toml · _redirects
├── .env.example              # environment variable template
└── DESIGN.md                 # design system / brand guide
```

## Brand

The official logo comes from the approved brand file (`rawabi-notes-logo.html`):
a note-sheet mark with a bookmark ribbon and text lines, plus the name set in
**Outfit** (*Rawabi* 600, *Notes* 300). Arabic uses **Alexandria**.

- `js/brand.js` holds the mark symbols (light + dark) and the per-language names.
  `css/styles.css` (`.rn-logo`) holds the logo styles.
- The logo follows `<html lang>` (see Languages below): English → *Rawabi Notes*,
  Arabic → *روابي نوت*, Spanish → *Rawabi Notas*, Turkish → *Rawabi Notlar*. Other
  languages fall back to *Rawabi Notes*, as the brand file specifies.
- In dark mode the logo switches to the brand file's dark variant.
- Standalone files: `favicon.svg` and `assets/rawabi-notes-mark(-dark).svg`.

## Languages

The whole interface is localized in **English (US), English (UK), العربية,
Français, Deutsch, Español, Türkçe and 日本語**. Pick a language from the
**translate button in the top bar** (on every page, including mobile) or in
**Settings → Language**. The change applies instantly, without a reload; it's
remembered in this browser and synced across open tabs.

- **Engine:** `js/i18n.js`. Static markup carries `data-i18n="key"`,
  `data-i18n-html`, `data-i18n-attr="placeholder:key;aria-label:key"` and
  `<html data-i18n-title>`. Script text uses `t('key', { name, count })`, with
  `{placeholders}` and plural forms picked by `Intl.PluralRules` (including all six
  Arabic forms). Dates, times, relative times and numbers use `Intl` with the
  active locale. A missing key falls back to English and is logged once.
- **Dictionaries:** `js/i18n/<code>.js`. All languages share the same 380 keys.
  `en-GB` stores only British spelling overrides. Only the active language's file
  is loaded.
- **Arabic:** full RTL (`dir="rtl"`). Layout uses CSS logical properties and
  logical Tailwind classes (`ms-*`, `pe-*`, `start-*`/`end-*`, `text-start`).
  The sidebar and drawer, directional icons and switches are mirrored. Text uses
  the Alexandria typeface with no letter-spacing (which would break letter joining).
  User-written content uses `dir="auto"`, so English notes stay left-to-right
  inside the Arabic UI, and vice versa.
- **Japanese:** Noto Sans JP is loaded on demand.
- **AI:** the interface language is sent with each AI request. Claude replies in
  the language you write in, falls back to the interface language when that's
  unclear, and keeps a note's own language for note actions.

**Adding a language:** add an entry to `LANGS` in `js/i18n.js`, create
`js/i18n/<code>.js` with every key from `en.js`, add an `<option>` to the Settings
language list, and (optionally) a brand name line in `js/brand.js`.

## Deploy (Netlify)

Connect the repository; `netlify.toml` holds the whole configuration:

- **Build:** `npm run build` (`scripts/build.mjs`, no dependencies) copies only the
  app's pages, styles, scripts and images into `dist/`, which is what gets published.
  Server code, package files and docs are never public.
- **Function:** `netlify/functions/ai.mjs` → `/api/ai`, Node 22, bundled with esbuild.
- **Headers:** a Content-Security-Policy (pages may only connect to this site),
  clickjacking protection and other security headers for every page.
  `npm start` serves the same headers locally, read from `netlify.toml`.

Steps:

1. Add `ANTHROPIC_API_KEY` under *Site configuration → Environment variables*,
   with the **Functions** scope.
2. Set a monthly spend limit in the Anthropic Console.
3. Deploy, then open `https://<your-site>/api/ai`. Expect `"verified": true`,
   `"quota": "blobs"` and `"quotaAtomic": true`. If `quotaAtomic` is `false` the
   daily caps still apply, but simultaneous requests may occasionally be undercounted.

To try the production setup locally, `netlify dev` (Netlify CLI) runs the built
site, the function and a local Blobs store. Its local store doesn't support atomic
writes, so it reports `"quotaAtomic": false`.

Static-only hosts (GitHub Pages and similar) run the notes app, but they can't
run the AI endpoint.

## Tech stack

HTML5 · Tailwind CSS (Play CDN) · vanilla JavaScript · localStorage ·
Node.js + Anthropic SDK (AI endpoint) · Netlify Functions

## License

Released under the [MIT License](LICENSE).
