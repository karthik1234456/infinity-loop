/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['Sora', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      colors: {
        navy: {
          50: '#f0f4fa',
          100: '#dce7f5',
          200: '#bccfe9',
          300: '#8fadd8',
          400: '#5c84c1',
          500: '#3864a8',
          600: '#2a4e8b',
          700: '#233f71',
          800: '#1c3156',
          900: '#16243d',
          950: '#0d1526',
        },
        teal: {
          accent: '#0ea5a4',
          soft: '#ccf1ef',
        },
        primary: {
          50: '#eef4ff',
          100: '#dbe7fe',
          500: '#2f6fed',
          600: '#1d5ae0',
          700: '#1a48b4',
        },
      },
      boxShadow: {
        card: '0 1px 2px rgba(13, 21, 38, 0.05), 0 1px 3px rgba(13, 21, 38, 0.06)',
        'card-hover': '0 4px 6px rgba(13, 21, 38, 0.04), 0 10px 24px rgba(13, 21, 38, 0.08)',
        sidebar: '2px 0 12px rgba(13, 21, 38, 0.15)',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.35s ease-out both',
      },
    },
  },
  plugins: [],
};
