import { z } from 'zod';

export const contactSchema = z.object({
  name: z.string().trim().min(2, 'name_short').max(100, 'name_long'),
  email: z.string().trim().email('email_invalid').max(254),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9\s\-().]{8,20}$/, 'phone_invalid')
    .optional()
    .or(z.literal('')),
  company: z.string().trim().max(200).optional().or(z.literal('')),
  message: z.string().trim().min(10, 'message_short').max(2000, 'message_long'),
  // Honeypot — should be empty; if filled, treat as spam
  website: z.string().max(0).optional(),
});

export type ContactPayload = z.infer<typeof contactSchema>;
