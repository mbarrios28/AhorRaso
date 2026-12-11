import React from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from '@/core/ui';

const heroIllustration = require('../../../../assets/icon2.png');

const BENEFITS = [
  { icon: 'Zap' as const, text: 'Seguimiento de gastos e ingresos' },
  { icon: 'PieChart' as const, text: 'Balance diario y mensual en soles' },
  { icon: 'Lock' as const, text: '100% privado en tu dispositivo' },
];

export function WelcomeScreen({ onStart }: { onStart: () => void }) {
  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.topSection}>
          <View style={styles.brandRow}>
            <View style={styles.brandLeft}>
              <View style={styles.brandBadge}>
                <Icon name="wallet" size={20} color="#002114" />
              </View>
              <Text style={styles.brandTitle}>AhorRaso</Text>
            </View>
            <View style={styles.currencyPill}>
              <Text style={styles.currencyText}>🇵🇪 Soles (PEN)</Text>
            </View>
          </View>

          <View style={styles.heroWrapper}>
            <Image source={heroIllustration} style={styles.heroImage} resizeMode="contain" />
          </View>
        </View>

        <View style={styles.bottomSection}>
          <View>
            <Text style={styles.headline}>¡Bienvenido a AhorRaso!</Text>
            <Text style={styles.subtitle}>
              Registra y controla tus ingresos y gastos diarios en soles de forma simple, privada y sin complicaciones.
            </Text>

            <View style={styles.benefitsList}>
              {BENEFITS.map((item, idx) => (
                <View key={idx} style={styles.benefitCard}>
                  <Icon name={item.icon} size={22} color="#68dba9" />
                  <Text style={styles.benefitText}>{item.text}</Text>
                </View>
              ))}
            </View>
          </View>

          <Pressable
            onPress={onStart}
            style={({ pressed }) => [styles.ctaButton, pressed && { opacity: 0.9 }]}
          >
            <Text style={styles.ctaText}>Comenzar →</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#131315' },
  scrollContent: { flexGrow: 1, justifyContent: 'space-between' },
  topSection: {
    backgroundColor: '#1b1b1d',
    paddingTop: 20,
    paddingBottom: 28,
    paddingHorizontal: 20,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  brandLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#0EA371',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: { fontSize: 20, fontWeight: '700', color: '#e5e1e4' },
  currencyPill: { backgroundColor: '#2a2a2c', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999 },
  currencyText: { fontSize: 11, fontWeight: '600', color: '#bccac0', letterSpacing: 0.5 },
  heroWrapper: { alignItems: 'center', justifyContent: 'center', height: 200 },
  heroImage: { width: '100%', height: '100%' },
  bottomSection: { flex: 1, justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 24, paddingBottom: 28 },
  headline: { fontSize: 30, fontWeight: '700', color: '#e5e1e4', marginBottom: 8, letterSpacing: -0.5 },
  subtitle: { fontSize: 14, lineHeight: 20, color: '#bccac0', marginBottom: 22 },
  benefitsList: { gap: 12 },
  benefitCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#1b1b1d',
  },
  benefitText: { fontSize: 15, fontWeight: '500', color: '#e5e1e4', flex: 1 },
  ctaButton: {
    marginTop: 28,
    height: 56,
    borderRadius: 16,
    backgroundColor: '#0EA371',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: { fontSize: 18, fontWeight: '700', color: '#002114' },
});
