export const ISLAMIC_MONTHS = [
  'Muharram',
  'Safar',
  "Rabi' al-Awwal",
  "Rabi' al-Thani",
  'Jumada al-Ula',
  'Jumada al-Akhirah',
  'Rajab',
  "Sha'ban",
  'Ramadan',
  'Shawwal',
  "Dhu al-Qi'dah",
  'Dhu al-Hijjah',
] as const;

export type IslamicMonthVerse = {
  text: string;
  reference: string;
  source_url: string;
};

export type IslamicMonthHadith = {
  text: string;
  source: string;
  reference: string;
  grading: 'sahih' | 'hasan';
  grading_authority: string;
  source_url: string;
};

export type IslamicMonthContent = {
  month_number: number;
  month_name: string;
  introduction: string;
  significance: string;
  focus: string;
  recommended_practices: string;
  quran_verses: IslamicMonthVerse[];
  hadiths: IslamicMonthHadith[];
  reminders: string;
  preparation_guidance: string;
  publication_status: 'draft' | 'published';
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

export function isPublishedIslamicMonthContent(
  content: Pick<IslamicMonthContent, 'publication_status'> | null | undefined,
): boolean {
  return content?.publication_status === 'published';
}

export function canEditIslamicMonths(role: string | null | undefined) {
  return role === 'super_admin' || role === 'content_admin';
}

export function canPublishIslamicMonths(role: string | null | undefined) {
  return role === 'super_admin' || role === 'content_admin';
}
