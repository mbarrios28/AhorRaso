import { z } from 'zod';

/**
 * Validación de período mensual para el reporte por establecimiento (RF-017).
 */
export const merchantReportPeriodSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  month: z.number().int().min(1).max(12),
});

export type MerchantReportPeriod = z.infer<typeof merchantReportPeriodSchema>;

export interface RawMerchantExpenseRow {
  id: string;
  amountCents: number;
  occurredOn: string;
  createdAt: string;
  merchantId: string | null;
  merchantName: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  paymentMethod: string | null;
  note: string | null;
}

export interface MerchantTransactionSummary {
  id: string;
  occurredOn: string;
  amountCents: number;
  categoryName: string;
  paymentMethod: string | null;
  note: string | null;
}

export interface MerchantExpenseRow {
  key: string;
  merchantId: string | null;
  merchantName: string;
  totalCents: number;
  percentage: number;
  transactionCount: number;
  averageTicketCents: number;
  topCategoryName: string;
  topCategoryColor: string;
  recentTransactions: MerchantTransactionSummary[];
}

export interface MonthlyMerchantReport {
  year: number;
  month: number;
  monthName: string;
  totalExpenseCents: number;
  merchantCount: number;
  topMerchantName: string | null;
  topMerchantPercentage: number;
  items: MerchantExpenseRow[];
}
