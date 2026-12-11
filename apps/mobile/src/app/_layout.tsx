import React, { lazy, Suspense, useEffect, useState } from 'react';
import { View, ActivityIndicator, Button, StyleSheet, Text } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useAppFonts, colors } from '@/core/theme';
import { initDatabase, sqliteDb } from '@/core/db';
import { DEV_USER_ID } from '@/core/dev/constants';
import { canRenderFinancialRoutes } from '@/features/security/data/session';
import { useQuickVoiceShortcut } from '@/features/transactions/ui/useQuickVoiceShortcut';
import { AccessScreen } from '@/features/security/ui/AccessScreen';
import { SecurityProvider, useAuthSession } from '@/features/security/ui/AuthSession';
import { WelcomeScreen } from '@/features/onboarding/ui/WelcomeScreen';
import { RegisterScreen } from '@/features/onboarding/ui/RegisterScreen';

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
  const [onboardingStep, setOnboardingStep] = useState<'checking' | 'welcome' | 'register' | 'done'>('checking');

  function initializeDatabase() {
    try {
      initDatabase();
      const row = sqliteDb.getFirstSync<{ onboarding_done: number }>(
        'SELECT onboarding_done FROM profile WHERE id = ?',
        [DEV_USER_ID]
      );
      setOnboardingStep(row?.onboarding_done === 1 ? 'done' : 'welcome');
      setDatabase('ready');
    } catch {
      setDatabase('error');
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      setForceReady(true);
    }, 1200);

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

  if ((!forceReady && !fontsLoaded && !fontError) || database === 'loading' || onboardingStep === 'checking') {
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

  if (onboardingStep === 'welcome') {
    return (
      <>
        <StatusBar style="light" />
        <WelcomeScreen onStart={() => setOnboardingStep('register')} />
      </>
    );
  }

  if (onboardingStep === 'register') {
    return (
      <>
        <StatusBar style="light" />
        <RegisterScreen
          auth={auth}
          onBack={() => setOnboardingStep('welcome')}
          onCompleted={() => setOnboardingStep('done')}
        />
      </>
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
