import {
  buildEducationSummary,
  EDUCATION_TIPS,
  filterEducationTips,
  isValidEducationTipId,
} from '../tipsCatalog';

describe('tipsCatalog (RF-016)', () => {
  it('mantiene identificadores únicos y contenido completo en todas las cápsulas', () => {
    const ids = EDUCATION_TIPS.map((t) => t.id);
    expect(new Set(ids).size).toBe(EDUCATION_TIPS.length);
    expect(EDUCATION_TIPS.length).toBeGreaterThanOrEqual(6);
    for (const tip of EDUCATION_TIPS) {
      expect(tip.title.trim().length).toBeGreaterThan(0);
      expect(tip.body.trim().length).toBeGreaterThan(0);
      expect(tip.example.trim().length).toBeGreaterThan(0);
    }
    expect(isValidEducationTipId('tip-deudas-metodos')).toBe(true);
    expect(isValidEducationTipId('tip-inexistente')).toBe(false);
  });

  it('filtra por tema y término de búsqueda', () => {
    const debtTips = filterEducationTips(EDUCATION_TIPS, 'deudas');
    expect(debtTips).toHaveLength(1);
    expect(debtTips[0].id).toBe('tip-deudas-metodos');

    const searchTips = filterEducationTips(EDUCATION_TIPS, 'all', '50 / 30 / 20');
    expect(searchTips).toHaveLength(1);
    expect(searchTips[0].id).toBe('tip-presupuesto-503020');
  });

  it('calcula progreso de lectura y prioriza la primera cápsula no leída', () => {
    const readMap = new Map<string, string>([
      [EDUCATION_TIPS[0].id, '2026-12-02T10:00:00.000Z'],
    ]);
    const summary = buildEducationSummary(readMap);

    expect(summary.totalCount).toBe(EDUCATION_TIPS.length);
    expect(summary.readCount).toBe(1);
    expect(summary.featuredTip.id).toBe(EDUCATION_TIPS[1].id);
    expect(summary.tips[0].isRead).toBe(true);
    expect(summary.tips[1].isRead).toBe(false);
  });
});
