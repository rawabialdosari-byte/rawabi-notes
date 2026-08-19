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

  /* ------------- per-user, empty-by-default workspace store ------------- */
  // Notes and categories are scoped to the signed-in account. A brand-new
  // account therefore starts with a completely empty workspace, and the notes
  // it creates are saved under its own keys — never shared with other accounts.
  const notesKey = (id) => 'rawabi_notes__' + id;
  const catsKey  = (id) => 'rawabi_cats__'  + id;
  const currentUserId = () => { const u = read(KEY.user, null); return u && u.id != null ? String(u.id) : null; };

  const userNotes    = () => { const id = currentUserId(); return id ? read(notesKey(id), []) : []; };
  const setUserNotes = (arr) => { const id = currentUserId(); if (id) write(notesKey(id), arr); };
  const userCats     = () => { const id = currentUserId(); return id ? read(catsKey(id), []) : []; };
  const setUserCats  = (arr) => { const id = currentUserId(); if (id) write(catsKey(id), arr); };

  /* ------------------------ one-time clean slate ------------------------ */
  // Any browser that used the earlier shared/demo data is reset once: no demo
  // account, no seeded notes, no seeded categories. New accounts start fresh.
  (function reset() {
    if (read('rawabi_init_v3', false)) return;
    ['rawabi_notes', 'rawabi_categories', 'rawabi_seeded_v1', 'rawabi_users', 'rawabi_user']
      .forEach((k) => localStorage.removeItem(k));
    Object.keys(localStorage)
      .filter((k) => k.indexOf('rawabi_notes__') === 0 || k.indexOf('rawabi_cats__') === 0)
      .forEach((k) => localStorage.removeItem(k));
    write('rawabi_init_v3', true);
  })();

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
      async list() { return userNotes().slice(); },
      async get(id) { return userNotes().find(n => String(n.id) === String(id)) || null; },
      async create(p) {
        const notes = userNotes();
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
        setUserNotes(notes);
        return n;
      },
      async update(id, patch) {
        const notes = userNotes();
        const i = notes.findIndex(n => String(n.id) === String(id));
        if (i < 0) throw new Error('Note not found.');
        notes[i] = { ...notes[i], ...patch, updatedAt: stamp() };
        setUserNotes(notes);
        return notes[i];
      },
      async remove(id) {
        setUserNotes(userNotes().filter(n => String(n.id) !== String(id)));
      },
      async search(q) {
        q = String(q || '').trim().toLowerCase();
        const all = userNotes();
        if (!q) return all.slice();
        return all.filter(n =>
          (n.title || '').toLowerCase().includes(q) ||
          (n.content || '').toLowerCase().includes(q) ||
          (n.category || '').toLowerCase().includes(q));
      },
      async saveAll(arr) { setUserNotes(Array.isArray(arr) ? arr : []); return userNotes().slice(); },
    },
    categories: {
      async list() {
        const cats = userCats();
        const notes = userNotes();
        return cats.map(c => ({ ...c, count: notes.filter(n => n.category === c.name).length }));
      },
      async create({ name, description }) {
        const cats = userCats();
        const c = { id: uid(), name, description: description || '' };
        cats.push(c);
        setUserCats(cats);
        return c;
      },
      async remove(id) {
        setUserCats(userCats().filter(c => String(c.id) !== String(id)));
      },
      async saveAll(arr) { setUserCats(Array.isArray(arr) ? arr : []); return userCats().slice(); },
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
      saveAll: (b) => rest('/notes/bulk', { method: 'PUT', body: b }),
    },
    categories: {
      list: () => rest('/categories'),
      create: (b) => rest('/categories', { method: 'POST', body: b }),
      remove: (id) => rest('/categories/' + id, { method: 'DELETE' }),
      saveAll: (b) => rest('/categories/bulk', { method: 'PUT', body: b }),
    },
  };

  global.RawabiAuth = RawabiAuth;
  global.RawabiApi = USE_BACKEND ? backend : mock;
})(window);
