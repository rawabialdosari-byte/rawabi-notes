/* ============================================================================
 * Rawabi Notes — Tailwind design tokens (Play CDN configuration)
 * ----------------------------------------------------------------------------
 * A 1:1 translation of DESIGN.md so every screen renders exactly as designed.
 * Loaded immediately after the Tailwind CDN script on every page:
 *
 *   <script src="https://cdn.tailwindcss.com?plugins=forms,container-queries"></script>
 *   <script src="js/tailwind.config.js"></script>
 *
 * Colours are kept as hex here (not CSS variables) so opacity modifiers such as
 * `bg-primary/10` and `border-outline-variant/30` resolve correctly.
 * Everything is placed under `extend` so Tailwind's own utilities
 * (bg-white, text-green-600, rounded-2xl, …) remain available.
 * ========================================================================== */
tailwind.config = {
  theme: {
    extend: {
      colors: {
        // Surfaces & neutrals
        surface: '#fff7fd',
        'surface-dim': '#e0d7e0',
        'surface-bright': '#fff7fd',
        'surface-container-lowest': '#ffffff',
        'surface-container-low': '#faf1fa',
        'surface-container': '#f4ebf4',
        'surface-container-high': '#efe5ee',
        'surface-container-highest': '#e9e0e8',
        'surface-variant': '#e9e0e8',
        'on-surface': '#1e1a20',
        'on-surface-variant': '#4b444d',
        'inverse-surface': '#342f35',
        'inverse-on-surface': '#f7eef7',
        outline: '#7d747d',
        'outline-variant': '#cec3cd',
        'surface-tint': '#71547d',
        background: '#fff7fd',
        'on-background': '#1e1a20',

        // Primary (muted amethyst)
        primary: '#6e517a',
        'on-primary': '#ffffff',
        'primary-container': '#886994',
        'on-primary-container': '#fffbff',
        'inverse-primary': '#debaea',

        // Secondary (cool purple-grey)
        secondary: '#5e5e61',
        'on-secondary': '#ffffff',
        'secondary-container': '#e1dfe2',
        'on-secondary-container': '#626265',

        // Tertiary
        tertiary: '#6c5376',
        'on-tertiary': '#ffffff',
        'tertiary-container': '#866b90',
        'on-tertiary-container': '#fffbff',

        // Error
        error: '#ba1a1a',
        'on-error': '#ffffff',
        'error-container': '#ffdad6',
        'on-error-container': '#93000a',

        // Fixed accent tones
        'primary-fixed': '#f7d8ff',
        'primary-fixed-dim': '#debaea',
        'on-primary-fixed': '#291036',
        'on-primary-fixed-variant': '#583c64',
        'secondary-fixed': '#e4e2e5',
        'secondary-fixed-dim': '#c7c6c9',
        'on-secondary-fixed': '#1b1b1e',
        'on-secondary-fixed-variant': '#464749',
        'tertiary-fixed': '#f7d9ff',
        'tertiary-fixed-dim': '#dbbce5',
        'on-tertiary-fixed': '#281332',
        'on-tertiary-fixed-variant': '#563e60',
      },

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
