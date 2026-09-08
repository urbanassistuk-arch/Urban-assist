// Tailwind preset shared across all three apps.
// Matches the Urban Assist design system (DESIGN-customer.md).

/** @type {import('tailwindcss').Config} */
module.exports = {
  theme: {
    extend: {
      colors: {
        bg: 'rgb(var(--bg) / <alpha-value>)',
        ink: 'rgb(var(--ink) / <alpha-value>)',
        charcoal: 'rgb(var(--charcoal) / <alpha-value>)',
        brand: 'rgb(var(--brand) / <alpha-value>)',
        'brand-strong': 'rgb(var(--brand-strong) / <alpha-value>)',
        accent: 'rgb(var(--accent) / <alpha-value>)',
        'accent-hover': 'rgb(var(--accent-hover) / <alpha-value>)',
        'on-accent': 'rgb(var(--on-accent) / <alpha-value>)',
        success: 'rgb(var(--success) / <alpha-value>)',
        danger: 'rgb(var(--danger) / <alpha-value>)',
        amber: 'rgb(var(--amber) / <alpha-value>)',
        muted: 'rgb(var(--muted) / <alpha-value>)',
        hairline: 'rgb(var(--hairline) / <alpha-value>)',
        'input-border': 'rgb(var(--input-border) / <alpha-value>)',
        'footer-muted': 'rgb(var(--footer-muted) / <alpha-value>)',
        'footer-faint': 'rgb(var(--footer-faint) / <alpha-value>)',
        'surface-sunk': 'rgb(var(--surface-sunk) / <alpha-value>)',
        // AA-safe text variants — use these whenever accent/success/amber
        // carries text below 18px bold.
        'accent-deep': 'rgb(var(--accent-deep) / <alpha-value>)',
        'accent-deep-hover': 'rgb(var(--accent-deep-hover) / <alpha-value>)',
        'success-deep': 'rgb(var(--success-deep) / <alpha-value>)',
        'success-deeper': 'rgb(var(--success-deeper) / <alpha-value>)',
        'amber-deeper': 'rgb(var(--amber-deeper) / <alpha-value>)',
        'amber-deep': 'rgb(var(--amber-deep) / <alpha-value>)',
        'ember-50': 'rgb(var(--ember-50) / <alpha-value>)',
        'ember-100': 'rgb(var(--ember-100) / <alpha-value>)',
        'marine-50': 'rgb(var(--marine-50) / <alpha-value>)',
        'marine-100': 'rgb(var(--marine-100) / <alpha-value>)',
      },
      // Type scale (PR2): fontSize WITHOUT line-height so the codemod
      // (scripts/codemod-text-scale.mjs) is a pixel-identical rename — no
      // layout shift. Tailwind's own text-xs/sm/base/xl/2xl stay untouched.
      fontSize: {
        caption: '11px',
        meta: '12px',
        'body-sm': '13px',
        body: '15px',
        lead: '17px',
        'title-xs': '18px',
        'title-sm': '22px',
        title: '26px',
        'title-md': '28px',
        'display-sm': '30px',
        'display-xs': '32px',
        display: '36px',
        'display-lg': '58px',
      },
      transitionDuration: {
        fast: '150ms',
        base: '250ms',
      },
      transitionTimingFunction: {
        'out-soft': 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      zIndex: {
        tabbar: '40',
        sticky: '45',
        header: '50',
        sheet: '60',
        modal: '60',
        toast: '70',
      },
      keyframes: {
        'sheet-up': {
          from: { transform: 'translateY(100%)' },
          to: { transform: 'translateY(0)' },
        },
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'toast-in': {
          from: { opacity: '0', transform: 'translateY(0.5rem)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        // Stroke-draw for the booking-success check. The path length is
        // normalised with pathLength="100", so the offset is always 100→0.
        'draw-circle': {
          from: { 'stroke-dashoffset': '100' },
          to: { 'stroke-dashoffset': '0' },
        },
        'draw-check': {
          from: { 'stroke-dashoffset': '100' },
          to: { 'stroke-dashoffset': '0' },
        },
        'pop-in': {
          '0%': { opacity: '0', transform: 'scale(0.94)' },
          '60%': { opacity: '1', transform: 'scale(1.02)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-8px)' },
        },
      },
      animation: {
        'sheet-up': 'sheet-up 250ms cubic-bezier(0.22, 1, 0.36, 1)',
        'fade-in': 'fade-in 150ms ease-out',
        'toast-in': 'toast-in 150ms cubic-bezier(0.22, 1, 0.36, 1)',
        'draw-circle': 'draw-circle 500ms cubic-bezier(0.22, 1, 0.36, 1) 150ms forwards',
        'draw-check': 'draw-check 320ms cubic-bezier(0.22, 1, 0.36, 1) 520ms forwards',
        'pop-in': 'pop-in 320ms cubic-bezier(0.22, 1, 0.36, 1) both',
        float: 'float 6s ease-in-out infinite',
        'float-late': 'float 7s ease-in-out 1.2s infinite',
      },
      // --font-sans / --font-mono are set by next/font in each app's root layout;
      // the literal family names stay as the fallback for any surface without it.
      fontFamily: {
        sans: ['var(--font-sans)', 'Outfit', 'system-ui', 'sans-serif'],
        display: ['var(--font-sans)', 'Outfit', 'system-ui', 'sans-serif'],
        body: ['var(--font-sans)', 'Outfit', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', '"JetBrains Mono"', 'ui-monospace', 'monospace'],
        'mono-utility': ['var(--font-mono)', '"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        xl: '14px',
        '2xl': '18px',
        '3xl': '24px',
      },
      screens: {
        xs: '360px',
        sm: '640px',
        lg: '1024px',
        '2xl': '1440px',
      },
      boxShadow: {
        card: '0 4px 14px rgba(9,38,52,0.05)',
        hero: '0 8px 24px rgba(9,38,52,0.06)',
      },
      maxWidth: {
        page: '1440px',
      },
    },
  },
  plugins: [],
};
