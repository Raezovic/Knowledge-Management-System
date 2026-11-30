/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        serif: ['"Fraunces"', 'Georgia', ' Cambria', 'serif'],
        sans: ['"Plus Jakarta Sans"', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        palette: {
          navy: '#244855',
          navyDark: '#19333D',
          navyLight: '#2F5D6E',
          coral: '#E64833',
          coralHover: '#D13B27',
          umber: '#874F41',
          umberLight: '#A36353',
          sage: '#90AEAD',
          sageLight: '#D8E5E4',
          sageMuted: '#6A8B8A',
          cream: '#FBE9D0',
          creamSoft: '#FDF6EC',
          creamWarm: '#F5DEC0',
        },
      },
      boxShadow: {
        editorial: '0 10px 30px -10px rgba(36, 72, 85, 0.12)',
        editorialHover: '0 18px 40px -12px rgba(36, 72, 85, 0.2)',
      },
    },
  },
  plugins: [],
};
