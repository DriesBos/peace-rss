'use client';

import { useCallback, useLayoutEffect, useRef } from 'react';
import { navCopy } from '@/content/nav';
import { gsap } from 'gsap';
import { useGSAP } from '@gsap/react';
import { cn } from '@/lib/cn';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { useNavTop } from '@/hooks/useNavPlacement';
import { rotatePath180 } from '@/lib/nav/shapePath';
import { IconWrapper } from '@/components/icons/IconWrapper/IconWrapper';
import { IconArrowLeft } from '@/components/icons/IconArrowLeft';
import {
  closedParams,
  DOCK_WIDTH,
  MORPH_ROW,
  MORPH_WIDTH,
  NAV_MORPH_DURATION,
  NECK_LAG,
  morphPath,
  navMorphEase,
  thinNeckParams,
  type MorphParams,
} from '@/lib/nav/menuMorph';
import { GlassShape, iconButtonClass, MenuToggleIcon, pillClass } from './navUi';
import {
  CIRCLE_PATH,
  BACK_FADE_IN,
  CLOSE_LEAD,
  DOCK_POSITION_CLASS,
  DOCK_BACK_PATH,
  setStyle,
  dockSettled,
  reveal,
} from './navMorphDom';


gsap.registerPlugin(useGSAP);

export type NavDockBack = { label: string; onBack: () => void };

/**
 * Collapsed dock: burger alone, or back arrow + neck + burger. With
 * `backHidden` the back lobe melts into the burger circle (and grows out
 * again), with the same morph as the menu's dock.
 */
export function NavDock({
  back,
  backHidden = false,
  onOpen,
}: {
  back: NavDockBack | null;
  backHidden?: boolean;
  onOpen: () => void;
}) {
  return (
    <nav aria-label="Main" className={DOCK_POSITION_CLASS}>
      {back ? (
        <MorphingBackDock back={back} hidden={backHidden} onOpen={onOpen} />
      ) : (
        <div className="relative size-14">
          <GlassShape d={CIRCLE_PATH} width={56} height={56} className="top-0 left-0" />
          <button
            type="button"
            onClick={onOpen}
            aria-label={navCopy.menu.openMenu}
            aria-expanded={false}
            className={cn(iconButtonClass, 'absolute top-2 left-2')}
          >
            <IconWrapper>
              <MenuToggleIcon open={false} />
            </IconWrapper>
          </button>
        </div>
      )}
    </nav>
  );
}

/** The back dock, morphing to the burger circle while the back lobe is hidden. */
export function MorphingBackDock({
  back,
  hidden,
  onOpen,
}: {
  back: NavDockBack;
  hidden: boolean;
  onOpen: () => void;
}) {
  const showBack = !hidden;
  const reducedMotion = usePrefersReducedMotion();
  const top = useNavTop();
  const params = useRef<MorphParams>(closedParams(showBack));
  const was = useRef(showBack);
  const glassRef = useRef<HTMLDivElement | null>(null);
  const backRef = useRef<HTMLButtonElement | null>(null);
  const live = useRef({ showBack, animate: !reducedMotion, top });
  useLayoutEffect(() => {
    live.current = { showBack, animate: !reducedMotion, top };
  });
  const draw = useCallback(() => {
    const p = params.current;
    const { showBack: show, animate, top: atTop } = live.current;
    const d = morphPath(p, 0, DOCK_WIDTH - MORPH_WIDTH);
    // Top-left: turned 180°, burger on the left and the back lobe right of it.
    setStyle(
      glassRef.current,
      'clipPath',
      `path('${atTop ? rotatePath180(d, DOCK_WIDTH, MORPH_ROW) : d}')`,
    );
    reveal(backRef.current, show && dockSettled(p), animate, 0, BACK_FADE_IN);
  }, []);
  useLayoutEffect(() => {
    draw();
  });

  useGSAP(
    () => {
      if (was.current === showBack) return;
      was.current = showBack;
      const target = closedParams(showBack);
      const duration = reducedMotion ? 0 : NAV_MORPH_DURATION;
      // Hiding: the arrow fades out first, then the lobe melts away.
      const lead = duration > 0 && !showBack ? CLOSE_LEAD : 0;
      const cut = ['themeW', 'gapH', 'waistH', 'slant', 'notchR'] as const;
      // A lobe growing out of the circle starts with a thin neck, which
      // thickens to the dock's waist once the lobe has mostly arrived.
      if (showBack) Object.assign(params.current, thinNeckParams());
      const neck = ['gapH', 'waistH'] as const;
      const keys = (Object.keys(target) as (keyof MorphParams)[]).filter((key) =>
        showBack
          ? !(neck as readonly string[]).includes(key)
          : !(cut as readonly string[]).includes(key),
      );
      const tl = gsap.timeline({ onUpdate: draw, onComplete: draw });
      tl.to(
        params.current,
        {
          ...Object.fromEntries(keys.map((key) => [key, target[key]])),
          duration,
          ease: navMorphEase,
        },
        lead,
      );
      if (showBack) {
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
      if (!showBack) {
        tl.set(
          params.current,
          Object.fromEntries(cut.map((key) => [key, target[key]])),
          lead + duration,
        );
      }
      return () => {
        tl.kill();
      };
    },
    { dependencies: [showBack, reducedMotion] },
  );

  return (
    <div className="pointer-events-none relative h-14 w-[188px]">
      <div
        ref={glassRef}
        aria-hidden
        className="pointer-events-none absolute top-0 left-0 h-14 w-[188px] bg-(--nav-glass) backdrop-blur-(--nav-blur)"
        style={{ clipPath: `path('${DOCK_BACK_PATH}')` }}
      />
      <button
        ref={backRef}
        type="button"
        onClick={back.onBack}
        aria-label={back.label}
        aria-hidden={hidden ? true : undefined}
        inert={hidden}
        className={cn(
          pillClass,
          'pointer-events-auto absolute top-2 left-2 w-[84px] justify-center px-0 nav-top:right-2 nav-top:left-auto',
        )}
      >
        <IconWrapper variant="wide" className="w-14">
          <IconArrowLeft />
        </IconWrapper>
      </button>
      <button
        type="button"
        onClick={onOpen}
        aria-label={navCopy.menu.openMenu}
        aria-expanded={false}
        className={cn(
          iconButtonClass,
          'pointer-events-auto absolute top-2 right-2 nav-top:right-auto nav-top:left-2',
        )}
      >
        <IconWrapper>
          <MenuToggleIcon open={false} />
        </IconWrapper>
      </button>
    </div>
  );
}

