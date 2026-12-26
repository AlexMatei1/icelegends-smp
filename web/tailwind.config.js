/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        aurora: {
          bg: '#020810',
          surface: '#071426',
          elevated: '#0B1D36',
          cyan: '#64DFDF',
          frost: '#7DD3FC',
          gold: '#FFD580',
          mint: '#64FFDA',
          crimson: '#FF5E7E',
          mythic: '#D946EF',
          violet: '#818CF8',
          text: '#F1F5F9',
          muted: '#94A3B8',
        },
      },
      fontFamily: {
        display: ['"Exo 2"', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        aurora: '0 0 28px -8px rgba(100, 223, 223, 0.22)',
        gold: '0 0 24px -8px rgba(255, 213, 128, 0.25)',
        mythic: '0 0 24px -8px rgba(217, 70, 239, 0.30)',
      },
    },
  },
  plugins: [],
};
