import { todayIn } from './dates.ts';
import type { PrayerPreferences } from './types';

export type PrayerName = 'Fajr' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';
export type PrayerTimes = Record<PrayerName, string>;

const METHODS: Record<PrayerPreferences['calculation_method'], number> = {
  MWL: 3,
  ISNA: 2,
  Egypt: 5,
  Makkah: 4,
  Karachi: 1,
  Tehran: 7,
  Jafari: 0,
};

function aladhanDate(date: string) {
  const [year, month, day] = date.split('-');
  return `${day}-${month}-${year}`;
}

function localTime(value: unknown, name: PrayerName): string {
  if (typeof value !== 'string') throw new Error(`Prayer time ${name} was not returned.`);
  const match = value.match(/(?:^|\s)(\d{1,2}):([0-5]\d)(?:\s|$)/);
  if (!match) throw new Error(`Prayer time ${name} has an invalid format.`);
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

export async function fetchPrayerTimes(
  latitude: number,
  longitude: number,
  timezone: string,
  calculationMethod: PrayerPreferences['calculation_method'],
  asrMethod: PrayerPreferences['asr_method'],
  date = todayIn(timezone),
): Promise<{ times: PrayerTimes; timezone: string; timezoneDetected: boolean }> {
  const url = new URL(`https://api.aladhan.com/v1/timings/${aladhanDate(date)}`);
  url.searchParams.set('latitude', String(latitude));
  url.searchParams.set('longitude', String(longitude));
  url.searchParams.set('method', String(METHODS[calculationMethod]));
  url.searchParams.set('school', asrMethod === 'hanafi' ? '1' : '0');
  let response: Response;
  try {
    response = await fetch(url);
  } catch {
    throw new Error('Prayer times are temporarily unavailable. Check your connection and try again.');
  }
  if (!response.ok) throw new Error('Prayer times are temporarily unavailable. Please try again later.');
  const result = await response.json();
  const timings = result?.data?.timings;
  if (!timings) throw new Error('Prayer times were not returned.');
  const times: PrayerTimes = {
    Fajr: localTime(timings.Fajr, 'Fajr'),
    Dhuhr: localTime(timings.Dhuhr ?? timings.Zuhr, 'Dhuhr'),
    Asr: localTime(timings.Asr, 'Asr'),
    Maghrib: localTime(timings.Maghrib, 'Maghrib'),
    Isha: localTime(timings.Isha, 'Isha'),
  };
  const reportedTimezone = result?.data?.meta?.timezone;
  return {
    times,
    timezone: typeof reportedTimezone === 'string' && reportedTimezone ? reportedTimezone : timezone,
    timezoneDetected: typeof reportedTimezone === 'string' && reportedTimezone.length > 0,
  };
}

export function prayerTimeFor(times: PrayerTimes | null, prayer: string | null) {
  if (!times || !prayer || !(prayer in times)) return null;
  return times[prayer as PrayerName];
}

export function minutesOfTime(time: string | null | undefined) {
  if (!time || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}
