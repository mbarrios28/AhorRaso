/**
 * Repositorio Local de Gamificación y Micro-recompensas (HU-12 / RF-019).
 *
 * Consulta SQLite local de forma síncrona (transacciones, dictado por voz,
 * presupuestos activos y metas de ahorro), evalúa logros mediante el motor
 * puro de dominio y persiste nuevas insignias de forma idempotente en
 * `user_achievements`.
 */

import * as Crypto from 'expo-crypto';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import { db, savingsGoals, sqliteDb, userAchievements } from '@/core/db';
import { budgetsRepository } from '@/features/budgets/data/budgets.repository';
import {
  BADGE_BY_CODE,
  BADGE_CATALOG,
  calculateStreaks,
  evaluateAchievements,
} from '../domain/gamification.engine';
import {
  BadgeCode,
  BadgeStatus,
  GamificationMetrics,
  GamificationSummary,
  UnlockedAchievement,
} from '../domain/types';

function formatLocalDateISO(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isKnownBadgeCode(code: string): code is BadgeCode {
  return code in BADGE_BY_CODE;
}

export const gamificationRepository = {
  /**
   * Lista todas las insignias ya desbloqueadas por un usuario en SQLite local.
   */
  listUnlocked(userId: string): UnlockedAchievement[] {
    const rows = db
      .select()
      .from(userAchievements)
      .where(eq(userAchievements.userId, userId))
      .orderBy(desc(userAchievements.unlockedAt))
      .all();

    return rows
      .filter((row) => isKnownBadgeCode(row.badgeCode))
      .map((row) => ({
        id: row.id,
        userId: row.userId,
        badgeCode: row.badgeCode as BadgeCode,
        unlockedAt: row.unlockedAt,
        notified: row.notified === 1,
        createdAt: row.createdAt,
      }));
  },

  /**
   * Recolecta las métricas reales del usuario desde SQLite local para alimentar
   * al motor puro `evaluateAchievements`.
   */
  collectUserMetrics(userId: string, referenceDate: Date = new Date()): GamificationMetrics {
    const referenceDateISO = formatLocalDateISO(referenceDate);

    // 1. Conteo de transacciones totales y por voz (activas)
    const txCounts = sqliteDb.getFirstSync<{
      total_tx: number;
      voice_tx: number;
    }>(
      `SELECT
         COUNT(*) AS total_tx,
         COALESCE(SUM(CASE WHEN entry_method = 'voice' THEN 1 ELSE 0 END), 0) AS voice_tx
       FROM transactions
       WHERE user_id = ?
         AND deleted_at IS NULL`,
      [userId]
    );

    const activeDateRows = sqliteDb.getAllSync<{ occurred_on: string }>(
      `SELECT DISTINCT occurred_on
       FROM transactions
       WHERE user_id = ?
         AND deleted_at IS NULL
       ORDER BY occurred_on ASC`,
      [userId]
    );

    const streaks = calculateStreaks(
      activeDateRows.map((r) => r.occurred_on),
      referenceDateISO
    );

    // 2. Estado de presupuestos activos (reutiliza cálculo estricto por periodo de budgetsRepository)
    const activeBudgets = budgetsRepository.listActive(userId, referenceDate);
    let budgetsUnder80Count = 0;
    let overspentBudgetsCount = 0;

    for (const budget of activeBudgets) {
      if (budget.spentCents > budget.amountCents) {
        overspentBudgetsCount += 1;
      }
      if (budget.spentCents * 100 < budget.amountCents * 80) {
        budgetsUnder80Count += 1;
      }
    }

    // 3. Metas de ahorro, abonos, cumplimiento y detección de retiros/cancelaciones anticipadas
    const userGoals = db
      .select()
      .from(savingsGoals)
      .where(and(eq(savingsGoals.userId, userId), isNull(savingsGoals.deletedAt)))
      .all();

    let totalSavingsGoalsCount = 0;
    let fundedGoalsCount = 0;
    let completedSavingsGoalsCount = 0;
    let maxGoalProgressPercent = 0;
    let hasEarlyWithdrawals = false;

    for (const goal of userGoals) {
      if (goal.status === 'cancelled') {
        if (goal.currentAmountCents > 0) {
          hasEarlyWithdrawals = true;
        }
        continue;
      }

      totalSavingsGoalsCount += 1;

      if (goal.currentAmountCents > 0) {
        fundedGoalsCount += 1;
      }

      const isCompleted =
        goal.status === 'completed' || goal.currentAmountCents >= goal.targetAmountCents;

      if (isCompleted) {
        completedSavingsGoalsCount += 1;
        maxGoalProgressPercent = 100;
      } else if (goal.targetAmountCents > 0) {
        const pct = Math.min(
          99,
          Math.floor((goal.currentAmountCents * 100) / goal.targetAmountCents)
        );
        if (pct > maxGoalProgressPercent) {
          maxGoalProgressPercent = pct;
        }
      }
    }

    return {
      totalTransactions: txCounts?.total_tx ?? 0,
      voiceTransactions: txCounts?.voice_tx ?? 0,
      currentStreakDays: streaks.currentStreakDays,
      longestStreakDays: streaks.longestStreakDays,
      activeDaysCount: streaks.activeDaysCount,
      activeBudgetsCount: activeBudgets.length,
      budgetsUnder80Count,
      overspentBudgetsCount,
      totalSavingsGoalsCount,
      fundedGoalsCount,
      completedSavingsGoalsCount,
      maxGoalProgressPercent,
      hasEarlyWithdrawals,
      referenceDateISO,
    };
  },

  /**
   * Evalúa los logros actuales contra SQLite, persiste de forma idempotente las
   * nuevas insignias desbloqueadas y devuelve el resumen completo de gamificación.
   */
  syncAndGetSummary(userId: string, referenceDate: Date = new Date()): GamificationSummary {
    const existingUnlocked = this.listUnlocked(userId);
    const existingCodes = existingUnlocked.map((u) => u.badgeCode);

    const metrics = this.collectUserMetrics(userId, referenceDate);
    const evaluation = evaluateAchievements(metrics, existingCodes);

    if (evaluation.newlyEligibleBadgeCodes.length > 0) {
      const nowISO = referenceDate.toISOString();

      db.transaction(() => {
        for (const badgeCode of evaluation.newlyEligibleBadgeCodes) {
          const achievementId = Crypto.randomUUID();
          sqliteDb.runSync(
            `INSERT OR IGNORE INTO user_achievements (
              id, user_id, badge_code, unlocked_at, notified, created_at
            ) VALUES (?, ?, ?, ?, 0, ?)`,
            [achievementId, userId, badgeCode, nowISO, nowISO]
          );
        }
      });
    }

    const updatedUnlocked =
      evaluation.newlyEligibleBadgeCodes.length > 0 ? this.listUnlocked(userId) : existingUnlocked;

    const unlockedByCode = new Map<BadgeCode, UnlockedAchievement>(
      updatedUnlocked.map((item) => [item.badgeCode, item])
    );

    const badges: BadgeStatus[] = BADGE_CATALOG.map((def) => {
      const persisted = unlockedByCode.get(def.code);
      return {
        ...def,
        unlocked: Boolean(persisted),
        unlockedAt: persisted?.unlockedAt ?? null,
        notified: persisted?.notified ?? false,
        progress: evaluation.progressByBadge[def.code],
      };
    });

    const newlyUnlocked = badges.filter((b) => b.unlocked && !b.notified);
    const latestUnlockedRow = updatedUnlocked[0] ?? null;
    const latestUnlockedBadge = latestUnlockedRow
      ? (badges.find((b) => b.code === latestUnlockedRow.badgeCode) ?? null)
      : null;

    return {
      level: evaluation.level,
      currentStreakDays: metrics.currentStreakDays,
      longestStreakDays: metrics.longestStreakDays,
      unlockedCount: updatedUnlocked.length,
      totalBadgesCount: BADGE_CATALOG.length,
      badges,
      newlyUnlocked,
      latestUnlockedBadge,
      motivationalMessage: evaluation.motivationalMessage,
    };
  },

  /**
   * Marca como notificadas las insignias desbloqueadas del usuario para que no
   * vuelvan a resaltarse como nuevas.
   *
   * @returns Cantidad de logros actualizados.
   */
  markAchievementsAsNotified(userId: string, badgeCodes?: BadgeCode[]): number {
    if (badgeCodes && badgeCodes.length === 0) {
      return 0;
    }

    const whereClause = badgeCodes
      ? and(
          eq(userAchievements.userId, userId),
          eq(userAchievements.notified, 0),
          inArray(userAchievements.badgeCode, badgeCodes)
        )
      : and(eq(userAchievements.userId, userId), eq(userAchievements.notified, 0));

    const pending = db.select({ id: userAchievements.id }).from(userAchievements).where(whereClause).all();
    if (pending.length === 0) {
      return 0;
    }

    db.update(userAchievements).set({ notified: 1 }).where(whereClause).run();
    return pending.length;
  },
};
