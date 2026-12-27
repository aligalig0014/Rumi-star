export interface LevelBadgeVisual {
  level: number;
  tierName: string;
  gradientCss: string;
  borderColor: string;
  glowCss: string;
  textColor: string;
}

export const MAX_USER_LEVEL = 150;
export const HARD_LEVEL_PIVOT = 30;
export const LEVEL_30_TOTAL_EXP = 15_000_000_000; // 15,000 Million (15B) gifting coins required for Lv.0 -> Lv.30
export const LEVEL_31_STEP_EXP = 1_500_000_000; // 1,500 Million gifting required for Lv.30 -> Lv.31
export const POST_31_STEP_INCREMENT = 250_000_000; // +250M additional gifting per level after Lv.31

export function clampUserLevel(level?: number): number {
  if (level === undefined || level === null) return 0;
  const n = Math.floor(Number(level));
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(MAX_USER_LEVEL, n));
}

export function getLevelTotalExp(rawLevel: number): number {
  const level = clampUserLevel(rawLevel);
  if (level <= 0) return 0;
  if (level <= HARD_LEVEL_PIVOT) {
    // Smooth cubic curve from Lv.0 (0) to Lv.30 (exact 15,000,000,000 = 15,000M coins)
    const pivotCube = HARD_LEVEL_PIVOT * HARD_LEVEL_PIVOT * HARD_LEVEL_PIVOT;
    return Math.round((level * level * level * LEVEL_30_TOTAL_EXP) / pivotCube);
  }
  const stepsAbove30 = level - HARD_LEVEL_PIVOT;
  const extraExp =
    stepsAbove30 * LEVEL_31_STEP_EXP +
    (POST_31_STEP_INCREMENT * stepsAbove30 * (stepsAbove30 - 1)) / 2;
  return LEVEL_30_TOTAL_EXP + extraExp;
}

export function getExpNeededForNextLevel(rawLevel: number): number {
  const level = clampUserLevel(rawLevel);
  if (level >= MAX_USER_LEVEL) return 0;
  return Math.max(0, getLevelTotalExp(level + 1) - getLevelTotalExp(level));
}

export function calculateUserLevelFromExp(rawExp: number): number {
  const exp = Math.max(0, Math.floor(Number(rawExp || 0)));
  let level = 0;
  while (level < MAX_USER_LEVEL && exp >= getLevelTotalExp(level + 1)) {
    level += 1;
  }
  return level;
}

export interface LevelProgressInfo {
  level: number;
  currLevelExp: number;
  nextLevelExp: number;
  expIntoLevel: number;
  expNeededForNext: number;
  remainingExp: number;
  progressPct: number;
  isMaxLevel: boolean;
}

export function getLevelProgressInfo(rawExp: number): LevelProgressInfo {
  const exp = Math.max(0, Math.floor(Number(rawExp || 0)));
  const level = calculateUserLevelFromExp(exp);
  const isMaxLevel = level >= MAX_USER_LEVEL;
  const currLevelExp = getLevelTotalExp(level);
  const nextLevelExp = isMaxLevel ? currLevelExp : getLevelTotalExp(level + 1);
  const expNeededForNext = Math.max(0, nextLevelExp - currLevelExp);
  const expIntoLevel = Math.max(0, exp - currLevelExp);
  const remainingExp = isMaxLevel ? 0 : Math.max(0, nextLevelExp - exp);
  const progressPct = isMaxLevel
    ? 100
    : Math.min(100, Math.max(0, Math.round((expIntoLevel / Math.max(1, expNeededForNext)) * 100)));

  return {
    level,
    currLevelExp,
    nextLevelExp,
    expIntoLevel,
    expNeededForNext,
    remainingExp,
    progressPct,
    isMaxLevel,
  };
}

export function getLevelBadgeVisual(rawLevel?: number): LevelBadgeVisual {
  const level = clampUserLevel(rawLevel);

  if (level >= 140) {
    return {
      level,
      tierName: 'Mythic Sovereign',
      gradientCss: 'linear-gradient(135deg, #fde047 0%, #f43f5e 38%, #d946ef 70%, #22d3ee 100%)',
      borderColor: 'rgba(253, 224, 71, 0.85)',
      glowCss: '0 0 12px rgba(244, 63, 94, 0.55)',
      textColor: '#ffffff',
    };
  }
  if (level >= 110) {
    return {
      level,
      tierName: 'Imperial Gold',
      gradientCss: 'linear-gradient(135deg, #fef08a 0%, #f59e0b 55%, #ea580c 100%)',
      borderColor: 'rgba(251, 191, 36, 0.8)',
      glowCss: '0 0 10px rgba(245, 158, 11, 0.5)',
      textColor: '#1f1202',
    };
  }
  if (level >= 80) {
    return {
      level,
      tierName: 'Solar Crimson',
      gradientCss: 'linear-gradient(135deg, #fb923c 0%, #ef4444 55%, #be123c 100%)',
      borderColor: 'rgba(251, 113, 133, 0.7)',
      glowCss: '0 0 9px rgba(239, 68, 68, 0.45)',
      textColor: '#ffffff',
    };
  }
  if (level >= 50) {
    return {
      level,
      tierName: 'Royal Amethyst',
      gradientCss: 'linear-gradient(135deg, #c084fc 0%, #a855f7 50%, #ec4899 100%)',
      borderColor: 'rgba(232, 121, 249, 0.65)',
      glowCss: '0 0 8px rgba(168, 85, 247, 0.45)',
      textColor: '#ffffff',
    };
  }
  if (level >= 20) {
    return {
      level,
      tierName: 'Emerald Jade',
      gradientCss: 'linear-gradient(135deg, #34d399 0%, #10b981 50%, #06b6d4 100%)',
      borderColor: 'rgba(52, 211, 153, 0.65)',
      glowCss: '0 0 8px rgba(16, 185, 129, 0.4)',
      textColor: '#032017',
    };
  }
  return {
    level,
    tierName: 'Sky Cadet',
    gradientCss: 'linear-gradient(135deg, #38bdf8 0%, #3b82f6 55%, #6366f1 100%)',
    borderColor: 'rgba(56, 189, 248, 0.6)',
    glowCss: '0 0 6px rgba(59, 130, 246, 0.35)',
    textColor: '#ffffff',
  };
}
