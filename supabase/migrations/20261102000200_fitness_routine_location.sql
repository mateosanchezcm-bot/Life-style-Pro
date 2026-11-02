-- Home vs gym routines. Nullable so existing routines keep working without a backfill.
alter table public.fitness_routines
  add column location text check (location in ('home', 'gym'));
grant insert (location), update (location) on public.fitness_routines to authenticated;
comment on column public.fitness_routines.location is 'Optional training place chosen by the user: home or gym.';
