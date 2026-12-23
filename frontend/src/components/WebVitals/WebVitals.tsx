'use client';

import { useReportWebVitals } from 'next/web-vitals';
import { reportWebVital } from '@/lib/perf';

/** Reports Web Vitals for every page (see lib/perf.ts). Renders nothing. */
export function WebVitals() {
  // A stable function reference, so each metric is reported once.
  useReportWebVitals(reportWebVital);
  return null;
}
