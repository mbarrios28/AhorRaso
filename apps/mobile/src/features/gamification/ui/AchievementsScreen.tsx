import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { colors, spacing, radius, typography } from '@/core/theme';
import { Icon } from '@/core/ui';
import { DEV_USER_ID } from '@/core/dev/constants';
import { gamificationRepository } from '../data/gamification.repository';
import {
  BadgeCode,
  BadgeStatus,
  BadgeTier,
  GamificationSummary,
  MotivationalTone,
} from '../domain/types';

const SHORT_MONTHS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

function formatUnlockDate(isoTimestamp: string | null): string {
  if (!isoTimestamp) return '';
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return '';
  const day = String(date.getDate()).padStart(2, '0');
  const month = SHORT_MONTHS[date.getMonth()] ?? '';
  return `${day} ${month} ${date.getFullYear()}`;
}

function getTierPalette(tier: BadgeTier): {
  label: string;
  accent: string;
  softBg: string;
  border: string;
} {
  switch (tier) {
    case 'gold':
      return {
        label: 'ORO',
        accent: '#F59E0B',
        softBg: 'rgba(245, 158, 11, 0.16)',
        border: 'rgba(245, 158, 11, 0.55)',
      };
    case 'silver':
      return {
        label: 'PLATA',
        accent: colors.secondary,
        softBg: 'rgba(16, 185, 129, 0.15)',
        border: 'rgba(16, 185, 129, 0.45)',
      };
    case 'bronze':
    default:
      return {
        label: 'BRONCE',
        accent: '#FBBF24',
        softBg: 'rgba(251, 191, 36, 0.13)',
        border: 'rgba(251, 191, 36, 0.38)',
      };
  }
}

function getTonePalette(tone: MotivationalTone): {
  accent: string;
  bg: string;
  border: string;
} {
  switch (tone) {
    case 'celebration':
      return {
        accent: colors.warning,
        bg: 'rgba(245, 158, 11, 0.12)',
        border: 'rgba(245, 158, 11, 0.38)',
      };
    case 'encouragement':
      return {
        accent: colors.secondary,
        bg: 'rgba(14, 163, 113, 0.12)',
        border: 'rgba(14, 163, 113, 0.35)',
      };
    case 'tip':
      return {
        accent: colors.info,
        bg: 'rgba(59, 130, 246, 0.12)',
        border: 'rgba(59, 130, 246, 0.32)',
      };
    case 'welcome':
    default:
      return {
        accent: colors.primary,
        bg: 'rgba(14, 163, 113, 0.1)',
        border: 'rgba(14, 163, 113, 0.3)',
      };
  }
}

/**
 * Pantalla de Gamificación, Insignias y Micro-recompensas (HU-12 / RF-019).
 * Evaluación local síncrona bajo demanda desde SQLite (sin tareas en segundo plano).
 */
export const AchievementsScreen: React.FC = () => {
  const [summary, setSummary] = useState<GamificationSummary | null>(null);
  const [justUnlockedCodes, setJustUnlockedCodes] = useState<Set<BadgeCode>>(new Set());

  useFocusEffect(
    useCallback(() => {
      try {
        const result = gamificationRepository.syncAndGetSummary(DEV_USER_ID);
        setSummary(result);

        if (result.newlyUnlocked.length > 0) {
          const codes = result.newlyUnlocked.map((b) => b.code);
          setJustUnlockedCodes(new Set(codes));
          gamificationRepository.markAchievementsAsNotified(DEV_USER_ID, codes);
        } else {
          setJustUnlockedCodes(new Set());
        }
      } catch (e) {
        console.error('Error al cargar logros de gamificación:', e);
      }
    }, [])
  );

  const unlockedBadges = summary?.badges.filter((b) => b.unlocked) ?? [];
  const lockedBadges = summary?.badges.filter((b) => !b.unlocked) ?? [];
  const orderedBadges: BadgeStatus[] = [...unlockedBadges, ...lockedBadges];

  const completionPct = summary
    ? Math.round((summary.unlockedCount / Math.max(1, summary.totalBadgesCount)) * 100)
    : 0;

  const toneStyle = getTonePalette(summary?.motivationalMessage.tone ?? 'welcome');

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Cabecera */}
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [styles.backBtn, pressed && styles.backBtnPressed]}
          accessibilityRole="button"
          accessibilityLabel="Volver al inicio"
        >
          <Icon name="ArrowLeft" size={20} color={colors.ink} />
        </Pressable>

        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Logros y Recompensas</Text>
          <Text style={styles.headerSubtitle}>Progreso financiero universitario</Text>
        </View>

        <View style={styles.headerCounterPill}>
          <Icon name="Award" size={14} color={colors.warning} />
          <Text style={styles.headerCounterText}>
            {summary?.unlockedCount ?? 0}/{summary?.totalBadgesCount ?? 0}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Tarjeta Superior: Nivel Financiero, Racha Activa y Mensaje Motivacional */}
        {summary && (
          <View style={styles.heroCard}>
            {/* Nivel y puntaje */}
            <View style={styles.levelHeaderRow}>
              <View style={styles.levelBadgeGroup}>
                <View style={styles.levelMedallion}>
                  <Icon name="Trophy" size={20} color="#0D0D0F" strokeWidth={2.2} />
                </View>
                <View style={styles.levelTextGroup}>
                  <Text style={styles.levelLabel}>NIVEL {summary.level.level}</Text>
                  <Text style={styles.levelTitle}>{summary.level.title}</Text>
                </View>
              </View>

              <View style={styles.pointsPill}>
                <Text style={styles.pointsText}>{summary.level.currentPoints} pts</Text>
              </View>
            </View>

            {/* Barra de progreso de nivel */}
            <View style={styles.levelProgressSection}>
              <View style={styles.levelProgressTrack}>
                <View
                  style={[
                    styles.levelProgressFill,
                    { width: `${Math.max(4, summary.level.progressPercent)}%` },
                  ]}
                />
              </View>
              <View style={styles.levelProgressFooter}>
                <Text style={styles.levelProgressHint}>
                  {summary.level.nextLevelPoints !== null
                    ? `Te faltan ${Math.max(0, summary.level.nextLevelPoints - summary.level.currentPoints)} pts para el nivel ${summary.level.level + 1}`
                    : '¡Alcanzaste el rango máximo!'}
                </Text>
                <Text style={styles.levelProgressPct}>{summary.level.progressPercent}%</Text>
              </View>
            </View>

            {/* Métricas de Racha e Insignias */}
            <View style={styles.statsRow}>
              <View style={styles.statTile}>
                <View style={styles.statTileHeader}>
                  <Icon name="Flame" size={15} color={colors.warning} />
                  <Text style={styles.statTileLabel}>RACHA ACTIVA</Text>
                </View>
                <Text style={styles.statTileValue}>
                  {summary.currentStreakDays}{' '}
                  <Text style={styles.statTileUnit}>
                    {summary.currentStreakDays === 1 ? 'día' : 'días'}
                  </Text>
                </Text>
                <Text style={styles.statTileMeta}>
                  Mejor racha: {summary.longestStreakDays}{' '}
                  {summary.longestStreakDays === 1 ? 'día' : 'días'}
                </Text>
              </View>

              <View style={styles.statTile}>
                <View style={styles.statTileHeader}>
                  <Icon name="Award" size={15} color={colors.secondary} />
                  <Text style={styles.statTileLabel}>COLECCIÓN</Text>
                </View>
                <Text style={styles.statTileValue}>
                  {summary.unlockedCount}{' '}
                  <Text style={styles.statTileUnit}>/ {summary.totalBadgesCount}</Text>
                </Text>
                <Text style={styles.statTileMeta}>{completionPct}% desbloqueado</Text>
              </View>
            </View>

            {/* Mensaje Motivacional del Día (RF-019) */}
            <View
              style={[
                styles.motivationBox,
                {
                  backgroundColor: toneStyle.bg,
                  borderColor: toneStyle.border,
                },
              ]}
            >
              <View style={[styles.motivationIconCircle, { borderColor: toneStyle.border }]}>
                <Icon name={summary.motivationalMessage.icon} size={17} color={toneStyle.accent} />
              </View>
              <View style={styles.motivationContent}>
                <Text style={[styles.motivationTag, { color: toneStyle.accent }]}>
                  MENSAJE MOTIVACIONAL DEL DÍA
                </Text>
                <Text style={styles.motivationTitle}>{summary.motivationalMessage.title}</Text>
                <Text style={styles.motivationBody}>{summary.motivationalMessage.body}</Text>
              </View>
            </View>
          </View>
        )}

        {/* 2. Cuadrícula Visual de Insignias y Recompensas */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>INSIGNIAS Y RECOMPENSAS</Text>
          <Text style={styles.sectionMeta}>
            {unlockedBadges.length} desbloqueadas · {lockedBadges.length} pendientes
          </Text>
        </View>

        <View style={styles.badgeGrid}>
          {orderedBadges.map((badge) => {
            const tier = getTierPalette(badge.tier);
            const isFresh = justUnlockedCodes.has(badge.code);

            if (badge.unlocked) {
              return (
                <View
                  key={badge.code}
                  style={[
                    styles.badgeCard,
                    styles.badgeCardUnlocked,
                    { borderColor: tier.border },
                  ]}
                  accessibilityLabel={`Insignia desbloqueada: ${badge.title}`}
                >
                  <View style={styles.badgeCardTopRow}>
                    <View style={[styles.tierPill, { backgroundColor: tier.softBg }]}>
                      <Text style={[styles.tierPillText, { color: tier.accent }]}>
                        {tier.label}
                      </Text>
                    </View>
                    {isFresh ? (
                      <View style={styles.newPill}>
                        <Text style={styles.newPillText}>NUEVO</Text>
                      </View>
                    ) : (
                      <Text style={styles.badgePointsUnlocked}>+{badge.points} pts</Text>
                    )}
                  </View>

                  <View
                    style={[
                      styles.medalCircleUnlocked,
                      {
                        backgroundColor: tier.softBg,
                        borderColor: tier.border,
                      },
                    ]}
                  >
                    <Icon name={badge.icon} size={24} color={tier.accent} strokeWidth={2.1} />
                  </View>

                  <Text style={styles.badgeTitle} numberOfLines={2}>
                    {badge.title}
                  </Text>
                  <Text style={styles.badgeDescription} numberOfLines={3}>
                    {badge.description}
                  </Text>

                  <View style={styles.unlockedFooter}>
                    <Icon name="CheckCircle2" size={12} color={colors.secondary} />
                    <Text style={styles.unlockedDateText} numberOfLines={1}>
                      {formatUnlockDate(badge.unlockedAt) || 'Desbloqueada'}
                    </Text>
                  </View>
                </View>
              );
            }

            return (
              <View
                key={badge.code}
                style={[styles.badgeCard, styles.badgeCardLocked]}
                accessibilityLabel={`Insignia pendiente: ${badge.title}. ${badge.unlockHint}`}
              >
                <View style={styles.badgeCardTopRow}>
                  <View style={styles.lockedStatusPill}>
                    <Icon name="Lock" size={10} color={colors.ink3} />
                    <Text style={styles.lockedStatusText}>PENDIENTE</Text>
                  </View>
                  <Text style={styles.badgePointsLocked}>+{badge.points} pts</Text>
                </View>

                <View style={styles.medalCircleLocked}>
                  <Icon name={badge.icon} size={22} color={colors.ink3} strokeWidth={1.8} />
                </View>

                <Text style={styles.badgeTitleLocked} numberOfLines={2}>
                  {badge.title}
                </Text>
                <Text style={styles.badgeHint} numberOfLines={3}>
                  {badge.unlockHint}
                </Text>

                <View style={styles.lockedProgressBox}>
                  <View style={styles.lockedProgressTrack}>
                    <View
                      style={[
                        styles.lockedProgressFill,
                        { width: `${Math.min(100, Math.max(0, badge.progress.percentage))}%` },
                      ]}
                    />
                  </View>
                  <Text style={styles.lockedProgressLabel} numberOfLines={1}>
                    {badge.progress.progressLabel}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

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
    gap: spacing.sm,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtnPressed: {
    backgroundColor: colors.surface2,
    transform: [{ scale: 0.96 }],
  },
  headerCenter: {
    flex: 1,
  },
  headerTitle: {
    ...typography.titleMedium,
    color: colors.ink,
  },
  headerSubtitle: {
    ...typography.bodySmall,
    color: colors.ink3,
  },
  headerCounterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  headerCounterText: {
    ...typography.monoSmall,
    color: colors.warning,
    fontWeight: '700',
  },
  container: {
    padding: spacing.gutter,
    paddingBottom: spacing.xxxl,
    gap: spacing.base,
  },
  heroCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    padding: spacing.base,
    gap: spacing.md,
  },
  levelHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  levelBadgeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  levelMedallion: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    backgroundColor: colors.warning,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelTextGroup: {
    flex: 1,
  },
  levelLabel: {
    ...typography.labelSmall,
    fontSize: 10,
    color: colors.warning,
  },
  levelTitle: {
    ...typography.titleMedium,
    color: colors.ink,
    marginTop: 1,
  },
  pointsPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: 'rgba(14, 163, 113, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(14, 163, 113, 0.35)',
  },
  pointsText: {
    ...typography.monoSmall,
    color: colors.secondary,
    fontWeight: '700',
  },
  levelProgressSection: {
    gap: 6,
  },
  levelProgressTrack: {
    width: '100%',
    height: 7,
    borderRadius: radius.full,
    backgroundColor: colors.surface2,
    overflow: 'hidden',
  },
  levelProgressFill: {
    height: '100%',
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  levelProgressFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  levelProgressHint: {
    ...typography.bodySmall,
    color: colors.ink2,
    flex: 1,
  },
  levelProgressPct: {
    ...typography.monoSmall,
    fontSize: 11,
    color: colors.secondary,
    fontWeight: '700',
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  statTile: {
    flex: 1,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 4,
  },
  statTileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  statTileLabel: {
    ...typography.labelSmall,
    fontSize: 10,
    color: colors.ink3,
  },
  statTileValue: {
    ...typography.titleLarge,
    fontSize: 20,
    color: colors.ink,
  },
  statTileUnit: {
    ...typography.bodySmall,
    fontSize: 12,
    color: colors.ink2,
  },
  statTileMeta: {
    ...typography.bodySmall,
    fontSize: 11,
    color: colors.ink3,
  },
  motivationBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  motivationIconCircle: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  motivationContent: {
    flex: 1,
    gap: 3,
  },
  motivationTag: {
    ...typography.labelSmall,
    fontSize: 9.5,
  },
  motivationTitle: {
    ...typography.titleSmall,
    fontSize: 14,
    color: colors.ink,
    fontWeight: '700',
  },
  motivationBody: {
    ...typography.bodySmall,
    color: colors.ink2,
    lineHeight: 17,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  sectionTitle: {
    ...typography.labelSmall,
    color: colors.ink3,
  },
  sectionMeta: {
    ...typography.monoSmall,
    fontSize: 11,
    color: colors.ink3,
  },
  badgeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: spacing.md,
  },
  badgeCard: {
    width: '48.2%',
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    gap: spacing.xs,
    justifyContent: 'space-between',
  },
  badgeCardUnlocked: {
    backgroundColor: colors.surface,
  },
  badgeCardLocked: {
    backgroundColor: '#141417',
    borderColor: colors.line,
  },
  badgeCardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  tierPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  tierPillText: {
    ...typography.monoSmall,
    fontSize: 9,
    fontWeight: '700',
  },
  newPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  newPillText: {
    ...typography.monoSmall,
    fontSize: 9,
    fontWeight: '700',
    color: '#0D0D0F',
  },
  badgePointsUnlocked: {
    ...typography.monoSmall,
    fontSize: 10,
    color: colors.secondary,
    fontWeight: '700',
  },
  lockedStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.full,
    backgroundColor: colors.surface2,
  },
  lockedStatusText: {
    ...typography.monoSmall,
    fontSize: 8.5,
    color: colors.ink3,
  },
  badgePointsLocked: {
    ...typography.monoSmall,
    fontSize: 10,
    color: colors.ink3,
  },
  medalCircleUnlocked: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginVertical: spacing.xs,
  },
  medalCircleLocked: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginVertical: spacing.xs,
  },
  badgeTitle: {
    ...typography.titleSmall,
    fontSize: 13.5,
    color: colors.ink,
    fontWeight: '700',
    textAlign: 'center',
  },
  badgeTitleLocked: {
    ...typography.titleSmall,
    fontSize: 13.5,
    color: colors.ink2,
    textAlign: 'center',
  },
  badgeDescription: {
    ...typography.bodySmall,
    fontSize: 11.5,
    color: colors.ink2,
    textAlign: 'center',
    lineHeight: 15.5,
  },
  badgeHint: {
    ...typography.bodySmall,
    fontSize: 11,
    color: colors.ink3,
    textAlign: 'center',
    lineHeight: 15,
  },
  unlockedFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    marginTop: spacing.xs,
  },
  unlockedDateText: {
    ...typography.monoSmall,
    fontSize: 10,
    color: colors.secondary,
  },
  lockedProgressBox: {
    gap: 5,
    paddingTop: spacing.xs,
    marginTop: spacing.xs,
  },
  lockedProgressTrack: {
    width: '100%',
    height: 5,
    borderRadius: radius.full,
    backgroundColor: colors.surface2,
    overflow: 'hidden',
  },
  lockedProgressFill: {
    height: '100%',
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  lockedProgressLabel: {
    ...typography.monoSmall,
    fontSize: 9.5,
    color: colors.ink3,
    textAlign: 'center',
  },
});
