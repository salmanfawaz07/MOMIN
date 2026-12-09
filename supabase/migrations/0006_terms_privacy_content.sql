-- Publish the provided Terms and Privacy copy only where no custom content exists.
begin;

update public.site_content
   set title = 'Terms of Service',
       body = $terms$
Effective Date: 10 December 2026

By using MOMIN, you agree to the following:

1. MOMIN is open to everyone. Users below 18 must have valid parental or legal guardian consent. Users aged 18 and above can join independently.
2. Use MOMIN responsibly and lawfully.
3. Do not misuse, damage, hack or disrupt the platform.
4. You are responsible for your account and its activities.
5. Do not post harmful, abusive, misleading or unlawful content or violate anyone's rights.
6. MOMIN provides Islamic educational content, including Dua, Dhikr and Sunnah, for informational purposes and does not issue Fatwas or guarantee personal, academic, health or religious outcomes.
7. Community posts may be visible to other users, while messages are intended for conversation participants.
8. We may suspend accounts that violate these Terms.
9. We may update or discontinue features when necessary.
10. Continued use means acceptance of updated Terms, where permitted by law.

Operator: Mohammed Salman Fawaz
Privacy and grievance contact: mohammedsalmanfawaz@gmail.com

An approved adult identity and guardian-relationship verification method is not yet integrated. Until it is, under-18 consent requests remain pending and accounts are not activated. Email access alone does not prove adult identity or the parent/guardian relationship.
$terms$
 where key = 'terms'
   and title = ''
   and body = '';

update public.site_content
   set title = 'Privacy Policy',
       body = $privacy$
Effective Date: 10 December 2026

Your privacy matters to us.

1. **Information:** We collect account details, profile information, habits, schedules, activity and progress records.
2. **Purpose:** We use this information to operate, maintain, personalise and improve MOMIN.
3. **Privacy:** Personal habits and progress are private by default. Community posts may be public, and messages are accessible to their intended participants.
4. **Sharing:** We do not sell your personal information. Data may be processed by trusted service providers to operate MOMIN.
5. **Security:** We use appropriate security measures to protect your personal information.
6. **Third Parties:** MOMIN uses services such as Supabase and Vercel to provide its features.
7. **Parental Consent:** Users below 18 require valid parental or legal guardian consent, and related information may be processed to manage that consent.
8. **Your Rights:** You may request access, correction or deletion of your personal information, subject to applicable laws.
9. **Updates:** This Privacy Policy may be updated as MOMIN evolves.

Responsible person: Mohammed Salman Fawaz
Privacy and grievance contact: mohammedsalmanfawaz@gmail.com

No adult identity or guardian-relationship verification provider is currently integrated. Email ownership verification does not prove adult identity or the parent/guardian relationship, and under-18 consent requests remain pending.
$privacy$
 where key = 'privacy'
   and title = ''
   and body = '';

commit;
