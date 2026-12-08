-- V1.62 — Coach Donny's athlete panel in the hub, fed by the hub's own Whoop connection.
--
-- 1. wearable_records: the Whoop records themselves (sleep, recovery, cycle, workout), kept as Whoop sends them, so
--    his harmonizer and index code (vendor/donny-monitoring) read them unchanged. Up to a year per athlete.
-- 2. wearable_links.history_done: false until the year of history after connecting is in; the 3-hourly job finishes
--    it if the first pull was cut short.
--
-- CLOSED to the website, like every V1.51 wearable table: row level security on, no policy, no grant to anon or
-- authenticated. Only the "whoop" server function (service role) reads and writes it, and only Coach Donny, the Head
-- Coach and admins (can_support_read) get records back. "Putuskan" (disconnect) deletes an athlete's records.

alter table public.wearable_links add column if not exists history_done boolean not null default false;

create table public.wearable_records (
  title text not null references public.disciplines (id),
  athlete text not null check (length(athlete) between 1 and 120),
  vendor text not null default 'whoop' check (vendor in ('whoop')),
  kind text not null check (kind in ('sleep', 'recovery', 'cycle', 'workout')),
  rec_id text not null check (length(rec_id) between 1 and 80),   -- Whoop's id (a recovery: its sleep's id)
  at timestamptz not null,                                          -- when it started (a recovery: when it was made)
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (title, athlete, vendor, kind, rec_id)
);
create index on public.wearable_records (title, athlete, vendor, at);

alter table public.wearable_records enable row level security;
revoke all on public.wearable_records from public, anon, authenticated;
