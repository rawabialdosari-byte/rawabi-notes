/* ============================================================================
 * Rawabi Notes — localization engine (RawabiI18n)
 * ----------------------------------------------------------------------------
 * One mechanism for every page:
 *   - Dictionaries live in js/i18n/<code>.js and call RawabiI18n.register().
 *     English (en) is always loaded and is the fallback; en-GB only overrides
 *     spelling. Only the active language's file is loaded.
 *   - Static markup is annotated:  data-i18n="key"        → textContent
 *                                   data-i18n-html="key"   → innerHTML (trusted dictionary HTML only)
 *                                   data-i18n-attr="placeholder:key;aria-label:key2"
 *                                   <html data-i18n-title="key">  → document title
 *   - Dynamic text uses t('key', { name: 'x', count: 3 }) with {placeholders}
 *     and plural forms ({ one: '…', other: '…' }) chosen via Intl.PluralRules.
 *   - Dates and numbers use Intl with the active locale.
 *   - Switching language updates the page immediately (no reload): static
 *     nodes are re-applied and the 'rawabi:language' event lets each page
 *     re-render its dynamic parts. The choice persists in localStorage
 *     (rawabi_settings.language) and syncs across open tabs.
 *
 * Loaded in <head> on every page, after js/theme.js and js/i18n/en.js.
 * ========================================================================== */
(function (global) {
  'use strict';

  /* Language options (value stored in rawabi_settings.language → settings). */
  var LANGS = {
    'English (US)': { code: 'en',    locale: 'en-US', dir: 'ltr', file: null,    native: 'English (US)' },
    'English (UK)': { code: 'en-GB', locale: 'en-GB', dir: 'ltr', file: 'en-GB', native: 'English (UK)' },
    'Arabic':       { code: 'ar',    locale: 'ar',    dir: 'rtl', file: 'ar',    native: 'العربية' },
    'French':       { code: 'fr',    locale: 'fr-FR', dir: 'ltr', file: 'fr',    native: 'Français' },
    'German':       { code: 'de',    locale: 'de-DE', dir: 'ltr', file: 'de',    native: 'Deutsch' },
    'Spanish':      { code: 'es',    locale: 'es-ES', dir: 'ltr', file: 'es',    native: 'Español' },
    'Turkish':      { code: 'tr',    locale: 'tr-TR', dir: 'ltr', file: 'tr',    native: 'Türkçe' },
    'Japanese':     { code: 'ja',    locale: 'ja-JP', dir: 'ltr', file: 'ja',    native: '日本語' },
  };
  var DEFAULT = 'English (US)';
  var SETTINGS_KEY = 'rawabi_settings';
  var DICTS = {};
  var missing = {};
  var el = document.documentElement;

  /* Base path of the script, so dictionaries load from js/i18n/ on every page. */
  var base = (function () {
    var s = document.currentScript && document.currentScript.src;
    return s ? s.replace(/[^/]*$/, '') : 'js/';
  })();

  function readSettings() {
    try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') || {}; } catch (_) { return {}; }
  }
  function storedLabel() {
    var l = readSettings().language;
    return LANGS[l] ? l : DEFAULT;
  }
  var label = storedLabel();
  var info = function () { return LANGS[label]; };

  function register(code, dict) { DICTS[code] = Object.assign(DICTS[code] || {}, dict); }

  /* Lookup chain: active → (en-GB → en) → en → key */
  function lookup(key) {
    var chain = [info().code];
    if (info().code === 'en-GB') chain.push('en');
    if (chain.indexOf('en') < 0) chain.push('en');
    for (var i = 0; i < chain.length; i++) {
      var d = DICTS[chain[i]];
      if (d && Object.prototype.hasOwnProperty.call(d, key)) return d[key];
    }
    if (!missing[key]) { missing[key] = true; if (global.console) console.warn('[i18n] missing key:', key); }
    return null;
  }

  var pluralRules = {};
  function plural(n) {
    var loc = info().locale;
    try { return (pluralRules[loc] ||= new Intl.PluralRules(loc)).select(n); } catch (_) { return n === 1 ? 'one' : 'other'; }
  }

  function t(key, vars) {
    var v = lookup(key);
    if (v == null) return key.split('.').pop().replace(/_/g, ' ');
    if (typeof v === 'object') {
      var n = vars && typeof vars.count === 'number' ? vars.count : 0;
      v = v[n === 0 && v.zero != null ? 'zero' : plural(n)] || v.other || '';
    }
    if (vars) {
      v = v.replace(/\{(\w+)\}/g, function (m, k) {
        if (!(k in vars)) return m;
        return typeof vars[k] === 'number' ? num(vars[k]) : String(vars[k]);
      });
    }
    return v;
  }

  /* ------------------------------ formatting ------------------------------ */
  function num(n) { try { return new Intl.NumberFormat(info().locale).format(n); } catch (_) { return String(n); } }
  function parseStamp(s) {
    if (s instanceof Date) return s;
    if (typeof s === 'number') return new Date(s);
    if (!s) return null;
    var d = new Date(String(s).replace(' ', 'T'));
    return isNaN(d) ? null : d;
  }
  function date(s, opts) {
    var d = parseStamp(s);
    if (!d) return s || '';
    try { return new Intl.DateTimeFormat(info().locale, opts || { dateStyle: 'medium', timeStyle: 'short' }).format(d); } catch (_) { return String(s); }
  }
  function time(s) { return date(s, { hour: 'numeric', minute: '2-digit' }); }
  function relative(s) {
    var d = parseStamp(s);
    if (!d) return s || '';
    var secs = Math.round((d - new Date()) / 1000);
    var abs = Math.abs(secs);
    try {
      var rtf = new Intl.RelativeTimeFormat(info().locale, { numeric: 'auto' });
      if (abs < 60) return rtf.format(0, 'second');
      if (abs < 3600) return rtf.format(Math.round(secs / 60), 'minute');
      if (abs < 86400) return rtf.format(Math.round(secs / 3600), 'hour');
      if (abs < 7 * 86400) return rtf.format(Math.round(secs / 86400), 'day');
    } catch (_) {}
    return date(d, { month: 'short', day: 'numeric' });
  }

  /* ------------------------------ DOM apply ------------------------------- */
  function apply(root) {
    root = root || document;
    root.querySelectorAll('[data-i18n]').forEach(function (n) { n.textContent = t(n.getAttribute('data-i18n')); });
    root.querySelectorAll('[data-i18n-html]').forEach(function (n) { n.innerHTML = t(n.getAttribute('data-i18n-html')); });
    root.querySelectorAll('[data-i18n-attr]').forEach(function (n) {
      n.getAttribute('data-i18n-attr').split(';').forEach(function (pair) {
        var i = pair.indexOf(':');
        if (i > 0) n.setAttribute(pair.slice(0, i).trim(), t(pair.slice(i + 1).trim()));
      });
    });
    applyTitle();
  }
  function brandName() {
    var names = global.RawabiBrand && global.RawabiBrand.names;
    var b = names && (names[info().code.slice(0, 2)] || names.en);
    return b ? b.w1 + ' ' + b.w2 : 'Rawabi Notes';
  }
  function applyTitle() {
    var k = el.getAttribute('data-i18n-title');
    document.title = brandName() + (k ? ' — ' + t(k) : '');
  }

  function setDocAttrs() {
    var i = info();
    el.setAttribute('lang', i.code);
    el.setAttribute('dir', i.dir);
    // Language-specific typography: Japanese needs a CJK font (Arabic uses the brand's Alexandria).
    if (i.code === 'ja' && !document.getElementById('rw-font-ja')) {
      var l = document.createElement('link');
      l.id = 'rw-font-ja'; l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@300;400;500;600;700&display=swap';
      document.head.appendChild(l);
    }
  }

  /* --------------------------- loading & switching ------------------------ */
  function loadDict(file, cb) {
    if (!file || DICTS[codeOfFile(file)]) return cb && cb();
    var s = document.createElement('script');
    s.src = base + 'i18n/' + file + '.js';
    s.onload = function () { cb && cb(); };
    s.onerror = function () { cb && cb(); };
    document.head.appendChild(s);
  }
  function codeOfFile(file) { return file; }

  function changed() {
    setDocAttrs();
    apply();
    try { global.dispatchEvent(new CustomEvent('rawabi:language', { detail: { label: label, code: info().code } })); } catch (_) {}
  }

  function setLanguage(newLabel) {
    if (!LANGS[newLabel]) newLabel = DEFAULT;
    var s = readSettings();
    s.language = newLabel;
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch (_) {}
    label = newLabel;
    loadDict(info().file, changed);
  }

  // Another tab changed the language → follow it.
  global.addEventListener('storage', function (e) {
    if (e.key !== SETTINGS_KEY) return;
    var l = storedLabel();
    if (l !== label) { label = l; loadDict(info().file, changed); }
  });

  /* ------------------------------ boot ------------------------------------ */
  setDocAttrs();
  // Load the active dictionary synchronously while the <head> is parsing so the
  // first paint is already translated (same-origin, cached script).
  if (info().file && !DICTS[info().file] && document.readyState === 'loading') {
    document.write('<script src="' + base + 'i18n/' + info().file + '.js"><\/script>');
  }
  function boot() { apply(); el.classList.remove('rw-i18n-pending'); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  global.RawabiI18n = {
    t: t, register: register, apply: apply, setLanguage: setLanguage,
    num: num, date: date, time: time, relative: relative,
    language: function () { return label; },
    code: function () { return info().code; },
    locale: function () { return info().locale; },
    dir: function () { return info().dir; },
    languages: function () { return Object.keys(LANGS).map(function (k) { return { value: k, code: LANGS[k].code, native: LANGS[k].native, dir: LANGS[k].dir }; }); },
    missingKeys: function () { return Object.keys(missing); },
  };
  global.t = global.t || t;
})(window);
