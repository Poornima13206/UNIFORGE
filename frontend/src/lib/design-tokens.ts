export interface DesignTokenItem {
  name: string;
  cssVar: string;
  usage: string;
  swatchClass: string;
}

export const DESIGN_TOKENS: DesignTokenItem[] = [
  {
    name: 'Background',
    cssVar: '--color-bg',
    usage: 'Page canvas',
    swatchClass: 'bg-canvas border border-border',
  },
  {
    name: 'Card',
    cssVar: '--color-card',
    usage: 'Surface & cards',
    swatchClass: 'bg-card border border-border',
  },
  {
    name: 'Border',
    cssVar: '--color-border',
    usage: 'Dividers & outlines',
    swatchClass: 'bg-border',
  },
  {
    name: 'Main Text',
    cssVar: '--color-text',
    usage: 'Primary headings & body',
    swatchClass: 'bg-ink',
  },
  {
    name: 'Muted Text',
    cssVar: '--color-text-muted',
    usage: 'Secondary labels',
    swatchClass: 'bg-muted',
  },
  {
    name: 'Primary Indigo',
    cssVar: '--color-primary',
    usage: 'Primary actions & active nav',
    swatchClass: 'bg-primary',
  },
  {
    name: 'Primary Hover',
    cssVar: '--color-primary-hover',
    usage: 'Button & link hover state',
    swatchClass: 'bg-primary-hover',
  },
  {
    name: 'Primary Tint',
    cssVar: '--color-primary-tint',
    usage: 'Soft highlights & badges',
    swatchClass: 'bg-primary-tint border border-border',
  },
  {
    name: 'Accent Teal / Easy',
    cssVar: '--color-accent-teal',
    usage: 'Accent & easy problems',
    swatchClass: 'bg-accent-teal',
  },
  {
    name: 'Medium Amber',
    cssVar: '--color-medium',
    usage: 'Medium problems',
    swatchClass: 'bg-status-medium',
  },
  {
    name: 'Streak & Coin Orange',
    cssVar: '--color-streak',
    usage: 'Streaks & coin counters',
    swatchClass: 'bg-status-streak',
  },
  {
    name: 'Approved Green',
    cssVar: '--color-approved',
    usage: 'Approved certificates',
    swatchClass: 'bg-status-approved',
  },
  {
    name: 'Rejected / Hard Rose',
    cssVar: '--color-rejected',
    usage: 'Rejected certificates & hard problems',
    swatchClass: 'bg-status-rejected',
  },
];
