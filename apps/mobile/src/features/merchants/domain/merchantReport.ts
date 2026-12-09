import { colors } from '@/core/theme/colors';
import type {
  MerchantExpenseRow,
  MonthlyMerchantReport,
  RawMerchantExpenseRow,
} from './types';

export const UNNAMED_MERCHANT_LABEL = 'Sin establecimiento';
const DEFAULT_CATEGORY_LABEL = 'Otros gastos';
const MAX_RECENT_TX_PER_MERCHANT = 5;

const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Setiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

/**
 * Formatea un monto en céntimos enteros como moneda peruana ("S/ 12.50").
 */
export function formatSolesFromCents(cents: number): string {
  return `S/ ${(cents / 100).toFixed(2)}`;
}

/**
 * Devuelve los límites ISO inclusivos ("YYYY-MM-01" .. "YYYY-MM-DD") de un mes calendario.
 */
export function getMonthDateBounds(
  year: number,
  month: number
): { startISO: string; endISO: string; monthName: string } {
  const totalDays = new Date(year, month, 0).getDate();
  const monthPadded = String(month).padStart(2, '0');
  return {
    startISO: `${year}-${monthPadded}-01`,
    endISO: `${year}-${monthPadded}-${String(totalDays).padStart(2, '0')}`,
    monthName: MONTH_NAMES[month - 1] ?? 'Mes',
  };
}

/**
 * Agrupa gastos mensuales por establecimiento, calcula participación porcentual,
 * ticket promedio y ordena de mayor a menor gasto total (HU-11 / RF-017).
 */
export function buildMonthlyMerchantReport(params: {
  year: number;
  month: number;
  rows: readonly RawMerchantExpenseRow[];
}): MonthlyMerchantReport {
  const { monthName } = getMonthDateBounds(params.year, params.month);

  if (params.rows.length === 0) {
    return {
      year: params.year,
      month: params.month,
      monthName,
      totalExpenseCents: 0,
      merchantCount: 0,
      topMerchantName: null,
      topMerchantPercentage: 0,
      items: [],
    };
  }

  interface MerchantBucket {
    key: string;
    merchantId: string | null;
    merchantName: string;
    totalCents: number;
    transactionCount: number;
    categoryTotals: Map<string, { totalCents: number; color: string }>;
    transactions: (RawMerchantExpenseRow & { resolvedCategory: string })[];
  }

  const buckets = new Map<string, MerchantBucket>();
  let totalExpenseCents = 0;

  for (const row of params.rows) {
    if (!Number.isFinite(row.amountCents) || row.amountCents <= 0) continue;

    const cleanName = row.merchantName?.trim() || '';
    const hasMerchant = Boolean(row.merchantId && cleanName.length > 0);
    const key = hasMerchant ? `m:${row.merchantId}` : 'm:__none__';
    const merchantName = hasMerchant ? cleanName : UNNAMED_MERCHANT_LABEL;
    const categoryName = row.categoryName?.trim() || DEFAULT_CATEGORY_LABEL;
    const categoryColor = row.categoryColor || colors.ink3;

    totalExpenseCents += row.amountCents;

    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        key,
        merchantId: hasMerchant ? row.merchantId : null,
        merchantName,
        totalCents: 0,
        transactionCount: 0,
        categoryTotals: new Map(),
        transactions: [],
      };
      buckets.set(key, bucket);
    }

    bucket.totalCents += row.amountCents;
    bucket.transactionCount += 1;
    bucket.transactions.push({ ...row, resolvedCategory: categoryName });

    const prevCat = bucket.categoryTotals.get(categoryName);
    bucket.categoryTotals.set(categoryName, {
      totalCents: (prevCat?.totalCents ?? 0) + row.amountCents,
      color: prevCat?.color ?? categoryColor,
    });
  }

  const items: MerchantExpenseRow[] = [];

  for (const bucket of buckets.values()) {
    let topCategoryName = DEFAULT_CATEGORY_LABEL;
    let topCategoryColor: string = colors.ink3;
    let topCategoryCents = -1;

    for (const [catName, stats] of bucket.categoryTotals.entries()) {
      if (stats.totalCents > topCategoryCents) {
        topCategoryCents = stats.totalCents;
        topCategoryName = catName;
        topCategoryColor = stats.color;
      }
    }

    const sortedTxs = [...bucket.transactions].sort((a, b) => {
      if (a.occurredOn !== b.occurredOn) {
        return b.occurredOn.localeCompare(a.occurredOn);
      }
      return b.createdAt.localeCompare(a.createdAt);
    });

    const percentage =
      totalExpenseCents > 0
        ? Math.round((bucket.totalCents * 1000) / totalExpenseCents) / 10
        : 0;

    items.push({
      key: bucket.key,
      merchantId: bucket.merchantId,
      merchantName: bucket.merchantName,
      totalCents: bucket.totalCents,
      percentage,
      transactionCount: bucket.transactionCount,
      averageTicketCents: Math.round(bucket.totalCents / bucket.transactionCount),
      topCategoryName,
      topCategoryColor,
      recentTransactions: sortedTxs
        .slice(0, MAX_RECENT_TX_PER_MERCHANT)
        .map((tx) => ({
          id: tx.id,
          occurredOn: tx.occurredOn,
          amountCents: tx.amountCents,
          categoryName: tx.resolvedCategory,
          paymentMethod: tx.paymentMethod,
          note: tx.note,
        })),
    });
  }

  items.sort((a, b) => {
    if (b.totalCents !== a.totalCents) return b.totalCents - a.totalCents;
    if (b.transactionCount !== a.transactionCount) {
      return b.transactionCount - a.transactionCount;
    }
    return a.merchantName.localeCompare(b.merchantName, 'es');
  });

  const top = items[0] ?? null;

  return {
    year: params.year,
    month: params.month,
    monthName,
    totalExpenseCents,
    merchantCount: items.length,
    topMerchantName: top ? top.merchantName : null,
    topMerchantPercentage: top ? top.percentage : 0,
    items,
  };
}

/**
 * Filtra los ítems de un reporte por nombre de establecimiento o categoría.
 */
export function filterMerchantReportItems(
  items: readonly MerchantExpenseRow[],
  searchTerm: string
): MerchantExpenseRow[] {
  const q = searchTerm.trim().toLowerCase();
  if (!q) return [...items];

  return items.filter(
    (item) =>
      item.merchantName.toLowerCase().includes(q) ||
      item.topCategoryName.toLowerCase().includes(q)
  );
}
