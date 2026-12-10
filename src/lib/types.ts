import type { DateFormat, YMD } from './dates.ts';
import type { HabitType, Recurrence, ScheduleVersion } from './schedule.ts';
import type { ThemePreference } from './themes';
export interface Profile { id: string; display_name: string; email: string | null; avatar_url: string | null; timezone: string; week_start: 0 | 1 | 6; date_format: DateFormat; time_format: '24h' | '12h'; theme: ThemePreference; role: 'user' | 'admin'; onboarded: boolean; account_created_at?: string }
export interface Category { id: string; name: string; icon: string | null }
export interface Habit { id: string; category_id: string | null; name: string; description: string; icon: string | null; prayer_key: 'Fajr'|'Dhuhr'|'Asr'|'Maghrib'|'Isha'|null; habit_type: HabitType; target_value: number | null; unit: string | null; increment: number; threshold: number; status: 'active' | 'paused' | 'archived'; created_at: string }
export type Schedule = ScheduleVersion;
export interface Completion { id: string; habit_id: string; local_date: YMD; status: 'completed' | 'partial'; numeric_value: number | null; duration_seconds: number | null; target_snapshot: number | null }
export interface NotifPrefs { enabled: boolean; preferences: { daily_time?: string | null; muted_habits?: string[]; muted_prayers?: ('Fajr'|'Dhuhr'|'Asr'|'Maghrib'|'Isha')[]; quiet_start?: string | null; quiet_end?: string | null } }
export interface Goal {
  id: string; title: string; description: string; duration: 'weekly'|'monthly'|'yearly';
  target_value: number; unit: string; start_date: YMD; deadline: YMD;
  status: 'active'|'paused'|'completed'|'archived'; current_value: number;
  linked_habit_id: string|null; completed_at: string|null;
}
export interface Hadith {
  id: string; reference: string; book: string; chapter: string;
  arabic: string; english: string; attribution: string;
}
export interface SunnahEntry {
  id: string; category: string; title: string; short_description: string;
  detailed_explanation: string; practice_guidance: string; arabic: string;
  english: string; reference: string; source_book: string; grading: string;
  slug?: string; category_id?: string|null; hadith_number?: string|null;
  source_url?: string; scholarly_notes?: string; verification_status?: 'unverified'|'verified'|'needs_review';
  source_type?: 'quran'|'hadith'|'scholarly_explanation'|'other'; chapter?: string; narrator?: string;
  arabic_source_reference?: string; english_source_reference?: string; grading_authority?: string;
  verification_notes?: string; tags?: string[]; benefits?: string; practical_application?: string;
  when_to_practice?: string; reward_text?: string; reward_reference?: string;
  status?: 'draft'|'review'|'approved'|'rejected'|'published'|'unpublished'|'archived';
}
export interface SunnahCategory { id: string; slug: string; name: string; description: string; position: number }
export interface QuranVerse {
  id: number; surah_number: number; ayah_number: number; surah_name: string;
  arabic: string; translation: string; translator: string; theme: string; source_url: string;
}
export interface PrayerPreferences {
  latitude: number|null; longitude: number|null; location_name: string|null;
  timezone?: string|null;
  calculation_method: 'MWL'|'ISNA'|'Egypt'|'Makkah'|'Karachi'|'Tehran'|'Jafari';
  asr_method: 'standard'|'hanafi'; prayer_notifications: boolean;
}
export interface CommunityProfile {
  user_id: string; username: string; display_name: string; avatar_url: string|null;
  bio: string; visibility: 'public'|'private'; show_posts: boolean;
  show_achievements: boolean; created_at: string;
}
export interface CommunityPost {
  id: string; author_id: string; body: string; image_path: string|null;
  post_type: 'standard'|'achievement'; achievement_key: string|null;
  status: 'pending_approval'|'published'; created_at: string; updated_at: string;
}
export interface CommunityComment {
  id: string; post_id: string; author_id: string; body: string; created_at: string;
}
export interface CommunityMessage {
  id: string; conversation_id: string; sender_id: string; body: string;
  image_path: string|null; created_at: string; read_at: string|null;
}
export type { Recurrence, HabitType };
export type ActionResult<T = null> = { ok: true; data: T } | { ok: false; error: string };
