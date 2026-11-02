import { useState } from 'react';
import { Link, useRouter } from 'expo-router';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { signInSchema } from '@lsp/validation';
import { supabase } from '@/lib/supabase';
import { AuthFrame } from '@/components/AuthFrame';
import { GoogleAuthButton } from '@/components/GoogleAuthButton';
import { signInWithGoogle } from '@/auth/googleOAuth';
import { theme } from '@/theme';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError('');
    const parsed = signInSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError('Revisa el correo y la contraseña.');
      return;
    }
    setBusy(true);
    const { error: authError } = await supabase.auth.signInWithPassword(parsed.data);
    setBusy(false);
    if (authError) {
      setError('No pudimos iniciar sesión. Comprueba tus datos e inténtalo otra vez.');
      return;
    }
    router.replace('/home');
  }

  return (
    <AuthFrame
      eyebrow="TU ESPACIO PERSONAL"
      title="Qué bueno verte"
      subtitle="Un paso pequeño también cuenta. Ingresa a tu espacio."
    >
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.form}>
          <Text style={styles.label}>Correo electrónico</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            placeholder="tu@correo.com"
            placeholderTextColor="#9DAAA2"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            accessibilityLabel="Correo electrónico"
          />
          <View style={styles.passwordHeading}>
            <Text style={styles.label}>Contraseña</Text>
            <Link href="/forgot-password" style={styles.link}>
              ¿La olvidaste?
            </Link>
          </View>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            placeholder="Tu contraseña"
            placeholderTextColor="#9DAAA2"
            secureTextEntry
            autoComplete="password"
            accessibilityLabel="Contraseña"
          />
          {error ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          ) : null}
          <TouchableOpacity
            accessibilityRole="button"
            disabled={busy}
            style={[styles.button, busy && styles.disabled]}
            onPress={submit}
          >
            <Text style={styles.buttonText}>
              {busy ? 'Ingresando…' : 'Iniciar sesión'} <Text>→</Text>
            </Text>
          </TouchableOpacity>
          <GoogleAuthButton
            busy={busy}
            onPress={() => {
              setError('');
              setBusy(true);
              void signInWithGoogle()
                .catch(() =>
                  setError(
                    'No se pudo conectar con Google. Verifica que esté habilitado en Supabase.',
                  ),
                )
                .finally(() => setBusy(false));
            }}
          />
          <View style={styles.footer}>
            <Text style={styles.footerText}>¿Primera vez por aquí?</Text>
            <Link href="/register" style={styles.link}>
              Crea tu cuenta
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  form: { gap: 9 },
  label: { marginTop: 10, color: theme.colors.ink, fontSize: 13, fontWeight: '700' },
  input: {
    height: 52,
    paddingHorizontal: 15,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 15,
    backgroundColor: '#FBFCFA',
    color: theme.colors.ink,
    fontSize: 15,
  },
  passwordHeading: {
    marginTop: 7,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  link: { color: theme.colors.primary, fontSize: 13, fontWeight: '700' },
  button: {
    height: 53,
    marginTop: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: theme.colors.primary,
  },
  buttonText: { color: 'white', fontSize: 15, fontWeight: '700' },
  disabled: { opacity: 0.65 },
  error: { marginTop: 7, color: theme.colors.danger, fontSize: 13 },
  footer: { marginTop: 20, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  footerText: { color: theme.colors.muted, fontSize: 13 },
});
