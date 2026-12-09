import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { AppState, BackHandler, Button, ScrollView, StyleSheet, Text, View, type AppStateStatus } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing, typography } from '@/core/theme';
import { canStartQuickVoice, prepareQuickVoiceTransaction, QuickVoiceError } from '../data/quick-voice-transaction';
import type { PaymentMethod } from '../domain/types';
import { useVoiceRecognition } from '../domain/useVoiceRecognition';

type PendingTransaction = ReturnType<typeof prepareQuickVoiceTransaction>;
const paymentLabels = { cash: 'Efectivo', digital: 'Digital' };

export function QuickVoiceEntry({ foreground, onClose }: { foreground: boolean; onClose: () => void }) {
  const [permission, setPermission] = useState<'checking' | 'allowed' | 'denied'>('checking');
  const [review, setReview] = useState<PendingTransaction>();
  const [payment, setPayment] = useState<PaymentMethod | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const active = useRef(false);
  const operation = useRef(0);
  const draft = useRef<PendingTransaction | undefined>(undefined);
  const voice = useVoiceRecognition({ requireOnDevice: true });

  useEffect(() => {
    active.current = true;
    void canStartQuickVoice().then((allowed) => {
      if (active.current) setPermission(allowed ? 'allowed' : 'denied');
    });
    return () => {
      active.current = false;
      draft.current?.cancel();
      draft.current = undefined;
    };
  }, []);

  function isForeground() {
    return active.current && AppState.currentState === 'active';
  }

  async function start() {
    if (!isForeground() || busy || permission !== 'allowed') return;
    const generation = ++operation.current;
    setBusy(true);
    setMessage('');
    try {
      if (!await canStartQuickVoice()) {
        if (generation === operation.current && active.current) setPermission('denied');
        return;
      }
      if (generation === operation.current && isForeground()) await voice.startListening();
    } finally {
      if (generation === operation.current && active.current) setBusy(false);
    }
  }

  async function prepare() {
    if (busy || voice.error || !isForeground()) return;
    const generation = ++operation.current;
    setBusy(true);
    try {
      const { transcript, alternatives } = await voice.stopListeningAsync();
      if (generation !== operation.current || !isForeground()) return;
      const next = prepareQuickVoiceTransaction(transcript, alternatives);
      draft.current = next;
      setPayment(next.preview.type === 'expense' ? next.preview.paymentMethod : null);
      setReview(next);
      setMessage('');
    } catch {
      if (generation === operation.current && active.current) {
        setMessage('No se pudo identificar un único movimiento. Vuelve a dictar el tipo y el monto en soles.');
      }
    } finally {
      if (generation === operation.current && active.current) setBusy(false);
    }
  }

  async function confirm() {
    const current = draft.current;
    if (!current || busy || !isForeground()) return;
    setBusy(true);
    setMessage('');
    try {
      await current.confirm(payment, isForeground);
      if (draft.current === current) {
        draft.current = undefined;
        setReview(undefined);
        setSaved(true);
      }
    } catch (error) {
      if (draft.current !== current) return;
      if (error instanceof QuickVoiceError && error.code === 'forbidden') {
        current.cancel();
        draft.current = undefined;
        setReview(undefined);
        setPermission('denied');
      } else {
        setMessage('No se pudo guardar el movimiento. Puedes reintentar o cancelar.');
      }
    } finally {
      if (active.current) setBusy(false);
    }
  }

  function close() {
    operation.current++;
    draft.current?.cancel();
    draft.current = undefined;
    voice.cancelListening();
    setReview(undefined);
    setBusy(false);
    onClose();
  }

  const discardReviewOnBackground = useEffectEvent((status: AppStateStatus) => {
    if (status === 'active' || !draft.current) return;
    draft.current.cancel();
    draft.current = undefined;
    setReview(undefined);
  });

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (status) => discardReviewOnBackground(status));
    return () => subscription.remove();
  }, []);

  const onBack = useEffectEvent(close);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => subscription.remove();
  }, []);

  if (!foreground) return <View style={styles.screen} />;

  const item = review?.preview;
  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>Registro rápido por voz</Text>
        {permission === 'checking' && <Text style={styles.text}>Comprobando el permiso…</Text>}
        {permission === 'denied' && (
          <Text style={styles.text}>Desbloquea AhorRaso y activa el registro rápido desde Perfil y Ajustes.</Text>
        )}
        {permission === 'allowed' && !saved && !item && (
          <>
            <Text style={styles.text}>Dicta un ingreso o gasto en soles. Por ejemplo, «Pagué veinte soles por Yape».</Text>
            {!!voice.transcript && <Text style={styles.text}>{voice.transcript}</Text>}
            {!!voice.error && <Text accessibilityRole="alert" style={styles.text}>{voice.error}</Text>}
            {voice.isListening ? (
              <Button title="Revisar transcripción" onPress={prepare} disabled={busy || !!voice.error} />
            ) : (
              <View style={styles.content}>
                {voice.transcript.trim().length > 0 && !voice.error && (
                  <Button title="Revisar transcripción" onPress={prepare} disabled={busy} />
                )}
                <Button title="Iniciar micrófono" onPress={start} disabled={busy} />
              </View>
            )}
          </>
        )}
        {item && (
          <>
            <Text style={styles.title}>{item.type === 'income' ? 'Ingreso' : 'Gasto'} · S/ {(item.amountCents / 100).toFixed(2)}</Text>
            <Text style={styles.text}>{item.occurredOn} · {item.categoryId}</Text>
            {item.type === 'income' && <Text style={styles.text}>Origen · {item.source}</Text>}
            {item.type === 'expense' && (
              <>
                {!!item.merchantName && <Text style={styles.text}>Comercio · {item.merchantName}</Text>}
                {item.paymentMethod ? (
                  <Text style={styles.text}>Método de pago · {paymentLabels[item.paymentMethod]}</Text>
                ) : (
                  <>
                    <Text style={styles.text}>{payment ? 'Método de pago · ' + paymentLabels[payment] : 'Elige el método de pago'}</Text>
                    <Button title="Efectivo" onPress={() => setPayment('cash')} disabled={busy} />
                    <Button title="Digital" onPress={() => setPayment('digital')} disabled={busy} />
                  </>
                )}
              </>
            )}
            <Button title="Confirmar y guardar" onPress={confirm} disabled={busy || (item.type === 'expense' && !payment)} />
          </>
        )}
        {!!message && <Text accessibilityRole="alert" style={styles.text}>{message}</Text>}
        {saved && <Text accessibilityRole="alert" style={styles.text}>Movimiento guardado.</Text>}
        <Button title={saved ? 'Finalizar' : 'Salir del registro rápido'} onPress={close} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.gutter, gap: spacing.base },
  text: { ...typography.bodyMedium, color: colors.ink },
  title: { ...typography.titleLarge, color: colors.ink },
});
