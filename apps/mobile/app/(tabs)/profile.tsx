import { useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuth } from '@/auth/AuthProvider';
import { supabase } from '@/lib/supabase';
import { theme } from '@/theme';

export default function ProfilePage() {
  const { session } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const name =
    session?.user.user_metadata?.display_name ?? session?.user.email?.split('@')[0] ?? 'Usuario';
  async function signOut() {
    setBusy(true);
    const { error: signOutError } = await supabase.auth.signOut();
    setBusy(false);
    if (signOutError) {
      setError('No se pudo cerrar la sesión. Inténtalo nuevamente.');
      return;
    }
    router.replace('/login');
  }
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.content}>
        <Text style={styles.eyebrow}>TU CUENTA</Text>
        <Text style={styles.title}>Perfil</Text>
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{name.slice(0, 1).toUpperCase()}</Text>
          </View>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.email}>{session?.user.email}</Text>
          <View style={styles.locale}>
            <MaterialCommunityIcons
              name="map-marker-outline"
              size={15}
              color={theme.colors.primary}
            />
            <Text style={styles.localeText}>Perú · Español · PEN</Text>
          </View>
        </View>
        <View style={styles.privacyCard}>
          <MaterialCommunityIcons
            name="shield-lock-outline"
            size={19}
            color={theme.colors.primary}
          />
          <View style={styles.privacyCopy}>
            <Text style={styles.privacyTitle}>Tu información, protegida</Text>
            <Text style={styles.privacyText}>
              El acceso a tu perfil está aislado y ligado a tu sesión.
            </Text>
          </View>
        </View>
        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
        <TouchableOpacity
          accessibilityRole="button"
          disabled={busy}
          style={styles.signout}
          onPress={signOut}
        >
          {busy ? (
            <ActivityIndicator color={theme.colors.danger} />
          ) : (
            <>
              <MaterialCommunityIcons name="logout" size={18} color={theme.colors.danger} />
              <Text style={styles.signoutText}>Cerrar sesión</Text>
            </>
          )}
        </TouchableOpacity>
        <Text style={styles.version}>LIFE STYLE PRO · FASE 1</Text>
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
  profileCard: {
    alignItems: 'center',
    marginTop: 25,
    padding: 23,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 21,
    backgroundColor: 'white',
  },
  avatar: {
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 23,
    backgroundColor: theme.colors.primarySoft,
  },
  avatarText: { color: theme.colors.primary, fontSize: 26, fontWeight: '800' },
  name: { marginTop: 13, color: theme.colors.ink, fontSize: 18, fontWeight: '800' },
  email: { marginTop: 3, color: theme.colors.muted, fontSize: 12 },
  locale: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 15,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 99,
    backgroundColor: '#F1F6F0',
  },
  localeText: { color: '#68806F', fontSize: 10, fontWeight: '700' },
  privacyCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    marginTop: 13,
    padding: 15,
    borderRadius: 16,
    backgroundColor: '#EBF3EA',
  },
  privacyCopy: { flex: 1 },
  privacyTitle: { color: theme.colors.ink, fontSize: 12, fontWeight: '800' },
  privacyText: { marginTop: 3, color: '#6C7B70', fontSize: 10, lineHeight: 15 },
  signout: {
    height: 49,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 27,
    borderWidth: 1,
    borderColor: '#F0D9D6',
    borderRadius: 14,
    backgroundColor: '#FFFDFC',
  },
  signoutText: { color: theme.colors.danger, fontSize: 13, fontWeight: '700' },
  error: { marginTop: 12, color: theme.colors.danger, fontSize: 12, textAlign: 'center' },
  version: {
    marginTop: 22,
    color: '#99A39C',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1,
    textAlign: 'center',
  },
});
