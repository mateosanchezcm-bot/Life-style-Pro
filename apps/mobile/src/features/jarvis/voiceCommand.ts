import type { JarvisTaskPriority } from '@lsp/api-contracts';
import { shiftDay, type TimeOfDay } from './jarvisPlanner';

/**
 * Deterministic Spanish command interpreter for dictated text. It never guesses: anything it
 * does not recognise is `unknown`, and every action is confirmed by the user before saving.
 * The Gemini assistant (last delivery) will handle free-form requests on top of this.
 */
export type VoiceCommand =
  | { kind: 'event'; title: string; day: string; time: TimeOfDay | null }
  | {
      kind: 'task';
      title: string;
      day: string | null;
      time: TimeOfDay | null;
      priority: JarvisTaskPriority;
    }
  | { kind: 'habit'; name: string }
  | { kind: 'briefing' }
  | { kind: 'unknown'; text: string };

const NUMBERS: Record<string, number> = {
  una: 1,
  uno: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  once: 11,
  doce: 12,
};
const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const HOUR = `(\\d{1,2}(?::\\d{2})?|${Object.keys(NUMBERS).join('|')})`;
const TIME_RE = new RegExp(
  `\\b(?:a\\s+)?(?:las|la)\\s+${HOUR}(\\s+y\\s+media|\\s+y\\s+cuarto|\\s+menos\\s+cuarto)?(\\s+(?:de\\s+la|en\\s+la|por\\s+la)\\s+(?:manana|tarde|noche))?|\\bal\\s+mediodia\\b`,
);

const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const ymd = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** Removes the match from both the folded text and the original (same length after NFD fold of NFC input). */
type Text = { folded: string; original: string };
function cut(text: Text, re: RegExp): { text: Text; match: RegExpMatchArray | null } {
  const match = text.folded.match(re);
  if (!match || match.index === undefined) return { text, match: null };
  const end = match.index + match[0].length;
  return {
    match,
    text: {
      folded: `${text.folded.slice(0, match.index)} ${text.folded.slice(end)}`,
      original: `${text.original.slice(0, match.index)} ${text.original.slice(end)}`,
    },
  };
}

function readDay(text: Text, now: Date): { text: Text; day: string | null } {
  const today = ymd(now);
  const rel = cut(text, /\b(pasado\s+manana|manana|hoy)\b(?!\s*(?:de\s+la|en\s+la))/);
  if (rel.match) {
    const offset = rel.match[1].startsWith('pasado') ? 2 : rel.match[1] === 'manana' ? 1 : 0;
    return { text: rel.text, day: shiftDay(today, offset) };
  }
  const week = cut(text, new RegExp(`\\b(?:el\\s+|este\\s+)?(${WEEKDAYS.join('|')})\\b`));
  if (week.match) {
    const target = WEEKDAYS.indexOf(week.match[1]);
    const offset = (target - now.getDay() + 7) % 7 || 7;
    return { text: week.text, day: shiftDay(today, offset) };
  }
  return { text, day: null };
}

function readTime(text: Text): { text: Text; time: TimeOfDay | null } {
  const found = cut(text, TIME_RE);
  const m = found.match;
  if (!m) return { text, time: null };
  if (m[0].includes('mediodia')) return { text: found.text, time: { hour: 12, minute: 0 } };
  const [h, mm] = m[1].split(':');
  let hour = NUMBERS[h] ?? Number(h);
  let minute = mm ? Number(mm) : 0;
  const extra = m[2]?.trim() ?? '';
  if (extra.endsWith('media')) minute = 30;
  else if (extra.startsWith('y')) minute = 15;
  else if (extra.startsWith('menos')) {
    hour -= 1;
    minute = 45;
  }
  const part = m[3] ?? '';
  if (/tarde|noche/.test(part) && hour < 12) hour += 12;
  else if (/manana/.test(part) && hour === 12) hour = 0;
  else if (!part && hour >= 1 && hour <= 7) hour += 12; // "a las cinco" means 17:00 for plans
  if (hour > 23 || minute > 59) return { text: found.text, time: null };
  return { text: found.text, time: { hour, minute } };
}

function cleanTitle(text: Text, drop: RegExp): string {
  const words = text.original.split(/\s+/).filter(Boolean);
  const isFiller = (word: string) => drop.test(fold(word).replace(/[.,;:!?¿¡]/g, ''));
  // Only leading/trailing command words are dropped; articles inside the title stay.
  while (words.length && isFiller(words[0])) words.shift();
  while (words.length && isFiller(words[words.length - 1])) words.pop();
  return words
    .join(' ')
    .replace(/^[\s,.;:]+|[\s,.;:!?]+$/g, '')
    .replace(/\s+,/g, ',')
    .trim();
}

const EVENT_RE = /\b(agenda|agendar|agendame|cita|reunion)\b/;
const TASK_RE = /\b(recuerdame|recordarme|recordar|tarea|anota|apunta|anotame|pendiente)\b/;
const HABIT_RE =
  /^(?:ya\s+)?(?:hice|cumpli|complete|marca|marcar)\s+(?:el\s+)?(?:habito\s+)?(?:de\s+)?(.+)$/;
const BRIEFING_RE = /\b(que\s+tengo|mi\s+dia|resumen|agenda\s+de\s+hoy)\b/;
const FILLER =
  /^(agenda|agendar|agendame|una|un|la|el|tarea|anota|anotame|apunta|recuerdame|recordarme|que|de|nueva|es|urgente|importante|para)$/;

function parseOne(raw: string, now: Date): VoiceCommand {
  const original = raw
    .trim()
    .replace(/[.!?¡¿]+$/g, '')
    .normalize('NFC');
  let text: Text = { folded: fold(original), original };
  const folded = text.folded.replace(/[¿?¡!]/g, '').trim();
  if (BRIEFING_RE.test(folded) && !EVENT_RE.test(folded.replace(/agenda de hoy/, '')))
    return { kind: 'briefing' };
  const habit = folded.replace(/[,.]/g, '').match(HABIT_RE);
  if (habit) return { kind: 'habit', name: habit[1].trim() };

  const isEvent = EVENT_RE.test(folded);
  const isTask = !isEvent && TASK_RE.test(folded);
  if (!isEvent && !isTask) return { kind: 'unknown', text: raw.trim() };

  const priority: JarvisTaskPriority = /\b(urgente|importante|prioridad\s+alta)\b/.test(folded)
    ? 'high'
    : 'normal';
  const day = readDay(text, now);
  text = day.text;
  const time = readTime(text);
  text = time.text;
  text = cut(text, /,?\s*(?:es\s+)?(?:urgente|importante|con\s+prioridad\s+alta)\b/).text;

  if (isEvent) {
    const withWho = text.original.match(/\bcon\s+(.+)$/i);
    const hasCita = /\bcita\b/.test(text.folded);
    let title: string;
    if (withWho && hasCita) title = `Cita con ${withWho[1].trim()}`;
    else title = capitalize(cleanTitle(text, /^(agenda|agendar|agendame|una|un|cita)$/));
    if (!title) title = 'Cita';
    return { kind: 'event', title, day: day.day ?? ymd(now), time: time.time };
  }
  const title = capitalize(cleanTitle(text, FILLER));
  return { kind: 'task', title: title || 'Tarea', day: day.day, time: time.time, priority };
}

/** Splits "… y recuérdame …" style requests into separate commands. */
export function parseCommands(input: string, now: Date): VoiceCommand[] {
  const stripped = input.replace(/^\s*(ok|oye|hola)?\s*jarvis[\s,.:]*/i, '');
  const parts = stripped
    .split(/\s+y\s+(?=(?:recu[eé]rdame|anota|ap[uú]ntame|apunta|agenda|ag[eé]ndame)\b)/i)
    .filter((part) => part.trim());
  return parts.map((part) => parseOne(part, now));
}
