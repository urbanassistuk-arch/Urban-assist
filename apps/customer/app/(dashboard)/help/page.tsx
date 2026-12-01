import type { Metadata } from 'next';
import HelpClient from './help-client';
// Shared with help-client.tsx so the JSON-LD below is built from the exact
// array the page renders — see the note in faqs.ts.
import { FAQS } from './faqs';
import { customerAppUrl, safeJsonLd } from '@urban-assist/utils';

export const metadata: Metadata = {
  title: 'Help & Support',
  description:
    'Answers to common questions about Urban Assist — how bookings and refunds work, who our verified professionals are, and how to get support.',
  alternates: { canonical: '/help' },
  openGraph: {
    title: 'Help & Support — Urban Assist',
    description:
      'Find answers about bookings, payments, refunds and verified professionals, or contact Urban Assist support.',
    url: '/help',
  },
};

export default function HelpPage() {
  const base = customerAppUrl();
  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQS.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'Help', item: `${base}/help` },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(faqJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbJsonLd) }}
      />
      <HelpClient />
    </>
  );
}
