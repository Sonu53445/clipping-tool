/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: '#F7F7FA',
        card: '#FFFFFF',
        border: '#E8E7EF',
        ink: {
          primary: '#171721',
          secondary: '#777787',
        },
        violet: {
          primary: '#8057F5',
          hover: '#6F44EB',
          secondary: '#A78BFA',
          tint: '#F3EEFF',
        },
        studio: {
          bg: '#11121A',
          surface: '#191A24',
          elevated: '#222433',
          border: '#2B2D3D',
        },
        brand: {
          50: '#F5F2FF',
          100: '#EDE8FE',
          200: '#DDD6FE',
          300: '#C4B5FD',
          400: '#A78BFA',
          500: '#8057F5',
          600: '#6F44EB',
          700: '#5E34D6',
          800: '#4C28B0',
          900: '#3D208C',
        },
        status: {
          success: '#22C55E',
          warning: '#F59E0B',
          error: '#EF4444',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        heading: ['"Space Grotesk"', 'Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        btn: '10px',
        card: '14px',
      },
      boxShadow: {
        subtle: '0 1px 2px 0 rgba(23, 23, 33, 0.04)',
        card: '0 1px 3px 0 rgba(23, 23, 33, 0.04), 0 1px 2px -1px rgba(23, 23, 33, 0.02)',
        hover: '0 10px 24px -6px rgba(23, 23, 33, 0.08), 0 4px 10px -4px rgba(23, 23, 33, 0.03)',
        dropdown: '0 14px 30px -6px rgba(23, 23, 33, 0.12), 0 4px 12px -4px rgba(23, 23, 33, 0.06)',
        violet: '0 4px 14px -2px rgba(128, 87, 245, 0.35)',
      },
    },
  },
  plugins: [],
};
