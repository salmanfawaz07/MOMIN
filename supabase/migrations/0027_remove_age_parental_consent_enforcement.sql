begin;

drop trigger if exists validate_signup_age_and_consent on auth.users;
drop function if exists public.validate_signup_age_and_consent();

do $$
declare
  item record;
begin
  for item in
    select n.nspname, c.relname, p.polname
    from pg_policy p
    join pg_class c on c.oid = p.polrelid
    join pg_namespace n on n.oid = c.relnamespace
    where p.polname = 'parental_consent_account_guard'
  loop
    execute format('drop policy %I on %I.%I', item.polname, item.nspname, item.relname);
  end loop;
end
$$;

drop policy if exists parental_consent_storage_guard on storage.objects;
drop function if exists public.account_access_allowed();

commit;
