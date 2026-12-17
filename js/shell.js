/* ============================================================================
 * Rawabi Notes — app shell
 * ----------------------------------------------------------------------------
 * Injects the canonical sidebar (with the Rawabi Notes wordmark) + top bar into
 * every app page so navigation stays identical across screens. Each page has:
 *
 *   <div id="app-shell" data-active="dashboard" data-title="Dashboard"></div>
 *   <main class="app-main"> … </main>
 *
 * `data-active` highlights the matching nav item; the top-bar heading uses the
 * page's <html data-i18n-title> key.
 *
 * Also exposes (on every page, with or without a shell mount):
 *   RawabiShell.toast(message, type?, action?)       non-blocking feedback
 *   RawabiShell.dialog({ title, message, input, actions })  → Promise<value>
 *   RawabiShell.confirm(message, { title, confirmLabel, danger }) → Promise<bool>
 * Requires js/brand.js to be loaded first (for the logo).
 * ========================================================================== */
(function () {
  const shell = document.getElementById('app-shell');
  const t = (k, v) => (window.RawabiI18n ? RawabiI18n.t(k, v) : k);

  /* -------------------- accessibility helpers (all pages) ----------------- */
  // Material Symbols render their name as text ("delete", "search"…). Screen
  // readers would read that word, so decorative icons are hidden from them.
  // Icon-only controls carry their own aria-label. Runs for dynamic content too.
  const ICON = '.material-symbols-outlined:not([aria-hidden]):not([role])';
  const hideIcons = (root) => {
    if (root.matches && root.matches(ICON)) root.setAttribute('aria-hidden', 'true');
    if (root.querySelectorAll) root.querySelectorAll(ICON).forEach((i) => i.setAttribute('aria-hidden', 'true'));
  };
  hideIcons(document.body);
  new MutationObserver((muts) => muts.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1) hideIcons(n); })))
    .observe(document.body, { childList: true, subtree: true });

  // Skip link → main content (first focusable element on the page).
  const main = document.querySelector('main');
  if (main) {
    if (!main.id) main.id = 'main';
    main.setAttribute('tabindex', '-1');
    const skip = document.createElement('a');
    skip.href = '#' + main.id;
    skip.className = 'rw-skip';
    skip.setAttribute('data-i18n', 'shell.skip_to_content');
    skip.textContent = t('shell.skip_to_content');
    document.body.insertBefore(skip, document.body.firstChild);
  }

  // Toast live region exists before the first message, so it is announced.
  let toastWrap = null;
  const getToastWrap = () => {
    if (toastWrap && document.body.contains(toastWrap)) return toastWrap;
    toastWrap = document.createElement('div');
    toastWrap.className = 'rw-toast-wrap';
    toastWrap.setAttribute('role', 'status');
    toastWrap.setAttribute('aria-live', 'polite');
    document.body.appendChild(toastWrap);
    return toastWrap;
  };
  getToastWrap();

  /* ------------------------------ focus trap ------------------------------ */
  // Any open modal (.modal-backdrop.show) keeps keyboard focus inside itself.
  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const open = [...document.querySelectorAll('.modal-backdrop.show')].pop();
    if (!open) return;
    const list = [...open.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
    if (!list.length) { e.preventDefault(); return; }
    const first = list[0], last = list[list.length - 1];
    if (!open.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  /* ------------------------------- dialog -------------------------------- */
  // Replaces the browser's confirm()/prompt(): localized buttons, follows the
  // theme and text direction, traps focus, Escape / backdrop = cancel.
  function dialog(opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      const lastFocus = document.activeElement;
      const wrap = document.createElement('div');
      wrap.className = 'modal-backdrop rw-dialog';
      wrap.setAttribute('role', opts.danger ? 'alertdialog' : 'dialog');
      wrap.setAttribute('aria-modal', 'true');
      const id = 'rwd' + Date.now().toString(36);
      const actions = opts.actions || [{ label: t('common.cancel'), value: null }, { label: t('common.ok'), value: true, primary: true }];
      wrap.innerHTML =
        '<div class="modal-panel p-lg sm:p-xl">' +
          (opts.title ? '<h2 id="' + id + 't" class="font-headline-md text-headline-md text-on-surface mb-sm"></h2>' : '') +
          (opts.message ? '<p id="' + id + 'm" class="font-body-md text-body-md text-on-surface-variant"></p>' : '') +
          (opts.input ? '<input class="rw-dialog-input w-full mt-md px-4 py-3 bg-surface-container-lowest border border-outline-variant rounded-lg font-body-md text-on-surface input-focus-ring outline-none" dir="auto"/>' : '') +
          '<div class="rw-dialog-actions flex flex-wrap gap-sm justify-end mt-xl"></div>' +
        '</div>';
      if (opts.title) { wrap.querySelector('h2').textContent = opts.title; wrap.setAttribute('aria-labelledby', id + 't'); }
      if (opts.message) { wrap.querySelector('p').textContent = opts.message; wrap.setAttribute(opts.title ? 'aria-describedby' : 'aria-labelledby', id + 'm'); }
      const input = wrap.querySelector('.rw-dialog-input');
      if (input) {
        input.type = opts.input.type || 'text';
        input.value = opts.input.value || '';
        if (opts.input.placeholder) input.placeholder = opts.input.placeholder;
        input.setAttribute('aria-label', opts.input.label || opts.title || opts.message || '');
      }
      const bar = wrap.querySelector('.rw-dialog-actions');
      let primaryBtn = null, cancelValue = null;
      actions.forEach((a) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = a.label;
        b.className = 'px-lg py-2.5 rounded-lg font-label-md text-label-md transition-colors ' +
          (a.danger ? 'bg-error text-on-error hover:opacity-90'
            : a.primary ? 'bg-primary text-on-primary hover:opacity-90'
            : 'bg-surface border border-outline-variant text-on-surface hover:bg-surface-container');
        b.addEventListener('click', () => close(input && a.value === true ? input.value : a.value));
        if (a.primary || a.danger) primaryBtn = b;
        if (a.cancel || a.value == null) cancelValue = a.value == null ? null : a.value;
        bar.appendChild(b);
      });
      function close(value) {
        wrap.classList.remove('show');
        document.removeEventListener('keydown', onKey, true);
        setTimeout(() => wrap.remove(), 200);
        if (lastFocus && document.contains(lastFocus) && lastFocus.focus) lastFocus.focus();
        resolve(value);
      }
      function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(cancelValue); }
        else if (e.key === 'Enter' && input && document.activeElement === input) { e.preventDefault(); close(input.value); }
      }
      wrap.addEventListener('click', (e) => { if (e.target === wrap) close(cancelValue); });
      document.addEventListener('keydown', onKey, true);
      document.body.appendChild(wrap);
      requestAnimationFrame(() => {
        wrap.classList.add('show');
        // Destructive dialogs focus the safe choice; others focus the input / main action.
        const target = input || (opts.danger ? bar.querySelector('button') : primaryBtn) || bar.querySelector('button');
        target.focus();
        if (input) input.select();
      });
    });
  }
  function confirmDialog(message, o) {
    o = o || {};
    return dialog({
      title: o.title, message, danger: !!o.danger,
      actions: [
        { label: o.cancelLabel || t('common.cancel'), value: false, cancel: true },
        { label: o.confirmLabel || t('common.ok'), value: true, primary: !o.danger, danger: !!o.danger },
      ],
    }).then((v) => v === true);
  }

  window.RawabiShell = {
    // toast(message, type?, action?) — action: { label, href } or { label, onClick }
    toast(message, type, action) {
      type = type || 'success';
      const wrap = getToastWrap();
      const el = document.createElement('div');
      el.className = 'rw-toast' + (type === 'error' ? ' rw-toast-error' : '');
      const icon = type === 'error' ? 'error' : 'check_circle';
      el.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">' + icon + '</span><span></span>';
      el.lastChild.textContent = message;
      let timer = null;
      const hide = () => { clearTimeout(timer); el.classList.remove('show'); setTimeout(() => el.remove(), 220); };
      if (action && action.label) {
        const a = document.createElement(action.href ? 'a' : 'button');
        a.textContent = action.label;
        a.className = 'rw-toast-action';
        if (action.href) a.href = action.href;
        else a.addEventListener('click', () => { hide(); action.onClick(); });
        el.appendChild(a);
        el.style.pointerEvents = 'auto';
        // Keep an actionable toast while the pointer or keyboard focus is on it.
        el.addEventListener('mouseenter', () => clearTimeout(timer));
        el.addEventListener('focusin', () => clearTimeout(timer));
        el.addEventListener('mouseleave', () => { timer = setTimeout(hide, 3000); });
      }
      wrap.appendChild(el);
      requestAnimationFrame(() => el.classList.add('show'));
      timer = setTimeout(hide, action ? 8000 : (type === 'error' ? 5000 : 2600));
    },
    dialog,
    confirm: confirmDialog,
  };

  // Plain notifications are in the language they were shown in: after a language
  // switch, dismiss them so the page never mixes languages. Undo toasts stay.
  window.addEventListener('rawabi:language', () => {
    document.querySelectorAll('.rw-toast').forEach((el) => { if (!el.querySelector('.rw-toast-action')) el.remove(); });
  });

  if (!shell) return;

  const active = shell.dataset.active || '';
  // The top-bar heading uses the page's title key (same as <html data-i18n-title>).
  const titleKey = document.documentElement.getAttribute('data-i18n-title') || '';
  const brand = window.RawabiBrand || { logo: () => 'Rawabi Notes', mark: () => '' };

  const nav = [
    { key: 'dashboard',    href: 'dashboard.html',    icon: 'dashboard',    label: 'dashboard.dashboard' },
    { key: 'all-notes',    href: 'all-notes.html',    icon: 'description',  label: 'notes.all_notes' },
    { key: 'categories',   href: 'categories.html',   icon: 'folder',       label: 'common.categories' },
    { key: 'ai-assistant', href: 'ai-assistant.html', icon: 'auto_awesome', label: 'ai.ai_assistant' },
    { key: 'settings',     href: 'settings.html',     icon: 'settings',     label: 'common.settings' },
  ];

  const navItems = nav.map((n) => {
    const on = active === n.key;
    return (
      '<a href="' + n.href + '" class="rw-nav-item' + (on ? ' active' : '') + '"' + (on ? ' aria-current="page"' : '') + '>' +
        '<span class="material-symbols-outlined" aria-hidden="true"' + (on ? " style=\"font-variation-settings:'FILL' 1;\"" : '') + '>' + n.icon + '</span>' +
        '<span class="font-label-md text-label-md" data-i18n="' + n.label + '"></span>' +
      '</a>'
    );
  }).join('');

  // Short labels for the language button (shown in each language's own script).
  const SHORT = { 'en': 'EN', 'en-GB': 'EN', 'ar': 'ع', 'fr': 'FR', 'de': 'DE', 'es': 'ES', 'tr': 'TR', 'ja': '日本' };
  const langs = window.RawabiI18n ? RawabiI18n.languages() : [];
  const langItems = langs.map((l) =>
    '<button type="button" role="menuitemradio" class="rw-dropdown-item rw-lang-item" data-lang="' + l.value + '" lang="' + l.code + '" dir="' + l.dir + '">' +
      '<span class="rw-lang-native">' + l.native + '</span>' +
      '<span class="material-symbols-outlined rw-lang-check" aria-hidden="true">check</span>' +
    '</button>').join('');

  shell.innerHTML =
    '<aside id="rw-sidebar" class="rw-sidebar" data-i18n-attr="aria-label:shell.main_navigation">' +
      '<div class="rw-brand-row">' +
        '<a href="dashboard.html" class="rw-brand">' + brand.logo() + '</a>' +
        '<button type="button" id="rw-drawer-close" class="rw-iconbtn lg:hidden" data-i18n-attr="aria-label:shell.close_menu;title:shell.close_menu"><span class="material-symbols-outlined" aria-hidden="true">close</span></button>' +
      '</div>' +
      '<a href="create-note.html" class="rw-newnote">' +
        '<span class="material-symbols-outlined text-[20px]" aria-hidden="true">add</span>' +
        '<span class="font-label-md text-label-md" data-i18n="common.new_note_2"></span>' +
      '</a>' +
      '<nav class="rw-nav" data-i18n-attr="aria-label:shell.main_navigation">' + navItems + '</nav>' +
      '<div class="rw-sidebar-foot">' +
        '<div class="rw-localnote">' +
          '<span class="material-symbols-outlined" aria-hidden="true">lock</span>' +
          '<span class="font-label-sm text-label-sm" data-i18n="shell.saved_privately"></span>' +
        '</div>' +
      '</div>' +
    '</aside>' +

    '<header class="rw-topbar">' +
      '<button type="button" id="rw-menu" class="rw-iconbtn lg:hidden" aria-controls="rw-sidebar" aria-expanded="false" data-i18n-attr="aria-label:shell.open_menu;title:shell.open_menu"><span class="material-symbols-outlined" aria-hidden="true">menu</span></button>' +
      '<a href="dashboard.html" class="rw-topbar-mark lg:hidden" data-i18n-attr="aria-label:dashboard.dashboard">' + brand.mark({ decorative: true }) + '</a>' +
      '<h1 class="rw-title font-headline-md text-headline-md"' + (titleKey ? ' data-i18n="' + titleKey + '"' : '') + '></h1>' +
      '<form id="rw-search" class="rw-search" role="search">' +
        '<span class="material-symbols-outlined" aria-hidden="true">search</span>' +
        '<input name="q" type="search" dir="auto" autocomplete="off" enterkeyhint="search" data-i18n-attr="placeholder:shell.search_placeholder;aria-label:shell.search_notes" class="font-body-md text-body-md"/>' +
        '<kbd class="rw-kbd" aria-hidden="true">/</kbd>' +
      '</form>' +
      '<div class="rw-topbar-actions">' +
        '<div class="rw-menu">' +
          '<button type="button" id="rw-lang" class="rw-langbtn" aria-haspopup="menu" aria-expanded="false" aria-controls="rw-langmenu" data-i18n-attr="title:shell.change_language">' +
            '<span class="material-symbols-outlined" aria-hidden="true">translate</span>' +
            '<span id="rw-lang-short" class="rw-lang-short" aria-hidden="true"></span>' +
          '</button>' +
          '<div id="rw-langmenu" class="rw-dropdown rw-langmenu" role="menu" data-i18n-attr="aria-label:shell.language">' + langItems + '</div>' +
        '</div>' +
        '<a href="create-note.html" class="rw-iconbtn" data-i18n-attr="title:common.new_note;aria-label:common.new_note"><span class="material-symbols-outlined" aria-hidden="true">edit_square</span></a>' +
        '<a href="settings.html" class="rw-iconbtn hidden sm:inline-flex" data-i18n-attr="title:common.settings;aria-label:common.settings"><span class="material-symbols-outlined" aria-hidden="true">settings</span></a>' +
      '</div>' +
    '</header>' +

    '<div id="rw-backdrop" class="rw-backdrop"></div>';

  if (window.RawabiI18n) RawabiI18n.apply(shell);

  /* ------------------------- mobile drawer ------------------------------ */
  const sidebar = document.getElementById('rw-sidebar');
  const backdrop = document.getElementById('rw-backdrop');
  const menuBtn = document.getElementById('rw-menu');
  const desktop = window.matchMedia('(min-width: 1024px)');
  // While the drawer is closed on small screens its links are off-screen:
  // `inert` keeps them out of the Tab order and away from screen readers.
  const syncDrawer = () => {
    const open = sidebar.classList.contains('open');
    sidebar.inert = !desktop.matches && !open;
    menuBtn.setAttribute('aria-expanded', String(open));
    document.documentElement.classList.toggle('rw-drawer-open', open && !desktop.matches);
  };
  const openDrawer = () => {
    sidebar.classList.add('open'); backdrop.classList.add('open'); syncDrawer();
    (sidebar.querySelector('.rw-nav-item.active') || sidebar.querySelector('.rw-nav-item')).focus();
  };
  const closeDrawer = (returnFocus) => {
    if (!sidebar.classList.contains('open')) return;
    sidebar.classList.remove('open'); backdrop.classList.remove('open'); syncDrawer();
    if (returnFocus) menuBtn.focus();
  };
  menuBtn.addEventListener('click', openDrawer);
  document.getElementById('rw-drawer-close').addEventListener('click', () => closeDrawer(true));
  backdrop.addEventListener('click', () => closeDrawer(true));
  (desktop.addEventListener ? desktop.addEventListener('change', () => { if (desktop.matches) closeDrawer(false); syncDrawer(); }) : desktop.addListener(syncDrawer));
  // Keep Tab inside the open drawer (it covers the page on small screens).
  sidebar.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || desktop.matches || !sidebar.classList.contains('open')) return;
    const list = [...sidebar.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
    const first = list[0], last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  syncDrawer();

  /* ------------------------------ search -------------------------------- */
  // Enter navigates to the results page; "/" focuses the box from anywhere.
  const searchForm = document.getElementById('rw-search');
  searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = searchForm.q.value.trim();
    if (q) location.href = 'search-results.html?q=' + encodeURIComponent(q);
    else searchForm.q.focus();
  });
  const curQ = new URLSearchParams(location.search).get('q');
  if (curQ) searchForm.q.value = curQ;
  const typing = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !typing(document.activeElement) && !document.querySelector('.modal-backdrop.show')) {
      e.preventDefault(); searchForm.q.focus(); searchForm.q.select();
    }
  });

  /* ------------------------- language menu ------------------------------ */
  const langBtn = document.getElementById('rw-lang');
  const langMenu = document.getElementById('rw-langmenu');
  const items = () => [...langMenu.querySelectorAll('.rw-lang-item')];
  function reflectLang() {
    if (!window.RawabiI18n) return;
    const cur = RawabiI18n.language();
    const info = langs.find((l) => l.value === cur);
    document.getElementById('rw-lang-short').textContent = SHORT[RawabiI18n.code()] || RawabiI18n.code().toUpperCase();
    // Name says what it does and what is selected, e.g. "Change language: Deutsch".
    langBtn.setAttribute('aria-label', t('shell.change_language') + (info ? ': ' + info.native : ''));
    items().forEach((b) => b.setAttribute('aria-checked', String(b.dataset.lang === cur)));
  }
  function openLang() {
    langMenu.classList.add('open'); langBtn.setAttribute('aria-expanded', 'true');
    (items().find((b) => b.getAttribute('aria-checked') === 'true') || items()[0]).focus();
  }
  function closeLang(focusBtn) {
    if (!langMenu.classList.contains('open')) return;
    langMenu.classList.remove('open'); langBtn.setAttribute('aria-expanded', 'false');
    if (focusBtn) langBtn.focus();
  }
  langBtn.addEventListener('click', (e) => { e.stopPropagation(); langMenu.classList.contains('open') ? closeLang(true) : openLang(); });
  langBtn.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); openLang(); } });
  langMenu.addEventListener('click', (e) => {
    const b = e.target.closest('.rw-lang-item');
    if (!b) return;
    closeLang(true);
    RawabiI18n.setLanguage(b.dataset.lang);
  });
  langMenu.addEventListener('keydown', (e) => {
    const list = items(), i = list.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); list[(i + 1) % list.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); list[(i - 1 + list.length) % list.length].focus(); }
    else if (e.key === 'Home') { e.preventDefault(); list[0].focus(); }
    else if (e.key === 'End') { e.preventDefault(); list[list.length - 1].focus(); }
    else if (e.key === 'Tab') closeLang(false);
  });
  document.addEventListener('click', (e) => { if (!langMenu.contains(e.target)) closeLang(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || document.querySelector('.modal-backdrop.show')) return;
    if (langMenu.classList.contains('open')) closeLang(true);
    else closeDrawer(true);
  });
  reflectLang();
  window.addEventListener('rawabi:language', reflectLang);
})();
