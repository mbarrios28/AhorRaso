import * as Crypto from 'expo-crypto';
import { and, eq } from 'drizzle-orm';
import { db, debts, type Debt } from '@/core/db';
import {
  createDebtSchema,
  debtPaymentSchema,
  type CreateDebtInput,
} from '../domain/types';

export type DebtPaymentResult =
  | { status: 'updated'; debt: Debt }
  | { status: 'paid_off' };

export const debtsRepository = {
  create(userId: string, input: CreateDebtInput): Debt {
    const values = createDebtSchema.parse(input);
    const debt = {
      ...values,
      id: Crypto.randomUUID(),
      userId,
      createdAt: new Date().toISOString(),
    };
    db.insert(debts).values(debt).run();
    return debt;
  },

  list(userId: string): Debt[] {
    return db.select().from(debts).where(eq(debts.userId, userId)).all();
  },

  update(userId: string, debtId: string, input: CreateDebtInput): Debt | null {
    const values = createDebtSchema.parse(input);
    return db.transaction((tx) => {
      const existing = tx
        .select()
        .from(debts)
        .where(and(eq(debts.id, debtId), eq(debts.userId, userId)))
        .get();
      if (!existing) return null;

      tx.update(debts)
        .set(values)
        .where(and(eq(debts.id, debtId), eq(debts.userId, userId)))
        .run();

      return { ...existing, ...values };
    });
  },

  recordPayment(
    userId: string,
    debtId: string,
    paymentAmount: string,
  ): DebtPaymentResult | null {
    const paymentCents = debtPaymentSchema.parse(paymentAmount);
    return db.transaction((tx) => {
      const existing = tx
        .select()
        .from(debts)
        .where(and(eq(debts.id, debtId), eq(debts.userId, userId)))
        .get();
      if (!existing) return null;

      if (paymentCents >= existing.outstandingBalanceCents) {
        tx.delete(debts)
          .where(and(eq(debts.id, debtId), eq(debts.userId, userId)))
          .run();
        return { status: 'paid_off' };
      }

      const newBalance = existing.outstandingBalanceCents - paymentCents;
      const newMinimum = Math.min(existing.minimumPaymentCents, newBalance);

      tx.update(debts)
        .set({
          outstandingBalanceCents: newBalance,
          minimumPaymentCents: newMinimum,
        })
        .where(and(eq(debts.id, debtId), eq(debts.userId, userId)))
        .run();

      return {
        status: 'updated',
        debt: {
          ...existing,
          outstandingBalanceCents: newBalance,
          minimumPaymentCents: newMinimum,
        },
      };
    });
  },

  remove(userId: string, debtId: string): boolean {
    return db.transaction((tx) => {
      const existing = tx
        .select({ id: debts.id })
        .from(debts)
        .where(and(eq(debts.id, debtId), eq(debts.userId, userId)))
        .get();
      if (!existing) return false;

      tx.delete(debts)
        .where(and(eq(debts.id, debtId), eq(debts.userId, userId)))
        .run();
      return true;
    });
  },
};
