/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0E110F',
        charcoal: '#141916',
        graphite: '#1B221E',
        signal: {
          DEFAULT: '#22C55E',
          bright: '#34D399',
          dark: '#16A34A',
          dim: '#0E2417',
        },
        paper: '#F4F4F1',
        draft: '#E2E2DC',
      },
      fontFamily: {
        display: ['"Inter"', 'system-ui', 'sans-serif'],
        sans: ['"Inter"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
}
