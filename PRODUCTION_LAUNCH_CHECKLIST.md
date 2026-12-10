# MOMIN Production Launch Checklist

## Status legend
- PASS – implemented and evidenced.
- FAIL – identified problem requiring correction.
- NOT TESTED – external setup or staging test required.
- LEGAL REVIEW – qualified Indian technology/privacy lawyer.
- NOT APPLICABLE – not relevant to current deployment.

| Item | Status | Evidence / remaining action |
|---|---|---|
| Security branch created | PASS | `security/pre-launch-hardening` created before implementation. |
| Existing UI/features preserved | PASS | No rebuild or schema reset performed; migration is incremental. |
| Typecheck | PASS | `npm run typecheck` passed. |
| Unit tests | NOT TESTED in this session | Run `npm test`. |
| Build | NOT TESTED in this session | Run `npm run build`. |
| Dependency audit | NOT TESTED | Run `npm audit`; update only safe compatible dependencies. |
| Secret scan | PARTIAL/NOT TESTED | No real secret found in tracked source search; scan full Git history with gitleaks/trufflehog. |
| `.env.example` | PASS | Placeholder-only server/browser variables documented. |
| SendPulse credentials and sender verification | NOT TESTED | Configure API client credentials and a verified sender in SendPulse, set server-only Vercel variables, then verify delivery with an approved real test email before launch. |
| Distributed rate limits | NOT TESTED | Configure Upstash REST variables; verify across multiple instances. |
| RLS cross-account tests | NOT TESTED | Requires isolated Supabase staging accounts. |
| Storage cross-account tests | NOT TESTED | Verify avatar/community/deen-media buckets and signed URLs. |
| Admin roles | PARTIAL | Migration and permission mapping added; live role/MFA/deactivation tests required. |
| MFA | NOT TESTED | Configure and test for every administrator account in Supabase. |
| Account deletion/export | NOT TESTED | Run isolated staging tests. |
| Privacy/Terms live fallback | PASS | Both pages now retain readable fallback text. |
| Database Terms/Privacy population | FAIL | Populate verified operator-approved database records through `/admin/content`. |
| Community reporting/moderation | PARTIAL | Migration/UI exists; staging moderation and appeal test required. |
| Security headers | PARTIAL | Static header configuration added; deployed CSP and HSTS verification required. |
| Backup/restore | NOT TESTED | Supabase settings and isolated restore require approved access. |
| CERT-In 180-day logs | NOT TESTED | Verify provider logs, UTC clock and retention. |
| Indian legal matrix | LEGAL REVIEW | Qualified Indian technology/privacy counsel must confirm classifications and dates. |
| Content licences | LEGAL REVIEW | Collect rights evidence for Quran, Hadith, images, audio and fonts. |
| Staging deployment | NOT TESTED | Human approval and staging environment required. |
| Production merge/deployment | FAIL (prohibited until approval) | Do not merge or deploy automatically. |
