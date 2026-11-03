-- JARVIS reminder preferences, shared by every device of the user.
-- Each device rebuilds its local notifications from these preferences plus the user's
-- events and tasks, so reminders keep working with the app closed and stay in sync
-- after a change on another device the next time the app opens.
-- Rollback: drop the three columns.

alter table public.profiles
  add column briefing_enabled boolean not null default true,
  add column briefing_time time not null default '06:30'
    check (briefing_time = date_trunc('minute', briefing_time)),
  add column event_reminder_minutes smallint not null default 15
    check (event_reminder_minutes between 0 and 1440);

grant update (briefing_enabled, briefing_time, event_reminder_minutes)
  on public.profiles to authenticated;

comment on column public.profiles.briefing_time is 'Local time (profiles.timezone) of the daily JARVIS morning briefing notification.';
comment on column public.profiles.event_reminder_minutes is 'Minutes before a calendar event to notify; 0 disables event reminders.';
