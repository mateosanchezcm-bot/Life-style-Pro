'use server';

import { redirect } from 'next/navigation';
import { emailSchema } from '@lsp/validation';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function resetPasswordAction(formData: FormData) {
  const email = emailSchema.safeParse(formData.get('email'));
  if (!email.success) redirect('/forgot-password?sent=1');
  const supabase = await createSupabaseServerClient();
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
  await supabase.auth.resetPasswordForEmail(email.data, { redirectTo: `${origin}/auth/callback` });
  redirect('/forgot-password?sent=1');
}
