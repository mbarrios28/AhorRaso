import { and, eq, gte, isNull, lte } from 'drizzle-orm';
import { categories, db, merchants, transactions } from '@/core/db';
import {
  buildMonthlyMerchantReport,
  getMonthDateBounds,
} from '../domain/merchantReport';
import {
  merchantReportPeriodSchema,
  type MonthlyMerchantReport,
  type RawMerchantExpenseRow,
} from '../domain/types';

export const merchantReportRepository = {
  /**
   * Genera el reporte mensual agrupado por establecimiento en SQLite local (HU-11 / RF-017).
   */
  getMonthlyReport(
    userId: string,
    year: number,
    month: number
  ): MonthlyMerchantReport {
    const valid = merchantReportPeriodSchema.parse({ year, month });
    const { startISO, endISO } = getMonthDateBounds(valid.year, valid.month);

    const txRows = db
      .select({
        id: transactions.id,
        amountCents: transactions.amountCents,
        occurredOn: transactions.occurredOn,
        createdAt: transactions.createdAt,
        merchantId: transactions.merchantId,
        categoryId: transactions.categoryId,
        paymentMethod: transactions.paymentMethod,
        note: transactions.note,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          eq(transactions.type, 'expense'),
          isNull(transactions.deletedAt),
          gte(transactions.occurredOn, startISO),
          lte(transactions.occurredOn, endISO)
        )
      )
      .all();

    const merchantRows = db
      .select({ id: merchants.id, name: merchants.name })
      .from(merchants)
      .where(and(eq(merchants.userId, userId), isNull(merchants.deletedAt)))
      .all();

    const categoryRows = db
      .select({
        id: categories.id,
        name: categories.name,
        color: categories.color,
      })
      .from(categories)
      .where(eq(categories.userId, userId))
      .all();

    const merchantMap = new Map(merchantRows.map((m) => [m.id, m.name]));
    const categoryMap = new Map(
      categoryRows.map((c) => [c.id, { name: c.name, color: c.color }])
    );

    const rows: RawMerchantExpenseRow[] = txRows.map((tx) => {
      const cat = categoryMap.get(tx.categoryId);
      return {
        id: tx.id,
        amountCents: tx.amountCents,
        occurredOn: tx.occurredOn,
        createdAt: tx.createdAt,
        merchantId: tx.merchantId,
        merchantName: tx.merchantId ? (merchantMap.get(tx.merchantId) ?? null) : null,
        categoryName: cat?.name ?? null,
        categoryColor: cat?.color ?? null,
        paymentMethod: tx.paymentMethod,
        note: tx.note,
      };
    });

    return buildMonthlyMerchantReport({
      year: valid.year,
      month: valid.month,
      rows,
    });
  },

  /**
   * Obtiene el resumen de los N establecimientos con mayor gasto del mes para el Dashboard.
   */
  getTopMerchants(
    userId: string,
    year: number,
    month: number,
    limit = 3
  ): MonthlyMerchantReport {
    const report = this.getMonthlyReport(userId, year, month);
    const safeLimit = Math.max(0, Math.floor(limit));
    return {
      ...report,
      items: report.items.slice(0, safeLimit),
    };
  },
};
