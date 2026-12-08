'use client';

import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react';
import { landingCopy } from '@/content/landing';
import Link from 'next/link';
import { IconArrowLeft } from '@/components/icons/IconArrowLeft';
import { KomorebiLight } from '@/components/LandingPage/KomorebiLight';
import { LandingFooter } from '@/components/LandingPage/LandingFooter';
import { TIP_COPY, TipModal } from '@/components/LandingPage/TipModal';
import { FeedbackModal } from '@/components/LandingPage/FeedbackModal';
import { useLandingThemeColor } from '@/components/LandingPage/useLandingThemeColor';

const TipContext = createContext<() => void>(() => {});

/** The landing-style "Donate" button, for content blocks (About's support). */
export function LandingTipButton() {
  const openTip = useContext(TipContext);
  return (
    <button
      type="button"
      onClick={openTip}
      className="inline-flex h-11 cursor-pointer items-center rounded-full bg-[#1f2124] px-5 text-[14px] text-[#fff]"
    >
      {TIP_COPY.title}
    </button>
  );
}

/**
 * A text page (About, Terms, Privacy) in the landing's style, for signed-out
 * visitors: the light ground and moving light, serif headings, one reading
 * column, the landing's footer, and the tip and feedback modals.
 */
export function LandingContentShell({ title, meta, children }: { title: string; meta?: string; children: ReactNode }) {
  const [tipOpen, setTipOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  useLandingThemeColor();
  // Opens at the top, also when coming from the bottom of the landing.
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, []);

  return (
    <TipContext.Provider value={() => setTipOpen(true)}>
      <div data-landing className="relative isolate flex min-h-lvh flex-col bg-[#cdd1d5] text-[#1f2124]">
        <KomorebiLight />
        {/* Fixed top-left, mirroring the landing's Sign in / Sign up top-right. */}
        <Link
          href="/"
          aria-label={landingCopy.backToHome}
          className="fixed top-[max(16px,env(safe-area-inset-top))] left-[max(16px,env(safe-area-inset-left))] z-40 inline-flex h-11 w-16 shrink-0 items-center justify-center rounded-full border border-[rgb(255_255_255/0.6)] bg-[rgb(255_255_255/0.62)] text-[#1f2124] backdrop-blur-[24px] transition-colors hover:bg-[rgb(255_255_255/0.85)] tablet:top-[max(24px,env(safe-area-inset-top))] tablet:left-[max(32px,env(safe-area-inset-left))]"
        >
          {/* The icon has no size of its own: WebKit draws it 0 wide unless the box sets it. */}
          <span className="flex h-3.5 w-7 shrink-0 [&>svg]:size-full" aria-hidden="true">
            <IconArrowLeft />
          </span>
        </Link>
        <main className="mx-auto flex w-full max-w-[640px] flex-1 flex-col gap-5 px-4 pt-[calc(max(16px,env(safe-area-inset-top))+96px)] pb-32 text-[16px]/[1.6] text-[#33363a] tablet:pt-[calc(max(24px,env(safe-area-inset-top))+136px)]">
          <div className="mb-6 flex flex-col gap-3">
            <h1 className="font-headline text-[48px]/[1.05] font-normal tracking-[-0.01em] text-[#232323] tablet:text-[64px]/[1.05]">
              {title}
            </h1>
            {meta ? <p className="text-[14px] text-[#4b4f54]">{meta}</p> : null}
          </div>
          {children}
        </main>
        <div className="px-4 tablet:px-8">
          <LandingFooter onTip={() => setTipOpen(true)} onFeedback={() => setFeedbackOpen(true)} />
        </div>
        <TipModal open={tipOpen} onClose={() => setTipOpen(false)} />
        <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
      </div>
    </TipContext.Provider>
  );
}
