import { useLocale, useTranslations } from 'next-intl';

export function useContactText() {
  const locale = useLocale();
  const t = useTranslations('contact.form');
  return {
    locale,
    labels: {
      name: t('name'),
      email: t('email'),
      phone: t('phone'),
      company: t('company'),
      message: t('message'),
      submit: t('submit'),
      submitting: t('submitting'),
      success: t('success'),
    },
    rateLimited: (minutes: number) => t('rateLimited', { minutes }),
    sendError: (phone: string) => t('error', { phone }),
    validationError: (code: string) => t.has(`errors.${code}`) ? t(`errors.${code}`) : t('invalid'),
  };
}
