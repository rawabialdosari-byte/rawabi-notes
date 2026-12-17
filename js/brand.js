/* ============================================================================
 * Rawabi Notes — official brand logo (RawabiBrand)
 * ----------------------------------------------------------------------------
 * Source of truth: rawabi-notes-logo.html (approved brand identity). The mark
 * symbols, gradients, colours, typography and language mapping below are taken
 * from that file unchanged. Logo styles live in css/styles.css (".rn-logo").
 *
 * Language: the logo follows <html lang>, which js/theme.js sets from the
 * app's Display Language setting. When the language changes, every logo on the
 * page updates automatically (MutationObserver, as in the brand file).
 *
 * Usage:
 *   RawabiBrand.logo({ size: 24 })            → full lockup (mark + name) HTML
 *   RawabiBrand.mark({ size: 32 })            → mark only HTML
 *   <span data-rw-logo data-size="48"></span>  → placeholder filled on load
 *   <span data-rw-logo="mark" data-size="64"></span>
 * ========================================================================== */
(function (global) {
  'use strict';

  /* Mark definitions (from the brand file): included once per page. */
  var DEFS =
    '<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false" id="rn-defs">' +
      '<defs>' +
        '<linearGradient id="rn-grad" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0" stop-color="#8C67A1"/><stop offset="1" stop-color="#4E3060"/>' +
        '</linearGradient>' +
        '<linearGradient id="rn-grad-dark" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0" stop-color="#F6EEF9"/><stop offset="1" stop-color="#CBB2D6"/>' +
        '</linearGradient>' +
        '<symbol id="rn-mark" viewBox="0 0 120 120">' +
          '<path d="M34 16H86Q100 16 100 30V92Q100 106 86 106H34Q20 106 20 92V30Q20 16 34 16Z" fill="url(#rn-grad)"/>' +
          '<path d="M68 8H84V60L76 52L68 60Z" fill="#E4D4EA"/>' +
          '<g stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity=".9">' +
            '<path d="M34 42H56M34 58H56M34 74H86M34 90H72"/>' +
          '</g>' +
        '</symbol>' +
        '<symbol id="rn-mark-dark" viewBox="0 0 120 120">' +
          '<path d="M34 16H86Q100 16 100 30V92Q100 106 86 106H34Q20 106 20 92V30Q20 16 34 16Z" fill="url(#rn-grad-dark)"/>' +
          '<path d="M68 8H84V60L76 52L68 60Z" fill="#7E5A8E"/>' +
          '<g stroke="#2E1B36" stroke-width="4" stroke-linecap="round" opacity=".9">' +
            '<path d="M34 42H56M34 58H56M34 74H86M34 90H72"/>' +
          '</g>' +
        '</symbol>' +
      '</defs>' +
    '</svg>';

  /* Brand name per language (from the brand file). Add a line for each new language. */
  var RN_BRAND = {
    en: { w1: 'Rawabi', w2: 'Notes',  script: 'latin'  },
    ar: { w1: 'روابي',  w2: 'نوت',    script: 'arabic' },
    es: { w1: 'Rawabi', w2: 'Notas',  script: 'latin'  },
    tr: { w1: 'Rawabi', w2: 'Notlar', script: 'latin'  }
  };
  var RTL = ['ar', 'fa', 'ur', 'he'];

  function current() {
    var lang = (document.documentElement.lang || 'en').slice(0, 2);
    return { lang: lang, t: RN_BRAND[lang] || RN_BRAND.en };
  }

  function ensureDefs() {
    if (document.getElementById('rn-defs') || !document.body) return;
    document.body.insertAdjacentHTML('afterbegin', DEFS);
  }

  /* The mark: light symbol in light theme, the brand file's dark symbol in dark theme. */
  function markSvgs() {
    return '<svg class="rn-mark rn-mark-light" aria-hidden="true" focusable="false"><use href="#rn-mark"/></svg>' +
           '<svg class="rn-mark rn-mark-on-dark" aria-hidden="true" focusable="false"><use href="#rn-mark-dark"/></svg>';
  }
  // The accessible name sits on the wrapper so it survives the light/dark swap.
  function label(name) { return name ? ' role="img" aria-label="' + name + '"' : ' aria-hidden="true"'; }

  function logo(opts) {
    opts = opts || {};
    ensureDefs();
    var c = current(), t = c.t;
    var size = opts.size ? ' style="font-size:' + opts.size + 'px"' : '';
    var dir = RTL.indexOf(c.lang) >= 0 ? 'rtl' : 'ltr';
    return '<span class="rn-logo' + (opts.className ? ' ' + opts.className : '') + '" data-script="' + t.script + '" dir="' + dir + '"' + size + label(t.w1 + ' ' + t.w2) + '>' +
             markSvgs() +
             '<span class="rn-name" aria-hidden="true"><b data-rn="w1">' + t.w1 + '</b> <span data-rn="w2">' + t.w2 + '</span></span>' +
           '</span>';
  }

  function mark(opts) {
    opts = opts || {};
    ensureDefs();
    var t = current().t;
    var size = opts.size ? ' style="font-size:' + opts.size + 'px"' : '';
    return '<span class="rn-logo rn-logo-mark"' + size + label(opts.decorative ? '' : t.w1 + ' ' + t.w2) + '>' + markSvgs() + '</span>';
  }

  /* Updates every logo to the current <html lang> (page titles: js/i18n.js). */
  function rnApplyBrand() {
    var c = current(), t = c.t, name = t.w1 + ' ' + t.w2;
    var dir = RTL.indexOf(c.lang) >= 0 ? 'rtl' : 'ltr';
    document.querySelectorAll('.rn-logo').forEach(function (el) {
      var w1 = el.querySelector('[data-rn="w1"]'), w2 = el.querySelector('[data-rn="w2"]');
      if (w1) w1.textContent = t.w1;
      if (w2) w2.textContent = t.w2;
      if (w1) { el.dataset.script = t.script; el.setAttribute('dir', dir); }
      if (el.getAttribute('role') === 'img') el.setAttribute('aria-label', name);
    });
  }

  function render(root) {
    ensureDefs();
    (root || document).querySelectorAll('[data-rw-logo]').forEach(function (el) {
      if (el.dataset.rwLogoDone) return;
      var size = el.getAttribute('data-size') ? +el.getAttribute('data-size') : 0;
      el.innerHTML = el.getAttribute('data-rw-logo') === 'mark' ? mark({ size: size }) : logo({ size: size });
      el.dataset.rwLogoDone = '1';
    });
    rnApplyBrand();
  }

  /* The app changes <html lang> (Settings → Display Language); logos follow automatically. */
  new MutationObserver(rnApplyBrand)
    .observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

  global.RawabiBrand = { logo: logo, mark: mark, render: render, apply: rnApplyBrand, names: RN_BRAND };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { render(); });
  else render();
})(window);
