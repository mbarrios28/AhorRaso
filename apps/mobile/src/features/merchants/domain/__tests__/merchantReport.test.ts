import {
  buildMonthlyMerchantReport,
  filterMerchantReportItems,
  formatSolesFromCents,
  getMonthDateBounds,
  UNNAMED_MERCHANT_LABEL,
} from '../merchantReport';
import type { RawMerchantExpenseRow } from '../types';

function makeRow(overrides: Partial<RawMerchantExpenseRow> = {}): RawMerchantExpenseRow {
  return {
    id: 'tx-1',
    amountCents: 1000,
    occurredOn: '2026-12-01',
    createdAt: '2026-12-01T12:00:00.000Z',
    merchantId: 'm-1',
    merchantName: 'Menú UNSA',
    categoryName: 'Alimentación',
    categoryColor: '#F97316',
    paymentMethod: 'cash',
    note: null,
    ...overrides,
  };
}

describe('buildMonthlyMerchantReport (RF-017)', () => {
  it('retorna estado vacío cuando no hay gastos en el mes', () => {
    const report = buildMonthlyMerchantReport({ year: 2026, month: 12, rows: [] });
    expect(report).toEqual({
      year: 2026,
      month: 12,
      monthName: 'Diciembre',
      totalExpenseCents: 0,
      merchantCount: 0,
      topMerchantName: null,
      topMerchantPercentage: 0,
      items: [],
    });
  });

  it('agrupa gastos por establecimiento y ordena de mayor a menor consumo', () => {
    const report = buildMonthlyMerchantReport({
      year: 2026,
      month: 12,
      rows: [
        makeRow({ id: '1', merchantId: 'm-tambo', merchantName: 'Tambo+', amountCents: 1500 }),
        makeRow({ id: '2', merchantId: 'm-unsa', merchantName: 'Menú UNSA', amountCents: 1200 }),
        makeRow({ id: '3', merchantId: 'm-unsa', merchantName: 'Menú UNSA', amountCents: 1300 }),
        makeRow({ id: '4', merchantId: 'm-combi', merchantName: 'Combi', amountCents: 1000 }),
      ],
    });

    expect(report.totalExpenseCents).toBe(5000);
    expect(report.merchantCount).toBe(3);
    expect(report.topMerchantName).toBe('Menú UNSA');
    expect(report.topMerchantPercentage).toBe(50);

    expect(report.items.map((i) => [i.merchantName, i.totalCents, i.transactionCount])).toEqual([
      ['Menú UNSA', 2500, 2],
      ['Tambo+', 1500, 1],
      ['Combi', 1000, 1],
    ]);
    expect(report.items[0].averageTicketCents).toBe(1250);
  });

  it('agrupa gastos sin establecimiento bajo etiqueta canónica', () => {
    const report = buildMonthlyMerchantReport({
      year: 2026,
      month: 11,
      rows: [
        makeRow({ id: '1', merchantId: null, merchantName: null, amountCents: 2000 }),
        makeRow({ id: '2', merchantId: 'm-1', merchantName: '   ', amountCents: 500 }),
      ],
    });

    expect(report.merchantCount).toBe(1);
    expect(report.items[0].merchantName).toBe(UNNAMED_MERCHANT_LABEL);
    expect(report.items[0].totalCents).toBe(2500);
    expect(report.items[0].percentage).toBe(100);
  });

  it('calcula correctamente los límites del mes (incluye febrero bisiesto)', () => {
    expect(getMonthDateBounds(2024, 2)).toEqual({
      startISO: '2024-02-01',
      endISO: '2024-02-29',
      monthName: 'Febrero',
    });
    expect(getMonthDateBounds(2026, 12)).toEqual({
      startISO: '2026-12-01',
      endISO: '2026-12-31',
      monthName: 'Diciembre',
    });
  });

  it('filtra establecimientos por nombre o categoría y formatea soles', () => {
    const report = buildMonthlyMerchantReport({
      year: 2026,
      month: 12,
      rows: [
        makeRow({ id: '1', merchantId: 'm-1', merchantName: 'Menú UNSA', categoryName: 'Alimentación', amountCents: 1250 }),
        makeRow({ id: '2', merchantId: 'm-2', merchantName: 'Combi', categoryName: 'Transporte', amountCents: 250 }),
      ],
    });

    expect(filterMerchantReportItems(report.items, 'transporte')).toHaveLength(1);
    expect(filterMerchantReportItems(report.items, 'menú')[0].merchantName).toBe('Menú UNSA');
    expect(formatSolesFromCents(1250)).toBe('S/ 12.50');
  });
});
