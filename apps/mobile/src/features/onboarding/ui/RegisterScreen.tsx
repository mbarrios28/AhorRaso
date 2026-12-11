import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, Switch, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { sqliteDb } from '@/core/db';
import { DEV_USER_ID } from '@/core/dev/constants';
import { Icon } from '@/core/ui';
import { biometricService } from '@/features/security/data/biometric.service';
import type { useAuthSession } from '@/features/security/ui/AuthSession';

export function RegisterScreen({
  auth,
  onBack,
  onCompleted,
}: {
  auth: ReturnType<typeof useAuthSession>;
  onBack: () => void;
  onCompleted: () => void;
}) {
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [showConfirmPin, setShowConfirmPin] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [enableBiometrics, setEnableBiometrics] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const pinsMatch = pin.length === 6 && confirmPin.length === 6 && pin === confirmPin;

  useEffect(() => {
    let active = true;
    void biometricService.isUsable().then((usable) => {
      if (active) setBiometricAvailable(usable);
    });
    return () => { active = false; };
  }, []);

  const handleDigits = (text: string, setter: (v: string) => void) => {
    setter(text.replace(/\D/g, '').slice(0, 6));
    if (localError) setLocalError(null);
  };

  const handleSubmit = async () => {
    if (!username.trim()) {
      setLocalError('Ingresa tu nombre de usuario');
      return;
    }
    if (!/^\d{6}$/.test(pin)) {
      setLocalError('El PIN debe tener exactamente 6 dígitos numéricos');
      return;
    }
    if (pin !== confirmPin) {
      setLocalError('Los PIN no coinciden');
      return;
    }

    try {
      const now = new Date().toISOString();
      sqliteDb.runSync(
        `UPDATE profile SET display_name = ?, onboarding_done = 1, client_updated_at = ? WHERE id = ?`,
        [username.trim(), now, DEV_USER_ID]
      );

      const credentials = 'credentials' in auth.state ? auth.state.credentials : null;
      if (credentials?.pin) {
        onCompleted();
        return;
      }

      await auth.authenticate({
        kind: 'setup',
        pin,
        confirmation: confirmPin,
        password: '',
        enableBiometrics: biometricAvailable && enableBiometrics,
      });
      onCompleted();
    } catch (e) {
      console.error('Error en registro:', e);
      setLocalError('No se pudo completar el registro');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Pressable onPress={onBack} style={styles.backBtn}>
          <Icon name="ArrowLeft" size={22} color="#bccac0" />
        </Pressable>
        <Text style={styles.headerTitle}>AhorRaso</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.titleBlock}>
          <Text style={styles.title}>Crear tu cuenta</Text>
          <Text style={styles.subtitle}>Configura tu acceso personal de forma segura.</Text>
        </View>

        <View style={styles.form}>
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Nombre de usuario</Text>
            <View style={styles.inputWrapper}>
              <Icon name="User" size={20} color="#bccac0" />
              <TextInput
                value={username}
                onChangeText={(t) => {
                  setUsername(t);
                  if (localError) setLocalError(null);
                }}
                placeholder="Ej. Mauro"
                placeholderTextColor="#87948b"
                style={styles.input}
                autoCapitalize="words"
                editable={!auth.pending}
              />
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>PIN de acceso (6 dígitos)</Text>
            <View style={styles.inputWrapper}>
              <Icon name="Lock" size={20} color="#bccac0" />
              <TextInput
                value={pin}
                onChangeText={(t) => handleDigits(t, setPin)}
                placeholder="••••••"
                placeholderTextColor="#87948b"
                keyboardType="number-pad"
                maxLength={6}
                secureTextEntry={!showPin}
                style={[styles.input, styles.pinTracking]}
                editable={!auth.pending}
              />
              <Pressable onPress={() => setShowPin(!showPin)} style={styles.eyeBtn}>
                <Icon name={showPin ? 'EyeOff' : 'Eye'} size={20} color="#bccac0" />
              </Pressable>
            </View>
            <Text style={styles.helperText}>6 dígitos numéricos para proteger tus finanzas</Text>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Confirmar PIN</Text>
            <View style={styles.inputWrapper}>
              <Icon name="lock-closed-outline" size={20} color="#bccac0" />
              <TextInput
                value={confirmPin}
                onChangeText={(t) => handleDigits(t, setConfirmPin)}
                placeholder="••••••"
                placeholderTextColor="#87948b"
                keyboardType="number-pad"
                maxLength={6}
                secureTextEntry={!showConfirmPin}
                style={[styles.input, styles.pinTracking]}
                editable={!auth.pending}
              />
              <Pressable onPress={() => setShowConfirmPin(!showConfirmPin)} style={styles.eyeBtn}>
                <Icon name={showConfirmPin ? 'EyeOff' : 'Eye'} size={20} color="#bccac0" />
              </Pressable>
            </View>

            {pinsMatch && (
              <View style={styles.matchRow}>
                <Icon name="CheckCircle2" size={16} color="#68dba9" />
                <Text style={styles.matchText}>Los PIN coinciden</Text>
              </View>
            )}
          </View>

          {biometricAvailable && (
            <View style={styles.bioRow}>
              <Text style={styles.bioLabel}>Activar acceso con huella / biometría</Text>
              <Switch
                value={enableBiometrics}
                onValueChange={setEnableBiometrics}
                disabled={auth.pending}
                trackColor={{ false: '#2a2a2c', true: '#0EA371' }}
              />
            </View>
          )}

          {(localError || auth.message !== '') && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{localError ?? auth.message}</Text>
            </View>
          )}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Pressable
          onPress={() => void handleSubmit()}
          disabled={auth.pending}
          style={({ pressed }) => [styles.submitBtn, (pressed || auth.pending) && { opacity: 0.85 }]}
        >
          {auth.pending ? (
            <ActivityIndicator color="#003825" />
          ) : (
            <Text style={styles.submitText}>Continuar</Text>
          )}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#131315' },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  backBtn: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 20, fontWeight: '600', color: '#e5e1e4' },
  container: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 16 },
  titleBlock: { alignItems: 'center', marginBottom: 28 },
  title: { fontSize: 24, fontWeight: '700', color: '#e5e1e4', marginBottom: 6 },
  subtitle: { fontSize: 14, color: '#bccac0', textAlign: 'center' },
  form: { gap: 20 },
  fieldGroup: { gap: 8 },
  label: { fontSize: 12, color: '#bccac0', fontWeight: '500' },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1b1b1d',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#2a2a2c',
    paddingHorizontal: 14,
    height: 52,
    gap: 10,
  },
  input: { flex: 1, color: '#e5e1e4', fontSize: 15 },
  pinTracking: { letterSpacing: 4 },
  eyeBtn: { padding: 4 },
  helperText: { fontSize: 12, color: '#87948b' },
  matchRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 2 },
  matchText: { fontSize: 12, color: '#68dba9', fontWeight: '500' },
  bioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#1b1b1d',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
  },
  bioLabel: { fontSize: 13, color: '#e5e1e4', flex: 1, marginRight: 8 },
  errorBox: { backgroundColor: 'rgba(255, 180, 171, 0.12)', borderRadius: 12, padding: 12 },
  errorText: { color: '#ffb4ab', fontSize: 13, textAlign: 'center' },
  footer: { paddingHorizontal: 20, paddingBottom: 24, paddingTop: 12 },
  submitBtn: {
    height: 56,
    backgroundColor: '#0EA371',
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: { fontSize: 16, fontWeight: '700', color: '#003825' },
});
