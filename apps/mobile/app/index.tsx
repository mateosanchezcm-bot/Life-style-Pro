import { Redirect } from 'expo-router';
import { useAuth } from '@/auth/AuthProvider';
import { LoadingScreen } from '@/components/LoadingScreen';

export default function IndexPage() {
  const { session, loading } = useAuth();
  if (loading) return <LoadingScreen label="Preparando tu espacio" />;
  return <Redirect href={session ? '/home' : '/login'} />;
}
