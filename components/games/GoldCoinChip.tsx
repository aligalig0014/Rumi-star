import React from 'react';

interface GoldCoinChipProps {
  label: string;
  selected?: boolean;
  disabled?: boolean;
  size?: 'xs' | 'sm' | 'md';
  onClick: () => void;
}

interface ChipTierTheme {
  faceBg: string;
  innerBg: string;
  edgeColor: string;
  stripeColor: string;
  rimStroke: string;
  textColor: string;
  glowRgb: string;
}

const CHIP_THEMES: Record<string, ChipTierTheme> = {
  '50K': {
    faceBg: 'radial-gradient(circle at 30% 22%, #93c5fd 0%, #2563eb 45%, #1d4ed8 78%, #0f172a 100%)',
    innerBg: 'radial-gradient(circle at 35% 25%, #1e40af 0%, #0b1636 100%)',
    edgeColor: '#091538',
    stripeColor: '#ffffff',
    rimStroke: '#bae6fd',
    textColor: '#ffffff',
    glowRgb: '59,130,246',
  },
  '100K': {
    faceBg: 'radial-gradient(circle at 30% 22%, #6ee7b7 0%, #10b981 45%, #047857 78%, #022c22 100%)',
    innerBg: 'radial-gradient(circle at 35% 25%, #065f46 0%, #02221a 100%)',
    edgeColor: '#02221a',
    stripeColor: '#ffffff',
    rimStroke: '#a7f3d0',
    textColor: '#ffffff',
    glowRgb: '16,185,129',
  },
  '500K': {
    faceBg: 'radial-gradient(circle at 30% 22%, #d8b4fe 0%, #9333ea 45%, #6b21a8 78%, #2e1065 100%)',
    innerBg: 'radial-gradient(circle at 35% 25%, #581c87 0%, #1c0838 100%)',
    edgeColor: '#1c0838',
    stripeColor: '#fef9c3',
    rimStroke: '#e9d5ff',
    textColor: '#ffffff',
    glowRgb: '168,85,247',
  },
  '1M': {
    faceBg: 'radial-gradient(circle at 30% 22%, #fda4af 0%, #e11d48 45%, #9f1239 78%, #4c0519 100%)',
    innerBg: 'radial-gradient(circle at 35% 25%, #be123c 0%, #3b0413 100%)',
    edgeColor: '#3b0413',
    stripeColor: '#fef9c3',
    rimStroke: '#fecdd3',
    textColor: '#ffffff',
    glowRgb: '244,63,94',
  },
  '2M': {
    faceBg: 'radial-gradient(circle at 30% 22%, #f9a8d4 0%, #db2777 45%, #9d174d 78%, #500724 100%)',
    innerBg: 'radial-gradient(circle at 35% 25%, #be185d 0%, #3b0720 100%)',
    edgeColor: '#3b0720',
    stripeColor: '#ffffff',
    rimStroke: '#fbcfe8',
    textColor: '#ffffff',
    glowRgb: '236,72,153',
  },
  '5M': {
    faceBg: 'radial-gradient(circle at 30% 22%, #71717a 0%, #27272a 48%, #09090b 84%, #000000 100%)',
    innerBg: 'radial-gradient(circle at 35% 25%, #3f3f46 0%, #09090b 100%)',
    edgeColor: '#000000',
    stripeColor: '#fde047',
    rimStroke: '#fbbf24',
    textColor: '#fef08a',
    glowRgb: '251,191,36',
  },
  '10M': {
    faceBg: 'radial-gradient(circle at 28% 20%, #fffbeb 0%, #fef08a 26%, #f59e0b 58%, #b45309 86%, #78350f 100%)',
    innerBg: 'radial-gradient(circle at 32% 25%, #fef08a 0%, #d97706 60%, #78350f 100%)',
    edgeColor: '#451a03',
    stripeColor: '#ffffff',
    rimStroke: '#fef9c3',
    textColor: '#290d02',
    glowRgb: '253,224,71',
  },
};

function resolveChipTheme(label: string): ChipTierTheme {
  const key = label.trim().toUpperCase();
  return CHIP_THEMES[key] || CHIP_THEMES['10M'];
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md', string> = {
  xs: 'w-[42px] h-[42px] sm:w-[46px] sm:h-[46px] text-[10px] sm:text-[11px]',
  sm: 'w-[44px] h-[44px] sm:w-[48px] sm:h-[48px] text-[10.5px] sm:text-[11.5px]',
  md: 'w-12 h-12 sm:w-[54px] sm:h-[54px] text-xs',
};

const STRIPE_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

export const GoldCoinChip: React.FC<GoldCoinChipProps> = ({
  label,
  selected = false,
  disabled = false,
  size = 'sm',
  onClick,
}) => {
  const theme = resolveChipTheme(label);
  const isGoldFace = label.trim().toUpperCase() === '10M';

  return (
    <div className="relative flex flex-col items-center justify-center shrink-0 pt-1.5">
      {/* Golden Active Selector Pointer above Selected 3D Chip */}
      {selected && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-1.5 z-30 w-0 h-0 border-l-[5px] border-r-[5px] border-t-[6px] border-l-transparent border-r-transparent border-t-amber-300 drop-shadow-[0_0_6px_rgba(253,224,71,0.95)]"
        />
      )}

      {/* Luminous Floor Reflection under Selected Chip */}
      {selected && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-1 w-[92%] h-2.5 rounded-full blur-[5px]"
          style={{ backgroundColor: `rgba(${theme.glowRgb}, 0.9)` }}
        />
      )}

      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        aria-pressed={selected}
        className={`relative rounded-full flex items-center justify-center font-display font-black tracking-tight tabular-nums transition-all duration-150 select-none disabled:opacity-45 disabled:cursor-not-allowed ${
          SIZE_CLASSES[size]
        } ${
          selected
            ? '-translate-y-1.5 scale-[1.1] z-20'
            : 'hover:-translate-y-0.5 hover:scale-105 active:translate-y-0.5 active:scale-95'
        }`}
        style={{
          background: theme.faceBg,
          boxShadow: selected
            ? `0 0 0 2px #fef9c3, 0 0 20px rgba(${theme.glowRgb}, 0.95), 0 5px 0 ${theme.edgeColor}, 0 10px 18px rgba(0,0,0,0.85)`
            : `0 0 0 1.5px ${theme.rimStroke}88, 0 4px 0 ${theme.edgeColor}, 0 7px 12px rgba(0,0,0,0.72)`,
        }}
      >
        {/* 8 Precision Inlaid Casino Edge Stripes + Milled Rim */}
        <svg
          viewBox="0 0 64 64"
          className="pointer-events-none absolute inset-0 w-full h-full"
          aria-hidden="true"
        >
          {STRIPE_ANGLES.map((deg) => (
            <rect
              key={deg}
              x="29.5"
              y="1.2"
              width="5"
              height="6.5"
              rx="1.2"
              fill={theme.stripeColor}
              fillOpacity={0.92}
              transform={`rotate(${deg} 32 32)`}
            />
          ))}
          <circle
            cx="32"
            cy="32"
            r="23.5"
            fill="none"
            stroke={theme.rimStroke}
            strokeWidth="1.4"
            strokeDasharray="3.2 2.4"
            opacity="0.85"
          />
        </svg>

        {/* Recessed Satin Inner Medallion */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-[6px] rounded-full shadow-[inset_0_2px_6px_rgba(0,0,0,0.75)]"
          style={{
            background: theme.innerBg,
            border: `1.2px solid ${theme.rimStroke}aa`,
          }}
        />

        {/* Top 3D Specular Glass Highlight */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-[3px] left-[16%] right-[16%] h-[28%] rounded-full bg-gradient-to-b from-white/65 to-transparent"
        />

        {/* Denomination Value */}
        <span
          className="relative z-10 leading-none font-black tracking-tighter"
          style={{
            color: theme.textColor,
            textShadow: isGoldFace
              ? '0 1px 0 rgba(255,255,255,0.7)'
              : '0 1px 2px rgba(0,0,0,0.95)',
          }}
        >
          {label}
        </span>
      </button>
    </div>
  );
};
