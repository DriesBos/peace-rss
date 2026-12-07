'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { KomorebiLight } from './KomorebiLight';
import { LandingFeatures } from './LandingFeatures';
import { SignInModal, type AuthMode } from './SignInModal';

const pill = 'inline-flex h-10 cursor-pointer items-center rounded-full px-5 text-[14px] whitespace-nowrap';
const glassButton = `${pill} border border-[rgb(255_255_255/0.6)] bg-[rgb(255_255_255/0.62)] text-[#1f2124] backdrop-blur-[24px]`;
const darkButton = `${pill} bg-[#1f2124] text-[#fff]`;

const footerLink = 'link-rise text-[13px] text-[#4b4f54]';

/**
 * The last screen: fills the viewport, with the footer at its bottom. Once
 * more than half of it is in view and the reader stops scrolling down, the
 * page settles on it (never against the reader, never with reduced motion).
 */
function EndSection({ onBegin }: { onBegin: () => void }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const section = ref.current;
    if (!section) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let ratio = 0;
    let lastY = window.scrollY;
    let goingDown = false;
    let timer = 0;

    const observer = new IntersectionObserver(
      ([entry]) => {
        ratio = entry?.intersectionRatio ?? 0;
      },
      { threshold: [0, 0.25, 0.5, 0.75, 1] },
    );
    observer.observe(section);

    const settle = () => {
      const bottom = document.documentElement.scrollHeight - window.innerHeight;
      const gap = bottom - window.scrollY;
      if (!goingDown || reduced.matches || ratio < 0.5 || gap < 2) return;
      window.scrollTo({ top: bottom, behavior: 'smooth' });
    };
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - lastY) > 1) goingDown = y > lastY;
      lastY = y;
      window.clearTimeout(timer);
      timer = window.setTimeout(settle, 140);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  return (
    <section ref={ref} className="flex min-h-svh flex-col px-4 tablet:px-8">
      <div className="flex flex-1 flex-col items-center justify-center gap-8 text-center">
        <h2 className="font-headline text-[40px]/[1.05] font-normal tracking-[-0.01em] text-[#232323] tablet:text-[52px]/[1.05]">
          Enjoy reading in light.
        </h2>
        <button type="button" className={darkButton} onClick={onBegin}>
          Begin reading
        </button>
      </div>
      <footer className="flex items-end justify-between gap-4 pb-[max(24px,env(safe-area-inset-bottom))] text-[13px] text-[#4b4f54]">
        <div className="flex flex-wrap gap-x-8 gap-y-1">
          <p className="text-[13px]">Komorebi Reader</p>
          <a href="https://driesbos.com" target="_blank" rel="noopener noreferrer" className={footerLink}>
            Made by Dries Bos
          </a>
        </div>
        <nav aria-label="More" className="flex gap-4">
          <Link href="/about" className={footerLink}>
            About
          </Link>
          <Link href="/tips" className={footerLink}>
            Tips
          </Link>
          <Link href="/support" className={footerLink}>
            Support
          </Link>
        </nav>
      </footer>
    </section>
  );
}

/**
 * The signed-out home page: what Komorebi is, over moving light through
 * leaves, with sign up and sign in in a modal. Both open the same email-link
 * flow (see SignInModal), which also handles a sign-in link landing here.
 */
export function LandingPage() {
  const [modal, setModal] = useState<{ open: boolean; mode: AuthMode }>({ open: false, mode: 'signup' });
  const opener = useRef<HTMLElement | null>(null);

  const openModal = useCallback((mode: AuthMode) => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setModal({ open: true, mode });
  }, []);

  const closeModal = useCallback(() => {
    setModal((current) => ({ ...current, open: false }));
    opener.current?.focus();
    opener.current = null;
  }, []);

  const setMode = useCallback((mode: AuthMode) => setModal((current) => ({ ...current, mode })), []);

  return (
    <div className="relative isolate flex min-h-lvh flex-col bg-[#cdd1d5] text-[#232323]">
      <KomorebiLight />

      {/* Stays in the top-right corner while the page scrolls; under the modal (z-50). */}
      <header className="fixed top-[max(16px,env(safe-area-inset-top))] right-[max(16px,env(safe-area-inset-right))] z-40 flex gap-2 tablet:top-[max(24px,env(safe-area-inset-top))] tablet:right-[max(32px,env(safe-area-inset-right))]">
        <button type="button" className={glassButton} onClick={() => openModal('signin')}>
          Sign in
        </button>
        <button type="button" className={darkButton} onClick={() => openModal('signup')}>
          Sign up
        </button>
      </header>

      <section className="mx-auto flex min-h-[90svh] pt-16 w-full max-w-[720px] flex-col items-center justify-center gap-8 px-4 pb-16 text-center">
        <h1 className="font-logo text-[clamp(80px,15vw,200px)]/[0.9] font-normal tracking-[-0.02em] text-[#232323]">
          Komorebi
        </h1>
        <p className="max-w-[520px] text-[18px]/[1.45] text-[#4b4f54] tablet:text-[20px]/[1.45]">
          A calm reader for the blogs, newsletters, podcasts and channels you chose. No algorithm, just light
          through the leaves.
        </p>
        <button type="button" className={glassButton} onClick={() => openModal('signup')}>
          Begin reading
        </button>
      </section>

      <div className="px-4 py-16">
        <LandingFeatures />
      </div>

      <EndSection onBegin={() => openModal('signup')} />

      <SignInModal
        open={modal.open}
        mode={modal.mode}
        onModeChange={setMode}
        onOpen={openModal}
        onClose={closeModal}
      />
    </div>
  );
}
