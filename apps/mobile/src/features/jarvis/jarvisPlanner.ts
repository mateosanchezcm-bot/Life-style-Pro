import type { JarvisBriefing } from '@lsp/api-contracts';

export type TimeOfDay = { hour: number; minute: number };

/** Parses "17:30", "5:30 pm", "9" or "12 am". Returns null for anything else. */
export function parseTimeInput(raw: string): TimeOfDay | null {
  const match = raw
    .trim()
    .toLowerCase()
    .replace(/\./g, '')
    .match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = match[2] ? Number(match[2]) : 0;
  const meridiem = match[3];
  if (minute > 59) return null;
  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (meridiem === 'pm' ? 12 : 0);
  }
  if (hour > 23) return null;
  return { hour, minute };
}

/** Adds whole days to a YYYY-MM-DD string without time-zone drift. */
export function shiftDay(day: string, offset: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + offset)).toISOString().slice(0, 10);
}

/** The device's local date-time for a calendar day and time. */
export function localDateTime(day: string, time: TimeOfDay): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, time.hour, time.minute);
}

export function greeting(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Buenos días, señor.';
  if (hour >= 12 && hour < 19) return 'Buenas tardes, señor.';
  return 'Buenas noches, señor.';
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** One deterministic sentence built only from the briefing rows; no estimates. */
export function briefingLine(briefing: JarvisBriefing): string {
  const { events, tasks, habits } = briefing;
  if (!events.length && !tasks.length && !habits.length)
    return 'Agenda despejada y sin pendientes para hoy.';
  const parts: string[] = [];
  if (events.length) parts.push(plural(events.length, 'cita', 'citas'));
  if (tasks.length) {
    const overdue = tasks.filter((task) => task.overdue).length;
    parts.push(
      `${plural(tasks.length, 'tarea pendiente', 'tareas pendientes')}${overdue ? ` (${overdue} ${overdue === 1 ? 'vencida' : 'vencidas'})` : ''}`,
    );
  }
  if (habits.length) {
    const done = habits.filter((habit) => habit.done_today).length;
    parts.push(`${done} de ${plural(habits.length, 'hábito', 'hábitos')} completados`);
  }
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}` : parts[0];
  return `Hoy tiene ${list}.`;
}

export function timeLabel(iso: string): string {
  const date = new Date(iso);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}
