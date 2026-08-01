/* ============================================================================
 * Rawabi Notes — data layer  (RawabiAuth + RawabiApi)
 * ----------------------------------------------------------------------------
 * Phase 1 runs entirely on a localStorage mock store (USE_BACKEND = false), so
 * every screen is fully interactive with no server. The method surface below
 * matches the planned Spring Boot REST endpoints one-to-one — in Phase 5 flip
 * USE_BACKEND to true and no page needs to change.
 *
 *   REST mapping (USE_BACKEND = true):
 *     POST   /api/auth/login          GET    /api/notes
 *     POST   /api/auth/register       GET    /api/notes/{id}
 *     GET    /api/notes/search?q=     POST   /api/notes
 *     PATCH  /api/notes/{id}          DELETE /api/notes/{id}
 *     GET    /api/categories          POST   /api/categories
 *     DELETE /api/categories/{id}
 *
 * Note: the mock stores credentials in plaintext in localStorage — that's fine
 * for a static demo, and moot once the real backend owns authentication.
 * ========================================================================== */
(function (global) {
  'use strict';

  const USE_BACKEND = false;      // Phase 5: set to true to use the Spring Boot API
  const API_BASE = '/api';        // REST base path used when USE_BACKEND is true

  const KEY = {
    user: 'rawabi_user',          // current session
    users: 'rawabi_users',        // registered accounts
    notes: 'rawabi_notes',
    cats: 'rawabi_categories',
    seeded: 'rawabi_seeded_v1',
  };

  /* ----------------------------- helpers -------------------------------- */
  const read = (k, def) => {
    try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? def : v; }
    catch (_) { return def; }
  };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const stamp = () => {
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  };

  /* ---------------------- first-run demo workspace ---------------------- */
  function seed() {
    if (read(KEY.seeded, false)) return;

    const cats = [
      { id: uid(), name: 'Work',     description: 'Projects, meetings and deliverables.' },
      { id: uid(), name: 'Research', description: 'Findings, papers and deep dives.' },
      { id: uid(), name: 'Personal', description: 'Ideas, journaling and planning.' },
      { id: uid(), name: 'Projects', description: 'Active builds and product specs.' },
    ];

    const notes = [
      {
        id: uid(), title: 'Q3 Product Roadmap', category: 'Work', pinned: true, favorite: false,
        tags: ['roadmap', 'planning'],
        content: 'Priorities for the quarter: ship the collaborative editor, finish the search revamp, and open the mobile beta.\nMilestones are reviewed weekly with each squad lead. Main risk is the hiring timeline for the platform team.',
        createdAt: '2026-07-30 09:14', updatedAt: '2026-07-30 09:14',
      },
      {
        id: uid(), title: 'Vector Databases — Research Notes', category: 'Research', pinned: false, favorite: true,
        tags: ['ai', 'database'],
        content: 'Comparing pgvector, Qdrant and Weaviate for semantic search. pgvector keeps the stack simple; Qdrant wins on filtered-query throughput.\nNext step: benchmark recall@10 on a one-million-embedding sample.',
        createdAt: '2026-07-29 16:40', updatedAt: '2026-07-29 16:40',
      },
      {
        id: uid(), title: 'Client Onboarding Checklist', category: 'Work', pinned: false, favorite: false,
        tags: ['process'],
        content: 'Kickoff call and goals. Provision the workspace and roles. Import existing docs. Schedule the week-two review.\nKeep the first response under 24 hours.',
        createdAt: '2026-07-28 11:05', updatedAt: '2026-07-28 11:05',
      },
      {
        id: uid(), title: 'Design System Guidelines', category: 'Projects', pinned: true, favorite: false,
        tags: ['design', 'tokens'],
        content: 'Muted-amethyst primary, Geist for chrome, Inter for body. Cards use a 1px outline instead of heavy shadows.\nSpacing follows an 8pt rhythm and the editor canvas caps at 800px for readable line lengths.',
        createdAt: '2026-07-27 14:22', updatedAt: '2026-07-27 14:22',
      },
      {
        id: uid(), title: 'Weekly Team Sync', category: 'Work', pinned: false, favorite: false,
        tags: ['meeting'],
        content: 'Wins: search latency down 30%. Blockers: the staging database migration. Decisions: adopt trunk-based deploys on Fridays.\nAction items are assigned in the tracker.',
        createdAt: '2026-07-26 10:00', updatedAt: '2026-07-26 10:00',
      },
      {
        id: uid(), title: 'Reading List & Ideas', category: 'Personal', pinned: false, favorite: true,
        tags: ['personal', 'ideas'],
        content: 'Books: Thinking in Systems, The Pragmatic Programmer. Idea: a spaced-repetition layer over saved notes.\nWeekend experiment — turn highlights into flashcards automatically.',
        createdAt: '2026-07-25 20:15', updatedAt: '2026-07-25 20:15',
      },
    ];

    if (!read(KEY.users, []).length) {
      write(KEY.users, [{ id: uid(), name: 'Demo User', email: 'demo@rawabi.app', password: 'demo1234' }]);
    }
    write(KEY.cats, cats);
    write(KEY.notes, notes);
    write(KEY.seeded, true);
  }
  seed();

  /* ------------------------------- auth --------------------------------- */
  const RawabiAuth = {
    USER_KEY: KEY.user,
    isAuthed() { return !!read(KEY.user, null); },
    currentUser() { return read(KEY.user, null); },
    requireAuth() { if (!this.isAuthed()) location.href = 'login.html'; },
    logout() { localStorage.removeItem(KEY.user); },
  };

  /* --------------------- REST helper (USE_BACKEND) ---------------------- */
  async function rest(path, opts = {}) {
    const user = RawabiAuth.currentUser();
    const res = await fetch(API_BASE + path, {
      method: opts.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(user && user.token ? { Authorization: 'Bearer ' + user.token } : {}),
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    if (!res.ok) {
      let msg = 'Request failed (' + res.status + ')';
      try { msg = (await res.json()).message || msg; } catch (_) {}
      throw new Error(msg);
    }
    return res.status === 204 ? null : res.json();
  }

  /* --------------------------- mock backend ----------------------------- */
  const mock = {
    auth: {
      async login({ email, password }) {
        const u = read(KEY.users, []).find(x => x.email.toLowerCase() === String(email).toLowerCase());
        if (!u || u.password !== password) throw new Error('Invalid email or password.');
        const session = { id: u.id, name: u.name, email: u.email };
        write(KEY.user, session);
        return session;
      },
      async register({ name, email, password }) {
        const users = read(KEY.users, []);
        if (users.some(x => x.email.toLowerCase() === String(email).toLowerCase())) {
          throw new Error('An account with this email already exists.');
        }
        const u = { id: uid(), name, email, password };
        users.push(u);
        write(KEY.users, users);
        const session = { id: u.id, name: u.name, email: u.email };
        write(KEY.user, session);
        return session;
      },
    },
    notes: {
      async list() { return read(KEY.notes, []).slice(); },
      async get(id) { return read(KEY.notes, []).find(n => String(n.id) === String(id)) || null; },
      async create(p) {
        const notes = read(KEY.notes, []);
        const n = {
          id: uid(),
          title: p.title || 'Untitled',
          content: p.content || '',
          category: p.category || '',
          tags: p.tags || [],
          pinned: false, favorite: false,
          createdAt: stamp(), updatedAt: stamp(),
        };
        notes.unshift(n);
        write(KEY.notes, notes);
        return n;
      },
      async update(id, patch) {
        const notes = read(KEY.notes, []);
        const i = notes.findIndex(n => String(n.id) === String(id));
        if (i < 0) throw new Error('Note not found.');
        notes[i] = { ...notes[i], ...patch, updatedAt: stamp() };
        write(KEY.notes, notes);
        return notes[i];
      },
      async remove(id) {
        write(KEY.notes, read(KEY.notes, []).filter(n => String(n.id) !== String(id)));
      },
      async search(q) {
        q = String(q || '').trim().toLowerCase();
        const all = read(KEY.notes, []);
        if (!q) return all.slice();
        return all.filter(n =>
          (n.title || '').toLowerCase().includes(q) ||
          (n.content || '').toLowerCase().includes(q) ||
          (n.category || '').toLowerCase().includes(q));
      },
    },
    categories: {
      async list() {
        const cats = read(KEY.cats, []);
        const notes = read(KEY.notes, []);
        return cats.map(c => ({ ...c, count: notes.filter(n => n.category === c.name).length }));
      },
      async create({ name, description }) {
        const cats = read(KEY.cats, []);
        const c = { id: uid(), name, description: description || '' };
        cats.push(c);
        write(KEY.cats, cats);
        return c;
      },
      async remove(id) {
        write(KEY.cats, read(KEY.cats, []).filter(c => String(c.id) !== String(id)));
      },
    },
  };

  /* ------------------------- REST backend shim -------------------------- */
  const backend = {
    auth: {
      login: (b) => rest('/auth/login', { method: 'POST', body: b }).then(s => (write(KEY.user, s), s)),
      register: (b) => rest('/auth/register', { method: 'POST', body: b }).then(s => (write(KEY.user, s), s)),
    },
    notes: {
      list: () => rest('/notes'),
      get: (id) => rest('/notes/' + id),
      create: (b) => rest('/notes', { method: 'POST', body: b }),
      update: (id, b) => rest('/notes/' + id, { method: 'PATCH', body: b }),
      remove: (id) => rest('/notes/' + id, { method: 'DELETE' }),
      search: (q) => rest('/notes/search?q=' + encodeURIComponent(q || '')),
    },
    categories: {
      list: () => rest('/categories'),
      create: (b) => rest('/categories', { method: 'POST', body: b }),
      remove: (id) => rest('/categories/' + id, { method: 'DELETE' }),
    },
  };

  global.RawabiAuth = RawabiAuth;
  global.RawabiApi = USE_BACKEND ? backend : mock;
})(window);
