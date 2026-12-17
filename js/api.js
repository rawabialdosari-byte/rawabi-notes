/* ============================================================================
 * Rawabi Notes — data layer  (RawabiApi)
 * ----------------------------------------------------------------------------
 * Rawabi Notes is an open-access, browser-based personal workspace: there are
 * no accounts. Notes, categories and preferences live in this browser's
 * localStorage and persist across refreshes and visits.
 *
 *   rawabi_ws_notes        array of notes
 *   rawabi_ws_categories   array of categories
 *
 * The method surface (RawabiApi.notes / categories) is async and matches a
 * REST shape, so a server could be added later without changing the pages.
 *
 * Migration: earlier versions stored data per local "account"
 * (rawabi_notes__<id> / rawabi_cats__<id>). On first load this version copies
 * that data into the workspace ONCE, only if the workspace is still empty, and
 * never deletes the old keys — so no existing notes can be lost.
 * ========================================================================== */
(function (global) {
  'use strict';

  const KEY = {
    notes: 'rawabi_ws_notes',
    cats: 'rawabi_ws_categories',
    migrated: 'rawabi_ws_migrated_v1',
  };

  /* ----------------------------- helpers -------------------------------- */
  const tr = (k) => (global.RawabiI18n ? global.RawabiI18n.t(k) : k);
  const read = (k, def) => {
    try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? def : v; }
    catch (_) { return def; }
  };
  const write = (k, v) => {
    try { localStorage.setItem(k, JSON.stringify(v)); }
    catch (e) {
      throw new Error(tr('errors.storage_full'));
    }
  };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const stamp = () => {
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  const arr = (v) => (Array.isArray(v) ? v : []);
  const fold = (s) => String(s == null ? '' : s).toLowerCase().replace(/ı/g, 'i').replace(/ß/g, 'ss').normalize('NFKD')
    .replace(/[̀-ًͯ-ٰٟـ]/g, '')
    .replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');

  const getNotes = () => arr(read(KEY.notes, []));
  const setNotes = (a) => write(KEY.notes, a);
  const getCats = () => arr(read(KEY.cats, []));
  const setCats = (a) => write(KEY.cats, a);

  /* ------------------- one-time, non-destructive migration ---------------- */
  (function migrate() {
    try {
      if (read(KEY.migrated, false)) return;
      if (getNotes().length || getCats().length) { write(KEY.migrated, true); return; }

      const keys = Object.keys(localStorage);
      const session = read('rawabi_user', null);
      const sessionId = session && session.id != null ? String(session.id) : null;
      // The last signed-in account's data first, then any other local accounts.
      const ids = [...new Set(keys
        .filter((k) => k.indexOf('rawabi_notes__') === 0 || k.indexOf('rawabi_cats__') === 0)
        .map((k) => k.replace(/^rawabi_(notes|cats)__/, '')))]
        .sort((a, b) => (a === sessionId ? -1 : b === sessionId ? 1 : a.localeCompare(b)));

      const notes = [], seenIds = new Set();
      const cats = [], seenCats = new Set();
      ids.forEach((id) => {
        arr(read('rawabi_notes__' + id, [])).forEach((n) => {
          if (!n || typeof n !== 'object') return;
          const copy = { ...n };
          if (copy.id == null || seenIds.has(String(copy.id))) copy.id = uid();
          seenIds.add(String(copy.id));
          notes.push(copy);
        });
        arr(read('rawabi_cats__' + id, [])).forEach((c) => {
          if (!c || !c.name) return;
          const k = String(c.name).toLowerCase();
          if (seenCats.has(k)) return;
          seenCats.add(k);
          cats.push({ id: c.id || uid(), name: c.name, description: c.description || '' });
        });
      });
      if (notes.length) setNotes(notes);
      if (cats.length) setCats(cats);

      // Carry over the last account's AI activity history, if any.
      if (sessionId && !localStorage.getItem('rawabi_ai_history_v2')) {
        const h = localStorage.getItem('rawabi_ai_history__' + sessionId);
        if (h) localStorage.setItem('rawabi_ai_history_v2', h);
      }
      write(KEY.migrated, true);
    } catch (_) { /* never block the app on migration problems */ }
  })();

  /* --------------------------- local store ------------------------------ */
  const local = {
    notes: {
      async list() { return getNotes().slice(); },
      async get(id) { return getNotes().find(n => String(n.id) === String(id)) || null; },
      async create(p) {
        const notes = getNotes();
        const n = {
          id: uid(),
          title: p.title || 'Untitled',
          content: p.content || '',
          html: p.html || '',            // optional rich-text version of `content`
          category: p.category || '',
          tags: p.tags || [],
          pinned: false, favorite: false,
          createdAt: stamp(), updatedAt: stamp(),
        };
        notes.unshift(n);
        setNotes(notes);
        return n;
      },
      async update(id, patch) {
        const notes = getNotes();
        const i = notes.findIndex(n => String(n.id) === String(id));
        if (i < 0) throw new Error(tr('errors.note_not_found'));
        notes[i] = { ...notes[i], ...patch, updatedAt: stamp() };
        setNotes(notes);
        return notes[i];
      },
      async remove(id) {
        setNotes(getNotes().filter(n => String(n.id) !== String(id)));
      },
      // Case-, accent- and diacritic-insensitive; Arabic letter variants match
      // (إ/أ/آ → ا, ى → ي, ة → ه), so "الإجتماع" finds "الاجتماع" and "reunion" finds "Réunion".
      async search(q) {
        q = fold(q).trim();
        const all = getNotes();
        if (!q) return all.slice();
        return all.filter(n =>
          fold(n.title).includes(q) ||
          fold(n.content).includes(q) ||
          fold(n.category).includes(q) ||
          (n.tags || []).some(t => fold(t).includes(q)));
      },
      async saveAll(a) { setNotes(arr(a)); return getNotes().slice(); },
    },
    categories: {
      async list() {
        const notes = getNotes();
        return getCats().map(c => ({ ...c, count: notes.filter(n => n.category === c.name).length }));
      },
      async create({ name, description }) {
        const cats = getCats();
        const c = { id: uid(), name, description: description || '' };
        cats.push(c);
        setCats(cats);
        return c;
      },
      // Rename / re-describe. Notes filed under the old name move with it.
      async update(id, { name, description }) {
        const cats = getCats();
        const i = cats.findIndex(c => String(c.id) === String(id));
        if (i < 0) throw new Error(tr('errors.category_not_found'));
        const old = cats[i].name;
        cats[i] = { ...cats[i], name: name != null ? name : old, description: description != null ? description : cats[i].description };
        if (cats[i].name !== old) {
          const notes = getNotes();
          if (notes.some(n => n.category === old)) setNotes(notes.map(n => (n.category === old ? { ...n, category: cats[i].name } : n)));
        }
        setCats(cats);
        return cats[i];
      },
      async remove(id) {
        setCats(getCats().filter(c => String(c.id) !== String(id)));
      },
      async saveAll(a) { setCats(arr(a)); return getCats().slice(); },
    },
  };

  global.RawabiApi = local;
})(window);
