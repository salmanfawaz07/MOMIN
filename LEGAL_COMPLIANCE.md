# MOMIN Legal Compliance Matrix

Last assessed: 9 December 2026

This is a technical assessment, not legal advice or a claim of compliance. Complete operator details and India-qualified legal review before launch.

| Law/framework | Likely applicability | MOMIN relevance | Required controls | Responsible party | Current implementation | Remaining gaps | Evidence needed | Legal review question |
|---|---|---|---|---|---|---|---|---|
| DPDP Act, 2023 / Rules, 2025 | Likely; phased | Account/profile/content data | Notice, purpose limitation, security, deletion, breach process, consent/withdrawal where applicable | Operator/DPO or grievance officer | Privacy fallback and deletion/export routes | Official commencement and statutory notice/consent map | Commencement notice; data flow; retention; notices | Which provisions are in force for actual launch date, and are the notice/consent, processor and Data Principal rights controls sufficient? |
| DPDP commencement dates | Key: notifications dated 13 Nov 2025 phased commencement | All personal data | Distinguish obligations effective 13 Nov 2026 and 13 May 2027 | Operator/legal counsel | No statutory-date map beyond this document | Counsel confirmation as of launch | Official Gazette notifications | Confirm section/date mapping and delayed obligations. |
| IT Act, 2000 | Potential | Digital app and intermediaries | Reasonable security, grievance process | Operator | Security routes and partial policies | Verified security programme and notice | Policies, incident records | Any additional operator/intermediary obligations? |
| IT Intermediary Rules 2021 | Depends on scale/function and actual intermediary role | Community UGC, posts, profiles, messages | Classification, publication of rules/privacy/ToS, reporting/grievance and due-diligence controls | Operator/grievance officer | Report/block and moderation migration exists | Scale-based classification, grievance office, rule publication and timelines | Scale metrics, hosted UGC, actual moderation | Is MOMIN a social media intermediary and/or significant social media intermediary at launch, and which amendments/corrigenda apply? |
| CERT-In Directions 28 Apr 2022 | Likely for relevant ICT service provider | Hosting, auth, logs, incident handling | Point of contact, 6-hour incident reporting where applicable, 180-day rolling logs, synchronization, evidence | Operator/CISO or designated role | Incident document and server logging not fully verified | Live logs, retention, 6-hour process, time sync | Provider logs/contracts; alert evidence | Which Directions entities and reporting categories apply, and can Supabase/Vercel satisfy 180-day Indian log requirements? |
| Copyright Act, 1957 | Likely | UGC and Islamic library/media | Licensing, notices, takedown, platform response | Operator/content counsel | No complete licence inventory | Complete sources and permissions | Purchase/licence records; attribution | Confirm redistribution, translation, derivative-work and platform licences. |
| Consumer Protection Act/Rules | Likely depending on offer | Public app, paid features if added | Fair terms, grievance redressal, ads/order practices | Operator/compliance | Terms fallback and grievance pages needed | Paid-feature and refund controls | Terms, refund records | Do mandatory consumer rights or E-Commerce Rules apply, and how must disputes be handled? |
| GST/income tax | Likely if taxable supply/revenue | Website/app subscriptions, donations or ads | Accounting, invoices, tax registration | Accountant/operator | NOT TESTED | Commercial model confirmation | Business records | Obtain tax classification and registration advice. |
| Trade Marks Act, 1999 | Likely for brand | MOMIN name/logo | Clearance, notice, monitoring, infringement response | Operator/brand counsel | No clearance evidence | Trademark search/registration | Clearance and registration | Clear or register the name/logo and define approved use. |
| Children’s data | Conditional; no verified self-declaration | Community and account data | Age threshold/parental-consent process where applicable | Operator/legal counsel | No statutory age gate | Confirm age minimum and safeguards | Data model, onboarding UX | Which Indian and other jurisdiction age rules apply, and is onboarding sufficient? |

## Implementation status
- PASS: Data categories inspected broadly and Privacy/Terms fallbacks added.
- FAIL: Operator identity, privacy contact, legal effective dates and verified retention map remain placeholders.
- LEGAL REVIEW: All Indian-law classification and DPDP phased commencement questions require qualified counsel.
- NOT TESTED: Hosting-region transfer mechanics, CERT-In logs, backups and actual intermediary scale.
