/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          primary: '#8135ca',
          secondary: '#7eca35',
          ink: '#1f1530',
          soft: '#f7f2fc',
          mist: '#efe6f8',
        },
      },
      boxShadow: {
        glow: '0 24px 80px rgba(129, 53, 202, 0.16)',
      },
      backgroundImage: {
        'hero-grid':
          'radial-gradient(circle at top, rgba(126, 202, 53, 0.18), transparent 28%), linear-gradient(135deg, rgba(129, 53, 202, 0.09), transparent 55%)',
      },
    },
  },
  plugins: [],
};
