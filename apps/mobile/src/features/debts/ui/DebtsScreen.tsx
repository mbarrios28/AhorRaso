import { useCallback, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import type { Debt } from '@/core/db/schema';
import { DEV_USER_ID } from '@/core/dev/constants';
import { colors, radius, spacing, typography } from '@/core/theme';
import { Icon } from '@/core/ui';
import { debtsRepository } from '../data/debts.repository';
import { prioritizeDebts } from '../domain/prioritize';
import { type DebtStrategy, formatDebtDecimal } from '../domain/types';
import { DebtFormModal } from './DebtFormModal';
import { DebtPaymentModal } from './DebtPaymentModal';

const strategies: { value: DebtStrategy; label: string }[] = [
  { value: 'snowball', label: 'Bola de nieve' },
  { value: 'avalanche', label: 'Avalancha' },
];

export function DebtsScreen() {
  const [debts, setDebts] = useState<Debt[]>([]);
  const [readError, setReadError] = useState(false);
  const [strategy, setStrategy] = useState<DebtStrategy>('avalanche');
  const [formOpen, setFormOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState<Debt | null>(null);
  const [payingDebt, setPayingDebt] = useState<Debt | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = useCallback(() => {
    try {
      setDebts(debtsRepository.list(DEV_USER_ID));
      setReadError(false);
    } catch {
      setReadError(true);
    }
  }, []);

  useFocusEffect(load);
  const ordered = prioritizeDebts(debts, strategy);

  const handleOpenCreate = () => {
    setFeedback(null);
    setEditingDebt(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (debt: Debt) => {
    setFeedback(null);
    setEditingDebt(debt);
    setFormOpen(true);
  };

  const handleDelete = (debt: Debt) => {
    const executeDelete = () => {
      try {
        debtsRepository.remove(DEV_USER_ID, debt.id);
        setFeedback(`"${debt.name}" eliminada.`);
        load();
      } catch {
        setFeedback('No se pudo eliminar la deuda.');
      }
    };

    if (Platform.OS === 'web') {
      const confirmed =
        typeof window !== 'undefined' &&
        window.confirm(`¿Eliminar la deuda "${debt.name}"?`);
      if (confirmed) executeDelete();
    } else {
      Alert.alert(
        'Eliminar deuda',
        `¿Seguro que deseas eliminar "${debt.name}"?`,
        [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Eliminar', style: 'destructive', onPress: executeDelete },
        ]
      );
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerRow}>
          <Pressable accessibilityRole="button" accessibilityLabel="Volver" onPress={() => router.back()} style={styles.back}>
            <Icon name="ArrowLeft" size={20} color={colors.ink} />
          </Pressable>
          <View style={styles.headerText}>
            <Text accessibilityRole="header" style={typography.titleLarge} numberOfLines={1}>
              Priorizar deudas
            </Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              Ordena qué deuda pagar primero.
            </Text>
          </View>
          <Pressable accessibilityRole="button" onPress={handleOpenCreate} style={styles.add}>
            <Icon name="Plus" size={16} color={colors.bg} />
            <Text style={styles.addText}>Nueva</Text>
          </Pressable>
        </View>

        <View style={styles.selector}>
          {strategies.map(({ value, label }) => (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityState={{ selected: value === strategy }}
              style={[styles.option, value === strategy && styles.selected]}
              onPress={() => setStrategy(value)}
            >
              <Text style={typography.labelLarge}>{label}</Text>
            </Pressable>
          ))}
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/education?tipId=tip-deudas-metodos')}
          style={styles.guideLink}
        >
          <Text style={styles.guideLinkText} numberOfLines={1}>
            ¿Cuál elegir? Ver guía →
          </Text>
        </Pressable>

        {feedback && (
          <View style={styles.feedbackBanner}>
            <Text style={styles.feedbackText} numberOfLines={1}>{feedback}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cerrar aviso"
              hitSlop={8}
              onPress={() => setFeedback(null)}
            >
              <Icon name="X" size={14} color={colors.secondary} />
            </Pressable>
          </View>
        )}

        {readError ? (
          <View style={styles.card}>
            <Text accessibilityRole="alert" style={styles.secondary}>No se pudieron cargar tus deudas.</Text>
            <Pressable accessibilityRole="button" onPress={load} style={styles.option}>
              <Text style={typography.labelLarge}>Reintentar</Text>
            </Pressable>
          </View>
        ) : ordered.length === 0 ? (
          <View style={styles.card}>
            <Text style={typography.labelLarge}>Sin deudas</Text>
            <Text style={styles.secondary} numberOfLines={1}>
              Registra una para ver tu orden de pago.
            </Text>
          </View>
        ) : (
          <>
            <Text style={styles.hint} numberOfLines={1}>
              Cubre los mínimos y destina el extra a la #1.
            </Text>
            {ordered.map((debt, index) => (
              <View key={debt.id} style={[styles.card, index === 0 && styles.priority]}>
                <View style={styles.debtTopRow}>
                  <View style={styles.debtTitleCol}>
                    <Text style={index === 0 ? styles.priorityLabel : styles.rankLabel}>
                      {index === 0 ? '#1 · Prioritaria' : `#${index + 1}`}
                    </Text>
                    <Text style={typography.labelLarge} numberOfLines={1}>
                      {debt.name}
                    </Text>
                  </View>
                  <Text style={styles.balanceText}>
                    S/ {formatDebtDecimal(debt.outstandingBalanceCents)}
                  </Text>
                </View>
                <Text style={styles.secondary} numberOfLines={1}>
                  Tasa {formatDebtDecimal(debt.annualInterestRateBps)}% · Mín. S/ {formatDebtDecimal(debt.minimumPaymentCents)}
                </Text>

                <View style={styles.actionsRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Abonar a ${debt.name}`}
                    onPress={() => {
                      setFeedback(null);
                      setPayingDebt(debt);
                    }}
                    style={({ pressed }) => [styles.payBtn, pressed && { opacity: 0.85 }]}
                  >
                    <Icon name="CheckCircle2" size={14} color={colors.secondary} />
                    <Text style={styles.payBtnText}>Abonar</Text>
                  </Pressable>

                  <View style={styles.iconActions}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Editar deuda ${debt.name}`}
                      hitSlop={8}
                      onPress={() => handleOpenEdit(debt)}
                      style={styles.iconBtn}
                    >
                      <Icon name="Pencil" size={15} color={colors.ink2} />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Eliminar deuda ${debt.name}`}
                      hitSlop={8}
                      onPress={() => handleDelete(debt)}
                      style={[styles.iconBtn, styles.deleteBtn]}
                    >
                      <Icon name="Trash2" size={15} color={colors.danger} />
                    </Pressable>
                  </View>
                </View>
              </View>
            ))}
          </>
        )}
      </ScrollView>
      {formOpen && (
        <DebtFormModal
          key={editingDebt?.id ?? 'new'}
          initialDebt={editingDebt}
          onClose={() => {
            setFormOpen(false);
            setEditingDebt(null);
          }}
          onSave={(input) => {
            if (editingDebt) {
              debtsRepository.update(DEV_USER_ID, editingDebt.id, input);
            } else {
              debtsRepository.create(DEV_USER_ID, input);
            }
            load();
          }}
        />
      )}
      {payingDebt && (
        <DebtPaymentModal
          key={payingDebt.id}
          debt={payingDebt}
          onClose={() => setPayingDebt(null)}
          onPay={(paymentAmount) => {
            const result = debtsRepository.recordPayment(
              DEV_USER_ID,
              payingDebt.id,
              paymentAmount
            );
            if (result?.status === 'paid_off') {
              setFeedback(`¡"${payingDebt.name}" liquidada!`);
            } else if (result?.status === 'updated') {
              setFeedback(`Abono registrado en "${payingDebt.name}".`);
            }
            load();
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.gutter, gap: spacing.md },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  headerText: { flex: 1, minWidth: 0 },
  back: {
    width: 38,
    height: 38,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subtitle: { ...typography.bodySmall, color: colors.ink3, marginTop: 2 },
  secondary: { ...typography.bodySmall, color: colors.ink2 },
  hint: { ...typography.bodySmall, color: colors.ink3 },
  add: {
    backgroundColor: colors.primary,
    borderRadius: radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  addText: { ...typography.labelMedium, color: colors.bg, fontWeight: '700' },
  selector: { flexDirection: 'row', gap: spacing.sm },
  option: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
  },
  selected: { backgroundColor: colors.surface3, borderColor: colors.primary },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.base,
    gap: spacing.xs,
  },
  priority: { borderColor: colors.primary },
  debtTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm },
  debtTitleCol: { flex: 1, gap: 2 },
  priorityLabel: { ...typography.monoSmall, fontSize: 10, color: colors.secondary, fontWeight: '700' },
  rankLabel: { ...typography.monoSmall, fontSize: 10, color: colors.ink3 },
  balanceText: { ...typography.monoMedium, fontSize: 16, fontWeight: '700', color: colors.ink },
  guideLink: { alignSelf: 'flex-start', paddingVertical: 2 },
  guideLinkText: { ...typography.bodySmall, fontSize: 12, color: colors.info },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    backgroundColor: 'rgba(14, 163, 113, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(14, 163, 113, 0.35)',
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  feedbackText: {
    ...typography.bodySmall,
    color: colors.secondary,
    fontWeight: '600',
    flex: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.xs,
    marginTop: spacing.xxs,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  payBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: 'rgba(14, 163, 113, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(14, 163, 113, 0.35)',
  },
  payBtnText: {
    ...typography.monoSmall,
    fontSize: 11,
    color: colors.secondary,
    fontWeight: '700',
  },
  iconActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  iconBtn: {
    width: 30,
    height: 30,
    borderRadius: radius.sm,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtn: {
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    borderColor: 'rgba(239, 68, 68, 0.25)',
  },
});
