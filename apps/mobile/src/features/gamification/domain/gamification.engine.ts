/**
 * AhorRaso - Motor Puro de Gamificación y Micro-recompensas (HU-12 / RF-019)
 *
 * Evalúa insignias, calcula rachas, niveles financieros universitarios y
 * genera mensajes motivacionales personalizados y contextuales sin dependencias
 * de React Native ni de SQLite.
 */

import {
  BadgeCode,
  BadgeDefinition,
  BadgeProgress,
  GamificationEvaluation,
  GamificationMetrics,
  MotivationalMessage,
  StudentLevel,
} from './types';

/**
 * Catálogo de 7 insignias diseñadas para estudiantes universitarios.
 */
export const BADGE_CATALOG: readonly BadgeDefinition[] = [
  {
    code: 'first_step',
    title: 'Primer Paso',
    description: 'Registraste tu primer movimiento financiero en AhorRaso.',
    unlockHint: 'Registra tu primer ingreso o gasto.',
    icon: 'Footprints',
    tier: 'bronze',
    points: 50,
    category: 'habits',
  },
  {
    code: 'voice_agile',
    title: 'Voz Ágil',
    description: 'Usaste el dictado por voz para registrar un movimiento rápido.',
    unlockHint: 'Registra tu primer movimiento usando el micrófono.',
    icon: 'Mic',
    tier: 'bronze',
    points: 75,
    category: 'voice',
  },
  {
    code: 'streak_3',
    title: 'Racha Constante',
    description: 'Mantuviste 3 días seguidos anotando tus movimientos.',
    unlockHint: 'Registra movimientos durante 3 días consecutivos.',
    icon: 'Flame',
    tier: 'bronze',
    points: 100,
    category: 'habits',
  },
  {
    code: 'streak_7',
    title: 'Semana Imparable',
    description: 'Completaste 7 días consecutivos cuidando tu dinero.',
    unlockHint: 'Registra movimientos durante 7 días seguidos.',
    icon: 'Zap',
    tier: 'silver',
    points: 200,
    category: 'habits',
  },
  {
    code: 'budget_guardian',
    title: 'Guardián del Presupuesto',
    description: 'Mantienes todas tus categorías presupuestadas bajo el 80 % sin sobregiros.',
    unlockHint: 'Crea al menos un presupuesto activo y mantén tus categorías bajo el 80 %.',
    icon: 'ShieldCheck',
    tier: 'silver',
    points: 150,
    category: 'budget',
  },
  {
    code: 'disciplined_saver',
    title: 'Ahorrador Disciplinado',
    description: 'Creaste una meta de ahorro y realizaste abonos sin retiros anticipados.',
    unlockHint: 'Crea una meta de ahorro y realiza un abono sin cancelarla anticipadamente.',
    icon: 'PiggyBank',
    tier: 'silver',
    points: 150,
    category: 'savings',
  },
  {
    code: 'goal_completed',
    title: 'Meta Cumplida',
    description: 'Alcanzaste el 100 % de una meta de ahorro personal.',
    unlockHint: 'Completa el 100 % del objetivo de cualquiera de tus metas de ahorro.',
    icon: 'Trophy',
    tier: 'gold',
    points: 250,
    category: 'savings',
  },
] as const;

export const BADGE_BY_CODE: Readonly<Record<BadgeCode, BadgeDefinition>> = BADGE_CATALOG.reduce(
  (acc, badge) => {
    acc[badge.code] = badge;
    return acc;
  },
  {} as Record<BadgeCode, BadgeDefinition>
);

export const STUDENT_LEVELS: readonly {
  level: number;
  title: string;
  minPoints: number;
}[] = [
  { level: 1, title: 'Cachimbo Financiero', minPoints: 0 },
  { level: 2, title: 'Aprendiz del Ahorro', minPoints: 100 },
  { level: 3, title: 'Estratega Universitario', minPoints: 300 },
  { level: 4, title: 'Guardián Financiero', minPoints: 550 },
  { level: 5, title: 'Maestro AhorRaso', minPoints: 800 },
] as const;

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

/**
 * Convierte una fecha ISO `YYYY-MM-DD` en número de día UTC entero
 * para aritmética de rachas libre de desfases por zona horaria.
 */
export function isoDateToDayNumber(isoDate: string): number | null {
  const match = ISO_DATE_RE.exec(isoDate.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = Date.UTC(year, month - 1, day);
  const check = new Date(utc);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  return Math.floor(utc / MS_PER_DAY);
}

/**
 * Calcula la racha activa y la mejor racha histórica a partir de las fechas
 * (`YYYY-MM-DD`) con movimientos registrados.
 *
 * La racha actual se mantiene viva si el último registro fue hoy o ayer
 * respecto a `referenceDateISO`, para que el estudiante no pierda su progreso
 * visual al comenzar un nuevo día antes de su primer gasto.
 */
export function calculateStreaks(
  activeDatesISO: string[],
  referenceDateISO: string
): { currentStreakDays: number; longestStreakDays: number; activeDaysCount: number } {
  const uniqueDaysSet = new Set<number>();
  for (const d of activeDatesISO) {
    const dayNum = isoDateToDayNumber(d);
    if (dayNum !== null) {
      uniqueDaysSet.add(dayNum);
    }
  }

  const sortedDays = Array.from(uniqueDaysSet).sort((a, b) => a - b);
  if (sortedDays.length === 0) {
    return { currentStreakDays: 0, longestStreakDays: 0, activeDaysCount: 0 };
  }

  // Mejor racha histórica
  let longestStreakDays = 1;
  let runningStreak = 1;
  for (let i = 1; i < sortedDays.length; i++) {
    if (sortedDays[i] === sortedDays[i - 1] + 1) {
      runningStreak += 1;
      if (runningStreak > longestStreakDays) {
        longestStreakDays = runningStreak;
      }
    } else {
      runningStreak = 1;
    }
  }

  // Racha activa respecto a referenceDateISO
  const refDay = isoDateToDayNumber(referenceDateISO);
  if (refDay === null) {
    return {
      currentStreakDays: 0,
      longestStreakDays,
      activeDaysCount: sortedDays.length,
    };
  }

  // Considerar solo fechas hasta referenceDateISO (ignorar movimientos futuros)
  const daysUpToRef = sortedDays.filter((d) => d <= refDay);
  if (daysUpToRef.length === 0) {
    return {
      currentStreakDays: 0,
      longestStreakDays,
      activeDaysCount: sortedDays.length,
    };
  }

  const lastActiveDay = daysUpToRef[daysUpToRef.length - 1];
  if (refDay - lastActiveDay > 1) {
    return {
      currentStreakDays: 0,
      longestStreakDays,
      activeDaysCount: sortedDays.length,
    };
  }

  let currentStreakDays = 1;
  for (let i = daysUpToRef.length - 2; i >= 0; i--) {
    if (daysUpToRef[i] === daysUpToRef[i + 1] - 1) {
      currentStreakDays += 1;
    } else {
      break;
    }
  }

  return {
    currentStreakDays,
    longestStreakDays,
    activeDaysCount: sortedDays.length,
  };
}

/**
 * Calcula el nivel financiero del estudiante a partir de sus puntos acumulados.
 */
export function calculateStudentLevel(totalPoints: number): StudentLevel {
  const safePoints = Math.max(0, Math.floor(totalPoints));
  let currentIdx = 0;

  for (let i = 0; i < STUDENT_LEVELS.length; i++) {
    if (safePoints >= STUDENT_LEVELS[i].minPoints) {
      currentIdx = i;
    }
  }

  const currentTier = STUDENT_LEVELS[currentIdx];
  const nextTier = STUDENT_LEVELS[currentIdx + 1] ?? null;

  if (!nextTier) {
    return {
      level: currentTier.level,
      title: currentTier.title,
      minPoints: currentTier.minPoints,
      nextLevelPoints: null,
      currentPoints: safePoints,
      progressPercent: 100,
    };
  }

  const span = nextTier.minPoints - currentTier.minPoints;
  const gained = safePoints - currentTier.minPoints;
  const progressPercent = Math.min(100, Math.max(0, Math.round((gained / span) * 100)));

  return {
    level: currentTier.level,
    title: currentTier.title,
    minPoints: currentTier.minPoints,
    nextLevelPoints: nextTier.minPoints,
    currentPoints: safePoints,
    progressPercent,
  };
}

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)));
}

function evaluateBadgeRule(
  code: BadgeCode,
  metrics: GamificationMetrics
): { eligible: boolean; progress: BadgeProgress } {
  switch (code) {
    case 'first_step': {
      const eligible = metrics.totalTransactions >= 1;
      const current = eligible ? 1 : 0;
      return {
        eligible,
        progress: {
          code,
          current,
          target: 1,
          percentage: eligible ? 100 : 0,
          progressLabel: eligible ? 'Completado' : '0 / 1 movimiento',
        },
      };
    }

    case 'voice_agile': {
      const eligible = metrics.voiceTransactions >= 1;
      const current = eligible ? 1 : 0;
      return {
        eligible,
        progress: {
          code,
          current,
          target: 1,
          percentage: eligible ? 100 : 0,
          progressLabel: eligible ? 'Completado' : '0 / 1 registro por voz',
        },
      };
    }

    case 'streak_3': {
      const best = Math.max(metrics.currentStreakDays, metrics.longestStreakDays);
      const current = Math.min(3, Math.max(0, best));
      const eligible = best >= 3;
      return {
        eligible,
        progress: {
          code,
          current,
          target: 3,
          percentage: clampPercent((current / 3) * 100),
          progressLabel: eligible ? 'Completado' : `${current} / 3 días seguidos`,
        },
      };
    }

    case 'streak_7': {
      const best = Math.max(metrics.currentStreakDays, metrics.longestStreakDays);
      const current = Math.min(7, Math.max(0, best));
      const eligible = best >= 7;
      return {
        eligible,
        progress: {
          code,
          current,
          target: 7,
          percentage: clampPercent((current / 7) * 100),
          progressLabel: eligible ? 'Completado' : `${current} / 7 días seguidos`,
        },
      };
    }

    case 'budget_guardian': {
      const hasBudgets = metrics.activeBudgetsCount >= 1;
      const eligible =
        hasBudgets &&
        metrics.overspentBudgetsCount === 0 &&
        metrics.budgetsUnder80Count === metrics.activeBudgetsCount;

      if (!hasBudgets) {
        return {
          eligible: false,
          progress: {
            code,
            current: 0,
            target: 1,
            percentage: 0,
            progressLabel: 'Crea un presupuesto activo',
          },
        };
      }

      const under = Math.min(metrics.activeBudgetsCount, Math.max(0, metrics.budgetsUnder80Count));
      const percentage = eligible
        ? 100
        : Math.min(95, clampPercent((under / metrics.activeBudgetsCount) * 100));

      return {
        eligible,
        progress: {
          code,
          current: under,
          target: metrics.activeBudgetsCount,
          percentage,
          progressLabel: eligible
            ? 'Todas bajo el 80 %'
            : metrics.overspentBudgetsCount > 0
              ? `${under} / ${metrics.activeBudgetsCount} bajo 80 % (con sobregiro)`
              : `${under} / ${metrics.activeBudgetsCount} categorías bajo 80 %`,
        },
      };
    }

    case 'disciplined_saver': {
      const eligible = metrics.fundedGoalsCount >= 1 && !metrics.hasEarlyWithdrawals;

      if (metrics.hasEarlyWithdrawals) {
        return {
          eligible: false,
          progress: {
            code,
            current: 0,
            target: 2,
            percentage: 0,
            progressLabel: 'Sin retiros anticipados requeridos',
          },
        };
      }

      if (eligible) {
        return {
          eligible: true,
          progress: {
            code,
            current: 2,
            target: 2,
            percentage: 100,
            progressLabel: 'Completado',
          },
        };
      }

      if (metrics.totalSavingsGoalsCount >= 1) {
        return {
          eligible: false,
          progress: {
            code,
            current: 1,
            target: 2,
            percentage: 50,
            progressLabel: 'Meta creada · haz tu primer abono',
          },
        };
      }

      return {
        eligible: false,
        progress: {
          code,
          current: 0,
          target: 2,
          percentage: 0,
          progressLabel: 'Crea una meta y realiza un abono',
        },
      };
    }

    case 'goal_completed': {
      const eligible = metrics.completedSavingsGoalsCount >= 1;
      if (eligible) {
        return {
          eligible: true,
          progress: {
            code,
            current: 100,
            target: 100,
            percentage: 100,
            progressLabel: 'Completado',
          },
        };
      }

      const bestGoalPct = Math.min(99, Math.max(0, Math.round(metrics.maxGoalProgressPercent)));
      return {
        eligible: false,
        progress: {
          code,
          current: bestGoalPct,
          target: 100,
          percentage: bestGoalPct,
          progressLabel:
            bestGoalPct > 0 ? `${bestGoalPct} % de tu mejor meta` : '0 % de una meta completada',
        },
      };
    }
  }
}

/**
 * Construye un mensaje motivacional contextual y personalizado (RF-019)
 * priorizando nuevos logros, rachas activas, disciplina presupuestaria y
 * recordatorios accionables hacia la siguiente insignia.
 */
function buildMotivationalMessage(params: {
  metrics: GamificationMetrics;
  newlyEligible: BadgeCode[];
  allUnlockedSet: Set<BadgeCode>;
}): MotivationalMessage {
  const { metrics, newlyEligible, allUnlockedSet } = params;

  // 1. Celebración inmediata por insignia recién desbloqueada (priorizar la de mayor puntaje)
  if (newlyEligible.length > 0) {
    const highlighted = [...newlyEligible].sort(
      (a, b) => BADGE_BY_CODE[b].points - BADGE_BY_CODE[a].points
    )[0];
    const def = BADGE_BY_CODE[highlighted];
    return {
      tone: 'celebration',
      title: `¡Logro desbloqueado: ${def.title}!`,
      body: `${def.description} Sumaste +${def.points} pts a tu rango universitario.`,
      icon: def.icon,
      badgeCode: def.code,
    };
  }

  // 2. Bienvenida para estudiantes que aún no registran su primer movimiento
  if (metrics.totalTransactions === 0) {
    return {
      tone: 'welcome',
      title: 'Da tu primer paso financiero',
      body: 'Registra tu primer gasto o ingreso del día para desbloquear la insignia Primer Paso.',
      icon: 'Sparkles',
      badgeCode: 'first_step',
    };
  }

  // 3. Reconocimiento por completar todas las insignias del catálogo
  if (allUnlockedSet.size === BADGE_CATALOG.length) {
    return {
      tone: 'celebration',
      title: '¡Colección completa de Maestro AhorRaso!',
      body:
        metrics.currentStreakDays > 0
          ? `Llevas ${metrics.currentStreakDays} días de racha activa y dominas tus hábitos financieros.`
          : 'Desbloqueaste todas las insignias. Sigue registrando tus gastos para mantener tu disciplina.',
      icon: 'Trophy',
    };
  }

  // 4. Racha sobresaliente en curso
  if (metrics.currentStreakDays >= 7) {
    return {
      tone: 'celebration',
      title: `¡Racha imparable de ${metrics.currentStreakDays} días!`,
      body: 'Tu constancia diaria marca la diferencia en tus finanzas universitarias. Sigue así.',
      icon: 'Flame',
    };
  }

  // 5. Estímulo cuando está a 1 día de desbloquear Racha Constante
  if (metrics.currentStreakDays === 2 && !allUnlockedSet.has('streak_3')) {
    return {
      tone: 'encouragement',
      title: '¡A 1 día de Racha Constante!',
      body: 'Llevas 2 días seguidos registrando movimientos. Un día más y desbloquearás tu insignia.',
      icon: 'Flame',
      badgeCode: 'streak_3',
    };
  }

  // 6. Meta de ahorro muy cerca de completarse (>= 75 %)
  if (metrics.maxGoalProgressPercent >= 75 && !allUnlockedSet.has('goal_completed')) {
    return {
      tone: 'encouragement',
      title: `Tu meta está al ${Math.round(metrics.maxGoalProgressPercent)} %`,
      body: 'Estás en la recta final para desbloquear Meta Cumplida. Un abono más te acerca al 100 %.',
      icon: 'Trophy',
      badgeCode: 'goal_completed',
    };
  }

  // 7. Presupuestos saludables bajo el 80 %
  if (
    metrics.activeBudgetsCount >= 1 &&
    metrics.overspentBudgetsCount === 0 &&
    metrics.budgetsUnder80Count === metrics.activeBudgetsCount
  ) {
    return {
      tone: 'encouragement',
      title: 'Presupuesto bajo control',
      body: 'Todas tus categorías presupuestadas siguen por debajo del 80 %. Excelente autocontrol.',
      icon: 'ShieldCheck',
      badgeCode: 'budget_guardian',
    };
  }

  // 8. Consejo accionable si aún no probó el registro por voz
  if (!allUnlockedSet.has('voice_agile')) {
    return {
      tone: 'tip',
      title: 'Prueba el dictado por voz',
      body: 'Anota un gasto en segundos hablando al micrófono y desbloquea la insignia Voz Ágil.',
      icon: 'Mic',
      badgeCode: 'voice_agile',
    };
  }

  // 9. Consejo si tiene sobregiro en presupuestos
  if (metrics.overspentBudgetsCount > 0) {
    return {
      tone: 'tip',
      title: 'Reajusta tu ritmo de gasto',
      body: 'Tienes categorías por encima de su límite. Pequeños ajustes esta semana recuperarán tu margen.',
      icon: 'ShieldCheck',
      badgeCode: 'budget_guardian',
    };
  }

  // 10. Mensaje motivacional general según racha actual
  if (metrics.currentStreakDays >= 3) {
    return {
      tone: 'encouragement',
      title: `¡${metrics.currentStreakDays} días de racha activa!`,
      body: `Te faltan ${Math.max(1, 7 - metrics.currentStreakDays)} días seguidos más para llegar a Semana Imparable.`,
      icon: 'Zap',
      badgeCode: 'streak_7',
    };
  }

  return {
    tone: 'encouragement',
    title: 'Buen hábito financiero en marcha',
    body: 'Mantén el registro diario de tus movimientos y crea una meta de ahorro para subir de nivel.',
    icon: 'Sparkles',
  };
}

/**
 * Evalúa qué insignias cumple el estudiante a partir de sus métricas reales,
 * calcula el progreso de cada medalla, su nivel financiero y el mensaje
 * motivacional contextual del día (RF-019).
 */
export function evaluateAchievements(
  metrics: GamificationMetrics,
  alreadyUnlockedCodes: Iterable<BadgeCode> = []
): GamificationEvaluation {
  const persistedSet = new Set<BadgeCode>(alreadyUnlockedCodes);
  const eligibleBadgeCodes: BadgeCode[] = [];
  const newlyEligibleBadgeCodes: BadgeCode[] = [];
  const progressByBadge = {} as Record<BadgeCode, BadgeProgress>;

  for (const badge of BADGE_CATALOG) {
    const result = evaluateBadgeRule(badge.code, metrics);
    progressByBadge[badge.code] = persistedSet.has(badge.code)
      ? {
          ...result.progress,
          current: result.progress.target,
          percentage: 100,
          progressLabel: 'Completado',
        }
      : result.progress;

    if (result.eligible) {
      eligibleBadgeCodes.push(badge.code);
      if (!persistedSet.has(badge.code)) {
        newlyEligibleBadgeCodes.push(badge.code);
      }
    }
  }

  const allUnlockedSet = new Set<BadgeCode>([...persistedSet, ...eligibleBadgeCodes]);
  let totalPoints = 0;
  for (const code of allUnlockedSet) {
    const def = BADGE_BY_CODE[code];
    if (def) {
      totalPoints += def.points;
    }
  }

  const level = calculateStudentLevel(totalPoints);
  const motivationalMessage = buildMotivationalMessage({
    metrics,
    newlyEligible: newlyEligibleBadgeCodes,
    allUnlockedSet,
  });

  return {
    eligibleBadgeCodes,
    newlyEligibleBadgeCodes,
    progressByBadge,
    level,
    motivationalMessage,
  };
}
