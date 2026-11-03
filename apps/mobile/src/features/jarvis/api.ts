import * as Crypto from 'expo-crypto';
import type { JarvisBriefing, JarvisTaskPriority } from '@lsp/api-contracts';
import { supabase } from '@/lib/supabase';
import type { PlanEvent, PlanTask, ReminderPrefs } from './reminderPlan';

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

export type { ReminderPrefs } from './reminderPlan';

/** Local session read; avoids a network round trip and the auth lock. */
async function currentUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error('Sin sesión');
  return id;
}

export async function loadReminderPrefs(): Promise<ReminderPrefs> {
  const userId = await currentUserId();
  const { data, error } = await supabase
    .from('profiles')
    .select('briefing_enabled,briefing_time,event_reminder_minutes')
    .eq('id', userId)
    .single();
  fail(error);
  return {
    briefingEnabled: data!.briefing_enabled as boolean,
    briefingTime: String(data!.briefing_time).slice(0, 5),
    eventReminderMinutes: Number(data!.event_reminder_minutes),
  };
}

export async function saveReminderPrefs(prefs: ReminderPrefs): Promise<void> {
  const userId = await currentUserId();
  const { error } = await supabase
    .from('profiles')
    .update({
      briefing_enabled: prefs.briefingEnabled,
      briefing_time: prefs.briefingTime,
      event_reminder_minutes: prefs.eventReminderMinutes,
    })
    .eq('id', userId);
  fail(error);
}

/** Events and pending tasks of the next 8 days (and overdue tasks), for local reminders. */
export async function loadUpcoming(): Promise<{ events: PlanEvent[]; tasks: PlanTask[] }> {
  const now = new Date();
  const until = new Date(now.getTime() + 8 * 86_400_000).toISOString();
  const [events, tasks] = await Promise.all([
    supabase
      .from('calendar_events')
      .select('id,title,starts_at,location')
      .eq('status', 'confirmed')
      .gte('starts_at', now.toISOString())
      .lt('starts_at', until)
      .order('starts_at')
      .limit(50),
    supabase
      .from('jarvis_tasks')
      .select('id,title,due_at')
      .eq('status', 'pending')
      .lt('due_at', until)
      .order('due_at')
      .limit(50),
  ]);
  fail(events.error);
  fail(tasks.error);
  return { events: (events.data ?? []) as PlanEvent[], tasks: (tasks.data ?? []) as PlanTask[] };
}
