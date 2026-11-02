import { Link } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { theme } from '@/theme';

type Props = {
  title: string;
  subtitle: string;
  glyph: string;
  color: string;
  href: '/finance' | '/fitness' | '/nutrition' | '/habits';
  tag?: string;
};

export function ModuleCard({ title, subtitle, glyph, color, href, tag = 'PRÓXIMAMENTE' }: Props) {
  return (
    <Link href={href} style={styles.link} accessibilityRole="button">
      <View style={[styles.icon, { backgroundColor: color }]}>
        <Text style={styles.glyph}>{glyph}</Text>
      </View>
      <View style={styles.copy}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>
      <View style={styles.trailing}>
        <Text style={styles.tag}>{tag}</Text>
        <Text style={styles.arrow}>›</Text>
      </View>
    </Link>
  );
}

const styles = StyleSheet.create({
  link: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 18,
    backgroundColor: theme.colors.surface,
  },
  icon: { width: 43, height: 43, alignItems: 'center', justifyContent: 'center', borderRadius: 15 },
  glyph: { color: theme.colors.primary, fontSize: 20, fontWeight: '700' },
  copy: { flex: 1 },
  title: { color: theme.colors.ink, fontSize: 13, fontWeight: '800' },
  subtitle: {
    maxWidth: 190,
    marginTop: 3,
    color: theme.colors.muted,
    fontSize: 10,
    lineHeight: 14,
  },
  trailing: { alignItems: 'flex-end', gap: 3 },
  tag: { color: '#87948B', fontSize: 8, fontWeight: '800', letterSpacing: 0.6 },
  arrow: { color: theme.colors.primary, fontSize: 23, lineHeight: 24 },
});
