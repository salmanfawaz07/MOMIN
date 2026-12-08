create table if not exists public.dhikr_tasbih_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  entry_id uuid not null references public.deen_entries(id) on delete cascade,
  current_count integer not null default 0 check (current_count >= 0),
  target_count integer check (target_count is null or target_count between 1 and 10000),
  completed boolean not null default false,
  session_date date not null default current_date,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (completed = coalesce(target_count is not null and current_count >= target_count, false)),
  check ((completed and completed_at is not null) or (not completed and completed_at is null))
);

create index if not exists dhikr_tasbih_sessions_owner_entry_idx
  on public.dhikr_tasbih_sessions(user_id, entry_id, created_at desc);

create unique index if not exists dhikr_tasbih_sessions_one_active_idx
  on public.dhikr_tasbih_sessions(user_id, entry_id)
  where completed = false;

alter table public.dhikr_tasbih_sessions enable row level security;

drop policy if exists dhikr_tasbih_sessions_owner_read on public.dhikr_tasbih_sessions;
create policy dhikr_tasbih_sessions_owner_read
  on public.dhikr_tasbih_sessions for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists dhikr_tasbih_sessions_owner_insert on public.dhikr_tasbih_sessions;
create policy dhikr_tasbih_sessions_owner_insert
  on public.dhikr_tasbih_sessions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.deen_entries e
      where e.id = entry_id
        and e.content_type = 'dhikr'
        and e.status = 'published'
        and e.deleted_at is null
    )
  );

drop policy if exists dhikr_tasbih_sessions_owner_update on public.dhikr_tasbih_sessions;
create policy dhikr_tasbih_sessions_owner_update
  on public.dhikr_tasbih_sessions for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.dhikr_tasbih_sessions from anon, authenticated;
grant select on public.dhikr_tasbih_sessions to authenticated;
grant insert (user_id, entry_id, current_count, target_count, session_date)
  on public.dhikr_tasbih_sessions to authenticated;
grant update (current_count, completed, completed_at, updated_at)
  on public.dhikr_tasbih_sessions to authenticated;
