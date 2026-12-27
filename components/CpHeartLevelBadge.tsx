import React from 'react';

export interface CpHeartLevelMeta {
  variantIndex: number;
  imageUrl: string;
  label: string;
  glowRgba: string;
}

const CP_HEART_VARIANTS: readonly CpHeartLevelMeta[] = [
  { variantIndex: 1, imageUrl: '/assets/cp/cp_heart_lv1.png', label: 'Rose Crystal', glowRgba: 'rgba(244, 63, 94, 0.65)' },
  { variantIndex: 2, imageUrl: '/assets/cp/cp_heart_lv2.png', label: 'Ruby Crown', glowRgba: 'rgba(220, 38, 38, 0.72)' },
  { variantIndex: 3, imageUrl: '/assets/cp/cp_heart_lv3.png', label: 'Royal Amethyst', glowRgba: 'rgba(168, 85, 247, 0.72)' },
  { variantIndex: 4, imageUrl: '/assets/cp/cp_heart_lv4.png', label: 'Sapphire Ocean', glowRgba: 'rgba(37, 99, 235, 0.72)' },
  { variantIndex: 5, imageUrl: '/assets/cp/cp_heart_lv5.png', label: 'Emerald Jewel', glowRgba: 'rgba(16, 185, 129, 0.72)' },
  { variantIndex: 6, imageUrl: '/assets/cp/cp_heart_lv6.png', label: 'Ice Diamond', glowRgba: 'rgba(6, 182, 212, 0.72)' },
  { variantIndex: 7, imageUrl: '/assets/cp/cp_heart_lv7.png', label: 'Solar Coral', glowRgba: 'rgba(249, 115, 22, 0.74)' },
  { variantIndex: 8, imageUrl: '/assets/cp/cp_heart_lv8.png', label: 'Neon Berry', glowRgba: 'rgba(217, 70, 239, 0.74)' },
  { variantIndex: 9, imageUrl: '/assets/cp/cp_heart_lv9.png', label: 'Imperial Indigo', glowRgba: 'rgba(99, 102, 241, 0.74)' },
  { variantIndex: 10, imageUrl: '/assets/cp/cp_heart_lv10.png', label: 'Sovereign Garnet', glowRgba: 'rgba(251, 191, 36, 0.8)' },
];

export function getCpHeartMeta(level: number | undefined | null): CpHeartLevelMeta {
  const safeLv = Math.max(1, Math.trunc(Number(level) || 1));
  const idx = (safeLv - 1) % CP_HEART_VARIANTS.length;
  return CP_HEART_VARIANTS[idx] || CP_HEART_VARIANTS[0];
}

interface CpHeartLevelBadgeProps {
  level: number;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showPrefix?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<CpHeartLevelBadgeProps['size']>, { box: string; text: string }> = {
  xs: { box: 'w-8 h-8', text: 'text-[9px]' },
  sm: { box: 'w-11 h-11', text: 'text-[10.5px]' },
  md: { box: 'w-14 h-14', text: 'text-[12px]' },
  lg: { box: 'w-16 h-16', text: 'text-[14px]' },
  xl: { box: 'w-20 h-20', text: 'text-[16px]' },
};

/**
 * Crowned Golden Winged CP Heart badge with level-specific crystal heart color
 * and crisp level number centered directly inside the glossy heart.
 */
export const CpHeartLevelBadge: React.FC<CpHeartLevelBadgeProps> = ({
  level,
  size = 'md',
  showPrefix = false,
  className = '',
}) => {
  const safeLevel = Math.max(1, Math.trunc(Number(level) || 1));
  const meta = getCpHeartMeta(safeLevel);
  const dim = SIZE_CLASSES[size];

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${dim.box} ${className}`}
      title={`CP Level ${safeLevel} · ${meta.label}`}
      style={{ filter: `drop-shadow(0 3px 8px ${meta.glowRgba})` }}
    >
      <img
        src={meta.imageUrl}
        alt={`CP Level ${safeLevel}`}
        draggable={false}
        className="w-full h-full object-contain pointer-events-none select-none"
      />
      <span
        className={`pointer-events-none absolute inset-x-0 flex items-center justify-center font-display font-black text-white leading-none tracking-tight tabular-nums ${dim.text}`}
        style={{
          top: '54%',
          transform: 'translateY(-50%)',
          textShadow: '0 1px 3px rgba(0,0,0,0.95), 0 0 6px rgba(0,0,0,0.75)',
        }}
      >
        {showPrefix ? `Lv.${safeLevel}` : safeLevel}
      </span>
    </div>
  );
};
