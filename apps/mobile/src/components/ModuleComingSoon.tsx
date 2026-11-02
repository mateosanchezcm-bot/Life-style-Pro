import { MaterialCommunityIcons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '@/theme';

export function ModuleComingSoon({
  eyebrow,
  title,
  icon,
  message,
  detail,
}: {
  eyebrow: string;
  title: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  message: string;
  detail: string;
}) {
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.content}>
        <Text style={styles.eyebrow}>{eyebrow}</Text>
        <Text style={styles.title}>{title}</Text>
        <View style={styles.card}>
          <View style={styles.icon}>
            <MaterialCommunityIcons name={icon} color={theme.colors.primary} size={28} />
          </View>
          <Text style={styles.cardTitle}>Estamos preparando tu espacio</Text>
          <Text style={styles.message}>{message}</Text>
          <View style={styles.rule} />
          <Text style={styles.detail}>{detail}</Text>
          <View style={styles.badge}>
            <View style={styles.dot} />
            <Text style={styles.badgeText}>PRÓXIMAMENTE</Text>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.canvas },
  content: { padding: 22, paddingTop: 20 },
  eyebrow: { color: theme.colors.primary, fontSize: 9, fontWeight: '800', letterSpacing: 1.4 },
  title: {
    marginTop: 5,
    color: theme.colors.ink,
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -1,
  },
  card: {
    alignItems: 'center',
    marginTop: 27,
    padding: 24,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 22,
    backgroundColor: 'white',
  },
  icon: {
    width: 58,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    backgroundColor: theme.colors.primarySoft,
  },
  cardTitle: {
    marginTop: 18,
    color: theme.colors.ink,
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
  },
  message: {
    marginTop: 9,
    color: theme.colors.muted,
    fontSize: 12,
    lineHeight: 19,
    textAlign: 'center',
  },
  rule: { width: '100%', height: 1, marginVertical: 18, backgroundColor: theme.colors.line },
  detail: { color: '#839087', fontSize: 10, lineHeight: 16, textAlign: 'center' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 21,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 99,
    backgroundColor: '#F4F6F3',
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#DBAB58' },
  badgeText: { color: '#7C8A80', fontSize: 9, fontWeight: '800', letterSpacing: 1 },
});
