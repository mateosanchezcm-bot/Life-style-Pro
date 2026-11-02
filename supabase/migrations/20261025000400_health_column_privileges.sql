-- Keep ownership, primary keys and server-managed timestamps immutable through
-- direct PostgREST writes. RLS remains the row-level authorization boundary.
revoke all on public.workout_logs, public.body_measurements, public.nutrition_entries
  from anon, authenticated;
grant select, delete on public.workout_logs, public.body_measurements, public.nutrition_entries
  to authenticated;
grant insert (owner_id, title, performed_on, duration_minutes, exercises, notes),
  update (title, performed_on, duration_minutes, exercises, notes)
  on public.workout_logs to authenticated;
grant insert (owner_id, measured_on, weight_kg, waist_cm, source, notes),
  update (measured_on, weight_kg, waist_cm, source, notes)
  on public.body_measurements to authenticated;
grant insert (owner_id, entry_type, consumed_at, meal_name, food_name, portion_grams,
  calories_kcal, protein_g, carbohydrates_g, fat_g, fiber_g, water_ml, source, notes),
  update (entry_type, consumed_at, meal_name, food_name, portion_grams, calories_kcal,
  protein_g, carbohydrates_g, fat_g, fiber_g, water_ml, source, notes)
  on public.nutrition_entries to authenticated;
