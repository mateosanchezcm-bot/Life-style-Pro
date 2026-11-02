import { Pressable, Text, View } from 'react-native';
import { theme } from '@/theme';

export function GoogleAuthButton({ busy, onPress }: { busy: boolean; onPress: () => void }) {
  return (
    <View style={{ gap: 12, marginTop: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1, height: 1, backgroundColor: theme.colors.line }} />
        <Text style={{ color: theme.colors.muted, fontSize: 11 }}>o continúa con</Text>
        <View style={{ flex: 1, height: 1, backgroundColor: theme.colors.line }} />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Continuar con Google"
        disabled={busy}
        onPress={onPress}
        style={{
          minHeight: 50,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          borderWidth: 1,
          borderColor: theme.colors.line,
          borderRadius: 14,
          backgroundColor: '#FFFFFF',
          opacity: busy ? 0.65 : 1,
        }}
      >
        <Text style={{ color: '#4285F4', fontSize: 18, fontWeight: '800' }}>G</Text>
        <Text style={{ color: theme.colors.ink, fontSize: 13, fontWeight: '700' }}>
          {busy ? 'Conectando…' : 'Continuar con Google'}
        </Text>
      </Pressable>
    </View>
  );
}
