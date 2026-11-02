import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { theme } from '@/theme';

export function LoadingScreen({ label }: { label: string }) {
  return (
    <View style={styles.screen}>
      <View style={styles.mark}>
        <Text style={styles.markText}>L</Text>
      </View>
      <ActivityIndicator color={theme.colors.primary} style={styles.spinner} />
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.canvas,
  },
  mark: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: theme.colors.primary,
  },
  markText: { color: 'white', fontSize: 25, fontWeight: '800' },
  spinner: { marginTop: 22 },
  label: { marginTop: 10, color: theme.colors.muted, fontSize: 13 },
});
