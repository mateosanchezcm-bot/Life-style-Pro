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
import * as Linking from 'expo-linking';
import { signUpSchema } from '@lsp/validation';
import { supabase } from '@/lib/supabase';
import { AuthFrame } from '@/components/AuthFrame';
import { GoogleAuthButton } from '@/components/GoogleAuthButton';
import { signInWithGoogle } from '@/auth/googleOAuth';
import { theme } from '@/theme';

export default function RegisterPage() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError('');
    setNotice('');
    const parsed = signUpSchema.safeParse({ displayName, email, password });
    if (!parsed.success) {
      setError('Usa un nombre, un correo válido y una contraseña de al menos 10 caracteres.');
      return;
    }
    setBusy(true);
    const { data, error: authError } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        data: { display_name: parsed.data.displayName },
        emailRedirectTo: Linking.createURL('auth/callback'),
      },
    });
    setBusy(false);
    if (authError) {
      setError('No pudimos crear la cuenta. Inténtalo nuevamente.');
      return;
    }
    if (data.session) router.replace('/home');
    else setNotice('Te enviamos un enlace para confirmar tu correo antes de ingresar.');
  }

  return (
    <AuthFrame
      eyebrow="UN COMIENZO TRANQUILO"
      title="Crea tu espacio"
      subtitle="Tus planes y tu progreso, a tu manera."
    >
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.form}>
          <Text style={styles.label}>¿Cómo te llamas?</Text>
          <TextInput
            style={styles.input}
            value={displayName}
            onChangeText={setDisplayName}
            placeholder="Tu nombre"
            placeholderTextColor="#9DAAA2"
            autoComplete="name"
            maxLength={80}
          />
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
          />
          <Text style={styles.label}>Contraseña</Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            placeholder="Al menos 10 caracteres"
            placeholderTextColor="#9DAAA2"
            secureTextEntry
            autoComplete="new-password"
          />
          {error ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          ) : null}
          {notice ? (
            <Text accessibilityLiveRegion="polite" style={styles.notice}>
              {notice}
            </Text>
          ) : null}
          <TouchableOpacity
            accessibilityRole="button"
            disabled={busy}
            style={[styles.button, busy && styles.disabled]}
            onPress={submit}
          >
            <Text style={styles.buttonText}>{busy ? 'Creando cuenta…' : 'Crear cuenta'}</Text>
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
            <Text style={styles.footerText}>¿Ya tienes cuenta?</Text>
            <Link href="/login" style={styles.link}>
              Inicia sesión
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  form: { gap: 7 },
  label: { marginTop: 7, color: theme.colors.ink, fontSize: 13, fontWeight: '700' },
  input: {
    height: 49,
    paddingHorizontal: 15,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 14,
    backgroundColor: '#FBFCFA',
    color: theme.colors.ink,
    fontSize: 14,
  },
  button: {
    height: 52,
    marginTop: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
    backgroundColor: theme.colors.primary,
  },
  buttonText: { color: 'white', fontSize: 15, fontWeight: '700' },
  disabled: { opacity: 0.65 },
  error: { marginTop: 7, color: theme.colors.danger, fontSize: 12 },
  notice: { marginTop: 7, color: theme.colors.primary, fontSize: 12 },
  footer: { marginTop: 16, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  footerText: { color: theme.colors.muted, fontSize: 13 },
  link: { color: theme.colors.primary, fontSize: 13, fontWeight: '700' },
});
