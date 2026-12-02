import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { router } from 'expo-router';
import { colors, spacing, radius, typography } from '@/core/theme';
import { Icon } from '@/core/ui';
import { GamificationSummary } from '../domain/types';

interface GamificationBannerProps {
  summary: GamificationSummary | null;
}

/**
 * Tarjeta compacta motivacional para DashboardScreen (HU-12 / RF-019).
 * Muestra nivel financiero, racha activa, mensaje motivacional o última insignia
 * desbloqueada y navega a la pantalla `/achievements`.
 */
export const GamificationBanner: React.FC<GamificationBannerProps> = ({ summary }) => {
  if (!summary) return null;

  const hasNewBadge = summary.newlyUnlocked.length > 0;
  const featuredBadge = summary.newlyUnlocked[0] ?? summary.latestUnlockedBadge;
  const isCelebration = hasNewBadge || summary.motivationalMessage.tone === 'celebration';

  const subtitle = hasNewBadge && featuredBadge
    ? `Desbloqueaste "${featuredBadge.title}" (+${featuredBadge.points} pts). Toca para ver tus insignias.`
    : summary.motivationalMessage.body;

  return (
    <Pressable
      onPress={() => router.push('/achievements')}
      style={({ pressed }) => [
        styles.card,
        isCelebration && styles.cardCelebration,
        pressed && styles.cardPressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel="Abrir pantalla de logros, nivel financiero e insignias"
    >
      <View style={[styles.iconBox, isCelebration && styles.iconBoxCelebration]}>
        <Icon
          name={featuredBadge?.icon ?? summary.motivationalMessage.icon}
          size={18}
          color={isCelebration ? '#0D0D0F' : colors.warning}
          strokeWidth={2.2}
        />
      </View>

      <View style={styles.content}>
        <View style={styles.headerRow}>
          <Text style={styles.title} numberOfLines={1}>
            {hasNewBadge ? '¡Nueva insignia!' : `Nivel ${summary.level.level} · ${summary.level.title}`}
          </Text>

          <View style={styles.pillsRow}>
            {summary.currentStreakDays > 0 && (
              <View style={styles.streakPill}>
                <Icon name="Flame" size={10} color={colors.warning} />
                <Text style={styles.streakText}>{summary.currentStreakDays}d</Text>
              </View>
            )}
            <View style={styles.badgeCountPill}>
              <Text style={styles.badgeCountText}>
                {summary.unlockedCount}/{summary.totalBadgesCount}
              </Text>
            </View>
          </View>
        </View>

        <Text style={styles.subtitle} numberOfLines={2}>
          {subtitle}
        </Text>
      </View>

      <Icon name="ChevronRight" size={18} color={isCelebration ? colors.warning : colors.primary} />
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderColor: 'rgba(245, 158, 11, 0.32)',
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  cardCelebration: {
    borderColor: 'rgba(245, 158, 11, 0.65)',
    backgroundColor: '#1C1A17',
  },
  cardPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.99 }],
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxCelebration: {
    backgroundColor: colors.warning,
    borderColor: colors.warning,
  },
  content: {
    flex: 1,
    gap: 3,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  title: {
    ...typography.titleSmall,
    fontSize: 13,
    fontWeight: '700',
    color: colors.ink,
    flex: 1,
  },
  pillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.full,
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
  },
  streakText: {
    ...typography.monoSmall,
    fontSize: 10,
    fontWeight: '700',
    color: colors.warning,
  },
  badgeCountPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.full,
    backgroundColor: 'rgba(14, 163, 113, 0.16)',
  },
  badgeCountText: {
    ...typography.monoSmall,
    fontSize: 10,
    fontWeight: '700',
    color: colors.secondary,
  },
  subtitle: {
    ...typography.bodySmall,
    color: colors.ink2,
    fontSize: 11.5,
  },
});
