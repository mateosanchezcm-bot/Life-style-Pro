import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function requireAdmin() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: roles, error } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', user.id);
  if (error) throw new Error(`No se pudo comprobar el rol: ${error.message}`);

  const role = roles?.some((entry) => entry.role === 'owner')
    ? 'owner'
    : roles?.some((entry) => entry.role === 'admin')
      ? 'admin'
      : null;
  if (!role) redirect('/unauthorized');
  return { supabase, user, role } as const;
}

export async function requireOwner() {
  const context = await requireAdmin();
  if (context.role !== 'owner') redirect('/unauthorized');
  return context;
}
