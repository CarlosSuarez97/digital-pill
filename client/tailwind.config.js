/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          primary: 'rgb(var(--color-brand-primary) / <alpha-value>)',
          secondary: 'rgb(var(--color-brand-secondary) / <alpha-value>)',
          ink: 'rgb(var(--color-brand-ink) / <alpha-value>)',
          soft: 'rgb(var(--color-brand-soft) / <alpha-value>)',
          mist: 'rgb(var(--color-brand-mist) / <alpha-value>)',
        },
      },
      boxShadow: {
        glow: '0 24px 80px rgb(var(--color-shadow-glow) / 0.16)',
      },
      backgroundImage: {
        'hero-grid':
          'radial-gradient(circle at top, rgb(var(--color-brand-secondary) / 0.18), transparent 28%), linear-gradient(135deg, rgb(var(--color-brand-primary) / 0.09), transparent 55%)',
      },
    },
  },
  plugins: [],
};
