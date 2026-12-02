begin;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.community_posts'::regclass
      and conname = 'community_posts_image_path_owner'
  ) then
    alter table public.community_posts
      add constraint community_posts_image_path_owner
      check (image_path is null or image_path like (author_id::text || '/%'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.community_messages'::regclass
      and conname = 'community_messages_image_path_owner'
  ) then
    alter table public.community_messages
      add constraint community_messages_image_path_owner
      check (image_path is null or image_path like (sender_id::text || '/%'));
  end if;
end $$;

drop policy if exists community_posts_insert on public.community_posts;
create policy community_posts_insert on public.community_posts
  for insert to authenticated with check (
    author_id = (select auth.uid())
    and post_type = 'standard'
    and achievement_key is null
    and status = 'published'
  );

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
revoke update (read_at) on public.community_messages from authenticated;
grant update (read_at) on public.community_messages to authenticated;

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

commit;
