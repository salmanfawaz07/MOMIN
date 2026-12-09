# MOMIN Security Incident Response

## Detection
Monitor authentication anomalies, Supabase Auth/storage/database audit signals, failed privileged operations, elevated rate-limit blocks, unexpected profile-role changes, external content reports and Vercel/Supabase availability alerts.

## Severity
- Critical: active service-role compromise, cross-user data exposure, database takeover or widespread account compromise.
- High: single administrator compromise, exploit of private Community/media access, or sensitive data leakage.
- Medium: contained abuse, limited misconfiguration or failed defensive control.
- Low: informational finding without evidence of compromise.

## Response
1. Assign an incident lead and record UTC timestamps.
2. Preserve logs, database audit evidence and relevant deployment/revision identifiers.
3. Contain exposed sessions, revoke keys/tokens, deactivate affected administrators and block malicious traffic.
4. Rotate Supabase/service/VAPID/cron credentials only after a coordinated deployment and provider approval.
5. Assess affected accounts, data categories, storage objects, backups and third-party providers.
6. Assess CERT-In six-hour reporting requirements with the designated point of contact. Preserve evidence and coordinate with Vercel/Supabase.
7. Notify users or regulators only after the applicable legal and incident-lead assessment.
8. Restore from verified backups or provider snapshots where needed; never delete production records as a test.
9. Complete a post-incident review, owner, corrective action and due date.

## Logging
Confirm provider log sources, UTC synchronization, access controls, secure rolling 180-day retention and any Indian jurisdiction requirements before claiming CERT-In readiness. Store incident records in a separate access-controlled system.
