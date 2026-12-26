/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        citadel: {
          bg: '#0B0F17',
          slate: '#121826',
          elevated: '#182133',
          recessed: '#0A0E16',
          line: '#2A3447',
          text: '#EAE6DC',
          muted: '#9EA8B8',
          dim: '#6B7689',
        },
        gold: {
          DEFAULT: '#D4AF37',
          bright: '#F3D58D',
          muted: '#A6872B',
          bronze: '#7A5E1A',
          deep: '#4D3A10',
        },
        frost: {
          DEFAULT: '#7CC6FE',
          tint: '#CBE8FF',
          deep: '#2C4B68',
        },
        wax: {
          DEFAULT: '#C83E4D',
          bright: '#E36875',
          deep: '#7A1F2A',
        },
        herb: {
          DEFAULT: '#3FA37A',
          bright: '#62C79D',
          deep: '#215741',
        },
        rune: {
          DEFAULT: '#9B6BCE',
          bright: '#C4A0EC',
          deep: '#533575',
        },
      },
      fontFamily: {
        display: ['Cinzel', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        stone: '0 14px 36px -14px rgba(2, 4, 8, 0.85), inset 0 1px 0 rgba(243, 213, 141, 0.14)',
        'stone-lg': '0 22px 54px -16px rgba(2, 4, 8, 0.92), inset 0 1px 0 rgba(243, 213, 141, 0.2)',
        gold: '0 0 22px -6px rgba(212, 175, 55, 0.28)',
        frost: '0 0 22px -6px rgba(124, 198, 254, 0.24)',
        rune: '0 0 22px -6px rgba(155, 107, 206, 0.30)',
      },
    },
  },
  plugins: [],
};
