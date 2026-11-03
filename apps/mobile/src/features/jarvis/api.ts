import * as Crypto from 'expo-crypto';
import type { JarvisBriefing, JarvisTaskPriority } from '@lsp/api-contracts';
import { supabase } from '@/lib/supabase';

function fail(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

export async function loadBriefing(): Promise<JarvisBriefing> {
  const { data, error } = await supabase.rpc('jarvis_briefing');
  fail(error);
  return data as JarvisBriefing;
}

export async function createEvent(input: {
  title: string;
  startsAt: Date;
  endsAt: Date;
  location: string;
}): Promise<{ id: string; conflicts: string[] }> {
  const conflicts = await supabase.rpc('jarvis_event_conflicts', {
    p_starts_at: input.startsAt.toISOString(),
    p_ends_at: input.endsAt.toISOString(),
  });
  fail(conflicts.error);
  const { data, error } = await supabase.rpc('jarvis_create_event', {
    p_idempotency_key: Crypto.randomUUID(),
    p_title: input.title,
    p_starts_at: input.startsAt.toISOString(),
    p_ends_at: input.endsAt.toISOString(),
    p_location: input.location,
  });
  fail(error);
  return {
    id: data as string,
    conflicts: ((conflicts.data ?? []) as { title: string }[]).map((row) => row.title),
  };
}

export async function cancelEvent(id: string): Promise<void> {
  fail((await supabase.rpc('jarvis_cancel_event', { p_event_id: id })).error);
}

export async function createTask(input: {
  title: string;
  priority: JarvisTaskPriority;
  dueAt: Date | null;
}): Promise<void> {
  const { error } = await supabase.rpc('jarvis_create_task', {
    p_idempotency_key: Crypto.randomUUID(),
    p_title: input.title,
    p_priority: input.priority,
    p_due_at: input.dueAt?.toISOString() ?? null,
  });
  fail(error);
}

export async function completeTask(id: string): Promise<void> {
  fail((await supabase.rpc('jarvis_set_task_status', { p_task_id: id, p_status: 'done' })).error);
}

export async function createHabit(name: string, targetPerWeek: number): Promise<void> {
  fail(
    (await supabase.rpc('jarvis_create_habit', { p_name: name, p_target_per_week: targetPerWeek }))
      .error,
  );
}

export async function toggleHabit(id: string, done: boolean): Promise<void> {
  fail((await supabase.rpc('jarvis_log_habit', { p_habit_id: id, p_done: done })).error);
}
