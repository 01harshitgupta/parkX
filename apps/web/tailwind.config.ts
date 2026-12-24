import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#F8FAFC',
          100: '#F1F5F9',
          200: '#E2E8F0',
          300: '#CBD5E1',
          400: '#94A3B8',
          500: '#64748B',
          600: '#475569',
          700: '#27303F',
          800: '#161C26',
          900: '#0B0F17',
          950: '#07090E',
        },
        emerald: {
          50: '#EFF6FF',
          100: '#DBEAFE',
          200: '#BFDBFE',
          300: '#93C5FD',
          400: '#60A5FA',
          500: '#2563EB',
          600: '#1D4ED8',
          700: '#1E40AF',
          800: '#1E3A8A',
          900: '#172554',
        },
        volt: {
          400: '#22D3EE',
          500: '#06B6D4',
        },
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'var(--font-inter)', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        soft: '0 1px 2px rgba(11, 15, 23, 0.04), 0 1px 3px rgba(11, 15, 23, 0.03)',
        card: '0 12px 32px -12px rgba(11, 15, 23, 0.12), 0 2px 6px rgba(11, 15, 23, 0.04)',
        elevated: '0 24px 60px -16px rgba(11, 15, 23, 0.28)',
        glow: '0 0 0 1px rgba(37, 99, 235, 0.25), 0 12px 32px -8px rgba(37, 99, 235, 0.35)',
      },
      borderRadius: {
        xl: '0.875rem',
        '2xl': '1.125rem',
      },
    },
  },
  plugins: [],
};

export default config;
