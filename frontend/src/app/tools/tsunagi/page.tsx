import type { Metadata } from 'next';
import { tsunagiCopy } from '@/content/tsunagi';
import { GridMaker } from '@/components/GridMaker/GridMaker';

export const metadata: Metadata = {
  title: tsunagiCopy.meta.title,
  description: tsunagiCopy.meta.description,
  alternates: { canonical: '/tools/tsunagi' },
  openGraph: {
    title: tsunagiCopy.name,
    description: tsunagiCopy.meta.description,
    url: '/tools/tsunagi',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: tsunagiCopy.name,
    description: tsunagiCopy.meta.description,
  },
};

/**
 * Tsunagi Grid Tool, a public page: draw shapes on a grid (menu shapes,
 * branding, interface forms) and export them. Geometry lives in
 * lib/gridShape. The share images next to this file are static; the script
 * that drew them is kept in the project files (tsunagi/make-og.ts).
 */
export default function TsunagiPage() {
  return <GridMaker />;
}
