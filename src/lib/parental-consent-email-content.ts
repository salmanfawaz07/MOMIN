import type { TransactionalEmail } from '@/lib/sendpulse-api';

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char] ?? char);
}

export function parentalConsentRequestEmail(to: string, actionUrl: string, expiresMinutes: number): TransactionalEmail {
  const safeUrl = escapeHtml(actionUrl);
  const safeEmail = escapeHtml(to);
  return {
    to,
    subject: 'MOMIN — review a parent/guardian consent request',
    text: `A young person has asked MOMIN to contact you about a parent or legal guardian consent request. This email link only confirms access to this email address; it does not verify your identity, age or relationship to the child.\n\nReview the information and consent details before deciding. The request expires in ${expiresMinutes} minutes.\n\nReview request: ${actionUrl}\n\nSent to ${to}. If you did not expect this message, you may ignore it. Do not forward the link.\n\nQuestions: mohammedsalmanfawaz@gmail.com`,
    html: `<div style="background:#071d17;padding:36px 16px;color:#f3f5ef;font-family:Arial,sans-serif"><div style="max-width:560px;margin:auto;background:#101b18;border:1px solid #c5a45a;border-radius:16px;padding:32px"><div style="color:#d5b86b;font-size:24px;font-weight:700;letter-spacing:5px">MOMIN</div><h1 style="font-size:22px;margin-top:28px">Parent/guardian consent request</h1><p>A young person has asked MOMIN to contact you about a parent or legal guardian consent request. This email link only confirms access to this email address; it does not verify your identity, age or relationship to the child.</p><p>Review the information and consent details before deciding. The request expires in ${expiresMinutes} minutes.</p><p><a href="${safeUrl}" style="display:inline-block;background:#c5a45a;color:#101613;padding:13px 20px;border-radius:8px;text-decoration:none;font-weight:700">Review request</a></p><p style="font-size:12px;color:#c6ccc6">Sent to ${safeEmail}. If you did not expect this message, you may ignore it. Do not forward the link.</p><p style="font-size:12px;color:#c6ccc6">Questions: mohammedsalmanfawaz@gmail.com</p></div></div>`,
  };
}

export function parentalConsentNoticeEmail(to: string, subject: string, text: string): TransactionalEmail {
  return {
    to,
    subject,
    text,
    html: `<p>${escapeHtml(text).replace(/\n/g, '<br>')}</p>`,
  };
}
