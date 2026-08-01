---
name: Rawabi Notes
colors:
  surface: '#fff7fd'
  surface-dim: '#e0d7e0'
  surface-bright: '#fff7fd'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#faf1fa'
  surface-container: '#f4ebf4'
  surface-container-high: '#efe5ee'
  surface-container-highest: '#e9e0e8'
  on-surface: '#1e1a20'
  on-surface-variant: '#4b444d'
  inverse-surface: '#342f35'
  inverse-on-surface: '#f7eef7'
  outline: '#7d747d'
  outline-variant: '#cec3cd'
  surface-tint: '#71547d'
  primary: '#6e517a'
  on-primary: '#ffffff'
  primary-container: '#886994'
  on-primary-container: '#fffbff'
  inverse-primary: '#debaea'
  secondary: '#5e5e61'
  on-secondary: '#ffffff'
  secondary-container: '#e1dfe2'
  on-secondary-container: '#626265'
  tertiary: '#6c5376'
  on-tertiary: '#ffffff'
  tertiary-container: '#866b90'
  on-tertiary-container: '#fffbff'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#f7d8ff'
  primary-fixed-dim: '#debaea'
  on-primary-fixed: '#291036'
  on-primary-fixed-variant: '#583c64'
  secondary-fixed: '#e4e2e5'
  secondary-fixed-dim: '#c7c6c9'
  on-secondary-fixed: '#1b1b1e'
  on-secondary-fixed-variant: '#464749'
  tertiary-fixed: '#f7d9ff'
  tertiary-fixed-dim: '#dbbce5'
  on-tertiary-fixed: '#281332'
  on-tertiary-fixed-variant: '#563e60'
  background: '#fff7fd'
  on-background: '#1e1a20'
  surface-variant: '#e9e0e8'
typography:
  display:
    fontFamily: Geist
    fontSize: 48px
    fontWeight: '600'
    lineHeight: '1.1'
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Geist
    fontSize: 32px
    fontWeight: '600'
    lineHeight: '1.2'
    letterSpacing: -0.01em
  headline-lg-mobile:
    fontFamily: Geist
    fontSize: 24px
    fontWeight: '600'
    lineHeight: '1.2'
  headline-md:
    fontFamily: Geist
    fontSize: 24px
    fontWeight: '500'
    lineHeight: '1.3'
  body-lg:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '400'
    lineHeight: '1.6'
  body-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: '1.5'
  body-sm:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: '1.5'
  label-md:
    fontFamily: Geist
    fontSize: 14px
    fontWeight: '500'
    lineHeight: '1'
    letterSpacing: 0.01em
  label-sm:
    fontFamily: Geist
    fontSize: 12px
    fontWeight: '500'
    lineHeight: '1'
    letterSpacing: 0.02em
rounded:
  sm: 0.125rem
  DEFAULT: 0.25rem
  md: 0.375rem
  lg: 0.5rem
  xl: 0.75rem
  full: 9999px
spacing:
  base: 4px
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 40px
  container-max: 1200px
  gutter: 24px
  margin-mobile: 16px
---

## Brand & Style
The design system embodies a "High-End Utility" aesthetic, merging the meticulous precision of developer tools like Linear with the expansive, calm workspace feel of Notion. The brand personality is sophisticated, disciplined, and quiet, designed to recede and let user content take center stage. 

The style is rooted in **Minimalism** with a heavy emphasis on structural hierarchy. It utilizes a restrained purple-toned palette to evoke a sense of creative focus and professional reliability. The interface relies on generous white space, rigorous grid alignment, and micro-interactions to provide a premium feel without visual clutter.

## Colors
The palette is centered around a sophisticated Muted Amethyst (#9D7DA9). This primary accent is used sparingly for key actions and focus states to maintain a calm environment.

- **Primary:** Used for primary buttons, active states, and critical brand moments.
- **Secondary/Surface Tones:** A series of cool, purple-tinted greys replace standard neutrals to create a cohesive, branded atmosphere. 
- **Hierarchy:** High-contrast text (#1A161C) ensures maximum readability against pure white backgrounds, while secondary text uses a desaturated purple-grey to reduce visual weight.
- **Functional:** Success, warning, and error states should be slightly desaturated to match the tonal quality of the primary brand color.

## Typography
The typography system uses a pairing of **Geist** for structural elements (headings, UI labels, buttons) and **Inter** for long-form content. 

- **Geist** provides a technical, precise feel that aligns with the SaaS aesthetic. It should be used for all "chrome" and navigational elements.
- **Inter** is utilized for the core note-taking experience, providing a neutral and highly readable canvas for user data.
- **Scale:** Maintain tight line heights for headings to keep them impactful, while expanding line heights for body text to 1.5x or 1.6x to improve legibility in dense notes.

## Layout & Spacing
The layout follows a **Fluid Grid** model with fixed maximum constraints for content readability. 

- **Grid:** A 12-column grid is used for desktop views, transitioning to a single-column stack on mobile. 
- **Rhythm:** An 8pt linear scale governs all padding and margins. 
- **Sidebars:** Navigation sidebars should be fixed width (240px - 280px) while the main editor canvas remains fluid with a max-width of 800px for optimal line lengths.
- **Negative Space:** Use `xl` (40px) spacing between major sections to emphasize the minimalist, "airy" feel.

## Elevation & Depth
This design system avoids heavy shadows in favor of **Tonal Layers** and **Low-Contrast Outlines**.

- **Level 0 (Base):** Pure white (#FFFFFF) for the primary editor or workspace.
- **Level 1 (Subtle):** Surface-alt (#F4F2F5) used for sidebars or secondary panels to create clear separation without shadows.
- **Level 2 (Floating):** For modals and dropdowns, use a very soft, highly diffused shadow (0px 4px 20px rgba(26, 22, 28, 0.05)) combined with a 1px solid border (#E5E1E6).
- **Interactive Depth:** On hover, cards or interactive elements should transition their background color to a slightly darker tint rather than increasing shadow depth.

## Shapes
The shape language is **Soft** and restrained. 

- **Standard UI Elements:** Buttons, input fields, and small cards use a 0.25rem (4px) radius. This provides a clean, professional look that feels organized.
- **Large Components:** Modals and main content containers use a 0.75rem (12px) radius to soften the overall appearance of the interface.
- **Circular elements:** Only used for avatars or status indicators to distinguish them from functional UI components.

## Components
- **Buttons:** Primary buttons use the #9D7DA9 background with white text. Ghost buttons use #625B66 text with a subtle #F4F2F5 hover state. Use `label-md` for button text.
- **Input Fields:** 1px solid border (#E5E1E6). On focus, the border changes to #9D7DA9 with a 2px outer "glow" using a 10% opacity version of the primary color.
- **Cards:** No shadows. Use a 1px solid border (#E5E1E6) and a slightly off-white background (#FCFBFC).
- **Chips/Labels:** Small, 4px rounded corners. Background should be `accent-subtle` (#EBE4ED) with `text-secondary` (#625B66) typography.
- **Sidebar Nav:** High-density list items. Active state uses a vertical 2px pill on the left edge in #9D7DA9 and a background color of #EBE4ED.
- **Lists:** Clean lines, no dividers between items unless the content is data-heavy; use whitespace (16px) to define boundaries instead.