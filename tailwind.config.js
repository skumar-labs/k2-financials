import typography from '@tailwindcss/typography';

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        teal: '#1E5552',
        dark: '#0F2F2D',
        accent: '#3DDC84',
        gold: '#C9A24A',
        cream: '#F7F5F0',
        'light-teal': '#E2F0EB',
        muted: '#647572',
      },
      fontFamily: {
        display: ['Manrope', 'sans-serif'],
      },
    },
  },
  plugins: [typography],
};
