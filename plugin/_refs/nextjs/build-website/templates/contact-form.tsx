'use client';

import { useState, useTransition } from 'react';
import { useContactText } from '@/lib/contact-text';
import { contactSchema } from '@/lib/contact-schema';
import { company } from '@/config/company';

type Status = 'idle' | 'submitting' | 'success' | 'error' | 'rate_limited';

export function ContactForm() {
  const { locale, labels, rateLimited, sendError, validationError } = useContactText();
  const [status, setStatus] = useState<Status>('idle');
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [rateLimitMinutes, setRateLimitMinutes] = useState(0);
  const [, startTransition] = useTransition();

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('submitting');
    setErrors({});

    const formData = new FormData(event.currentTarget);
    const payload: Record<string, string> = Object.fromEntries(
      Array.from(formData.entries()).map(([k, v]) => [k, String(v)]),
    );

    // Client-side validate (instant feedback; server validates again)
    const parsed = contactSchema.safeParse(payload);
    if (!parsed.success) {
      setErrors(parsed.error.flatten().fieldErrors);
      setStatus('idle');
      return;
    }

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Locale': locale },
        body: JSON.stringify(parsed.data),
      });
      const data = await res.json();

      if (res.status === 429) {
        setRateLimitMinutes(data.minutes ?? 15);
        setStatus('rate_limited');
        return;
      }
      if (!res.ok || !data.ok) {
        if (data.errors) setErrors(data.errors);
        setStatus('error');
        return;
      }

      setStatus('success');
      startTransition(() => {
        (event.target as HTMLFormElement).reset?.();
      });
    } catch {
      setStatus('error');
    }
  }

  if (status === 'success') {
    return (
      <div role="status" className="rounded-lg bg-success/10 border border-success p-6 text-success">
        {labels.success}
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <Field name="name" label={labels.name} required errors={errors.name} validationError={validationError} />
      <Field name="email" type="email" label={labels.email} required errors={errors.email} validationError={validationError} />
      <Field name="phone" type="tel" label={labels.phone} errors={errors.phone} validationError={validationError} />
      <Field name="company" label={labels.company} errors={errors.company} validationError={validationError} />
      <Field name="message" label={labels.message} required textarea errors={errors.message} validationError={validationError} />

      {/* Honeypot — hidden from real users, bots fill it */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />

      {status === 'rate_limited' && (
        <p role="alert" className="text-warning">
          {rateLimited(rateLimitMinutes)}
        </p>
      )}
      {status === 'error' && (
        <p role="alert" className="text-danger">
          {sendError(company.phone)}
        </p>
      )}

      <button
        type="submit"
        disabled={status === 'submitting'}
        className="min-h-11 bg-brand text-white px-6 rounded-md font-semibold disabled:opacity-60"
      >
        {status === 'submitting' ? labels.submitting : labels.submit}
      </button>
    </form>
  );
}

interface FieldProps {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  textarea?: boolean;
  errors?: string[];
  validationError: (code: string) => string;
}

function Field({ name, label, type = 'text', required, textarea, errors, validationError }: FieldProps) {
  const errorKey = errors?.[0];
  const errorMsg = errorKey ? validationError(errorKey) : undefined;

  return (
    <div className="grid gap-1">
      <label htmlFor={name} className="font-medium">
        {label}{required && <span className="text-danger ml-1">*</span>}
      </label>
      {textarea ? (
        <textarea
          id={name} name={name} required={required} rows={5}
          aria-invalid={!!errorMsg}
          aria-describedby={errorMsg ? `${name}-error` : undefined}
          className="rounded-md border border-neutral-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand min-h-11"
        />
      ) : (
        <input
          id={name} name={name} type={type} required={required}
          aria-invalid={!!errorMsg}
          aria-describedby={errorMsg ? `${name}-error` : undefined}
          className="rounded-md border border-neutral-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand min-h-11"
        />
      )}
      {errorMsg && <p id={`${name}-error`} className="text-sm text-danger">{errorMsg}</p>}
    </div>
  );
}
