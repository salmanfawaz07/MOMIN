-- OPTIONAL demo data so you can see Home, Habits, Insights and Calendar populated.
-- Run in the Supabase SQL editor AFTER you have registered. Replace the email below, run once.
-- Delete the demo habits from the Habits page whenever you like (delete removes their records too).
do $$
declare
  v_email text := 'YOUR-EMAIL@example.com';
  uid uuid; tz text; today date; c1 uuid; c2 uuid; hid uuid; d date; r int;
begin
  select id, timezone into uid, tz from public.profiles where lower(email) = lower(v_email);
  if uid is null then raise exception 'No profile found for %. Register first and run migration 0003.', v_email; end if;
  if exists (select 1 from public.habits where user_id = uid) then raise exception 'This account already has habits; demo not added.'; end if;
  today := (now() at time zone tz)::date;
  update public.profiles set onboarded = true where id = uid;
  insert into public.categories (user_id, name) values (uid, 'Health') returning id into c1;
  insert into public.categories (user_id, name) values (uid, 'Mind') returning id into c2;

  -- 1) checkbox, every day
  insert into public.habits (user_id, category_id, name, icon, habit_type) values (uid, c1, 'Morning walk', 'footprints', 'checkbox') returning id into hid;
  insert into public.habit_schedules (habit_id, user_id, effective_from, recurrence_type, start_date) values (hid, uid, today - 60, 'daily', today - 60);
  for d in select g::date from generate_series(today - 60, today - 1, interval '1 day') g loop
    if abs(hashtext(hid::text || d::text)) % 100 < 78 then
      insert into public.habit_completions (user_id, habit_id, local_date, status) values (uid, hid, d, 'completed');
    end if;
  end loop;

  -- 2) numeric, every day (partial when under target)
  insert into public.habits (user_id, category_id, name, icon, habit_type, target_value, unit, increment) values (uid, c1, 'Water', 'droplet', 'numeric', 8, 'glasses', 1) returning id into hid;
  insert into public.habit_schedules (habit_id, user_id, effective_from, recurrence_type, start_date) values (hid, uid, today - 60, 'daily', today - 60);
  for d in select g::date from generate_series(today - 60, today - 1, interval '1 day') g loop
    r := 3 + abs(hashtext(hid::text || d::text)) % 6;
    if abs(hashtext(d::text || hid::text)) % 100 < 85 then
      insert into public.habit_completions (user_id, habit_id, local_date, status, numeric_value, target_snapshot) values (uid, hid, d, case when r >= 8 then 'completed' else 'partial' end, r, 8);
    end if;
  end loop;

  -- 3) duration, weekdays only
  insert into public.habits (user_id, category_id, name, icon, habit_type, target_value, unit) values (uid, c2, 'Reading', 'book', 'duration', 30, 'min') returning id into hid;
  insert into public.habit_schedules (habit_id, user_id, effective_from, recurrence_type, selected_days, start_date, reminder_time) values (hid, uid, today - 60, 'weekdays', '{1,2,3,4,5}', today - 60, '20:30');
  for d in select g::date from generate_series(today - 60, today - 1, interval '1 day') g where extract(dow from g) between 1 and 5 loop
    r := 900 + (abs(hashtext(hid::text || d::text)) % 13) * 100;
    if abs(hashtext(d::text || hid::text)) % 100 < 80 then
      insert into public.habit_completions (user_id, habit_id, local_date, status, duration_seconds, target_snapshot) values (uid, hid, d, case when r >= 1800 then 'completed' else 'partial' end, r, 30);
    end if;
  end loop;

  -- 4) weekly target (3 per week)
  insert into public.habits (user_id, category_id, name, icon, habit_type) values (uid, c1, 'Strength training', 'dumbbell', 'checkbox') returning id into hid;
  insert into public.habit_schedules (habit_id, user_id, effective_from, recurrence_type, weekly_target, start_date) values (hid, uid, today - 60, 'weekly_target', 3, today - 60);
  for d in select g::date from generate_series(today - 60, today - 1, interval '1 day') g where extract(dow from g) in (1, 3, 5) loop
    if abs(hashtext(hid::text || d::text)) % 100 < 80 then
      insert into public.habit_completions (user_id, habit_id, local_date, status) values (uid, hid, d, 'completed');
    end if;
  end loop;

  -- 5) custom: every 2 days
  insert into public.habits (user_id, category_id, name, icon, habit_type) values (uid, c2, 'Journal', 'pencil', 'checkbox') returning id into hid;
  insert into public.habit_schedules (habit_id, user_id, effective_from, recurrence_type, interval_days, start_date) values (hid, uid, today - 60, 'custom', 2, today - 60);
  for d in select g::date from generate_series(today - 60, today - 1, interval '1 day') g where (g::date - (today - 60)) % 2 = 0 loop
    if abs(hashtext(hid::text || d::text)) % 100 < 70 then
      insert into public.habit_completions (user_id, habit_id, local_date, status) values (uid, hid, d, 'completed');
    end if;
  end loop;
end $$;
