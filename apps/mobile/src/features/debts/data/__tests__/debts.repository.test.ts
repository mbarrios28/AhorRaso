import { ZodError } from 'zod';
import { DEV_USER_ID } from '@/core/dev/constants';
import { sqliteDb } from '@/core/db';
import { countRows, OTHER_USER_ID, resetDatabase } from '../../../../../test/helpers/test-db';
import { debtsRepository } from '../debts.repository';

const input = {
  name: 'Préstamo',
  outstandingBalanceCents: '19,99',
  annualInterestRateBps: '4.01',
  minimumPaymentCents: '0.07',
};

describe('debtsRepository', () => {
  beforeEach(() => resetDatabase());

  it('guarda y recupera los valores exactos sin afectar el perfil, historial ni outbox', () => {
    const profile = sqliteDb.getAllSync('SELECT * FROM profile');
    const created = debtsRepository.create(DEV_USER_ID, input);
    expect(created).toMatchObject({
      id: expect.stringMatching(/^[\da-f-]{36}$/),
      createdAt: expect.stringMatching(/Z$/),
      userId: DEV_USER_ID,
      outstandingBalanceCents: 1999,
      annualInterestRateBps: 401,
      minimumPaymentCents: 7,
    });
    expect(debtsRepository.list(DEV_USER_ID)).toEqual([created]);
    expect(countRows('transactions')).toBe(0);
    expect(countRows('outbox')).toBe(0);
    expect(sqliteDb.getAllSync('SELECT * FROM profile')).toEqual(profile);
  });

  it('lista exclusivamente las deudas del propietario solicitado', () => {
    const first = debtsRepository.create(DEV_USER_ID, input);
    const other = debtsRepository.create(OTHER_USER_ID, input);
    expect(debtsRepository.list(DEV_USER_ID)).toEqual([first]);
    expect(debtsRepository.list(OTHER_USER_ID)).toEqual([other]);
    expect(debtsRepository.list('usuario sin deudas')).toEqual([]);
  });

  it('guarda tasa anual en 0 cuando se deja vacía (opcional)', () => {
    const created = debtsRepository.create(DEV_USER_ID, { ...input, annualInterestRateBps: '' });
    expect(created.annualInterestRateBps).toBe(0);
    expect(debtsRepository.list(DEV_USER_ID)).toEqual([created]);
  });

  it('rechaza una deuda inválida sin insertar una fila parcial', () => {
    expect(() => debtsRepository.create(DEV_USER_ID, { ...input, outstandingBalanceCents: '' })).toThrow(ZodError);
    expect(countRows('debts')).toBe(0);
  });

  it('actualiza los datos de una deuda respetando el aislamiento por usuario', () => {
    const profile = sqliteDb.getAllSync('SELECT * FROM profile');
    const created = debtsRepository.create(DEV_USER_ID, input);
    const updated = debtsRepository.update(DEV_USER_ID, created.id, {
      name: 'Tarjeta BCP',
      outstandingBalanceCents: '450,50',
      annualInterestRateBps: '24.5',
      minimumPaymentCents: '50,00',
    });

    expect(updated).toEqual({
      ...created,
      name: 'Tarjeta BCP',
      outstandingBalanceCents: 45050,
      annualInterestRateBps: 2450,
      minimumPaymentCents: 5000,
    });
    expect(debtsRepository.list(DEV_USER_ID)).toEqual([updated]);

    // No permite actualizar deudas de otro usuario ni inexistentes
    expect(debtsRepository.update(OTHER_USER_ID, created.id, input)).toBeNull();
    expect(debtsRepository.update(DEV_USER_ID, 'inexistente', input)).toBeNull();
    expect(debtsRepository.list(DEV_USER_ID)).toEqual([updated]);

    // No afecta perfil, historial ni outbox
    expect(countRows('transactions')).toBe(0);
    expect(countRows('outbox')).toBe(0);
    expect(sqliteDb.getAllSync('SELECT * FROM profile')).toEqual(profile);
  });

  it('registra un abono parcial y ajusta la cuota mínima si supera el nuevo saldo', () => {
    const created = debtsRepository.create(DEV_USER_ID, {
      name: 'Cuota laptop',
      outstandingBalanceCents: '100,00',
      annualInterestRateBps: '12',
      minimumPaymentCents: '40,00',
    });

    // Abono de S/ 75,00 -> saldo queda en S/ 25,00 y cuota mínima se ajusta a S/ 25,00
    const result = debtsRepository.recordPayment(DEV_USER_ID, created.id, '75,00');
    expect(result).toEqual({
      status: 'updated',
      debt: {
        ...created,
        outstandingBalanceCents: 2500,
        minimumPaymentCents: 2500,
      },
    });
    expect(debtsRepository.list(DEV_USER_ID)).toEqual([
      {
        ...created,
        outstandingBalanceCents: 2500,
        minimumPaymentCents: 2500,
      },
    ]);
  });

  it('liquida y elimina la deuda cuando el abono iguala o supera el saldo pendiente', () => {
    const first = debtsRepository.create(DEV_USER_ID, {
      name: 'Deuda exacta',
      outstandingBalanceCents: '50,00',
      annualInterestRateBps: '10',
      minimumPaymentCents: '10,00',
    });
    const second = debtsRepository.create(DEV_USER_ID, {
      name: 'Deuda excedente',
      outstandingBalanceCents: '30,00',
      annualInterestRateBps: '0',
      minimumPaymentCents: '5,00',
    });

    expect(debtsRepository.recordPayment(DEV_USER_ID, first.id, '50.00')).toEqual({
      status: 'paid_off',
    });
    expect(debtsRepository.recordPayment(DEV_USER_ID, second.id, '45,00')).toEqual({
      status: 'paid_off',
    });
    expect(debtsRepository.list(DEV_USER_ID)).toEqual([]);
  });

  it('valida el monto del abono y protege las deudas de otros usuarios al abonar', () => {
    const created = debtsRepository.create(DEV_USER_ID, input);

    expect(() => debtsRepository.recordPayment(DEV_USER_ID, created.id, '')).toThrow(ZodError);
    expect(() => debtsRepository.recordPayment(DEV_USER_ID, created.id, '0')).toThrow(ZodError);
    expect(() => debtsRepository.recordPayment(DEV_USER_ID, created.id, '-5')).toThrow(ZodError);
    expect(debtsRepository.recordPayment(OTHER_USER_ID, created.id, '10,00')).toBeNull();
    expect(debtsRepository.list(DEV_USER_ID)).toEqual([created]);
  });

  it('elimina únicamente la deuda perteneciente al usuario solicitado', () => {
    const mine = debtsRepository.create(DEV_USER_ID, input);
    const other = debtsRepository.create(OTHER_USER_ID, input);

    expect(debtsRepository.remove(OTHER_USER_ID, mine.id)).toBe(false);
    expect(debtsRepository.remove(DEV_USER_ID, 'inexistente')).toBe(false);
    expect(debtsRepository.list(DEV_USER_ID)).toEqual([mine]);

    expect(debtsRepository.remove(DEV_USER_ID, mine.id)).toBe(true);
    expect(debtsRepository.list(DEV_USER_ID)).toEqual([]);
    expect(debtsRepository.list(OTHER_USER_ID)).toEqual([other]);
  });
});
