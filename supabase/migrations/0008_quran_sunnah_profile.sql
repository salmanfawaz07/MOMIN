-- Daily Quran, a reviewed Sunnah editorial workflow, saved reading history,
-- and the location metadata required by prayer-time preferences.

create table public.quran_verses (
  id integer generated always as identity primary key,
  surah_number smallint not null check (surah_number between 1 and 114),
  ayah_number smallint not null check (ayah_number > 0),
  surah_name text not null,
  arabic text not null,
  translation text not null,
  translator text not null,
  theme text not null,
  source_url text not null,
  unique (surah_number, ayah_number)
);

insert into public.quran_verses
  (surah_number, ayah_number, surah_name, arabic, translation, translator, theme, source_url)
values
(2,286,'Al-Baqarah','لَا يُكَلِّفُ اللَّهُ نَفْسًا إِلَّا وُسْعَهَا ۚ لَهَا مَا كَسَبَتْ وَعَلَيْهَا مَا اكْتَسَبَتْ ۗ رَبَّنَا لَا تُؤَاخِذْنَا إِن نَسِينَا أَوْ أَخْطَأْنَا ۚ رَبَّنَا وَلَا تَحْمِلْ عَلَيْنَا إِصْرًا كَمَا حَمَلْتَهُ عَلَى الَّذِينَ مِنْ قَبْلِنَا ۚ رَبَّنَا وَلَا تُحَمِّلْنَا مَا لَا طَاقَةَ لَنَا بِهِ ۖ وَاعْفُ عَنَّا وَاغْفِرْ لَنَا وَارْحَمْنَا ۚ أَنْتَ مَوْلَانَا فَانْصُرْنَا عَلَى الْقَوْمِ الْكَافِرِينَ','Allah does not charge a soul except [with that within] its capacity. It will have [the consequence of] what [good] it has gained, and it will bear [the consequence of] what [evil] it has earned. "Our Lord, do not impose blame upon us if we have forgotten or erred. Our Lord, and lay not upon us a burden like that which You laid upon those before us. Our Lord, and burden us not with that which we have no ability to bear. And pardon us; and forgive us; and have mercy upon us. You are our protector, so give us victory over the disbelieving people."','Saheeh International','Mercy and capacity','https://api.alquran.cloud/v1/ayah/2:286/en.sahih'),
(94,5,'Ash-Sharh','فَإِنَّ مَعَ ٱلْعُسْرِ يُسْرًا','For indeed, with hardship [will be] ease.','Saheeh International','Hope and patience','https://api.alquran.cloud/v1/ayah/94:5/editions/quran-uthmani,en.sahih'),
(94,6,'Ash-Sharh','إِنَّ مَعَ ٱلْعُسْرِ يُسْرًۭا','Indeed, with hardship [will be] ease.','Saheeh International','Hope and patience','https://api.alquran.cloud/v1/ayah/94:6/editions/quran-uthmani,en.sahih'),
(39,53,'Az-Zumar','۞ قُلْ يَٰعِبَادِىَ ٱلَّذِينَ أَسْرَفُوا۟ عَلَىٰٓ أَنفُسِهِمْ لَا تَقْنَطُوا۟ مِن رَّحْمَةِ ٱللَّهِ ۚ إِنَّ ٱللَّهَ يَغْفِرُ ٱلذُّنُوبَ جَمِيعًا ۚ إِنَّهُۥ هُوَ ٱلْغَفُورُ ٱلرَّحِيمُ','Say, "O My servants who have transgressed against themselves [by sinning], do not despair of the mercy of Allah. Indeed, Allah forgives all sins. Indeed, it is He who is the Forgiving, the Merciful."','Saheeh International','Hope and forgiveness','https://api.alquran.cloud/v1/ayah/39:53/editions/quran-uthmani,en.sahih'),
(13,28,'Ar-Ra''d','ٱلَّذِينَ ءَامَنُوا۟ وَتَطْمَئِنُّ قُلُوبُهُم بِذِكْرِ ٱللَّهِ ۗ أَلَا بِذِكْرِ ٱللَّهِ تَطْمَئِنُّ ٱلْقُلُوبُ','Those who have believed and whose hearts are assured by the remembrance of Allah. Unquestionably, by the remembrance of Allah hearts are assured.','Saheeh International','Remembrance and tranquility','https://api.alquran.cloud/v1/ayah/13:28/editions/quran-uthmani,en.sahih'),
(2,152,'Al-Baqarah','فَٱذْكُرُونِىٓ أَذْكُرْكُمْ وَٱشْكُرُوا۟ لِى وَلَا تَكْفُرُونِ','So remember Me; I will remember you. And be grateful to Me and do not deny Me.','Saheeh International','Gratitude and remembrance','https://api.alquran.cloud/v1/ayah/2:152/editions/quran-uthmani,en.sahih'),
(3,139,'Ali ''Imran','وَلَا تَهِنُوا۟ وَلَا تَحْزَنُوا۟ وَأَنتُمُ ٱلْأَعْلَوْنَ إِن كُنتُم مُّؤْمِنِينَ','So do not weaken and do not grieve, and you will be superior if you are [true] believers.','Saheeh International','Courage and perseverance','https://api.alquran.cloud/v1/ayah/3:139/editions/quran-uthmani,en.sahih'),
(65,3,'At-Talaq','وَيَرْزُقْهُ مِنْ حَيْثُ لَا يَحْتَسِبُ ۚ وَمَن يَتَوَكَّلْ عَلَى ٱللَّهِ فَهُوَ حَسْبُهُۥٓ ۚ إِنَّ ٱللَّهَ بَٰلِغُ أَمْرِهِۦ ۚ قَدْ جَعَلَ ٱللَّهُ لِكُلِّ شَىْءٍۢ قَدْرًۭا','And will provide for him from where he does not expect. And whoever relies upon Allah - then He is sufficient for him. Indeed, Allah will accomplish His purpose. Allah has already set for everything a [decreed] extent.','Saheeh International','Trust in Allah','https://api.alquran.cloud/v1/ayah/65:3/editions/quran-uthmani,en.sahih');

create unique index if not exists hadiths_reference_uq on public.hadiths(reference);
update public.hadiths set
  arabic='إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ، وَإِنَّمَا لِكُلِّ امْرِئٍ مَا نَوَى',
  english='The reward of deeds depends upon intentions, and each person will be rewarded according to what they intended.',
  attribution='Sahih al-Bukhari 1 · https://sunnah.com/bukhari:1'
where reference='Sahih al-Bukhari 1';
insert into public.hadiths (reference,book,chapter,arabic,english,attribution) values
('Sahih al-Bukhari 13','Belief','To wish for another what one wishes for oneself','لا يُؤْمِنُ أَحَدُكُمْ حَتَّى يُحِبَّ لأَخِيهِ مَا يُحِبُّ لِنَفْسِهِ','None of you will have faith till he wishes for his brother what he likes for himself.','Sahih al-Bukhari 13 · https://sunnah.com/bukhari:13'),
('Sahih al-Bukhari 5376','Food and Meals','Mention Allah and eat with the right hand','يَا غُلَامُ سَمِّ اللَّهَ، وَكُلْ بِيَمِينِكَ، وَكُلْ مِمَّا يَلِيكَ','Mention the Name of Allah, eat with your right hand, and eat from what is near you.','Sahih al-Bukhari 5376 · https://sunnah.com/bukhari:5376'),
('Sahih al-Bukhari 6018','Good Manners and Form','Neighbour, guest, and speech','مَنْ كَانَ يُؤْمِنُ بِاللَّهِ وَالْيَوْمِ الآخِرِ فَلْيَقُلْ خَيْرًا أَوْ لِيَصْمُتْ','Whoever believes in Allah and the Last Day should speak good or remain silent.','Sahih al-Bukhari 6018 · https://sunnah.com/bukhari:6018'),
('Sahih al-Bukhari 6116','Good Manners and Form','Do not become angry','لاَ تَغْضَبْ','Do not become angry.','Sahih al-Bukhari 6116 · https://sunnah.com/bukhari:6116'),
('Sahih al-Bukhari 10','Belief','Avoid harm with speech and actions','الْمُسْلِمُ مَنْ سَلِمَ الْمُسْلِمُونَ مِنْ لِسَانِهِ وَيَدِهِ','A Muslim is one from whose tongue and hand Muslims are safe.','Sahih al-Bukhari 10 · https://sunnah.com/bukhari:10'),
('Sahih al-Bukhari 2442','Oppressions','Help someone in need','وَمَنْ كَانَ فِي حَاجَةِ أَخِيهِ كَانَ اللَّهُ فِي حَاجَتِهِ','Whoever is helping his brother, Allah will help him.','Sahih al-Bukhari 2442 · https://sunnah.com/bukhari:2442'),
('Sahih al-Bukhari 5641','Patients','Find hope through hardship','مَا يُصِيبُ الْمُسْلِمَ مِنْ نَصَبٍ وَلَا وَصَبٍ وَلَا هَمٍّ وَلَا حُزْنٍ','No fatigue, illness, worry, or grief befalls a Muslim...','Sahih al-Bukhari 5641 · https://sunnah.com/bukhari:5641'),
('Sahih al-Bukhari 6412','To Make the Heart Tender','Value health and free time','نِعْمَتَانِ مَغْبُونٌ فِيهِمَا كَثِيرٌ مِنَ النَّاسِ، الصِّحَّةُ وَالْفَرَاغُ','There are two blessings many people lose: health and free time.','Sahih al-Bukhari 6412 · https://sunnah.com/bukhari:6412'),
('Sahih al-Bukhari 5027','Virtues of the Qur''an','Learn and teach the Qur''an','خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ','The best among you are those who learn the Qur''an and teach it.','Sahih al-Bukhari 5027 · https://sunnah.com/bukhari:5027'),
('Sahih al-Bukhari 5971','Good Manners and Form','The best companionship is due to the mother','أُمُّكَ · أُمُّكَ · أُمُّكَ · ثُمَّ أَبُوكَ','The Prophet ﷺ named your mother three times, then your father, when asked who is most entitled to good companionship.','Sahih al-Bukhari 5971 · https://sunnah.com/bukhari:5971'),
('Sahih al-Bukhari 2076','Sales and Trade','Be gracious in buying and selling','رَحِمَ اللَّهُ رَجُلًا سَمْحًا إِذَا بَاعَ، وَإِذَا اشْتَرَى، وَإِذَا اقْتَضَى','May Allah have mercy on the person who is gracious when selling, buying, and asking for repayment.','Sahih al-Bukhari 2076 · https://sunnah.com/bukhari:2076'),
('Sahih al-Bukhari 5630','Drinks','Do not breathe into the drinking vessel','إِذَا شَرِبَ أَحَدُكُمْ فَلَا يَتَنَفَّسْ فِي الْإِنَاءِ','When one of you drinks, do not breathe into the vessel.','Sahih al-Bukhari 5630 · https://sunnah.com/bukhari:5630'),
('Sahih al-Bukhari 444','Prayers (Salat)','Pray before sitting when entering a mosque','إِذَا دَخَلَ أَحَدُكُمُ الْمَسْجِدَ فَلْيَرْكَعْ رَكْعَتَيْنِ قَبْلَ أَنْ يَجْلِسَ','If anyone enters a mosque, let them pray two units before sitting.','Sahih al-Bukhari 444 · https://sunnah.com/bukhari:444'),
('Sahih al-Bukhari 6324','Invocations','What to say when going to bed and waking','بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا · الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا، وَإِلَيْهِ النُّشُورُ','In Your name, O Allah, I die and I live. All praise is for Allah, who gave us life after causing us to die, and to Him is the resurrection.','Sahih al-Bukhari 6324 · https://sunnah.com/bukhari:6324')
on conflict (reference) do nothing;

create table public.daily_ayahs (
  user_id uuid not null references public.profiles(id) on delete cascade,
  local_date date not null,
  verse_id integer not null references public.quran_verses(id) on delete cascade,
  primary key (user_id, local_date)
);

create table public.sunnah_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null unique,
  description text not null default '',
  position smallint not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.sunnah_categories (slug,name,position) values
('morning-waking','Morning and Waking Sunnahs',1),
('evening','Evening Sunnahs',2),
('sleeping','Sleeping Sunnahs',3),
('eating','Eating Sunnahs',4),
('drinking','Drinking Sunnahs',5),
('home','Entering and Leaving the Home',6),
('salah-worship','Salah and Worship',7),
('wudu-purification','Wudu and Purification',8),
('quran-remembrance','Quran and Remembrance',9),
('hygiene-fitrah','Personal Hygiene and Fitrah',10),
('grooming','Grooming and Appearance',11),
('dress-footwear','Dressing and Footwear',12),
('family-relationships','Family and Relationships',13),
('marriage','Marriage and Spousal Treatment',14),
('children-parenting','Children and Parenting',15),
('parents-relatives','Parents and Relatives',16),
('neighbours-guests','Neighbours and Guests',17),
('social-interactions','Social Interactions',18),
('character-manners','Character and Manners',19),
('speech','Speech and Communication',20),
('travelling','Travelling and Transportation',21),
('mosque','Mosque Etiquette',22),
('friday','Friday Sunnahs',23),
('ramadan-fasting','Ramadan and Fasting',24),
('eid-occasions','Eid and Special Occasions',25),
('charity','Charity and Generosity',26),
('health-wellbeing','Health and Wellbeing',27),
('work-business','Work, Business and Trade',28),
('food-hospitality','Food, Hospitality and Celebrations',29),
('nature-animals','Nature, Animals and Environment',30),
('difficulties-grief','Difficulties, Illness and Grief',31),
('repentance','Repentance and Forgiveness',32),
('supplications','Daily Supplications',33),
('everyday','General Everyday Sunnahs',34)
on conflict (slug) do nothing;

alter table public.sunnah_entries add column if not exists slug text;
alter table public.sunnah_entries add column if not exists category_id uuid references public.sunnah_categories(id) on delete set null;
alter table public.sunnah_entries add column if not exists hadith_number text;
alter table public.sunnah_entries add column if not exists source_url text not null default '';
alter table public.sunnah_entries add column if not exists scholarly_notes text not null default '';
alter table public.sunnah_entries add column if not exists status text not null default 'published'
  check (status in ('draft','review','published','archived'));
alter table public.sunnah_entries add column if not exists created_at timestamptz not null default now();
alter table public.sunnah_entries add column if not exists updated_at timestamptz not null default now();
alter table public.sunnah_entries add column if not exists created_by uuid references public.profiles(id) on delete set null;

update public.sunnah_entries set
  slug = coalesce(nullif(slug,''), trim(both '-' from regexp_replace(lower(title), '[^a-z0-9]+', '-', 'g'))),
  hadith_number = coalesce(nullif(hadith_number,''), reference),
  category_id = (select id from public.sunnah_categories c where lower(c.name) = lower(sunnah_entries.category) limit 1);
update public.sunnah_entries set category_id = (select id from public.sunnah_categories where slug='morning-waking') where category='Morning Sunnahs' and category_id is null;
update public.sunnah_entries set category_id = (select id from public.sunnah_categories where slug='home') where category='Entering and leaving the home' and category_id is null;
update public.sunnah_entries set category_id = (select id from public.sunnah_categories where slug='sleeping') where category='Sleeping Sunnahs' and category_id is null;
update public.sunnah_entries set category_id = (select id from public.sunnah_categories where slug='eating') where category='Eating Sunnahs' and category_id is null;
update public.sunnah_entries set
  category='Morning and Waking Sunnahs',
  category_id=(select id from public.sunnah_categories where slug='morning-waking'),
  title='Remember Allah upon waking',
  arabic='الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا، وَإِلَيْهِ النُّشُورُ',
  english='All praise is for Allah, who gave us life after causing us to die, and to Him is the resurrection.',
  reference='Sahih al-Bukhari 6324',
  hadith_number='6324',
  source_url='https://sunnah.com/bukhari:6324'
where reference='Sahih al-Bukhari 6312';
update public.sunnah_entries set source_url='https://sunnah.com/bukhari:5376' where reference='Sahih al-Bukhari 5376';
update public.sunnah_entries set source_url='https://sunnah.com/abudawud:5095' where reference='Sunan Abi Dawud 5095';
update public.sunnah_entries set source_url='https://sunnah.com/bukhari:6324' where reference='Sahih al-Bukhari 6324';
insert into public.sunnah_entries
  (category,category_id,title,slug,short_description,detailed_explanation,practice_guidance,arabic,english,source_book,hadith_number,reference,source_url,grading,scholarly_notes,status,published)
values
('Social Interactions',(select id from public.sunnah_categories where slug='social-interactions'),'Wish for others what you wish for yourself','wish-for-others-what-you-wish-for-yourself','The Prophet ﷺ connected sincere concern for others with faith.','Anas reported that the Prophet ﷺ said a person should wish for their Muslim brother what they wish for themselves. This is a concise teaching about goodwill, not a claim that everyone must make identical choices.','At work, at home, and in community life, consider what would be fair and beneficial for the other person as well as yourself.','لا يُؤْمِنُ أَحَدُكُمْ حَتَّى يُحِبَّ لأَخِيهِ مَا يُحِبُّ لِنَفْسِهِ','None of you will have faith till he wishes for his brother what he likes for himself.','Sahih al-Bukhari','13','Sahih al-Bukhari 13','https://sunnah.com/bukhari:13','Sahih','Narration and wording verified against the cited collection. The entry presents a general ethical teaching, not a legal ruling.','published',true),
('Speech and Communication',(select id from public.sunnah_categories where slug='speech'),'Speak good or remain silent','speak-good-or-remain-silent','Choose beneficial speech and refrain from harmful words.','The Prophet ﷺ taught that belief in Allah and the Last Day should be reflected in speech: say what is good or remain silent. The same narration also speaks about neighbours and guests.','Pause before speaking or posting. Prefer truthful, helpful words; silence is better than speech that harms.','مَنْ كَانَ يُؤْمِنُ بِاللَّهِ وَالْيَوْمِ الآخِرِ فَلْيَقُلْ خَيْرًا أَوْ لِيَصْمُتْ','Whoever believes in Allah and the Last Day should speak good or remain silent.','Sahih al-Bukhari','6018','Sahih al-Bukhari 6018','https://sunnah.com/bukhari:6018','Sahih','This is one part of a narration that also mentions neighbourly care and hospitality.','published',true),
('Neighbours and Guests',(select id from public.sunnah_categories where slug='neighbours-guests'),'Do not harm neighbours and honour guests','care-for-neighbours-and-guests','The Prophet ﷺ linked faith with good treatment of neighbours and guests.','In the cited narration, the Prophet ﷺ warns against harming a neighbour and encourages generous hospitality toward a guest. The manner and means of hospitality depend on ability and circumstance.','Avoid causing preventable disturbance or harm to neighbours. Welcome guests kindly within your means; generosity is not a reason to take on hardship.','','','Sahih al-Bukhari','6018','Sahih al-Bukhari 6018','https://sunnah.com/bukhari:6018','Sahih','Hospitality should be understood with capacity and context; this entry does not prescribe a fixed expense or custom.','published',true),
('Character and Manners',(select id from public.sunnah_categories where slug='character-manners'),'Restraint when angered','restraint-when-angered','A concise prophetic counsel advises against giving in to anger.','A man repeatedly asked the Prophet ﷺ for advice, and he repeatedly replied, “Do not become angry.” The narration gives brief counsel and does not erase the need to address harm or seek help when needed.','When anger rises, take a pause before responding. For a specific religious or safety concern, seek appropriate trusted support.','لاَ تَغْضَبْ','Do not become angry.','Sahih al-Bukhari','6116','Sahih al-Bukhari 6116','https://sunnah.com/bukhari:6116','Sahih','A short narration; detailed application can vary by situation.','published',true),
('Social Interactions',(select id from public.sunnah_categories where slug='social-interactions'),'Help people in difficulty','help-people-in-difficulty','Helping another person is a valued act of care and solidarity.','The Prophet ﷺ taught that whoever attends to a brother’s need will receive Allah’s help. The narration also mentions relieving distress and protecting dignity.','Offer practical help when it is safe, welcome, and within your ability. Respect privacy and avoid exposing someone’s hardship.','وَمَنْ كَانَ فِي حَاجَةِ أَخِيهِ كَانَ اللَّهُ فِي حَاجَتِهِ','Whoever is helping his brother, Allah will help him.','Sahih al-Bukhari','2442','Sahih al-Bukhari 2442','https://sunnah.com/bukhari:2442','Sahih','The quote is an excerpt from a longer narration; its wider wording and context are available at the source.','published',true),
('Health and Wellbeing',(select id from public.sunnah_categories where slug='health-wellbeing'),'Value health and free time','value-health-and-free-time','A narration reminds believers not to take health and free time for granted.','Ibn Abbas reported the Prophet ﷺ as describing health and free time as two blessings many people fail to make good use of.','Use available time and wellbeing thoughtfully, without turning self-care into guilt or neglecting rest and responsibilities.','نِعْمَتَانِ مَغْبُونٌ فِيهِمَا كَثِيرٌ مِنَ النَّاسِ، الصِّحَّةُ وَالْفَرَاغُ','There are two blessings many people lose: health and free time.','Sahih al-Bukhari','6412','Sahih al-Bukhari 6412','https://sunnah.com/bukhari:6412','Sahih','This is ethical encouragement, not medical advice.','published',true),
('Difficulties, Illness and Grief',(select id from public.sunnah_categories where slug='difficulties-grief'),'Seek hope during illness and hardship','hope-during-illness-and-hardship','A narration offers spiritual comfort during pain without replacing practical care.','The Prophet ﷺ described hardship experienced by a Muslim, even a thorn-prick, as a means by which sins may be expiated. This is offered as comfort, not as a reason to dismiss pain or avoid medical care.','Offer compassion to people who are unwell, support their practical needs, and seek qualified care when needed.','مَا يُصِيبُ الْمُسْلِمَ مِنْ نَصَبٍ وَلَا وَصَبٍ وَلَا هَمٍّ وَلَا حُزْنٍ','No fatigue, illness, worry, or grief befalls a Muslim...','Sahih al-Bukhari','5641','Sahih al-Bukhari 5641','https://sunnah.com/bukhari:5641','Sahih','The cited narration is graded Sahih. Spiritual comfort must not be used to discourage treatment.','published',true),
('Quran and Remembrance',(select id from public.sunnah_categories where slug='quran-remembrance'),'Learn and teach the Qur''an','learn-and-teach-the-quran','The Prophet ﷺ praised learning the Qur''an and teaching it.','Uthman reported the Prophet ﷺ as saying that the best people are those who learn the Qur''an and teach it. The narration is a concise encouragement to engage with the Qur''an and share its learning responsibly.','Set aside a manageable time to learn recitation or meaning from a reliable teacher or resource. Share what you have learned accurately and with humility.','خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ','The best among you are those who learn the Qur''an and teach it.','Sahih al-Bukhari','5027','Sahih al-Bukhari 5027','https://sunnah.com/bukhari:5027','Sahih','Narration verified against the cited collection. Learning and teaching should be grounded in reliable knowledge.','published',true),
('Parents and Relatives',(select id from public.sunnah_categories where slug='parents-relatives'),'Give special care to your mother','give-special-care-to-your-mother','The Prophet ﷺ emphasized a mother''s right to good companionship.','When asked who was most entitled to good companionship, the Prophet ﷺ replied “your mother” three times, then “your father.” This highlights the mother''s particular claim without diminishing the rights of other family members.','Show care through respectful speech, regular contact, practical help, and attention to your parents'' circumstances. Consider safety and healthy boundaries where needed.','أُمُّكَ · أُمُّكَ · أُمُّكَ · ثُمَّ أَبُوكَ','Your mother. Your mother. Your mother. Then your father.','Sahih al-Bukhari','5971','Sahih al-Bukhari 5971','https://sunnah.com/bukhari:5971','Sahih','The narration identifies priority in good companionship; it does not remove other relatives'' rights or justify harm.','published',true),
('Work, Business and Trade',(select id from public.sunnah_categories where slug='work-business'),'Be gracious in buying, selling, and seeking repayment','be-gracious-in-business','The Prophet ﷺ prayed for mercy for those who deal graciously in everyday transactions.','Jabir reported that the Prophet ﷺ invoked Allah''s mercy for a person who is easy-going when selling, buying, and asking for repayment. This encourages fairness and kindness in trade and debt collection.','Be clear about terms, avoid needless harshness, and seek or offer reasonable flexibility when circumstances allow.','رَحِمَ اللَّهُ رَجُلًا سَمْحًا إِذَا بَاعَ، وَإِذَا اشْتَرَى، وَإِذَا اقْتَضَى','May Allah have mercy on the person who is gracious when selling, buying, and asking for repayment.','Sahih al-Bukhari','2076','Sahih al-Bukhari 2076','https://sunnah.com/bukhari:2076','Sahih','A general ethical encouragement; specific contracts and financial rulings require qualified guidance.','published',true),
('Drinking Sunnahs',(select id from public.sunnah_categories where slug='drinking'),'Do not breathe into the drinking vessel','do-not-breathe-into-drinking-vessel','The Prophet ﷺ instructed people not to breathe into a vessel while drinking.','Abu Qatadah reported that the Prophet ﷺ instructed a person who drinks not to breathe into the vessel. The same narration also gives separate guidance about using the right hand for certain acts.','Move the vessel away from your mouth before breathing. This is especially considerate when sharing drinks or serving others.','إِذَا شَرِبَ أَحَدُكُمْ فَلَا يَتَنَفَّسْ فِي الْإِنَاءِ','When one of you drinks, do not breathe into the vessel.','Sahih al-Bukhari','5630','Sahih al-Bukhari 5630','https://sunnah.com/bukhari:5630','Sahih','The cited text contains additional instructions; this entry covers only the drinking-vessel guidance.','published',true),
('Mosque Etiquette',(select id from public.sunnah_categories where slug='mosque'),'Pray two units before sitting in the mosque','pray-before-sitting-in-mosque','A narration teaches prayer before sitting when entering a mosque.','Abu Qatadah reported the Prophet ﷺ as saying that a person entering the mosque should pray two units before sitting. This is commonly known as the mosque greeting prayer.','When entering and the circumstances allow, pray two units before sitting. Questions about timing, an ongoing congregational prayer, or a sermon can involve scholarly detail; follow trusted local guidance.','إِذَا دَخَلَ أَحَدُكُمُ الْمَسْجِدَ فَلْيَرْكَعْ رَكْعَتَيْنِ قَبْلَ أَنْ يَجْلِسَ','If anyone enters a mosque, let them pray two units before sitting.','Sahih al-Bukhari','444','Sahih al-Bukhari 444','https://sunnah.com/bukhari:444','Sahih','The report is authentic. Its application alongside prayer-time rulings and other circumstances has scholarly detail.','published',true)
on conflict do nothing;
create unique index if not exists sunnah_entries_slug_uq on public.sunnah_entries(slug) where slug is not null;
create index if not exists sunnah_entries_status_category_idx on public.sunnah_entries(status,category_id);
create trigger sunnah_entries_updated before update on public.sunnah_entries for each row execute function public.set_updated_at();

create table public.daily_sunnahs (
  user_id uuid not null references public.profiles(id) on delete cascade,
  local_date date not null,
  sunnah_id uuid not null references public.sunnah_entries(id) on delete cascade,
  primary key (user_id, local_date)
);

create table public.user_sunnah_views (
  user_id uuid not null references public.profiles(id) on delete cascade,
  sunnah_id uuid not null references public.sunnah_entries(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (user_id, sunnah_id)
);
create index user_sunnah_views_recent_idx on public.user_sunnah_views(user_id,viewed_at desc);

alter table public.prayer_preferences add column if not exists timezone text;

alter table public.quran_verses enable row level security;
alter table public.daily_ayahs enable row level security;
alter table public.sunnah_categories enable row level security;
alter table public.daily_sunnahs enable row level security;
alter table public.user_sunnah_views enable row level security;

create policy quran_verses_read on public.quran_verses for select to authenticated using (true);
create policy daily_ayahs_all on public.daily_ayahs for all to authenticated
  using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy sunnah_categories_read on public.sunnah_categories for select to anon,authenticated
  using (published or public.is_admin());
create policy sunnah_categories_admin on public.sunnah_categories for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy daily_sunnahs_all on public.daily_sunnahs for all to authenticated
  using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy user_sunnah_views_all on public.user_sunnah_views for all to authenticated
  using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy sunnah_entries_admin on public.sunnah_entries for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Preserve the first four shipped entries and their foreign-key bookmark IDs.
-- New entries default to draft in the admin action; publication requires admin review.
