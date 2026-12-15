create table if not exists public.quran_content_cache (
  resource_group text not null check (resource_group in ('quran_core', 'translations')),
  resource_id bigint not null check (resource_id > 0),
  record_type text not null,
  record_key text not null,
  data jsonb not null,
  primary key (resource_group, resource_id, record_type, record_key)
);

create index if not exists quran_content_cache_chapter_idx
  on public.quran_content_cache (resource_group, resource_id, record_type, ((data ->> 'chapterId')))
  where resource_group = 'quran_core' and record_type = 'verse';

create index if not exists quran_content_cache_translation_verse_idx
  on public.quran_content_cache (resource_group, resource_id, record_type, ((data ->> 'verseKey')))
  where resource_group = 'translations';

create table if not exists public.quran_content_sync_state (
  resource_filter text primary key,
  sync_token text not null,
  synced_at timestamptz not null
);

alter table public.quran_content_cache enable row level security;
alter table public.quran_content_sync_state enable row level security;

revoke all on public.quran_content_cache, public.quran_content_sync_state from public, anon, authenticated;
grant all on public.quran_content_cache, public.quran_content_sync_state to service_role;
