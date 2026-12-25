/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#050811',
          900: '#080D1A',
          800: '#0E1629',
          700: '#16213A',
        },
        electric: {
          400: 'rgb(var(--accent-primary-rgb, 239 68 68) / <alpha-value>)',
          500: 'rgb(var(--accent-primary-rgb, 239 68 68) / <alpha-value>)',
          600: 'rgb(var(--accent-secondary-rgb, 59 130 246) / <alpha-value>)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
