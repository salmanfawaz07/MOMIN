-- Remove the application description limit without changing existing habit data.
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
    raise notice 'Habit description constraint is already absent';
  elsif constraint_definition like '%char_length(description)%<= 500%'
     or constraint_definition like '%char_length(description)%<= 1000%' then
    alter table public.habits drop constraint habits_description_check;
  else
    raise exception 'Unexpected definition for public.habits.habits_description_check: %', constraint_definition;
  end if;
end $$;

commit;
