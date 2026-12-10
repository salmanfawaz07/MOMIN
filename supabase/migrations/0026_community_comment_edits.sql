begin;

drop policy if exists community_comments_update on public.community_comments;
create policy community_comments_update on public.community_comments
  for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));

revoke update on public.community_comments from authenticated;
grant update (body) on public.community_comments to authenticated;

commit;
