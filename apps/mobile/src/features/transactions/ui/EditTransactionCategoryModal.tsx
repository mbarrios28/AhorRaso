import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, radius, typography } from '@/core/theme';
import { Icon } from '@/core/ui';
import { DEV_USER_ID } from '@/core/dev/constants';
import { alertsRepository } from '@/features/alerts';
import { Category, CategorySelector } from '@/features/categories';
import { transactionsRepository } from '../data/transactions.repository';
import { Transaction } from '../domain/types';

interface EditTransactionCategoryModalProps {
  visible: boolean;
  onClose: () => void;
  /** Transacción cuya categoría se desea cambiar (RF-004). */
  transaction: Transaction | null;
  /** Se invoca con la transacción actualizada tras guardar. */
  onSaved?: (transaction: Transaction) => void;
  /** Se invoca tras eliminar el movimiento. */
  onDeleted?: (transactionId: string) => void;
  userId?: string;
}

/**
 * Modal para cambiar la categoría o eliminar un movimiento existente.
 */
export const EditTransactionCategoryModal: React.FC<EditTransactionCategoryModalProps> = ({
  visible,
  onClose,
  transaction,
  onSaved,
  onDeleted,
  userId = DEV_USER_ID,
}) => {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      {visible && transaction ? (
        <EditTransactionCategoryForm
          key={transaction.id}
          transaction={transaction}
          onClose={onClose}
          onSaved={onSaved}
          onDeleted={onDeleted}
          userId={userId}
        />
      ) : null}
    </Modal>
  );
};

interface EditTransactionCategoryFormProps
  extends Omit<EditTransactionCategoryModalProps, 'visible' | 'transaction'> {
  transaction: Transaction;
}

const EditTransactionCategoryForm: React.FC<EditTransactionCategoryFormProps> = ({
  transaction,
  onClose,
  onSaved,
  onDeleted,
  userId = DEV_USER_ID,
}) => {
  const insets = useSafeAreaInsets();
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = () => {
    if (!selectedCategory || selectedCategory.id === transaction.categoryId) {
      onClose();
      return;
    }

    setSaving(true);
    try {
      const updated = transactionsRepository.updateCategory(
        userId,
        transaction.id,
        selectedCategory.id
      );
      setErrorMsg(null);
      onSaved?.(updated);
      onClose();
    } catch (e) {
      setErrorMsg(e instanceof Error && e.message ? e.message : 'Error al actualizar la categoría');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    const executeDelete = () => {
      setSaving(true);
      try {
        const deleted = transactionsRepository.delete(userId, transaction.id);
        if (!deleted) {
          setErrorMsg('El movimiento ya no está disponible.');
          return;
        }
        try {
          alertsRepository.evaluateBudgetAlerts(userId);
        } catch (err) {
          console.error('Error al reevaluar alertas tras eliminar movimiento:', err);
        }
        onDeleted?.(transaction.id);
        onClose();
      } catch (e) {
        setErrorMsg(
          e instanceof Error && e.message ? e.message : 'No se pudo eliminar el movimiento.'
        );
      } finally {
        setSaving(false);
      }
    };

    const amountText = (transaction.amountCents / 100).toFixed(2);
    const label = transaction.type === 'income' ? 'ingreso' : 'gasto';

    if (Platform.OS === 'web') {
      const confirmed =
        typeof window !== 'undefined' &&
        window.confirm(`¿Eliminar este ${label} de S/ ${amountText}? Se ajustará tu saldo.`);
      if (confirmed) executeDelete();
    } else {
      Alert.alert(
        'Eliminar movimiento',
        `¿Seguro que deseas eliminar este ${label} de S/ ${amountText}? Se ajustará tu saldo.`,
        [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Eliminar', style: 'destructive', onPress: executeDelete },
        ]
      );
    }
  };

  const amount = (transaction.amountCents / 100).toFixed(2);
  const isIncome = transaction.type === 'income';

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.overlay}
    >
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.title}>Cambiar categoría</Text>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Icon name="X" size={20} color={colors.ink2} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
            {/* Resumen del movimiento */}
            <View style={styles.summaryCard}>
              <View style={[styles.summaryIcon, { borderColor: colors.line }]}>
                <Icon name={isIncome ? 'ArrowLeft' : 'ReceiptText'} size={18} color={colors.ink2} />
              </View>
              <View style={styles.summaryInfo}>
                <Text style={styles.summaryAmount}>
                  {isIncome ? '+' : '-'} S/ {amount}
                </Text>
                <Text style={styles.summaryMeta}>
                  {transaction.occurredOn}
                  {transaction.note ? ` · ${transaction.note}` : ''}
                </Text>
              </View>
            </View>

            {/* Selector reutilizado */}
            <View>
              <Text style={styles.sectionLabel}>
                CATEGORÍA DE {isIncome ? 'INGRESO' : 'GASTO'}
              </Text>
              <CategorySelector
                selectedId={selectedCategory?.id ?? transaction.categoryId}
                onSelect={(cat) => {
                  setSelectedCategory(cat);
                  setErrorMsg(null);
                }}
                type={transaction.type}
                userId={userId}
                showManageLink={false}
              />
            </View>

            {/* Error visual */}
            {errorMsg && (
              <View style={styles.errorContainer}>
                <Icon name="AlertCircle" size={16} color={colors.danger} />
                <Text style={styles.errorMessage}>{errorMsg}</Text>
              </View>
            )}
          </ScrollView>

          {/* CTA */}
          <View style={styles.footer}>
            <Pressable
              onPress={handleSave}
              disabled={saving}
              style={({ pressed }) => [
                styles.saveBtn,
                saving && { opacity: 0.6 },
                pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] },
              ]}
            >
              <Text style={styles.saveBtnText}>{saving ? 'Guardando...' : 'Guardar cambios'}</Text>
            </Pressable>

            <Pressable
              onPress={handleDelete}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel="Eliminar movimiento"
              style={({ pressed }) => [
                styles.deleteBtn,
                saving && { opacity: 0.6 },
                pressed && { opacity: 0.85 },
              ]}
            >
              <Icon name="Trash2" size={16} color={colors.danger} />
              <Text style={styles.deleteBtnText}>Eliminar movimiento</Text>
            </Pressable>
          </View>
        </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderColor: colors.line,
    borderTopWidth: 1,
    maxHeight: '80%',
    paddingBottom: Platform.OS === 'ios' ? 24 : 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  title: {
    ...typography.titleSmall,
    color: colors.ink,
  },
  closeBtn: {
    padding: spacing.xs,
  },
  content: {
    padding: spacing.base,
    gap: spacing.base,
  },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface2,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  summaryIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryInfo: {
    flex: 1,
  },
  summaryAmount: {
    ...typography.monoMedium,
    color: colors.ink,
    fontSize: 16,
    fontWeight: '700',
  },
  summaryMeta: {
    ...typography.bodySmall,
    color: colors.ink3,
    fontSize: 11,
    marginTop: 2,
  },
  sectionLabel: {
    ...typography.labelSmall,
    color: colors.ink3,
    marginBottom: spacing.xs,
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderColor: colors.danger,
    borderWidth: 1,
    padding: spacing.sm,
    borderRadius: radius.md,
  },
  errorMessage: {
    ...typography.bodySmall,
    color: colors.danger,
    flex: 1,
  },
  footer: {
    paddingHorizontal: spacing.base,
    paddingTop: spacing.sm,
    gap: spacing.sm,
  },
  saveBtn: {
    height: 50,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    ...typography.labelLarge,
    color: '#0D0D0F',
    fontWeight: '700',
  },
  deleteBtn: {
    height: 44,
    borderRadius: radius.md,
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.28)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  deleteBtnText: {
    ...typography.labelMedium,
    color: colors.danger,
    fontWeight: '600',
  },
});
