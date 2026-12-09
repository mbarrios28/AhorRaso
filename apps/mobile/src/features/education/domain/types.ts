import { z } from 'zod';

export type EducationTopic =
  | 'all'
  | 'hormiga'
  | 'presupuesto'
  | 'deudas'
  | 'ahorro';

export type EducationTipCategory = Exclude<EducationTopic, 'all'>;

export type EducationActionRoute =
  | '/debts'
  | '/budgets'
  | '/savings'
  | '/merchant-report';

export interface EducationTip {
  id: string;
  topic: EducationTipCategory;
  topicLabel: string;
  readTimeLabel: string;
  title: string;
  summary: string;
  body: string;
  example: string;
  actionRoute?: EducationActionRoute;
  actionLabel?: string;
}

export interface EducationTipWithStatus extends EducationTip {
  isRead: boolean;
  readAt: string | null;
}

export interface EducationCatalogSummary {
  totalCount: number;
  readCount: number;
  featuredTip: EducationTipWithStatus;
  tips: EducationTipWithStatus[];
}

export const markTipSchema = z.object({
  tipId: z.string().trim().min(1, 'Identificador de cápsula requerido.'),
});
