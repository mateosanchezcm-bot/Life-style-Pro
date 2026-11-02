import { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '@/auth/AuthProvider';
import { LoadingScreen } from '@/components/LoadingScreen';

function RouteGuard() {
  const { session, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    const firstSegment = segments[0];
    const isPublicRoute = [
      'login',
      'register',
      'forgot-password',
      'reset-password',
      'auth',
    ].includes(firstSegment ?? '');
    if (!session && !isPublicRoute) router.replace('/login');
    if (session && ['login', 'register', 'forgot-password'].includes(firstSegment ?? ''))
      router.replace('/home');
  }, [loading, router, segments, session]);

  if (loading) return <LoadingScreen label="Preparando tu espacio" />;
  return <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <RouteGuard />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
