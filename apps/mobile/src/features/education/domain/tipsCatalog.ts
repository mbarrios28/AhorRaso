import type {
  EducationCatalogSummary,
  EducationTip,
  EducationTipWithStatus,
  EducationTopic,
} from './types';

export const EDUCATION_TOPICS: { value: EducationTopic; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'hormiga', label: 'Gastos hormiga' },
  { value: 'presupuesto', label: 'Presupuesto' },
  { value: 'deudas', label: 'Deudas' },
  { value: 'ahorro', label: 'Ahorro' },
];

/**
 * Catálogo local offline de micro-cápsulas financieras contextualizadas
 * a estudiantes universitarios peruanos (HU-11 / RF-016).
 */
export const EDUCATION_TIPS: EducationTip[] = [
  {
    id: 'tip-hormiga-10',
    topic: 'hormiga',
    topicLabel: 'Gastos hormiga',
    readTimeLabel: '2 min',
    title: 'Controla la regla de los S/ 10 diarios',
    summary: 'Identifica compras pequeñas repetitivas en kioscos, snacks y transporte.',
    body: 'Los gastos menores a S/ 15 parecen inofensivos en el momento, pero repetidos 20 días al mes superan el costo de servicios o materiales de estudio. Usa el dictado por voz de AhorRaso apenas pagues para hacer visibles esas fugas.',
    example:
      'Ejemplo práctico: Si reduces compras impulsivas de S/ 115.00 a S/ 60.00 al mes, liberas S/ 55.00 directos para tu meta de ahorro.',
    actionRoute: '/merchant-report',
    actionLabel: 'Ver mis comercios',
  },
  {
    id: 'tip-presupuesto-503020',
    topic: 'presupuesto',
    topicLabel: 'Presupuesto',
    readTimeLabel: '3 min',
    title: 'Método 50 / 30 / 20 adaptado a estudiantes',
    summary: 'Distribuye mesadas o ingresos part-time sin descuidar tus gastos fijos.',
    body: 'Divide tus ingresos mensuales en tres bloques simples: 50% para esenciales (pasajes, menú, copias, servicios), 30% para estilo de vida y salidas, y 20% destinado a ahorro o pago acelerado de deudas.',
    example:
      'Con S/ 850.00 al mes: S/ 425 para esenciales, S/ 255 para ocio y S/ 170 directo a tu meta o deuda prioritaria.',
    actionRoute: '/budgets',
    actionLabel: 'Ir a Presupuestos',
  },
  {
    id: 'tip-ahorro-primero',
    topic: 'ahorro',
    topicLabel: 'Ahorro',
    readTimeLabel: '2 min',
    title: 'Págate a ti primero al recibir un ingreso',
    summary: 'Aparta tu cuota periódica antes de empezar a gastar en la semana.',
    body: 'No esperes a ver qué sobra a fin de mes. Apenas registres un ingreso en AhorRaso, define tu cuota semanal o quincenal en Metas de Ahorro y ajusta tus topes por categoría al saldo restante.',
    example:
      'Separar S/ 35 semanales al inicio del ciclo evita gastar ese monto en salidas imprevistas de fin de semana.',
    actionRoute: '/savings',
    actionLabel: 'Ir a Metas',
  },
  {
    id: 'tip-deudas-metodos',
    topic: 'deudas',
    topicLabel: 'Deudas',
    readTimeLabel: '3 min',
    title: '¿Avalancha o Bola de nieve para salir de deudas?',
    summary: 'Elige la estrategia que mejor se adapte a tus tasas de interés y saldo.',
    body: 'El método Avalancha prioriza la deuda con mayor tasa anual para pagar menos intereses en total. El método Bola de nieve prioriza el saldo más pequeño para cancelar obligaciones rápido y ganar impulso.',
    example:
      'En el módulo Priorizar deudas (RF-015) cubre primero todos los pagos mínimos y destina todo excedente a la deuda #1.',
    actionRoute: '/debts',
    actionLabel: 'Priorizar deudas',
  },
  {
    id: 'tip-presupuesto-semanal',
    topic: 'presupuesto',
    topicLabel: 'Presupuesto',
    readTimeLabel: '2 min',
    title: 'Usa topes semanales en categorías volátiles',
    summary: 'Evita quedarte sin presupuesto en la primera quincena del mes.',
    body: 'En categorías diarias como Alimentación o Diversión, un límite mensual suele consumirse demasiado rápido. Configurar presupuestos semanales o quincenales con alertas al 80% mantiene estable tu diario seguro.',
    example:
      'Divide S/ 240 mensuales en S/ 60 semanales y activa la alerta preventiva al llegar a S/ 48.',
    actionRoute: '/budgets',
    actionLabel: 'Configurar topes',
  },
  {
    id: 'tip-hormiga-comercios',
    topic: 'hormiga',
    topicLabel: 'Gastos hormiga',
    readTimeLabel: '2 min',
    title: 'Audita tu Top 3 de comercios al cierre de mes',
    summary: 'Agrupar gastos por establecimiento revela dónde se concentra tu dinero.',
    body: 'Revisar movimientos sueltos oculta cuánto gastas en un mismo local. El reporte agrupado por establecimiento muestra qué tienda, restaurante o ruta de transporte absorbe el mayor porcentaje de tu mes.',
    example:
      'Si un solo comercio supera el 30% de tu gasto mensual, evalúa alternativas como llevar almuerzo o comprar en grupo.',
    actionRoute: '/merchant-report',
    actionLabel: 'Abrir reporte',
  },
];

export function isValidEducationTipId(tipId: string): boolean {
  return EDUCATION_TIPS.some((t) => t.id === tipId);
}

/**
 * Combina el catálogo estático con el mapa de lecturas persistidas del usuario.
 */
export function buildEducationSummary(
  readMap: ReadonlyMap<string, string>,
  catalog: readonly EducationTip[] = EDUCATION_TIPS
): EducationCatalogSummary {
  const tips: EducationTipWithStatus[] = catalog.map((tip) => {
    const readAt = readMap.get(tip.id) ?? null;
    return {
      ...tip,
      isRead: readAt !== null,
      readAt,
    };
  });

  const readCount = tips.filter((t) => t.isRead).length;
  const featuredTip = tips.find((t) => !t.isRead) ?? tips[0];

  return {
    totalCount: tips.length,
    readCount,
    featuredTip,
    tips,
  };
}

/**
 * Filtra cápsulas educativas por tema y texto de búsqueda.
 */
export function filterEducationTips<T extends EducationTip>(
  tips: readonly T[],
  topic: EducationTopic,
  search = ''
): T[] {
  const q = search.trim().toLowerCase();
  return tips.filter((tip) => {
    if (topic !== 'all' && tip.topic !== topic) return false;
    if (!q) return true;
    return (
      tip.title.toLowerCase().includes(q) ||
      tip.summary.toLowerCase().includes(q) ||
      tip.topicLabel.toLowerCase().includes(q)
    );
  });
}
