'use client';

import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { landingCopy } from '@/content/landing';
import { gsap } from 'gsap';
import { cn } from '@/lib/cn';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import {
  closedParams,
  dockCutParams,
  MORPH_WIDTH,
  NAV_MORPH_DURATION,
  NECK_LAG,
  morphPath,
  navMorphEase,
  thinNeckParams,
  type MorphParams,
} from '@/lib/nav/menuMorph';
import { BACK_FADE_IN, CLOSE_LEAD, reveal } from '@/components/Nav/navMorphDom';

/**
 * The reader's back dock, wider: Sign in (96) + neck + Sign up (104), with
 * the same 88px between the facing cap centres, so the neck is the dock's
 * own. The shape is drawn by the same morph (morphPath) and moves with the
 * same tweens, so Sign in melts into Sign up exactly as the back arrow's
 * lobe melts into the burger.
 */
const SIGN_IN_W = 96;
const SIGN_UP_W = 104;
const WIDTH = 232;
const DOCK = closedParams(true);
/** The dock's lobes are 4px further right (back lobe 100) and the right one 48px narrower (56). */
const SHOWN: MorphParams = {
  ...DOCK,
  topW: WIDTH,
  tabW: WIDTH,
  botW: WIDTH,
  themeW: DOCK.themeW - 4,
  closeW: DOCK.closeW + (SIGN_UP_W - 56),
};
const HIDDEN: MorphParams = {
  ...closedParams(false),
  topW: SIGN_UP_W,
  tabW: SIGN_UP_W,
  botW: SIGN_UP_W,
  closeW: SIGN_UP_W,
};
const CUT = ['themeW', 'gapH', 'waistH', 'slant', 'notchR'] as const;
/** Hover and press make the cuts shallower, so the neck thickens. */
const PULL_HOVER = 0.22;
const PULL_PRESS = 0.45;

const pathOf = (p: MorphParams) => morphPath(p, 0, WIDTH - MORPH_WIDTH);
const settled = (p: MorphParams) => Math.abs(p.botW - WIDTH) < 2 && Math.abs(p.themeW - SHOWN.themeW) < 2;

/**
 * The landing page's Sign in + Sign up as one milky glass dock. Hover and
 * press thicken the neck; with `signInHidden` (scrolling down) Sign in fades
 * and its lobe melts into Sign up, and grows back out of it.
 */
export function LandingAuthDock({
  onSignIn,
  onSignUp,
  signInHidden = false,
}: {
  onSignIn: () => void;
  onSignUp: () => void;
  signInHidden?: boolean;
}) {
  const reducedMotion = usePrefersReducedMotion();
  const params = useRef<MorphParams>({ ...SHOWN });
  const glassRef = useRef<HTMLDivElement | null>(null);
  const signInRef = useRef<HTMLButtonElement | null>(null);
  const hovering = useRef(false);
  const live = useRef({ show: !signInHidden, animate: !reducedMotion });
  useLayoutEffect(() => {
    live.current = { show: !signInHidden, animate: !reducedMotion };
  });

  const draw = useCallback(() => {
    const p = params.current;
    if (glassRef.current) glassRef.current.style.clipPath = `path('${pathOf(p)}')`;
    const { show, animate } = live.current;
    reveal(signInRef.current, show && settled(p), animate, 0, BACK_FADE_IN);
  }, []);
  useLayoutEffect(() => {
    draw();
  });

  // Melt and grow: the back dock's timeline (see MorphingBackDock).
  const was = useRef(!signInHidden);
  useEffect(() => {
    const show = !signInHidden;
    if (was.current === show) return;
    was.current = show;
    const target = show ? SHOWN : HIDDEN;
    const duration = reducedMotion ? 0 : NAV_MORPH_DURATION;
    const lead = duration > 0 && !show ? CLOSE_LEAD : 0;
    // A lobe growing out of Sign up starts with a thin neck, which thickens
    // to the dock's waist once the lobe has mostly arrived.
    if (show) Object.assign(params.current, thinNeckParams());
    const keys = (Object.keys(target) as (keyof MorphParams)[]).filter((key) =>
      show ? key !== 'gapH' && key !== 'waistH' : !(CUT as readonly string[]).includes(key),
    );
    gsap.killTweensOf(params.current);
    const tl = gsap.timeline({ onUpdate: draw, onComplete: draw });
    tl.to(
      params.current,
      { ...Object.fromEntries(keys.map((key) => [key, target[key]])), duration, ease: navMorphEase },
      lead,
    );
    if (show) {
      tl.to(
        params.current,
        {
          gapH: target.gapH,
          waistH: target.waistH,
          duration: duration * NECK_LAG.duration,
          ease: navMorphEase,
        },
        lead + duration * NECK_LAG.delay,
      );
    }
    // A melting lobe keeps the neck's shape until it is gone.
    if (!show) tl.set(params.current, Object.fromEntries(CUT.map((key) => [key, target[key]])), lead + duration);
    return () => {
      tl.kill();
    };
  }, [signInHidden, reducedMotion, draw]);

  /** Neck depth for a pull of 0 (rest) to 1 (no cut). */
  const pull = useCallback(
    (amount: number, duration: number, ease = 'expo.out') => {
      if (!live.current.show || !settled(params.current)) return;
      const cut = dockCutParams();
      gsap.to(params.current, {
        gapH: cut.gapH * (1 - amount),
        waistH: cut.waistH * (1 - amount),
        duration: live.current.animate ? duration : 0,
        ease,
        overwrite: 'auto',
        onUpdate: draw,
      });
    },
    [draw],
  );

  /** Only a real hover pulls; a tap on a touch screen just presses. */
  const onPointerEnter = useCallback(
    (event: React.PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      hovering.current = true;
      pull(PULL_HOVER, 0.5);
    },
    [pull],
  );
  const onPointerLeave = useCallback(() => {
    hovering.current = false;
    pull(0, 0.6);
  }, [pull]);
  const onPointerDown = useCallback(() => pull(PULL_PRESS, 0.25), [pull]);
  const onPointerUp = useCallback(
    () => pull(hovering.current ? PULL_HOVER : 0, 0.9, 'elastic.out(1, 0.4)'),
    [pull],
  );
  const pointer = { onPointerEnter, onPointerLeave, onPointerDown, onPointerUp, onPointerCancel: onPointerLeave };

  const button =
    'pointer-events-auto absolute top-0 flex h-14 cursor-pointer items-center justify-center rounded-full text-[14px] whitespace-nowrap text-[#1f2124]';

  return (
    <div className="pointer-events-none relative h-14" style={{ width: WIDTH }}>
      <div
        ref={glassRef}
        aria-hidden
        className="absolute top-0 left-0 h-14 bg-[rgb(255_255_255/0.62)] backdrop-blur-[24px]"
        style={{ width: WIDTH, clipPath: `path('${pathOf(SHOWN)}')` }}
      />
      <button
        ref={signInRef}
        type="button"
        onClick={onSignIn}
        inert={signInHidden}
        aria-hidden={signInHidden ? true : undefined}
        className={cn(button, 'left-0')}
        style={{ width: SIGN_IN_W }}
        {...pointer}
      >
        {landingCopy.authDock.signIn}
      </button>
      <button
        type="button"
        onClick={onSignUp}
        className={cn(button, 'right-0')}
        style={{ width: SIGN_UP_W }}
        {...pointer}
      >
        {/* Sized inline: the pill must never shrink to its label (it did on iOS).
            text-[14px] again: the base layer sizes every span to --text-body, and
            this pill must match Sign in and the page's other buttons (h-10, px-5, 14px). */}
        <span
          className="flex shrink-0 items-center justify-center rounded-full bg-[#1f2124] text-[14px] text-[#fff]"
          style={{ width: SIGN_UP_W - 16, height: 40 }}
        >
          {landingCopy.authDock.signUp}
        </span>
      </button>
    </div>
  );
}
