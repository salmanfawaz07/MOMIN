// Pure, timezone-safe date helpers. All "local dates" are YYYY-MM-DD strings
// representing a calendar day in the *user's* timezone; arithmetic is done in UTC
// on those strings so it can never drift with the server or browser timezone.
export type YMD = string;
const pad = (n: number) => String(n).padStart(2, '0');

export function toYMD(d: Date): YMD {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
export function fromYMD(s: YMD): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
export function isValidYMD(s: unknown): s is YMD {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return toYMD(fromYMD(s)) === s;
}
export function addDays(s: YMD, n: number): YMD {
  const d = fromYMD(s);
  d.setUTCDate(d.getUTCDate() + n);
  return toYMD(d);
}
/** a - b in whole days */
export function diffDays(a: YMD, b: YMD): number {
  return Math.round((fromYMD(a).getTime() - fromYMD(b).getTime()) / 86400000);
}
/** 0 = Sunday … 6 = Saturday */
export function dow(s: YMD): number {
  return fromYMD(s).getUTCDay();
}
export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
function parts(tz: string, now: Date) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const o: Record<string, string> = {};
  for (const p of f.formatToParts(now)) o[p.type] = p.value;
  return o;
}
/** The current calendar date in the given IANA timezone. */
export function todayIn(tz: string, now: Date = new Date()): YMD {
  const o = parts(tz, now);
  return `${o.year}-${o.month}-${o.day}`;
}
export type HijriDate = { day: number; month: number; monthName: string; year: number };
export function hijriDateIn(tz: string, now: Date = new Date()): HijriDate | null {
  try {
    const formatter = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      timeZone: tz,
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
    });
    const monthNameFormatter = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      timeZone: tz,
      month: 'long',
    });
    const values: Record<string, string> = {};
    for (const part of formatter.formatToParts(now)) values[part.type] = part.value;
    const day = Number(values.day);
    const month = Number(values.month);
    const year = Number(values.year);
    if (!Number.isInteger(day) || !Number.isInteger(month) || !Number.isInteger(year)) return null;
    return { day, month, monthName: monthNameFormatter.format(now), year };
  } catch {
    return null;
  }
}

export type RamadanBoundary = { at: Date; phase: 'upcoming' | 'ongoing' };

function localMidnightIn(date: YMD, tz: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  const desiredWallTime = Date.UTC(year, month - 1, day);
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  let timestamp = desiredWallTime;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const values: Record<string, string> = {};
    for (const part of formatter.formatToParts(new Date(timestamp))) values[part.type] = part.value;
    const actualWallTime = Date.UTC(
      Number(values.year),
      Number(values.month) - 1,
      Number(values.day),
      Number(values.hour),
      Number(values.minute),
      Number(values.second),
    );
    const correction = desiredWallTime - actualWallTime;
    if (correction === 0) break;
    timestamp += correction;
  }
  return new Date(timestamp);
}

export function nextRamadanBoundary(now: Date, tz: string): RamadanBoundary | null {
  const currentHijri = hijriDateIn(tz, now);
  if (!currentHijri) return null;
  const phase = currentHijri.month === 9 ? 'ongoing' : 'upcoming';
  const targetMonth = phase === 'ongoing' ? 10 : 9;
  const firstDate = todayIn(tz, now);
  const searchDays = phase === 'ongoing' ? 40 : 370;

  for (let offset = 0; offset <= searchDays; offset += 1) {
    const localDate = addDays(firstDate, offset);
    const at = localMidnightIn(localDate, tz);
    if (at.getTime() <= now.getTime()) continue;
    const hijri = hijriDateIn(tz, new Date(at.getTime() + 60_000));
    if (hijri?.month === targetMonth && hijri.day === 1) return { at, phase };
  }
  return null;
}

/** Minutes since local midnight in the given timezone. */
export function minutesNowIn(tz: string, now: Date = new Date()): number {
  const o = parts(tz, now);
  return (Number(o.hour) % 24) * 60 + Number(o.minute);
}
export function startOfWeek(s: YMD, weekStart: number): YMD {
  return addDays(s, -((dow(s) - weekStart + 7) % 7));
}
export function eachDay(from: YMD, to: YMD): YMD[] {
  const out: YMD[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}
export const startOfMonth = (s: YMD): YMD => s.slice(0, 8) + '01';
export function addMonths(s: YMD, n: number): YMD {
  const d = fromYMD(startOfMonth(s));
  d.setUTCMonth(d.getUTCMonth() + n);
  return toYMD(d);
}
export const endOfMonth = (s: YMD): YMD => addDays(addMonths(s, 1), -1);

export type DateFormat = 'DMY' | 'MDY' | 'YMD';
export function formatDate(s: YMD, fmt: DateFormat = 'DMY'): string {
  const [y, m, d] = s.split('-');
  return fmt === 'MDY' ? `${m}/${d}/${y}` : fmt === 'YMD' ? `${y}-${m}-${d}` : `${d}/${m}/${y}`;
}
const utc = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en', { timeZone: 'UTC', ...o });
export const longDate = (s: YMD) => utc({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(fromYMD(s));
export const weekdayName = (s: YMD) => utc({ weekday: 'long' }).format(fromYMD(s));
export const monthLabel = (s: YMD) => utc({ month: 'long', year: 'numeric' }).format(fromYMD(s));
export const shortMonth = (s: YMD) => utc({ month: 'short' }).format(fromYMD(s));
export const shortDay = (s: YMD) => utc({ day: 'numeric', month: 'short' }).format(fromYMD(s));
export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export function weekdayOrder(weekStart: number): number[] {
  return [0, 1, 2, 3, 4, 5, 6].map((i) => (i + weekStart) % 7);
}
export function formatTime(hhmm: string, h12: boolean): string {
  const [h, m] = hhmm.split(':').map(Number);
  if (!h12) return `${pad(h)}:${pad(m)}`;
  return `${((h + 11) % 12) + 1}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`;
}
