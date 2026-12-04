import React, { useCallback, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { DEV_USER_ID } from '@/core/dev/constants';
import { colors, fontFamilies, radius, spacing, typography } from '@/core/theme';
import { Icon } from '@/core/ui';
import { merchantReportRepository } from '../data/merchantReport.repository';
import {
  filterMerchantReportItems,
  formatSolesFromCents,
  getMonthDateBounds,
} from '../domain/merchantReport';
import type { MonthlyMerchantReport } from '../domain/types';

interface MonthOption {
  year: number;
  month: number;
  label: string;
}

function buildRecentMonthOptions(baseDate = new Date()): MonthOption[] {
  const options: MonthOption[] = [];
  for (let offset = 0; offset < 3; offset += 1) {
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth() - offset, 1);
    const year = d.getFullYear();
    const month = d.getMonth() + 1;
    const { monthName } = getMonthDateBounds(year, month);
    options.push({
      year,
      month,
      label: `${monthName.slice(0, 3)} ${year}`,
    });
  }
  return options;
}

/**
 * Pantalla de Reporte Mensual por Establecimiento (HU-11 / RF-017).
 */
export function MerchantReportScreen() {
  const monthOptions = useMemo(() => buildRecentMonthOptions(), []);
  const [selectedPeriod, setSelectedPeriod] = useState<MonthOption>(monthOptions[0]);
  const [report, setReport] = useState<MonthlyMerchantReport | null>(null);
  const [search, setSearch] = useState('');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const loadPeriod = useCallback((period: MonthOption) => {
    try {
      const data = merchantReportRepository.getMonthlyReport(
        DEV_USER_ID,
        period.year,
        period.month
      );
      setReport(data);
      setExpandedKey(data.items[0]?.key ?? null);
    } catch (error) {
      console.error('Error al generar reporte por establecimiento:', error);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadPeriod(selectedPeriod);
    }, [loadPeriod, selectedPeriod])
  );

  const handleSelectMonth = (option: MonthOption) => {
    setSelectedPeriod(option);
    loadPeriod(option);
  };

  const filteredItems = useMemo(
    () => (report ? filterMerchantReportItems(report.items, search) : []),
    [report, search]
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Cabecera */}
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={styles.headerBtn}
          accessibilityRole="button"
          accessibilityLabel="Volver al inicio"
        >
          <Icon name="ArrowLeft" size={20} color={colors.ink} />
        </Pressable>

        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Reporte por comercio</Text>
          <Text style={styles.headerSubtitle}>HU-11 / RF-017 · Desglose mensual</Text>
        </View>

        <View style={styles.badgePill}>
          <Text style={styles.badgeText}>SQLite</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* Selector de mes */}
        <View style={styles.monthSelector}>
          {monthOptions.map((opt) => {
            const active =
              opt.year === selectedPeriod.year && opt.month === selectedPeriod.month;
            return (
              <Pressable
                key={`${opt.year}-${opt.month}`}
                onPress={() => handleSelectMonth(opt)}
                style={[styles.monthChip, active && styles.monthChipActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.monthChipText, active && styles.monthChipTextActive]}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Tarjeta resumen del mes */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryTopRow}>
            <View>
              <Text style={styles.summaryLabel}>
                TOTAL GASTADO ({report?.monthName.toUpperCase() || selectedPeriod.label})
              </Text>
              <Text style={styles.summaryAmount}>
                -{formatSolesFromCents(report?.totalExpenseCents ?? 0)}
              </Text>
            </View>
            <View style={styles.summaryRight}>
              <Text style={styles.summaryLabel}>COMERCIOS</Text>
              <Text style={styles.summaryCount}>
                {report?.merchantCount ?? 0} {(report?.merchantCount ?? 0) === 1 ? 'local' : 'locales'}
              </Text>
            </View>
          </View>

          <View style={styles.topMerchantBox}>
            <Text style={styles.topMerchantLabel}>Mayor consumo del mes:</Text>
            <Text style={styles.topMerchantValue} numberOfLines={1}>
              {report?.topMerchantName
                ? `${report.topMerchantName} (${report.topMerchantPercentage}%)`
                : 'Sin gastos registrados'}
            </Text>
          </View>
        </View>

        {/* Buscador de establecimiento */}
        <View style={styles.searchBox}>
          <Icon name="Search" size={16} color={colors.ink3} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Buscar establecimiento o categoría..."
            placeholderTextColor={colors.ink3}
            style={styles.searchInput}
            accessibilityLabel="Buscar establecimiento"
          />
          {search.length > 0 && (
            <Pressable
              onPress={() => setSearch('')}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Limpiar búsqueda"
            >
              <Icon name="X" size={16} color={colors.ink3} />
            </Pressable>
          )}
        </View>

        {/* Listado agrupado */}
        {!report || report.items.length === 0 ? (
          <View style={styles.emptyCard}>
            <Icon name="Store" size={28} color={colors.ink3} />
            <Text style={styles.emptyTitle}>Sin gastos en {selectedPeriod.label}</Text>
            <Text style={styles.emptySubtitle}>
              Registra tus compras indicando el establecimiento para ver el ranking mensual de consumo.
            </Text>
            <Pressable
              onPress={() => router.push('/new-expense')}
              style={styles.emptyCtaBtn}
              accessibilityRole="button"
            >
              <Icon name="Plus" size={16} color={colors.bg} />
              <Text style={styles.emptyCtaText}>Registrar gasto</Text>
            </Pressable>
          </View>
        ) : filteredItems.length === 0 ? (
          <View style={styles.emptyCard}>
            <Icon name="Search" size={24} color={colors.ink3} />
            <Text style={styles.emptySubtitle}>
              Ningún establecimiento coincide con «{search}».
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {filteredItems.map((item, idx) => {
              const isOpen = expandedKey === item.key;
              return (
                <View
                  key={item.key}
                  style={[styles.merchantCard, idx === 0 && styles.merchantCardTop]}
                >
                  <Pressable
                    onPress={() => setExpandedKey(isOpen ? null : item.key)}
                    style={styles.merchantHeaderPress}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isOpen }}
                  >
                    <View style={styles.merchantRow}>
                      <View style={styles.rankBadge}>
                        <Text style={styles.rankText}>#{idx + 1}</Text>
                      </View>
                      <View style={styles.merchantInfo}>
                        <Text style={styles.merchantName} numberOfLines={1}>
                          {item.merchantName}
                        </Text>
                        <Text style={styles.merchantMeta} numberOfLines={1}>
                          {item.topCategoryName} · {item.transactionCount}{' '}
                          {item.transactionCount === 1 ? 'compra' : 'compras'} · prom.{' '}
                          {formatSolesFromCents(item.averageTicketCents)}
                        </Text>
                      </View>
                      <View style={styles.merchantAmounts}>
                        <Text style={styles.merchantTotal}>
                          -{formatSolesFromCents(item.totalCents)}
                        </Text>
                        <Text style={styles.merchantPct}>{item.percentage}% del mes</Text>
                      </View>
                    </View>

                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          {
                            width: `${Math.min(100, Math.max(4, item.percentage))}%`,
                            backgroundColor: item.topCategoryColor || colors.primary,
                          },
                        ]}
                      />
                    </View>
                  </Pressable>

                  {isOpen && (
                    <View style={styles.detailsBox}>
                      <Text style={styles.detailsTitle}>MOVIMIENTOS RECIENTES EN ESTE LOCAL</Text>
                      {item.recentTransactions.map((tx) => (
                        <View key={tx.id} style={styles.txRow}>
                          <Text style={styles.txMeta} numberOfLines={1}>
                            {tx.occurredOn} · {tx.note || tx.categoryName}
                          </Text>
                          <Text style={styles.txAmount}>
                            -{formatSolesFromCents(tx.amountCents)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.gutter,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  headerBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
    marginHorizontal: spacing.md,
  },
  headerTitle: {
    ...typography.titleMedium,
    color: colors.ink,
  },
  headerSubtitle: {
    ...typography.bodySmall,
    color: colors.ink3,
  },
  badgePill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(14, 163, 113, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(14, 163, 113, 0.35)',
  },
  badgeText: {
    ...typography.monoSmall,
    fontSize: 10,
    color: colors.secondary,
  },
  container: {
    padding: spacing.gutter,
    gap: spacing.base,
    paddingBottom: spacing.xxxl,
  },
  monthSelector: {
    flexDirection: 'row',
    gap: spacing.xs,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    padding: spacing.xs,
  },
  monthChip: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    alignItems: 'center',
  },
  monthChipActive: {
    backgroundColor: colors.surface3,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  monthChipText: {
    ...typography.labelMedium,
    fontSize: 12,
    color: colors.ink2,
  },
  monthChipTextActive: {
    color: colors.ink,
    fontFamily: fontFamilies.bodySemiBold,
  },
  summaryCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    padding: spacing.base,
    gap: spacing.md,
  },
  summaryTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  summaryRight: {
    alignItems: 'flex-end',
  },
  summaryLabel: {
    ...typography.labelSmall,
    fontSize: 10,
    color: colors.ink3,
  },
  summaryAmount: {
    ...typography.amountLarge,
    fontSize: 24,
    color: colors.tertiary,
    marginTop: 2,
  },
  summaryCount: {
    ...typography.monoMedium,
    fontSize: 16,
    color: colors.ink,
    marginTop: 4,
  },
  topMerchantBox: {
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  topMerchantLabel: {
    ...typography.bodySmall,
    color: colors.ink2,
  },
  topMerchantValue: {
    ...typography.labelMedium,
    color: colors.ink,
    fontFamily: fontFamilies.displayBold,
    flexShrink: 1,
    textAlign: 'right',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    minHeight: 44,
  },
  searchInput: {
    flex: 1,
    ...typography.bodyMedium,
    fontSize: 13,
    color: colors.ink,
    paddingVertical: spacing.sm,
  },
  list: {
    gap: spacing.sm,
  },
  merchantCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  merchantCardTop: {
    borderColor: 'rgba(223, 108, 107, 0.45)',
  },
  merchantHeaderPress: {
    gap: spacing.sm,
  },
  merchantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  rankBadge: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: {
    ...typography.monoSmall,
    fontSize: 11,
    color: colors.ink2,
    fontFamily: fontFamilies.monoBold,
  },
  merchantInfo: {
    flex: 1,
    gap: 2,
  },
  merchantName: {
    ...typography.titleSmall,
    fontSize: 14,
    color: colors.ink,
    fontFamily: fontFamilies.displayBold,
  },
  merchantMeta: {
    ...typography.bodySmall,
    fontSize: 11,
    color: colors.ink3,
  },
  merchantAmounts: {
    alignItems: 'flex-end',
  },
  merchantTotal: {
    ...typography.monoMedium,
    fontSize: 14,
    color: colors.tertiary,
    fontFamily: fontFamilies.monoBold,
  },
  merchantPct: {
    ...typography.monoSmall,
    fontSize: 10,
    color: colors.ink3,
  },
  progressTrack: {
    height: 5,
    borderRadius: radius.full,
    backgroundColor: colors.surface2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radius.full,
  },
  detailsBox: {
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    gap: spacing.xs,
  },
  detailsTitle: {
    ...typography.labelSmall,
    fontSize: 9.5,
    color: colors.ink3,
    marginBottom: 2,
  },
  txRow: {
    backgroundColor: colors.surface2,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  txMeta: {
    ...typography.monoSmall,
    fontSize: 11,
    color: colors.ink2,
    flex: 1,
  },
  txAmount: {
    ...typography.monoSmall,
    fontSize: 11,
    color: colors.ink,
    fontFamily: fontFamilies.monoBold,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyTitle: {
    ...typography.titleSmall,
    color: colors.ink,
  },
  emptySubtitle: {
    ...typography.bodySmall,
    color: colors.ink2,
    textAlign: 'center',
  },
  emptyCtaBtn: {
    marginTop: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
  },
  emptyCtaText: {
    ...typography.labelMedium,
    color: colors.bg,
    fontFamily: fontFamilies.bodySemiBold,
  },
});
