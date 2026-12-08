import type { Metadata } from 'next';
import { LegalPage } from '@/components/ContentPage/ContentPage';
import { LEGAL } from '@/components/ContentPage/legal';

export const metadata: Metadata = {
  title: `${LEGAL.terms.title} · Komorebi Reader`,
  description: LEGAL.terms.description,
};

/** The text is in src/content/legal.json (a draft for review). */
export default function TermsPage() {
  return <LegalPage kind="terms" />;
}
