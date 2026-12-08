'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { landingCopy } from '@/content/landing';

type LandingModalProps = {
  open: boolean;
  onClose: () => void;
  /** The heading, set in the landing's serif. */
  title: ReactNode;
  children: ReactNode;
  /** Focus this element when the modal opens (else the dialog itself). */
  initialFocus?: React.RefObject<HTMLElement | null>;
};

const TITLE_ID = 'landing-modal-title';

/**
 * The glass card the landing's modals share (sign in, support): a light veil
 * that closes it on click, Escape to close, Tab kept inside, page scroll
 * locked, and focus returned to what opened it.
 */
export function LandingModal({ open, onClose, title, children, initialFocus }: LandingModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  // Latest onClose without re-running the open effect (it would refocus).
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    (initialFocus?.current ?? dialogRef.current)?.focus();
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), a[href], iframe',
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      root.style.overflow = previousOverflow;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open, initialFocus]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Scrim: a light veil; clicking it closes the modal. */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-[rgb(205_209_213/0.35)] motion-safe:transition-opacity motion-safe:duration-300 motion-safe:starting:opacity-0"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={TITLE_ID}
        tabIndex={-1}
        className={[
          'relative flex w-[min(420px,calc(100vw-32px))] flex-col gap-6 rounded-[32px] p-6 text-[#1f2124] outline-none tablet:p-8',
          'border border-[rgb(255_255_255/0.6)] bg-[rgb(255_255_255/0.7)] backdrop-blur-[30px]',
          'motion-safe:transition-[opacity,translate] motion-safe:duration-300 motion-safe:ease-out',
          'motion-safe:starting:translate-y-2 motion-safe:starting:opacity-0',
        ].join(' ')}
      >
        {/* 32px from the title to the content (gap-6 + mb-2). */}
        <div className="mb-2 flex items-start justify-between gap-4">
          <h2 id={TITLE_ID} className="font-headline text-[36px]/[1.05] font-normal tracking-[-0.01em]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={landingCopy.modal.close}
            className="-my-2 -mr-4 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#4b4f54] transition-colors hover:text-[#1f2124]"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
