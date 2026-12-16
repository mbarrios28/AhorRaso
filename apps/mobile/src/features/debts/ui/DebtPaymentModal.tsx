import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ZodError } from 'zod';
import type { Debt } from '@/core/db/schema';
import { colors, radius, spacing, typography } from '@/core/theme';
import { Icon } from '@/core/ui';
import { debtPaymentSchema, formatDebtDecimal } from '../domain/types';

interface DebtPaymentModalProps {
  debt: Debt;
  onPay: (paymentAmount: string) => void;
  onClose: () => void;
}

export function DebtPaymentModal({ debt, onPay, onClose }: DebtPaymentModalProps) {
  const insets = useSafeAreaInsets();
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submitted = useRef(false);

  const parsedPreview = debtPaymentSchema.safeParse(amount);
  const previewCents = parsedPreview.success ? parsedPreview.data : null;
  const willPayOff =
    previewCents !== null && previewCents >= debt.outstandingBalanceCents;
  const remainingCents =
    previewCents !== null
      ? Math.max(0, debt.outstandingBalanceCents - previewCents)
      : null;

  const hasQuickMinimum =
    debt.minimumPaymentCents > 0 &&
    debt.minimumPaymentCents < debt.outstandingBalanceCents;

  const submit = () => {
    if (submitted.current) return;
    submitted.current = true;
    setError(null);

    try {
      onPay(amount);
    } catch (err) {
      submitted.current = false;
      if (err instanceof ZodError) {
        setError(err.issues[0]?.message ?? 'Ingresa un monto válido.');
      } else {
        setError('No se pudo registrar el abono. Inténtalo de nuevo.');
      }
      return;
    }

    onClose();
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            { paddingBottom: Math.max(insets.bottom, spacing.base) + 12 },
          ]}
        >
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text accessibilityRole="header" style={styles.title} numberOfLines={1}>
                Abonar a {debt.name}
              </Text>
              <Text style={styles.subtitle} numberOfLines={1}>
                Saldo actual: S/ {formatDebtDecimal(debt.outstandingBalanceCents)}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cerrar"
              hitSlop={10}
              onPress={onClose}
              style={styles.closeBtn}
            >
              <Icon name="X" size={18} color={colors.ink3} />
            </Pressable>
          </View>

          <View style={styles.body}>
            <Text style={styles.label}>MONTO A ABONAR (S/)</Text>
            <TextInput
              accessibilityLabel="Monto a abonar"
              style={[styles.input, error ? styles.inputInvalid : null]}
              value={amount}
              onChangeText={(value) => {
                setAmount(value);
                setError(null);
              }}
              placeholder="0,00"
              placeholderTextColor={colors.ink3}
              keyboardType="decimal-pad"
              autoFocus
            />

            <View style={styles.quickRow}>
              {hasQuickMinimum && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setAmount(formatDebtDecimal(debt.minimumPaymentCents));
                    setError(null);
                  }}
                  style={styles.quickChip}
                >
                  <Text style={styles.quickChipText}>
                    Cuota mín. · S/ {formatDebtDecimal(debt.minimumPaymentCents)}
                  </Text>
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setAmount(formatDebtDecimal(debt.outstandingBalanceCents));
                  setError(null);
                }}
                style={[styles.quickChip, styles.quickChipFull]}
              >
                <Text style={styles.quickChipFullText}>
                  Pagar total · S/ {formatDebtDecimal(debt.outstandingBalanceCents)}
                </Text>
              </Pressable>
            </View>

            {remainingCents !== null && (
              <Text style={willPayOff ? styles.payoffHint : styles.previewHint} numberOfLines={1}>
                {willPayOff
                  ? 'Esta deuda quedará liquidada y saldrá de tu lista.'
                  : `Nuevo saldo estimado: S/ ${formatDebtDecimal(remainingCents)}`}
              </Text>
            )}

            {error && (
              <Text accessibilityRole="alert" style={styles.errorText}>
                {error}
              </Text>
            )}
          </View>

          <View style={styles.footer}>
            <Pressable
              accessibilityRole="button"
              onPress={submit}
              style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.9 }]}
            >
              <Text style={styles.primaryBtnText}>
                {willPayOff ? 'Liquidar deuda' : 'Registrar abono'}
              </Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={onClose} style={styles.cancelBtn}>
              <Text style={styles.cancelBtnText}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderTopWidth: 1,
    borderColor: colors.line,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderColor: colors.line,
  },
  headerText: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    ...typography.titleSmall,
    color: colors.ink,
  },
  subtitle: {
    ...typography.monoSmall,
    color: colors.ink3,
    marginTop: 2,
  },
  closeBtn: {
    padding: spacing.xs,
  },
  body: {
    padding: spacing.base,
    gap: spacing.sm,
  },
  label: {
    ...typography.labelSmall,
    color: colors.ink3,
  },
  input: {
    ...typography.monoMedium,
    fontSize: 18,
    color: colors.ink,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    padding: spacing.md,
    minHeight: 50,
  },
  inputInvalid: {
    borderColor: colors.danger,
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  quickChip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.line,
  },
  quickChipText: {
    ...typography.monoSmall,
    fontSize: 11,
    color: colors.ink2,
  },
  quickChipFull: {
    backgroundColor: 'rgba(14, 163, 113, 0.14)',
    borderColor: 'rgba(14, 163, 113, 0.35)',
  },
  quickChipFullText: {
    ...typography.monoSmall,
    fontSize: 11,
    color: colors.secondary,
    fontWeight: '700',
  },
  previewHint: {
    ...typography.bodySmall,
    color: colors.ink2,
  },
  payoffHint: {
    ...typography.bodySmall,
    color: colors.secondary,
    fontWeight: '600',
  },
  errorText: {
    ...typography.bodySmall,
    color: colors.danger,
  },
  footer: {
    paddingHorizontal: spacing.base,
    gap: spacing.xs,
  },
  primaryBtn: {
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    ...typography.labelLarge,
    color: '#0D0D0F',
    fontWeight: '700',
  },
  cancelBtn: {
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  cancelBtnText: {
    ...typography.bodyMedium,
    color: colors.ink2,
  },
});
