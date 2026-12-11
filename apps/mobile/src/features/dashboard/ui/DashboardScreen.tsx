import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { colors, spacing, radius, typography } from '@/core/theme';
import { Icon } from '@/core/ui';
import { db, profile, Profile } from '@/core/db';
import { DEV_USER_ID, LEGACY_DEMO_PROFILE_NAME } from '@/core/dev/constants';
import { eq } from 'drizzle-orm';
import { DashboardSummary } from '../domain/types';
import { dashboardRepository } from '../data/dashboard.repository';
import { savingsRepository, SavingsGoalWithSimulation } from '@/features/savings';
import { alertsRepository, AlertBanner, BudgetAlertTriggered } from '@/features/alerts';
import { analyticsRepository, ConsumptionAnalysisReport } from '@/features/analytics';
import {
  gamificationRepository,
  GamificationSummary,
  GamificationBanner,
} from '@/features/gamification';
import {
  formatSolesFromCents,
  merchantReportRepository,
  MonthlyMerchantReport,
} from '@/features/merchants';
import {
  educationRepository,
  EducationCatalogSummary,
} from '@/features/education';

/**
 * Pantalla principal del Dashboard Financiero (RF-008 / HU-04).
 * Presenta el estado financiero consolidado del usuario para el mes en curso.
 */
export function DashboardScreen() {
  const [userProfile, setUserProfile] = useState<Profile | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [primaryGoal, setPrimaryGoal] = useState<SavingsGoalWithSimulation | null>(null);
  const [budgetAlerts, setBudgetAlerts] = useState<BudgetAlertTriggered[]>([]);
  const [analyticsReport, setAnalyticsReport] = useState<ConsumptionAnalysisReport | null>(
    null
  );
  const [gamification, setGamification] = useState<GamificationSummary | null>(null);
  const [merchantReport, setMerchantReport] = useState<MonthlyMerchantReport | null>(null);
  const [educationSummary, setEducationSummary] = useState<EducationCatalogSummary | null>(null);

  // useFocusEffect se ejecuta cada vez que el usuario vuelve a la pantalla
  // Garantiza RNF-003: carga síncrona inmediata desde SQLite local en < 50 ms.
  useFocusEffect(
    useCallback(() => {
      try {
        // 1. Cargar perfil del usuario
        const p = db.select().from(profile).where(eq(profile.id, DEV_USER_ID)).get();
        if (p) setUserProfile(p);

        // 2. Obtener resumen financiero completo (RF-008 / HU-04)
        const dashData = dashboardRepository.getDashboardSummary(DEV_USER_ID);
        setSummary(dashData);

        // 3. Obtener meta activa principal real (HU-08 / RF-007 / RF-014)
        const activeSavings = savingsRepository.listActive(DEV_USER_ID);
        setPrimaryGoal(activeSavings[0] || null);

        // 4. Evaluar y sincronizar alertas activas de presupuestos (DSV-01 / RF-011)
        alertsRepository.evaluateBudgetAlerts(DEV_USER_ID);
        const activeAlerts = alertsRepository.getActiveAlerts(DEV_USER_ID);
        setBudgetAlerts(activeAlerts);

        // 5. Resumen analítico de patrones y recomendaciones (HU-09 / RF-012 / RF-013)
        const report = analyticsRepository.getConsumptionReport(DEV_USER_ID);
        setAnalyticsReport(report);

        // 6. Resumen de gamificación y micro-recompensas (HU-12 / RF-019)
        const gamificationSummary = gamificationRepository.syncAndGetSummary(DEV_USER_ID);
        setGamification(gamificationSummary);

        // 7. Módulos de valor agregado (HU-11: RF-017 comercios y RF-016 educación)
        const now = new Date();
        const topMerchants = merchantReportRepository.getTopMerchants(
          DEV_USER_ID,
          now.getFullYear(),
          now.getMonth() + 1,
          3
        );
        setMerchantReport(topMerchants);
        setEducationSummary(educationRepository.getSummary(DEV_USER_ID));
      } catch (e) {
        console.error('Error al actualizar datos del dashboard:', e);
      }
    }, [])
  );

  const monthLabel = summary ? summary.monthName.slice(0, 3).toUpperCase() : 'MES';

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* 1. Header Superior */}
        <View style={styles.header}>
          <View style={styles.headerTextGroup}>
            <Text style={styles.greeting} numberOfLines={1}>
              {userProfile?.displayName && userProfile.displayName !== LEGACY_DEMO_PROFILE_NAME
                ? `Hola, ${userProfile.displayName}` : 'Hola'}
            </Text>
            <Text style={styles.campus}>UNSA · Arequipa</Text>
          </View>
          <Pressable
            onPress={() => router.push('/profile')}
            style={({ pressed }) => [
              styles.profileButton,
              pressed && styles.profileButtonPressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Abrir perfil y ajustes"
          >
            <Icon name="User" size={18} color={colors.ink} />
            <View style={styles.statusDot} />
          </Pressable>
        </View>

        {/* 2. Card Principal: Saldo Disponible */}
        <View style={styles.balanceCard}>
          <View style={styles.balanceHeaderRow}>
            <Text style={styles.balanceLabel}>SALDO DISPONIBLE</Text>
            <View style={styles.balanceTrendBadge}>
              <Icon name="TrendingUp" size={12} color={colors.secondary} />
              <Text style={styles.balanceTrendText}>Activo</Text>
            </View>
          </View>
          <Text style={styles.balanceAmount}>{summary?.formattedBalance || 'S/ 0.00'}</Text>
          <View style={styles.balanceFooter}>
            <Text style={styles.balanceFooterText}>
              Disponible para {summary?.monthName || 'el mes'} · {summary?.totalTransactionsCount || 0} transacciones locales
            </Text>
          </View>
        </View>

        {/* Banner Motivacional y Micro-recompensas (HU-12 / RF-019) */}
        <GamificationBanner summary={gamification} />

        {/* Banner de Alertas Críticas de Presupuesto (DSV-01 / RF-011) */}
        {budgetAlerts.length > 0 && (
          <AlertBanner
            alerts={budgetAlerts}
            onDismiss={(alertId) =>
              setBudgetAlerts((prev) => prev.filter((a) => a.id !== alertId))
            }
          />
        )}

        {/* 3. Cuadrícula Simétrica de Acciones y Resumen Mensual (DSV-02 / DSV-03 / RF-008) */}
        <View style={styles.symmetricGrid}>
          {/* Columna Izquierda: Ingresos */}
          <View style={styles.gridColumn}>
            <Pressable
              onPress={() => router.push('/new-income')}
              style={({ pressed }) => [
                styles.ctaCardHalf,
                styles.ctaCardIncome,
                pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Registrar nuevo ingreso"
            >
              <View style={styles.ctaIconIncome}>
                <Icon name="ArrowUpRight" size={18} color="#0D0D0F" strokeWidth={2.4} />
              </View>
              <View style={styles.ctaHalfContent}>
                <Text style={styles.ctaHalfTitle}>Nuevo ingreso</Text>
                <Text style={styles.ctaHalfSubtitle}>Registrar entrada</Text>
              </View>
            </Pressable>

            {/* Card Ingresos del Mes */}
            <View style={[styles.summaryMetricCard, styles.metricCardIncome]}>
              <View style={styles.metricHeader}>
                <Text style={styles.metricLabel}>INGRESOS ({monthLabel})</Text>
                <Icon name="ArrowUpRight" size={14} color={colors.secondary} />
              </View>
              <Text style={[styles.metricAmount, { color: colors.secondary }]}>
                +{summary?.formattedMonthlyIncome || 'S/ 0.00'}
              </Text>
            </View>
          </View>

          {/* Columna Derecha: Gastos */}
          <View style={styles.gridColumn}>
            <Pressable
              onPress={() => router.push('/new-expense')}
              style={({ pressed }) => [
                styles.ctaCardHalf,
                styles.ctaCardExpense,
                pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Registrar nuevo gasto"
            >
              <View style={styles.ctaIconExpense}>
                <Icon name="ArrowDownRight" size={18} color="#0D0D0F" strokeWidth={2.4} />
              </View>
              <View style={styles.ctaHalfContent}>
                <Text style={styles.ctaHalfTitle}>Nuevo gasto</Text>
                <Text style={styles.ctaHalfSubtitle}>Registrar compra</Text>
              </View>
            </Pressable>

            {/* Card Gastos del Mes */}
            <View style={[styles.summaryMetricCard, styles.metricCardExpense]}>
              <View style={styles.metricHeader}>
                <Text style={styles.metricLabel}>GASTOS ({monthLabel})</Text>
                <Icon name="ArrowDownRight" size={14} color={colors.tertiary} />
              </View>
              <Text style={[styles.metricAmount, { color: colors.tertiary }]}>
                -{summary?.formattedMonthlyExpense || 'S/ 0.00'}
              </Text>
            </View>
          </View>
        </View>

        {/* 5. Proyección Fin de Mes y Diario Seguro (RF-008 / HU-04) */}
        <View style={styles.projectionCard}>
          <View style={styles.projectionHeaderRow}>
            <Text style={styles.projectionTitle}>PROYECCIÓN FIN DE MES</Text>
            <View style={styles.safeDailyBadge}>
              <Text style={styles.safeDailyAmount}>
                {summary?.projection.formattedSafeDaily || 'S/ 0.00'}
              </Text>
              <Text style={styles.safeDailyUnit}> / día</Text>
            </View>
          </View>

          <View style={styles.projectionSubRow}>
            <Text style={styles.projectionDaysText}>
              Quedan {summary?.projection.daysRemaining ?? 0} días de ciclo
            </Text>
            <Text style={styles.projectionLabelBadge}>DIARIO SEGURO</Text>
          </View>

          {/* Barra de progreso del ciclo mensual */}
          <View style={styles.cycleProgressTrack}>
            <View
              style={[
                styles.cycleProgressFill,
                { width: `${summary?.projection.cycleElapsedPercentage || 0}%` },
              ]}
            />
          </View>
          <Text style={styles.cycleElapsedText}>
            {summary?.projection.cycleElapsedPercentage || 0}% del ciclo consumido
          </Text>
        </View>

        {/* Acceso Directo Destacado: Análisis de Patrones y Recomendaciones IA (HU-09 / RF-012 / RF-013) */}
        <Pressable
          onPress={() => router.push('/analytics')}
          style={({ pressed }) => [
            styles.insightsBannerCard,
            pressed && { opacity: 0.92, transform: [{ scale: 0.99 }] },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Abrir análisis de patrones de consumo y recomendaciones de ahorro"
        >
          <View style={styles.insightsIconBox}>
            <Icon name="Sparkles" size={18} color="#0D0D0F" />
          </View>
          <View style={styles.insightsContent}>
            <View style={styles.insightsHeaderRow}>
              <Text style={styles.insightsTitle}>Análisis de Consumo e Insights</Text>
              {analyticsReport && analyticsReport.totalPotentialSavingsCents > 0 && (
                <View style={styles.insightsSavingsPill}>
                  <Text style={styles.insightsSavingsText}>
                    Ahorra S/ {(analyticsReport.totalPotentialSavingsCents / 100).toFixed(2)}
                  </Text>
                </View>
              )}
            </View>
            <Text style={styles.insightsSubtitle} numberOfLines={2}>
              {analyticsReport && analyticsReport.recommendations.length > 0
                ? analyticsReport.recommendations[0].title
                : 'Descubre tus gastos hormiga, día pico y recomendaciones de ahorro.'}
            </Text>
          </View>
          <Icon name="ChevronRight" size={18} color={colors.primary} />
        </Pressable>

        {/* Módulos de Valor Agregado (HU-11: RF-015, RF-016, RF-017) */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>MÓDULOS DE VALOR AGREGADO</Text>
            <Text style={styles.sectionHint}>Módulos adicionales</Text>
          </View>

          {/* Reporte mensual por establecimiento (RF-017) */}
          <Pressable
            onPress={() => router.push('/merchant-report')}
            style={({ pressed }) => [
              styles.merchantSummaryCard,
              pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Abrir reporte mensual por establecimiento"
          >
            <View style={styles.merchantSummaryTop}>
              <View style={styles.merchantIconBox}>
                <Icon name="Store" size={18} color={colors.secondary} />
              </View>
              <View style={styles.insightsContent}>
                <View style={styles.insightsHeaderRow}>
                  <Text style={styles.insightsTitle}>Reporte por establecimiento</Text>
                  <View style={styles.rfTagPill}>
                    <Text style={styles.rfTagText}>Reporte</Text>
                  </View>
                </View>
                <Text style={styles.insightsSubtitle} numberOfLines={1}>
                  {merchantReport?.topMerchantName
                    ? `Top mes: ${merchantReport.topMerchantName} (${merchantReport.topMerchantPercentage}%)`
                    : 'Descubre en qué comercios gastas más cada mes.'}
                </Text>
              </View>
              <Icon name="ChevronRight" size={18} color={colors.primary} />
            </View>

            {merchantReport && merchantReport.items.length > 0 && (
              <View style={styles.topMerchantsGrid}>
                {merchantReport.items.map((item, idx) => (
                  <View key={item.key} style={styles.topMerchantMiniCard}>
                    <Text style={styles.topMerchantMiniName} numberOfLines={1}>
                      {idx + 1}. {item.merchantName}
                    </Text>
                    <Text style={styles.topMerchantMiniAmount} numberOfLines={1}>
                      {formatSolesFromCents(item.totalCents)}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </Pressable>

          {/* Fila doble: Educación financiera (RF-016) + Priorizar deudas (RF-015) */}
          <View style={styles.valueRow}>
            <Pressable
              onPress={() => router.push('/education')}
              style={({ pressed }) => [
                styles.valueHalfCard,
                pressed && { opacity: 0.88 },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Abrir educación financiera"
            >
              <View style={styles.valueHalfHeader}>
                <View style={[styles.valueHalfIconBox, styles.valueHalfIconInfo]}>
                  <Icon name="GraduationCap" size={16} color={colors.info} />
                </View>
                <Text style={styles.valueHalfTag}>Educación</Text>
              </View>
              <Text style={styles.valueHalfTitle}>Educación financiera</Text>
              <Text style={styles.valueHalfSubtitle}>
                {educationSummary
                  ? `${educationSummary.readCount}/${educationSummary.totalCount} tips leídos`
                  : 'Tips para universitarios'}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/debts')}
              style={({ pressed }) => [
                styles.valueHalfCard,
                pressed && { opacity: 0.88 },
              ]}
              accessibilityLabel="Abrir priorizar deudas"
            >
              <View style={styles.valueHalfHeader}>
                <View style={styles.valueHalfIconBox}>
                  <Icon name="CreditCard" size={16} color={colors.primary} />
                </View>
                <Text style={styles.valueHalfTagSecondary}>Deudas</Text>
              </View>
              <Text style={styles.valueHalfTitle}>Priorizar deudas</Text>
              <Text style={styles.valueHalfSubtitle}>Avalancha o bola de nieve</Text>
            </Pressable>
          </View>
        </View>

        {/* 6. Gastos por Categoría (RF-008 / HU-04) */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>GASTOS POR CATEGORÍA</Text>
            <Pressable
              onPress={() => router.push('/analytics')}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Ver análisis completo por categoría"
            >
              <Text style={styles.sectionActionText}>VER ANÁLISIS</Text>
            </Pressable>
          </View>

          {!summary || summary.categoryExpenses.length === 0 ? (
            <View style={styles.emptyCard}>
              <Icon name="PieChart" size={26} color={colors.ink3} />
              <Text style={styles.emptyText}>Aún no has registrado gastos este mes.</Text>
            </View>
          ) : (
            <View style={styles.categoryExpensesCard}>
              {summary.categoryExpenses.map((cat, index) => {
                const isLast = index === summary.categoryExpenses.length - 1;
                return (
                  <View
                    key={cat.categoryId}
                    style={[styles.categoryExpenseRow, !isLast && styles.categoryRowBorder]}
                  >
                    <View style={styles.catRowHeader}>
                      <View style={styles.catIconAndTitle}>
                        <View style={[styles.catIconCircle, { backgroundColor: colors.surface2 }]}>
                          <Icon name={cat.categoryIcon} size={16} color={cat.categoryColor} />
                        </View>
                        <Text style={styles.catNameText} numberOfLines={1}>
                          {cat.categoryName}
                        </Text>
                      </View>
                      <View style={styles.catAmounts}>
                        <Text style={styles.catAmountText}>{cat.formattedAmount}</Text>
                        <Text style={styles.catPercentageText}>{cat.percentage}%</Text>
                      </View>
                    </View>

                    {/* Barra de progreso de la categoría */}
                    <View style={styles.catProgressBarTrack}>
                      <View
                        style={[
                          styles.catProgressBarFill,
                          {
                            width: `${Math.min(100, Math.max(3, cat.percentage))}%`,
                            backgroundColor: cat.categoryColor || colors.secondary,
                          },
                        ]}
                      />
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* 7. Metas de Ahorro (Mock desacoplado de RF-007) */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>METAS DE AHORRO</Text>
            <Pressable
              onPress={() => router.push('/savings')}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Gestionar metas de ahorro"
            >
              <Text style={styles.sectionActionText}>GESTIONAR</Text>
            </Pressable>
          </View>

          {primaryGoal ? (
            <Pressable
              onPress={() => router.push('/savings')}
              style={({ pressed }) => [
                styles.goalCard,
                pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] },
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Meta de ahorro: ${primaryGoal.name}`}
            >
              <View style={styles.goalHeaderRow}>
                <View style={styles.goalInfoLeft}>
                  <View style={styles.goalIconCircle}>
                    <Icon
                      name={primaryGoal.status === 'completed' ? 'CheckCircle2' : 'Target'}
                      size={18}
                      color={
                        primaryGoal.status === 'completed' ? colors.secondary : colors.primary
                      }
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.goalTitle} numberOfLines={1}>
                      {primaryGoal.name}
                    </Text>
                    <Text style={styles.goalDeadline} numberOfLines={1}>
                      {primaryGoal.status === 'completed'
                        ? '¡Meta completada!'
                        : `Meta estimada: ${primaryGoal.simulation.estimatedDate}`}
                    </Text>
                  </View>
                </View>
                <View style={styles.goalAmountsRight}>
                  <Text style={styles.goalAmountText}>
                    S/ {(primaryGoal.currentAmountCents / 100).toFixed(2)}{' '}
                    <Text style={styles.goalTargetText}>
                      / S/ {(primaryGoal.targetAmountCents / 100).toFixed(2)}
                    </Text>
                  </Text>
                  <Text style={styles.goalPercentageBadge}>
                    {primaryGoal.simulation.progressPercentage}%
                  </Text>
                </View>
              </View>

              {/* Barra de progreso de la meta */}
              <View style={styles.goalProgressTrack}>
                <View
                  style={[
                    styles.goalProgressFill,
                    {
                      width: `${Math.min(
                        100,
                        Math.max(0, primaryGoal.simulation.progressPercentage)
                      )}%`,
                      backgroundColor:
                        primaryGoal.status === 'completed' ? colors.secondary : colors.primary,
                    },
                  ]}
                />
              </View>
            </Pressable>
          ) : (
            <View style={styles.emptyGoalCard}>
              <View style={styles.emptyGoalIconBox}>
                <Icon name="Target" size={18} color={colors.ink3} />
              </View>
              <View style={styles.emptyGoalContent}>
                <Text style={styles.emptyGoalTitle}>Sin metas activas</Text>
                <Text style={styles.emptyGoalSubtitle}>
                  Define un objetivo y simula tu tiempo de ahorro.
                </Text>
              </View>
              <Pressable
                onPress={() => router.push('/savings')}
                style={styles.emptyGoalButton}
                accessibilityRole="button"
                accessibilityLabel="Crear meta de ahorro"
              >
                <Text style={styles.emptyGoalButtonText}>Crear</Text>
              </Pressable>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  container: {
    padding: spacing.gutter,
    paddingBottom: spacing.xxxl,
    gap: spacing.base,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.xs,
    marginBottom: spacing.xxs,
  },
  headerTextGroup: {
    flex: 1,
  },
  greeting: {
    ...typography.titleMedium,
    color: colors.ink,
  },
  campus: {
    ...typography.bodySmall,
    color: colors.ink3,
  },
  profileButton: {
    width: 42,
    height: 42,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileButtonPressed: {
    backgroundColor: colors.surface2,
    transform: [{ scale: 0.96 }],
  },
  statusDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.secondary,
    borderWidth: 1.5,
    borderColor: colors.surface,
  },
  balanceCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.base,
  },
  balanceHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  balanceLabel: {
    ...typography.labelSmall,
    color: colors.ink3,
  },
  balanceTrendBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surface2,
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  balanceTrendText: {
    ...typography.monoSmall,
    fontSize: 10,
    color: colors.secondary,
  },
  balanceAmount: {
    ...typography.amountLarge,
    fontSize: 36,
    lineHeight: 42,
    color: colors.ink,
  },
  balanceFooter: {
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  balanceFooterText: {
    ...typography.bodySmall,
    color: colors.ink3,
  },
  symmetricGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  gridColumn: {
    flex: 1,
    gap: spacing.sm,
  },
  ctaCardHalf: {
    flex: 1,
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: spacing.xs,
    backgroundColor: colors.surface2,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  ctaCardIncome: {
    backgroundColor: colors.surface,
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  ctaCardExpense: {
    backgroundColor: colors.surface2,
    borderColor: 'rgba(223, 108, 107, 0.3)',
  },
  ctaIconExpense: {
    width: 32,
    height: 32,
    borderRadius: radius.xs,
    backgroundColor: colors.tertiary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaIconIncome: {
    width: 32,
    height: 32,
    borderRadius: radius.xs,
    backgroundColor: colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaHalfContent: {
    marginTop: 2,
  },
  ctaHalfTitle: {
    ...typography.titleSmall,
    color: colors.ink,
    fontSize: 13,
  },
  ctaHalfSubtitle: {
    ...typography.bodySmall,
    color: colors.ink3,
    fontSize: 11,
    marginTop: 2,
  },
  summaryGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  summaryMetricCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  metricCardIncome: {
    borderLeftWidth: 3,
    borderLeftColor: colors.secondary,
  },
  metricCardExpense: {
    borderLeftWidth: 3,
    borderLeftColor: colors.tertiary,
  },
  metricHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  metricLabel: {
    ...typography.labelSmall,
    fontSize: 10,
    color: colors.ink3,
  },
  metricAmount: {
    ...typography.monoMedium,
    fontSize: 16,
    fontWeight: '700',
  },
  projectionCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.base,
    gap: spacing.xs,
  },
  projectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  projectionTitle: {
    ...typography.labelSmall,
    color: colors.ink3,
  },
  safeDailyBadge: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  safeDailyAmount: {
    ...typography.monoMedium,
    color: colors.secondary,
    fontWeight: '700',
    fontSize: 14,
  },
  safeDailyUnit: {
    ...typography.monoSmall,
    fontSize: 11,
    color: colors.ink3,
  },
  projectionSubRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  projectionDaysText: {
    ...typography.bodySmall,
    color: colors.ink2,
  },
  projectionLabelBadge: {
    ...typography.monoSmall,
    fontSize: 9,
    letterSpacing: 0.8,
    color: colors.ink3,
    textTransform: 'uppercase',
  },
  cycleProgressTrack: {
    width: '100%',
    height: 5,
    backgroundColor: colors.surface2,
    borderRadius: radius.full,
    overflow: 'hidden',
    marginTop: spacing.xs,
  },
  cycleProgressFill: {
    height: '100%',
    backgroundColor: colors.secondary,
    borderRadius: radius.full,
  },
  cycleElapsedText: {
    ...typography.monoSmall,
    fontSize: 10,
    color: colors.ink3,
    marginTop: 2,
  },
  insightsBannerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderColor: 'rgba(16, 185, 129, 0.35)',
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  insightsIconBox: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  insightsContent: {
    flex: 1,
    gap: 2,
  },
  insightsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  insightsTitle: {
    ...typography.titleSmall,
    fontSize: 13.5,
    color: colors.ink,
    fontWeight: '700',
  },
  insightsSavingsPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.full,
    backgroundColor: 'rgba(34, 197, 94, 0.14)',
  },
  insightsSavingsText: {
    ...typography.monoSmall,
    fontSize: 10,
    color: colors.secondary,
    fontWeight: '700',
  },
  insightsSubtitle: {
    ...typography.bodySmall,
    color: colors.ink2,
    fontSize: 11.5,
  },
  section: {
    gap: spacing.xs,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xxs,
  },
  sectionTitle: {
    ...typography.labelSmall,
    color: colors.ink3,
  },
  sectionHint: {
    ...typography.monoSmall,
    fontSize: 10,
    color: colors.ink3,
  },
  sectionActionText: {
    ...typography.monoSmall,
    fontSize: 10,
    color: colors.secondary,
    fontWeight: '600',
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  emptyText: {
    ...typography.bodySmall,
    color: colors.ink3,
  },
  categoryExpensesCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.base,
    gap: spacing.md,
  },
  categoryExpenseRow: {
    gap: spacing.xs,
  },
  categoryRowBorder: {
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  catRowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  catIconAndTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  catIconCircle: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catNameText: {
    ...typography.bodyMedium,
    color: colors.ink,
    fontWeight: '500',
    flex: 1,
  },
  catAmounts: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  catAmountText: {
    ...typography.monoMedium,
    fontSize: 13,
    color: colors.ink,
    fontWeight: '600',
  },
  catPercentageText: {
    ...typography.monoSmall,
    fontSize: 11,
    color: colors.ink3,
    width: 32,
    textAlign: 'right',
  },
  catProgressBarTrack: {
    width: '100%',
    height: 4,
    backgroundColor: colors.surface2,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  catProgressBarFill: {
    height: '100%',
    borderRadius: radius.full,
  },
  goalCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.base,
    gap: spacing.sm,
  },
  goalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  goalInfoLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  goalIconCircle: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalTitle: {
    ...typography.titleSmall,
    fontSize: 13,
    color: colors.ink,
  },
  goalDeadline: {
    ...typography.monoSmall,
    fontSize: 10,
    color: colors.ink3,
    marginTop: 2,
  },
  goalAmountsRight: {
    alignItems: 'flex-end',
  },
  goalAmountText: {
    ...typography.monoMedium,
    fontSize: 13,
    fontWeight: '600',
    color: colors.ink,
  },
  goalTargetText: {
    color: colors.ink3,
    fontWeight: '400',
  },
  goalPercentageBadge: {
    ...typography.monoSmall,
    fontSize: 10,
    color: colors.secondary,
    fontWeight: '700',
    marginTop: 2,
  },
  goalProgressTrack: {
    width: '100%',
    height: 5,
    backgroundColor: colors.surface2,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  goalProgressFill: {
    height: '100%',
    backgroundColor: colors.secondary,
    borderRadius: radius.full,
  },
  emptyGoalCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.base,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  emptyGoalIconBox: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyGoalContent: {
    flex: 1,
  },
  emptyGoalTitle: {
    ...typography.titleSmall,
    fontSize: 13,
    color: colors.ink,
  },
  emptyGoalSubtitle: {
    ...typography.bodySmall,
    fontSize: 11,
    color: colors.ink3,
    marginTop: 2,
  },
  emptyGoalButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.full,
  },
  emptyGoalButtonText: {
    ...typography.titleSmall,
    fontSize: 12,
    color: '#0D0D0F',
    fontWeight: '700',
  },
  merchantSummaryCard: {
    backgroundColor: colors.surface,
    borderColor: 'rgba(14, 163, 113, 0.35)',
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  merchantSummaryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  merchantIconBox: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(14, 163, 113, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(14, 163, 113, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rfTagPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.xs,
    backgroundColor: 'rgba(223, 108, 107, 0.14)',
  },
  rfTagText: {
    ...typography.monoSmall,
    fontSize: 9.5,
    color: colors.tertiary,
  },
  topMerchantsGrid: {
    flexDirection: 'row',
    gap: spacing.xs,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  topMerchantMiniCard: {
    flex: 1,
    backgroundColor: colors.surface2,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    gap: 2,
  },
  topMerchantMiniName: {
    ...typography.bodySmall,
    fontSize: 10.5,
    color: colors.ink2,
  },
  topMerchantMiniAmount: {
    ...typography.monoSmall,
    fontSize: 11,
    color: colors.ink,
    fontWeight: '700',
  },
  valueRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xxs,
  },
  valueHalfCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  valueHalfHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  valueHalfIconBox: {
    width: 30,
    height: 30,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(14, 163, 113, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  valueHalfIconInfo: {
    backgroundColor: 'rgba(59, 130, 246, 0.14)',
  },
  valueHalfTag: {
    ...typography.monoSmall,
    fontSize: 9.5,
    color: colors.info,
  },
  valueHalfTagSecondary: {
    ...typography.monoSmall,
    fontSize: 9.5,
    color: colors.secondary,
  },
  valueHalfTitle: {
    ...typography.titleSmall,
    fontSize: 13,
    color: colors.ink,
    fontWeight: '700',
  },
  valueHalfSubtitle: {
    ...typography.bodySmall,
    fontSize: 11,
    color: colors.ink2,
  },
});
