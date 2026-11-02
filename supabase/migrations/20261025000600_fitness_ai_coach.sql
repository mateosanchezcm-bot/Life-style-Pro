insert into public.feature_flags (key, description, module_key, is_enabled)
values ('fitness.ai_coach', 'Recomendaciones de entrenamiento generadas por IA.', 'fitness', true)
on conflict (key) do nothing;

create table private.fitness_ai_usage (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null,
  request_count integer not null check (request_count between 1 and 11)
);
revoke all on private.fitness_ai_usage from public, anon, authenticated;

create or replace function public.consume_fitness_ai_request()
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  updated_count integer;
  current_window timestamptz := date_trunc('hour', now());
begin
  if current_user_id is null or not private.has_feature_access('fitness.ai_coach') then
    return false;
  end if;

  insert into private.fitness_ai_usage(user_id, window_started_at, request_count)
  values (current_user_id, current_window, 1)
  on conflict (user_id) do update
    set window_started_at = excluded.window_started_at,
        request_count = case
          when private.fitness_ai_usage.window_started_at = excluded.window_started_at
            then least(private.fitness_ai_usage.request_count + 1, 11)
          else 1
        end
  returning request_count into updated_count;

  return updated_count <= 10;
end;
$$;
revoke all on function public.consume_fitness_ai_request() from public, anon;
grant execute on function public.consume_fitness_ai_request() to authenticated;
comment on function public.consume_fitness_ai_request() is
  'Atomically enforces the fitness AI feature entitlement and a limit of 10 requests per user per hour.';
