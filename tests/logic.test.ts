import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, diffDays, startOfWeek, todayIn, minutesNowIn, isValidYMD, addMonths, endOfMonth } from '../src/lib/dates.ts';
import { aggregateDays, habitDayStates, habitStreak, isScheduledOn, overallStreaks, statusFromValue, versionFor, type CompletionLite, type ScheduleVersion } from '../src/lib/schedule.ts';
import { heatLevel, summarize, bucketDays, weekdayVsWeekend } from '../src/lib/analytics.ts';
import { habitSchema } from '../src/lib/schemas.ts';

const ver = (o: Partial<ScheduleVersion> = {}): ScheduleVersion => ({ habit_id: 'h', effective_from: '2026-11-01', recurrence_type: 'daily', selected_days: [], weekly_target: null, interval_days: null, start_date: '2026-11-01', end_date: null, active: true, ...o });
const comp = (d: string, status: 'completed' | 'partial' = 'completed'): [string, CompletionLite] => [d, { habit_id: 'h', local_date: d, status }];
const map = (...e: [string, CompletionLite][]) => new Map(e);

test('habit descriptions allow up to 1000 characters', () => {
  const habit = { name: 'Test habit', habit_type: 'checkbox', recurrence_type: 'daily', start_date: '2026-11-30' };
  assert.equal(habitSchema.safeParse({ ...habit, description: 'x'.repeat(1000) }).success, true);
  assert.equal(habitSchema.safeParse({ ...habit, description: 'x'.repeat(1001) }).success, false);
});

test('date helpers are timezone-safe', () => {
  const t = new Date(Date.UTC(2026, 10, 27, 20, 0)); // 20:00 UTC
  assert.equal(todayIn('UTC', t), '2026-11-27');
  assert.equal(todayIn('Asia/Kolkata', t), '2026-11-28'); // 01:30 next day
  assert.equal(todayIn('America/Los_Angeles', t), '2026-11-27');
  assert.equal(minutesNowIn('Asia/Kolkata', t), 90);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(diffDays('2026-11-28', '2026-11-01'), 27);
  assert.equal(startOfWeek('2026-11-28', 1), '2026-11-23'); // Sat -> Mon
  assert.equal(startOfWeek('2026-11-28', 0), '2026-11-22'); // Sat -> Sun
  assert.equal(startOfWeek('2026-11-28', 6), '2026-11-28');
  assert.equal(endOfMonth('2026-02-10'), '2026-02-28');
  assert.equal(addMonths('2026-12-15', 1), '2027-01-01');
  assert.ok(isValidYMD('2026-02-28') && !isValidYMD('2026-02-30') && !isValidYMD('x'));
});

test('weekday and custom recurrence', () => {
  const wk = ver({ recurrence_type: 'weekdays', selected_days: [1, 3] }); // Mon, Wed
  assert.equal(isScheduledOn(wk, '2026-11-23'), true); // Monday
  assert.equal(isScheduledOn(wk, '2026-11-24'), false);
  assert.equal(isScheduledOn(wk, '2026-10-26'), false); // before start
  const every3 = ver({ recurrence_type: 'custom', interval_days: 3 });
  assert.deepEqual(['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04'].map((d) => isScheduledOn(every3, d)), [true, false, false, true]);
  assert.equal(isScheduledOn(ver({ end_date: '2026-11-10' }), '2026-11-11'), false);
  assert.equal(isScheduledOn(ver({ active: false }), '2026-11-05'), false);
});

test('schedule edits never rewrite history', () => {
  const v1 = ver({ effective_from: '2026-11-01', recurrence_type: 'daily' });
  const v2 = ver({ effective_from: '2026-11-15', recurrence_type: 'weekdays', selected_days: [1] });
  const cells = habitDayStates([v2, v1], new Map(), '2026-11-10', '2026-11-18', '2026-11-20', 1);
  const st = Object.fromEntries(cells.map((c) => [c.date, c.state]));
  assert.equal(st['2026-11-12'], 'missed'); // daily at the time
  assert.equal(st['2026-11-16'], 'missed'); // Monday under new schedule
  assert.equal(st['2026-11-17'], 'none'); // Tuesday no longer scheduled
  assert.equal(versionFor([v1, v2], '2026-11-14')!.recurrence_type, 'daily');
});

test('pause stops counting from the pause date, restore resumes, records preserved', () => {
  const vs = [ver(), ver({ effective_from: '2026-11-10', active: false }), ver({ effective_from: '2026-11-20' })];
  const cells = habitDayStates(vs, map(comp('2026-11-12')), '2026-11-08', '2026-11-22', '2026-11-22', 1);
  const st = Object.fromEntries(cells.map((c) => [c.date, c.state]));
  assert.equal(st['2026-11-09'], 'missed');
  assert.equal(st['2026-11-11'], 'none'); // paused
  assert.equal(st['2026-11-12'], 'completed'); // record kept even while paused
  assert.equal(st['2026-11-21'], 'missed');
  assert.equal(st['2026-11-22'], 'pending');
});

test('status derivation', () => {
  const n = { habit_type: 'numeric' as const, target_value: 8, threshold: 100 };
  assert.equal(statusFromValue(n, { numeric_value: 0 }), null);
  assert.equal(statusFromValue(n, { numeric_value: 3 }), 'partial');
  assert.equal(statusFromValue(n, { numeric_value: 8 }), 'completed');
  assert.equal(statusFromValue({ ...n, threshold: 75 }, { numeric_value: 6 }), 'completed');
  const d = { habit_type: 'duration' as const, target_value: 30, threshold: 100 };
  assert.equal(statusFromValue(d, { duration_seconds: 1799 }), 'partial');
  assert.equal(statusFromValue(d, { duration_seconds: 1800 }), 'completed');
  assert.equal(statusFromValue({ habit_type: 'checkbox', target_value: null, threshold: 100 }, { done: true }), 'completed');
  assert.equal(statusFromValue({ habit_type: 'checkbox', target_value: null, threshold: 100 }, { done: false }), null);
});

test('streaks follow the real schedule; open today does not break; unscheduled days skipped', () => {
  const v = ver({ recurrence_type: 'weekdays', selected_days: [1, 3, 5] }); // Mon Wed Fri
  // Mon 23, Wed 25, Fri 27 done; Sat 28 today not scheduled
  let s = habitStreak([v], map(comp('2026-11-23'), comp('2026-11-25'), comp('2026-11-27')), '2026-11-28', 1);
  assert.equal(s.current, 3);
  // Nov 2 (Mon) .. Nov 20 (Fri) all missed except none -> longest counts within completions only
  s = habitStreak([ver()], map(comp('2026-11-26'), comp('2026-11-27')), '2026-11-28', 1);
  assert.equal(s.current, 2); // today pending, not a break
  s = habitStreak([ver()], map(comp('2026-11-26'), comp('2026-11-28')), '2026-11-28', 1);
  assert.equal(s.current, 1); // 27th missed
  s = habitStreak([ver()], map(comp('2026-11-10', 'partial'), comp('2026-11-11'), comp('2026-11-12')), '2026-11-12', 1);
  assert.equal(s.current, 2);
});

test('weekly-target habits are judged per week', () => {
  const v = ver({ recurrence_type: 'weekly_target', weekly_target: 3, start_date: '2026-11-02', effective_from: '2026-11-02' });
  // Week Mon 2 .. Sun 8: only 2 done -> 1 miss; week 9..15: 3 done
  const comps = map(comp('2026-11-03'), comp('2026-11-05'), comp('2026-11-10'), comp('2026-11-11'), comp('2026-11-12'));
  const cells = habitDayStates([v], comps, '2026-11-02', '2026-11-15', '2026-11-28', 1);
  assert.equal(cells.filter((c) => c.state === 'missed').length, 1);
  const s = habitStreak([v], comps, '2026-11-15', 1);
  assert.equal(s.unit, 'week');
  assert.equal(s.current, 1); // week of 9th met, week of 2nd missed, current week (9-15 is today's) met
  const s2 = habitStreak([v], map(comp('2026-11-03'), comp('2026-11-05'), comp('2026-11-10')), '2026-11-10', 1);
  assert.equal(s2.current, 0); // 9..15 open, not met; previous week missed -> 0
});

test('aggregation never counts unscheduled or open days as missed', () => {
  const v = ver({ recurrence_type: 'weekdays', selected_days: [1] });
  const hab = [{ id: 'h', habit_type: 'checkbox' as const, target_value: null, threshold: 100 }];
  const { days } = aggregateDays(hab, new Map([['h', [v]]]), new Map([['h', map(comp('2026-11-02'))]]), '2026-11-01', '2026-11-30', '2026-11-28', 1);
  const s = summarize(days.filter((d) => d.date <= '2026-11-28'));
  assert.equal(s.completed, 1);
  assert.equal(s.missed, 3); // Mondays 9, 16, 23
  assert.equal(s.rate, 0.25);
  assert.equal(days.find((d) => d.date === '2026-11-03')!.scheduled, 0);
  assert.equal(heatLevel(days.find((d) => d.date === '2026-11-03')), -1);
  assert.equal(heatLevel(days.find((d) => d.date === '2026-11-02')), 4);
  assert.equal(heatLevel(days.find((d) => d.date === '2026-11-09')), 0);
  assert.equal(bucketDays(days, 'month', 1).length, 1);
  const wv = weekdayVsWeekend(days);
  assert.equal(wv.weekend.rate, null);
});

test('overall streak', () => {
  const mk = (date: string, c: number, p = 0, m = 0, pend = 0) => ({ date, scheduled: c + p + m + pend, completed: c, partial: p, missed: m, pending: pend });
  const days = [mk('2026-11-20', 2), mk('2026-11-21', 0), mk('2026-11-22', 1, 0, 1), mk('2026-11-23', 2), mk('2026-11-24', 2), mk('2026-11-25', 0), mk('2026-11-26', 1), mk('2026-11-27', 1, 1)];
  assert.deepEqual(overallStreaks(days, '2026-11-27'), { current: 0, longest: 3 });
  assert.deepEqual(overallStreaks(days.slice(0, 7), '2026-11-26'), { current: 3, longest: 3 });
  const withToday = [...days.slice(3, 7), mk('2026-11-27', 1, 0, 0, 1)];
  assert.equal(overallStreaks(withToday, '2026-11-27').current, 3);
});
