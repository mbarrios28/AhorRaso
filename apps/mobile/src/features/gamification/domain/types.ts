/**
 * AhorRaso - Dominio de Gamificación y Micro-recompensas (HU-12 / RF-019)
 *
 * Tipos 100 % puros de TypeScript sin dependencias de UI ni de base de datos.
 */

export type BadgeCode =
  | 'first_step'
  | 'voice_agile'
  | 'streak_3'
  | 'streak_7'
  | 'budget_guardian'
  | 'disciplined_saver'
  | 'goal_completed';

export type BadgeTier = 'bronze' | 'silver' | 'gold';

export type BadgeCategory = 'habits' | 'voice' | 'budget' | 'savings';

export interface BadgeDefinition {
  code: BadgeCode;
  title: string;
  description: string;
  unlockHint: string;
  icon: string;
  tier: BadgeTier;
  points: number;
  category: BadgeCategory;
}

export interface UnlockedAchievement {
  id: string;
  userId: string;
  badgeCode: BadgeCode;
  unlockedAt: string; // ISO-8601 UTC
  notified: boolean;
  createdAt: string; // ISO-8601 UTC
}

export interface BadgeProgress {
  code: BadgeCode;
  current: number;
  target: number;
  percentage: number; // 0..100
  progressLabel: string;
}

export interface BadgeStatus extends BadgeDefinition {
  unlocked: boolean;
  unlockedAt: string | null;
  notified: boolean;
  progress: BadgeProgress;
}

export interface GamificationMetrics {
  totalTransactions: number;
  voiceTransactions: number;
  currentStreakDays: number;
  longestStreakDays: number;
  activeDaysCount: number;
  activeBudgetsCount: number;
  budgetsUnder80Count: number;
  overspentBudgetsCount: number;
  totalSavingsGoalsCount: number;
  fundedGoalsCount: number;
  completedSavingsGoalsCount: number;
  maxGoalProgressPercent: number;
  hasEarlyWithdrawals: boolean;
  referenceDateISO: string; // YYYY-MM-DD
}

export interface StudentLevel {
  level: number;
  title: string;
  minPoints: number;
  nextLevelPoints: number | null;
  currentPoints: number;
  progressPercent: number; // 0..100
}

export type MotivationalTone = 'celebration' | 'encouragement' | 'tip' | 'welcome';

export interface MotivationalMessage {
  tone: MotivationalTone;
  title: string;
  body: string;
  icon: string;
  badgeCode?: BadgeCode;
}

export interface GamificationEvaluation {
  eligibleBadgeCodes: BadgeCode[];
  newlyEligibleBadgeCodes: BadgeCode[];
  progressByBadge: Record<BadgeCode, BadgeProgress>;
  level: StudentLevel;
  motivationalMessage: MotivationalMessage;
}

export interface GamificationSummary {
  level: StudentLevel;
  currentStreakDays: number;
  longestStreakDays: number;
  unlockedCount: number;
  totalBadgesCount: number;
  badges: BadgeStatus[];
  newlyUnlocked: BadgeStatus[];
  latestUnlockedBadge: BadgeStatus | null;
  motivationalMessage: MotivationalMessage;
}
