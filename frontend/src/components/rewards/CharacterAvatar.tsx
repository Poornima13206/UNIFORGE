'use client';

import { Lock } from 'lucide-react';
import { useState } from 'react';

const KNOWN_CHARACTER_IMAGES: Record<string, { src: string; alt: string }> = {
  byte: { src: '/characters/byte.jpg', alt: 'Byte character illustration' },
  'code-ninja': { src: '/characters/code-ninja.jpg', alt: 'Code Ninja character illustration' },
  'astro-coder': { src: '/characters/astro-coder.jpg', alt: 'Astro Coder character illustration' },
  'tech-wizard': { src: '/characters/tech-wizard.jpg', alt: 'Tech Wizard character illustration' },
  'cyber-guardian': {
    src: '/characters/cyber-guardian.jpg',
    alt: 'Cyber Guardian character illustration',
  },
};

export type CharacterAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<CharacterAvatarSize, string> = {
  xs: 'h-10 w-10 rounded-xl',
  sm: 'h-14 w-14 rounded-xl',
  md: 'h-24 w-24 rounded-2xl',
  lg: 'h-32 w-32 rounded-2xl',
  xl: 'h-44 w-44 rounded-3xl',
};

/**
 * Displays each character's dedicated artwork when available, falling back to an
 * identifiable geometric placeholder emblem using only CSS variables.
 */
export function CharacterAvatar({
  assetKey,
  name,
  locked = false,
  size = 'md',
  className = '',
  spotlight = false,
}: {
  assetKey: string;
  name: string;
  locked?: boolean;
  size?: CharacterAvatarSize;
  className?: string;
  spotlight?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const asset = KNOWN_CHARACTER_IMAGES[assetKey];
  const sizeClass = SIZE_CLASSES[size];

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center overflow-hidden border border-border bg-gradient-to-br from-primary-tint via-card to-subtle transition-all duration-300 ${sizeClass} ${
        locked ? 'grayscale opacity-75' : 'hover:scale-[1.03]'
      } ${spotlight ? 'shadow-card-hover ring-2 ring-primary/30' : 'shadow-sm'} ${className}`}
      aria-label={`${name} avatar`}
    >
      {asset && !imgFailed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={asset.src}
          alt={asset.alt}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover object-top"
        />
      ) : (
        <svg viewBox="0 0 96 96" className="h-4/5 w-4/5" fill="none">
          <circle cx="48" cy="48" r="38" fill="var(--color-primary)" fillOpacity="0.14" />
          <rect
            x="24"
            y="22"
            width="48"
            height="42"
            rx="16"
            fill="var(--color-card)"
            stroke="var(--color-primary)"
            strokeWidth="3"
          />
          <rect x="31" y="37" width="34" height="12" rx="6" fill="var(--color-navy)" />
          <circle cx="40" cy="43" r="3" fill="var(--color-soft-purple)" />
          <circle cx="56" cy="43" r="3" fill="var(--color-soft-purple)" />
          <path
            d="M28 76 C28 67 68 67 68 76"
            stroke="var(--color-primary)"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </svg>
      )}

      {locked && size !== 'xs' && (
        <div className="pointer-events-none absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-navy/80 text-white backdrop-blur-sm">
          <Lock className="h-3 w-3" />
        </div>
      )}
    </div>
  );
}
