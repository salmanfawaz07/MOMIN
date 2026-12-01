-- Increase habit descriptions to 1000 characters without changing existing rows.
-- The original inline check in 0001_schema.sql is named habits_description_check by PostgreSQL.
begin;

do $$
declare
  constraint_definition text;
begin
  select pg_get_constraintdef(oid)
    into constraint_definition
    from pg_constraint
   where conrelid = 'public.habits'::regclass
     and conname = 'habits_description_check'
     and contype = 'c';

  if constraint_definition is null then
    raise exception 'Expected constraint public.habits.habits_description_check was not found';
  end if;

  if constraint_definition like '%char_length(description)%<= 500%' then
    alter table public.habits drop constraint habits_description_check;
    alter table public.habits
      add constraint habits_description_check check (char_length(description) <= 1000);
  elsif constraint_definition like '%char_length(description)%<= 1000%' then
    raise notice 'Habit description constraint already allows 1000 characters';
  else
    raise exception 'Unexpected definition for public.habits.habits_description_check: %', constraint_definition;
  end if;
end $$;

commit;
