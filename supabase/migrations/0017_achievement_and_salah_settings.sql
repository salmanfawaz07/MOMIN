alter table public.achievements
  add column if not exists category text,
  add column if not exists unlock_description text,
  add column if not exists target_value integer,
  add column if not exists active boolean not null default true,
  add column if not exists created_at timestamptz not null default now();

update public.achievements
set category = case
  when key in ('first-step','getting-started','one-week','two-weeks','monthly-discipline','century-club','consistent') then 'Habit'
  when kind = 'streak' then 'Streak'
  else 'Deen'
end,
unlock_description = coalesce(unlock_description, description),
target_value = coalesce(target_value, threshold);

insert into public.achievements (key,title,description,icon,threshold,kind,category,unlock_description,target_value,active)
values
  ('first-salah','First Salah','Complete your first Salah','moon',1,'first_completion','Salah','Complete one Salah',1,true),
  ('five-prayers','Five Prayers','Complete all five Salah in one day','sun',5,'completion_count','Salah','Complete Fajr, Dhuhr, Asr, Maghrib, and Isha',5,true),
  ('salah-3-day','Salah Consistency','Complete all five Salah for 3 days','flame',3,'streak','Salah','Complete all five Salah on 3 days',3,true),
  ('salah-7-day','Prayer Commitment','Complete all five Salah for 7 days','medal',7,'streak','Salah','Complete all five Salah on 7 days',7,true),
  ('salah-30-day','Dedicated Worshipper','Complete all five Salah for 30 days','award',30,'streak','Salah','Complete all five Salah on 30 days',30,true),
  ('salah-100-day','Consistent Worship','Complete all five Salah for 100 days','trophy',100,'streak','Salah','Complete all five Salah on 100 days',100,true),
  ('habit-builder','Habit Builder','Complete 10 habits','sparkles',10,'completion_count','Habit','Complete 10 habit records',10,true),
  ('habit-master','Habit Master','Complete a 30-day habit challenge','calendar',30,'completion_count','Habit','Complete 30 habit records',30,true),
  ('streak-3','3-Day Streak','Maintain an activity streak for 3 days','flame',3,'streak','Streak','Stay active for 3 days',3,true),
  ('streak-7','7-Day Streak','Maintain an activity streak for 7 days','flame',7,'streak','Streak','Stay active for 7 days',7,true),
  ('streak-14','14-Day Streak','Maintain an activity streak for 14 days','medal',14,'streak','Streak','Stay active for 14 days',14,true),
  ('streak-30','30-Day Streak','Maintain an activity streak for 30 days','calendar',30,'streak','Streak','Stay active for 30 days',30,true),
  ('streak-60','60-Day Streak','Maintain an activity streak for 60 days','award',60,'streak','Streak','Stay active for 60 days',60,true),
  ('streak-100','100-Day Streak','Maintain an activity streak for 100 days','trophy',100,'streak','Streak','Stay active for 100 days',100,true),
  ('first-sunnah','First Sunnah Saved','Save your first Sunnah','book-open',1,'first_completion','Deen','Save one Sunnah',1,true),
  ('first-dhikr','First Dhikr Completed','Complete your first Dhikr','sparkles',1,'first_completion','Deen','Complete one Dhikr',1,true),
  ('first-dua','First Dua Bookmarked','Bookmark your first Dua','heart',1,'first_completion','Deen','Bookmark one Dua',1,true),
  ('first-community-post','First Community Post','Publish your first community post','message-circle',1,'first_completion','Community','Publish one community post',1,true),
  ('community-contributor','Community Contributor','Build a useful community presence','users',10,'completion_count','Community','Complete 10 community interactions',10,true)
on conflict (key) do update
set title=excluded.title,
    description=excluded.description,
    icon=excluded.icon,
    threshold=excluded.threshold,
    kind=excluded.kind,
    category=excluded.category,
    unlock_description=excluded.unlock_description,
    target_value=excluded.target_value;

alter table public.user_achievements
  add column if not exists progress integer not null default 0;

create table if not exists public.salah_notification_settings (
  user_id uuid not null references public.profiles(id) on delete cascade,
  prayer_key text not null check (prayer_key in ('Fajr','Dhuhr','Asr','Maghrib','Isha')),
  notifications_enabled boolean not null default true,
  reminder_minutes integer not null default 10 check (reminder_minutes between 0 and 1440),
  adhan_enabled boolean not null default true,
  adhan_source text not null default 'system',
  adhan_url text,
  updated_at timestamptz not null default now(),
  primary key (user_id, prayer_key)
);

alter table public.salah_notification_settings enable row level security;
drop policy if exists salah_notification_settings_own on public.salah_notification_settings;
create policy salah_notification_settings_own on public.salah_notification_settings
  for all to authenticated
  using (auth.uid()=user_id)
  with check (auth.uid()=user_id);
