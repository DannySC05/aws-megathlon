module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        noche: { 950: '#050a1c', 900: '#080f26', 800: '#0c1736', 700: '#12214a', 600: '#1b2f66' },
        hielo: { 300: '#9fd8ff', 400: '#6cc3ff', 500: '#38aaf5' },
        navidad: { 500: '#d3182f', 600: '#b3122a' },
      },
      fontFamily: { sans: ['Inter', 'system-ui', 'Segoe UI', 'sans-serif'] },
    },
  },
};
