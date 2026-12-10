import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, diffDays, startOfWeek, todayIn, minutesNowIn, isValidYMD, addMonths, endOfMonth, formatTime, hijriDateIn, nextRamadanBoundary } from '../src/lib/dates.ts';
import { aggregateDays, dailyWorshipStreak, habitDayStates, habitStreak, isScheduledOn, overallStreaks, statusFromValue, versionFor, type CompletionLite, type ScheduleVersion, type WorshipCompletion } from '../src/lib/schedule.ts';
import { heatLevel, summarize, bucketDays, weekdayVsWeekend } from '../src/lib/analytics.ts';
import { communityUsernameSchema, habitSchema, hijriMonthSchema, islamicMonthContentSchema, publishIslamicMonthContentSchema, registerSchema, sunnahEntrySchema } from '../src/lib/schemas.ts';
import { fetchPrayerTimes, minutesOfTime, prayerTimeFor } from '../src/lib/prayer-times.ts';
import { trustedAuthCallbackUrl } from '../src/lib/native-links.ts';
import { compassHeadingFromAlpha, magneticHeadingToTrue, qiblaBearing, qiblaTurn, shortestAngleDelta } from '../src/lib/qibla.ts';
import { prayerReminderDueAt } from '../src/lib/notification-schedule.ts';
import { activeDhikrBead, dhikrProgressPercent, incrementDhikrCount, isDhikrTargetReached, resetDhikrCount, tasbihBeadPositions, undoDhikrCount } from '../src/lib/dhikr-tasbih.ts';
import { canEditIslamicMonths, canPublishIslamicMonths, isPublishedIslamicMonthContent, ISLAMIC_MONTHS } from '../src/lib/islamic-months.ts';
import { THEME_IDS, THEME_OPTIONS, resolveTheme } from '../src/lib/themes.ts';

const ver = (o: Partial<ScheduleVersion> = {}): ScheduleVersion => ({ habit_id: 'h', effective_from: '2026-11-01', recurrence_type: 'daily', selected_days: [], weekly_target: null, interval_days: null, start_date: '2026-11-01', end_date: null, active: true, ...o });
const comp = (d: string, status: 'completed' | 'partial' = 'completed'): [string, CompletionLite] => [d, { habit_id: 'h', local_date: d, status }];
const map = (...e: [string, CompletionLite][]) => new Map(e);

test('registration requires account details and policy acknowledgements without collecting age or guardian details', () => {
  const account = {
    display_name: 'Momin User',
    email: 'user@example.com',
    password: 'secure-password',
    confirm: 'secure-password',
    terms: true,
    privacy: true,
  };
<<<<<<< HEAD
  assert.equal(registerSchema.safeParse(account).success, true);
  assert.equal(registerSchema.safeParse({ ...account, terms: false }).success, false);
  assert.equal(registerSchema.safeParse({ ...account, privacy: false }).success, false);
  assert.equal(registerSchema.safeParse({ ...account, date_of_birth: '2000-01-01' }).success, false);
  assert.equal(registerSchema.safeParse({ ...account, guardian_email: 'parent@example.com' }).success, false);
=======
  assert.equal(registerSchema.safeParse(minor).success, true);
  assert.equal(registerSchema.safeParse({ ...minor, guardian_email: 'not-an-email' }).success, false);
  assert.equal(registerSchema.safeParse({ ...minor, date_of_birth: '2026-02-30' }).success, false);
  assert.equal(registerSchema.safeParse(adult).success, true);
  assert.equal(registerSchema.safeParse({ ...adult, terms: false }).success, false);
  assert.equal(registerSchema.safeParse({ ...adult, date_of_birth: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10) }).success, false);
});

test('Sunnah reward text requires an authentic source reference', () => {
  const entry = {
    category_id: '00000000-0000-4000-8000-000000000001',
    title: 'Example Sunnah',
    short_description: 'A short description.',
    practice_guidance: 'A practical way to follow it.',
    source_book: 'Sahih al-Bukhari',
    hadith_number: '1',
    reference: 'Sahih al-Bukhari 1',
    source_url: '',
    status: 'draft',
  };
  assert.equal(sunnahEntrySchema.safeParse(entry).success, true);
  assert.equal(sunnahEntrySchema.safeParse({ ...entry, reward_text: 'A claimed reward.' }).success, false);
  assert.equal(sunnahEntrySchema.safeParse({
    ...entry,
    reward_text: 'A sourced reward.',
    reward_reference: 'Sahih al-Bukhari 1',
  }).success, true);
});

test('SendPulse configuration requires every server credential and verified sender setting', () => {
  assert.throws(
    () => readSendPulseConfiguration({}),
    /SENDPULSE_API_USER, SENDPULSE_API_SECRET, SENDPULSE_FROM_EMAIL, SENDPULSE_FROM_NAME/,
  );
  assert.deepEqual(readSendPulseConfiguration({
    SENDPULSE_API_USER: ' client-id ',
    SENDPULSE_API_SECRET: ' client-secret ',
    SENDPULSE_FROM_EMAIL: 'consent@example.com',
    SENDPULSE_FROM_NAME: 'MOMIN',
  }), {
    apiUser: 'client-id',
    apiSecret: 'client-secret',
    fromEmail: 'consent@example.com',
    fromName: 'MOMIN',
  });
});

test('SendPulse sends transactional email using OAuth and preserves sender, text, HTML, and reply-to', async () => {
  const config = readSendPulseConfiguration({
    SENDPULSE_API_USER: 'client-id',
    SENDPULSE_API_SECRET: 'client-secret',
    SENDPULSE_FROM_EMAIL: 'consent@example.com',
    SENDPULSE_FROM_NAME: 'MOMIN',
  });
  const calls: { url: string; init?: RequestInit }[] = [];
  const responses = [
    new Response(JSON.stringify({ access_token: 'access-token' }), { status: 200 }),
    new Response(JSON.stringify({ result: true, id: 'message-id' }), { status: 200 }),
  ];
  const fetcher = (async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    const response = responses.shift();
    assert.ok(response);
    return response;
  }) as typeof fetch;
  await sendSendPulseEmail(config, {
    to: 'parent@example.com',
    subject: 'Consent request',
    text: 'Review the request.',
    html: '<p>Review the request.</p>',
    replyTo: { email: 'support@example.com', name: 'MOMIN Support' },
  }, fetcher);

  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'https://api.sendpulse.com/oauth/access_token');
  assert.deepEqual(JSON.parse(String(calls[0].init?.body)), {
    grant_type: 'client_credentials',
    client_id: 'client-id',
    client_secret: 'client-secret',
  });
  assert.equal(calls[1].url, 'https://api.sendpulse.com/smtp/emails');
  assert.equal(new Headers(calls[1].init?.headers).get('authorization'), 'Bearer access-token');
  const payload = JSON.parse(String(calls[1].init?.body));
  assert.deepEqual(payload.email.from, { name: 'MOMIN', email: 'consent@example.com' });
  assert.deepEqual(payload.email.to, [{ email: 'parent@example.com' }]);
  assert.equal(payload.email.subject, 'Consent request');
  assert.equal(payload.email.text, 'Review the request.');
  assert.equal(Buffer.from(payload.email.html, 'base64').toString('utf8'), '<p>Review the request.</p>');
  assert.deepEqual(payload.email.reply_to, { name: 'MOMIN Support', email: 'support@example.com' });
});

test('SendPulse authentication and provider errors reject without a real email request succeeding', async () => {
  const config = readSendPulseConfiguration({
    SENDPULSE_API_USER: 'client-id',
    SENDPULSE_API_SECRET: 'client-secret',
    SENDPULSE_FROM_EMAIL: 'consent@example.com',
    SENDPULSE_FROM_NAME: 'MOMIN',
  });
  const email = { to: 'parent@example.com', subject: 'Test', text: 'Text', html: '<p>Text</p>' };
  await assert.rejects(
    sendSendPulseEmail(config, email, (async () => new Response('{}', { status: 401 })) as typeof fetch),
    /SendPulse authentication failed \(401\)/,
  );

  let calls = 0;
  const providerErrorFetcher = (async () => {
    calls += 1;
    return calls === 1
      ? new Response(JSON.stringify({ access_token: 'access-token' }), { status: 200 })
      : new Response(JSON.stringify({ message: 'Sender not verified' }), { status: 422 });
  }) as typeof fetch;
  await assert.rejects(sendSendPulseEmail(config, email, providerErrorFetcher), /email request failed \(422\)/);
  assert.equal(calls, 2);
});

test('parental consent request email is delivered with the secure review link and MOMIN template', async () => {
  const config = readSendPulseConfiguration({
    SENDPULSE_API_USER: 'client-id',
    SENDPULSE_API_SECRET: 'client-secret',
    SENDPULSE_FROM_EMAIL: 'consent@example.com',
    SENDPULSE_FROM_NAME: 'MOMIN',
  });
  const token = 'a'.repeat(43);
  const message = parentalConsentRequestEmail(
    'parent@example.com',
    `https://momin.example/parental-consent/verify?token=${token}`,
    30,
  );
  let sentPayload: { email: Record<string, unknown> } | undefined;
  let calls = 0;
  const fetcher = (async (_input: string | URL | Request, init?: RequestInit) => {
    calls += 1;
    if (calls === 1) return new Response(JSON.stringify({ access_token: 'access-token' }), { status: 200 });
    sentPayload = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({ result: true }), { status: 200 });
  }) as typeof fetch;
  await sendSendPulseEmail(config, message, fetcher);
  assert.equal(calls, 2);
  assert.equal(message.to, 'parent@example.com');
  assert.match(message.subject, /MOMIN/);
  assert.match(message.text, /expires in 30 minutes/);
  assert.match(message.text, new RegExp(token));
  assert.match(Buffer.from(String(sentPayload?.email.html), 'base64').toString('utf8'), /Review request/);
});

test('parental consent verification rejects malformed, expired, used, and invalid-expiry links', () => {
  const token = 'a'.repeat(43);
  assert.equal(isConsentVerificationTokenFormatValid(token), true);
  assert.equal(isConsentVerificationTokenFormatValid('short'), false);
  assert.equal(isConsentVerificationTokenFormatValid(null), false);
  assert.equal(isConsentVerificationRequestActive('pending', '2026-12-10T08:30:00.000Z', Date.parse('2026-12-10T08:00:00.000Z')), true);
  assert.equal(isConsentVerificationRequestActive('pending', '2026-12-10T07:59:59.999Z', Date.parse('2026-12-10T08:00:00.000Z')), false);
  assert.equal(isConsentVerificationRequestActive('email_verified', '2026-12-10T08:30:00.000Z', Date.parse('2026-12-10T08:00:00.000Z')), false);
  assert.equal(isConsentVerificationRequestActive('pending', 'not-a-date', Date.parse('2026-12-10T08:00:00.000Z')), false);
>>>>>>> d9ca00a (Updated MOMIN prayer location and onboarding)
});

test('habit descriptions have no application length cap', () => {
  const habit = { name: 'Test habit', habit_type: 'checkbox', recurrence_type: 'daily', start_date: '2026-11-30' };
  assert.equal(habitSchema.safeParse({ ...habit, description: 'x'.repeat(100_000) }).success, true);
});

test('community usernames normalize case and enforce public profile constraints', () => {
  assert.equal(communityUsernameSchema.parse('  Noor_123  '), 'noor_123');
  assert.equal(communityUsernameSchema.safeParse('ab').success, false);
  assert.equal(communityUsernameSchema.safeParse('noor-name').success, false);
  assert.equal(communityUsernameSchema.safeParse('n'.repeat(31)).success, false);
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

test('Hijri date follows the user timezone and Umm al-Qura calendar', () => {
  const instant = new Date(Date.UTC(2026, 11, 3, 20, 0));
  const hijri = hijriDateIn('Asia/Kolkata', instant);
  assert.ok(hijri);
  assert.equal(hijri!.day > 0, true);
  assert.equal(hijri!.month >= 1 && hijri!.month <= 12, true);
  assert.equal(hijri!.year > 1400, true);
  assert.equal(typeof hijri!.monthName, 'string');
  assert.equal(hijriDateIn('Not/A_Timezone', instant), null);
});

test('Ramadan boundary follows local Umm al-Qura dates and advances through Ramadan', () => {
  const now = new Date('2026-12-03T20:00:00.000Z');
  for (const timezone of ['UTC', 'Asia/Kolkata', 'America/Los_Angeles']) {
    const boundary = nextRamadanBoundary(now, timezone);
    assert.ok(boundary && boundary.at.getTime() > now.getTime());
    const hijriAtBoundary = hijriDateIn(timezone, new Date(boundary!.at.getTime() + 60_000));
    assert.equal(hijriAtBoundary?.month, 9);
    assert.equal(hijriAtBoundary?.day, 1);
  }

  let ramadanDay: Date | null = null;
  for (let offset = 0; offset < 500 && !ramadanDay; offset += 1) {
    const candidate = new Date(Date.UTC(2026, 0, 1 + offset, 12));
    const date = hijriDateIn('Asia/Kolkata', candidate);
    if (date?.month === 9 && date.day === 15) ramadanDay = candidate;
  }
  assert.ok(ramadanDay);
  const ending = nextRamadanBoundary(ramadanDay!, 'Asia/Kolkata');
  assert.equal(ending?.phase, 'ongoing');
  const nextHijriMonth = ending && hijriDateIn('Asia/Kolkata', new Date(ending.at.getTime() + 60_000));
  assert.equal(nextHijriMonth?.month, 10);
  assert.equal(nextHijriMonth?.day, 1);
});

test('theme choices, Islamic month drafts, publication checks, and admin roles are constrained', () => {
  assert.deepEqual(THEME_IDS, ['emerald', 'burgundy', 'ivory', 'earth', 'midnight', 'amethyst', 'rose-pink']);
  assert.deepEqual(THEME_OPTIONS.map(({ color }) => color), ['#073B2D', '#641E35', '#F4EEDF', '#49372B', '#172B46', '#493653', '#E8A1B5']);
  assert.equal(resolveTheme('dark'), 'emerald');
  assert.equal(resolveTheme('light'), 'ivory');
  assert.equal(resolveTheme('rose-pink'), 'rose-pink');
  assert.equal(resolveTheme('not-a-theme'), 'emerald');

  assert.equal(ISLAMIC_MONTHS.length, 12);
  assert.equal(hijriMonthSchema.safeParse(1).success, true);
  assert.equal(hijriMonthSchema.safeParse(12).success, true);
  assert.equal(hijriMonthSchema.safeParse(13).success, false);
  assert.deepEqual(ISLAMIC_MONTHS.map((_, index) => hijriMonthSchema.safeParse(index + 1).success), Array(12).fill(true));

  const incompleteDraft = {
    month_number: 7,
    month_name: 'Rajab',
    introduction: '',
    significance: '',
    focus: '',
    recommended_practices: '',
    quran_verses: [{ text: '', reference: '', source_url: '' }],
    hadiths: [{ text: '', source: '', reference: '', grading: '', grading_authority: '', source_url: '' }],
    reminders: '',
    preparation_guidance: '',
  };
  assert.equal(islamicMonthContentSchema.safeParse(incompleteDraft).success, true);
  assert.equal(publishIslamicMonthContentSchema.safeParse(incompleteDraft).success, false);
  assert.equal(publishIslamicMonthContentSchema.safeParse({
    ...incompleteDraft,
    introduction: 'Reviewed introduction.',
    significance: 'Reviewed significance.',
    quran_verses: [{ text: 'Verse text', reference: 'Surah 1:1', source_url: '' }],
    hadiths: [{
      text: 'Reviewed narration.',
      source: 'Verified collection',
      reference: 'Book 1, narration 1',
      grading: 'sahih',
      grading_authority: 'Named grading source',
      source_url: '',
    }],
  }).success, true);
  assert.equal(islamicMonthContentSchema.safeParse({
    ...incompleteDraft,
    quran_verses: [{ text: 'Verse text', reference: 'Surah 1:1', source_url: 'http://example.test' }],
  }).success, false);
  assert.equal(isPublishedIslamicMonthContent({ publication_status: 'draft' }), false);
  assert.equal(isPublishedIslamicMonthContent({ publication_status: 'published' }), true);
  assert.equal(canEditIslamicMonths('content_admin'), true);
  assert.equal(canPublishIslamicMonths('content_admin'), true);
  assert.equal(canEditIslamicMonths('reviewer'), false);
  assert.equal(canPublishIslamicMonths('reviewer'), false);
});

test('prayer and habit times can display in 12-hour format and sort by local time', () => {
  assert.equal(formatTime('00:05', true), '12:05 AM');
  assert.equal(formatTime('13:30', true), '1:30 PM');
  assert.equal(minutesOfTime('05:10'), 310);
  assert.equal(minutesOfTime('18:45'), 1125);
  assert.equal(minutesOfTime(null), null);
});

test('Qibla bearing uses the great-circle direction and magnetic headings normalize to true north', () => {
  const karachiBearing = qiblaBearing(24.86, 67.01);
  assert.ok(karachiBearing > 260 && karachiBearing < 275);
  assert.equal(compassHeadingFromAlpha(30), 330);
  assert.equal(compassHeadingFromAlpha(30, 90), 60);
  assert.equal(compassHeadingFromAlpha(Number.NaN), null);
  assert.equal(shortestAngleDelta(359, 1), 2);
  assert.deepEqual(qiblaTurn(350, 10), { direction: 'left', degrees: 20 });
  assert.deepEqual(qiblaTurn(10, 350), { direction: 'right', degrees: 20 });
  assert.deepEqual(qiblaTurn(180, 180), { direction: 'aligned', degrees: 0 });
  const trueHeading = magneticHeadingToTrue(359, 24.86, 67.01, new Date('2026-01-01T00:00:00Z'));
  assert.ok(trueHeading !== null && trueHeading >= 0 && trueHeading < 360);
  assert.equal(magneticHeadingToTrue(Number.NaN, 24.86, 67.01), null);
  assert.ok(qiblaBearing(-90, 0) >= 0 && qiblaBearing(-90, 0) < 360);
});

test('Dhikr Tasbih counts, undo, reset, target completion, and bead progression', () => {
  const initial = { count: 0, target: 2 };
  assert.equal(isDhikrTargetReached(initial), false);
  assert.deepEqual(incrementDhikrCount(initial), { count: 1, target: 2 });
  const targetReached = incrementDhikrCount({ count: 1, target: 2 });
  assert.equal(isDhikrTargetReached(targetReached), true);
  assert.equal(dhikrProgressPercent(targetReached), 100);
  const continued = incrementDhikrCount(targetReached);
  assert.deepEqual(continued, { count: 3, target: 2 });
  assert.equal(isDhikrTargetReached(continued), true);
  assert.equal(dhikrProgressPercent(continued), 100);
  assert.deepEqual(undoDhikrCount(continued), { count: 2, target: 2 });
  assert.deepEqual(undoDhikrCount(initial), { count: 0, target: 2 });
  assert.deepEqual(resetDhikrCount(continued), initial);
  assert.equal(activeDhikrBead(0, 33), 0);
  assert.equal(activeDhikrBead(33, 33), 0);
  assert.equal(activeDhikrBead(4, 0), -1);
  const beads = tasbihBeadPositions(33);
  assert.equal(beads.length, 33);
  assert.ok(beads.every(({ x, y }) => x > 0 && x < 360 && y > 0 && y < 180));
  assert.ok(beads[16].y > beads[0].y && beads[16].y > beads[32].y);
});

test('prayer reminder offsets schedule at the selected local time and reject invalid times', () => {
  assert.equal(prayerReminderDueAt('05:00', 0, 300), true);
  assert.equal(prayerReminderDueAt('05:00', 5, 295), true);
  assert.equal(prayerReminderDueAt('05:00', 10, 290), true);
  assert.equal(prayerReminderDueAt('05:00', 15, 285), true);
  assert.equal(prayerReminderDueAt('05:00', 15, 284), false);
  assert.equal(prayerReminderDueAt('05:00', 15, 288), false);
  assert.equal(prayerReminderDueAt('invalid', 5, 295), false);
  assert.equal(prayerReminderDueAt('05:00', -1, 295), false);
});

test('prayer times use the saved local date, method, madhab and IANA timezone metadata', async () => {
  const originalFetch = globalThis.fetch;
  let requested: URL | null = null;
  globalThis.fetch = (async (input: string | URL | Request) => {
    requested = new URL(String(input));
    return new Response(JSON.stringify({
      data: {
        timings: { Fajr: '05:11 (PKT)', Dhuhr: '12:03 (PKT)', Asr: '15:22 (PKT)', Maghrib: '17:41 (PKT)', Isha: '19:01 (PKT)' },
        meta: { timezone: 'Asia/Karachi' },
      },
    }), { status: 200 });
  }) as typeof fetch;
  try {
    const result = await fetchPrayerTimes(24.86, 67.01, 'Asia/Karachi', 'Karachi', 'hanafi', '2026-11-28');
    assert.ok(requested);
    assert.match(requested!.pathname, /timings\/28-11-2026$/);
    assert.equal(requested!.searchParams.get('method'), '1');
    assert.equal(requested!.searchParams.get('school'), '1');
    assert.deepEqual(result.times, { Fajr: '05:11', Dhuhr: '12:03', Asr: '15:22', Maghrib: '17:41', Isha: '19:01' });
    assert.equal(result.timezone, 'Asia/Karachi');
    assert.equal(result.timezoneDetected, true);
    assert.equal(prayerTimeFor(result.times, 'Dhuhr'), '12:03');
    assert.equal(prayerTimeFor(result.times, 'invalid'), null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('native auth links only open the exact production callback route', () => {
  const callback = 'https://mominnoor.vercel.app/auth/callback?code=test-code';
  assert.equal(trustedAuthCallbackUrl(callback), callback);
  assert.equal(trustedAuthCallbackUrl('https://mominnoor.vercel.app.evil.test/auth/callback?code=x'), null);
  assert.equal(trustedAuthCallbackUrl('http://mominnoor.vercel.app/auth/callback?code=x'), null);
  assert.equal(trustedAuthCallbackUrl('https://mominnoor.vercel.app/home'), null);
});

test('prayer-time location resolution does not claim an unreported timezone', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({
    data: {
      timings: { Fajr: '05:11', Dhuhr: '12:03', Asr: '15:22', Maghrib: '17:41', Isha: '19:01' },
      meta: {},
    },
  }), { status: 200 })) as typeof fetch;
  try {
    const result = await fetchPrayerTimes(0, 0, 'Etc/UTC', 'MWL', 'standard', '2026-11-28');
    assert.equal(result.timezone, 'Etc/UTC');
    assert.equal(result.timezoneDetected, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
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

test('daily worship streak needs all five prayers and at least one habit each day', () => {
  const completedDay = (date: string): WorshipCompletion[] => [
    { local_date: date, status: 'completed', prayer_key: null },
    ...['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'].map((prayer) => ({ local_date: date, status: 'completed' as const, prayer_key: prayer })),
  ];
  const previousDays = ['2026-12-01', '2026-12-02', '2026-12-03'].flatMap(completedDay);
  const missedDay = [
    { local_date: '2026-12-04', status: 'completed' as const, prayer_key: null },
    ...['Fajr', 'Dhuhr', 'Asr', 'Maghrib'].map((prayer) => ({ local_date: '2026-12-04', status: 'completed' as const, prayer_key: prayer })),
  ];
  assert.deepEqual(dailyWorshipStreak([...previousDays, ...missedDay], '2026-12-05'), { current: 0, longest: 3 });
  assert.deepEqual(dailyWorshipStreak([...previousDays, ...completedDay('2026-12-05')], '2026-12-05'), { current: 1, longest: 3 });
  assert.deepEqual(dailyWorshipStreak(previousDays, '2026-12-04'), { current: 3, longest: 3 });
});
