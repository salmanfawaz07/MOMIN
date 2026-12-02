-- Community data is isolated from private profile, habit, goal, prayer, and auth data.
create table public.community_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,30}$'),
  display_name text not null default '' check (char_length(display_name) <= 60),
  avatar_url text,
  bio text not null default '' check (char_length(bio) <= 500),
  visibility text not null default 'private' check (visibility in ('public','private')),
  show_posts boolean not null default true,
  show_achievements boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger community_profiles_updated before update on public.community_profiles
  for each row execute function public.set_updated_at();

create table public.community_blocks (
  blocker_id uuid not null references public.community_profiles(user_id) on delete cascade,
  blocked_id uuid not null references public.community_profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index community_blocks_blocked_idx on public.community_blocks(blocked_id, blocker_id);

create or replace function public.community_users_blocked(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.community_blocks b
    where (b.blocker_id = p_a and b.blocked_id = p_b)
       or (b.blocker_id = p_b and b.blocked_id = p_a)
  );
$$;

create or replace function public.community_blocked_for_current(p_other uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.community_users_blocked((select auth.uid()), p_other);
$$;

create or replace function public.community_profile_can_view(p_user_id uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.community_profiles cp
    where cp.user_id = p_user_id
      and (cp.visibility = 'public' or cp.user_id = (select auth.uid()))
      and (cp.user_id = (select auth.uid()) or not public.community_users_blocked((select auth.uid()), cp.user_id))
  );
$$;

create table public.community_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.community_profiles(user_id) on delete cascade,
  body text not null default '' check (char_length(body) <= 3000),
  image_path text,
  post_type text not null default 'standard' check (post_type in ('standard','achievement')),
  achievement_key text,
  status text not null default 'published' check (status in ('pending_approval','published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (author_id, achievement_key)
    references public.user_achievements(user_id, achievement_key) on delete cascade,
  constraint community_posts_image_path_owner
    check (image_path is null or image_path like (author_id::text || '/%')),
  check ((post_type = 'achievement' and achievement_key is not null) or (post_type = 'standard' and achievement_key is null)),
  check (char_length(btrim(body)) > 0 or image_path is not null or post_type = 'achievement')
);
create index community_posts_feed_idx on public.community_posts(status, created_at desc);
create index community_posts_author_idx on public.community_posts(author_id, created_at desc);
create unique index community_posts_achievement_uq on public.community_posts(author_id, achievement_key)
  where post_type = 'achievement';
create trigger community_posts_updated before update on public.community_posts
  for each row execute function public.set_updated_at();

create table public.community_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts(id) on delete cascade,
  author_id uuid not null references public.community_profiles(user_id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index community_comments_post_idx on public.community_comments(post_id, created_at);

create table public.community_likes (
  post_id uuid not null references public.community_posts(id) on delete cascade,
  user_id uuid not null references public.community_profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table public.community_follows (
  follower_id uuid not null references public.community_profiles(user_id) on delete cascade,
  followee_id uuid not null references public.community_profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index community_follows_followee_idx on public.community_follows(followee_id, created_at desc);

create table public.community_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.community_profiles(user_id) on delete cascade,
  target_type text not null check (target_type in ('profile','post','comment','message')),
  target_id uuid not null,
  reason text not null check (char_length(btrim(reason)) between 1 and 80),
  details text not null default '' check (char_length(details) <= 1000),
  created_at timestamptz not null default now()
);
create index community_reports_created_idx on public.community_reports(created_at desc);

create table public.community_conversations (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.community_profiles(user_id) on delete cascade,
  user_b uuid not null references public.community_profiles(user_id) on delete cascade,
  created_by uuid not null references public.community_profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_a,user_b),
  check (user_a < user_b),
  check (created_by = user_a or created_by = user_b)
);
create index community_conversations_updated_idx on public.community_conversations(updated_at desc);

create table public.community_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.community_conversations(id) on delete cascade,
  sender_id uuid not null references public.community_profiles(user_id) on delete cascade,
  body text not null default '' check (char_length(body) <= 5000),
  image_path text,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint community_messages_image_path_owner
    check (image_path is null or image_path like (sender_id::text || '/%')),
  check (char_length(btrim(body)) > 0 or image_path is not null)
);
create index community_messages_conversation_idx on public.community_messages(conversation_id, created_at desc);
create index community_messages_unread_idx on public.community_messages(conversation_id, read_at) where read_at is null;

create or replace function public.touch_community_conversation()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.community_conversations set updated_at = new.created_at where id = new.conversation_id;
  return new;
end $$;
create trigger community_message_touches_conversation after insert on public.community_messages
  for each row execute function public.touch_community_conversation();

create or replace function public.sync_community_profile()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_base text;
begin
  v_base := trim(both '_' from regexp_replace(lower(coalesce(new.display_name, '')), '[^a-z0-9]+', '_', 'g'));
  if char_length(v_base) < 3 then
    v_base := 'user';
  end if;
  insert into public.community_profiles (user_id, username, display_name, avatar_url)
  values (
    new.id,
    left(v_base, 22) || '_' || substr(replace(new.id::text, '-', ''), 1, 6),
    new.display_name,
    new.avatar_url
  )
  on conflict (user_id) do update
    set display_name = excluded.display_name,
        avatar_url = excluded.avatar_url;
  return new;
end $$;
create trigger profiles_sync_community after insert or update of display_name, avatar_url on public.profiles
  for each row execute function public.sync_community_profile();

insert into public.community_profiles (user_id, username, display_name, avatar_url)
select p.id,
       left(coalesce(nullif(trim(both '_' from regexp_replace(lower(p.display_name), '[^a-z0-9]+', '_', 'g')), ''), 'user'), 22)
         || '_' || substr(replace(p.id::text, '-', ''), 1, 6),
       p.display_name,
       p.avatar_url
from public.profiles p
on conflict (user_id) do update
  set display_name = excluded.display_name,
      avatar_url = excluded.avatar_url;

create or replace function public.create_community_achievement_draft()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.community_posts (author_id, post_type, achievement_key, status)
  values (new.user_id, 'achievement', new.achievement_key, 'pending_approval')
  on conflict (author_id, achievement_key) where post_type = 'achievement' do nothing;
  return new;
end $$;
create trigger user_achievement_community_draft after insert on public.user_achievements
  for each row execute function public.create_community_achievement_draft();

insert into public.community_posts (author_id, post_type, achievement_key, status)
select ua.user_id, 'achievement', ua.achievement_key, 'pending_approval'
from public.user_achievements ua
on conflict (author_id, achievement_key) where post_type = 'achievement' do nothing;

create or replace function public.start_community_conversation(p_other_user uuid)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_me uuid := auth.uid();
  v_a uuid;
  v_b uuid;
  v_conversation uuid;
begin
  if v_me is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_other_user is null or p_other_user = v_me then
    raise exception 'Choose another user' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.community_profiles cp
    where cp.user_id = p_other_user and cp.visibility = 'public'
  ) then
    raise exception 'This profile is not available for messaging' using errcode = '42501';
  end if;
  if public.community_users_blocked(v_me, p_other_user) then
    raise exception 'Messaging is unavailable' using errcode = '42501';
  end if;
  v_a := least(v_me, p_other_user);
  v_b := greatest(v_me, p_other_user);
  insert into public.community_conversations (user_a, user_b, created_by)
  values (v_a, v_b, v_me)
  on conflict (user_a, user_b) do nothing;
  select id into v_conversation
  from public.community_conversations
  where user_a = v_a and user_b = v_b;
  return v_conversation;
end $$;
revoke all on function public.community_users_blocked(uuid,uuid) from public, anon;
revoke all on function public.community_blocked_for_current(uuid) from public, anon;
revoke all on function public.community_profile_can_view(uuid) from public, anon;
revoke all on function public.start_community_conversation(uuid) from public, anon;
grant execute on function public.community_blocked_for_current(uuid) to authenticated;
grant execute on function public.community_profile_can_view(uuid) to authenticated;
grant execute on function public.start_community_conversation(uuid) to authenticated;

alter table public.community_profiles enable row level security;
alter table public.community_blocks enable row level security;
alter table public.community_posts enable row level security;
alter table public.community_comments enable row level security;
alter table public.community_likes enable row level security;
alter table public.community_follows enable row level security;
alter table public.community_reports enable row level security;
alter table public.community_conversations enable row level security;
alter table public.community_messages enable row level security;
alter table public.user_achievements enable row level security;

create policy community_profiles_select on public.community_profiles
  for select to authenticated using (public.community_profile_can_view(user_id));
create policy community_profiles_update on public.community_profiles
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy community_blocks_select on public.community_blocks
  for select to authenticated using (blocker_id = (select auth.uid()));
create policy community_blocks_insert on public.community_blocks
  for insert to authenticated with check (blocker_id = (select auth.uid()));
create policy community_blocks_delete on public.community_blocks
  for delete to authenticated using (blocker_id = (select auth.uid()));

create policy community_posts_select on public.community_posts
  for select to authenticated using (
    author_id = (select auth.uid())
    or (
      status = 'published'
      and exists (
        select 1 from public.community_profiles cp
        where cp.user_id = community_posts.author_id
          and cp.visibility = 'public'
          and cp.show_posts
      )
      and not public.community_blocked_for_current(author_id)
    )
  );
create policy community_posts_insert on public.community_posts
  for insert to authenticated with check (
    author_id = (select auth.uid())
    and post_type = 'standard'
    and achievement_key is null
    and status = 'published'
  );
create policy community_posts_update on public.community_posts
  for update to authenticated using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));
create policy community_posts_delete on public.community_posts
  for delete to authenticated using (author_id = (select auth.uid()));

create policy community_comments_select on public.community_comments
  for select to authenticated using (
    exists (select 1 from public.community_posts p where p.id = post_id)
    and not public.community_blocked_for_current(author_id)
  );
create policy community_comments_insert on public.community_comments
  for insert to authenticated with check (
    author_id = (select auth.uid())
    and exists (select 1 from public.community_posts p where p.id = post_id and p.status = 'published')
    and not public.community_blocked_for_current(
      (select p.author_id from public.community_posts p where p.id = post_id)
    )
  );
create policy community_comments_delete on public.community_comments
  for delete to authenticated using (
    author_id = (select auth.uid())
    or exists (
      select 1 from public.community_posts p
      where p.id = post_id and p.author_id = (select auth.uid())
    )
  );

create policy community_likes_select on public.community_likes
  for select to authenticated using (exists (select 1 from public.community_posts p where p.id = post_id));
create policy community_likes_insert on public.community_likes
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.community_posts p where p.id = post_id and p.status = 'published')
  );
create policy community_likes_delete on public.community_likes
  for delete to authenticated using (user_id = (select auth.uid()));

create policy community_follows_select on public.community_follows
  for select to authenticated using (
    follower_id = (select auth.uid())
    or followee_id = (select auth.uid())
    or (public.community_profile_can_view(follower_id) and public.community_profile_can_view(followee_id))
  );
create policy community_follows_insert on public.community_follows
  for insert to authenticated with check (
    follower_id = (select auth.uid())
    and exists (
      select 1 from public.community_profiles cp
      where cp.user_id = followee_id and cp.visibility = 'public'
    )
    and not public.community_blocked_for_current(followee_id)
  );
create policy community_follows_delete on public.community_follows
  for delete to authenticated using (follower_id = (select auth.uid()) or followee_id = (select auth.uid()));

create policy community_reports_insert on public.community_reports
  for insert to authenticated with check (reporter_id = (select auth.uid()));
create policy community_reports_select on public.community_reports
  for select to authenticated using (reporter_id = (select auth.uid()) or public.is_admin());

create policy community_conversations_select on public.community_conversations
  for select to authenticated using (
    (select auth.uid()) in (user_a, user_b)
    and not public.community_blocked_for_current(
      case when user_a = (select auth.uid()) then user_b else user_a end
    )
  );
create policy community_messages_select on public.community_messages
  for select to authenticated using (
    exists (
      select 1 from public.community_conversations c
      where c.id = conversation_id and (select auth.uid()) in (c.user_a, c.user_b)
    )
    and not public.community_blocked_for_current(
      (select case when c.user_a = (select auth.uid()) then c.user_b else c.user_a end
       from public.community_conversations c where c.id = conversation_id)
    )
  );
create policy community_messages_insert on public.community_messages
  for insert to authenticated with check (
    sender_id = (select auth.uid())
    and exists (
      select 1 from public.community_conversations c
      where c.id = conversation_id and (select auth.uid()) in (c.user_a, c.user_b)
    )
    and not public.community_blocked_for_current(
      (select case when c.user_a = sender_id then c.user_b else c.user_a end
       from public.community_conversations c where c.id = conversation_id)
    )
  );
create policy community_messages_read_update on public.community_messages
  for update to authenticated
  using (
    sender_id <> (select auth.uid())
    and exists (
      select 1 from public.community_conversations c
      where c.id = conversation_id and (select auth.uid()) in (c.user_a, c.user_b)
    )
    and not public.community_blocked_for_current(
      (select case when c.user_a = (select auth.uid()) then c.user_b else c.user_a end
       from public.community_conversations c where c.id = conversation_id)
    )
  )
  with check (
    sender_id <> (select auth.uid())
    and exists (
      select 1 from public.community_conversations c
      where c.id = conversation_id and (select auth.uid()) in (c.user_a, c.user_b)
    )
    and not public.community_blocked_for_current(
      (select case when c.user_a = (select auth.uid()) then c.user_b else c.user_a end
       from public.community_conversations c where c.id = conversation_id)
    )
  );
grant update (read_at) on public.community_messages to authenticated;

revoke all on public.community_profiles, public.community_blocks, public.community_posts,
  public.community_comments, public.community_likes, public.community_follows,
  public.community_reports, public.community_conversations, public.community_messages from anon;
grant select on public.community_profiles, public.community_blocks, public.community_posts,
  public.community_comments, public.community_likes, public.community_follows,
  public.community_reports, public.community_conversations, public.community_messages to authenticated;

revoke insert, update, delete on public.community_profiles from authenticated;
grant update (username,bio,visibility,show_posts,show_achievements) on public.community_profiles to authenticated;
revoke insert, update, delete on public.community_posts from authenticated;
grant insert (author_id,body,image_path) on public.community_posts to authenticated;
grant update (body,status) on public.community_posts to authenticated;
grant delete on public.community_posts to authenticated;
revoke insert, update, delete on public.community_comments from authenticated;
grant insert (post_id,author_id,body) on public.community_comments to authenticated;
grant delete on public.community_comments to authenticated;
revoke insert, update, delete on public.community_likes from authenticated;
grant insert (post_id,user_id) on public.community_likes to authenticated;
grant delete on public.community_likes to authenticated;
revoke insert, update, delete on public.community_follows from authenticated;
grant insert (follower_id,followee_id) on public.community_follows to authenticated;
grant delete on public.community_follows to authenticated;
revoke insert, update, delete on public.community_blocks from authenticated;
grant insert (blocker_id,blocked_id) on public.community_blocks to authenticated;
grant delete on public.community_blocks to authenticated;
revoke insert, update, delete on public.community_reports from authenticated;
grant insert (reporter_id,target_type,target_id,reason,details) on public.community_reports to authenticated;
revoke insert, update, delete on public.community_conversations from authenticated;
revoke insert, update, delete on public.community_messages from authenticated;
grant insert (conversation_id,sender_id,body,image_path) on public.community_messages to authenticated;

create policy user_achievements_community_read on public.user_achievements
  for select to authenticated using (
    public.community_profile_can_view(user_id)
    and exists (
      select 1 from public.community_profiles cp
      where cp.user_id = user_achievements.user_id and cp.show_achievements
    )
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('community-media','community-media',false,8388608,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public = false,
  file_size_limit = 8388608,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];
create policy community_media_insert on storage.objects
  for insert to authenticated with check (
    bucket_id = 'community-media' and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy community_media_delete on storage.objects
  for delete to authenticated using (
    bucket_id = 'community-media' and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy community_media_select on storage.objects
  for select to authenticated using (
    bucket_id = 'community-media'
    and (
      exists (
        select 1 from public.community_posts p
        where p.image_path = name
          and (
            p.author_id = (select auth.uid())
            or (
              p.status = 'published'
              and exists (
                select 1 from public.community_profiles cp
                where cp.user_id = p.author_id and cp.visibility = 'public' and cp.show_posts
              )
              and not public.community_blocked_for_current(p.author_id)
            )
          )
      )
      or exists (
        select 1 from public.community_messages m
        join public.community_conversations c on c.id = m.conversation_id
        where m.image_path = name
          and (select auth.uid()) in (c.user_a,c.user_b)
          and not public.community_blocked_for_current(
            case when c.user_a = (select auth.uid()) then c.user_b else c.user_a end
          )
      )
    )
  );

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    raise exception 'Supabase Realtime publication is missing; community messaging requires it.';
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'community_messages'
  ) then
    alter publication supabase_realtime add table public.community_messages;
  end if;
end $$;
