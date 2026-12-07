'use client';

import dynamic from 'next/dynamic';

/**
 * The reader as its own chunk: the home page shows either the sign-in page
 * or this, and only signed-in visits download the reader's code. Still
 * server-rendered.
 */
export const ReaderLoader = dynamic(() =>
  import('../ReaderApp').then((mod) => mod.ReaderApp),
);
