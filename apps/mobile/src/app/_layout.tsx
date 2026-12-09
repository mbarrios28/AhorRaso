import React, { lazy, Suspense, useEffect, useState } from 'react';
import { View, ActivityIndicator, Button, StyleSheet, Text } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useAppFonts, colors } from '@/core/theme';
import { initDatabase } from '@/core/db';
import { canRenderFinancialRoutes } from '@/features/security/data/session';
import { useQuickVoiceShortcut } from '@/features/transactions/ui/useQuickVoiceShortcut';
import { AccessScreen } from '@/features/security/ui/AccessScreen';
import { SecurityProvider, useAuthSession } from '@/features/security/ui/AuthSession';

const QuickVoiceEntry = lazy(async () => {
  const { QuickVoiceEntry } = await import('@/features/transactions/ui/QuickVoiceEntry');
  return { default: QuickVoiceEntry };
});

export default function RootLayout() {
  const auth = useAuthSession();
  const shortcut = useQuickVoiceShortcut(auth.setRestrictedInteraction);
  const { fontsLoaded, fontError } = useAppFonts();
  const [database, setDatabase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [forceReady, setForceReady] = useState(false);

  console.log('ROOT', { foreground: auth.foreground, state: auth.state });

  function initializeDatabase() {
    try {
      initDatabase();
      setDatabase('ready');
    } catch {
      setDatabase('error');
    }
  }

  useEffect(() => {
    // Timeout de seguridad: Si las fuentes tardan, continuar con fuentes del sistema tras 1.2s
    const timer = setTimeout(() => {
      setForceReady(true);
    }, 1200);

    // initDatabase() es síncrono; se difiere el setState al microtask para
    // no renderizar en cascada desde el cuerpo del efecto (regla
    // react-hooks/set-state-in-effect) manteniendo la misma conducta.
    queueMicrotask(initializeDatabase);

    return () => clearTimeout(timer);
  }, []);

  if (database === 'error') {
    return (
      <View style={styles.loadingContainer}>
        <Text style={{ color: colors.ink }}>No se pudo abrir la base de datos local.</Text>
        <Button title="Reintentar" onPress={initializeDatabase} />
      </View>
    );
  }

  if ((!forceReady && !fontsLoaded && !fontError) || database === 'loading') {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <StatusBar style="light" />
      </View>
    );
  }

  if (shortcut.open) {
    return (
      <Suspense fallback={<View style={styles.loadingContainer}><ActivityIndicator color={colors.primary} /></View>}>
        <StatusBar style="light" />
        <QuickVoiceEntry foreground={auth.foreground} onClose={shortcut.close} />
      </Suspense>
    );
  }

  if (!canRenderFinancialRoutes(auth.state, true)) {
    return <><StatusBar style="light" /><AccessScreen auth={auth} /></>;
  }

  return (
    <SecurityProvider value={auth.security}>
      <View style={styles.navigator} onLayout={auth.financeLayout}
        onTouchStart={auth.security.activity} onTouchMove={auth.security.activity}>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.bg },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="new-expense"
            options={{
              presentation: 'modal',
              headerShown: false,
              animation: 'slide_from_bottom',
            }}
          />
          <Stack.Screen
            name="new-income"
            options={{
              presentation: 'modal',
              headerShown: false,
              animation: 'slide_from_bottom',
            }}
          />
          <Stack.Screen
            name="categories"
            options={{ animation: 'slide_from_right' }}
          />
          <Stack.Screen
            name="analytics"
            options={{ animation: 'slide_from_right' }}
          />
          <Stack.Screen
            name="debts"
            options={{ animation: 'slide_from_right' }}
          />
          <Stack.Screen
            name="achievements"
            options={{ animation: 'slide_from_right' }}
          />
          <Stack.Screen
            name="merchant-report"
            options={{ animation: 'slide_from_right' }}
          />
          <Stack.Screen
            name="education"
            options={{ animation: 'slide_from_right' }}
          />
        </Stack>
        {!auth.foreground && !shortcut.open && (
          <View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]}
          />
        )}
      </View>
    </SecurityProvider>
  );
}

const styles = StyleSheet.create({
  navigator: { flex: 1, backgroundColor: colors.bg },
  loadingContainer: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});