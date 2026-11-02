import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { theme } from '@/theme';
import {
  catalogFacet,
  fetchExerciseCatalog,
  filterExerciseCatalog,
  REPDB_ATTRIBUTION_URL,
  searchExerciseCatalog,
  type CatalogFilters,
  type ExerciseCatalogItem,
} from './exerciseCatalog';
import { FitnessCoach, type SaveRoutineHandler } from './FitnessCoach';

export function ExerciseLibrary({
  onChoose,
  onSaveRoutine,
  selectedId,
}: {
  onChoose: (item: ExerciseCatalogItem, prescription?: { sets: number; reps: number }) => void;
  onSaveRoutine: SaveRoutineHandler;
  selectedId?: string;
}) {
  const [items, setItems] = useState<ExerciseCatalogItem[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [unavailableImages, setUnavailableImages] = useState<string[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!expanded) return;
    let active = true;
    setLoading(true);
    setError('');
    fetchExerciseCatalog()
      .then((catalog) => {
        if (active) setItems(catalog);
      })
      .catch((cause: unknown) => {
        if (active)
          setError(cause instanceof Error ? cause.message : 'No se pudo cargar la biblioteca.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt, expanded]);
  const [filters, setFilters] = useState<CatalogFilters>({});
  const facets = useMemo(
    () => ({
      bodyPart: catalogFacet(items, 'bodyPart'),
      equipment: catalogFacet(items, 'equipment'),
    }),
    [items],
  );
  const filtered = useMemo(
    () => searchExerciseCatalog(filterExerciseCatalog(items, filters), query).slice(0, 20),
    [items, filters, query],
  );
  const selectedItem = items.find((item) => item.id === selectedId);

  if (!expanded) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: false }}
        onPress={() => setExpanded(true)}
        style={styles.collapsedCard}
      >
        <View style={styles.icon}>
          <MaterialCommunityIcons name="dumbbell" size={20} color={theme.colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Explora los ejercicios</Text>
          <Text style={styles.subtitle}>
            {selectedItem
              ? `${selectedItem.name} seleccionado`
              : 'Movimientos e instrucciones a tu alcance'}
          </Text>
        </View>
        <MaterialCommunityIcons name="chevron-down" size={22} color={theme.colors.primary} />
      </Pressable>
    );
  }

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: true }}
        onPress={() => setExpanded(false)}
        style={styles.header}
      >
        <View style={styles.icon}>
          <MaterialCommunityIcons name="magnify" size={20} color={theme.colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Biblioteca de ejercicios</Text>
          <Text style={styles.subtitle}>Toca un ejercicio para ver sus detalles</Text>
        </View>
        <MaterialCommunityIcons name="chevron-up" size={22} color={theme.colors.primary} />
      </Pressable>
      <TextInput
        accessibilityLabel="Buscar ejercicios"
        value={query}
        onChangeText={setQuery}
        placeholder="Busca ejercicio, músculo o equipo"
        placeholderTextColor="#98A49C"
        style={styles.search}
      />
      {(['bodyPart', 'equipment'] as const).map((field) =>
        facets[field].length ? (
          <ScrollView
            key={field}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
          >
            {facets[field].map((value) => {
              const active = filters[field] === value;
              return (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`Filtrar por ${value.replaceAll('_', ' ')}`}
                  onPress={() =>
                    setFilters((current) => ({ ...current, [field]: active ? undefined : value }))
                  }
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {value.replaceAll('_', ' ')}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null,
      )}
      {loading && (
        <ActivityIndicator
          accessibilityLabel="Cargando biblioteca"
          color={theme.colors.primary}
          style={{ margin: 14 }}
        />
      )}
      {!!error && (
        <View>
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
          <Pressable accessibilityRole="button" onPress={() => setAttempt((value) => value + 1)}>
            <Text style={styles.retry}>Reintentar</Text>
          </Pressable>
        </View>
      )}
      {!loading && !error && (
        <FitnessCoach catalog={items} onChooseExercise={onChoose} onSaveRoutine={onSaveRoutine} />
      )}
      {!loading && !error && filtered.length === 0 && (
        <Text style={styles.empty}>
          {items.length
            ? 'No encontramos ejercicios con esa búsqueda.'
            : 'La biblioteca no tiene ejercicios disponibles.'}
        </Text>
      )}
      {filtered.map((item) => {
        const selected = selectedId === item.id;
        const imageUnavailable = !item.imageUri || unavailableImages.includes(item.id);
        return (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityLabel={`Seleccionar ${item.name}`}
            onPress={() => onChoose(item)}
            style={[styles.exercise, selected && styles.selected]}
          >
            {imageUnavailable ? (
              <View style={styles.fallback}>
                <MaterialCommunityIcons name="dumbbell" size={21} color={theme.colors.primary} />
                <Text style={styles.fallbackText}>Imagen no disponible</Text>
              </View>
            ) : (
              <Image
                source={{ uri: item.imageUri! }}
                accessibilityLabel={`Ilustración de ${item.name}`}
                onError={() =>
                  setUnavailableImages((current) =>
                    current.includes(item.id) ? current : [...current, item.id],
                  )
                }
                style={styles.image}
              />
            )}
            <View style={styles.exerciseCopy}>
              <Text style={styles.exerciseName}>{item.name}</Text>
              <Text style={styles.meta}>
                {item.primaryMuscles.slice(0, 2).join(' · ') || item.bodyPart.replaceAll('_', ' ')}{' '}
                · {item.equipment.replaceAll('_', ' ')}
              </Text>
              {selected && <Text style={styles.chosen}>Añadido al formulario de rutina</Text>}
            </View>
            <MaterialCommunityIcons
              name={selected ? 'check-circle' : 'chevron-right'}
              size={21}
              color={theme.colors.primary}
            />
          </Pressable>
        );
      })}
      {selectedItem && (
        <View style={styles.detail}>
          <Text style={styles.detailTitle}>{selectedItem.name}</Text>
          {!!selectedItem.description && (
            <Text style={styles.detailCopy}>{selectedItem.description}</Text>
          )}
          {!!selectedItem.instructions.length && (
            <Text style={styles.detailHeading}>Cómo hacerlo</Text>
          )}
          {selectedItem.instructions.map((instruction, index) => (
            <Text key={`${selectedItem.id}-step-${index}`} style={styles.detailStep}>
              {index + 1}. {instruction}
            </Text>
          ))}
          {!!selectedItem.tips.length && (
            <Text style={styles.detailCopy}>Consejo: {selectedItem.tips[0]}</Text>
          )}
        </View>
      )}
      <Pressable
        accessibilityRole="link"
        onPress={() => void Linking.openURL(REPDB_ATTRIBUTION_URL)}
        style={styles.credit}
      >
        <Text style={styles.creditText}>Exercise data by RepDB (repdb.co)</Text>
        <MaterialCommunityIcons name="open-in-new" size={13} color={theme.colors.primary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  collapsedCard: {
    minHeight: 70,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 17,
    backgroundColor: 'white',
  },
  card: {
    padding: 15,
    borderRadius: 20,
    backgroundColor: 'white',
    borderWidth: 1,
    borderColor: theme.colors.line,
    marginTop: 12,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: theme.colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: theme.colors.ink, fontSize: 14, fontWeight: '800' },
  subtitle: { color: theme.colors.muted, fontSize: 11, marginTop: 3 },
  search: {
    height: 46,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 13,
    paddingHorizontal: 12,
    color: theme.colors.ink,
    backgroundColor: '#FCFDFC',
    fontSize: 13,
    marginBottom: 9,
  },
  chips: { gap: 6, paddingBottom: 8 },
  chip: {
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: 11,
    borderRadius: theme.radii.pill,
    borderWidth: 1,
    borderColor: theme.colors.line,
    backgroundColor: 'white',
  },
  chipActive: { borderColor: theme.colors.primary, backgroundColor: theme.colors.primarySoft },
  chipText: { color: theme.colors.muted, fontSize: 11, fontWeight: '600' },
  chipTextActive: { color: theme.colors.primary, fontWeight: '800' },
  exercise: {
    minHeight: 74,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 8,
    marginTop: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.colors.line,
    backgroundColor: '#fff',
  },
  selected: { borderColor: theme.colors.primary, backgroundColor: '#F3F8F4' },
  image: { width: 56, height: 56, borderRadius: 10, backgroundColor: '#F0F3EF' },
  fallback: {
    width: 56,
    height: 56,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F0F3EF',
  },
  fallbackText: { color: theme.colors.muted, fontSize: 7, marginTop: 3 },
  exerciseCopy: { flex: 1 },
  exerciseName: { color: theme.colors.ink, fontSize: 12, fontWeight: '800' },
  meta: { color: theme.colors.muted, fontSize: 9, marginTop: 4 },
  chosen: { color: theme.colors.primary, fontSize: 9, fontWeight: '700', marginTop: 4 },
  error: { color: theme.colors.danger, fontSize: 12, paddingVertical: 10 },
  retry: { color: theme.colors.primary, fontSize: 12, fontWeight: '800', paddingVertical: 8 },
  empty: { color: theme.colors.muted, fontSize: 12, paddingVertical: 12 },
  detail: { marginTop: 12, padding: 12, borderRadius: 14, backgroundColor: '#F5F7F3' },
  detailTitle: { color: theme.colors.ink, fontSize: 13, fontWeight: '800' },
  detailCopy: { color: theme.colors.muted, fontSize: 11, lineHeight: 17, marginTop: 7 },
  detailHeading: { color: theme.colors.ink, fontSize: 11, fontWeight: '800', marginTop: 10 },
  detailStep: { color: theme.colors.muted, fontSize: 10, lineHeight: 16, marginTop: 5 },
  credit: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 5,
    marginTop: 14,
    padding: 6,
  },
  creditText: {
    fontSize: 10,
    color: theme.colors.primary,
    textDecorationLine: 'underline',
    fontWeight: '700',
  },
});
