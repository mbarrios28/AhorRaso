import { and, eq, isNull } from 'drizzle-orm';
import { categories, db } from '@/core/db';
import { DEFAULT_CATEGORIES } from '@/core/db/init';
import { DEV_USER_ID } from '@/core/dev/constants';
import {
  createExpenseSchema,
  createIncomeSchema,
  paymentMethodSchema,
  type PaymentMethod,
  type SpeechAlternative,
} from '../domain/types';
import {
  extractMonetaryAmounts,
  parseVoiceIncomeTranscript,
  parseVoiceTranscript,
  resolveSpeechRepair,
} from '../domain/voiceParser';
import { extractPaymentMethodFromTokens } from '../domain/voice/slotExtractor';
import { tokenizeUtterance } from '../domain/voice/tokenizer';
import { transactionsRepository } from './transactions.repository';
import { isQuickVoiceAllowed } from './quick-voice-policy';

const MAX_TRANSCRIPT_LENGTH = 500;
const INCOME_VERBS = new Set(['recibi', 'recibimos', 'depositaron', 'deposito', 'abonaron', 'cobre', 'gane', 'ingreso', 'ingresaron', 'pagaron']);
const EXPENSE_VERBS = new Set(['gaste', 'gastamos', 'compre', 'compramos', 'pague', 'pagamos', 'egreso', 'gasto']);
const UNSUPPORTED_WORDS = new Set(['no', 'menos', 'negativo', 'negativos', 'dolar', 'dolares', 'usd', 'euro', 'euros', 'eur']);

// The preview uses the public seed catalog. Private categories, merchants and
// learned history are never used as recognition hints or preview suggestions.
const catalog = DEFAULT_CATEGORIES.map(({ name, type }) => ({ id: name, name, type }));
const vocabulary = { income: INCOME_VERBS, expense: EXPENSE_VERBS };

function parseDraft(text: string, referenceDate: Date) {
  if (!text || text.length > MAX_TRANSCRIPT_LENGTH) return null;
  const activeText = resolveSpeechRepair(text).activeText;
  const tokens = tokenizeUtterance(activeText);
  const words = tokens.map(({ norm }) => norm);
  const isIncome = words.some((word) => vocabulary.income.has(word));
  const isExpense = words.some((word) => vocabulary.expense.has(word));
  if (isIncome === isExpense || words.some((word) => UNSUPPORTED_WORDS.has(word))) return null;
  if (/[−-]\s*\d|[$€]/.test(activeText)) return null;
  if (extractMonetaryAmounts(activeText).length !== 1) return null;
  const options = { userCategories: catalog, referenceDate };

  if (isIncome) {
    const item = parseVoiceIncomeTranscript(text, options);
    if (!item) return null;
    const data = createIncomeSchema.safeParse({
      amountCents: item.amountCents, occurredOn: item.occurredOn,
      categoryId: item.categoryId ?? 'Otros ingresos', source: item.source || 'Sin especificar',
      entryMethod: 'voice',
    });
    return data.success ? { type: 'income' as const, ...data.data } : null;
  }

  const items = parseVoiceTranscript(text, options);
  if (items.length !== 1) return null;
  const item = items[0];
  const payment = extractPaymentMethodFromTokens(tokens);
  if (payment.explicit) {
    const remaining = tokens.filter((_, index) => !payment.matchedTokenIndices.includes(index));
    const otherPayment = extractPaymentMethodFromTokens(remaining);
    if (otherPayment.explicit && otherPayment.method !== payment.method) return null;
  }
  const data = createExpenseSchema.safeParse({
    amountCents: item.amountCents, occurredOn: item.occurredOn,
    categoryId: item.categoryId ?? 'Otros gastos', merchantName: item.merchantName,
    paymentMethod: item.paymentMethod, entryMethod: 'voice',
  });
  return data.success ? {
    type: 'expense' as const, ...data.data, paymentMethod: payment.explicit ? payment.method : null,
  } : null;
}

type Draft = NonNullable<ReturnType<typeof parseDraft>>;

export class QuickVoiceError extends Error {
  constructor(readonly code: 'forbidden' | 'invalid' | 'cancelled') {
    super(code);
  }
}

export async function canStartQuickVoice(): Promise<boolean> {
  try {
    return await isQuickVoiceAllowed();
  } catch {
    return false;
  }
}

export function prepareQuickVoiceTransaction(transcript: string, alternatives: SpeechAlternative[] = []) {
  const now = new Date();
  const parsed = parseDraft(transcript, now);
  if (!parsed) throw new QuickVoiceError('invalid');
  const draft: Draft = parsed;

  // Conflicting interpretations require another capture and a fresh confirmation.
  for (const { transcript: alternative } of alternatives.slice(0, 5)) {
    if (alternative === transcript) continue;
    const other = parseDraft(alternative, now);
    if (other && (other.type !== draft.type || other.amountCents !== draft.amountCents ||
        other.occurredOn !== draft.occurredOn ||
        (other.type === 'expense' && draft.type === 'expense' && other.paymentMethod !== draft.paymentMethod &&
          other.paymentMethod !== null && draft.paymentMethod !== null))) {
      throw new QuickVoiceError('invalid');
    }
  }

  let cancelled = false;
  let confirmation: Promise<void> | undefined;

  async function persist(paymentMethod: PaymentMethod | null, isForeground: () => boolean): Promise<void> {
    if (!await canStartQuickVoice()) throw new QuickVoiceError('forbidden');
    if (cancelled || !isForeground()) throw new QuickVoiceError('cancelled');

    const category = db.select({ id: categories.id }).from(categories)
      .where(and(
        eq(categories.userId, DEV_USER_ID), eq(categories.type, draft.type),
        eq(categories.name, draft.categoryId), eq(categories.isDefault, 1), isNull(categories.deletedAt),
      )).get();
    if (!category) throw new QuickVoiceError('invalid');

    if (draft.type === 'income') {
      transactionsRepository.createIncome(DEV_USER_ID, { ...draft, categoryId: category.id });
    } else {
      const method = paymentMethodSchema.safeParse(draft.paymentMethod ?? paymentMethod);
      if (!method.success) throw new QuickVoiceError('invalid');
      transactionsRepository.createExpense(DEV_USER_ID, { ...draft, categoryId: category.id, paymentMethod: method.data });
    }
  }

  return {
    preview: Object.freeze<Draft>({ ...draft }),
    cancel() { cancelled = true; },
    confirm(paymentMethod: PaymentMethod | null, isForeground: () => boolean): Promise<void> {
      // Share a confirmation while in flight and after commit. A failed atomic
      // attempt can be retried without leaving a transaction or outbox row.
      confirmation ??= persist(paymentMethod, isForeground).catch((error: unknown) => {
        confirmation = undefined;
        throw error;
      });
      return confirmation;
    },
  };
}
