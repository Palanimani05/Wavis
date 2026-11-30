/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        wavis: {
          white: '#FFFFFF',
          sky: '#0EA5E9',
          light: '#E0F2FE',
          navy: '#0F172A',
        }
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Display"', '"Inter"', '"Segoe UI"', 'Roboto', 'sans-serif'],
      },
      keyframes: {
        floatSlow: {
          '0%, 100%': { transform: 'translateY(0px) scale(1)' },
          '50%': { transform: 'translateY(-8px) scale(1.02)' },
        },
        orbPulse: {
          '0%, 100%': { transform: 'scale(1)', boxShadow: '0 0 28px rgba(14, 165, 233, 0.45)' },
          '50%': { transform: 'scale(1.06)', boxShadow: '0 0 48px rgba(14, 165, 233, 0.75)' },
        },
        highlightRing: {
          '0%, 100%': { transform: 'scale(0.95)', opacity: '0.85' },
          '50%': { transform: 'scale(1.06)', opacity: '1' },
        },
        flowDot: {
          '0%': { transform: 'translateX(0%)', opacity: '0.2' },
          '50%': { opacity: '1' },
          '100%': { transform: 'translateX(100%)', opacity: '0.2' },
        }
      },
      animation: {
        'float-slow': 'floatSlow 4s ease-in-out infinite',
        'orb-pulse': 'orbPulse 2.6s ease-in-out infinite',
        'highlight-ring': 'highlightRing 1.6s ease-in-out infinite',
      }
    },
  },
  plugins: [],
}
