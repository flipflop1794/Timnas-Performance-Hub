-- V1.65 Who can train today: one row per team and day, one of three words per player.
-- There is no room for a reason, and the database makes sure of it: only the keys below are accepted, and only the
-- words can, limited and out. Whoever needs the reason asks the support staff.
-- Read: the coaches of the team, assistant coaches, the Head Coach, the support staff and admins; not leadership.
-- Write: the team's own staff and the support staff. Rows are corrected, not deleted (admins may delete). Audited.
create function public.day_status_ok(d jsonb, t text) returns boolean
language sql immutable set search_path = public as $$
  select jsonb_typeof(d) = 'object'
     and (d - array['id', 'title', 'date', 'marks', 'by', 'at', 'done', 'origin']) = '{}'::jsonb
     and d->>'title' = t and (d->>'date') ~ '^\d{4}-\d{2}-\d{2}$'
     and jsonb_typeof(d->'marks') = 'object' and d->'marks' <> '{}'::jsonb
     and not exists (select 1 from jsonb_each(d->'marks') m where m.value not in ('"can"'::jsonb, '"limited"'::jsonb, '"out"'::jsonb) or length(m.key) > 60)
     and length(coalesce(d->>'by', '')) between 1 and 80 and length(coalesce(d->>'at', '')) <= 40 and length(coalesce(d->>'done', '')) <= 40
$$;
revoke execute on function public.day_status_ok(jsonb, text) from public, anon;
grant execute on function public.day_status_ok(jsonb, text) to authenticated;

create table public.daily_status (
  id text primary key check (length(id) between 1 and 200),
  title text not null references public.disciplines (id),
  data jsonb not null check (public.day_status_ok(data, title)),
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);
create index on public.daily_status (title);
create index on public.daily_status (updated_at desc);
alter table public.daily_status enable row level security;
create trigger a_stamp before insert or update on public.daily_status for each row execute function public.stamp_record('');
create trigger audit after insert or update or delete on public.daily_status for each row execute function public.audit();
create policy read on public.daily_status for select to authenticated using (
  public.has_role('assistant_coach') or public.can_support_write() or public.can_write_title(title));
create policy add on public.daily_status for insert to authenticated with check (public.can_write_title(title) or public.can_support_write());
create policy change on public.daily_status for update to authenticated
  using (public.can_write_title(title) or public.can_support_write()) with check (public.can_write_title(title) or public.can_support_write());
create policy remove on public.daily_status for delete to authenticated using (public.has_role('admin'));
revoke all on public.daily_status from anon;
grant select, insert, update, delete on public.daily_status to authenticated;
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.daily_status;
  end if;
end $$;
