/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        stage: {
          bg: '#0B0B10',
          panel: '#13131A',
          card: '#1B1B24',
          border: '#282836'
        },
        neon: {
          lime: '#C6FF3D',
          DEFAULT: '#C6FF3D'
        },
        accent: {
          magenta: '#FF3DCB',
          amber: '#FFB800',
          green: '#00E676'
        },
        pen: {
          red: '#FF2D55'
        }
      },
      fontFamily: {
        handwriting: ['Caveat', 'cursive'],
        mono: ['JetBrains Mono', 'monospace'],
        sans: ['Inter', 'system-ui', 'sans-serif']
      },
      animation: {
        'draw-circle': 'drawCircle 0.8s ease-out forwards',
        'pulse-fast': 'pulse 1s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
      keyframes: {
        drawCircle: {
          '0%': { strokeDashoffset: '1000' },
          '100%': { strokeDashoffset: '0' }
        }
      }
    },
  },
  plugins: [],
};
