export type ReminderPrefs = {
  briefingEnabled: boolean;
  /** Local HH:MM. */
  briefingTime: string;
  /** 0 disables event reminders. */
  eventReminderMinutes: number;
};
export type PlanEvent = { id: string; title: string; starts_at: string; location: string };
export type PlanTask = { id: string; title: string; due_at: string | null };
export type PlannedNotification = { key: string; at: string; title: string; body: string };

const DAYS_AHEAD = 7;
/** iOS keeps at most 64 pending local notifications per app. */
const MAX_NOTIFICATIONS = 60;

const hhmm = (date: Date) =>
  `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function briefingBody(day: Date, events: PlanEvent[], tasks: PlanTask[]): string {
  const endOfDay = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
  const todays = events
    .map((event) => new Date(event.starts_at))
    .filter((start) => sameDay(start, day))
    .sort((a, b) => a.getTime() - b.getTime());
  const due = tasks.filter((task) => task.due_at && new Date(task.due_at) < endOfDay).length;
  const parts: string[] = [];
  if (todays.length)
    parts.push(`${plural(todays.length, 'cita', 'citas')} (la primera a las ${hhmm(todays[0])})`);
  if (due) parts.push(plural(due, 'tarea pendiente', 'tareas pendientes'));
  return parts.length ? `Hoy tiene ${parts.join(' y ')}.` : 'Agenda despejada para hoy.';
}

/**
 * Local notifications for the next week, built only from the user's rows and preferences.
 * Deterministic: the same input always yields the same plan, so every device can rebuild it.
 */
export function planNotifications(input: {
  now: Date;
  prefs: ReminderPrefs;
  events: PlanEvent[];
  tasks: PlanTask[];
}): PlannedNotification[] {
  const { now, prefs, events, tasks } = input;
  const plan: PlannedNotification[] = [];
  if (prefs.briefingEnabled) {
    const [hour, minute] = prefs.briefingTime.split(':').map(Number);
    for (let offset = 0; plan.length < DAYS_AHEAD && offset <= DAYS_AHEAD; offset += 1) {
      const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, hour, minute);
      if (at <= now) continue;
      plan.push({
        key: `briefing:${at.toISOString().slice(0, 10)}`,
        at: at.toISOString(),
        title: 'Buenos días, señor.',
        body: briefingBody(at, events, tasks),
      });
    }
  }
  if (prefs.eventReminderMinutes > 0)
    for (const event of events) {
      const at = new Date(
        new Date(event.starts_at).getTime() - prefs.eventReminderMinutes * 60_000,
      );
      if (at > now)
        plan.push({
          key: `event:${event.id}`,
          at: at.toISOString(),
          title: `En ${prefs.eventReminderMinutes} min: ${event.title}`,
          body: event.location || `Empieza a las ${hhmm(new Date(event.starts_at))}.`,
        });
    }
  for (const task of tasks) {
    if (!task.due_at || new Date(task.due_at) <= now) continue;
    plan.push({
      key: `task:${task.id}`,
      at: task.due_at,
      title: `Tarea pendiente: ${task.title}`,
      body: 'Ábrame para marcarla como hecha.',
    });
  }
  return plan.sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).slice(0, MAX_NOTIFICATIONS);
}
