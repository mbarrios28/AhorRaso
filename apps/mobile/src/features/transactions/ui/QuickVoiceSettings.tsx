import { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { colors, spacing, typography } from '@/core/theme';
import { useSecurity } from '@/features/security/ui/AuthSession';
import { isQuickVoiceAllowed } from '../data/quick-voice-policy';

const label = 'Permitir registro rápido por voz sin desbloquear AhorRaso';

export function QuickVoiceSettings() {
  const { setQuickVoiceConsent } = useSecurity();
  const [allowed, setAllowed] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let current = true;
    void isQuickVoiceAllowed().then(
      (enabled) => { if (current) setAllowed(enabled); },
      () => { if (current) setError(true); },
    ).finally(() => { if (current) setBusy(false); });
    return () => { current = false; };
  }, []);

  async function toggle(enabled: boolean) {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      await setQuickVoiceConsent(enabled);
      setAllowed(enabled);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <Text style={styles.label}>{label}</Text>
        <Switch accessibilityLabel={label} value={allowed} disabled={busy} onValueChange={toggle} />
      </View>
      <Text style={styles.hint}>
        Permite registrar ingresos y gastos por voz desde el acceso directo de Android sin introducir tu PIN.
        Tu información financiera y las demás funciones permanecen protegidas.
      </Text>
      {error && <Text accessibilityRole="alert" style={styles.hint}>No se pudo consultar o cambiar el permiso.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { ...typography.bodyMedium, color: colors.ink, flex: 1 },
  hint: { ...typography.bodySmall, color: colors.ink2 },
});
