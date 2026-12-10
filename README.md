# MOMIN

Multi-user habit tracking. Next.js 14 (App Router) · TypeScript · Tailwind · Supabase (Postgres, Auth, Storage, RLS) · Recharts · React Hook Form + Zod.

No marketing copy, habits, or editorial text ships with the code. Landing slides, Terms and Privacy are **empty database rows** that an admin fills in at `/admin/content`.

## Setup

1. `npm install`
2. Create a Supabase project. In the SQL editor run, in order: `supabase/migrations/0001_schema.sql`, then `0002_rls.sql` (or `supabase db push`).
   Existing projects should apply new migrations incrementally; for example, run `0004_habit_description_1000.sql` to raise the habit description limit. Do not rerun `supabase/setup_all.sql` on a project with data because it resets the `public` schema.
   Apply `supabase/migrations/0007_product_expansion.sql` for goals, achievements, Sunnah content, prayer preferences and push subscriptions.
   Then apply `supabase/migrations/0008_quran_sunnah_profile.sql` for the daily Ayah collection, Sunnah categories/editorial workflow, reading history, and prayer-location timezone.
   Apply `supabase/migrations/0009_habit_template_library.sql` to add the expanded habit templates.
   Apply `supabase/migrations/0010_community.sql` for privacy-scoped public profiles, posts, follows, messages, reports, RLS policies, and private community-media storage.
   Then apply `supabase/migrations/0011_community_write_hardening.sql` to enforce media ownership and restrict direct writes, including requiring explicit approval before achievement posts can be published.
   Apply `supabase/migrations/0012_prayer_habits_notifications.sql` for prayer-linked habits, prayer-time caching, and duplicate-safe push delivery. It adds the five Salah habits to existing profiles without removing or changing their existing data; future signups can opt in by selecting the Five Daily Salah template.
   Apply `supabase/migrations/0013_profile_defaults_templates_sunnah.sql` for profile defaults, templates and Sunnah content updates.
   Then apply `supabase/migrations/0014_deen_cms.sql` to add the Deen Dhikr/Dua library, editorial review and version history, administrator memberships, audit log, and private `deen-media` Storage bucket. Apply `supabase/migrations/0015_empty_seeded_sunnah.sql` afterward to archive untouched starter Sunnah examples while preserving admin-authored or edited entries and their related history.    Apply `supabase/migrations/0016_public_member_count.sql` to allow the public landing page to display an aggregate registered-member count without exposing profile data.
   Apply `supabase/migrations/0017_achievement_and_salah_settings.sql` for achievement metadata and per-prayer notification settings. The historical `0018_adhan_audio_library.sql` migration may remain in existing projects, but the app no longer uses Adhan playback or audio uploads; existing stored audio data is left untouched. Migrations are not applied automatically by the app.
3. Copy `.env.example` to `.env.local` and fill in the Supabase URL, anon key and service-role key (Project Settings → API). For parental-consent email, configure the SendPulse API client ID and secret, plus a verified sender email and sender name. Keep `SENDPULSE_API_USER`, `SENDPULSE_API_SECRET`, and `SUPABASE_SERVICE_ROLE_KEY` server-only; never prefix secrets with `NEXT_PUBLIC_`.
4. Supabase → Authentication:
   - URL Configuration: Site URL = your site URL; add `<site>/auth/callback` to Redirect URLs (localhost and production).
   - Providers → Email: enable "Confirm email" for email verification. To send Supabase Auth verification and password-reset emails through SendPulse too, configure Supabase Auth's custom SMTP using SendPulse's SMTP host and SMTP account credentials. The SendPulse REST API credentials above are not SMTP credentials.
5. `npm run dev`. Register an account, then bootstrap the first Super Admin from the Supabase SQL editor:
   ```sql
   update public.profiles set role = 'admin' where email = 'you@example.com';
   insert into public.admin_memberships (user_id, role, is_active)
   select id, 'super_admin', true from public.profiles where email = 'you@example.com'
   on conflict (user_id) do update
     set role = 'super_admin', is_active = true, deactivated_at = null;
   ```
   If migration 0014 is applied after setting the profile role, its backfill creates the membership. If it is already applied, run both statements above. The first Super Admin gets **Site content** in the profile menu to edit the eight public slides, Terms, and Privacy, and can invite other administrators; the service-role key must be configured for invitations and administrator email lookup.
6. Deploy: import the repo in Vercel and set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SENDPULSE_API_USER`, `SENDPULSE_API_SECRET`, `SENDPULSE_FROM_EMAIL`, `SENDPULSE_FROM_NAME`, and `PARENTAL_CONSENT_TOKEN_TTL_MINUTES` under Project Settings → Environment Variables. Restrict service-role and SendPulse credentials to server-side environments; do not expose them as `NEXT_PUBLIC_` variables. Set `NEXT_PUBLIC_SITE_URL` to the production HTTPS URL. Add the values to each environment (Development, Preview, Production) where consent requests should send mail, then redeploy after configuring them.

### Transactional email (SendPulse)

MOMIN sends parental-consent request and status emails through SendPulse's official SMTP REST API. In SendPulse, create API client credentials under **Settings → API → Client credentials**, activate/configure the SMTP service, and verify the sender domain/address. Set `SENDPULSE_API_USER` to the client ID, `SENDPULSE_API_SECRET` to the client secret, `SENDPULSE_FROM_EMAIL` to the verified sender address, and `SENDPULSE_FROM_NAME` to the desired display name. MOMIN obtains a short-lived OAuth access token on the server for each API send; credentials and tokens are never sent to the browser. Confirm delivery with a real, authorized test email before treating delivery as production-ready. No SendPulse credentials are included in this repository.

For Vercel, add those four `SENDPULSE_*` values as server environment variables alongside `NEXT_PUBLIC_SITE_URL`; do not use `NEXT_PUBLIC_` names for API credentials. Supabase Auth uses its own custom SMTP configuration if its verification and recovery emails should also be delivered through SendPulse; configure that in Supabase and use the SMTP service's credentials, not the SendPulse API client credentials. Configure these provider account settings and perform the real-delivery test manually; deployment does not do either automatically.

### Android app prototype

The Capacitor Android project is a native shell that loads the existing hosted MOMIN site at `https://mominnoor.vercel.app`. Next.js routes, Server Actions, Supabase SSR cookies, and the current Supabase project remain the source of truth; this is not a static export and does not add or migrate database tables. Capacitor commands do not deploy the website. Native bridge hooks added to the Next.js source will only appear in the app after a compatible website deployment; get explicit approval before deploying those changes to production.

- Current package ID `io.github.salmanfawaz07.momin` is a development-only identifier selected for this prototype. Replace it with the approved permanent Play Store ID before publishing or registering the production app.
- Open the `android` folder in Android Studio, install the Android SDK requested by the project, and run on a dedicated test account/device. Do not test by creating posts or messages on real user accounts.
- Use `npm run cap:sync:android` after changing Capacitor config or native plugins. Use `npm run cap:open:android` to open Android Studio. `npm run cap:assets:android` regenerates launcher and splash resources from `assets/icon.svg`.
- Android foreground location uses the native location permission only when the user asks for their current location. No background-location permission is included. Web/PWA location continues to use the browser path.
- Email verification and password-reset links retain the existing HTTPS callback. Android App Links are declared for `/auth/callback`; verified automatic opening still requires publishing `/.well-known/assetlinks.json` for the final application ID and signing-certificate fingerprint. Until then, Android may open those links in the browser or show an app chooser.
- Native push is not implemented. Web Push and the website service worker remain in place; native reminder controls are disabled rather than claiming delivery.
- The app uses the production website/backend, so use only a dedicated test account and avoid destructive or duplicate-producing operations. The bundled offline page provides a retry state when the hosted site cannot load.
- Do not create a release AAB with this temporary package ID. A release signing key, final application ID, verified App Links association, Play Console setup, and physical-device regression testing are required first.

### Push notifications

Generate VAPID keys with `npx web-push generate-vapid-keys`, then configure `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, and `CRON_SECRET`. Schedule `POST /api/notifications/send` with a bearer token of `CRON_SECRET` at one-minute intervals. Vercel Hobby cron jobs cannot run every minute; use a plan supporting minutely schedules or another scheduler. The endpoint sends individual prayer reminders (at prayer time or 5, 10, or 15 minutes before), configured habit reminders, and optional daily reminders via Web Push; successful deliveries are deduplicated and expired subscriptions are deactivated. Background delivery requires browser permission, an active subscription, the configured server secrets, and a working scheduled invocation. If any of these are unavailable, browser reminders only run while MOMIN is open, and delivery is not guaranteed.

### Islamic content
Apply `supabase/migrations/0019_dhikr_tasbih_sessions.sql` before using the updated Dhikr Tasbih. It adds RLS-protected, per-user sessions so progress resumes independently for each Dhikr and completed sessions remain recorded.

The daily Ayah entries use Uthmani Arabic and the Saheeh International English translation, with direct attribution/source links. Deen content is database-backed: Dhikr and Dua readers are under `/deen`, and Dhikr also opens in the full-screen Tasbih at `/tasbih`; authorized editors manage entries at `/admin/dhikr` and `/admin/dua`. Sunnah is part of Deen; the public library starts empty and authorized editors can add entries at `/admin/sunnah` or from the `/admin` dashboard. Submissions, review, approval, publication, unpublishing, and archiving are separate workflow steps. New accounts set a public Community username and optional bio during onboarding; they can switch the profile to private later in Privacy settings. The public Community slide reports the aggregate number of registered profiles. Keep unverified material in draft/review. Prayer location uses browser geolocation with reverse geocoding or manual OpenStreetMap Nominatim search; Aladhan timings use the saved coordinates, date, calculation method, and Asr school.

Apply `supabase/migrations/0024_islamic_month_content_and_themes.sql` after migrations `0020`–`0023`. It adds the six profile themes and an empty, draft-only content record for each Hijri month; no Quran verses, Hadith, or month-specific practices are seeded. Authorized content editors manage month records at `/admin/islamic-months`; only published content is visible in the Calendar. The Calendar countdown and month detection use the Umm al-Qura calendar and the user's saved prayer-location timezone; the countdown is an estimate, not a moon-sighting announcement. The migration is not applied automatically. If rolling it back, first retain the backup table created by `supabase/rollbacks/0024_islamic_month_content_and_themes.sql`; the rollback maps new theme IDs to the legacy dark/light values.

### Community

Community accounts are private until a user opts into a public profile in Community → People. Only the separate `community_profiles` table is exposed; auth email, habits, goals, prayer preferences, and account settings remain private. Achievement milestones generate private drafts that require the user to approve before appearing in Posts. Apply `supabase/migrations/0010_community.sql` and `0011_community_write_hardening.sql` before using `/community` or `/messages`. Direct messages use the Supabase Realtime publication and private signed media URLs.

## Architecture
- **Reads** go from the browser to Supabase under the user's session; **RLS** restricts every table to `auth.uid()`.
- **Writes** go through server actions (`src/app/actions.ts`): session check → rate limit → Zod validation → ownership check → write. DB constraints and composite foreign keys `(habit_id, user_id)` enforce ownership a second time. `profiles.role` is not writable by clients (column-level grants).
- **Service-role key** is used only in server-only account and scheduled-push routes.
- **Dates**: `local_date` is the calendar day in the user's timezone; all date maths is string/UTC based (`src/lib/dates.ts`).
- **Schedules are versioned** (`habit_schedules.effective_from`). Editing, pausing, archiving or restoring appends a version effective today, so history never changes retroactively. Archiving keeps all completions.
- **Duplicates** are prevented by `unique(user_id, habit_id, local_date)`.
- **Analytics** (`src/lib/schedule.ts`, `analytics.ts`): rate = completed ÷ (completed + partial + missed). Unscheduled days and today's still-open items are never counted as missed. Streaks follow each habit's own recurrence; weekly-target habits are judged per week.

## Verification status
`npm run typecheck`, `npm test`, and `npm run build` have passed. Live compass sensor behavior, push delivery, notification-denied behavior, Android Chrome/PWA, and iOS Safari have not been tested on physical devices; verify these with dedicated test accounts/devices before claiming device-level support. A read-only check against the configured Supabase project confirmed the Community tables and expected columns are available. The anon key cannot inspect the migration ledger or administer private Storage buckets, so the exact applied migration version and bucket configuration were not independently confirmed. Cross-account RLS, signed-media access, and real-time delivery still need testing with authenticated users.

## Known limitations
- Prayer times and location timezone resolution depend on the Aladhan API; reverse geocoding and manual place search depend on OpenStreetMap Nominatim.
- Push delivery depends on the device/browser, permission, connectivity, configured VAPID keys, and the external cron scheduler; it is best-effort, not guaranteed.
- Rate limiting is in-memory (per server instance); use Upstash/Vercel KV for multi-instance production. Auth endpoints are rate-limited by Supabase.
- UI primitives are hand-written in shadcn style (`src/components/ui.tsx`), not generated by the shadcn CLI.
- All completions are loaded client-side (paginated) so analytics are instant; fine for years of personal data, revisit for extreme volumes.

## Troubleshooting
- **Login returns to the login page / "profile could not be loaded":** the account has no `profiles` row (it was created before the SQL ran). Run `0003_profile_repair_and_landing_copy.sql`; it backfills profiles and the app self-heals afterwards. Also confirm `.env.local` has the correct Supabase URL and anon key, and restart `npm run dev` after editing it.
- **`/admin` redirects to `/home`:** admin access requires an active `admin_memberships` row. Migration `0014_deen_cms.sql` backfills profiles already marked `role = 'admin'`; the app also repairs a missing membership for such a legacy admin when `SUPABASE_SERVICE_ROLE_KEY` is configured. To make the first admin after migration, run both SQL statements in Setup step 5. Confirm Vercel uses the same Supabase project as the app and deploys the current code.
- **Landing page shows only "01":** run migration 0003 (adds starting text) or write your own at `/admin/content`.
- **See the app populated:** optionally run `supabase/seed_demo.sql` once (replace the email) for sample habits and 60 days of history.
- **SQL errors like `type "user_role" already exists` or `column profiles.email does not exist`:** the project already contains an older, different schema. If it holds nothing you need, paste all of `supabase/setup_all.sql` into the SQL editor and run it once (it wipes the `public` schema first, then installs MOMIN's tables, RLS and profile repair). Then sign in again.
#   M O M I N  
 