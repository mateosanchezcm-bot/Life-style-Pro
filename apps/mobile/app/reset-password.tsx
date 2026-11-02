import { useState } from 'react';
import { useRouter } from 'expo-router';
import { StyleSheet, Text, TextInput, TouchableOpacity } from 'react-native';
import { passwordSchema } from '@lsp/validation';
import { supabase } from '@/lib/supabase';
import { AuthFrame } from '@/components/AuthFrame';
import { theme } from '@/theme';

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit() {
    setError('');
    const parsed = passwordSchema.safeParse(password);
    if (!parsed.success) {
      setError('La contraseña debe tener al menos 10 caracteres.');
      return;
    }
    setBusy(true);
    const { error: updateError } = await supabase.auth.updateUser({ password: parsed.data });
    setBusy(false);
    if (updateError) {
      setError('El enlace expiró o ya fue usado. Solicita otro enlace.');
      return;
    }
    router.replace('/home');
  }
  return (
    <AuthFrame
      eyebrow="NUEVA CONTRASEÑA"
      title="Elige una nueva clave"
      subtitle="Usa al menos 10 caracteres para mantener tu cuenta protegida."
    >
      <TextInput
        style={styles.input}
        value={password}
        onChangeText={setPassword}
        placeholder="Nueva contraseña"
        placeholderTextColor="#9DAAA2"
        secureTextEntry
        autoComplete="new-password"
        accessibilityLabel="Nueva contraseña"
      />
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      <TouchableOpacity
        accessibilityRole="button"
        disabled={busy}
        style={styles.button}
        onPress={submit}
      >
        <Text style={styles.buttonText}>{busy ? 'Guardando…' : 'Guardar contraseña'}</Text>
      </TouchableOpacity>
    </AuthFrame>
  );
}
const styles = StyleSheet.create({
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
  error: { marginTop: 9, color: theme.colors.danger, fontSize: 12 },
});
