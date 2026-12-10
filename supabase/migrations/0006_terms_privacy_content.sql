-- Publish the provided Terms and Privacy copy only where no custom content exists.
begin;

update public.site_content
   set title = 'Terms of Service',
       body = $terms$
By using MOMIN, you agree to the following:

1. Use MOMIN responsibly and lawfully.
2. Do not misuse, damage, hack or disrupt the platform.
3. You are responsible for your account and its activities.
4. Your habits and personal content must not violate anyone's rights.
5. MOMIN does not guarantee personal, academic, health or religious outcomes.
6. We may suspend accounts that violate these terms.
7. We may update or discontinue features when necessary.
8. Continued use means acceptance of updated terms, where permitted by law.
$terms$
 where key = 'terms'
   and title = ''
   and body = '';

update public.site_content
   set title = 'Privacy Policy',
       body = $privacy$
Your privacy matters to us.

1. Information: We collect account details, profile information, habits, schedules and progress records.
2. Purpose: We use this information to operate, maintain and improve MOMIN.
3. Privacy: Your personal habits and progress remain private by default.
4. Sharing: We do not sell your personal information.
5. Security: We use security measures to protect your data, but cannot guarantee absolute security.
6. Third Parties: MOMIN uses services such as Supabase and Vercel to operate.
7. Deletion: You may request deletion of your account and personal information, subject to applicable legal requirements.
8. Updates: This policy may change as MOMIN evolves.
$privacy$
 where key = 'privacy'
   and title = ''
   and body = '';

commit;
