import { useEffect, useEffectEvent, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, radius, spacing, typography } from '@/core/theme';
import { Icon } from '@/core/ui';
import { accessPresentation } from '../data/access-policy';
import { biometricService } from '../data/biometric.service';
import { isValidPassword } from '../data/local-account.service';
import type { useAuthSession } from './AuthSession';

export function AccessScreen({ auth }: { auth: ReturnType<typeof useAuthSession> }) {
  const [pin, setPin] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [password, setPassword] = useState('');
  const [biometric, setBiometric] = useState<{ available: boolean; preferred: boolean } | null>(null);
  const [usePin, setUsePin] = useState(false);
  const [optIn, setOptIn] = useState(false);
  const [recover, setRecover] = useState(false);
  const credentials = 'credentials' in auth.state ? auth.state.credentials : null;
  const hasPin = credentials?.pin === true;
  const checkingBiometry = hasPin && biometric === null && !usePin;
  const method = accessPresentation(hasPin, biometric?.preferred === true, usePin || recover);
  const setup = method === 'setup';
  const needsPassword = credentials?.password === true && (setup || recover);
  const needsConfirmation = setup || recover;
  const submitDisabled =
    auth.pending ||
    !auth.foreground ||
    !/^\d{6}$/.test(pin) ||
    (needsConfirmation && pin !== confirmation) ||
    (needsPassword && !isValidPassword(password));

  useEffect(() => {
    if (!auth.foreground || !credentials) return;
    let current = true;
    void Promise.all([
      biometricService.isUsable(),
      hasPin ? biometricService.isEnabled().catch(() => false) : false,
    ]).then(([available, enabled]) => {
      if (current) setBiometric({ available, preferred: available && enabled });
    });
    return () => { current = false; };
  }, [auth.foreground, credentials, hasPin]);

  const requestAutomatically = useEffectEvent(() => {
    void auth.authenticate({ kind: 'biometric', automatic: true });
  });
  useEffect(() => {
    if (method === 'biometric' && auth.foreground && !auth.pending && auth.state.status === 'locked') {
      requestAutomatically();
    }
  }, [method, auth.foreground, auth.pending, auth.state.status]);

  function clear() {
    setPin('');
    setConfirmation('');
    setPassword('');
  }

  function submit() {
    if (setup) {
      void auth.authenticate({ kind: 'setup', pin, confirmation, password, enableBiometrics: biometric?.available === true && optIn });
    } else if (recover) {
      void auth.authenticate({ kind: 'recover', pin, confirmation, password });
    } else {
      void auth.authenticate({ kind: 'pin', pin });
    }
    clear();
  }

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <View style={styles.headerBlock}>
          <View style={styles.lockBadge}>
            <Icon name="Lock" size={22} color={colors.primary} />
          </View>
          <Text accessibilityRole="header" style={styles.title}>
            {credentials && setup
              ? 'Configura tu PIN'
              : recover
                ? 'Restablece tu PIN'
                : method === 'biometric'
                  ? 'Desbloquea AhorRaso'
                  : 'Ingresa tu PIN'}
          </Text>
        </View>

        {auth.state.status === 'initializing' && <ActivityIndicator color={colors.primary} />}
        {auth.state.status === 'error' && (
          <>
            <Text style={styles.errorText}>
              No se pudo iniciar la seguridad. Reintenta.
            </Text>
            <Pressable
              accessibilityRole="button"
              disabled={auth.pending}
              onPress={() => void auth.initialize()}
              style={({ pressed }) => [
                styles.primaryBtn,
                auth.pending && styles.btnDisabled,
                pressed && !auth.pending && styles.btnPressed,
              ]}
            >
              <Text style={styles.primaryBtnText}>Reintentar</Text>
            </Pressable>
          </>
        )}
        {credentials && method === 'biometric' && (
          <>
            <Text style={styles.subtitle} numberOfLines={1}>
              Confirma con tu huella o rostro.
            </Text>
            <Pressable
              accessibilityRole="button"
              disabled={auth.pending}
              onPress={() => void auth.authenticate({ kind: 'biometric' })}
              style={({ pressed }) => [
                styles.primaryBtn,
                auth.pending && styles.btnDisabled,
                pressed && !auth.pending && styles.btnPressed,
              ]}
            >
              <Text style={styles.primaryBtnText}>Usar biometría</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={auth.pending}
              onPress={() => { clear(); setUsePin(true); }}
              style={({ pressed }) => [
                styles.secondaryBtn,
                auth.pending && styles.btnDisabled,
                pressed && !auth.pending && styles.btnPressed,
              ]}
            >
              <Text style={styles.secondaryBtnText}>Usar PIN</Text>
            </Pressable>
          </>
        )}
        {checkingBiometry && (
          <>
            <ActivityIndicator color={colors.primary} />
            <Pressable
              accessibilityRole="button"
              onPress={() => setUsePin(true)}
              style={({ pressed }) => [styles.secondaryBtn, pressed && styles.btnPressed]}
            >
              <Text style={styles.secondaryBtnText}>Usar PIN</Text>
            </Pressable>
          </>
        )}
        {credentials && !checkingBiometry && method !== 'biometric' && (
          <>
            {setup && (
              <Text style={styles.subtitle} numberOfLines={1}>
                Crea un PIN de 6 dígitos.
              </Text>
            )}
            {needsPassword && (
              <>
                <Text style={styles.subtitle} numberOfLines={1}>
                  Ingresa tu contraseña anterior.
                </Text>
                <TextInput accessibilityLabel="Contraseña anterior" placeholder="Contraseña anterior"
                  placeholderTextColor={colors.ink3} autoCapitalize="none" autoCorrect={false} secureTextEntry
                  maxLength={128} editable={!auth.pending} value={password} onChangeText={setPassword} style={styles.input} />
              </>
            )}
            <TextInput accessibilityLabel={needsConfirmation ? 'Nuevo PIN' : 'PIN'}
              placeholder={needsConfirmation ? 'Nuevo PIN' : 'PIN de 6 dígitos'}
              placeholderTextColor={colors.ink3} keyboardType="number-pad" maxLength={6} secureTextEntry
              editable={!auth.pending} value={pin} onChangeText={setPin} style={styles.input} />
            {needsConfirmation && <TextInput accessibilityLabel="Confirmar PIN" placeholder="Confirmar PIN"
              placeholderTextColor={colors.ink3} keyboardType="number-pad" maxLength={6} secureTextEntry
              editable={!auth.pending} value={confirmation} onChangeText={setConfirmation} style={styles.input} />}
            {needsConfirmation && confirmation.length === 6 && pin !== confirmation &&
              <Text style={styles.errorText}>Los PIN no coinciden.</Text>}
            {setup && biometric?.available && (
              <View style={styles.option}>
                <Text style={styles.optionLabel}>Activar biometría</Text>
                <Switch accessibilityLabel="Activar acceso con biometría" disabled={auth.pending}
                  value={optIn} onValueChange={setOptIn} />
              </View>
            )}
            <Pressable
              accessibilityRole="button"
              onPress={submit}
              disabled={submitDisabled}
              style={({ pressed }) => [
                styles.primaryBtn,
                submitDisabled && styles.btnDisabled,
                pressed && !submitDisabled && styles.btnPressed,
              ]}
            >
              <Text style={styles.primaryBtnText}>
                {needsConfirmation ? 'Guardar PIN' : 'Desbloquear'}
              </Text>
            </Pressable>
            {!setup && recover && (
              <Pressable
                accessibilityRole="button"
                disabled={auth.pending}
                onPress={() => { clear(); setRecover(false); }}
                style={({ pressed }) => [styles.linkBtn, pressed && styles.btnPressed]}
              >
                <Text style={styles.linkBtnText}>Cancelar</Text>
              </Pressable>
            )}
            {!setup && !recover && biometric?.preferred && (
              <Pressable
                accessibilityRole="button"
                disabled={auth.pending}
                onPress={() => {
                  clear(); setUsePin(false); void auth.authenticate({ kind: 'biometric' });
                }}
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  auth.pending && styles.btnDisabled,
                  pressed && !auth.pending && styles.btnPressed,
                ]}
              >
                <Text style={styles.secondaryBtnText}>Usar biometría</Text>
              </Pressable>
            )}
            {!setup && !recover && credentials.password && (
              <Pressable
                accessibilityRole="button"
                disabled={auth.pending}
                onPress={() => { clear(); setRecover(true); }}
                style={({ pressed }) => [styles.linkBtn, pressed && styles.btnPressed]}
              >
                <Text style={styles.linkBtnText}>Olvidé mi PIN</Text>
              </Pressable>
            )}
          </>
        )}
        {auth.pending && credentials && <ActivityIndicator color={colors.primary} />}
        {auth.message !== '' && (
          <View style={styles.errorBox}>
            <Text accessibilityLiveRegion="polite" style={styles.errorText}>{auth.message}</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { flexGrow: 1, justifyContent: 'center', padding: spacing.xl, gap: spacing.base },
  headerBlock: { alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xs },
  lockBadge: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: 'rgba(14, 163, 113, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(14, 163, 113, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { ...typography.titleLarge, color: colors.ink, textAlign: 'center' },
  subtitle: { ...typography.bodyMedium, color: colors.ink2, textAlign: 'center' },
  input: {
    color: colors.ink,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
    borderRadius: radius.md,
    minHeight: 50,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  optionLabel: { ...typography.bodyMedium, color: colors.ink },
  primaryBtn: {
    height: 50,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { ...typography.labelLarge, color: '#0D0D0F', fontWeight: '700' },
  secondaryBtn: {
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { ...typography.labelLarge, color: colors.ink },
  linkBtn: {
    paddingVertical: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkBtnText: { ...typography.bodyMedium, color: colors.ink2 },
  btnDisabled: { opacity: 0.45 },
  btnPressed: { opacity: 0.85 },
  errorBox: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  errorText: { ...typography.bodySmall, color: colors.danger, textAlign: 'center' },
});
