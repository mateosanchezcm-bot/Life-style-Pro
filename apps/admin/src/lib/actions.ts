'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { MODULE_KEYS } from '@lsp/shared';
import { roleAssignmentSchema, signInSchema } from '@lsp/validation';
import { requireOwner } from '@/lib/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function signInAction(formData: FormData) {
  const parsed = signInSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  });
  if (!parsed.success) redirect('/login?error=Revisa%20el%20correo%20y%20la%20contrase%C3%B1a');

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) redirect('/login?error=No%20se%20pudo%20iniciar%20sesi%C3%B3n');
  redirect('/dashboard');
}

export async function signOutAction() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect('/login');
}

export async function updateModuleAction(formData: FormData) {
  const { supabase } = await requireOwner();
  const key = String(formData.get('key') ?? '');
  const isEnabled = formData.get('isEnabled') === 'true';
  if (!MODULE_KEYS.includes(key as (typeof MODULE_KEYS)[number]))
    throw new Error('Módulo inválido.');
  const { error } = await supabase.from('modules').update({ is_enabled: isEnabled }).eq('key', key);
  if (error) throw new Error(`No se pudo actualizar el módulo: ${error.message}`);
  revalidatePath('/modules');
}

export async function updateFeatureFlagAction(formData: FormData) {
  const { supabase } = await requireOwner();
  const key = String(formData.get('key') ?? '');
  const isEnabled = formData.get('isEnabled') === 'true';
  if (!/^[a-z0-9._-]{2,100}$/.test(key)) throw new Error('Flag inválido.');
  const { error } = await supabase
    .from('feature_flags')
    .update({ is_enabled: isEnabled })
    .eq('key', key);
  if (error) throw new Error(`No se pudo actualizar el flag: ${error.message}`);
  revalidatePath('/modules');
}

export async function updateUserRoleAction(formData: FormData) {
  const { supabase } = await requireOwner();
  const parsed = roleAssignmentSchema.safeParse({
    userId: formData.get('userId'),
    role: formData.get('role'),
  });
  if (!parsed.success) throw new Error('La asignación de rol no es válida.');
  const { error } = await supabase.rpc('owner_set_user_role', {
    target_user: parsed.data.userId,
    new_role: parsed.data.role,
  });
  if (error) throw new Error(`No se pudo actualizar el rol: ${error.message}`);
  revalidatePath('/users');
  revalidatePath('/audit');
}

export async function updatePlanAction(formData: FormData) {
  const { supabase } = await requireOwner();
  const planId = String(formData.get('planId') ?? '');
  const name = String(formData.get('name') ?? '').trim();
  const fitnessAiRequestsPerHour = Number(formData.get('fitnessAiRequestsPerHour'));
  if (!/^[0-9a-f-]{36}$/i.test(planId) || name.length < 2 || name.length > 80) {
    throw new Error('Los datos del plan no son válidos.');
  }
  if (
    !Number.isInteger(fitnessAiRequestsPerHour) ||
    fitnessAiRequestsPerHour < 0 ||
    fitnessAiRequestsPerHour > 120
  ) {
    throw new Error('El límite del coach debe ser un entero entre 0 y 120.');
  }
  const entitlements: Record<string, boolean | number> = Object.fromEntries(
    MODULE_KEYS.map((key) => [key, formData.get(key) === 'on']),
  );
  entitlements.fitness_ai_requests_per_hour = fitnessAiRequestsPerHour;
  const { error } = await supabase.rpc('owner_update_plan', {
    plan_to_update: planId,
    new_name: name,
    new_is_active: formData.get('isActive') === 'on',
    new_entitlements: entitlements,
  });
  if (error) throw new Error(`No se pudo actualizar el plan: ${error.message}`);
  revalidatePath('/plans');
  revalidatePath('/users');
  revalidatePath('/audit');
}
