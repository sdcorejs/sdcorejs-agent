# Contact email delivery

<!-- executable-reference-default: copy-ready -->

Use the validated request from the [contact form workflow](contact-form.md).
Keep the real email adapter and its message builder in the test. Replace only the provider SDK with local capture. Use synthetic contacts and disable outbound mail, webhooks and other notifications. Inspect the reply address, plain text and escaped HTML. Make the transport fail once and check for a generic 500 response without provider details.

Capture verifies the message, never inbox delivery. Live checks need explicit approval for the destination and the send, with credentials supplied only at runtime on the server.

### Step 3 — Email helper

```typescript
// src/lib/email.ts
import { Resend } from 'resend';
import type { ContactPayload } from './contact-schema';

export async function sendContactEmail(payload: ContactPayload, locale: string) {
  const to = process.env.CONTACT_TO_EMAIL?.split(',').map(s => s.trim()).filter(Boolean) ?? [];
  if (to.length === 0) {
    throw new Error('CONTACT_TO_EMAIL is not configured');
  }

  const isVi = locale === 'vi';
  const subject = isVi
    ? `<localized text>`
    : `<localized text>`;

  const html = renderEmailHtml(payload, locale);
  const text = renderEmailText(payload, locale);

  const resend = new Resend(process.env.RESEND_API_KEY);
  const { error } = await resend.emails.send({
    from: process.env.CONTACT_FROM_EMAIL ?? 'noreply@example.com',
    to,
    replyTo: payload.email,
    subject,
    html,
    text,
  });

  if (error) {
    throw new Error('Contact delivery failed');
  }
}

function renderEmailHtml(p: ContactPayload, locale: string): string {
  const isVi = locale === 'vi';
  const labels = isVi
    ? { name: '<localized text>', email: 'Email', phone: '<localized text>', company: '<localized text>', message: '<localized text>' }
    : { name: 'Name', email: 'Email', phone: 'Phone', company: 'Company', message: 'Message' };
  return `
    <h2>${isVi ? '<localized text>' : 'New contact request'}</h2>
    <table cellpadding="6" style="border-collapse:collapse;border:1px solid #e5e7eb;">
      <tr><td><b>${labels.name}</b></td><td>${escapeHtml(p.name)}</td></tr>
      <tr><td><b>${labels.email}</b></td><td>${escapeHtml(p.email)}</td></tr>
      ${p.phone ? `<tr><td><b>${labels.phone}</b></td><td>${escapeHtml(p.phone)}</td></tr>` : ''}
      ${p.company ? `<tr><td><b>${labels.company}</b></td><td>${escapeHtml(p.company)}</td></tr>` : ''}
      <tr><td><b>${labels.message}</b></td><td style="white-space:pre-wrap;">${escapeHtml(p.message)}</td></tr>
    </table>
  `;
}

function renderEmailText(p: ContactPayload, locale: string): string {
  const isVi = locale === 'vi';
  return [
    isVi ? `<localized text>` : `<localized text>`,
    '',
    `<localized text>`,
    `Email: ${p.email}`,
    p.phone && `<localized text>`,
    p.company && `<localized text>`,
    '',
    `<localized text>`,
    p.message,
  ].filter(Boolean).join('\n');
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
```

## Optional — Slack / Discord webhook in parallel with email

Enable only for a separately approved destination. Keep the webhook URL on the server and exclude contact details from notifications.

```typescript
// In sendContactEmail, after Resend success:
const slackWebhook = process.env.SLACK_WEBHOOK_URL;
if (slackWebhook) {
  await fetch(slackWebhook, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: `<localized text>`,
    }),
  }).catch(() => console.warn('[contact] notification_failed'));
}
```
