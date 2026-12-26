/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          primary: '#064E3B',
          hover: '#053E2F',
          secondary: '#10A37F',
          accent: '#16A34A',
          sidebar: '#02261C',
          sand: '#E5ECE9',
          surface: '#F4F8F6',
          mint: '#E8F6EE',
          dark: '#0F172A',
        },
      },
      boxShadow: {
        card: '0 1px 3px rgba(15, 23, 42, 0.04), 0 1px 2px rgba(15, 23, 42, 0.02)',
      },
    },
  },
  plugins: [],
};
