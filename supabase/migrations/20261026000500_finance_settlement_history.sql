alter table public.finance_debt_agreement_events
  drop constraint finance_debt_agreement_events_agreement_status_check;
alter table public.finance_debt_agreement_events
  add constraint finance_debt_agreement_events_agreement_status_check
  check (agreement_status in ('pending', 'agreed', 'renegotiated', 'settled'));
