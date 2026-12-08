import type { Metadata } from 'next';
import { LegalPage } from '@/components/ContentPage/ContentPage';
import { LEGAL } from '@/components/ContentPage/legal';

export const metadata: Metadata = {
  title: `${LEGAL.privacy.title} · Komorebi Reader`,
  description: LEGAL.privacy.description,
};

/** The text is in src/content/legal.json (a draft for review). */
export default function PrivacyPage() {
  return <LegalPage kind="privacy" />;
}
