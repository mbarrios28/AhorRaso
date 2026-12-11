import React, { useCallback, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { DEV_USER_ID } from '@/core/dev/constants';
import { colors, fontFamilies, radius, spacing, typography } from '@/core/theme';
import { Icon } from '@/core/ui';
import { educationRepository } from '../data/education.repository';
import { EDUCATION_TOPICS, filterEducationTips } from '../domain/tipsCatalog';
import type {
  EducationCatalogSummary,
  EducationTipWithStatus,
  EducationTopic,
} from '../domain/types';

/**
 * Pantalla de Educación Financiera para estudiantes universitarios (HU-11 / RF-016).
 */
export function EducationScreen() {
  const { tipId } = useLocalSearchParams<{ tipId?: string }>();
  const [summary, setSummary] = useState<EducationCatalogSummary | null>(null);
  const [topic, setTopic] = useState<EducationTopic>('all');
  const [selectedTip, setSelectedTip] = useState<EducationTipWithStatus | null>(null);
  const insets = useSafeAreaInsets();

  const loadSummary = useCallback(() => {
    try {
      const data = educationRepository.getSummary(DEV_USER_ID);
      setSummary(data);
      return data;
    } catch (error) {
      console.error('Error al cargar educación financiera:', error);
      return null;
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      const data = loadSummary();
      if (data && typeof tipId === 'string' && tipId.length > 0) {
        const match = data.tips.find((t) => t.id === tipId);
        if (match) setSelectedTip(match);
      }
    }, [loadSummary, tipId])
  );

  const filteredTips = useMemo(
    () => (summary ? filterEducationTips(summary.tips, topic) : []),
    [summary, topic]
  );

  const handleToggleRead = (tip: EducationTipWithStatus) => {
    try {
      if (tip.isRead) {
        educationRepository.markAsUnread(DEV_USER_ID, tip.id);
      } else {
        educationRepository.markAsRead(DEV_USER_ID, tip.id);
      }
      const updated = loadSummary();
      if (updated) {
        const refreshed = updated.tips.find((t) => t.id === tip.id) ?? null;
        setSelectedTip(refreshed);
      }
    } catch (error) {
      console.error('Error al actualizar progreso de lectura:', error);
    }
  };

  const featured = summary?.featuredTip ?? null;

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
          <Text style={styles.headerTitle}>Educación financiera</Text>
          <Text style={styles.headerSubtitle}>Tips universitarios</Text>
        </View>

        <View style={styles.progressBadge}>
          <Text style={styles.progressBadgeText}>
            {summary?.readCount ?? 0}/{summary?.totalCount ?? 0} leídos
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.container, { paddingBottom: Math.max(insets.bottom, spacing.xxxl) + 16 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Tip recomendado del día */}
        {featured && (
          <View style={styles.featuredCard}>
            <View style={styles.featuredTopRow}>
              <Text style={styles.featuredLabel}>TIP RECOMENDADO HOY</Text>
              <Text style={styles.featuredReadTime}>{featured.readTimeLabel} lectura</Text>
            </View>
            <Text style={styles.featuredTitle}>{featured.title}</Text>
            <Text style={styles.featuredSummary}>{featured.body}</Text>
            <View style={styles.featuredActions}>
              <Pressable
                onPress={() => setSelectedTip(featured)}
                style={styles.featuredPrimaryBtn}
                accessibilityRole="button"
              >
                <Text style={styles.featuredPrimaryText}>Leer guía completa</Text>
              </Pressable>
              <Pressable
                onPress={() => router.push('/merchant-report')}
                style={styles.featuredSecondaryBtn}
                accessibilityRole="button"
              >
                <Text style={styles.featuredSecondaryText}>Ver mis comercios</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* Filtros por tema */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          {EDUCATION_TOPICS.map((item) => {
            const active = item.value === topic;
            return (
              <Pressable
                key={item.value}
                onPress={() => setTopic(item.value)}
                style={[styles.topicChip, active && styles.topicChipActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.topicChipText, active && styles.topicChipTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Lista de cápsulas */}
        <View style={styles.list}>
          {filteredTips.map((tip) => (
            <Pressable
              key={tip.id}
              onPress={() => setSelectedTip(tip)}
              style={({ pressed }) => [
                styles.tipCard,
                !tip.isRead && styles.tipCardUnread,
                pressed && { opacity: 0.9 },
              ]}
              accessibilityRole="button"
            >
              <View style={styles.tipMetaRow}>
                <View style={styles.tipTagPill}>
                  <Text style={styles.tipTagText}>
                    {tip.topicLabel} · {tip.readTimeLabel}
                  </Text>
                </View>
                <Text style={tip.isRead ? styles.tipStatusRead : styles.tipStatusNew}>
                  {tip.isRead ? '✓ Leído' : '● Nuevo'}
                </Text>
              </View>
              <Text style={styles.tipTitle}>{tip.title}</Text>
              <Text style={styles.tipSummary} numberOfLines={2}>
                {tip.summary}
              </Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>

      {/* Modal de detalle de cápsula */}
      <Modal
        visible={selectedTip !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedTip(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) + 12 }]}>
            {selectedTip && (
              <>
                <View style={styles.modalHeader}>
                  <View style={styles.modalHeaderText}>
                    <View style={styles.modalTopicBadge}>
                      <Text style={styles.modalTopicText}>
                        {selectedTip.topicLabel} · {selectedTip.readTimeLabel}
                      </Text>
                    </View>
                    <Text style={styles.modalTitle}>{selectedTip.title}</Text>
                  </View>
                  <Pressable
                    onPress={() => setSelectedTip(null)}
                    style={styles.modalCloseBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Cerrar guía"
                  >
                    <Icon name="X" size={18} color={colors.ink2} />
                  </Pressable>
                </View>

                <ScrollView
                  style={styles.modalBodyScroll}
                  contentContainerStyle={styles.modalBodyContent}
                >
                  <Text style={styles.modalBodyText}>{selectedTip.body}</Text>
                  <View style={styles.exampleBox}>
                    <Text style={styles.exampleText}>{selectedTip.example}</Text>
                  </View>
                </ScrollView>

                <View style={styles.modalFooter}>
                  <Pressable
                    onPress={() => handleToggleRead(selectedTip)}
                    style={[
                      styles.modalReadBtn,
                      selectedTip.isRead && styles.modalReadBtnDone,
                    ]}
                    accessibilityRole="button"
                  >
                    <Text
                      style={[
                        styles.modalReadBtnText,
                        selectedTip.isRead && styles.modalReadBtnTextDone,
                      ]}
                    >
                      {selectedTip.isRead ? 'Leído ✓ (tocar para desmarcar)' : 'Marcar como leído ✓'}
                    </Text>
                  </Pressable>

                  {selectedTip.actionRoute && selectedTip.actionLabel && (
                    <Pressable
                      onPress={() => {
                        const route = selectedTip.actionRoute!;
                        setSelectedTip(null);
                        router.push(route);
                      }}
                      style={styles.modalActionBtn}
                      accessibilityRole="button"
                    >
                      <Text style={styles.modalActionText}>{selectedTip.actionLabel}</Text>
                    </Pressable>
                  )}
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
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
  progressBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(59, 130, 246, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.35)',
  },
  progressBadgeText: {
    ...typography.monoSmall,
    fontSize: 10,
    color: colors.info,
  },
  container: {
    padding: spacing.gutter,
    gap: spacing.base,
    paddingBottom: spacing.xxxl,
  },
  featuredCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: 'rgba(14, 163, 113, 0.4)',
    borderRadius: radius.lg,
    padding: spacing.base,
    gap: spacing.sm,
  },
  featuredTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  featuredLabel: {
    ...typography.labelSmall,
    fontSize: 10,
    color: colors.secondary,
  },
  featuredReadTime: {
    ...typography.monoSmall,
    fontSize: 10,
    color: colors.ink3,
  },
  featuredTitle: {
    ...typography.titleSmall,
    fontSize: 16,
    color: colors.ink,
    fontFamily: fontFamilies.displayBold,
  },
  featuredSummary: {
    ...typography.bodySmall,
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.ink2,
  },
  featuredActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  featuredPrimaryBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  featuredPrimaryText: {
    ...typography.labelMedium,
    fontSize: 12,
    color: colors.bg,
    fontFamily: fontFamilies.bodySemiBold,
  },
  featuredSecondaryBtn: {
    backgroundColor: colors.surface3,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  featuredSecondaryText: {
    ...typography.labelMedium,
    fontSize: 12,
    color: colors.ink,
  },
  chipsRow: {
    gap: spacing.xs,
    paddingVertical: 2,
  },
  topicChip: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
  },
  topicChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  topicChipText: {
    ...typography.labelMedium,
    fontSize: 12,
    color: colors.ink2,
  },
  topicChipTextActive: {
    color: colors.bg,
    fontFamily: fontFamilies.bodySemiBold,
  },
  list: {
    gap: spacing.sm,
  },
  tipCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.xs,
  },
  tipCardUnread: {
    borderColor: 'rgba(59, 130, 246, 0.38)',
  },
  tipMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tipTagPill: {
    backgroundColor: colors.surface2,
    borderRadius: radius.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  tipTagText: {
    ...typography.monoSmall,
    fontSize: 10,
    color: colors.ink2,
  },
  tipStatusRead: {
    ...typography.monoSmall,
    fontSize: 10,
    color: colors.secondary,
  },
  tipStatusNew: {
    ...typography.monoSmall,
    fontSize: 10,
    color: colors.info,
  },
  tipTitle: {
    ...typography.titleSmall,
    fontSize: 14,
    color: colors.ink,
    fontFamily: fontFamilies.displayBold,
  },
  tipSummary: {
    ...typography.bodySmall,
    fontSize: 12,
    color: colors.ink2,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    borderTopWidth: 1,
    borderColor: colors.line,
    padding: spacing.lg,
    maxHeight: '80%',
    gap: spacing.md,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  modalHeaderText: {
    flex: 1,
    gap: spacing.xs,
  },
  modalTopicBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(59, 130, 246, 0.14)',
    borderRadius: radius.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  modalTopicText: {
    ...typography.monoSmall,
    fontSize: 10,
    color: colors.info,
  },
  modalTitle: {
    ...typography.titleMedium,
    color: colors.ink,
    fontFamily: fontFamilies.displayBold,
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBodyScroll: {
    maxHeight: 280,
  },
  modalBodyContent: {
    gap: spacing.md,
  },
  modalBodyText: {
    ...typography.bodyMedium,
    fontSize: 13.5,
    lineHeight: 20,
    color: colors.ink2,
  },
  exampleBox: {
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  exampleText: {
    ...typography.bodySmall,
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.ink,
  },
  modalFooter: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  modalReadBtn: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalReadBtnDone: {
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.secondary,
  },
  modalReadBtnText: {
    ...typography.labelMedium,
    fontSize: 12.5,
    color: colors.bg,
    fontFamily: fontFamilies.bodySemiBold,
  },
  modalReadBtnTextDone: {
    color: colors.secondary,
  },
  modalActionBtn: {
    backgroundColor: colors.surface3,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalActionText: {
    ...typography.labelMedium,
    fontSize: 12.5,
    color: colors.ink,
  },
});
