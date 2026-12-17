export interface DesignTokenItem {
  name: string;
  cssVar: string;
  usage: string;
  swatchClass: string;
}

export const DESIGN_TOKENS: DesignTokenItem[] = [
  {
    name: 'Lavender Background',
    cssVar: '--color-bg',
    usage: 'Page canvas',
    swatchClass: 'bg-canvas border border-border',
  },
  {
    name: 'Card White',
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
    name: 'Deep Navy Text',
    cssVar: '--color-text',
    usage: 'Primary headings & body',
    swatchClass: 'bg-ink',
  },
  {
    name: 'Secondary Text',
    cssVar: '--color-text-muted',
    usage: 'Secondary labels',
    swatchClass: 'bg-muted',
  },
  {
    name: 'Royal Indigo',
    cssVar: '--color-primary',
    usage: 'Primary actions & active nav',
    swatchClass: 'bg-primary',
  },
  {
    name: 'Soft Purple',
    cssVar: '--color-soft-purple',
    usage: 'Accents, gradients & hover',
    swatchClass: 'bg-primary-soft',
  },
  {
    name: 'Primary Tint',
    cssVar: '--color-primary-tint',
    usage: 'Soft highlights & badges',
    swatchClass: 'bg-primary-tint border border-border',
  },
  {
    name: 'Emerald Green / Easy',
    cssVar: '--color-accent-teal',
    usage: 'Verified, approved & easy',
    swatchClass: 'bg-accent-emerald',
  },
  {
    name: 'Amber / Medium',
    cssVar: '--color-medium',
    usage: 'Medium problems & coins',
    swatchClass: 'bg-status-medium',
  },
  {
    name: 'Streak Flame',
    cssVar: '--color-streak',
    usage: 'Streaks & milestones',
    swatchClass: 'bg-status-streak',
  },
  {
    name: 'Approved Emerald',
    cssVar: '--color-approved',
    usage: 'Approved certificates',
    swatchClass: 'bg-status-approved',
  },
  {
    name: 'Rejected / Hard Rose',
    cssVar: '--color-rejected',
    usage: 'Rejected & hard problems',
    swatchClass: 'bg-status-rejected',
  },
];
