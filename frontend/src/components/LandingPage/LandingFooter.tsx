'use client';

import Link from 'next/link';
import { landingCopy } from '@/content/landing';
import { TIP_COPY } from './TipModal';

const footerLink = 'link-rise text-[13px] text-[#4b4f54]';

/**
 * The landing's footer, also under the landing-style Terms and Privacy. The
 * Donate link opens the tip modal where there is one (onTip), else /support;
 * Feedback opens the feedback modal.
 */
export function LandingFooter({ onTip, onFeedback }: { onTip?: () => void; onFeedback: () => void }) {
  return (
    <footer className="flex items-end justify-between gap-4 pb-[max(24px,env(safe-area-inset-bottom))] text-[13px] text-[#4b4f54]">
      {/* Phones: two columns with the same 6px line gap; from tablet up, rows. */}
      <div className="flex flex-col gap-1.5 tablet:flex-row tablet:gap-8">
        <p className="text-[13px]">{landingCopy.footer.name}</p>
        {/* Only the name is the link. */}
        <p className="text-[13px]">
          {landingCopy.footer.madeBy}{' '}
          <a href="https://driesbos.com" target="_blank" rel="noopener noreferrer" className={footerLink}>
            {landingCopy.footer.maker}
          </a>
        </p>
      </div>
      <nav aria-label={landingCopy.footer.navLabel} className="flex flex-col items-end gap-1.5 text-right tablet:flex-row tablet:gap-4">
        <Link href="/about" className={footerLink}>
          {landingCopy.footer.about}
        </Link>
        <button type="button" onClick={onFeedback} className={`${footerLink} cursor-pointer`}>
          {landingCopy.footer.feedback}
        </button>
        {/* Opens the tip modal where there is one; /support otherwise. */}
        <a
          href="/support"
          className={footerLink}
          onClick={(event) => {
            if (!onTip || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            onTip();
          }}
        >
          {TIP_COPY.link}
        </a>
        <Link href="/terms" className={footerLink}>
          {landingCopy.footer.terms}
        </Link>
        <Link href="/privacy" className={footerLink}>
          {landingCopy.footer.privacy}
        </Link>
      </nav>
    </footer>
  );
}
