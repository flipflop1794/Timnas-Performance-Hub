-- V1.64 What the staff write after and between events, and a record of every backup that was proven to work.
-- 1. event_reviews: one row per event and team (how it ended, what worked, what changes with a name and a day).
-- 2. roster_checks: one row per team, "this roster is right", with who said so and when.
-- Same model as camp_plans: read by title, written by that title's staff, removed by an admin only, audited.
-- 3. backup_checks: one row per backup that was restored and compared. Written by the nightly job (as the database
--    owner), read by admins only, never written from the hub. No row for a night means no proven backup for that night.
-- 4. One more setting in app_config: 'season', the calendar when the Head Coach or an admin changes it.
-- 5. The seven SEA Games titles that had no team yet (src/core/titles.js). The hub shows a team only once the calendar
--    says that Indonesia enters, or an admin gives somebody the title. The rows hold nothing until then.
do $$
declare t text;
begin
  foreach t in array array['event_reviews', 'roster_checks'] loop
    execute format('create table public.%I (
      id text primary key check (length(id) between 1 and 200),
      title text references public.disciplines (id),
      data jsonb not null,
      created_by uuid not null references public.profiles (id),
      created_at timestamptz not null default now(),
      updated_by uuid references public.profiles (id),
      updated_at timestamptz not null default now()
    )', t);
    execute format('create index on public.%I (title)', t);
    execute format('create index on public.%I (updated_at desc)', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create trigger a_stamp before insert or update on public.%I for each row execute function public.stamp_record('''')', t);
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function public.audit()', t);
    execute format('create policy read on public.%I for select to authenticated using (public.can_read_title(title))', t);
    execute format('create policy add on public.%I for insert to authenticated with check (public.can_write_title(title))', t);
    execute format('create policy change on public.%I for update to authenticated using (public.can_write_title(title)) with check (public.can_write_title(title))', t);
    execute format('create policy remove on public.%I for delete to authenticated using (public.has_role(''admin''))', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

create table public.backup_checks (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  tables int not null check (tables > 0),
  rows bigint not null check (rows > 0),
  bytes bigint not null check (bytes > 0),
  restore_seconds int not null check (restore_seconds >= 0)
);
create index on public.backup_checks (at desc);
alter table public.backup_checks enable row level security;
create policy read on public.backup_checks for select to authenticated using (public.has_role('admin'));
revoke all on public.backup_checks from anon, authenticated;
grant select on public.backup_checks to authenticated;

alter table public.app_config drop constraint if exists app_config_key_check;
alter table public.app_config add constraint app_config_key_check check (key in ('runbooks', 'rules', 'pelatnas', 'season'));

insert into public.disciplines (id, short_name, sort_order) values
  ('Honor of Kings', 'HoK', 8), ('Honor of Kings Women', 'HoK W', 9), ('PUBG PC', 'PUBG', 10), ('Gran Turismo 7', 'GT7', 11),
  ('E-Racing', 'E-Racing', 12), ('Identity V', 'IDV', 13), ('Arena of Valor', 'AoV', 14)
on conflict (id) do nothing;
