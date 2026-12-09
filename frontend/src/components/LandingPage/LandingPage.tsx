'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { landingCopy } from '@/content/landing';
import { KomorebiLight } from './KomorebiLight';
import { LandingFeatures } from './LandingFeatures';
import { SignInModal, type AuthMode } from './SignInModal';
import { TipModal } from './TipModal';
import { FeedbackModal } from './FeedbackModal';
import { LandingFooter } from './LandingFooter';
import { useLandingThemeColor } from './useLandingThemeColor';
import { LandingAuthDock } from './LandingAuthDock';
import { useHideOnScroll } from '@/hooks/useHideOnScroll';
import { SunSpotsLogo } from './SunSpotsLogo';
import { LOGO_MORPH_DEFAULTS as SUN_SPOTS_DEFAULTS } from '@/lib/logoMorph/logoMorph';
import { SunSpotsTuner, loadSunSpotsSettings } from './SunSpotsTuner';


const pill = 'inline-flex h-10 cursor-pointer items-center rounded-full px-5 text-[14px] whitespace-nowrap';
const glassButton = `${pill} border border-[rgb(255_255_255/0.6)] bg-[rgb(255_255_255/0.62)] text-[#1f2124] backdrop-blur-[24px]`;
const darkButton = `${pill} bg-[#1f2124] text-[#fff]`;

/**
 * The last screen: fills the viewport, with the footer at its bottom. Once
 * more than half of it is in view and the reader stops scrolling down, the
 * page settles on it (never against the reader, never with reduced motion).
 */
function EndSection({
  onBegin,
  onTip,
  onFeedback,
}: {
  onBegin: () => void;
  onTip: () => void;
  onFeedback: () => void;
}) {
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
          {landingCopy.closing.title}
        </h2>
        <button type="button" className={darkButton} onClick={onBegin}>
          {landingCopy.closing.cta}
        </button>
      </div>
      <LandingFooter onTip={onTip} onFeedback={onFeedback} />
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
  const [tipOpen, setTipOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  // Logo intro tuning, dev builds only (button next to the hero's call to action).
  const devTools = process.env.NODE_ENV !== 'production';
  // Saved tuner values only change the intro, never the server markup, so reading them here is hydration-safe.
  const [logoSettings, setLogoSettings] = useState(() =>
    devTools && typeof window !== 'undefined' ? loadSunSpotsSettings() : SUN_SPOTS_DEFAULTS,
  );
  const [logoPlay, setLogoPlay] = useState(0);
  const [tunerOpen, setTunerOpen] = useState(false);

  const openModal = useCallback((mode: AuthMode) => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setModal({ open: true, mode });
  }, []);

  const closeModal = useCallback(() => {
    setModal((current) => ({ ...current, open: false }));
    opener.current?.focus();
    opener.current = null;
  }, []);

  // A feature page reads from the top: it always opens there, after sign-out,
  // a reload, or Back and Forward (also from the back/forward cache). The
  // browser's own restore is switched off only while this page shows.
  // Leaving it also goes back to the top: on sign-in the reader replaces this
  // page at the same URL (router.refresh), so Next.js keeps the scroll the
  // landing page had and the feed would open part-way down.
  useLayoutEffect(() => {
    const toTop = () => window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    toTop();
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) toTop();
    };
    window.addEventListener('pageshow', onPageShow);
    return () => {
      toTop();
      window.history.scrollRestoration = previous;
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);

  useLandingThemeColor();
  // Sign in melts into Sign up while scrolling down, like the reader's back arrow.
  const signInHidden = useHideOnScroll(!modal.open && !tipOpen && !feedbackOpen);

  const setMode = useCallback((mode: AuthMode) => setModal((current) => ({ ...current, mode })), []);

  // Links from other pages (like the 404's "Sign in") open the modal with /?mode=signin or signup.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    if (mode !== 'signin' && mode !== 'signup') return;
    window.history.replaceState(null, '', '/');
    // Reads the address bar (outside React) once on load.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    openModal(mode);
  }, [openModal]);

  return (
    <div data-landing className="relative isolate flex min-h-lvh flex-col bg-[#cdd1d5] text-[#232323]">
      <KomorebiLight />

      {/* Stays in the top-right corner while the page scrolls; under the modal (z-50). */}
      <header className="fixed top-[max(16px,env(safe-area-inset-top))] right-[max(16px,env(safe-area-inset-right))] z-40 flex tablet:top-[max(24px,env(safe-area-inset-top))] tablet:right-[max(32px,env(safe-area-inset-right))]">
        <LandingAuthDock
          onSignIn={() => openModal('signin')}
          onSignUp={() => openModal('signup')}
          signInHidden={signInHidden}
        />
      </header>

      <section className="mx-auto flex min-h-[90svh] pt-16 w-full max-w-[720px] flex-col items-center justify-center gap-8 px-4 pb-16 text-center">
        <SunSpotsLogo
          text={landingCopy.hero.title}
          settings={logoSettings}
          playKey={logoPlay}
          className="font-logo text-[clamp(80px,15vw,200px)]/[0.9] font-normal tracking-[-0.02em] text-[#232323]"
        />
        <p className="max-w-[520px] text-[18px]/[1.45] text-[#4b4f54] tablet:text-[20px]/[1.45]">
          {landingCopy.hero.lead}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button type="button" className={glassButton} onClick={() => openModal('signup')}>
            {landingCopy.hero.cta}
          </button>
          {devTools && (
            <button type="button" className={glassButton} onClick={() => setTunerOpen((open) => !open)}>
              Dev tool
            </button>
          )}
        </div>
      </section>
      {devTools && tunerOpen && (
        <SunSpotsTuner
          settings={logoSettings}
          onChange={(next) => {
            setLogoSettings(next);
            setLogoPlay((n) => n + 1);
          }}
          onReplay={() => setLogoPlay((n) => n + 1)}
          onClose={() => setTunerOpen(false)}
        />
      )}

      <div className="px-4 py-16">
        <LandingFeatures />
      </div>

      <EndSection
        onBegin={() => openModal('signup')}
        onTip={() => setTipOpen(true)}
        onFeedback={() => setFeedbackOpen(true)}
      />

      <SignInModal
        open={modal.open}
        mode={modal.mode}
        onModeChange={setMode}
        onOpen={openModal}
        onClose={closeModal}
      />
      <TipModal open={tipOpen} onClose={() => setTipOpen(false)} />
      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </div>
  );
}
