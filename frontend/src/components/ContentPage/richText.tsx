import type { ReactNode } from 'react';
import Link from 'next/link';
import legal from '@/content/legal.json';

export const CONTACT_EMAIL: string = legal.contactEmail;

// **bold**, *italic*, [label](/path) and {email}; everything else is plain text.
const TOKEN = /\*\*(.+?)\*\*|\*(.+?)\*|\[(.+?)\]\((.+?)\)|\{email\}/g;

/** One string from the content JSON, with its bold, italics, links and the contact address. */
export function renderRichText(text: string, linkClass: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(TOKEN)) {
    const index = match.index ?? 0;
    if (index > last) out.push(text.slice(last, index));
    const key = `${index}`;
    if (match[1]) {
      out.push(
        <strong key={key} className="font-normal">
          {match[1]}
        </strong>,
      );
    } else if (match[2]) {
      out.push(<i key={key}>{match[2]}</i>);
    } else if (match[3] && match[4]) {
      out.push(
        <Link key={key} href={match[4]} className={linkClass}>
          {match[3]}
        </Link>,
      );
    } else {
      out.push(
        <a key={key} href={`mailto:${CONTACT_EMAIL}`} className={linkClass}>
          {CONTACT_EMAIL}
        </a>,
      );
    }
    last = index + match[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** The class names one style (landing or app) gives the content. */
export type ContentClasses = {
  section: string;
  heading: string;
  lead: string;
  list: string;
  numbered: string;
  link: string;
};

/** The landing style (signed-out pages). Kept out of the client shell: a server page reads it. */
export const LANDING_CLASSES: ContentClasses = {
  section: 'flex flex-col gap-3',
  heading: 'mt-6 font-headline text-[28px]/[1.15] font-normal text-[#232323] tablet:text-[32px]/[1.15]',
  lead: 'text-[18px]/[1.55] text-[#4b4f54] tablet:text-[20px]/[1.55]',
  // The app's styles reset list markers, so set them on the items too.
  list: 'flex flex-col gap-2 pl-5 [&>li]:list-outside [&>li]:list-disc [&>li]:marker:text-[#4b4f54]',
  numbered: 'flex flex-col gap-3 pl-6 [&>li]:list-outside [&>li]:list-decimal [&>li]:marker:text-[#4b4f54]',
  link: 'underline decoration-[rgb(31_33_36/0.35)] underline-offset-4 hover:decoration-current',
};
