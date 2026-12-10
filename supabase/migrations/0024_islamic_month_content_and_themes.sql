begin;

alter table public.profiles
  alter column theme set default 'emerald';

alter table public.profiles
  drop constraint if exists profiles_theme_check;

alter table public.profiles
  add constraint profiles_theme_check
  check (theme in ('dark', 'light', 'emerald', 'burgundy', 'ivory', 'earth', 'midnight', 'amethyst'));

create table public.islamic_month_content (
  month_number smallint primary key check (month_number between 1 and 12),
  month_name text not null unique check (char_length(btrim(month_name)) between 1 and 80),
  introduction text not null default '' check (char_length(introduction) <= 3000),
  significance text not null default '' check (char_length(significance) <= 5000),
  focus text not null default '' check (char_length(focus) <= 5000),
  recommended_practices text not null default '' check (char_length(recommended_practices) <= 8000),
  quran_verses jsonb not null default '[]'::jsonb check (jsonb_typeof(quran_verses) = 'array'),
  hadiths jsonb not null default '[]'::jsonb check (jsonb_typeof(hadiths) = 'array'),
  reminders text not null default '' check (char_length(reminders) <= 5000),
  preparation_guidance text not null default '' check (char_length(preparation_guidance) <= 5000),
  publication_status text not null default 'draft' check (publication_status in ('draft', 'published')),
  published_at timestamptz,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    publication_status <> 'published'
    or (char_length(btrim(introduction)) > 0 and char_length(btrim(significance)) > 0)
  )
);

create index islamic_month_content_published_idx
  on public.islamic_month_content (month_number)
  where publication_status = 'published';

insert into public.islamic_month_content (month_number, month_name)
values
  (1, 'Muharram'),
  (2, 'Safar'),
  (3, 'Rabi'' al-Awwal'),
  (4, 'Rabi'' al-Thani'),
  (5, 'Jumada al-Ula'),
  (6, 'Jumada al-Akhirah'),
  (7, 'Rajab'),
  (8, 'Sha''ban'),
  (9, 'Ramadan'),
  (10, 'Shawwal'),
  (11, 'Dhu al-Qi''dah'),
  (12, 'Dhu al-Hijjah');

create or replace function public.guard_islamic_month_content()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  entry jsonb;
begin
  if jsonb_typeof(new.quran_verses) <> 'array' or jsonb_typeof(new.hadiths) <> 'array' then
    raise exception 'Islamic month sources must be JSON arrays';
  end if;

  if new.publication_status = 'published' then
    for entry in select value from jsonb_array_elements(new.quran_verses) as verse(value)
    loop
      if jsonb_typeof(entry) <> 'object'
        or nullif(btrim(entry ->> 'text'), '') is null
        or nullif(btrim(entry ->> 'reference'), '') is null
        or (coalesce(entry ->> 'source_url', '') <> '' and entry ->> 'source_url' !~ '^https://[^[:space:]]+$') then
        raise exception 'Each Quran verse requires text, a reference, and an optional HTTPS source URL';
      end if;
    end loop;

    for entry in select value from jsonb_array_elements(new.hadiths) as hadith(value)
    loop
      if jsonb_typeof(entry) <> 'object'
        or nullif(btrim(entry ->> 'text'), '') is null
        or nullif(btrim(entry ->> 'source'), '') is null
        or nullif(btrim(entry ->> 'reference'), '') is null
        or coalesce(entry ->> 'grading', '') not in ('sahih', 'hasan')
        or nullif(btrim(entry ->> 'grading_authority'), '') is null
        or (coalesce(entry ->> 'source_url', '') <> '' and entry ->> 'source_url' !~ '^https://[^[:space:]]+$') then
        raise exception 'Each hadith requires a source, reference, sahih or hasan grading, and grading authority';
      end if;
    end loop;
  end if;

  if new.publication_status = 'published'
    and (char_length(btrim(new.introduction)) = 0 or char_length(btrim(new.significance)) = 0) then
    raise exception 'Add an introduction and significance before publishing';
  end if;

  if tg_op = 'UPDATE' and new.month_number <> old.month_number then
    raise exception 'The Hijri month number cannot be changed';
  end if;

  if new.publication_status = 'published'
    and (tg_op = 'INSERT' or new.publication_status is distinct from old.publication_status)
    and not public.has_admin_permission('content.publish') then
    raise exception 'Publishing Islamic month content requires content.publish permission';
  end if;

  if tg_op = 'UPDATE'
    and new.publication_status is distinct from old.publication_status
    and not public.has_admin_permission('content.publish') then
    raise exception 'Changing Islamic month publication status requires content.publish permission';
  end if;

  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end
$$;

create trigger islamic_month_content_guard
  before insert or update on public.islamic_month_content
  for each row execute function public.guard_islamic_month_content();

alter table public.islamic_month_content enable row level security;
revoke all on public.islamic_month_content from anon, authenticated;
grant select on public.islamic_month_content to anon, authenticated;
grant insert, update, delete on public.islamic_month_content to authenticated;

create policy islamic_month_content_published_read
  on public.islamic_month_content for select to anon, authenticated
  using (publication_status = 'published');

create policy islamic_month_content_admin_read
  on public.islamic_month_content for select to authenticated
  using (
    public.has_admin_permission('content.edit')
    or public.has_admin_permission('content.review')
    or public.has_admin_permission('content.publish')
  );

create policy islamic_month_content_admin_insert
  on public.islamic_month_content for insert to authenticated
  with check (
    public.has_admin_permission('content.edit')
    and publication_status = 'draft'
  );

create policy islamic_month_content_admin_update
  on public.islamic_month_content for update to authenticated
  using (public.has_admin_permission('content.edit'))
  with check (public.has_admin_permission('content.edit'));

create policy islamic_month_content_admin_delete
  on public.islamic_month_content for delete to authenticated
  using (public.has_admin_permission('content.edit'));

commit;
