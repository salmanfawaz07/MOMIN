-- Hide only untouched Sunnah examples shipped by migrations 0007 and 0008.
alter table public.sunnah_entries disable trigger sunnah_entries_workflow_guard;

update public.sunnah_entries
set status = 'archived',
    published = false,
    published_at = null,
    published_by = null,
    deleted_at = now(),
    deleted_by = null
where created_by is null
  and version = 1
  and slug in (
    'begin-the-day-with-remembrance',
    'eat-with-the-right-hand',
    'remember-allah-when-leaving-home',
    'settle-down-for-sleep-with-remembrance',
    'wish-for-others-what-you-wish-for-yourself',
    'speak-good-or-remain-silent',
    'care-for-neighbours-and-guests',
    'restraint-when-angered',
    'help-people-in-difficulty',
    'value-health-and-free-time',
    'hope-during-illness-and-hardship',
    'learn-and-teach-the-quran',
    'give-special-care-to-your-mother',
    'be-gracious-in-business',
    'do-not-breathe-into-drinking-vessel',
    'pray-before-sitting-in-mosque'
  );

alter table public.sunnah_entries enable trigger sunnah_entries_workflow_guard;
