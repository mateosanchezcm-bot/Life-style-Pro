import { describe, expect, it } from 'vitest';
import { planNotifications, type ReminderPrefs } from './reminderPlan';

const prefs: ReminderPrefs = {
  briefingEnabled: true,
  briefingTime: '06:30',
  eventReminderMinutes: 15,
};
const now = new Date(2026, 10, 3, 20, 0); // 3 Nov 2026, 20:00 local
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m).toISOString();

describe('planNotifications', () => {
  it('schedules the next 7 morning briefings with that day’s real counts', () => {
    const plan = planNotifications({
      now,
      prefs,
      events: [
        { id: 'e', title: 'Reunión con Carlos', starts_at: at(4, 17, 30), location: 'Café' },
      ],
      tasks: [{ id: 't', title: 'Pagar luz', due_at: at(4, 12) }],
    });
    const briefings = plan.filter((n) => n.key.startsWith('briefing'));
    expect(briefings).toHaveLength(7);
    expect(new Date(briefings[0].at).getDate()).toBe(4);
    expect(briefings[0].body).toBe(
      'Hoy tiene 1 cita (la primera a las 17:30) y 1 tarea pendiente.',
    );
    // The task is still pending the next day, so it keeps counting.
    expect(briefings[1].body).toBe('Hoy tiene 1 tarea pendiente.');
  });

  it('reminds before events and at task due times, only in the future', () => {
    const plan = planNotifications({
      now,
      prefs,
      events: [
        { id: 'past', title: 'Ya pasó', starts_at: at(3, 19), location: '' },
        { id: 'e', title: 'Gimnasio', starts_at: at(3, 21), location: 'Smart Fit' },
      ],
      tasks: [{ id: 't', title: 'Llamar al banco', due_at: at(5, 9) }],
    });
    const event = plan.find((n) => n.key === 'event:e');
    expect(event?.title).toBe('En 15 min: Gimnasio');
    expect(event?.body).toBe('Smart Fit');
    expect(new Date(event!.at).getMinutes()).toBe(45);
    expect(plan.some((n) => n.key === 'event:past')).toBe(false);
    expect(plan.find((n) => n.key === 'task:t')?.title).toBe('Tarea pendiente: Llamar al banco');
  });

  it('respects disabled preferences and is sorted', () => {
    const plan = planNotifications({
      now,
      prefs: { briefingEnabled: false, briefingTime: '06:30', eventReminderMinutes: 0 },
      events: [{ id: 'e', title: 'Gimnasio', starts_at: at(3, 21), location: '' }],
      tasks: [
        { id: 'b', title: 'B', due_at: at(6, 9) },
        { id: 'a', title: 'A', due_at: at(5, 9) },
      ],
    });
    expect(plan.map((n) => n.key)).toEqual(['task:a', 'task:b']);
  });
});
