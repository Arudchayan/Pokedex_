/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        primary: {
          300: 'rgba(var(--color-primary-300), <alpha-value>)',
          400: 'rgba(var(--color-primary-400), <alpha-value>)',
          500: 'rgba(var(--color-primary-500), <alpha-value>)',
          600: 'rgba(var(--color-primary-600), <alpha-value>)',
          DEFAULT: 'rgba(var(--color-primary-500), <alpha-value>)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
      },
      zIndex: {
        dropdown: '1000',
        sticky: '1020',
        fixed: '1030',
        'drawer-backdrop': '1030',
        drawer: '1035',
        'modal-backdrop': '1040',
        modal: '1050',
        popover: '1060',
        tooltip: '1070',
        'modal-elevated': '1080',
        notification: '1090',
      },
    },
  },
  plugins: [],
};
