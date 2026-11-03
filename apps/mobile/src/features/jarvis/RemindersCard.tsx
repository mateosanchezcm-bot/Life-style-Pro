import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { theme } from '@/theme';
import { loadReminderPrefs, saveReminderPrefs, type ReminderPrefs } from './api';
import { parseTimeInput } from './jarvisPlanner';
import { syncNotifications, type NotificationStatus } from './notifications';

const LEADS = [0, 5, 15, 30, 60];
const STATUS_TEXT: Record<NotificationStatus, string> = {
  granted: 'Avisos activos en este dispositivo, también con la app cerrada.',
  denied: 'Los avisos están desactivados. Actívelos para que pueda recordarle sus citas.',
  unsupported: 'En la versión web no hay avisos; úselos desde el celular.',
};

/** Morning briefing time and event lead time, synced across devices via the profile. */
export function RemindersCard() {
  const [prefs, setPrefs] = useState<ReminderPrefs | null>(null);
  const [time, setTime] = useState('');
  const [status, setStatus] = useState<NotificationStatus | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    loadReminderPrefs()
      .then((value) => {
        setPrefs(value);
        setTime(value.briefingTime);
      })
      .catch(() => setMessage('No pude leer sus preferencias de avisos.'));
    syncNotifications()
      .then(setStatus)
      .catch(() => setStatus('denied'));
  }, []);

  async function save(next: ReminderPrefs) {
    setPrefs(next);
    setMessage(null);
    try {
      await saveReminderPrefs(next);
      setStatus(await syncNotifications(true));
      setMessage('Preferencias guardadas.');
    } catch {
      setMessage('No se pudo guardar. Inténtelo de nuevo.');
    }
  }

  if (!prefs) return message ? <Text style={styles.message}>{message}</Text> : null;
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <MaterialCommunityIcons name="bell-ring-outline" size={18} color={theme.colors.primary} />
        <Text style={styles.title}>Avisos</Text>
      </View>
      <View style={styles.row}>
        <Text style={styles.label}>Resumen matutino</Text>
        <Switch
          accessibilityLabel="Resumen matutino"
          value={prefs.briefingEnabled}
          onValueChange={(value) => void save({ ...prefs, briefingEnabled: value })}
          trackColor={{ true: theme.colors.primary, false: theme.colors.line }}
        />
      </View>
      {prefs.briefingEnabled ? (
        <View style={styles.row}>
          <Text style={styles.label}>Hora</Text>
          <TextInput
            accessibilityLabel="Hora del resumen"
            value={time}
            onChangeText={setTime}
            onEndEditing={() => {
              const parsed = parseTimeInput(time);
              if (!parsed) return setMessage('Hora no válida. Use por ejemplo 05:30.');
              const value = `${String(parsed.hour).padStart(2, '0')}:${String(parsed.minute).padStart(2, '0')}`;
              setTime(value);
              if (value !== prefs.briefingTime) void save({ ...prefs, briefingTime: value });
            }}
            style={styles.input}
          />
        </View>
      ) : null}
      <Text style={styles.label}>Avisarme antes de cada cita</Text>
      <View style={styles.chips}>
        {LEADS.map((minutes) => (
          <Pressable
            key={minutes}
            accessibilityRole="button"
            accessibilityState={{ selected: prefs.eventReminderMinutes === minutes }}
            onPress={() => void save({ ...prefs, eventReminderMinutes: minutes })}
            style={[styles.chip, prefs.eventReminderMinutes === minutes && styles.chipActive]}
          >
            <Text
              style={[
                styles.chipText,
                prefs.eventReminderMinutes === minutes && styles.chipTextActive,
              ]}
            >
              {minutes === 0 ? 'No' : `${minutes} min`}
            </Text>
          </Pressable>
        ))}
      </View>
      {status ? <Text style={styles.status}>{STATUS_TEXT[status]}</Text> : null}
      {message ? <Text style={styles.message}>{message}</Text> : null}
    </View>
  );
}

const { colors, radii, spacing, typography } = theme;
const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.lg,
    gap: spacing.md,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { color: colors.ink, fontWeight: '800', fontSize: typography.body },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  label: { color: colors.ink, fontSize: typography.body },
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.sm,
    minHeight: 44,
    width: 110,
    paddingHorizontal: spacing.md,
    textAlign: 'center',
    color: colors.ink,
    fontSize: typography.body,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.line,
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  chipText: { color: colors.muted, fontWeight: '700' },
  chipTextActive: { color: colors.primary },
  status: { color: colors.muted, fontSize: typography.caption },
  message: { color: colors.primary, fontWeight: '600' },
});
