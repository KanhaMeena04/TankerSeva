/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          primary: '#013328',
          secondary: '#CC8B65',
          accent: '#013328',
          sand: '#E3DCD2',
          surface: '#F7F4EF',
          dark: '#100C0D',
        },
      },
    },
  },
  plugins: [],
};
