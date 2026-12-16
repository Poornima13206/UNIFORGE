import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        canvas: 'var(--color-bg)',
        card: 'var(--color-card)',
        border: 'var(--color-border)',
        ink: 'var(--color-text)',
        muted: 'var(--color-text-muted)',
        primary: {
          DEFAULT: 'var(--color-primary)',
          hover: 'var(--color-primary-hover)',
          tint: 'var(--color-primary-tint)',
        },
        accent: {
          teal: 'var(--color-accent-teal)',
        },
        status: {
          easy: 'var(--color-easy)',
          medium: 'var(--color-medium)',
          hard: 'var(--color-hard)',
          streak: 'var(--color-streak)',
          coin: 'var(--color-coin)',
          approved: 'var(--color-approved)',
          rejected: 'var(--color-rejected)',
        },
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-jetbrains-mono)', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
