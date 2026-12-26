/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#0A0A0A',
        surface: '#121212',
        elevated: '#161616',
        borderline: '#2F2F2F',
        violetx: {
          DEFAULT: '#7B00FF',
          deep: '#5500B1',
          glow: '#910BE1',
          soft: '#EDE8FF',
        },
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'Geist', 'system-ui', 'sans-serif'],
        sans: ['Geist', 'system-ui', 'sans-serif'],
        mono: ['"Geist Mono"', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
}
