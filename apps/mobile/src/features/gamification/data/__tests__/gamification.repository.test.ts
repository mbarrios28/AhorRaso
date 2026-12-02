/// <reference types="jest" />
/**
 * Pruebas de integración local (SQLite en memoria) para gamificationRepository (HU-12 / RF-019).
 */

import { resetDatabase, OTHER_USER_ID, countRows } from '../../../../../test/helpers/test-db';
import { DEV_USER_ID } from '@/core/dev/constants';
import { db, savingsGoals } from '@/core/db';
import { eq } from 'drizzle-orm';
import { categoriesRepository } from '@/features/categories/data/categories.repository';
import { transactionsRepository } from '@/features/transactions/data/transactions.repository';
import { budgetsRepository } from '@/features/budgets/data/budgets.repository';
import { calculatePeriodRange } from '@/features/budgets/domain/types';
import { savingsRepository } from '@/features/savings/data/savings.repository';
import { gamificationRepository } from '../gamification.repository';
import { BADGE_CATALOG } from '../../domain/gamification.engine';

describe('gamificationRepository (HU-12 / RF-019)', () => {
  let alimentacionCatId: string;
  let transporteCatId: string;
  let sueldoCatId: string;
  const refDate = new Date(2026, 10, 15, 12, 0, 0); // 2026-11-15 hora local

  beforeEach(() => {
    resetDatabase();
    jest.spyOn(console, 'info').mockImplementation(() => {});

    const userCats = categoriesRepository.getByUser(DEV_USER_ID);
    alimentacionCatId = userCats.find((c) => c.name === 'Alimentación')!.id;
    transporteCatId = userCats.find((c) => c.name === 'Transporte')!.id;
    sueldoCatId = userCats.find((c) => c.name === 'Sueldo')!.id;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('retorna estado inicial vacío sin escribir registros cuando no hay actividad', () => {
    const summary = gamificationRepository.syncAndGetSummary(DEV_USER_ID, refDate);

    expect(summary.unlockedCount).toBe(0);
    expect(summary.totalBadgesCount).toBe(BADGE_CATALOG.length);
    expect(summary.currentStreakDays).toBe(0);
    expect(summary.longestStreakDays).toBe(0);
    expect(summary.level.level).toBe(1);
    expect(summary.latestUnlockedBadge).toBeNull();
    expect(summary.motivationalMessage.tone).toBe('welcome');
    expect(countRows('user_achievements')).toBe(0);
  });

  it('sincroniza de forma idempotente Primer Paso y Voz Ágil sin crear duplicados', () => {
    transactionsRepository.createExpense(DEV_USER_ID, {
      amountCents: 1200,
      occurredOn: '2026-11-15',
      categoryId: alimentacionCatId,
      paymentMethod: 'cash',
      entryMethod: 'voice',
    });

    const firstCall = gamificationRepository.syncAndGetSummary(DEV_USER_ID, refDate);
    expect(firstCall.unlockedCount).toBe(2);
    expect(firstCall.newlyUnlocked.map((b) => b.code)).toEqual(['first_step', 'voice_agile']);
    expect(countRows('user_achievements')).toBe(2);

    // Re-ejecutar varias veces nunca duplica filas en user_achievements
    const secondCall = gamificationRepository.syncAndGetSummary(DEV_USER_ID, refDate);
    const thirdCall = gamificationRepository.syncAndGetSummary(DEV_USER_ID, refDate);

    expect(secondCall.unlockedCount).toBe(2);
    expect(thirdCall.unlockedCount).toBe(2);
    expect(countRows('user_achievements')).toBe(2);
  });

  it('desbloquea Racha Constante (3 días) y Semana Imparable (7 días) a partir de fechas reales en SQLite', () => {
    const dates = [
      '2026-11-09',
      '2026-11-10',
      '2026-11-11',
      '2026-11-12',
      '2026-11-13',
      '2026-11-14',
      '2026-11-15',
    ];

    for (const occurredOn of dates) {
      transactionsRepository.createExpense(DEV_USER_ID, {
        amountCents: 500,
        occurredOn,
        categoryId: transporteCatId,
        paymentMethod: 'cash',
        entryMethod: 'manual',
      });
    }

    const summary = gamificationRepository.syncAndGetSummary(DEV_USER_ID, refDate);

    expect(summary.currentStreakDays).toBe(7);
    expect(summary.longestStreakDays).toBe(7);
    const unlockedCodes = summary.badges.filter((b) => b.unlocked).map((b) => b.code);
    expect(unlockedCodes).toEqual(
      expect.arrayContaining(['first_step', 'streak_3', 'streak_7'])
    );
  });

  it('evalúa Guardián del Presupuesto según el gasto real del periodo activo (< 80 % vs >= 80 %)', () => {
    const period = calculatePeriodRange('monthly', refDate);

    budgetsRepository.create(DEV_USER_ID, {
      categoryId: alimentacionCatId,
      amountCents: 10000, // S/ 100.00
      periodType: 'monthly',
      periodStart: period.periodStart,
      periodEnd: period.periodEnd,
    });

    // Gasto de S/ 80.00 (exactamente 80 % -> NO está por debajo del 80 %)
    transactionsRepository.createExpense(DEV_USER_ID, {
      amountCents: 8000,
      occurredOn: '2026-11-10',
      categoryId: alimentacionCatId,
      paymentMethod: 'digital',
      entryMethod: 'manual',
    });

    const at80 = gamificationRepository.syncAndGetSummary(DEV_USER_ID, refDate);
    expect(at80.badges.find((b) => b.code === 'budget_guardian')?.unlocked).toBe(false);

    // Nuevo escenario limpio con gasto del 79 % (S/ 79.00 < S/ 80.00)
    resetDatabase();
    const freshCats = categoriesRepository.getByUser(DEV_USER_ID);
    const freshAlimId = freshCats.find((c) => c.name === 'Alimentación')!.id;

    budgetsRepository.create(DEV_USER_ID, {
      categoryId: freshAlimId,
      amountCents: 10000,
      periodType: 'monthly',
      periodStart: period.periodStart,
      periodEnd: period.periodEnd,
    });

    transactionsRepository.createExpense(DEV_USER_ID, {
      amountCents: 7900,
      occurredOn: '2026-11-10',
      categoryId: freshAlimId,
      paymentMethod: 'digital',
      entryMethod: 'manual',
    });

    const under80 = gamificationRepository.syncAndGetSummary(DEV_USER_ID, refDate);
    expect(under80.badges.find((b) => b.code === 'budget_guardian')?.unlocked).toBe(true);
  });

  it('desbloquea Ahorrador Disciplinado y Meta Cumplida con metas reales y bloquea si hubo cancelación anticipada', () => {
    // 1. Crear meta con abono y luego cancelarla (retiro anticipado)
    const cancelledGoal = savingsRepository.create(DEV_USER_ID, {
      name: 'Audífonos',
      targetAmountCents: 20000,
      currentAmountCents: 5000,
      periodicSavingsCents: 5000,
      frequency: 'monthly',
    });
    db.update(savingsGoals)
      .set({ status: 'cancelled' })
      .where(eq(savingsGoals.id, cancelledGoal.id))
      .run();

    const blockedSummary = gamificationRepository.syncAndGetSummary(DEV_USER_ID, refDate);
    expect(blockedSummary.badges.find((b) => b.code === 'disciplined_saver')?.unlocked).toBe(
      false
    );

    // 2. Escenario disciplinado: crear meta, abonar y luego completarla al 100 %
    resetDatabase();
    const goal = savingsRepository.create(DEV_USER_ID, {
      name: 'Laptop Universitaria',
      targetAmountCents: 50000,
      currentAmountCents: 0,
      periodicSavingsCents: 10000,
      frequency: 'monthly',
    });

    savingsRepository.updateProgress(DEV_USER_ID, goal.id, { addAmountCents: 20000 });
    const afterDeposit = gamificationRepository.syncAndGetSummary(DEV_USER_ID, refDate);
    expect(afterDeposit.badges.find((b) => b.code === 'disciplined_saver')?.unlocked).toBe(true);
    expect(afterDeposit.badges.find((b) => b.code === 'goal_completed')?.unlocked).toBe(false);

    savingsRepository.updateProgress(DEV_USER_ID, goal.id, { addAmountCents: 30000 });
    const afterComplete = gamificationRepository.syncAndGetSummary(DEV_USER_ID, refDate);
    expect(afterComplete.badges.find((b) => b.code === 'goal_completed')?.unlocked).toBe(true);
  });

  it('marca logros como notificados correctamente (parcial y total)', () => {
    transactionsRepository.createIncome(DEV_USER_ID, {
      amountCents: 30000,
      occurredOn: '2026-11-15',
      categoryId: sueldoCatId,
      source: 'Beca',
      entryMethod: 'voice',
    });

    const summary = gamificationRepository.syncAndGetSummary(DEV_USER_ID, refDate);
    expect(summary.newlyUnlocked).toHaveLength(2);

    // Marcar solo uno
    const updatedOne = gamificationRepository.markAchievementsAsNotified(DEV_USER_ID, [
      'first_step',
    ]);
    expect(updatedOne).toBe(1);

    const midSummary = gamificationRepository.syncAndGetSummary(DEV_USER_ID, refDate);
    expect(midSummary.newlyUnlocked.map((b) => b.code)).toEqual(['voice_agile']);

    // Marcar todos los restantes
    const updatedRest = gamificationRepository.markAchievementsAsNotified(DEV_USER_ID);
    expect(updatedRest).toBe(1);

    // Re-marcar cuando ya no hay pendientes devuelve 0
    expect(gamificationRepository.markAchievementsAsNotified(DEV_USER_ID)).toBe(0);

    const finalSummary = gamificationRepository.syncAndGetSummary(DEV_USER_ID, refDate);
    expect(finalSummary.newlyUnlocked).toHaveLength(0);
    expect(finalSummary.unlockedCount).toBe(2);
  });

  it('aisla completamente las métricas e insignias entre usuarios distintos', () => {
    transactionsRepository.createExpense(DEV_USER_ID, {
      amountCents: 1500,
      occurredOn: '2026-11-15',
      categoryId: alimentacionCatId,
      paymentMethod: 'cash',
      entryMethod: 'voice',
    });

    const devSummary = gamificationRepository.syncAndGetSummary(DEV_USER_ID, refDate);
    const otherSummary = gamificationRepository.syncAndGetSummary(OTHER_USER_ID, refDate);

    expect(devSummary.unlockedCount).toBe(2);
    expect(otherSummary.unlockedCount).toBe(0);
    expect(gamificationRepository.listUnlocked(OTHER_USER_ID)).toEqual([]);
  });
});
