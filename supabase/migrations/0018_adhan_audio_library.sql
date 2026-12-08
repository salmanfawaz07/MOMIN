create table if not exists public.adhan_audio_library (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  storage_path text not null unique,
  created_at timestamptz not null default now(),
  unique (user_id, id),
  check (storage_path like user_id::text || '/%')
);

alter table public.adhan_audio_library enable row level security;
drop policy if exists adhan_audio_library_own on public.adhan_audio_library;
create policy adhan_audio_library_own on public.adhan_audio_library
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id and storage_path like auth.uid()::text || '/%');

create table if not exists public.adhan_audio_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  default_source text not null default 'adhan-aqib-azeez'
    check (default_source in ('adhan-aqib-azeez', 'adhan-aishatu98', 'adhan-adam-synagda', 'system')),
  updated_at timestamptz not null default now()
);

alter table public.adhan_audio_preferences enable row level security;
drop policy if exists adhan_audio_preferences_own on public.adhan_audio_preferences;
create policy adhan_audio_preferences_own on public.adhan_audio_preferences
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
drop trigger if exists adhan_audio_preferences_updated on public.adhan_audio_preferences;
create trigger adhan_audio_preferences_updated before update on public.adhan_audio_preferences
  for each row execute function public.set_updated_at();

create or replace function public.limit_adhan_audio_library()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.user_id::text));
  if (select count(*) from public.adhan_audio_library where user_id = new.user_id) >= 2 then
    raise exception 'An account can store at most two uploaded Adhan recordings';
  end if;
  return new;
end;
$$;

drop trigger if exists limit_adhan_audio_library on public.adhan_audio_library;
create trigger limit_adhan_audio_library
before insert on public.adhan_audio_library
for each row execute function public.limit_adhan_audio_library();

insert into public.salah_notification_settings (user_id, prayer_key, notifications_enabled, reminder_minutes, adhan_enabled, adhan_source)
select p.id, prayer.prayer_key, coalesce(pp.prayer_notifications, false), 0, true,
  case when prayer.prayer_key = 'Fajr' then 'adhan-aishatu98' else 'default' end
from public.profiles p
left join public.prayer_preferences pp on pp.user_id = p.id
cross join (values ('Fajr'), ('Dhuhr'), ('Asr'), ('Maghrib'), ('Isha')) as prayer(prayer_key)
on conflict (user_id, prayer_key) do nothing;

insert into public.adhan_audio_preferences (user_id)
select id from public.profiles
on conflict (user_id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('adhan-audio', 'adhan-audio', false, 10485760, array['audio/mpeg'])
on conflict (id) do update set
  public = false,
  file_size_limit = 10485760,
  allowed_mime_types = array['audio/mpeg'];

drop policy if exists adhan_audio_insert_own on storage.objects;
create policy adhan_audio_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'adhan-audio' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists adhan_audio_select_own on storage.objects;
create policy adhan_audio_select_own on storage.objects
  for select to authenticated
  using (bucket_id = 'adhan-audio' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists adhan_audio_delete_own on storage.objects;
create policy adhan_audio_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'adhan-audio' and (storage.foldername(name))[1] = (select auth.uid())::text);
