import { useEffect, useRef, useState } from 'react';
import { Pressable, Text } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { LoadingScreen } from '@/components/LoadingScreen';
import { AuthFrame } from '@/components/AuthFrame';
import { supabase } from '@/lib/supabase';
import { theme } from '@/theme';

export default function AuthCallbackPage() {
  const { code, type, error } = useLocalSearchParams<{
    code?: string;
    type?: string;
    error?: string;
  }>();
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const exchangeStarted = useRef(false);
  useEffect(() => {
    if (exchangeStarted.current) return;
    exchangeStarted.current = true;
    let active = true;
    async function exchange() {
      if (error || !code) {
        if (active) setFailed(true);
        return;
      }
      const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
      if (!active) return;
      if (exchangeError) setFailed(true);
      else router.replace(type === 'recovery' ? '/reset-password' : '/home');
    }
    void exchange();
    return () => {
      active = false;
    };
  }, [code, error, router, type]);
  if (failed)
    return (
      <AuthFrame
        eyebrow="INICIO DE SESIÓN"
        title="No pudimos conectar"
        subtitle="Vuelve a intentarlo. Si el acceso con Google aún no está configurado, pide al administrador que lo habilite en Supabase."
      >
        <Pressable
          accessibilityRole="button"
          onPress={() => router.replace('/login')}
          style={{
            minHeight: 48,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 14,
            backgroundColor: theme.colors.primary,
          }}
        >
          <Text style={{ color: 'white', fontWeight: '800' }}>Volver al inicio de sesión</Text>
        </Pressable>
      </AuthFrame>
    );
  return <LoadingScreen label="Verificando enlace seguro" />;
}
