import { describe, expect, it } from 'vitest';
import type { JarvisBriefing } from '@lsp/api-contracts';
import { briefingLine, greeting, localDateTime, parseTimeInput, shiftDay } from './jarvisPlanner';

const empty: JarvisBriefing = {
  day: '2026-11-03',
  timezone: 'America/Lima',
  events: [],
  tasks: [],
  habits: [],
};

describe('parseTimeInput', () => {
  it('accepts 24h and am/pm forms', () => {
    expect(parseTimeInput('17:30')).toEqual({ hour: 17, minute: 30 });
    expect(parseTimeInput('5:30 pm')).toEqual({ hour: 17, minute: 30 });
    expect(parseTimeInput('12 am')).toEqual({ hour: 0, minute: 0 });
    expect(parseTimeInput('9')).toEqual({ hour: 9, minute: 0 });
  });
  it('rejects invalid times', () => {
    expect(parseTimeInput('25:00')).toBeNull();
    expect(parseTimeInput('7:61')).toBeNull();
    expect(parseTimeInput('13 pm')).toBeNull();
    expect(parseTimeInput('mañana')).toBeNull();
  });
});

describe('dates', () => {
  it('shifts calendar days across month ends', () => {
    expect(shiftDay('2026-11-30', 1)).toBe('2026-12-01');
  });
  it('builds a local date-time', () => {
    const date = localDateTime('2026-11-04', { hour: 17, minute: 30 });
    expect([
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      date.getHours(),
      date.getMinutes(),
    ]).toEqual([2026, 10, 4, 17, 30]);
  });
});

describe('greeting', () => {
  it('follows the hour of the day', () => {
    expect(greeting(6)).toBe('Buenos días, señor.');
    expect(greeting(15)).toBe('Buenas tardes, señor.');
    expect(greeting(22)).toBe('Buenas noches, señor.');
  });
});

describe('briefingLine', () => {
  it('says the day is clear when there is nothing', () => {
    expect(briefingLine(empty)).toBe('Agenda despejada y sin pendientes para hoy.');
  });
  it('counts only real rows', () => {
    const line = briefingLine({
      ...empty,
      events: [
        {
          id: '1',
          title: 'Cita con Carlos',
          starts_at: '2026-11-03T22:30:00Z',
          ends_at: '2026-11-03T23:30:00Z',
          all_day: false,
          location: '',
        },
      ],
      tasks: [
        { id: 't', title: 'Pagar luz', priority: 'high', due_at: null, overdue: true },
        { id: 'u', title: 'Leer', priority: 'normal', due_at: null, overdue: false },
      ],
      habits: [
        { id: 'h', name: 'Agua', target_per_week: 7, done_today: true, done_this_week: 2 },
        { id: 'i', name: 'Leer', target_per_week: 5, done_today: false, done_this_week: 1 },
      ],
    });
    expect(line).toBe(
      'Hoy tiene 1 cita, 2 tareas pendientes (1 vencida) y 1 de 2 hábitos completados.',
    );
  });
});
