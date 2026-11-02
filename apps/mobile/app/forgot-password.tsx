import { useState } from 'react';
import { Link } from 'expo-router';
import { StyleSheet, Text, TextInput, TouchableOpacity } from 'react-native';
import * as Linking from 'expo-linking';
import { emailSchema } from '@lsp/validation';
import { supabase } from '@/lib/supabase';
import { AuthFrame } from '@/components/AuthFrame';
import { theme } from '@/theme';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit() {
    setError('');
    setNotice('');
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setError('Escribe un correo válido.');
      return;
    }
    setBusy(true);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(parsed.data, {
      redirectTo: Linking.createURL('auth/callback'),
    });
    setBusy(false);
    if (resetError) {
      setError('No se pudo enviar el enlace. Inténtalo más tarde.');
      return;
    }
    setNotice('Si el correo está registrado, recibirás un enlace para recuperar el acceso.');
  }
  return (
    <AuthFrame
      eyebrow="RECUPERAR ACCESO"
      title="Volvamos a entrar"
      subtitle="Te enviaremos un enlace seguro para restablecer tu contraseña."
    >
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
        style={styles.button}
        onPress={submit}
      >
        <Text style={styles.buttonText}>{busy ? 'Enviando…' : 'Enviar enlace'}</Text>
      </TouchableOpacity>
      <Link href="/login" style={styles.link}>
        Volver al inicio de sesión
      </Link>
    </AuthFrame>
  );
}
const styles = StyleSheet.create({
  label: {
    marginTop: 8,
    marginBottom: 8,
    color: theme.colors.ink,
    fontSize: 13,
    fontWeight: '700',
  },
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
  button: {
    height: 52,
    marginTop: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
    backgroundColor: theme.colors.primary,
  },
  buttonText: { color: 'white', fontSize: 15, fontWeight: '700' },
  link: {
    marginTop: 19,
    color: theme.colors.primary,
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  error: { marginTop: 9, color: theme.colors.danger, fontSize: 12 },
  notice: { marginTop: 9, color: theme.colors.primary, fontSize: 12 },
});
