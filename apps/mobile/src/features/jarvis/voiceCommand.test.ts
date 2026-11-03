import { describe, expect, it } from 'vitest';
import { parseCommands } from './voiceCommand';

// Monday 3 Nov 2026... (2026-11-03 is a Tuesday), 20:00 local
const now = new Date(2026, 10, 3, 20, 0);

describe('parseCommands', () => {
  it('splits the plan example into an event and a task', () => {
    expect(
      parseCommands(
        'OK JARVIS, agenda una cita mañana a las cinco y media con Carlos y recuérdame ir al gimnasio',
        now,
      ),
    ).toEqual([
      {
        kind: 'event',
        title: 'Cita con Carlos',
        day: '2026-11-04',
        time: { hour: 17, minute: 30 },
      },
      { kind: 'task', title: 'Ir al gimnasio', day: null, time: null, priority: 'normal' },
    ]);
  });

  it('reads digits, day parts and relative days', () => {
    expect(
      parseCommands('reunión con el banco pasado mañana a las 9:15 de la mañana', now),
    ).toEqual([
      {
        kind: 'event',
        title: 'Reunión con el banco',
        day: '2026-11-05',
        time: { hour: 9, minute: 15 },
      },
    ]);
    expect(parseCommands('agenda dentista el viernes a las 4 de la tarde', now)).toEqual([
      { kind: 'event', title: 'Dentista', day: '2026-11-06', time: { hour: 16, minute: 0 } },
    ]);
    expect(
      parseCommands('cita con Ana hoy a las ocho menos cuarto de la noche', now)[0],
    ).toMatchObject({
      day: '2026-11-03',
      time: { hour: 19, minute: 45 },
    });
  });

  it('keeps an event without time so the app can ask for it', () => {
    expect(parseCommands('agenda una cita con Carlos', now)).toEqual([
      { kind: 'event', title: 'Cita con Carlos', day: '2026-11-03', time: null },
    ]);
  });

  it('creates tasks with due day, time and priority', () => {
    expect(parseCommands('recuérdame pagar la luz mañana a las 12, es urgente', now)).toEqual([
      {
        kind: 'task',
        title: 'Pagar la luz',
        day: '2026-11-04',
        time: { hour: 12, minute: 0 },
        priority: 'high',
      },
    ]);
    expect(parseCommands('anota llamar al banco', now)[0]).toMatchObject({
      kind: 'task',
      title: 'Llamar al banco',
    });
  });

  it('recognises habits done and the daily briefing', () => {
    expect(parseCommands('ya hice el hábito de leer', now)).toEqual([
      { kind: 'habit', name: 'leer' },
    ]);
    expect(parseCommands('marca tomar agua', now)).toEqual([{ kind: 'habit', name: 'tomar agua' }]);
    expect(parseCommands('¿Qué tengo hoy?', now)).toEqual([{ kind: 'briefing' }]);
  });

  it('returns unknown instead of guessing', () => {
    expect(parseCommands('cuéntame un chiste', now)).toEqual([
      { kind: 'unknown', text: 'cuéntame un chiste' },
    ]);
  });
});
