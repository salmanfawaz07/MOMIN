import type { Config } from 'tailwindcss';
const c = (v: string) => `rgb(var(--${v}) / <alpha-value>)`;
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: { bg: c('bg'), surface: c('surface'), elevated: c('elevated'), fg: c('fg'), muted: c('muted'), gold: c('gold'), 'gold-ink': c('gold-ink'), walnut: c('walnut'), line: c('line'), danger: c('danger'), ok: c('ok') },
      fontFamily: { serif: ['var(--font-serif)', 'Georgia', 'serif'], sans: ['var(--font-sans)', 'system-ui', 'sans-serif'] },
      borderRadius: { DEFAULT: '6px', md: '8px', lg: '12px' },
      boxShadow: { soft: '0 1px 0 rgb(var(--line) / 0.04), 0 12px 32px -16px rgb(0 0 0 / 0.45)' },
      keyframes: { rise: { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'none' } }, fade: { from: { opacity: '0' }, to: { opacity: '1' } }, slide: { from: { transform: 'translateX(100%)' }, to: { transform: 'none' } }, sheet: { from: { transform: 'translateY(100%)' }, to: { transform: 'none' } } },
      animation: { rise: 'rise .5s cubic-bezier(.2,.7,.2,1) both', fade: 'fade .3s ease both', slide: 'slide .28s cubic-bezier(.2,.7,.2,1) both', sheet: 'sheet .28s cubic-bezier(.2,.7,.2,1) both' },
    },
  },
  plugins: [],
};
export default config;
