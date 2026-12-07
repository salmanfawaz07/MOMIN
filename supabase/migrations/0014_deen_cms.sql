-- Deen CMS storage and permissions. Existing Sunnah rows remain canonical in
-- sunnah_entries; Dhikr and Dua use the normalized tables below.

create table if not exists public.admin_memberships (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  role text not null check (role in ('super_admin', 'content_admin', 'reviewer')),
  is_active boolean not null default true,
  invited_by uuid references public.profiles(id) on delete set null,
  deactivated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not is_active or deactivated_at is null)
);

-- Existing profile admins retain their administrative access as super admins.
-- Do not reactivate or overwrite an already-managed membership on reruns.
insert into public.admin_memberships (user_id, role, is_active)
select p.id, 'super_admin', true
from public.profiles p
where p.role = 'admin'
on conflict (user_id) do nothing;

create or replace function public.current_admin_role()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select m.role
  from public.admin_memberships m
  where m.user_id = (select auth.uid())
    and m.is_active
$$;

create or replace function public.has_admin_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.admin_memberships m
    where m.user_id = (select auth.uid())
      and m.is_active
      and case p_permission
        when 'content.edit' then m.role in ('super_admin', 'content_admin')
        when 'content.review' then m.role in ('super_admin', 'reviewer')
        when 'content.publish' then m.role = 'super_admin'
        when 'admins.manage' then m.role = 'super_admin'
        when 'audit.read' then m.role = 'super_admin'
        when 'system.manage' then m.role = 'super_admin'
        else false
      end
  )
$$;

-- Keep existing admin checks compatible while making membership state authoritative.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.has_admin_permission('system.manage')
$$;

revoke all on function public.current_admin_role() from public, anon;
revoke all on function public.has_admin_permission(text) from public, anon;
revoke all on function public.is_admin() from public;
grant execute on function public.current_admin_role() to authenticated;
grant execute on function public.has_admin_permission(text) to authenticated;
grant execute on function public.is_admin() to anon, authenticated;

create table if not exists public.deen_categories (
  id uuid primary key default gen_random_uuid(),
  content_type text not null check (content_type in ('dhikr', 'dua')),
  slug text not null check (char_length(btrim(slug)) between 1 and 100),
  display_order integer not null default 0,
  deleted_at timestamptz,
  deleted_by uuid references public.profiles(id) on delete set null,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (content_type, slug),
  unique (id, content_type)
);

create table if not exists public.deen_category_translations (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.deen_categories(id) on delete cascade,
  locale text not null check (locale ~ '^[a-z]{2,3}(-[A-Z]{2})?$'),
  name text not null check (char_length(btrim(name)) between 1 and 160),
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (category_id, locale)
);

insert into public.deen_categories (content_type, slug, display_order)
values
  ('dhikr', 'morning', 1),
  ('dhikr', 'evening', 2),
  ('dhikr', 'morning-and-evening', 3),
  ('dua', 'quranic-duas', 1),
  ('dua', 'prophetic-duas', 2),
  ('dua', 'morning-duas', 3),
  ('dua', 'evening-duas', 4),
  ('dua', 'before-sleeping', 5),
  ('dua', 'after-waking', 6),
  ('dua', 'before-eating', 7),
  ('dua', 'after-eating', 8),
  ('dua', 'travel', 9),
  ('dua', 'protection', 10),
  ('dua', 'forgiveness', 11),
  ('dua', 'family', 12),
  ('dua', 'knowledge', 13),
  ('dua', 'difficulties', 14),
  ('dua', 'health-and-wellbeing', 15),
  ('dua', 'daily-life', 16),
  ('dua', 'other', 17)
on conflict (content_type, slug) do nothing;

insert into public.deen_category_translations (category_id, locale, name)
select c.id, 'en', initcap(replace(c.slug, '-', ' '))
from public.deen_categories c
where c.content_type in ('dhikr', 'dua') and c.deleted_at is null
on conflict (category_id, locale) do nothing;

create table if not exists public.deen_entries (
  id uuid primary key default gen_random_uuid(),
  content_type text not null check (content_type in ('dhikr', 'dua')),
  category_id uuid,
  slug text not null check (char_length(btrim(slug)) between 1 and 160),
  recommended_repetitions smallint check (
    recommended_repetitions is null or recommended_repetitions between 1 and 10000
  ),
  status text not null default 'draft'
    check (status in ('draft', 'in_review', 'approved', 'rejected', 'published', 'unpublished', 'archived')),
  version integer not null default 1 check (version > 0),
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  published_by uuid references public.profiles(id) on delete set null,
  published_at timestamptz,
  deleted_by uuid references public.profiles(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (content_type, slug),
  foreign key (category_id, content_type)
    references public.deen_categories(id, content_type)
    on delete set null (category_id)
);

create table if not exists public.deen_entry_translations (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.deen_entries(id) on delete cascade,
  locale text not null check (locale ~ '^[a-z]{2,3}(-[A-Z]{2})?$'),
  title text not null check (char_length(btrim(title)) between 1 and 240),
  short_description text not null default '',
  arabic_text text not null default '',
  transliteration text not null default '',
  translation text not null default '',
  explanation text not null default '',
  context text not null default '',
  usage_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (entry_id, locale),
  unique (entry_id, id)
);

alter table public.deen_entries
  add column if not exists timing text not null default '',
  add column if not exists recommended_time text not null default '',
  add column if not exists counter_enabled boolean not null default false,
  add column if not exists virtue_description text not null default '',
  add column if not exists virtue_reference text not null default '',
  add column if not exists featured_image_path text,
  add column if not exists verification_status text not null default 'unverified'
    check (verification_status in ('unverified', 'verified', 'needs_review'));
alter table public.deen_entry_translations
  add column if not exists short_description text not null default '';

create table if not exists public.sunnah_entry_translations (
  id uuid primary key default gen_random_uuid(),
  sunnah_entry_id uuid not null references public.sunnah_entries(id) on delete cascade,
  locale text not null check (locale ~ '^[a-z]{2,3}(-[A-Z]{2})?$'),
  english_translation text not null default '',
  transliteration text not null default '',
  pronunciation_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (sunnah_entry_id, locale)
);

create table if not exists public.sunnah_source_references (
  id uuid primary key default gen_random_uuid(),
  sunnah_entry_id uuid not null references public.sunnah_entries(id) on delete cascade,
  source_type text not null default 'hadith'
    check (source_type in ('quran', 'hadith', 'scholarly_explanation', 'other')),
  source_name text not null check (char_length(btrim(source_name)) between 1 and 200),
  source_work text not null default '',
  chapter text not null default '',
  narrator text not null default '',
  reference_text text not null check (char_length(btrim(reference_text)) between 1 and 500),
  edition text not null default '',
  numbering_system text not null default '',
  translator text not null default '',
  source_url text check (source_url is null or source_url ~ '^https://'),
  position integer not null default 0,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.sunnah_related_entries (
  sunnah_entry_id uuid not null references public.sunnah_entries(id) on delete cascade,
  related_entry_id uuid not null references public.sunnah_entries(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (sunnah_entry_id, related_entry_id),
  check (sunnah_entry_id <> related_entry_id)
);

create table if not exists public.deen_source_references (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.deen_entries(id) on delete cascade,
  source_type text not null default 'other'
    check (source_type in ('quran', 'hadith', 'scholarly_work', 'other')),
  source_name text not null check (char_length(btrim(source_name)) between 1 and 200),
  source_work text not null default '',
  chapter text not null default '',
  narrator text not null default '',
  surah_name text not null default '',
  surah_number smallint check (surah_number is null or surah_number between 1 and 114),
  ayah_number smallint check (ayah_number is null or ayah_number > 0),
  reference_text text not null check (char_length(btrim(reference_text)) between 1 and 500),
  edition text not null default '',
  numbering_system text not null default '',
  translator text not null default '',
  author text not null default '',
  publication_details text not null default '',
  verification_notes text not null default '',
  source_url text check (source_url is null or source_url ~ '^https://'),
  position integer not null default 0,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (entry_id, id)
);

create table if not exists public.deen_grading_opinions (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.deen_entries(id) on delete cascade,
  source_reference_id uuid,
  grade text not null check (grade in ('sahih', 'hasan', 'daif', 'mawdu', 'other')),
  scholar_name text not null check (char_length(btrim(scholar_name)) between 1 and 200),
  opinion text not null default '',
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (entry_id, source_reference_id)
    references public.deen_source_references(entry_id, id)
    on delete set null (source_reference_id)
);

create table if not exists public.deen_audio_assets (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.deen_entries(id) on delete cascade,
  translation_id uuid,
  locale text not null check (locale ~ '^[a-z]{2,3}(-[A-Z]{2})?$'),
  audio_url text,
  storage_bucket text,
  storage_path text,
  reciter text not null default '',
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  mime_type text,
  file_size_bytes bigint check (file_size_bytes is null or file_size_bytes >= 0),
  checksum text,
  position integer not null default 0,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (storage_path is null or storage_path !~ '(^/|(^|/)\.\.?(/|$))'),
  check (audio_url is null or audio_url ~ '^https://'),
  check ((storage_bucket is null) = (storage_path is null)),
  check (audio_url is not null or (storage_bucket is not null and storage_path is not null)),
  foreign key (entry_id, translation_id)
    references public.deen_entry_translations(entry_id, id)
    on delete set null (translation_id)
);

create table if not exists public.deen_media_assets (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid references public.deen_entries(id) on delete cascade,
  sunnah_entry_id uuid references public.sunnah_entries(id) on delete cascade,
  media_type text not null check (media_type in ('image', 'audio')),
  storage_bucket text not null default 'deen-media',
  storage_path text not null unique,
  original_filename text not null check (char_length(original_filename) between 1 and 255),
  mime_type text not null check (
    (media_type = 'image' and mime_type in ('image/jpeg', 'image/png', 'image/webp'))
    or (media_type = 'audio' and mime_type in ('audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/ogg'))
  ),
  file_size_bytes bigint not null check (file_size_bytes between 1 and 26214400),
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (num_nonnulls(entry_id, sunnah_entry_id) = 1),
  check (storage_bucket = 'deen-media'),
  check (storage_path !~ '(^/|(^|/)\.\.?(/|$))')
);

create table if not exists public.deen_entry_versions (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.deen_entries(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  snapshot jsonb not null,
  change_summary text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (entry_id, version_number)
);

create table if not exists public.deen_review_records (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.deen_entries(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  reviewer_id uuid references public.profiles(id) on delete set null,
  decision text not null check (decision in ('approved', 'rejected')),
  comments text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.deen_audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  entity_table text not null,
  entity_id text,
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.deen_entry_bookmarks (
  user_id uuid not null references public.profiles(id) on delete cascade,
  entry_id uuid not null references public.deen_entries(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, entry_id)
);

-- Add revision and soft-delete metadata to the canonical Sunnah table in place.
alter table public.sunnah_entries
  add column if not exists updated_by uuid references public.profiles(id) on delete set null,
  add column if not exists version integer not null default 1,
  add column if not exists published_at timestamptz,
  add column if not exists published_by uuid references public.profiles(id) on delete set null,
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references public.profiles(id) on delete set null,
  add column if not exists source_type text not null default 'other'
    check (source_type in ('quran', 'hadith', 'scholarly_explanation', 'other')),
  add column if not exists chapter text not null default '',
  add column if not exists narrator text not null default '',
  add column if not exists arabic_source_reference text not null default '',
  add column if not exists english_source_reference text not null default '',
  add column if not exists grading_authority text not null default '',
  add column if not exists verification_notes text not null default '',
  add column if not exists verification_status text not null default 'unverified'
    check (verification_status in ('unverified', 'verified', 'needs_review')),
  add column if not exists tags text[] not null default '{}',
  add column if not exists benefits text not null default '',
  add column if not exists practical_application text not null default '',
  add column if not exists when_to_practice text not null default '',
  add column if not exists reward_text text not null default '',
  add column if not exists reward_reference text not null default '',
  add column if not exists featured_image_path text;

update public.sunnah_entries
set verification_status = 'verified'
where status = 'published' and published = true and verification_status = 'unverified';

alter table public.sunnah_entries alter column status set default 'draft';
alter table public.sunnah_entries alter column published set default false;
alter table public.sunnah_entries drop constraint if exists sunnah_entries_status_check;
alter table public.sunnah_entries
  add constraint sunnah_entries_status_check
  check (status in ('draft', 'review', 'approved', 'rejected', 'published', 'unpublished', 'archived'));
update public.sunnah_entries
set published_at = coalesce(published_at, updated_at, created_at)
where published = true and status = 'published' and published_at is null;

create table if not exists public.sunnah_entry_versions (
  id uuid primary key default gen_random_uuid(),
  sunnah_entry_id uuid not null references public.sunnah_entries(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  snapshot jsonb not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (sunnah_entry_id, version_number)
);

create table if not exists public.sunnah_entry_reviews (
  id uuid primary key default gen_random_uuid(),
  sunnah_entry_id uuid not null references public.sunnah_entries(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  reviewer_id uuid references public.profiles(id) on delete set null,
  decision text not null check (decision in ('approved', 'rejected')),
  comments text not null default '',
  created_at timestamptz not null default now()
);

insert into public.sunnah_entry_versions
  (sunnah_entry_id, version_number, snapshot, created_by, created_at)
select s.id, s.version, to_jsonb(s), s.updated_by, coalesce(s.updated_at, s.created_at, now())
from public.sunnah_entries s
on conflict (sunnah_entry_id, version_number) do nothing;

create index if not exists deen_categories_type_idx
  on public.deen_categories(content_type, display_order, slug) where deleted_at is null;
create index if not exists deen_entries_public_idx
  on public.deen_entries(content_type, category_id, created_at desc)
  where status = 'published' and deleted_at is null;
create index if not exists deen_entries_workflow_idx
  on public.deen_entries(status, updated_at desc) where deleted_at is null;
create index if not exists deen_translations_locale_idx
  on public.deen_entry_translations(locale, entry_id);
create index if not exists deen_category_translations_locale_idx
  on public.deen_category_translations(locale, category_id);
create index if not exists deen_sources_entry_idx
  on public.deen_source_references(entry_id, position);
create index if not exists deen_grades_entry_idx
  on public.deen_grading_opinions(entry_id, created_at);
create index if not exists deen_audio_entry_idx
  on public.deen_audio_assets(entry_id, locale, position);
create index if not exists deen_versions_entry_idx
  on public.deen_entry_versions(entry_id, version_number desc);
create index if not exists deen_reviews_entry_idx
  on public.deen_review_records(entry_id, created_at desc);
create index if not exists deen_audit_entity_idx
  on public.deen_audit_logs(entity_table, entity_id, created_at desc);
create index if not exists sunnah_versions_entry_idx
  on public.sunnah_entry_versions(sunnah_entry_id, version_number desc);
create index if not exists sunnah_reviews_entry_idx
  on public.sunnah_entry_reviews(sunnah_entry_id, created_at desc);

create or replace function public.is_deen_entry_public(p_entry_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.deen_entries e
    where e.id = p_entry_id and e.status = 'published' and e.deleted_at is null
  )
$$;

create or replace function public.is_sunnah_entry_public(p_entry_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.sunnah_entries s
    where s.id = p_entry_id and s.published and s.status = 'published' and s.deleted_at is null
  )
$$;

create or replace function public.can_edit_deen_entry(p_entry_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.has_admin_permission('content.edit')
    and exists (
      select 1 from public.deen_entries e
      where e.id = p_entry_id
        and e.deleted_at is null
        and (
          public.has_admin_permission('content.publish')
          or e.status in ('draft', 'rejected', 'unpublished')
        )
    )
$$;

create or replace function public.can_edit_sunnah_entry(p_entry_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.has_admin_permission('content.edit')
    and exists (
      select 1 from public.sunnah_entries s
      where s.id = p_entry_id
        and s.deleted_at is null
        and (
          public.has_admin_permission('content.publish')
          or s.status in ('draft', 'rejected', 'unpublished')
        )
    )
$$;

revoke all on function public.is_deen_entry_public(uuid) from public;
revoke all on function public.is_sunnah_entry_public(uuid) from public;
revoke all on function public.can_edit_deen_entry(uuid) from public, anon;
revoke all on function public.can_edit_sunnah_entry(uuid) from public, anon;
grant execute on function public.is_deen_entry_public(uuid) to anon, authenticated;
grant execute on function public.is_sunnah_entry_public(uuid) to anon, authenticated;
grant execute on function public.can_edit_deen_entry(uuid) to authenticated;
grant execute on function public.can_edit_sunnah_entry(uuid) to authenticated;

create or replace function public.set_deen_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end
$$;

create or replace function public.guard_deen_entry_workflow()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    if not public.has_admin_permission('content.edit') then
      raise exception 'Permission denied: content.edit';
    end if;
    new.created_by := auth.uid();
    new.updated_by := auth.uid();
    new.status := 'draft';
    new.version := 1;
    new.published_at := null;
    new.published_by := null;
    new.deleted_at := null;
    new.deleted_by := null;
    return new;
  end if;

  if public.has_admin_permission('content.publish') then
    new.updated_by := auth.uid();
    new.version := old.version + 1;
    if new.status = 'published' then
      new.published_at := coalesce(new.published_at, now());
      new.published_by := auth.uid();
    elsif old.status = 'published' and new.status <> 'published' then
      new.published_at := null;
      new.published_by := null;
    end if;
    if new.deleted_at is distinct from old.deleted_at then
      new.deleted_by := case when new.deleted_at is null then null else auth.uid() end;
    end if;
    return new;
  end if;

  if public.has_admin_permission('content.edit')
     and old.deleted_at is null
     and old.status in ('draft', 'rejected', 'unpublished')
     and new.status = old.status
     and new.published_at is not distinct from old.published_at
     and new.published_by is not distinct from old.published_by
     and new.deleted_at is not distinct from old.deleted_at then
    new.updated_by := auth.uid();
    new.version := old.version + 1;
    return new;
  end if;

  if public.has_admin_permission('content.edit')
     and old.deleted_at is null
     and old.status in ('draft', 'rejected', 'unpublished')
     and new.status = 'in_review'
     and new.published_at is not distinct from old.published_at
     and new.published_by is not distinct from old.published_by
     and new.deleted_at is not distinct from old.deleted_at
     and to_jsonb(new) - array['status', 'verification_status', 'updated_at', 'updated_by', 'version']
         = to_jsonb(old) - array['status', 'verification_status', 'updated_at', 'updated_by', 'version'] then
    new.updated_by := auth.uid();
    new.version := old.version + 1;
    return new;
  end if;

  if public.has_admin_permission('content.edit')
     and old.deleted_at is null
     and old.status <> 'published'
     and new.status = old.status
     and new.published_at is not distinct from old.published_at
     and new.published_by is not distinct from old.published_by
     and new.deleted_at is not null
     and to_jsonb(new) - array['deleted_at', 'deleted_by', 'updated_at', 'updated_by', 'version']
         = to_jsonb(old) - array['deleted_at', 'deleted_by', 'updated_at', 'updated_by', 'version'] then
    new.deleted_by := auth.uid();
    new.updated_by := auth.uid();
    new.version := old.version + 1;
    return new;
  end if;

  if public.has_admin_permission('content.review')
     and old.status = 'in_review'
     and new.status in ('approved', 'rejected')
     and new.published_at is not distinct from old.published_at
     and new.published_by is not distinct from old.published_by
     and new.deleted_at is not distinct from old.deleted_at
     and to_jsonb(new) - array['status', 'verification_status', 'updated_at', 'updated_by', 'version']
         = to_jsonb(old) - array['status', 'verification_status', 'updated_at', 'updated_by', 'version'] then
    new.updated_by := auth.uid();
    new.version := old.version + 1;
    return new;
  end if;

  raise exception 'Permission denied for Deen content workflow transition';
end
$$;

create or replace function public.capture_deen_entry_version()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_snapshot jsonb;
begin
  select jsonb_build_object(
    'entry', to_jsonb(e),
    'translations', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.locale)
      from public.deen_entry_translations t where t.entry_id = e.id
    ), '[]'::jsonb),
    'source_references', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.position, r.id)
      from public.deen_source_references r where r.entry_id = e.id
    ), '[]'::jsonb),
    'grading_opinions', coalesce((
      select jsonb_agg(to_jsonb(g) order by g.created_at, g.id)
      from public.deen_grading_opinions g where g.entry_id = e.id
    ), '[]'::jsonb),
    'audio_assets', coalesce((
      select jsonb_agg(to_jsonb(a) order by a.locale, a.position, a.id)
      from public.deen_audio_assets a where a.entry_id = e.id
    ), '[]'::jsonb)
  )
  into v_snapshot
  from public.deen_entries e
  where e.id = new.id;

  insert into public.deen_entry_versions
    (entry_id, version_number, snapshot, change_summary, created_by)
  values (new.id, new.version, v_snapshot, '', coalesce(new.updated_by, auth.uid()))
  on conflict (entry_id, version_number) do nothing;
  return new;
end
$$;

create or replace function public.touch_deen_parent_for_version()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_entry_id uuid;
begin
  if tg_op = 'DELETE' then
    v_entry_id := old.entry_id;
  else
    v_entry_id := new.entry_id;
  end if;
  update public.deen_entries set updated_at = now() where id = v_entry_id;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end
$$;

create or replace function public.touch_sunnah_parent_for_version()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_entry_id uuid;
begin
  if tg_op = 'DELETE' then
    v_entry_id := coalesce(
      nullif(to_jsonb(old) ->> 'sunnah_entry_id', '')::uuid,
      nullif(to_jsonb(old) ->> 'related_entry_id', '')::uuid
    );
  else
    v_entry_id := coalesce(
      nullif(to_jsonb(new) ->> 'sunnah_entry_id', '')::uuid,
      nullif(to_jsonb(new) ->> 'related_entry_id', '')::uuid
    );
  end if;
  update public.sunnah_entries set updated_at = now() where id = v_entry_id;
  if tg_table_name = 'sunnah_related_entries' then
    if tg_op = 'DELETE' then
      update public.sunnah_entries set updated_at = now()
      where id = nullif(to_jsonb(old) ->> 'related_entry_id', '')::uuid;
    else
      update public.sunnah_entries set updated_at = now()
      where id = nullif(to_jsonb(new) ->> 'related_entry_id', '')::uuid;
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end
$$;

create or replace function public.guard_sunnah_entry_workflow()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    if not public.has_admin_permission('content.edit') then
      raise exception 'Permission denied: content.edit';
    end if;
    new.created_by := auth.uid();
    new.updated_by := auth.uid();
    new.version := 1;
    if not public.has_admin_permission('content.publish') then
      new.status := 'draft';
      new.published := false;
      new.published_at := null;
      new.published_by := null;
    elsif new.published or new.status = 'published' then
      new.status := 'published';
      new.published := true;
      new.published_at := coalesce(new.published_at, now());
      new.published_by := auth.uid();
    end if;
    new.deleted_at := null;
    new.deleted_by := null;
    return new;
  end if;

  if public.has_admin_permission('content.publish') then
    new.updated_by := auth.uid();
    new.version := old.version + 1;
    if new.status = 'published' or new.published then
      new.status := 'published';
      new.published := true;
      new.published_at := coalesce(new.published_at, now());
      new.published_by := auth.uid();
    elsif old.status = 'published' or old.published then
      new.published_at := null;
      new.published_by := null;
    end if;
    if new.deleted_at is distinct from old.deleted_at then
      new.deleted_by := case when new.deleted_at is null then null else auth.uid() end;
    end if;
    return new;
  end if;

  if public.has_admin_permission('content.edit')
     and old.deleted_at is null
     and old.status in ('draft', 'rejected', 'unpublished')
     and new.status = old.status
     and new.published = false
     and new.deleted_at is not distinct from old.deleted_at then
    new.updated_by := auth.uid();
    new.version := old.version + 1;
    return new;
  end if;

  if public.has_admin_permission('content.edit')
     and old.deleted_at is null
     and old.status in ('draft', 'rejected', 'unpublished')
     and new.status = 'review'
     and new.published = false
     and new.deleted_at is not distinct from old.deleted_at
     and to_jsonb(new) - array['status', 'updated_at', 'updated_by', 'version']
         = to_jsonb(old) - array['status', 'updated_at', 'updated_by', 'version'] then
    new.updated_by := auth.uid();
    new.version := old.version + 1;
    return new;
  end if;

  if public.has_admin_permission('content.edit')
     and old.deleted_at is null
     and old.status <> 'published'
     and new.status = old.status
     and new.published = old.published
     and new.deleted_at is not null
     and to_jsonb(new) - array['deleted_at', 'deleted_by', 'updated_at', 'updated_by', 'version']
         = to_jsonb(old) - array['deleted_at', 'deleted_by', 'updated_at', 'updated_by', 'version'] then
    new.deleted_by := auth.uid();
    new.updated_by := auth.uid();
    new.version := old.version + 1;
    return new;
  end if;

  if public.has_admin_permission('content.review')
     and old.status = 'in_review'
     and new.status = 'in_review'
     and new.published = false
     and new.deleted_at is not distinct from old.deleted_at
     and to_jsonb(new) - array['updated_at', 'updated_by', 'version']
         = to_jsonb(old) - array['updated_at', 'updated_by', 'version'] then
    new.updated_by := auth.uid();
    new.version := old.version + 1;
    return new;
  end if;

  if public.has_admin_permission('content.review')
     and old.status = 'review'
     and new.status = 'review'
     and new.published = false
     and new.deleted_at is not distinct from old.deleted_at
     and to_jsonb(new) - array['updated_at', 'updated_by', 'version']
         = to_jsonb(old) - array['updated_at', 'updated_by', 'version'] then
    new.updated_by := auth.uid();
    new.version := old.version + 1;
    return new;
  end if;

  if public.has_admin_permission('content.review')
     and old.status = 'review'
     and new.status in ('approved', 'rejected')
     and new.published = false
     and new.deleted_at is not distinct from old.deleted_at
     and to_jsonb(new) - array['status', 'verification_status', 'updated_at', 'updated_by', 'version']
         = to_jsonb(old) - array['status', 'verification_status', 'updated_at', 'updated_by', 'version'] then
    new.updated_by := auth.uid();
    new.version := old.version + 1;
    return new;
  end if;

  raise exception 'Permission denied for Sunnah content workflow transition';
end
$$;

create or replace function public.capture_sunnah_entry_version()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.sunnah_entry_versions
    (sunnah_entry_id, version_number, snapshot, created_by)
  values (new.id, new.version, to_jsonb(new), auth.uid())
  on conflict (sunnah_entry_id, version_number) do nothing;
  return new;
end
$$;

create or replace function public.write_deen_audit_log()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_before jsonb;
  v_after jsonb;
  v_id text;
begin
  if tg_op <> 'INSERT' then v_before := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_after := to_jsonb(new); end if;
  v_id := coalesce(v_after ->> 'id', v_after ->> 'user_id',
                   v_before ->> 'id', v_before ->> 'user_id');
  insert into public.deen_audit_logs
    (actor_id, entity_table, entity_id, action, before_data, after_data)
  values ((select auth.uid()), tg_table_name, v_id, tg_op, v_before, v_after);
  if tg_op = 'DELETE' then return old; end if;
  return new;
end
$$;

create or replace function public.submit_deen_entry_for_review(
  p_entry_id uuid,
  p_change_summary text default ''
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_entry public.deen_entries%rowtype;
  v_version integer;
begin
  if not public.has_admin_permission('content.edit') then
    raise exception 'Permission denied: content.edit';
  end if;
  select * into v_entry from public.deen_entries
  where id = p_entry_id for update;
  if not found or v_entry.deleted_at is not null
     or v_entry.status not in ('draft', 'rejected', 'unpublished') then
    raise exception 'Entry is not available for review';
  end if;
  if not exists (
    select 1 from public.deen_entry_translations t
    where t.entry_id = p_entry_id and t.locale = 'en'
      and length(btrim(t.title)) > 0
      and length(btrim(t.arabic_text)) > 0
      and length(btrim(t.translation)) > 0
  ) or not exists (
    select 1 from public.deen_source_references r
    where r.entry_id = p_entry_id and length(btrim(r.reference_text)) > 0
  ) or (v_entry.content_type = 'dhikr' and v_entry.counter_enabled
      and v_entry.recommended_repetitions is null) then
    raise exception 'Complete the English translation, Arabic text, source reference, and repetition count before review';
  end if;

  update public.deen_entries
  set status = 'in_review', updated_by = auth.uid()
  where id = p_entry_id
  returning version into v_version;

  insert into public.deen_entry_versions
    (entry_id, version_number, snapshot, change_summary, created_by)
  select
    e.id,
    v_version,
    jsonb_build_object(
      'entry', to_jsonb(e),
      'translations', coalesce((
        select jsonb_agg(to_jsonb(t) order by t.locale)
        from public.deen_entry_translations t where t.entry_id = e.id
      ), '[]'::jsonb),
      'source_references', coalesce((
        select jsonb_agg(to_jsonb(r) order by r.position, r.id)
        from public.deen_source_references r where r.entry_id = e.id
      ), '[]'::jsonb),
      'grading_opinions', coalesce((
        select jsonb_agg(to_jsonb(g) order by g.created_at, g.id)
        from public.deen_grading_opinions g where g.entry_id = e.id
      ), '[]'::jsonb),
      'audio_assets', coalesce((
        select jsonb_agg(to_jsonb(a) order by a.locale, a.position, a.id)
        from public.deen_audio_assets a where a.entry_id = e.id
      ), '[]'::jsonb)
    ),
    coalesce(p_change_summary, ''),
    auth.uid()
  from public.deen_entries e where e.id = p_entry_id
  on conflict (entry_id, version_number) do nothing;
  return v_version;
end
$$;

create or replace function public.review_deen_entry(
  p_entry_id uuid,
  p_decision text,
  p_comments text default ''
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_version integer;
begin
  if not public.has_admin_permission('content.review') then
    raise exception 'Permission denied: content.review';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected';
  end if;
  update public.deen_entries
  set status = p_decision,
      verification_status = case when p_decision = 'approved' then 'verified' else verification_status end,
      updated_by = auth.uid()
  where id = p_entry_id and status = 'in_review' and deleted_at is null
  returning version into v_version;
  if not found then
    raise exception 'Entry is not awaiting review';
  end if;
  insert into public.deen_review_records
    (entry_id, version_number, reviewer_id, decision, comments)
  values (p_entry_id, v_version, auth.uid(), p_decision, coalesce(p_comments, ''));
end
$$;

create or replace function public.publish_deen_entry(p_entry_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.has_admin_permission('content.publish') then
    raise exception 'Permission denied: content.publish';
  end if;
  if not exists (
    select 1 from public.deen_entries e
    where e.id = p_entry_id and e.status = 'approved'
      and e.deleted_at is null and e.verification_status = 'verified'
      and exists (
        select 1 from public.deen_entry_translations t
        where t.entry_id = e.id and t.locale = 'en'
          and length(btrim(t.title)) > 0
          and length(btrim(t.arabic_text)) > 0
          and length(btrim(t.translation)) > 0
      )
      and exists (
        select 1 from public.deen_source_references r
        where r.entry_id = e.id and length(btrim(r.reference_text)) > 0
      )
      and (e.content_type <> 'dhikr' or not e.counter_enabled or e.recommended_repetitions is not null)
  ) then
    raise exception 'Entry must be approved, verified, translated, referenced, and complete before publication';
  end if;
  update public.deen_entries
  set status = 'published', published_at = now(), published_by = auth.uid(),
      updated_by = auth.uid()
  where id = p_entry_id and status = 'approved' and deleted_at is null;
  if not found then
    raise exception 'Only approved, non-deleted entries can be published';
  end if;
end
$$;

create or replace function public.unpublish_deen_entry(p_entry_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.has_admin_permission('content.publish') then
    raise exception 'Permission denied: content.publish';
  end if;
  update public.deen_entries
  set status = 'unpublished', published_at = null, published_by = null, updated_by = auth.uid()
  where id = p_entry_id and status = 'published' and deleted_at is null;
  if not found then
    raise exception 'Only published, non-deleted entries can be unpublished';
  end if;
end
$$;

create or replace function public.soft_delete_deen_entry(p_entry_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.has_admin_permission('content.edit') then
    raise exception 'Permission denied: content.edit';
  end if;
  update public.deen_entries
  set deleted_at = now(), deleted_by = auth.uid(), updated_by = auth.uid()
  where id = p_entry_id and deleted_at is null
    and (status <> 'published' or public.has_admin_permission('content.publish'));
  if not found then
    raise exception 'Entry is not available for soft deletion';
  end if;
end
$$;

create or replace function public.review_sunnah_entry(
  p_entry_id uuid,
  p_decision text,
  p_comments text default ''
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_version integer;
begin
  if not public.has_admin_permission('content.review') then
    raise exception 'Permission denied: content.review';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected';
  end if;
  update public.sunnah_entries
  set status = p_decision, published = false,
      verification_status = case when p_decision = 'approved' then 'verified' else verification_status end
  where id = p_entry_id and status = 'review' and deleted_at is null
  returning version into v_version;
  if not found then
    raise exception 'Sunnah entry is not awaiting review';
  end if;
  insert into public.sunnah_entry_reviews
    (sunnah_entry_id, version_number, reviewer_id, decision, comments)
  values (p_entry_id, v_version, auth.uid(), p_decision, coalesce(p_comments, ''));
end
$$;

create or replace function public.submit_sunnah_entry_for_review(
  p_entry_id uuid,
  p_change_summary text default ''
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_version integer;
begin
  if not public.has_admin_permission('content.edit') then
    raise exception 'Permission denied: content.edit';
  end if;
  if not exists (
    select 1 from public.sunnah_entries s
    where s.id = p_entry_id and s.deleted_at is null
      and length(btrim(s.title)) > 0
      and length(btrim(s.arabic)) > 0
      and length(btrim(s.english)) > 0
      and length(btrim(s.reference)) > 0
  ) then
    raise exception 'Complete the Arabic text, translation, and source reference before review';
  end if;
  update public.sunnah_entries
  set status = 'review', published = false
  where id = p_entry_id and status in ('draft', 'rejected', 'unpublished')
    and deleted_at is null
  returning version into v_version;
  if not found then
    raise exception 'Sunnah entry is not available for review';
  end if;
  update public.sunnah_entry_versions
  set snapshot = snapshot || jsonb_build_object('change_summary', coalesce(p_change_summary, ''))
  where sunnah_entry_id = p_entry_id and version_number = v_version;
  return v_version;
end
$$;

create or replace function public.publish_sunnah_entry(p_entry_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.has_admin_permission('content.publish') then
    raise exception 'Permission denied: content.publish';
  end if;
  if not exists (
    select 1 from public.sunnah_entries s
    where s.id = p_entry_id and s.status = 'approved'
      and s.deleted_at is null and s.verification_status = 'verified'
      and length(btrim(s.title)) > 0
      and length(btrim(s.arabic)) > 0
      and length(btrim(s.english)) > 0
      and length(btrim(s.reference)) > 0
  ) then
    raise exception 'Sunnah entry must be approved, verified, and complete before publication';
  end if;
  update public.sunnah_entries
  set status = 'published', published = true, published_at = now(),
      published_by = auth.uid()
  where id = p_entry_id and status = 'approved' and deleted_at is null;
  if not found then
    raise exception 'Only approved, non-deleted Sunnah entries can be published';
  end if;
end
$$;

create or replace function public.unpublish_sunnah_entry(p_entry_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.has_admin_permission('content.publish') then
    raise exception 'Permission denied: content.publish';
  end if;
  update public.sunnah_entries
  set status = 'unpublished', published = false, published_at = null,
      published_by = null, updated_by = auth.uid()
  where id = p_entry_id and status = 'published' and deleted_at is null;
  if not found then
    raise exception 'Only published, non-deleted Sunnah entries can be unpublished';
  end if;
end
$$;

create or replace function public.soft_delete_sunnah_entry(p_entry_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.has_admin_permission('content.edit') then
    raise exception 'Permission denied: content.edit';
  end if;
  update public.sunnah_entries
  set deleted_at = now(), deleted_by = auth.uid()
  where id = p_entry_id and deleted_at is null
    and (status <> 'published' or public.has_admin_permission('content.publish'));
  if not found then
    raise exception 'Sunnah entry is not available for soft deletion';
  end if;
end
$$;

create or replace function public.soft_delete_deen_category(p_category_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.has_admin_permission('admins.manage') then
    raise exception 'Permission denied: admins.manage';
  end if;
  if exists (
    select 1 from public.deen_entries
    where category_id = p_category_id and status = 'published' and deleted_at is null
  ) then
    raise exception 'Move or unpublish public entries before deleting this category';
  end if;
  update public.deen_entries
  set category_id = null, updated_by = auth.uid()
  where category_id = p_category_id and deleted_at is null;
  update public.deen_categories
  set deleted_at = now(), deleted_by = auth.uid(), updated_by = auth.uid(), updated_at = now()
  where id = p_category_id and deleted_at is null;
end
$$;

create or replace function public.prevent_last_deen_super_admin_removal()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if old.role = 'super_admin' and old.is_active
     and (new.role <> 'super_admin' or not new.is_active)
     and (select count(*) from public.admin_memberships
          where role = 'super_admin' and is_active) <= 1 then
    raise exception 'The last active super administrator cannot be removed';
  end if;
  if not new.is_active then
    new.deactivated_at := coalesce(new.deactivated_at, now());
  else
    new.deactivated_at := null;
  end if;
  new.updated_at := now();
  return new;
end
$$;

create or replace function public.guard_deen_category_write()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    if not public.has_admin_permission('content.edit') then
      raise exception 'Permission denied: content.edit';
    end if;
    new.created_by := auth.uid();
    if new.deleted_at is not null then
      raise exception 'Categories must be created active';
    end if;
  elsif new.deleted_at is distinct from old.deleted_at
     and not public.has_admin_permission('admins.manage') then
    raise exception 'Permission denied: admins.manage';
  end if;
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end
$$;

drop trigger if exists admin_memberships_updated on public.admin_memberships;
create trigger admin_memberships_updated before update on public.admin_memberships
for each row execute function public.prevent_last_deen_super_admin_removal();
drop trigger if exists deen_categories_write_guard on public.deen_categories;
create trigger deen_categories_write_guard before insert or update on public.deen_categories
for each row execute function public.guard_deen_category_write();
drop trigger if exists deen_categories_updated on public.deen_categories;
create trigger deen_categories_updated before update on public.deen_categories
for each row execute function public.set_updated_at();

drop trigger if exists deen_category_translations_updated on public.deen_category_translations;
create trigger deen_category_translations_updated before update on public.deen_category_translations
for each row execute function public.set_updated_at();
drop trigger if exists deen_entries_workflow_guard on public.deen_entries;
create trigger deen_entries_workflow_guard before insert or update on public.deen_entries
for each row execute function public.guard_deen_entry_workflow();
drop trigger if exists deen_entries_updated on public.deen_entries;
create trigger deen_entries_updated before update on public.deen_entries
for each row execute function public.set_updated_at();
drop trigger if exists deen_entry_translations_updated on public.deen_entry_translations;
create trigger deen_entry_translations_updated before update on public.deen_entry_translations
for each row execute function public.set_updated_at();
drop trigger if exists deen_entries_version_capture on public.deen_entries;
create trigger deen_entries_version_capture after insert or update on public.deen_entries
for each row execute function public.capture_deen_entry_version();
drop trigger if exists deen_entry_translations_version on public.deen_entry_translations;
create trigger deen_entry_translations_version after insert or update or delete on public.deen_entry_translations
for each row execute function public.touch_deen_parent_for_version();
drop trigger if exists deen_source_references_version on public.deen_source_references;
create trigger deen_source_references_version after insert or update or delete on public.deen_source_references
for each row execute function public.touch_deen_parent_for_version();
drop trigger if exists deen_grading_opinions_version on public.deen_grading_opinions;
create trigger deen_grading_opinions_version after insert or update or delete on public.deen_grading_opinions
for each row execute function public.touch_deen_parent_for_version();
drop trigger if exists deen_audio_assets_version on public.deen_audio_assets;
create trigger deen_audio_assets_version after insert or update or delete on public.deen_audio_assets
for each row execute function public.touch_deen_parent_for_version();

drop trigger if exists sunnah_entries_workflow_guard on public.sunnah_entries;
create trigger sunnah_entries_workflow_guard before insert or update on public.sunnah_entries
for each row execute function public.guard_sunnah_entry_workflow();
drop trigger if exists sunnah_entries_version_capture on public.sunnah_entries;
create trigger sunnah_entries_version_capture after insert or update on public.sunnah_entries
for each row execute function public.capture_sunnah_entry_version();
drop trigger if exists sunnah_translations_updated on public.sunnah_entry_translations;
create trigger sunnah_translations_updated before update on public.sunnah_entry_translations
for each row execute function public.set_updated_at();
drop trigger if exists sunnah_translations_version on public.sunnah_entry_translations;
create trigger sunnah_translations_version after insert or update or delete on public.sunnah_entry_translations
for each row execute function public.touch_sunnah_parent_for_version();
drop trigger if exists sunnah_source_references_version on public.sunnah_source_references;
create trigger sunnah_source_references_version after insert or update or delete on public.sunnah_source_references
for each row execute function public.touch_sunnah_parent_for_version();
drop trigger if exists sunnah_related_entries_version on public.sunnah_related_entries;
create trigger sunnah_related_entries_version after insert or update or delete on public.sunnah_related_entries
for each row execute function public.touch_sunnah_parent_for_version();
drop trigger if exists deen_media_assets_deen_version on public.deen_media_assets;
create trigger deen_media_assets_deen_version after insert or update or delete on public.deen_media_assets
for each row execute function public.touch_deen_parent_for_version();
drop trigger if exists deen_media_assets_sunnah_version on public.deen_media_assets;
create trigger deen_media_assets_sunnah_version after insert or update or delete on public.deen_media_assets
for each row execute function public.touch_sunnah_parent_for_version();

drop trigger if exists deen_entries_audit on public.deen_entries;
create trigger deen_entries_audit after insert or update or delete on public.deen_entries
for each row execute function public.write_deen_audit_log();
drop trigger if exists deen_categories_audit on public.deen_categories;
create trigger deen_categories_audit after insert or update or delete on public.deen_categories
for each row execute function public.write_deen_audit_log();
drop trigger if exists deen_category_translations_audit on public.deen_category_translations;
create trigger deen_category_translations_audit after insert or update or delete on public.deen_category_translations
for each row execute function public.write_deen_audit_log();
drop trigger if exists deen_entry_translations_audit on public.deen_entry_translations;
create trigger deen_entry_translations_audit after insert or update or delete on public.deen_entry_translations
for each row execute function public.write_deen_audit_log();
drop trigger if exists deen_source_references_audit on public.deen_source_references;
create trigger deen_source_references_audit after insert or update or delete on public.deen_source_references
for each row execute function public.write_deen_audit_log();
drop trigger if exists deen_grading_opinions_audit on public.deen_grading_opinions;
create trigger deen_grading_opinions_audit after insert or update or delete on public.deen_grading_opinions
for each row execute function public.write_deen_audit_log();
drop trigger if exists deen_audio_assets_audit on public.deen_audio_assets;
create trigger deen_audio_assets_audit after insert or update or delete on public.deen_audio_assets
for each row execute function public.write_deen_audit_log();
drop trigger if exists deen_media_assets_audit on public.deen_media_assets;
create trigger deen_media_assets_audit after insert or update or delete on public.deen_media_assets
for each row execute function public.write_deen_audit_log();
drop trigger if exists admin_memberships_audit on public.admin_memberships;
create trigger admin_memberships_audit after insert or update or delete on public.admin_memberships
for each row execute function public.write_deen_audit_log();
drop trigger if exists deen_reviews_audit on public.deen_review_records;
create trigger deen_reviews_audit after insert or update or delete on public.deen_review_records
for each row execute function public.write_deen_audit_log();
drop trigger if exists sunnah_entries_audit on public.sunnah_entries;
create trigger sunnah_entries_audit after insert or update or delete on public.sunnah_entries
for each row execute function public.write_deen_audit_log();
drop trigger if exists sunnah_translations_audit on public.sunnah_entry_translations;
create trigger sunnah_translations_audit after insert or update or delete on public.sunnah_entry_translations
for each row execute function public.write_deen_audit_log();
drop trigger if exists sunnah_sources_audit on public.sunnah_source_references;
create trigger sunnah_sources_audit after insert or update or delete on public.sunnah_source_references
for each row execute function public.write_deen_audit_log();
drop trigger if exists sunnah_related_audit on public.sunnah_related_entries;
create trigger sunnah_related_audit after insert or update or delete on public.sunnah_related_entries
for each row execute function public.write_deen_audit_log();
drop trigger if exists sunnah_reviews_audit on public.sunnah_entry_reviews;
create trigger sunnah_reviews_audit after insert or update or delete on public.sunnah_entry_reviews
for each row execute function public.write_deen_audit_log();

alter table public.admin_memberships enable row level security;
alter table public.deen_categories enable row level security;
alter table public.deen_category_translations enable row level security;
alter table public.deen_entries enable row level security;
alter table public.deen_entry_translations enable row level security;
alter table public.deen_source_references enable row level security;
alter table public.deen_grading_opinions enable row level security;
alter table public.deen_audio_assets enable row level security;
alter table public.deen_media_assets enable row level security;
alter table public.deen_entry_versions enable row level security;
alter table public.deen_review_records enable row level security;
alter table public.deen_audit_logs enable row level security;
alter table public.deen_entry_bookmarks enable row level security;
alter table public.sunnah_entry_versions enable row level security;
alter table public.sunnah_entry_reviews enable row level security;
alter table public.sunnah_entry_translations enable row level security;
alter table public.sunnah_source_references enable row level security;
alter table public.sunnah_related_entries enable row level security;

drop policy if exists admin_memberships_read on public.admin_memberships;
create policy admin_memberships_read on public.admin_memberships for select to authenticated
using (user_id = (select auth.uid()) or public.has_admin_permission('admins.manage'));
drop policy if exists admin_memberships_manage on public.admin_memberships;
create policy admin_memberships_manage on public.admin_memberships for all to authenticated
using (public.has_admin_permission('admins.manage'))
with check (public.has_admin_permission('admins.manage'));

drop policy if exists deen_categories_public_read on public.deen_categories;
create policy deen_categories_public_read on public.deen_categories for select to anon, authenticated
using (deleted_at is null);
drop policy if exists deen_categories_staff_read on public.deen_categories;
create policy deen_categories_staff_read on public.deen_categories for select to authenticated
using (public.has_admin_permission('content.edit') or public.has_admin_permission('content.review'));
drop policy if exists deen_categories_insert on public.deen_categories;
create policy deen_categories_insert on public.deen_categories for insert to authenticated
with check (public.has_admin_permission('content.edit') and deleted_at is null);
drop policy if exists deen_categories_update on public.deen_categories;
create policy deen_categories_update on public.deen_categories for update to authenticated
using (public.has_admin_permission('content.edit') and deleted_at is null)
with check (public.has_admin_permission('content.edit'));

drop policy if exists deen_category_translations_public_read on public.deen_category_translations;
create policy deen_category_translations_public_read on public.deen_category_translations
for select to anon, authenticated using (
  exists (select 1 from public.deen_categories c where c.id = category_id and c.deleted_at is null)
);
drop policy if exists deen_category_translations_staff_write on public.deen_category_translations;
create policy deen_category_translations_staff_write on public.deen_category_translations
for all to authenticated
using (public.has_admin_permission('content.edit'))
with check (public.has_admin_permission('content.edit'));

drop policy if exists deen_entries_public_read on public.deen_entries;
create policy deen_entries_public_read on public.deen_entries for select to anon, authenticated
using (status = 'published' and deleted_at is null);
drop policy if exists deen_entries_staff_read on public.deen_entries;
create policy deen_entries_staff_read on public.deen_entries for select to authenticated
using (public.has_admin_permission('content.edit')
    or public.has_admin_permission('content.review')
    or public.has_admin_permission('content.publish'));
drop policy if exists deen_entries_insert on public.deen_entries;
create policy deen_entries_insert on public.deen_entries for insert to authenticated
with check (public.has_admin_permission('content.edit') and status = 'draft' and deleted_at is null);
drop policy if exists deen_entries_update on public.deen_entries;
create policy deen_entries_update on public.deen_entries for update to authenticated
using (public.can_edit_deen_entry(id))
with check (
  public.has_admin_permission('content.edit')
  and (public.has_admin_permission('content.publish') or status in ('draft', 'rejected', 'unpublished'))
);

drop policy if exists deen_entry_translations_public_read on public.deen_entry_translations;
create policy deen_entry_translations_public_read on public.deen_entry_translations
for select to anon, authenticated using (public.is_deen_entry_public(entry_id));
drop policy if exists deen_entry_translations_staff_read on public.deen_entry_translations;
create policy deen_entry_translations_staff_read on public.deen_entry_translations
for select to authenticated using (
  public.has_admin_permission('content.edit')
  or public.has_admin_permission('content.review')
  or public.has_admin_permission('content.publish')
);
drop policy if exists deen_entry_translations_staff_write on public.deen_entry_translations;
create policy deen_entry_translations_staff_write on public.deen_entry_translations
for all to authenticated
using (public.can_edit_deen_entry(entry_id))
with check (public.can_edit_deen_entry(entry_id));

drop policy if exists deen_sources_public_read on public.deen_source_references;
create policy deen_sources_public_read on public.deen_source_references for select to anon, authenticated
using (public.is_deen_entry_public(entry_id));
drop policy if exists deen_sources_staff_read on public.deen_source_references;
create policy deen_sources_staff_read on public.deen_source_references for select to authenticated
using (public.has_admin_permission('content.edit')
    or public.has_admin_permission('content.review')
    or public.has_admin_permission('content.publish'));
drop policy if exists deen_sources_staff_write on public.deen_source_references;
create policy deen_sources_staff_write on public.deen_source_references for all to authenticated
using (public.can_edit_deen_entry(entry_id))
with check (public.can_edit_deen_entry(entry_id));

drop policy if exists deen_grades_public_read on public.deen_grading_opinions;
create policy deen_grades_public_read on public.deen_grading_opinions for select to anon, authenticated
using (public.is_deen_entry_public(entry_id));
drop policy if exists deen_grades_staff_read on public.deen_grading_opinions;
create policy deen_grades_staff_read on public.deen_grading_opinions for select to authenticated
using (public.has_admin_permission('content.edit')
    or public.has_admin_permission('content.review')
    or public.has_admin_permission('content.publish'));
drop policy if exists deen_grades_staff_write on public.deen_grading_opinions;
create policy deen_grades_staff_write on public.deen_grading_opinions for all to authenticated
using (public.can_edit_deen_entry(entry_id))
with check (public.can_edit_deen_entry(entry_id));

drop policy if exists deen_audio_public_read on public.deen_audio_assets;
create policy deen_audio_public_read on public.deen_audio_assets for select to anon, authenticated
using (public.is_deen_entry_public(entry_id));
drop policy if exists deen_audio_staff_read on public.deen_audio_assets;
create policy deen_audio_staff_read on public.deen_audio_assets for select to authenticated
using (public.has_admin_permission('content.edit')
    or public.has_admin_permission('content.review')
    or public.has_admin_permission('content.publish'));
drop policy if exists deen_audio_staff_write on public.deen_audio_assets;
create policy deen_audio_staff_write on public.deen_audio_assets for all to authenticated
using (public.can_edit_deen_entry(entry_id))
with check (public.can_edit_deen_entry(entry_id));

drop policy if exists deen_media_public_read on public.deen_media_assets;
create policy deen_media_public_read on public.deen_media_assets for select to anon, authenticated
using (
  (entry_id is not null and public.is_deen_entry_public(entry_id))
  or (sunnah_entry_id is not null and public.is_sunnah_entry_public(sunnah_entry_id))
);
drop policy if exists deen_media_staff_read on public.deen_media_assets;
create policy deen_media_staff_read on public.deen_media_assets for select to authenticated
using (public.has_admin_permission('content.edit')
    or public.has_admin_permission('content.review')
    or public.has_admin_permission('content.publish'));
drop policy if exists deen_media_staff_write on public.deen_media_assets;
create policy deen_media_staff_write on public.deen_media_assets for all to authenticated
using (public.has_admin_permission('content.edit'))
with check (public.has_admin_permission('content.edit'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'deen-media',
  'deen-media',
  false,
  26214400,
  array['image/jpeg', 'image/png', 'image/webp', 'audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/ogg']
)
on conflict (id) do update
set name = excluded.name,
    public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists deen_media_objects_read on storage.objects;
drop policy if exists deen_media_objects_public_read on storage.objects;
create policy deen_media_objects_public_read on storage.objects for select to anon, authenticated
using (
  bucket_id = 'deen-media'
  and (
    exists (
      select 1 from public.deen_media_assets m
      where m.storage_bucket = bucket_id and m.storage_path = name
        and (
          (m.entry_id is not null and public.is_deen_entry_public(m.entry_id))
          or (m.sunnah_entry_id is not null and public.is_sunnah_entry_public(m.sunnah_entry_id))
        )
    )
    or exists (
      select 1 from public.deen_audio_assets a
      where a.storage_bucket = bucket_id and a.storage_path = name
        and public.is_deen_entry_public(a.entry_id)
    )
  )
);
drop policy if exists deen_media_objects_staff_read on storage.objects;
create policy deen_media_objects_staff_read on storage.objects for select to authenticated
using (
  bucket_id = 'deen-media'
  and (
    public.has_admin_permission('content.edit')
    or public.has_admin_permission('content.review')
    or public.has_admin_permission('content.publish')
  )
);
drop policy if exists deen_media_objects_insert on storage.objects;
create policy deen_media_objects_insert on storage.objects for insert to authenticated
with check (bucket_id = 'deen-media' and public.has_admin_permission('content.edit'));
drop policy if exists deen_media_objects_update on storage.objects;
create policy deen_media_objects_update on storage.objects for update to authenticated
using (bucket_id = 'deen-media' and public.has_admin_permission('content.edit'))
with check (bucket_id = 'deen-media' and public.has_admin_permission('content.edit'));
drop policy if exists deen_media_objects_delete on storage.objects;
create policy deen_media_objects_delete on storage.objects for delete to authenticated
using (bucket_id = 'deen-media' and public.has_admin_permission('content.edit'));

drop policy if exists deen_versions_staff_read on public.deen_entry_versions;
create policy deen_versions_staff_read on public.deen_entry_versions for select to authenticated
using (public.has_admin_permission('content.edit')
    or public.has_admin_permission('content.review')
    or public.has_admin_permission('content.publish'));
drop policy if exists deen_reviews_staff_read on public.deen_review_records;
create policy deen_reviews_staff_read on public.deen_review_records for select to authenticated
using (public.has_admin_permission('content.edit')
    or public.has_admin_permission('content.review')
    or public.has_admin_permission('content.publish'));
drop policy if exists deen_audit_superadmin_read on public.deen_audit_logs;
create policy deen_audit_superadmin_read on public.deen_audit_logs for select to authenticated
using (public.has_admin_permission('audit.read'));

drop policy if exists deen_bookmarks_owner on public.deen_entry_bookmarks;
create policy deen_bookmarks_owner on public.deen_entry_bookmarks for all to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and public.is_deen_entry_public(entry_id)
);

drop policy if exists sunnah_read on public.sunnah_entries;
create policy sunnah_read on public.sunnah_entries for select to anon, authenticated
using (published = true and status = 'published' and deleted_at is null);
drop policy if exists sunnah_entries_admin on public.sunnah_entries;
drop policy if exists sunnah_entries_staff_read on public.sunnah_entries;
create policy sunnah_entries_staff_read on public.sunnah_entries for select to authenticated
using (public.has_admin_permission('content.edit')
    or public.has_admin_permission('content.review')
    or public.has_admin_permission('content.publish'));
drop policy if exists sunnah_entries_insert on public.sunnah_entries;
create policy sunnah_entries_insert on public.sunnah_entries for insert to authenticated
with check (public.has_admin_permission('content.edit') and status = 'draft' and not published);
drop policy if exists sunnah_entries_update on public.sunnah_entries;
create policy sunnah_entries_update on public.sunnah_entries for update to authenticated
using (
  public.has_admin_permission('content.publish')
  or (public.has_admin_permission('content.edit') and status in ('draft', 'rejected', 'unpublished') and deleted_at is null)
)
with check (
  public.has_admin_permission('content.publish')
  or (public.has_admin_permission('content.edit') and status in ('draft', 'rejected', 'unpublished') and not published)
);

drop policy if exists sunnah_translations_public_read on public.sunnah_entry_translations;
create policy sunnah_translations_public_read on public.sunnah_entry_translations for select to anon, authenticated
using (public.is_sunnah_entry_public(sunnah_entry_id));
drop policy if exists sunnah_translations_staff_read on public.sunnah_entry_translations;
create policy sunnah_translations_staff_read on public.sunnah_entry_translations for select to authenticated
using (public.has_admin_permission('content.edit')
    or public.has_admin_permission('content.review')
    or public.has_admin_permission('content.publish'));
drop policy if exists sunnah_translations_staff_write on public.sunnah_entry_translations;
create policy sunnah_translations_staff_write on public.sunnah_entry_translations for all to authenticated
using (public.can_edit_sunnah_entry(sunnah_entry_id))
with check (public.can_edit_sunnah_entry(sunnah_entry_id));

drop policy if exists sunnah_sources_public_read on public.sunnah_source_references;
create policy sunnah_sources_public_read on public.sunnah_source_references for select to anon, authenticated
using (public.is_sunnah_entry_public(sunnah_entry_id));
drop policy if exists sunnah_sources_staff_read on public.sunnah_source_references;
create policy sunnah_sources_staff_read on public.sunnah_source_references for select to authenticated
using (public.has_admin_permission('content.edit')
    or public.has_admin_permission('content.review')
    or public.has_admin_permission('content.publish'));
drop policy if exists sunnah_sources_staff_write on public.sunnah_source_references;
create policy sunnah_sources_staff_write on public.sunnah_source_references for all to authenticated
using (public.can_edit_sunnah_entry(sunnah_entry_id))
with check (public.can_edit_sunnah_entry(sunnah_entry_id));

drop policy if exists sunnah_related_entries_staff_read on public.sunnah_related_entries;
create policy sunnah_related_entries_staff_read on public.sunnah_related_entries for select to authenticated
using (public.has_admin_permission('content.edit')
    or public.has_admin_permission('content.review')
    or public.has_admin_permission('content.publish'));
drop policy if exists sunnah_related_entries_public_read on public.sunnah_related_entries;
create policy sunnah_related_entries_public_read on public.sunnah_related_entries for select to anon, authenticated
using (public.is_sunnah_entry_public(sunnah_entry_id) and public.is_sunnah_entry_public(related_entry_id));
drop policy if exists sunnah_related_entries_staff_write on public.sunnah_related_entries;
create policy sunnah_related_entries_staff_write on public.sunnah_related_entries for all to authenticated
using (public.can_edit_sunnah_entry(sunnah_entry_id))
with check (public.can_edit_sunnah_entry(sunnah_entry_id));

drop policy if exists sunnah_categories_read on public.sunnah_categories;
create policy sunnah_categories_read on public.sunnah_categories for select to anon, authenticated
using (published);
drop policy if exists sunnah_categories_admin on public.sunnah_categories;
drop policy if exists sunnah_categories_staff_read on public.sunnah_categories;
create policy sunnah_categories_staff_read on public.sunnah_categories for select to authenticated
using (public.has_admin_permission('content.edit')
    or public.has_admin_permission('content.review')
    or public.has_admin_permission('content.publish'));
drop policy if exists sunnah_categories_insert on public.sunnah_categories;
create policy sunnah_categories_insert on public.sunnah_categories for insert to authenticated
with check (public.has_admin_permission('content.edit'));
drop policy if exists sunnah_categories_update on public.sunnah_categories;
create policy sunnah_categories_update on public.sunnah_categories for update to authenticated
using (public.has_admin_permission('content.edit'))
with check (public.has_admin_permission('content.edit'));

drop policy if exists sunnah_versions_staff_read on public.sunnah_entry_versions;
create policy sunnah_versions_staff_read on public.sunnah_entry_versions for select to authenticated
using (public.has_admin_permission('content.edit')
    or public.has_admin_permission('content.review')
    or public.has_admin_permission('content.publish'));
drop policy if exists sunnah_reviews_staff_read on public.sunnah_entry_reviews;
create policy sunnah_reviews_staff_read on public.sunnah_entry_reviews for select to authenticated
using (public.has_admin_permission('content.edit')
    or public.has_admin_permission('content.review')
    or public.has_admin_permission('content.publish'));

revoke all on public.admin_memberships, public.deen_categories,
  public.deen_category_translations, public.deen_entries, public.deen_entry_translations,
  public.deen_source_references, public.deen_grading_opinions, public.deen_audio_assets,
  public.deen_entry_versions, public.deen_review_records, public.deen_audit_logs,
  public.deen_entry_bookmarks, public.deen_media_assets, public.sunnah_entry_versions,
  public.sunnah_entry_reviews, public.sunnah_entry_translations,
  public.sunnah_source_references, public.sunnah_related_entries
from anon, authenticated;

grant select on public.admin_memberships to authenticated;
grant insert, update on public.admin_memberships to authenticated;
grant select on public.deen_categories, public.deen_category_translations,
  public.deen_entries, public.deen_entry_translations, public.deen_source_references,
  public.deen_grading_opinions, public.deen_audio_assets, public.deen_entry_versions,
  public.deen_media_assets, public.deen_review_records, public.deen_audit_logs,
  public.sunnah_entry_versions, public.sunnah_entry_reviews,
  public.sunnah_entry_translations, public.sunnah_source_references,
  public.sunnah_related_entries to authenticated;
grant select on public.deen_categories, public.deen_category_translations,
  public.deen_entries, public.deen_entry_translations, public.deen_source_references,
  public.deen_grading_opinions, public.deen_audio_assets, public.deen_media_assets to anon;
grant insert (content_type, slug, display_order),
  update (content_type, slug, display_order) on public.deen_categories to authenticated;
grant insert, update on public.deen_category_translations to authenticated;
grant insert (content_type, category_id, slug, recommended_repetitions,
    timing, recommended_time, counter_enabled, virtue_description,
    virtue_reference, featured_image_path),
  update (content_type, category_id, slug, recommended_repetitions,
    timing, recommended_time, counter_enabled, virtue_description,
    virtue_reference, featured_image_path)
  on public.deen_entries to authenticated;
grant insert (entry_id, locale, title, arabic_text, transliteration, translation,
  short_description, explanation, context, usage_notes),
  update (entry_id, locale, title, arabic_text, transliteration, translation,
  short_description, explanation, context, usage_notes)
  on public.deen_entry_translations to authenticated;
grant insert (entry_id, source_type, source_name, source_work, chapter, narrator,
  surah_name, surah_number, ayah_number, reference_text, edition, numbering_system,
  translator, author, publication_details, verification_notes, source_url, position),
  update (source_type, source_name, source_work, chapter, narrator, surah_name,
  surah_number, ayah_number, reference_text, edition, numbering_system,
  translator, author, publication_details, verification_notes, source_url, position)
  on public.deen_source_references to authenticated;
grant insert (entry_id, source_reference_id, grade, scholar_name, opinion),
  update (entry_id, source_reference_id, grade, scholar_name, opinion)
  on public.deen_grading_opinions to authenticated;
grant insert (entry_id, translation_id, locale, audio_url, storage_bucket, storage_path,
  reciter, duration_seconds, mime_type, file_size_bytes, checksum, position),
  update (entry_id, translation_id, locale, audio_url, storage_bucket, storage_path,
  reciter, duration_seconds, mime_type, file_size_bytes, checksum, position)
  on public.deen_audio_assets to authenticated;
grant delete on public.deen_entry_translations, public.deen_source_references,
  public.deen_grading_opinions, public.deen_audio_assets to authenticated;
grant insert (entry_id, sunnah_entry_id, media_type, storage_bucket, storage_path,
  original_filename, mime_type, file_size_bytes),
  update (entry_id, sunnah_entry_id, media_type, storage_bucket, storage_path,
  original_filename, mime_type, file_size_bytes),
  delete on public.deen_media_assets to authenticated;
grant select, insert, update, delete on public.deen_entry_bookmarks to authenticated;
grant insert, delete on public.sunnah_related_entries to authenticated;
grant insert (sunnah_entry_id, locale, english_translation, transliteration, pronunciation_notes),
  update (english_translation, transliteration, pronunciation_notes)
  on public.sunnah_entry_translations to authenticated;
grant insert (sunnah_entry_id, source_type, source_name, source_work, chapter,
  narrator, reference_text, edition, numbering_system, translator, source_url, position),
  update (source_type, source_name, source_work, chapter, narrator, reference_text,
  edition, numbering_system, translator, source_url, position),
  delete on public.sunnah_source_references to authenticated;

revoke all on public.sunnah_entries, public.sunnah_categories from anon, authenticated;
grant select on public.sunnah_entries, public.sunnah_categories to anon, authenticated;
grant select on public.sunnah_entry_translations, public.sunnah_source_references,
  public.sunnah_related_entries to anon;
grant insert (category, title, short_description, detailed_explanation, practice_guidance,
  arabic, english, reference, source_book, grading, slug, category_id, hadith_number,
  source_url, scholarly_notes, source_type, chapter, narrator, arabic_source_reference,
  english_source_reference, grading_authority, verification_notes, tags, benefits,
  practical_application, when_to_practice, reward_text, reward_reference, featured_image_path),
  update (category, title, short_description, detailed_explanation, practice_guidance,
  arabic, english, reference, source_book, grading, slug, category_id, hadith_number,
  source_url, scholarly_notes, source_type, chapter, narrator, arabic_source_reference,
  english_source_reference, grading_authority, verification_notes, tags, benefits,
  practical_application, when_to_practice, reward_text, reward_reference, featured_image_path)
  on public.sunnah_entries to authenticated;
grant insert (slug, name, description, position), update (slug, name, description, position)
  on public.sunnah_categories to authenticated;
grant select on public.sunnah_entries, public.sunnah_categories to anon;

revoke all on function public.submit_deen_entry_for_review(uuid, text) from public, anon;
revoke all on function public.review_deen_entry(uuid, text, text) from public, anon;
revoke all on function public.publish_deen_entry(uuid) from public, anon;
revoke all on function public.unpublish_deen_entry(uuid) from public, anon;
revoke all on function public.soft_delete_deen_entry(uuid) from public, anon;
revoke all on function public.review_sunnah_entry(uuid, text, text) from public, anon;
revoke all on function public.submit_sunnah_entry_for_review(uuid, text) from public, anon;
revoke all on function public.publish_sunnah_entry(uuid) from public, anon;
revoke all on function public.unpublish_sunnah_entry(uuid) from public, anon;
revoke all on function public.soft_delete_sunnah_entry(uuid) from public, anon;
revoke all on function public.soft_delete_deen_category(uuid) from public, anon;
grant execute on function public.submit_deen_entry_for_review(uuid, text) to authenticated;
grant execute on function public.review_deen_entry(uuid, text, text) to authenticated;
grant execute on function public.publish_deen_entry(uuid) to authenticated;
grant execute on function public.unpublish_deen_entry(uuid) to authenticated;
grant execute on function public.soft_delete_deen_entry(uuid) to authenticated;
grant execute on function public.review_sunnah_entry(uuid, text, text) to authenticated;
grant execute on function public.submit_sunnah_entry_for_review(uuid, text) to authenticated;
grant execute on function public.publish_sunnah_entry(uuid) to authenticated;
grant execute on function public.unpublish_sunnah_entry(uuid) to authenticated;
grant execute on function public.soft_delete_sunnah_entry(uuid) to authenticated;
grant execute on function public.soft_delete_deen_category(uuid) to authenticated;

-- Trigger-only functions and audit/version tables are not writable by clients.
revoke all on function public.set_deen_updated_at() from public, anon, authenticated;
revoke all on function public.guard_deen_entry_workflow() from public, anon, authenticated;
revoke all on function public.capture_deen_entry_version() from public, anon, authenticated;
revoke all on function public.guard_sunnah_entry_workflow() from public, anon, authenticated;
revoke all on function public.capture_sunnah_entry_version() from public, anon, authenticated;
revoke all on function public.write_deen_audit_log() from public, anon, authenticated;
revoke all on function public.prevent_last_deen_super_admin_removal() from public, anon, authenticated;
revoke all on function public.guard_deen_category_write() from public, anon, authenticated;
