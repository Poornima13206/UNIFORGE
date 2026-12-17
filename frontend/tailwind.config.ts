import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        canvas: 'var(--color-bg)',
        card: 'var(--color-card)',
        subtle: 'var(--color-surface-subtle)',
        border: 'var(--color-border)',
        ink: 'var(--color-text)',
        muted: 'var(--color-text-muted)',
        navy: {
          DEFAULT: 'var(--color-navy)',
          deep: 'var(--color-navy-deep)',
        },
        primary: {
          DEFAULT: 'var(--color-primary)',
          hover: 'var(--color-primary-hover)',
          tint: 'var(--color-primary-tint)',
          soft: 'var(--color-soft-purple)',
        },
        accent: {
          teal: 'var(--color-accent-teal)',
          emerald: 'var(--color-accent-teal)',
          gold: 'var(--color-coin)',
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
        heat: {
          0: 'var(--color-heat-0)',
          1: 'var(--color-heat-1)',
          2: 'var(--color-heat-2)',
          3: 'var(--color-heat-3)',
          4: 'var(--color-heat-4)',
        },
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-jetbrains-mono)', 'monospace'],
      },
      boxShadow: {
        card: 'var(--shadow-card)',
        'card-hover': 'var(--shadow-card-hover)',
      },
    },
  },
  plugins: [],
};

export default config;
