import type { Metadata } from 'next';
import { AboutPage } from '@/components/ContentPage/ContentPage';
import { ABOUT } from '@/components/ContentPage/about';

export const metadata: Metadata = {
  title: `${ABOUT.title} · Komorebi Reader`,
  description: ABOUT.description,
};

/** The text is in src/content/about.json. */
export default function About() {
  return <AboutPage />;
}
