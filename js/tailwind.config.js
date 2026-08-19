/* ============================================================================
 * Rawabi Notes — Tailwind design tokens (Play CDN configuration)
 * ----------------------------------------------------------------------------
 * A 1:1 translation of DESIGN.md so every screen renders exactly as designed.
 * Loaded immediately after the Tailwind CDN script on every page:
 *
 *   <script src="https://cdn.tailwindcss.com?plugins=forms,container-queries"></script>
 *   <script src="js/tailwind.config.js"></script>
 *
 * Colours are defined as `rgb(var(--tw-token) / <alpha-value>)` so that BOTH
 * solid utilities (`bg-primary`) AND opacity modifiers (`bg-primary/10`,
 * `border-outline-variant/30`) keep resolving correctly — while every token is
 * now driven by a CSS variable, which is what makes light/dark theming and
 * accent switching possible from one place (see css/styles.css :root and
 * html[data-theme="dark"]). Everything stays under `extend` so Tailwind's own
 * utilities (bg-white, text-green-600, rounded-2xl, …) remain available.
 * ========================================================================== */
(function () {
  // Helper: token name -> "rgb(var(--tw-name) / <alpha-value>)".
  var v = function (name) { return 'rgb(var(--tw-' + name + ') / <alpha-value>)'; };
  var TOKENS = [
    'surface', 'surface-dim', 'surface-bright',
    'surface-container-lowest', 'surface-container-low', 'surface-container',
    'surface-container-high', 'surface-container-highest', 'surface-variant',
    'on-surface', 'on-surface-variant', 'inverse-surface', 'inverse-on-surface',
    'outline', 'outline-variant', 'surface-tint', 'background', 'on-background',
    'primary', 'on-primary', 'primary-container', 'on-primary-container', 'inverse-primary',
    'secondary', 'on-secondary', 'secondary-container', 'on-secondary-container',
    'tertiary', 'on-tertiary', 'tertiary-container', 'on-tertiary-container',
    'error', 'on-error', 'error-container', 'on-error-container',
    'primary-fixed', 'primary-fixed-dim', 'on-primary-fixed', 'on-primary-fixed-variant',
    'secondary-fixed', 'secondary-fixed-dim', 'on-secondary-fixed', 'on-secondary-fixed-variant',
    'tertiary-fixed', 'tertiary-fixed-dim', 'on-tertiary-fixed', 'on-tertiary-fixed-variant',
  ];
  var colors = {};
  TOKENS.forEach(function (t) { colors[t] = v(t); });

  tailwind.config = {
  theme: {
    extend: {
      colors: colors,

      // Geist for chrome/structure, Inter for long-form content.
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Geist', 'ui-sans-serif', 'sans-serif'],
        'headline-lg': ['Geist', 'ui-sans-serif', 'sans-serif'],
        'headline-md': ['Geist', 'ui-sans-serif', 'sans-serif'],
        'body-lg': ['Inter', 'ui-sans-serif', 'sans-serif'],
        'body-md': ['Inter', 'ui-sans-serif', 'sans-serif'],
        'body-sm': ['Inter', 'ui-sans-serif', 'sans-serif'],
        'label-md': ['Geist', 'ui-sans-serif', 'sans-serif'],
        'label-sm': ['Geist', 'ui-sans-serif', 'sans-serif'],
      },

      // Each token carries its line-height / letter-spacing / weight, so
      // `text-display` alone is correct; explicit `font-bold` still overrides
      // (fontWeight utilities are emitted after fontSize by Tailwind).
      fontSize: {
        display: ['48px', { lineHeight: '1.1', letterSpacing: '-0.02em', fontWeight: '600' }],
        'headline-lg': ['32px', { lineHeight: '1.2', letterSpacing: '-0.01em', fontWeight: '600' }],
        'headline-md': ['24px', { lineHeight: '1.3', fontWeight: '500' }],
        'body-lg': ['18px', { lineHeight: '1.6', fontWeight: '400' }],
        'body-md': ['16px', { lineHeight: '1.5', fontWeight: '400' }],
        'body-sm': ['14px', { lineHeight: '1.5', fontWeight: '400' }],
        'label-md': ['14px', { lineHeight: '1', letterSpacing: '0.01em', fontWeight: '500' }],
        'label-sm': ['12px', { lineHeight: '1', letterSpacing: '0.02em', fontWeight: '500' }],
      },

      // 8pt-based rhythm (xl/2xl/3xl extend the scale for section spacing).
      spacing: {
        base: '4px',
        xs: '4px',
        sm: '8px',
        md: '16px',
        lg: '24px',
        xl: '40px',
        '2xl': '64px',
        '3xl': '96px',
        gutter: '24px',
        'margin-mobile': '16px',
      },

      maxWidth: {
        'container-max': '1200px',
      },

      borderRadius: {
        sm: '0.125rem',
        DEFAULT: '0.25rem',
        md: '0.375rem',
        lg: '0.5rem',
        xl: '0.75rem',
        full: '9999px',
      },
    },
  },
  };
})();
