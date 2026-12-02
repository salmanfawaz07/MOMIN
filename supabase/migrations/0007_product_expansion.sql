-- MOMIN product expansion: goals, templates, achievements, Islamic content,
-- location preferences, and web push subscriptions.

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text not null default '',
  duration text not null check (duration in ('weekly','monthly','yearly')),
  target_value numeric not null check (target_value > 0),
  unit text not null default '',
  start_date date not null,
  deadline date not null,
  status text not null default 'active' check (status in ('active','paused','completed','archived')),
  current_value numeric not null default 0 check (current_value >= 0),
  linked_habit_id uuid,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (linked_habit_id, user_id) references public.habits(id, user_id) on delete set null
);
create index goals_user_status_idx on public.goals(user_id, status);
create trigger goals_updated before update on public.goals for each row execute function public.set_updated_at();

create table public.habit_templates (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name text not null,
  description text not null default '',
  habits jsonb not null default '[]'::jsonb,
  published boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.habit_templates (key, name, description, habits) values
('productive-student','Productive Student','Build a focused and consistent study routine','[{"name":"Attend classes","type":"checkbox","recurrence":"daily"},{"name":"Study","type":"duration","target":60,"unit":"min","recurrence":"daily"},{"name":"Revise previous topics","type":"checkbox","recurrence":"daily"},{"name":"Read","type":"duration","target":30,"unit":"min","recurrence":"daily"},{"name":"Sleep on time","type":"checkbox","recurrence":"daily"}]'),
('morning-discipline','Morning Discipline','Start the day calmly and deliberately','[{"name":"Wake up early","type":"checkbox","recurrence":"daily"},{"name":"Make your bed","type":"checkbox","recurrence":"daily"},{"name":"Morning prayer","type":"checkbox","recurrence":"daily"},{"name":"Morning adhkar","type":"checkbox","recurrence":"daily"},{"name":"Read Quran","type":"duration","target":20,"unit":"min","recurrence":"daily"},{"name":"Exercise","type":"duration","target":30,"unit":"min","recurrence":"daily"},{"name":"Plan the day","type":"checkbox","recurrence":"daily"}]'),
('healthy-lifestyle','Healthy Lifestyle','Create sustainable health habits','[{"name":"Drink water","type":"checkbox","recurrence":"daily"},{"name":"Exercise","type":"duration","target":30,"unit":"min","recurrence":"daily"},{"name":"Walk","type":"duration","target":20,"unit":"min","recurrence":"daily"},{"name":"Maintain skincare","type":"checkbox","recurrence":"daily"},{"name":"Sleep adequately","type":"checkbox","recurrence":"daily"}]'),
('spiritual-growth','Spiritual Growth','Strengthen worship and daily remembrance','[{"name":"Fajr prayer","type":"checkbox","recurrence":"daily"},{"name":"Dhuhr prayer","type":"checkbox","recurrence":"daily"},{"name":"Asr prayer","type":"checkbox","recurrence":"daily"},{"name":"Maghrib prayer","type":"checkbox","recurrence":"daily"},{"name":"Isha prayer","type":"checkbox","recurrence":"daily"},{"name":"Quran recitation","type":"duration","target":20,"unit":"min","recurrence":"daily"},{"name":"Morning adhkar","type":"checkbox","recurrence":"daily"},{"name":"Evening adhkar","type":"checkbox","recurrence":"daily"}]');

create table public.achievements (
  key text primary key,
  title text not null,
  description text not null,
  icon text not null default 'trophy',
  threshold integer not null,
  kind text not null check (kind in ('first_completion','streak','completion_count','goal_completed'))
);
insert into public.achievements (key,title,description,icon,threshold,kind) values
('first-step','First Step','Complete your first habit','sparkles',1,'first_completion'),
('getting-started','Getting Started','Complete a habit for 3 consecutive days','flame',3,'streak'),
('one-week','One Week Strong','Complete a habit for 7 consecutive days','flame',7,'streak'),
('two-weeks','Two Weeks','Complete a habit for 14 consecutive days','medal',14,'streak'),
('monthly-discipline','Monthly Discipline','Complete a habit for 30 consecutive days','calendar',30,'streak'),
('century-club','Century Club','Complete a habit for 100 consecutive days','award',100,'streak'),
('consistent','Consistent','Complete 100 habit records','target',100,'completion_count'),
('goal-achiever','Goal Achiever','Complete your first goal','flag',1,'goal_completed');

create table public.user_achievements (
  user_id uuid not null references public.profiles(id) on delete cascade,
  achievement_key text not null references public.achievements(key) on delete cascade,
  earned_at timestamptz not null default now(),
  primary key (user_id, achievement_key)
);
create index user_achievements_user_idx on public.user_achievements(user_id);

create table public.hadiths (
  id uuid primary key default gen_random_uuid(),
  reference text not null,
  book text not null,
  chapter text not null default '',
  arabic text not null,
  english text not null,
  attribution text not null
);

insert into public.hadiths (reference, book, chapter, arabic, english, attribution)
values
('Sahih al-Bukhari 1','Revelation','How the Divine Inspiration started','إِنَّما الأَعْمالُ بِالنِّيَّاتِ','Actions are judged by intentions, and every person will be rewarded according to what they intended.','Sahih al-Bukhari, Vol. 1, Book 1, Hadith 1');

create table public.daily_hadiths (
  user_id uuid not null references public.profiles(id) on delete cascade,
  local_date date not null,
  hadith_id uuid not null references public.hadiths(id) on delete cascade,
  primary key (user_id, local_date)
);

create table public.sunnah_entries (
  id uuid primary key default gen_random_uuid(),
  category text not null,
  title text not null,
  short_description text not null,
  detailed_explanation text not null,
  practice_guidance text not null,
  arabic text not null default '',
  english text not null default '',
  reference text not null,
  source_book text not null,
  grading text not null default '',
  published boolean not null default true
);
create index sunnah_category_idx on public.sunnah_entries(category, published);

insert into public.sunnah_entries (category,title,short_description,detailed_explanation,practice_guidance,arabic,english,reference,source_book,grading) values
('Morning Sunnahs','Begin the day with remembrance','Remember Allah after waking and make the beginning of the day intentional.','Authentic supplications are prescribed for waking, and the morning remembrance is a means of keeping Allah in one''s thoughts throughout the day.','Learn the supplication for waking and recite the morning adhkar at a calm, consistent time.','الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا','All praise is for Allah who gave us life after having taken it from us.','Sahih al-Bukhari 6312','Sahih al-Bukhari','Sahih'),
('Eating Sunnahs','Eat with the right hand','Eating and drinking with the right hand follows the practice of the Prophet ﷺ.','The Prophet ﷺ instructed the Muslim to eat with the right hand and to begin with Allah''s name.','Use the right hand at meals and avoid correcting others harshly.','بِسْمِ اللَّهِ','In the name of Allah.','Sahih al-Bukhari 5376','Sahih al-Bukhari','Sahih'),
('Entering and leaving the home','Remember Allah when leaving home','A supplication protects and entrusts the believer to Allah before going out.','The supplication emphasizes reliance upon Allah and turning away from personal arrogance or independent power.','Say this briefly on leaving and rely on Allah throughout the journey.','بِسْمِ اللَّهِ، تَوَكَّلْتُ عَلَى اللَّهِ، وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ','In the name of Allah; I place my trust in Allah; there is no might nor power except with Allah.','Sunan Abi Dawud 5095','Sunan Abi Dawud','Sahih'),
('Sleeping Sunnahs','Settle down for sleep with remembrance','End the day with intentional remembrance and a clean heart.','Authentic sleeping adhkar were taught for protection and gratitude before sleep.','Use a short, authentic routine rather than assuming that every sleeping practice carries the same ruling.','بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا','In Your name, O Allah, I die and I live.','Sahih al-Bukhari 6324','Sahih al-Bukhari','Sahih');

create table public.user_sunnah_bookmarks (
  user_id uuid not null references public.profiles(id) on delete cascade,
  sunnah_id uuid not null references public.sunnah_entries(id) on delete cascade,
  practicing boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, sunnah_id)
);

create table public.prayer_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  latitude numeric,
  longitude numeric,
  location_name text,
  calculation_method text not null default 'MWL',
  asr_method text not null default 'standard',
  prayer_notifications boolean not null default false,
  updated_at timestamptz not null default now()
);
create trigger prayer_pref_updated before update on public.prayer_preferences for each row execute function public.set_updated_at();

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  user_agent text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, endpoint)
);
create index push_subscriptions_active_idx on public.push_subscriptions(active, user_id);
create trigger push_updated before update on public.push_subscriptions for each row execute function public.set_updated_at();

alter table public.goals add constraint goals_dates_check check (deadline >= start_date);

alter table public.goals enable row level security;
alter table public.habit_templates enable row level security;
alter table public.achievements enable row level security;
alter table public.user_achievements enable row level security;
alter table public.hadiths enable row level security;
alter table public.daily_hadiths enable row level security;
alter table public.sunnah_entries enable row level security;
alter table public.user_sunnah_bookmarks enable row level security;
alter table public.prayer_preferences enable row level security;
alter table public.push_subscriptions enable row level security;

create policy goals_all on public.goals for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy templates_read on public.habit_templates for select to anon, authenticated using (published);
create policy achievements_read on public.achievements for select to anon, authenticated using (true);
create policy user_achievements_all on public.user_achievements for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy hadiths_read on public.hadiths for select to authenticated using (true);
create policy daily_hadiths_all on public.daily_hadiths for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy sunnah_read on public.sunnah_entries for select to anon, authenticated using (published);
create policy sunnah_bookmarks_all on public.user_sunnah_bookmarks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy prayer_prefs_all on public.prayer_preferences for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy push_subscriptions_all on public.push_subscriptions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
