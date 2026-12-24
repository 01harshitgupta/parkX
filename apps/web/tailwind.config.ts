import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Re-map navy & emerald tokens to a crisp Asphalt & Transit Cobalt palette
        // so every component inherits the authentic parking-utility theme cleanly.
        navy: {
          50: '#F8F9FB',
          100: '#F1F3F6',
          200: '#E5E7EB',
          300: '#D1D5DB',
          400: '#9CA3AF',
          500: '#6B7280',
          600: '#4B5563',
          700: '#374151',
          800: '#1F2937',
          900: '#111827',
          950: '#0B0F19',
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
        signal: {
          open: '#16A34A',
          warn: '#D97706',
          full: '#DC2626',
        },
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        soft: '0 1px 2px rgba(17, 24, 39, 0.04)',
        card: '0 4px 14px -4px rgba(17, 24, 39, 0.08)',
        elevated: '0 10px 28px -8px rgba(17, 24, 39, 0.14)',
      },
      borderRadius: {
        xl: '0.625rem',
        '2xl': '0.75rem',
      },
    },
  },
  plugins: [],
};

export default config;
