import { DEV_USER_ID } from '@/core/dev/constants';
import { countRows, OTHER_USER_ID, resetDatabase } from '../../../../../test/helpers/test-db';
import { EDUCATION_TIPS } from '../../domain/tipsCatalog';
import { educationRepository } from '../education.repository';

describe('educationRepository (SQLite)', () => {
  beforeEach(() => resetDatabase());

  it('inicia con cero cápsulas leídas y marca una cápsula de forma idempotente', () => {
    const initial = educationRepository.getSummary(DEV_USER_ID);
    expect(initial.readCount).toBe(0);
    expect(initial.totalCount).toBe(EDUCATION_TIPS.length);

    educationRepository.markAsRead(DEV_USER_ID, 'tip-hormiga-10');
    educationRepository.markAsRead(DEV_USER_ID, 'tip-hormiga-10');

    expect(countRows('education_progress')).toBe(1);

    const updated = educationRepository.getSummary(DEV_USER_ID);
    expect(updated.readCount).toBe(1);
    expect(updated.tips.find((t) => t.id === 'tip-hormiga-10')?.isRead).toBe(true);
  });

  it('mantiene aislamiento por usuario y permite desmarcar lectura', () => {
    educationRepository.markAsRead(DEV_USER_ID, 'tip-deudas-metodos');

    expect(educationRepository.getSummary(DEV_USER_ID).readCount).toBe(1);
    expect(educationRepository.getSummary(OTHER_USER_ID).readCount).toBe(0);

    educationRepository.markAsUnread(DEV_USER_ID, 'tip-deudas-metodos');
    expect(educationRepository.getSummary(DEV_USER_ID).readCount).toBe(0);
    expect(countRows('education_progress')).toBe(0);
  });

  it('rechaza identificadores de cápsula inexistentes', () => {
    expect(() => educationRepository.markAsRead(DEV_USER_ID, 'no-existe')).toThrow();
    expect(countRows('education_progress')).toBe(0);
  });
});
