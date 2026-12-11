# MOMIN Security Audit

Audit date: 9 December 2026
Scope: repository, Supabase migrations, Next.js routes, authentication, community, storage and deployment configuration.

No 100% security or legal-compliance claim is made. Findings below require independent validation with authenticated Supabase test accounts and staging infrastructure.

## Findings

| ID | Component | Severity | Explanation | Verification / reproduction | Correction | Fixed | Evidence |
|---|---|---|---|---|---|---|---|
| SEC-001 | Rate limiting | High | Process-memory limits are instance-local and can be bypassed by routing traffic across Vercel instances. | Send the same key through separate processes or instances and observe independent counters. | Upstash REST counters provide distributed limits when configured; without them, production uses process-local limits so writes remain available. Configured Upstash failures still fail closed. | Partial | Code and unit-test evidence; distributed behavior still NOT TESTED without credentials. |
| SEC-002 | Legal pages | High | `/privacy` and `/terms` returned “Nothing has been published” when database content was absent. | Load routes in a project with no `site_content` rows. | Added accurate fallback notices and database override support. | Yes | Static page implementation verified; database CMS content still must be populated and reviewed. |
| SEC-003 | Deployment headers | Medium | Missing HSTS and a baseline CSP; private caches and CSP still require route-level review. | Inspect response headers from a deployed instance. | Added HSTS, CSP, frame, MIME, referrer and opener headers. | Partial | Configuration inspection; deployed header test NOT TESTED. |
| SEC-004 | Environment validation | High | Required variables were used with non-null assertions and could fail ambiguously at runtime. | Remove an env variable and start/execute a server route. | Added `.env.example`; startup/runtime validation implementation remains to be deployed. | Partial | Placeholder inventory complete; live startup check NOT TESTED. |
| SEC-005 | Cross-account RLS | High | Repository had RLS policies, but cross-account tests were not present. | Create two authenticated test users and attempt SELECT/INSERT/UPDATE/DELETE for private tables and storage objects. | Policies and column grants exist; add an isolated Supabase test suite and run in staging. | NOT TESTED | README recorded this gap. |
| SEC-006 | Service-role key | Critical | A service-role key must never reach the browser or logs. | Search source and Git history; inspect browser bundles and network responses. | Key is referenced only in server modules; `.env.local` is ignored. | Partial | Tracked-source scan found no committed key; Git history was not independently exported. |
| SEC-007 | Community abuse controls | High | Direct database and UI controls exist, but moderation/reporting and spam behavior need staging validation. | Exercise report/profile/post/block/unfollow/message flows with separate accounts. | Apply 0010/0011 migrations and server-side authorization; test moderation queue and removal workflow. | Partial | Migration inspection only. |
| SEC-008 | Account deletion | High | Deletion requires service role and confirmation, but external deletion/storage cleanup can be partial. | Delete a staging account and inspect Auth, profile, community, storage and scheduled records. | Keep cascade plus explicit avatar cleanup; add reconciliation for all buckets. | Partial | Route exists; destructive staging test NOT TESTED. |
| SEC-009 | Authentication callback | Medium | Native callback allowlisting is exact for one production origin. | Submit lookalike origin, scheme and callback path values. | Unit test exists for callback URL helper; middleware/open redirect handling should remain exact. | Pass | Existing unit test. |
| SEC-010 | Administrator hierarchy | High | Previous migrations only represented super admin/content/reviewer. | Attempt role mutation, deactivation and permission checks across all roles. | Added five-role migration mapping and server permission checks; existing UI binding must be expanded and tested. | Partial | SQL and code inspection; no live test. |
| SEC-011 | Supabase backup/restore | High | Production backup configuration and recovery times are not inspectable from this repository. | Review Supabase project settings and perform isolated restore. | Define RPO/RTO and test restore in staging. | NOT TESTED | Requires approved project access. |
| SEC-012 | Secrets in Git history | Critical | Repository history may contain credentials not present in current tracked files. | Use secret-scanning software and review the GitHub security alert list. | Rotate confirmed exposures through a coordinated plan. | NOT TESTED | No real credential was printed or rotated. |

## Manual verification checklist
- Run cross-account RLS, storage and Realtime tests with two or more isolated staging users.
- Verify MFA and recovery behavior for each administrator role.
- Inspect production response headers and CSP violations.
- Confirm published migration version and Supabase backup settings.
- Run secret scanner and `npm audit`.
