import { sqliteDb } from '@/core/db';
import { DEV_USER_ID } from '@/core/dev/constants';
import { dashboardRepository } from '@/features/dashboard/data/dashboard.repository';
import { pinService } from '@/features/security/data/pin.service';
import { LocalSession, LOCK_AFTER_MS, canRenderFinancialRoutes } from '@/features/security/data/session';
import { countRows, getOutboxEntries, resetDatabase } from '../../../../../test/helpers/test-db';
import { setQuickVoiceAllowed } from '../quick-voice-policy';
import { canStartQuickVoice, prepareQuickVoiceTransaction } from '../quick-voice-transaction';
import { transactionsRepository } from '../transactions.repository';

jest.mock('@/features/security/data/pin-kdf', () => ({
  ...jest.requireActual('@/features/security/data/pin-kdf'),
  derivePinVerifier: jest.fn(async () => 'a'.repeat(64)),
}));

const foreground = () => true;
const background = () => false;

describe('registro rápido por voz', () => {
  beforeAll(async () => {
    expect(await canStartQuickVoice()).toBe(false);
    await setQuickVoiceAllowed(true, foreground);
    expect(await canStartQuickVoice()).toBe(false);
    await pinService.configurePin('965714', '965714');
  });

  beforeEach(async () => {
    resetDatabase();
    await setQuickVoiceAllowed(true, foreground);
  });

  it.each([
    ['Gasté cinco lucas en el menú', 'expense', 500, 'Alimentación', null],
    ['Gasté dos soles en transporte', 'expense', 200, 'Transporte', null],
    ['Pagué veinte soles por Yape', 'expense', 2000, 'Otros gastos', 'digital'],
    ['Recibí cincuenta soles', 'income', 5000, 'Otros ingresos', undefined],
    ['Me depositaron cien soles', 'income', 10000, 'Otros ingresos', undefined],
  ])('interpreta y registra «%s» con la sesión bloqueada', async (phrase, type, amountCents, categoryId, paymentMethod) => {
    const session = new LocalSession();
    session.initialize({ pin: true, password: false });
    session.setAppState('active', 0, 0);
    session.setRestrictedInteraction(true, 1);
    const submission = prepareQuickVoiceTransaction(phrase);
    expect(submission.preview).toMatchObject({ type, amountCents, categoryId, entryMethod: 'voice' });
    if (submission.preview.type === 'expense') expect(submission.preview.paymentMethod).toBe(paymentMethod);
    expect(() => Object.assign(submission.preview, { amountCents: 1 })).toThrow();
    expect(countRows('transactions')).toBe(0);
    expect(await submission.confirm('cash', foreground)).toBeUndefined();
    expect(canRenderFinancialRoutes(session.getSnapshot(), true)).toBe(false);
    session.setRestrictedInteraction(false, 10);
    expect(session.getSnapshot().status).toBe('locked');
    const rows = transactionsRepository.searchHistory(DEV_USER_ID).items;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ type, amountCents, entryMethod: 'voice' });
    if (paymentMethod === 'digital') expect(rows[0].paymentMethod).toBe('digital');
    expect(getOutboxEntries('transactions')).toMatchObject([{ entityId: rows[0].id, op: 'upsert' }]);
  });

  it('requiere consentimiento autenticado y lo verifica de nuevo al confirmar', async () => {
    await expect(setQuickVoiceAllowed(false, background)).rejects.toThrow('Authentication required');
    const submission = prepareQuickVoiceTransaction('Recibí cincuenta soles');
    await setQuickVoiceAllowed(false, foreground);
    expect(await canStartQuickVoice()).toBe(false);
    await expect(setQuickVoiceAllowed(true, background)).rejects.toThrow('Authentication required');
    await expect(submission.confirm(null, foreground)).rejects.toMatchObject({ code: 'forbidden' });
    expect(countRows('transactions')).toBe(0);
  });

  it('cancela una confirmación pendiente al salir o perder el primer plano', async () => {
    const submission = prepareQuickVoiceTransaction('Recibí cincuenta soles');
    const inProgress = submission.confirm(null, foreground);
    submission.cancel();
    await expect(inProgress).rejects.toMatchObject({ code: 'cancelled' });
    const whileBackground = prepareQuickVoiceTransaction('Pagué veinte soles por Yape');
    await expect(whileBackground.confirm(null, background)).rejects.toMatchObject({ code: 'cancelled' });
    expect(countRows('transactions')).toBe(0);
    expect(getOutboxEntries('transactions')).toHaveLength(0);
  });

  it.each([
    'veinte soles', 'Gasté cero soles', 'Gasté -20 soles', 'Gasté cien dólares',
    'Gasté 20 USD', 'Recibí menos veinte soles', 'Pagué veinte soles por Yape en efectivo',
    'No gasté veinte soles', 'Gasté veinte soles y recibí dos soles',
    'Recibí cincuenta soles y cien soles',
  ])('rechaza una expresión inválida, múltiple o ambigua «%s»', (phrase) => {
    expect(() => prepareQuickVoiceTransaction(phrase)).toThrow('invalid');
    expect(countRows('transactions')).toBe(0);
  });

  it('rechaza alternativas de voz con montos distintos', () => {
    expect(() => prepareQuickVoiceTransaction('Recibí cincuenta soles', [
      { transcript: 'Recibí sesenta soles', confidence: 0.9 },
    ])).toThrow('invalid');
  });

  it('valida el método de pago y conserva las transacciones existentes', async () => {
    const first = prepareQuickVoiceTransaction('Recibí cincuenta soles');
    await first.confirm(null, foreground);
    const second = prepareQuickVoiceTransaction('Gasté dos soles en transporte');
    await expect(second.confirm(null, foreground)).rejects.toMatchObject({ code: 'invalid' });
    await second.confirm('cash', foreground);
    expect(transactionsRepository.searchHistory(DEV_USER_ID).items).toHaveLength(2);
    expect(dashboardRepository.getDashboardSummary(DEV_USER_ID)).toMatchObject({
      balanceCents: 4800, monthlyIncomeCents: 5000, monthlyExpenseCents: 200,
    });
  });

  it('arroja error cuando la categoría pública deja de estar activa antes de guardar', async () => {
    const submission = prepareQuickVoiceTransaction('Gasté dos soles en transporte');
    sqliteDb.runSync("UPDATE categories SET deleted_at = 'test' WHERE name = 'Transporte'");
    await expect(submission.confirm('cash', foreground)).rejects.toMatchObject({ code: 'invalid' });
    expect(countRows('transactions')).toBe(0);
  });

  it('comparte una confirmación concurrente y omite un segundo registro de la misma captura', async () => {
    const submission = prepareQuickVoiceTransaction('Recibí cincuenta soles');
    const first = submission.confirm(null, foreground);
    expect(submission.confirm(null, foreground)).toBe(first);
    await first;
    await submission.confirm(null, foreground);
    expect(countRows('transactions')).toBe(1);
    expect(getOutboxEntries('transactions')).toHaveLength(1);
  });

  it('revierte movimiento, comercio, saldo y outbox si falla el encolado y permite reintentar', async () => {
    const submission = prepareQuickVoiceTransaction('Gasté veinte soles en Starbucks con Yape');
    expect(submission.preview).toMatchObject({ merchantName: 'Starbucks' });
    sqliteDb.execSync(`
      CREATE TEMP TRIGGER fail_quick_voice_outbox BEFORE INSERT ON outbox
      WHEN NEW.entity = 'transactions'
      BEGIN SELECT RAISE(ABORT, 'test outbox failure'); END;
    `);
    try {
      await expect(submission.confirm(null, foreground)).rejects.toThrow();
      expect(countRows('transactions')).toBe(0);
      expect(countRows('merchants')).toBe(0);
      expect(getOutboxEntries('merchants')).toHaveLength(0);
      expect(getOutboxEntries('transactions')).toHaveLength(0);
      expect(dashboardRepository.getDashboardSummary(DEV_USER_ID).balanceCents).toBe(0);
    } finally {
      sqliteDb.execSync('DROP TRIGGER fail_quick_voice_outbox');
    }
    await submission.confirm(null, foreground);
    expect(countRows('transactions')).toBe(1);
    expect(countRows('merchants')).toBe(1);
    expect(getOutboxEntries('merchants')).toHaveLength(1);
    expect(getOutboxEntries('transactions')).toHaveLength(1);
  });

  it('mantiene el vencimiento original mientras hay una confirmación de voz', async () => {
    const session = new LocalSession();
    session.initialize({ pin: true, password: false });
    session.setAppState('active', 0, 0);
    session.finish(session.begin()!, true, 0);
    session.setRestrictedInteraction(true, LOCK_AFTER_MS - 2000);
    session.activity(LOCK_AFTER_MS - 500);
    session.checkInactivity(LOCK_AFTER_MS, 5);
    await prepareQuickVoiceTransaction('Recibí cincuenta soles').confirm(null, foreground);
    expect(canRenderFinancialRoutes(session.getSnapshot(), true)).toBe(false);
  });
});
