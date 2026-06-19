/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        az: {
          950: '#060B16',
          900: '#080E1C',
          850: '#0A1120',
          800: '#0D1627',
          750: '#0F1B2E',
          700: '#111E31',
          600: '#1A2D47',
          500: '#243D5C',
          400: '#2B4D70',
          300: '#4A6080',
          200: '#6A8AAA',
          100: '#94B4C8',
        },
      },
    },
  },
  plugins: [],
};
