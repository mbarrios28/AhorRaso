/// <reference types="jest" />
/**
 * Pruebas unitarias puras del Motor de Gamificación y Micro-recompensas (HU-12 / RF-019).
 */

import {
  BADGE_CATALOG,
  calculateStreaks,
  calculateStudentLevel,
  evaluateAchievements,
  isoDateToDayNumber,
} from '../gamification.engine';
import { BadgeCode, GamificationMetrics } from '../types';

function createBaseMetrics(overrides: Partial<GamificationMetrics> = {}): GamificationMetrics {
  return {
    totalTransactions: 0,
    voiceTransactions: 0,
    currentStreakDays: 0,
    longestStreakDays: 0,
    activeDaysCount: 0,
    activeBudgetsCount: 0,
    budgetsUnder80Count: 0,
    overspentBudgetsCount: 0,
    totalSavingsGoalsCount: 0,
    fundedGoalsCount: 0,
    completedSavingsGoalsCount: 0,
    maxGoalProgressPercent: 0,
    hasEarlyWithdrawals: false,
    referenceDateISO: '2026-11-15',
    ...overrides,
  };
}

describe('gamification.engine (HU-12 / RF-019)', () => {
  describe('BADGE_CATALOG', () => {
    it('contiene entre 6 y 8 insignias con códigos únicos y puntajes positivos', () => {
      expect(BADGE_CATALOG.length).toBeGreaterThanOrEqual(6);
      expect(BADGE_CATALOG.length).toBeLessThanOrEqual(8);

      const codes = new Set(BADGE_CATALOG.map((b) => b.code));
      expect(codes.size).toBe(BADGE_CATALOG.length);

      for (const badge of BADGE_CATALOG) {
        expect(badge.points).toBeGreaterThan(0);
        expect(badge.title.trim().length).toBeGreaterThan(0);
        expect(badge.unlockHint.trim().length).toBeGreaterThan(0);
      }
    });
  });

  describe('isoDateToDayNumber & calculateStreaks', () => {
    it('valida fechas ISO correctamente y rechaza fechas inválidas', () => {
      expect(isoDateToDayNumber('2026-11-15')).not.toBeNull();
      expect(isoDateToDayNumber('2026-02-30')).toBeNull();
      expect(isoDateToDayNumber('15-11-2026')).toBeNull();
      expect(isoDateToDayNumber('')).toBeNull();
    });

    it('devuelve ceros cuando no existen fechas de movimientos', () => {
      expect(calculateStreaks([], '2026-11-15')).toEqual({
        currentStreakDays: 0,
        longestStreakDays: 0,
        activeDaysCount: 0,
      });
    });

    it('calcula racha activa cuando el usuario registró hoy con fechas desordenadas y duplicadas', () => {
      const result = calculateStreaks(
        ['2026-11-15', '2026-11-13', '2026-11-14', '2026-11-14', '2026-11-10'],
        '2026-11-15'
      );

      expect(result).toEqual({
        currentStreakDays: 3,
        longestStreakDays: 3,
        activeDaysCount: 4,
      });
    });

    it('mantiene viva la racha actual si el último registro fue ayer', () => {
      const result = calculateStreaks(
        ['2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14'],
        '2026-11-15'
      );

      expect(result).toEqual({
        currentStreakDays: 4,
        longestStreakDays: 4,
        activeDaysCount: 4,
      });
    });

    it('reinicia la racha actual a 0 tras 2 o más días sin registros, conservando la mejor racha', () => {
      const result = calculateStreaks(
        ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05'],
        '2026-11-15'
      );

      expect(result).toEqual({
        currentStreakDays: 0,
        longestStreakDays: 5,
        activeDaysCount: 5,
      });
    });
  });

  describe('calculateStudentLevel', () => {
    it('asigna el nivel correcto en los umbrales y calcula el porcentaje de avance', () => {
      const lvl1 = calculateStudentLevel(0);
      expect(lvl1.level).toBe(1);
      expect(lvl1.nextLevelPoints).toBe(100);
      expect(lvl1.progressPercent).toBe(0);

      const lvl1Mid = calculateStudentLevel(50);
      expect(lvl1Mid.level).toBe(1);
      expect(lvl1Mid.progressPercent).toBe(50);

      const lvl2 = calculateStudentLevel(100);
      expect(lvl2.level).toBe(2);
      expect(lvl2.nextLevelPoints).toBe(300);
      expect(lvl2.progressPercent).toBe(0);

      const lvlMax = calculateStudentLevel(975);
      expect(lvlMax.level).toBe(5);
      expect(lvlMax.nextLevelPoints).toBeNull();
      expect(lvlMax.progressPercent).toBe(100);
    });
  });

  describe('evaluateAchievements', () => {
    it('devuelve bienvenida y cero logros cuando el estudiante aún no tiene actividad', () => {
      const result = evaluateAchievements(createBaseMetrics());

      expect(result.eligibleBadgeCodes).toEqual([]);
      expect(result.newlyEligibleBadgeCodes).toEqual([]);
      expect(result.level.level).toBe(1);
      expect(result.level.currentPoints).toBe(0);
      expect(result.motivationalMessage.tone).toBe('welcome');
      expect(result.motivationalMessage.badgeCode).toBe('first_step');
    });

    it('desbloquea Primer Paso y Voz Ágil al registrar un gasto dictado por voz', () => {
      const result = evaluateAchievements(
        createBaseMetrics({
          totalTransactions: 1,
          voiceTransactions: 1,
          currentStreakDays: 1,
          longestStreakDays: 1,
          activeDaysCount: 1,
        })
      );

      expect(result.eligibleBadgeCodes).toEqual(['first_step', 'voice_agile']);
      expect(result.newlyEligibleBadgeCodes).toEqual(['first_step', 'voice_agile']);
      expect(result.level.currentPoints).toBe(125); // 50 + 75
      expect(result.level.level).toBe(2);
      expect(result.motivationalMessage.tone).toBe('celebration');
      expect(result.motivationalMessage.badgeCode).toBe('voice_agile');
    });

    it('evalúa correctamente Racha Constante (3 días) y Semana Imparable (7 días)', () => {
      const day2 = evaluateAchievements(
        createBaseMetrics({
          totalTransactions: 2,
          currentStreakDays: 2,
          longestStreakDays: 2,
          activeDaysCount: 2,
        }),
        ['first_step']
      );
      expect(day2.eligibleBadgeCodes).not.toContain('streak_3');
      expect(day2.progressByBadge.streak_3.percentage).toBe(67);
      expect(day2.motivationalMessage.tone).toBe('encouragement');
      expect(day2.motivationalMessage.badgeCode).toBe('streak_3');

      const day3 = evaluateAchievements(
        createBaseMetrics({
          totalTransactions: 3,
          currentStreakDays: 3,
          longestStreakDays: 3,
          activeDaysCount: 3,
        }),
        ['first_step']
      );
      expect(day3.eligibleBadgeCodes).toContain('streak_3');
      expect(day3.eligibleBadgeCodes).not.toContain('streak_7');
      expect(day3.newlyEligibleBadgeCodes).toEqual(['streak_3']);

      const day7 = evaluateAchievements(
        createBaseMetrics({
          totalTransactions: 7,
          currentStreakDays: 7,
          longestStreakDays: 7,
          activeDaysCount: 7,
        }),
        ['first_step', 'streak_3']
      );
      expect(day7.eligibleBadgeCodes).toContain('streak_7');
      expect(day7.newlyEligibleBadgeCodes).toEqual(['streak_7']);
    });

    it('evalúa Guardián del Presupuesto solo cuando hay presupuestos activos, todos bajo 80 % y sin sobregiros', () => {
      // Sin presupuestos activos -> no elegible
      const noBudgets = evaluateAchievements(createBaseMetrics({ activeBudgetsCount: 0 }));
      expect(noBudgets.eligibleBadgeCodes).not.toContain('budget_guardian');

      // Con 1 categoría >= 80 % -> no elegible
      const nearLimit = evaluateAchievements(
        createBaseMetrics({
          activeBudgetsCount: 2,
          budgetsUnder80Count: 1,
          overspentBudgetsCount: 0,
        })
      );
      expect(nearLimit.eligibleBadgeCodes).not.toContain('budget_guardian');
      expect(nearLimit.progressByBadge.budget_guardian.percentage).toBe(50);

      // Con sobregiro -> no elegible
      const overspent = evaluateAchievements(
        createBaseMetrics({
          activeBudgetsCount: 2,
          budgetsUnder80Count: 1,
          overspentBudgetsCount: 1,
        })
      );
      expect(overspent.eligibleBadgeCodes).not.toContain('budget_guardian');
      expect(overspent.progressByBadge.budget_guardian.progressLabel).toContain('sobregiro');

      // Todos bajo el 80 % y sin sobregiros -> elegible
      const healthy = evaluateAchievements(
        createBaseMetrics({
          activeBudgetsCount: 2,
          budgetsUnder80Count: 2,
          overspentBudgetsCount: 0,
        })
      );
      expect(healthy.eligibleBadgeCodes).toContain('budget_guardian');
      expect(healthy.progressByBadge.budget_guardian.percentage).toBe(100);
    });

    it('evalúa Ahorrador Disciplinado y Meta Cumplida respetando retiros anticipados', () => {
      // Meta creada pero sin abonos -> 50 % progreso
      const emptyGoal = evaluateAchievements(
        createBaseMetrics({
          totalSavingsGoalsCount: 1,
          fundedGoalsCount: 0,
          hasEarlyWithdrawals: false,
        })
      );
      expect(emptyGoal.eligibleBadgeCodes).not.toContain('disciplined_saver');
      expect(emptyGoal.progressByBadge.disciplined_saver.percentage).toBe(50);

      // Meta con abono pero con retiro anticipado -> bloqueada
      const withWithdrawal = evaluateAchievements(
        createBaseMetrics({
          totalSavingsGoalsCount: 1,
          fundedGoalsCount: 1,
          hasEarlyWithdrawals: true,
        })
      );
      expect(withWithdrawal.eligibleBadgeCodes).not.toContain('disciplined_saver');

      // Meta con abono sin retiros anticipados + meta completada al 100 % -> ambas elegibles
      const completed = evaluateAchievements(
        createBaseMetrics({
          totalSavingsGoalsCount: 1,
          fundedGoalsCount: 1,
          completedSavingsGoalsCount: 1,
          maxGoalProgressPercent: 100,
          hasEarlyWithdrawals: false,
        })
      );
      expect(completed.eligibleBadgeCodes).toContain('disciplined_saver');
      expect(completed.eligibleBadgeCodes).toContain('goal_completed');
    });

    it('mantiene logros previamente desbloqueados y calcula nivel maestro al completar los 7', () => {
      const allCodes: BadgeCode[] = BADGE_CATALOG.map((b) => b.code);
      const result = evaluateAchievements(
        createBaseMetrics({
          totalTransactions: 10,
          currentStreakDays: 5,
          longestStreakDays: 7,
        }),
        allCodes
      );

      expect(result.newlyEligibleBadgeCodes).toEqual([]);
      expect(result.level.level).toBe(5);
      expect(result.level.title).toBe('Maestro AhorRaso');
      expect(result.motivationalMessage.tone).toBe('celebration');
    });
  });
});
