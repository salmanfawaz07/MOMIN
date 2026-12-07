create or replace function public.public_member_count()
returns bigint
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select count(*) from public.profiles
$$;

revoke all on function public.public_member_count() from public, anon, authenticated;
grant execute on function public.public_member_count() to anon, authenticated;
