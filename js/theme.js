/* ============================================================================
 * Rawabi Notes — theme engine
 * ----------------------------------------------------------------------------
 * Applies the persisted appearance preferences (theme, accent, density) to
 * <html> as data-* attributes BEFORE first paint, so there's no flash of the
 * wrong theme. The actual colour values live in css/styles.css as CSS custom
 * properties keyed off these attributes, so this file stays tiny and declarative.
 *
 * Loaded in <head> on every page, right after js/tailwind.config.js:
 *   <script src="js/theme.js"></script>
 *
 * Exposes window.RawabiTheme for the Settings screen.
 * ========================================================================== */
(function (root) {
  'use strict';

  var KEY = { theme: 'rawabi_theme', accent: 'rawabi_accent', density: 'rawabi_density' };
  var el = document.documentElement;
  var mq = root.matchMedia ? root.matchMedia('(prefers-color-scheme: dark)') : null;

  function read(k, def) { try { return localStorage.getItem(k) || def; } catch (_) { return def; } }

  function resolveTheme(pref) {
    if (pref === 'dark') return 'dark';
    if (pref === 'light') return 'light';
    return mq && mq.matches ? 'dark' : 'light';   // 'system'
  }

  function apply() {
    var pref = read(KEY.theme, 'light');
    el.setAttribute('data-theme', resolveTheme(pref));
    el.setAttribute('data-accent', read(KEY.accent, 'amethyst'));
    el.setAttribute('data-density', read(KEY.density, 'comfortable'));
  }


  // Apply immediately (this script sits in <head> before body renders).
  apply();

  // React to OS theme changes while the preference is 'system'.
  if (mq) {
    var onChange = function () { if (read(KEY.theme, 'light') === 'system') apply(); };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  }

  root.RawabiTheme = {
    KEY: KEY,
    getTheme: function () { return read(KEY.theme, 'light'); },
    getAccent: function () { return read(KEY.accent, 'amethyst'); },
    getDensity: function () { return read(KEY.density, 'comfortable'); },
    resolvedTheme: function () { return resolveTheme(read(KEY.theme, 'light')); },
    setTheme: function (v) { try { localStorage.setItem(KEY.theme, v); } catch (_) {} apply(); },
    setAccent: function (v) { try { localStorage.setItem(KEY.accent, v); } catch (_) {} apply(); },
    setDensity: function (v) { try { localStorage.setItem(KEY.density, v); } catch (_) {} apply(); },
  };
})(window);
