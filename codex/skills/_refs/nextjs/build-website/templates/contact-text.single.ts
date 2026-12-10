import content from '@/content/contact.json';

const errors: Record<string, string> = content.errors;

export function useContactText() {
  return {
    locale: content.locale,
    labels: content,
    rateLimited: (minutes: number) => content.rateLimited.replace('{minutes}', String(minutes)),
    sendError: (phone: string) => content.error.replace('{phone}', phone),
    validationError: (code: string) => errors[code] ?? content.invalid,
  };
}
