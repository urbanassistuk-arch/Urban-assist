import { CANCELLATION_POLICY } from '@urban-assist/utils';

/**
 * One FAQ list, shared by the client page that renders it and the server page
 * that emits the FAQPage JSON-LD. Google treats structured data that does not
 * match the visible answers as a manual-action offence, so these must never
 * become two arrays.
 *
 * This lives in its own module rather than being exported from help-client.tsx
 * because that file is `'use client'`: a server component importing a named
 * export from a client module gets a client-reference proxy, not the value, and
 * `FAQS.map` throws at render.
 */
export const FAQS = [
  {
    category: 'Booking Issues',
    q: 'How do I reschedule or cancel a booking?',
    a: `Open the booking from "Bookings" and use the Cancel button. ${CANCELLATION_POLICY} To reschedule, cancel and book a new slot, or message your provider.`,
  },
  {
    category: 'Payment & Refunds',
    q: 'When am I charged?',
    a: 'Card payments are taken when you confirm the booking. Cash is paid to the professional after the job — then confirm it in the app.',
  },
  {
    category: 'Payment & Refunds',
    q: 'How do refunds work?',
    a: 'Cancel before the professional is en route and card payments refund automatically to the same card, usually within 5–10 working days.',
  },
  {
    category: 'Trust & Safety',
    q: 'Who are the professionals?',
    a: 'Every provider passes identity (KYC) verification before they can take bookings, and carries a public rating from verified customers.',
  },
  {
    category: 'Trust & Safety',
    q: 'What is the 4-digit start code?',
    a: "It's shown on your booking once a professional is assigned. Give it to them on arrival — it confirms the right person starts the job.",
  },
];
