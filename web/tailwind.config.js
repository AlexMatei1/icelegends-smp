export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ice: {
          bg: '#020810',
          surface: '#071426',
          cyan: '#64DFDF',
          blue: '#4EA8DE',
          gold: '#FFD580',
          mint: '#64FFDA',
          mythic: '#D946EF',
        },
      },
      fontFamily: {
        display: ['"Exo 2"', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
