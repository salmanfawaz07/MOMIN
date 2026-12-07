import type { Config } from 'tailwindcss';
const c = (v: string) => `rgb(var(--${v}) / <alpha-value>)`;
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: c('bg'), surface: c('surface'), elevated: c('elevated'), fg: c('fg'), muted: c('muted'),
        forest: c('forest'), ivory: c('ivory'), sage: c('sage'), emerald: c('emerald'), 'emerald-dark': c('emerald-dark'),
        accent: c('accent'), 'accent-ink': c('accent-ink'), 'accent-strong': c('accent-strong'),
        sky: c('sky'), 'sky-strong': c('sky-strong'), violet: c('violet'), 'violet-strong': c('violet-strong'),
        amber: c('amber'), 'amber-strong': c('amber-strong'), line: c('line'), danger: c('danger'), ok: c('ok'),
      },
      fontFamily: { serif: ['var(--font-serif)', 'Georgia', 'serif'], sans: ['var(--font-sans)', 'system-ui', 'sans-serif'] },
      borderRadius: { DEFAULT: '6px', md: '8px', lg: '12px' },
      boxShadow: { soft: 'inset 0 1px 0 rgb(var(--line) / 0.05), 0 16px 40px -24px rgb(0 0 0 / 0.55)' },
      keyframes: { rise: { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'none' } }, fade: { from: { opacity: '0' }, to: { opacity: '1' } }, slide: { from: { transform: 'translateX(100%)' }, to: { transform: 'none' } }, sheet: { from: { transform: 'translateY(100%)' }, to: { transform: 'none' } } },
      animation: { rise: 'rise .5s cubic-bezier(.2,.7,.2,1) both', fade: 'fade .3s ease both', slide: 'slide .28s cubic-bezier(.2,.7,.2,1) both', sheet: 'sheet .28s cubic-bezier(.2,.7,.2,1) both' },
    },
  },
  plugins: [],
};
export default config;
