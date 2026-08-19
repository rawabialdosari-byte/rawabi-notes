/* ============================================================================
 * Rawabi Notes — app shell
 * ----------------------------------------------------------------------------
 * Injects the canonical sidebar + top bar into every authenticated page so
 * navigation stays identical across screens. Each page declares:
 *
 *   <div id="app-shell" data-active="dashboard" data-title="Dashboard"></div>
 *   <main class="app-main"> … </main>
 *
 * `data-active` highlights the matching nav item; `data-title` sets the top-bar
 * heading. Also exposes RawabiShell.toast(message, type).
 * ========================================================================== */
(function () {
  const shell = document.getElementById('app-shell');

  // Always expose the toast helper, even on pages without a shell mount.
  window.RawabiShell = {
    toast(message, type) {
      type = type || 'success';
      let wrap = document.querySelector('.rw-toast-wrap');
      if (!wrap) {
        wrap = document.createElement('div');
        wrap.className = 'rw-toast-wrap';
        document.body.appendChild(wrap);
      }
      const t = document.createElement('div');
      t.className = 'rw-toast' + (type === 'error' ? ' rw-toast-error' : '');
      const icon = type === 'error' ? 'error' : 'check_circle';
      t.innerHTML = '<span class="material-symbols-outlined">' + icon + '</span><span></span>';
      t.lastChild.textContent = message;
      wrap.appendChild(t);
      requestAnimationFrame(() => t.classList.add('show'));
      setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 220); }, 2600);
    },
  };

  if (!shell) return;

  const active = shell.dataset.active || '';
  const title = shell.dataset.title || 'Rawabi Notes';
  const user = (window.RawabiAuth && RawabiAuth.currentUser && RawabiAuth.currentUser()) || {};
  const initial = ((user.name || user.email || 'U').trim()[0] || 'U').toUpperCase();
  const displayName = user.name || (user.email ? user.email.split('@')[0] : 'Guest');
  const email = user.email || '';
  // If the user set a profile photo, render it inside the avatar chips.
  const avatarStyle = user.avatar
    ? ' style="background-image:url(' + user.avatar + ');background-size:cover;background-position:center;color:transparent;"'
    : '';

  const nav = [
    { key: 'dashboard',    href: 'dashboard.html',    icon: 'dashboard',    label: 'Dashboard' },
    { key: 'all-notes',    href: 'all-notes.html',    icon: 'description',  label: 'All Notes' },
    { key: 'categories',   href: 'categories.html',   icon: 'folder',       label: 'Categories' },
    { key: 'ai-assistant', href: 'ai-assistant.html', icon: 'auto_awesome', label: 'AI Assistant' },
    { key: 'settings',     href: 'settings.html',     icon: 'settings',     label: 'Settings' },
    { key: 'profile',      href: 'profile.html',      icon: 'person',       label: 'Profile' },
  ];

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const navItems = nav.map((n) => {
    const on = active === n.key;
    return (
      '<a href="' + n.href + '" class="rw-nav-item' + (on ? ' active' : '') + '">' +
        '<span class="material-symbols-outlined"' + (on ? " style=\"font-variation-settings:'FILL' 1;\"" : '') + '>' + n.icon + '</span>' +
        '<span class="font-label-md text-label-md">' + n.label + '</span>' +
      '</a>'
    );
  }).join('');

  shell.innerHTML =
    '<aside id="rw-sidebar" class="rw-sidebar">' +
      '<a href="dashboard.html" class="rw-brand">' +
        '<span class="rw-brand-mark material-symbols-outlined">description</span>' +
        '<span class="font-headline-md text-headline-md">Rawabi</span>' +
      '</a>' +
      '<a href="create-note.html" class="rw-newnote">' +
        '<span class="material-symbols-outlined text-[20px]">add</span>' +
        '<span class="font-label-md text-label-md">New Note</span>' +
      '</a>' +
      '<nav class="rw-nav">' + navItems + '</nav>' +
      '<div class="rw-sidebar-foot">' +
        '<div class="rw-userchip">' +
          '<div class="rw-avatar"' + avatarStyle + '>' + esc(initial) + '</div>' +
          '<div class="rw-usermeta">' +
            '<span class="rw-username font-label-md">' + esc(displayName) + '</span>' +
            '<span class="rw-useremail font-label-sm">' + esc(email || 'Not signed in') + '</span>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</aside>' +

    '<header class="rw-topbar">' +
      '<button id="rw-menu" class="rw-iconbtn lg:hidden" aria-label="Open menu"><span class="material-symbols-outlined">menu</span></button>' +
      '<h1 class="rw-title font-headline-md text-headline-md">' + esc(title) + '</h1>' +
      '<form id="rw-search" class="rw-search" role="search">' +
        '<span class="material-symbols-outlined">search</span>' +
        '<input name="q" type="search" placeholder="Search notes\u2026" autocomplete="off" aria-label="Search notes" class="font-body-md text-body-md"/>' +
      '</form>' +
      '<div class="rw-topbar-actions">' +
        '<a href="create-note.html" class="rw-iconbtn" title="New note" aria-label="New note"><span class="material-symbols-outlined">edit_square</span></a>' +
        '<div class="rw-menu">' +
          '<button id="rw-userbtn" class="rw-avatar rw-avatar-sm" aria-haspopup="true" aria-label="Account menu"' + avatarStyle + '>' + esc(initial) + '</button>' +
          '<div id="rw-usermenu" class="rw-dropdown">' +
            '<div class="rw-dropdown-head">' +
              '<span class="rw-username font-label-md">' + esc(displayName) + '</span>' +
              '<span class="rw-useremail font-label-sm">' + esc(email) + '</span>' +
            '</div>' +
            '<a href="profile.html" class="rw-dropdown-item"><span class="material-symbols-outlined">person</span> Profile</a>' +
            '<a href="settings.html" class="rw-dropdown-item"><span class="material-symbols-outlined">settings</span> Settings</a>' +
            '<button id="rw-logout" class="rw-dropdown-item"><span class="material-symbols-outlined">logout</span> Sign out</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</header>' +

    '<div id="rw-backdrop" class="rw-backdrop"></div>';

  /* ------------------------- interactions ------------------------------- */
  const sidebar = document.getElementById('rw-sidebar');
  const backdrop = document.getElementById('rw-backdrop');
  const openDrawer = () => { sidebar.classList.add('open'); backdrop.classList.add('open'); };
  const closeDrawer = () => { sidebar.classList.remove('open'); backdrop.classList.remove('open'); };

  const menuBtn = document.getElementById('rw-menu');
  if (menuBtn) menuBtn.addEventListener('click', openDrawer);
  backdrop.addEventListener('click', closeDrawer);

  // Search — Enter navigates to the results page. Prefill the current query.
  const searchForm = document.getElementById('rw-search');
  searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = searchForm.q.value.trim();
    if (q) location.href = 'search-results.html?q=' + encodeURIComponent(q);
  });
  const curQ = new URLSearchParams(location.search).get('q');
  if (curQ) searchForm.q.value = curQ;

  // Account dropdown
  const userBtn = document.getElementById('rw-userbtn');
  const userMenu = document.getElementById('rw-usermenu');
  userBtn.addEventListener('click', (e) => { e.stopPropagation(); userMenu.classList.toggle('open'); });
  document.addEventListener('click', () => userMenu.classList.remove('open'));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { userMenu.classList.remove('open'); closeDrawer(); } });

  document.getElementById('rw-logout').addEventListener('click', () => {
    if (window.RawabiAuth) RawabiAuth.logout();
    location.href = 'login.html';
  });
})();
