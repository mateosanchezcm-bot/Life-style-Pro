import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { PropsWithChildren } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '@/theme';

export function AuthFrame({
  eyebrow,
  title,
  subtitle,
  children,
}: PropsWithChildren<{ eyebrow: string; title: string; subtitle: string }>) {
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
        <View style={styles.topline}>
          <View style={styles.mark}>
            <Text style={styles.markText}>L</Text>
          </View>
          <Text style={styles.brand}>
            LIFE STYLE <Text style={styles.brandPro}>PRO</Text>
          </Text>
        </View>
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>{eyebrow}</Text>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>
        <View style={styles.card}>{children}</View>
        <Text style={styles.privacy}>Tu información personal se mantiene protegida.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.canvas },
  scroll: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 28 },
  topline: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 39 },
  mark: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: theme.colors.primary,
  },
  markText: { color: 'white', fontSize: 18, fontWeight: '800' },
  brand: { color: theme.colors.ink, fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  brandPro: { color: theme.colors.primary },
  hero: { marginBottom: 23 },
  eyebrow: {
    marginBottom: 8,
    color: theme.colors.primary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  title: { color: theme.colors.ink, fontSize: 31, fontWeight: '800', letterSpacing: -1.2 },
  subtitle: {
    maxWidth: 310,
    marginTop: 8,
    color: theme.colors.muted,
    fontSize: 14,
    lineHeight: 21,
  },
  card: {
    padding: 20,
    borderWidth: 1,
    borderColor: '#E7ECE6',
    borderRadius: 23,
    backgroundColor: theme.colors.surface,
    shadowColor: '#244333',
    shadowOpacity: 0.05,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 9 },
    elevation: 2,
  },
  privacy: { marginTop: 20, color: '#89958D', fontSize: 11, textAlign: 'center' },
});
