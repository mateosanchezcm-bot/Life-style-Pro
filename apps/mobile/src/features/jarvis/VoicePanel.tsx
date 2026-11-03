import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Speech from 'expo-speech';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import type { JarvisBriefing } from '@lsp/api-contracts';
import { theme } from '@/theme';
import { createEvent, createTask, toggleHabit } from './api';
import { briefingLine, greeting, localDateTime, shiftDay } from './jarvisPlanner';
import { parseCommands, type VoiceCommand } from './voiceCommand';

const LANG = 'es-MX';
const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const hhmm = (t: { hour: number; minute: number }) =>
  `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`;

type Action =
  Extract<VoiceCommand, { kind: 'event' | 'task' }> | { kind: 'habit'; id: string; name: string };

function describe(action: Action, today: string): string {
  const when = (day: string | null, time: { hour: number; minute: number } | null) =>
    `${day === today ? 'hoy' : day === shiftDay(today, 1) ? 'mañana' : day ? `el ${day.slice(8)}/${day.slice(5, 7)}` : ''}${time ? ` a las ${hhmm(time)}` : ''}`.trim();
  if (action.kind === 'event') return `Agendar «${action.title}» ${when(action.day, action.time)}`;
  if (action.kind === 'task')
    return `Anotar la tarea «${action.title}»${action.day || action.time ? ` para ${when(action.day, action.time)}` : ''}${action.priority === 'high' ? ', prioridad alta' : ''}`;
  return `Marcar «${action.name}» como hecho hoy`;
}

/** Voice orb: listens (or reads typed text), confirms with the user, then acts and answers aloud. */
export function VoicePanel({
  briefing,
  today,
  onChanged,
}: {
  briefing: JarvisBriefing | null;
  today: string;
  onChanged: () => void;
}) {
  const [listening, setListening] = useState(false);
  const [draft, setDraft] = useState('');
  const [reply, setReply] = useState<string | null>(null);
  const [pending, setPending] = useState<Action[] | null>(null);
  const [busy, setBusy] = useState(false);

  const say = (text: string) => {
    setReply(text);
    Speech.stop();
    Speech.speak(text, { language: LANG });
  };

  useSpeechRecognitionEvent('start', () => setListening(true));
  useSpeechRecognitionEvent('end', () => setListening(false));
  useSpeechRecognitionEvent('result', (event) => {
    const transcript = event.results[0]?.transcript ?? '';
    setDraft(transcript);
    if (event.isFinal && transcript.trim()) handle(transcript);
  });
  useSpeechRecognitionEvent('error', () => {
    setListening(false);
    setReply('No le escuché bien, señor. Puede escribir la orden abajo.');
  });

  async function listen() {
    if (listening) return ExpoSpeechRecognitionModule.stop();
    try {
      if (!ExpoSpeechRecognitionModule.isRecognitionAvailable())
        return setReply('El dictado no está disponible aquí. Escriba la orden abajo, señor.');
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted)
        return setReply('Necesito permiso del micrófono. Mientras tanto, puede escribir la orden.');
      Speech.stop();
      setReply(null);
      setPending(null);
      ExpoSpeechRecognitionModule.start({ lang: LANG, interimResults: true, continuous: false });
    } catch {
      setReply('No pude activar el micrófono. Puede escribir la orden abajo.');
    }
  }

  function readBriefing() {
    say(
      `${greeting(new Date().getHours())} ${briefing ? briefingLine(briefing) : 'Aún no tengo su resumen.'}`,
    );
  }

  function handle(text: string) {
    const commands = parseCommands(text, new Date());
    if (commands.some((c) => c.kind === 'briefing')) return readBriefing();
    const actions: Action[] = [];
    for (const command of commands) {
      if (command.kind === 'unknown')
        return say(
          'Aún no sé hacer eso, señor. Pruebe: «agenda una cita mañana a las cinco con Carlos».',
        );
      if (command.kind === 'event' && !command.time)
        return say(`¿A qué hora es «${command.title}», señor? Repita la orden con la hora.`);
      if (command.kind === 'habit') {
        const habit = briefing?.habits.find(
          (h) =>
            fold(h.name).includes(fold(command.name)) || fold(command.name).includes(fold(h.name)),
        );
        if (!habit) return say(`No encuentro el hábito «${command.name}», señor.`);
        actions.push({ kind: 'habit', id: habit.id, name: habit.name });
      } else if (command.kind === 'event' || command.kind === 'task') actions.push(command);
    }
    setPending(actions);
    say(`${actions.map((a) => describe(a, today)).join('. ')}. ¿Confirmo, señor?`);
  }

  async function confirm() {
    if (!pending) return;
    setBusy(true);
    const done: string[] = [];
    try {
      for (const action of pending) {
        if (action.kind === 'event') {
          const startsAt = localDateTime(action.day, action.time!);
          const result = await createEvent({
            title: action.title,
            startsAt,
            endsAt: new Date(startsAt.getTime() + 3_600_000),
            location: '',
          });
          done.push(
            result.conflicts.length
              ? `Cita agendada, aunque se cruza con «${result.conflicts.join('», «')}»`
              : 'Cita agendada',
          );
        } else if (action.kind === 'task') {
          const day = action.day ?? (action.time ? today : null);
          await createTask({
            title: action.title,
            priority: action.priority,
            dueAt: day ? localDateTime(day, action.time ?? { hour: 23, minute: 59 }) : null,
          });
          done.push('Tarea anotada');
        } else {
          await toggleHabit(action.id, true);
          done.push(`«${action.name}» marcado`);
        }
      }
      say(`Hecho, señor. ${done.join('. ')}.`);
      setDraft('');
      onChanged();
    } catch {
      say(
        done.length
          ? `Solo pude completar: ${done.join(', ')}. Lo demás falló.`
          : 'No pude guardarlo. Revise su conexión, señor.',
      );
      onChanged();
    } finally {
      setPending(null);
      setBusy(false);
    }
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={listening ? 'Dejar de escuchar' : 'Hablar con JARVIS'}
          onPress={() => void listen()}
          style={[styles.orb, listening && styles.orbListening]}
        >
          <MaterialCommunityIcons
            name={listening ? 'waveform' : 'microphone-outline'}
            size={24}
            color={theme.colors.dark}
          />
        </Pressable>
        <View style={styles.statusPill}>
          <View style={[styles.liveDot, listening && styles.liveDotOn]} />
          <Text style={styles.statusText}>{listening ? 'ESCUCHANDO…' : 'JARVIS · EN LÍNEA'}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Leer mi resumen en voz alta"
          onPress={readBriefing}
          hitSlop={8}
          style={styles.iconButton}
        >
          <MaterialCommunityIcons name="volume-high" size={20} color={theme.colors.accent} />
        </Pressable>
      </View>
      <View style={styles.inputRow}>
        <TextInput
          accessibilityLabel="Orden para JARVIS"
          placeholder="Dicte o escriba: «agenda una cita mañana a las 5 con Carlos»"
          placeholderTextColor={theme.colors.darkMuted}
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={() => draft.trim() && handle(draft)}
          style={styles.input}
          returnKeyType="send"
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Enviar orden"
          onPress={() => draft.trim() && handle(draft)}
          style={styles.send}
        >
          <MaterialCommunityIcons name="arrow-up" size={20} color={theme.colors.dark} />
        </Pressable>
      </View>
      {reply ? <Text style={styles.reply}>{reply}</Text> : null}
      {pending ? (
        <View style={styles.confirmRow}>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => void confirm()}
            style={[styles.confirm, busy && styles.disabled]}
          >
            <Text style={styles.confirmText}>{busy ? 'Guardando…' : 'Confirmar'}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setPending(null);
              say('Cancelado, señor.');
            }}
            style={styles.cancel}
          >
            <Text style={styles.cancelText}>Cancelar</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const { colors, radii, spacing, typography } = theme;
const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  orb: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 5,
    borderColor: 'rgba(240,185,91,0.30)',
  },
  orbListening: { backgroundColor: colors.mint, borderColor: 'rgba(157,224,178,0.45)' },
  statusPill: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.darkMuted },
  liveDotOn: { backgroundColor: colors.mint },
  statusText: { color: colors.darkMuted, fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  input: {
    flex: 1,
    minHeight: 44,
    borderRadius: radii.sm,
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: spacing.md,
    color: 'white',
    fontSize: typography.caption + 1,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reply: { color: 'white', fontSize: typography.body, lineHeight: 21, fontStyle: 'italic' },
  confirmRow: { flexDirection: 'row', gap: spacing.sm },
  confirm: {
    flex: 1,
    minHeight: 44,
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmText: { color: colors.dark, fontWeight: '800' },
  cancel: {
    flex: 1,
    minHeight: 44,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.darkMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { color: colors.darkMuted, fontWeight: '700' },
  disabled: { opacity: 0.6 },
});
