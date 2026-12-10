> **Reference for the `sdcorejs-nextjs` orchestrator.** Loaded on demand when the
> confirmed plan routes a step here. Not a standalone skill — the orchestrator reads this file via
> its dispatch table. Sibling reference packs live in the same dir; track-level refs under `_refs/nextjs/build-website/`.

# Build Website — Contact Form (REAL)

<!-- executable-reference-default: copy-ready -->

## Purpose
When a contact form is approved, it must be real rather than a
`setTimeout(1000)` simulation. This pack ships the approved provider boundary,
server-side validation, POST route, rate limiting, accessible UX, and
localized messages only when `i18n` is also approved.

## When invoked
- The resolved execution contract includes the `contact-form` feature
- User says "contact form", "<localized text>", "<localized text>", "fix fake form"
- Adding a new form (newsletter signup uses a similar pattern)

Prerequisites:
- Contact email destination from `sdcorejs-brainstorming` (`CONTACT_TO_EMAIL`)
- Resend account + API key (default email service) OR SendGrid alternative
- If `i18n` is approved, its message contract exists; otherwise use the
  approved single-locale content contract

## Files

| File | Purpose |
|---|---|
| `src/lib/email.ts` | Resend wrapper + email templates |
| `src/lib/contact-client-ip.mjs` | Server-only client identity for the rate limiter |
| `src/lib/rate-limit.ts` | Simple in-memory rate limiter (or Upstash for prod) |
| `src/lib/contact-schema.ts` | Zod schema (shared client + server) |
| `src/app/api/contact/route.ts` | API route — POST handler |
| `src/components/sections/contact-form.tsx` | Client-side form component |
| `src/lib/contact-text.ts` | Text adapter selected by the approved features |
| `src/content/contact.json` or existing locale message files | Single-language content or approved i18n messages |

## Workflow

### Step 1 — Zod schema (shared client + server)

Before adding custom validation helpers, string helpers, regex constants, phone/email helpers, query-param helpers, or normalization utilities, read `_refs/shared/sdcorejs-utils.md`. Keep zod as the runtime request contract, but reuse `@sdcorejs/utils` constants/helpers such as `ValidationUtilities` and `VALIDATION_PATTERNS` when they fit. Custom helpers such as HTML escaping are allowed only when the package does not provide the required behavior.

Render `src/lib/contact-schema.ts` with the contact form renderer in Step 6. Its canonical [Zod schema](_refs/nextjs/build-website/templates/contact-schema.ts) defines field limits, error codes and the shared `ContactPayload` type.


Error codes (`name_short`, `email_invalid`, …) map to i18n message keys — never embed user-facing strings in the schema.

Contract boundary:
- `ContactPayload` is the validated public input contract shared by the client form, API route, and email helper.
- Provider responses such as Resend API results are raw upstream/provider contracts and must stay inside `src/lib/email.ts` or the API route.
- Client-only fields (`status`, `errors`, `rateLimitMinutes`, `isSubmitting`, `displayName`, etc.) are component state/ViewModel fields and must not be added to `ContactPayload`.
- If the API route returns extra fields (`code`, `minutes`, `errors`), define a response type for that route and keep it separate from the submit payload.

### Step 2 — Contact text

For approved i18n only, add the `contact.form.*` keys (labels, status messages, per-field error strings) to `src/i18n/messages/vi.json` and mirror in `en.json`. The full bilingual message block lives in `_refs/nextjs/build-website/contact-form-refs.md` ("i18n messages") — copy it from there. Error keys map 1:1 to the zod error codes from Step 1.

### Step 3 — Email helper

```typescript
// src/lib/email.ts
import { Resend } from 'resend';
import { company } from '@/config/company';
import type { ContactPayload } from './contact-schema';

const resend = new Resend(process.env.RESEND_API_KEY);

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

  const { error } = await resend.emails.send({
    from: process.env.CONTACT_FROM_EMAIL ?? 'noreply@example.com',
    to,
    replyTo: payload.email,
    subject,
    html,
    text,
  });

  if (error) {
    throw new Error(`Resend error: ${error.message}`);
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

### Step 4 — Rate limiter

Create `src/lib/rate-limit.ts` — a simple in-memory IP bucket. The full implementation lives in `_refs/nextjs/build-website/contact-form-refs.md` ("Rate limiter") — copy it from there. For production with multiple instances, swap for Upstash Redis (`@upstash/ratelimit`).

Copy [the client identity helper](_refs/nextjs/build-website/contact-client-ip.mjs) to `src/lib/contact-client-ip.mjs`. By default all submissions share one `unknown` bucket. Set the server-side `CONTACT_TRUSTED_PROXY=1` only when the origin accepts traffic exclusively from the trusted ingress and that ingress strips incoming `X-Contact-Client-IP` and overwrites it with one IP derived from trusted platform metadata or the connection it accepted. Keep the setting unset for direct or mixed ingress. Missing, malformed and multi-value identities share the fallback bucket.

### Step 5 — API route

```typescript
// src/app/api/contact/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { contactSchema } from '@/lib/contact-schema';
import { sendContactEmail } from '@/lib/email';
import { rateLimit } from '@/lib/rate-limit';
import { clientIp } from '@/lib/contact-client-ip.mjs';

// POST handlers use the default Node.js runtime and execute per request.

export async function POST(req: NextRequest) {
  const ip = clientIp(req.headers, process.env.CONTACT_TRUSTED_PROXY);

  // Five submissions per 15 minutes for each verified IP or the shared fallback.
  const limit = rateLimit(`contact:${ip}`, { windowMs: 15 * 60 * 1000, max: 5 });
  if (!limit.allowed) {
    const minutes = Math.ceil(limit.remainingMs / 60_000);
    return NextResponse.json(
      { ok: false, code: 'rate_limited', minutes },
      { status: 429, headers: { 'Retry-After': String(Math.ceil(limit.remainingMs / 1000)) } },
    );
  }

  // Parse + validate
  let body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, code: 'invalid_body' }, { status: 400 });
  }

  const parsed = contactSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, code: 'validation', errors: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  // Honeypot tripped — silently succeed (don't tell the spammer)
  if (parsed.data.website && parsed.data.website.length > 0) {
    return NextResponse.json({ ok: true });
  }

  const requestedLocale = req.headers.get('x-locale');
  const locale = requestedLocale === 'en' ? 'en' : 'vi';

  try {
    await sendContactEmail(parsed.data, locale);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[contact] sendContactEmail failed:', err);
    return NextResponse.json({ ok: false, code: 'send_failed' }, { status: 500 });
  }
}
```

### Step 6 — Client component (form UI)

Uses native React state + form for simplicity (no `react-hook-form` dep). For complex forms (multi-step, dynamic fields), consider `react-hook-form`.

Use `renderContactFormFiles({ i18n })` from `_refs/nextjs/generator/contact-form-files.mjs` to render the form and its matching text adapter. Set `i18n` from the resolved approved features. The renderer returns project-relative file paths and their source. Place the same `<ContactForm />` on the approved single-language or localized page. It uses the schema from Step 1 and the project's public `company.phone` contact number.

For a single language, localize `src/content/contact.json` including its locale, labels, validation errors and status messages. This variant uses the project's content directly. For i18n, supply `contact.form` messages for every approved locale. Its adapter reads the current locale and formats status messages through next-intl.


### Step 7 — Verify end-to-end

```bash
# 1. Fill .env.local with real RESEND_API_KEY + CONTACT_TO_EMAIL
npm run dev

# 2. Open /vi/lien-he (or /lien-he depending on routing) — fill the form, submit
#    Expected: success message; email arrives at CONTACT_TO_EMAIL within ~30s

# 3. Submit 6 times in quick succession
#    Expected: 5 succeed, 6th returns 429 + rate-limited message

# 4. Submit with invalid email (e.g. "abc")
#    Expected: client-side validation blocks submit; server returns 400 if bypassed

# 5. Submit with hidden honeypot field filled (via DevTools)
#    Expected: 200 OK BUT no email sent (silent block)
```

For email delivery testing without spamming real inboxes: use [Resend's onboarding sandbox](https://resend.com/docs/dashboard/emails/send-test-emails) which delivers to a controlled inbox.

## Optional — Slack / Discord webhook in parallel with email

For high-velocity sales teams that want instant notifications:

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
  }).catch(err => console.warn('[contact] Slack notify failed:', err));
}
```

## Rules

### MUST DO
- Share zod schema between client + server
- Reuse `@sdcorejs/utils` for covered string/format/normalization/query/browser helpers before adding local helper code
- Validate on BOTH client (UX) and server (security)
- Keep submit payload, API route response, email provider response, and client UI state as separate typed contracts
- Rate-limit by verified ingress IP or the shared fallback (5 per 15 minutes by default)
- Use Resend (or SendGrid) — never SMTP from edge runtime
- Reply-to set to user's email (so team can reply directly)
- Localize error and status messages through the selected text adapter
- Honeypot field (`website`) — silent block on spam
- HTML + plain text email versions
- `aria-invalid` + `aria-describedby` for accessibility

### MUST NOT
- Ship `setTimeout` fake submit — the form pretends to work but leads silently disappear
- Trust client-side validation alone — server MUST re-validate
- Log full message bodies to console (PII)
- Cache the mutating POST handler
- Use edge runtime with Resend SDK (Node runtime only)
- Send email synchronously without try/catch — Resend failures shouldn't 500 silently
- Expose API key in client component
- Skip rate limit "we'll add it later" — bots find every form
- Recreate helper behavior already covered by `@sdcorejs/utils` or import browser-only utilities from the API route
- Add client UI state fields (`status`, `errors`, `checked`, `selected`, `displayName`, etc.) to `ContactPayload`

## Anti-patterns
- **Validating only on submit** — let users fix one field at a time; consider on-blur validation for better UX
- **Generic "something went wrong"** — distinguish rate limit / validation / send failure
- **Loading spinner with no aria-live region** — screen reader users get no feedback
- **`window.alert('Sent!')`** — disruptive; render success inline
- **Storing submissions in localStorage** — privacy risk, no value
- **Re-using the same Resend API key across staging + prod** — confusing logs, revoke is broad
- **Adding reCAPTCHA from day 1** — friction; honeypot + rate limit catches 95% of bots. Add CAPTCHA only if abuse is observed.

## Production checklist
- [ ] `RESEND_API_KEY` in production env vars
- [ ] `CONTACT_TO_EMAIL` set to real address
- [ ] `CONTACT_FROM_EMAIL` is a verified domain in Resend (not `gmail.com`)
- [ ] DNS records (SPF + DKIM + DMARC) configured in Resend
- [ ] Test from production URL (not localhost) — Resend free tier allows limited domains
- [ ] Monitor logs for "send_failed" responses
- [ ] If using Slack webhook, restrict to private channel (contact details are PII)

## Cross-references
- i18n messages: `i18n.md`
- Theme tokens (button color, success/danger): `theme.md`
- Section composition: `pages-and-blocks.md` (`<ContactForm />` rendered inside contact page or as section)
- Caching: the POST handler executes per request
- Verification: `sdcorejs-ship (verify-before-done mode)` includes "send-test-email succeeds end-to-end" as acceptance criterion
