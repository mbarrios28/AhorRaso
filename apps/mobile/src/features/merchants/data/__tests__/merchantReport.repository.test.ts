import { ZodError } from 'zod';
import { db, categories, merchants, transactions } from '@/core/db';
import { DEV_USER_ID } from '@/core/dev/constants';
import { OTHER_USER_ID, resetDatabase } from '../../../../../test/helpers/test-db';
import { UNNAMED_MERCHANT_LABEL } from '../../domain/merchantReport';
import { merchantReportRepository } from '../merchantReport.repository';

function seedExpenseFixture() {
  const now = '2026-12-02T10:00:00.000Z';
  const foodCat = db
    .select()
    .from(categories)
    .all()
    .find((c) => c.userId === DEV_USER_ID && c.name === 'Alimentación')!;
  const transCat = db
    .select()
    .from(categories)
    .all()
    .find((c) => c.userId === DEV_USER_ID && c.name === 'Transporte')!;

  db.insert(merchants)
    .values([
      {
        id: 'm-unsa',
        userId: DEV_USER_ID,
        name: 'Menú UNSA',
        defaultCategoryId: foodCat.id,
        createdAt: now,
        clientUpdatedAt: now,
      },
      {
        id: 'm-tambo',
        userId: DEV_USER_ID,
        name: 'Tambo+',
        defaultCategoryId: foodCat.id,
        createdAt: now,
        clientUpdatedAt: now,
      },
      {
        id: 'm-other-user',
        userId: OTHER_USER_ID,
        name: 'Comercio Privado',
        defaultCategoryId: foodCat.id,
        createdAt: now,
        clientUpdatedAt: now,
      },
    ])
    .run();

  db.insert(transactions)
    .values([
      // Dos gastos en Menú UNSA en diciembre (total 3000)
      {
        id: 'tx-1',
        userId: DEV_USER_ID,
        type: 'expense',
        amountCents: 1200,
        occurredOn: '2026-12-01',
        categoryId: foodCat.id,
        merchantId: 'm-unsa',
        paymentMethod: 'cash',
        entryMethod: 'manual',
        createdAt: now,
        clientUpdatedAt: now,
      },
      {
        id: 'tx-2',
        userId: DEV_USER_ID,
        type: 'expense',
        amountCents: 1800,
        occurredOn: '2026-12-02',
        categoryId: foodCat.id,
        merchantId: 'm-unsa',
        paymentMethod: 'digital',
        entryMethod: 'manual',
        createdAt: now,
        clientUpdatedAt: now,
      },
      // Un gasto en Tambo+ en diciembre (1000)
      {
        id: 'tx-3',
        userId: DEV_USER_ID,
        type: 'expense',
        amountCents: 1000,
        occurredOn: '2026-12-02',
        categoryId: foodCat.id,
        merchantId: 'm-tambo',
        paymentMethod: 'digital',
        entryMethod: 'manual',
        createdAt: now,
        clientUpdatedAt: now,
      },
      // Un gasto sin establecimiento en diciembre (500)
      {
        id: 'tx-4',
        userId: DEV_USER_ID,
        type: 'expense',
        amountCents: 500,
        occurredOn: '2026-12-02',
        categoryId: transCat.id,
        merchantId: null,
        paymentMethod: 'cash',
        entryMethod: 'manual',
        createdAt: now,
        clientUpdatedAt: now,
      },
      // Ingreso (NO debe entrar al reporte de gastos por comercio)
      {
        id: 'tx-income',
        userId: DEV_USER_ID,
        type: 'income',
        amountCents: 90000,
        occurredOn: '2026-12-01',
        categoryId: foodCat.id,
        merchantId: 'm-unsa',
        source: 'Sueldo',
        entryMethod: 'manual',
        createdAt: now,
        clientUpdatedAt: now,
      },
      // Borrado lógico (NO debe contabilizarse)
      {
        id: 'tx-deleted',
        userId: DEV_USER_ID,
        type: 'expense',
        amountCents: 5000,
        occurredOn: '2026-12-02',
        categoryId: foodCat.id,
        merchantId: 'm-tambo',
        paymentMethod: 'cash',
        entryMethod: 'manual',
        createdAt: now,
        clientUpdatedAt: now,
        deletedAt: now,
      },
      // Gasto de otro mes (noviembre, NO entra en diciembre)
      {
        id: 'tx-nov',
        userId: DEV_USER_ID,
        type: 'expense',
        amountCents: 4000,
        occurredOn: '2026-11-28',
        categoryId: foodCat.id,
        merchantId: 'm-tambo',
        paymentMethod: 'cash',
        entryMethod: 'manual',
        createdAt: now,
        clientUpdatedAt: now,
      },
      // Gasto de otro usuario (aislamiento RNF-005)
      {
        id: 'tx-other-user',
        userId: OTHER_USER_ID,
        type: 'expense',
        amountCents: 9999,
        occurredOn: '2026-12-02',
        categoryId: foodCat.id,
        merchantId: 'm-other-user',
        paymentMethod: 'cash',
        entryMethod: 'manual',
        createdAt: now,
        clientUpdatedAt: now,
      },
    ])
    .run();
}

describe('merchantReportRepository (SQLite)', () => {
  beforeEach(() => resetDatabase());

  it('agrupa gastos reales del mes ordenados de mayor a menor excluyendo ingresos, borrados y otros usuarios', () => {
    seedExpenseFixture();

    const report = merchantReportRepository.getMonthlyReport(DEV_USER_ID, 2026, 12);

    expect(report.totalExpenseCents).toBe(4500);
    expect(report.merchantCount).toBe(3);
    expect(report.topMerchantName).toBe('Menú UNSA');
    expect(report.items.map((i) => [i.merchantName, i.totalCents, i.transactionCount])).toEqual([
      ['Menú UNSA', 3000, 2],
      ['Tambo+', 1000, 1],
      [UNNAMED_MERCHANT_LABEL, 500, 1],
    ]);

    const novReport = merchantReportRepository.getMonthlyReport(DEV_USER_ID, 2026, 11);
    expect(novReport.totalExpenseCents).toBe(4000);
    expect(novReport.items[0].merchantName).toBe('Tambo+');
  });

  it('limita el resumen con getTopMerchants manteniendo el total real del mes', () => {
    seedExpenseFixture();

    const top2 = merchantReportRepository.getTopMerchants(DEV_USER_ID, 2026, 12, 2);
    expect(top2.totalExpenseCents).toBe(4500);
    expect(top2.merchantCount).toBe(3);
    expect(top2.items).toHaveLength(2);
    expect(top2.items[0].merchantName).toBe('Menú UNSA');
  });

  it('rechaza meses inválidos con ZodError', () => {
    expect(() => merchantReportRepository.getMonthlyReport(DEV_USER_ID, 2026, 13)).toThrow(ZodError);
  });
});
