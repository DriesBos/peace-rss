'use client';

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { gsap } from 'gsap';
import { useGSAP } from '@gsap/react';
import { createPortal } from 'react-dom';
import { useTheme } from 'next-themes';
import { toast } from 'sonner';
import { cn } from '@/lib/cn';
import { useKeydown } from '@/hooks/useKeydown';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { IconWrapper } from '@/components/icons/IconWrapper/IconWrapper';
import { IconClose } from '@/components/icons/IconClose';
import { IconSearch } from '@/components/icons/IconSearch';
import { IconArrowLeft } from '@/components/icons/IconArrowLeft';
import {
  DEFAULT_THEME,
  getEffectiveTheme,
  isThemeOption,
  THEME_LABELS,
  THEME_OPTIONS,
  type ThemeOption,
} from '@/lib/theme';
import { NOTIFICATION_COPY } from '@/lib/notificationCopy';
import {
  closedParams,
  DOCK_BACK_WIDTH,
  DOCK_WIDTH,
  dockCutParams,
  MORPH_ITEM,
  MORPH_PAD,
  MORPH_ROW,
  MORPH_TAB_WIDTH,
  MORPH_TOP_BASE,
  MORPH_WIDTH,
  morphHeight,
  NAV_MORPH_DURATION,
  morphPath,
  openParams,
  type MorphParams,
} from '@/lib/nav/menuMorph';
import type { Entry } from '@/app/_lib/types';
import {
  GlassShape,
  IconCog,
  IconTheme,
  iconButtonClass,
  LabelCount,
  MenuToggleIcon,
  Note,
  pillClass,
} from './navUi';
import { NavTagsPanel, type NavTagsPanelProps } from './NavTagsPanel';
import { NavSettingsPanel, type NavSettingsPanelProps } from './NavSettingsPanel';
import { NavInfoPanel } from './NavInfoPanel';
import { NavAddFeedPanel, type NavAddFeedPanelProps } from './NavAddFeedPanel';
import { NavEditPanel, type NavEditPanelProps } from './NavEditPanel';
import { GridOverlay } from './GridOverlay';

/** What the nav shows: collapsed dock, open menu, or a pushed Add/Edit panel. */
export type NavMode = 'closed' | 'menu' | 'add' | 'edit';
type Tab = 'tags' | 'info' | 'settings';
type PanelKind = Tab | 'search' | 'add' | 'edit';

gsap.registerPlugin(useGSAP);

// Grid (40px modules, 4px gutter, 8px padding) lives in lib/nav/menuMorph.ts.
const THEME_TOAST_DEBOUNCE_MS = 350;
const CIRCLE_PATH = 'M 28 0 A 28 28 0 1 1 28 56 A 28 28 0 1 1 28 0 Z';
/** Room around the shadow layer so its blur is not cropped. */
const SHADOW_PAD = 48;
const DOCK_POSITION_CLASS =
  'fixed right-[calc(env(safe-area-inset-right)+12px)] bottom-[calc(env(safe-area-inset-bottom)+12px)] z-(--z-nav)';

export type NavMenuProps = {
  mode: NavMode;
  onOpen: () => void;
  onClose: () => void;
  /** Collapsed dock shows a back arrow on the left when this is set. */
  back: { label: string; onBack: () => void } | null;

  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  onClearSearch: () => void;
  searchMode: boolean;
  searchResults: Entry[];
  searchTotal: number;
  onOpenSearchResult: (entryId: number) => void;

  tagsPanel: Omit<NavTagsPanelProps, 'onAfterNavigate'>;
  settingsPanel: NavSettingsPanelProps;
  addPanel: Omit<NavAddFeedPanelProps, 'onBack'>;
  onCloseAdd: () => void;
  editPanel: Omit<NavEditPanelProps, 'onBack'>;
  onCloseEdit: () => void;
};

export function NavMenu({
  mode,
  onOpen,
  onClose,
  back,
  searchQuery,
  onSearchQueryChange,
  onClearSearch,
  searchMode,
  searchResults,
  searchTotal,
  onOpenSearchResult,
  tagsPanel,
  settingsPanel,
  addPanel,
  onCloseAdd,
  editPanel,
  onCloseEdit,
}: NavMenuProps) {
  const isOpen = mode !== 'closed';
  const hasBack = back !== null;
  // The back button stays mounted (faded, inert) while its lobe melts away.
  const [backLabel, setBackLabel] = useState(back?.label ?? null);
  if (back && back.label !== backLabel) setBackLabel(back.label);
  const shownBackLabel = back?.label ?? backLabel;
  // Rendered into <body> so the pull-to-refresh transform on the page
  // doesn't turn `position: fixed` into page-relative positioning.
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  useEffect(() => setPortalTarget(document.body), []);
  const [tab, setTab] = useState<Tab | null>(null);
  const isSearching = searchQuery.trim().length > 0;
  const activeTab: Tab | null = isSearching
    ? null
    : mode === 'add' || mode === 'edit'
      ? 'tags'
      : tab;

  // Everything resets when the menu collapses.
  useEffect(() => {
    if (!isOpen) setTab(null);
  }, [isOpen]);

  // Typing in search closes the open tab; results take its place.
  useEffect(() => {
    if (isSearching) setTab(null);
  }, [isSearching]);

  useKeydown(
    (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
    },
    {
      enabled: isOpen,
      target: typeof document !== 'undefined' ? document : null,
    },
  );

  const toggleTab = useCallback(
    (next: Tab) => {
      if (mode === 'add') onCloseAdd();
      if (mode === 'edit') onCloseEdit();
      if (isSearching) onClearSearch();
      setTab((current) => (current === next ? null : next));
    },
    [isSearching, mode, onClearSearch, onCloseAdd, onCloseEdit],
  );

  // Theme: the round button cycles through the themes, skipping any step that
  // would look the same (e.g. System while the system is light -> Light).
  const { theme, resolvedTheme, setTheme } = useTheme();
  const themeToastRef = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (themeToastRef.current !== null) {
        window.clearTimeout(themeToastRef.current);
      }
    },
    [],
  );
  const cycleTheme = useCallback(() => {
    const current =
      typeof theme === 'string' && isThemeOption(theme) ? theme : DEFAULT_THEME;
    const currentLook = getEffectiveTheme(current, resolvedTheme);
    let index = THEME_OPTIONS.indexOf(current);
    let next: ThemeOption = current;
    for (let step = 0; step < THEME_OPTIONS.length - 1; step += 1) {
      index = (index + 1) % THEME_OPTIONS.length;
      next = THEME_OPTIONS[index];
      if (getEffectiveTheme(next, resolvedTheme) !== currentLook) break;
    }
    setTheme(next);
    if (themeToastRef.current !== null) {
      window.clearTimeout(themeToastRef.current);
    }
    themeToastRef.current = window.setTimeout(() => {
      toast(NOTIFICATION_COPY.app.themeChanged(THEME_LABELS[next]));
      themeToastRef.current = null;
    }, THEME_TOAST_DEBOUNCE_MS);
  }, [resolvedTheme, setTheme, theme]);

  // Panel content: search results, a pushed Add/Edit panel, or the active tab.
  const hasPanel = isOpen && (isSearching || activeTab !== null);
  const panelKind: PanelKind | null = !hasPanel
    ? null
    : isSearching
      ? 'search'
      : mode === 'add' || mode === 'edit'
        ? mode
        : activeTab;
  // Keep the last panel's content on screen while the glass closes over it.
  const [lastPanelKind, setLastPanelKind] = useState<PanelKind | null>(null);
  if (panelKind !== null && panelKind !== lastPanelKind) {
    setLastPanelKind(panelKind);
  }
  const shownPanel = panelKind ?? lastPanelKind;

  // The open menu stays mounted until the close animation ends.
  const [rendered, setRendered] = useState(isOpen);
  if (isOpen && !rendered) setRendered(true);

  // Measure the panel content; the glass and the clipping wrapper tween to it.
  const panelContentRef = useRef<HTMLDivElement | null>(null);
  const [panelHeight, setPanelHeight] = useState(0);
  // The same height for draw(), which runs outside React renders.
  const panelHeightRef = useRef(0);
  const panelBoxRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const node = panelContentRef.current;
    if (!node) return;
    const update = () => {
      panelHeightRef.current = node.offsetHeight;
      setPanelHeight(node.offsetHeight);
    };
    // Measure before paint whenever the panel's content changes, so the
    // glass never starts from a stale height.
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [shownPanel, portalTarget, rendered]);
  // The measured node includes its 8px top gap (pt-2); openParams adds that
  // gap itself, so pass the panel alone. Counting it twice left 16px between
  // the panel and the tab row, with the tab bridge covering only 8.
  const panelTarget = hasPanel ? Math.max(0, panelHeight - MORPH_PAD) : 0;

  // Bottom fade on the panel while it can scroll further.
  const panelScrollRef = useRef<HTMLDivElement | null>(null);
  const [panelFade, setPanelFade] = useState({ top: false, bottom: false });
  const updatePanelFade = useCallback(() => {
    const node = panelScrollRef.current;
    const top = !!node && node.scrollTop > 1;
    const bottom =
      !!node && node.scrollHeight - node.scrollTop - node.clientHeight > 1;
    setPanelFade((current) =>
      current.top === top && current.bottom === bottom ? current : { top, bottom },
    );
  }, []);
  useLayoutEffect(() => {
    const node = panelScrollRef.current;
    if (!node) {
      setPanelFade({ top: false, bottom: false });
      return;
    }
    updatePanelFade();
    const observer = new ResizeObserver(updatePanelFade);
    observer.observe(node);
    for (const child of Array.from(node.children)) observer.observe(child);
    return () => observer.disconnect();
  }, [shownPanel, portalTarget, rendered, updatePanelFade]);

  // --- Morph -------------------------------------------------------------
  // One glass outline (menuMorph.ts) whose band sizes GSAP tweens. Every
  // frame redraws the clip-path, shadow and hairline from the same path, and
  // sets the panel wrapper height, item opacity and the burger/× rotation.
  const params = useRef<MorphParams>(
    isOpen ? openParams(0) : closedParams(hasBack),
  );
  const timeline = useRef<gsap.core.Timeline | null>(null);
  const wasOpen = useRef(isOpen);
  const wasBack = useRef(hasBack);
  const backRef = useRef<HTMLButtonElement | null>(null);
  // The back arrow follows its lobe only while there's a back button (or
  // its lobe is melting away), not while the theme segment shrinks.
  const backLobe = useRef(hasBack);
  const glassRef = useRef<HTMLDivElement | null>(null);
  const shadowSvgRef = useRef<SVGSVGElement | null>(null);
  const shadowPathRef = useRef<SVGPathElement | null>(null);
  const shadowMaskRef = useRef<SVGPathElement | null>(null);
  const hairSvgRef = useRef<SVGSVGElement | null>(null);
  const hairPathRef = useRef<SVGPathElement | null>(null);
  const panelWrapRef = useRef<HTMLDivElement | null>(null);
  const searchRowRef = useRef<HTMLDivElement | null>(null);
  const tabsRowRef = useRef<HTMLDivElement | null>(null);
  const themeRef = useRef<HTMLDivElement | null>(null);
  const burgerTopRef = useRef<HTMLSpanElement | null>(null);
  const burgerBottomRef = useRef<HTMLSpanElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const shadowId = `nav-shadow-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  // While a tween runs, the glass and its layers keep one fixed height (the
  // taller of start and end) and only their path changes: no layout and no
  // resized backdrop-blur surface every frame. 0 = follow the shape.
  const frameHeight = useRef(0);
  // The masked, blurred shadow is the costliest layer to repaint, so it is
  // only drawn at rest and fades back in once the outline settles.
  const isMoving = useRef(false);
  // Height the panel wrapper keeps while the top band moves (0 = follow it).
  const panelFrame = useRef(0);

  const draw = useCallback(() => {
    const p = params.current;
    const h = Math.max(0, morphHeight(p));
    const box = Math.max(h, frameHeight.current);
    const d = morphPath(p);
    const glass = glassRef.current;
    setStyle(glass, 'height', `${box}px`);
    setStyle(glass, 'clipPath', `path('${box > h ? morphPath(p, box - h) : d}')`);
    const hair = hairSvgRef.current;
    setAttr(hair, 'height', String(box));
    setAttr(hair, 'viewBox', `0 ${h - box} ${MORPH_WIDTH} ${box}`);
    setAttr(hairPathRef.current, 'd', d);
    if (!isMoving.current) {
      const shadow = shadowSvgRef.current;
      setAttr(shadow, 'height', String(h + 2 * SHADOW_PAD));
      setAttr(
        shadow,
        'viewBox',
        `${-SHADOW_PAD} ${-SHADOW_PAD} ${MORPH_WIDTH + 2 * SHADOW_PAD} ${h + 2 * SHADOW_PAD}`,
      );
      setAttr(shadowPathRef.current, 'd', d);
      setAttr(shadowMaskRef.current, 'd', d);
    }

    // The panel shows as much as the top band has room for. While the band
    // moves, the wrapper keeps one height (no layout per frame): its top is
    // clipped off, and the panel content and search row are moved down by
    // the same amount with transforms.
    const visible = Math.max(0, p.topH - MORPH_TOP_BASE);
    const wrapHeight = Math.max(visible, panelFrame.current);
    const hidden = snapPx(wrapHeight - visible);
    setStyle(panelWrapRef.current, 'height', `${wrapHeight}px`);
    setStyle(panelWrapRef.current, 'clipPath', hidden > 0 ? `inset(${hidden}px 0 0 0)` : '');
    const shift = hidden > 0 ? `translateY(${hidden}px)` : '';
    setStyle(panelContentRef.current, 'transform', shift);
    setStyle(searchRowRef.current, 'transform', shift);
    // The panel card shows only its top part while it grows or shrinks. Cut
    // it with its own rounded corners, not a straight edge, so its bottom
    // corners stay round all the way up to the search row.
    const card = panelBoxRef.current;
    if (card) {
      const cardHeight = Math.max(0, panelHeightRef.current - MORPH_PAD);
      const cut = snapPx(cardHeight - clamp(visible - MORPH_PAD, 0, cardHeight));
      setStyle(
        card,
        'clipPath',
        cut > 0.5 ? `inset(0 0 ${cut}px 0 round ${card.dataset.radius ?? '20px'})` : '',
      );
    }

    // Items fade in as the glass covers their row.
    const widthCover = (w: number, full: number) =>
      clamp01((w - MORPH_ROW) / (full - MORPH_ROW));
    const reveal = (cover: number) => clamp01((cover - 0.5) / 0.5);
    setFade(
      searchRowRef.current,
      reveal(Math.min(clamp01(p.topH / MORPH_TOP_BASE), widthCover(p.topW, MORPH_WIDTH))),
    );
    setFade(
      panelWrapRef.current,
      reveal(widthCover(p.topW, MORPH_WIDTH)),
    );
    setFade(
      tabsRowRef.current,
      reveal(Math.min(clamp01(p.tabH / MORPH_ITEM), widthCover(p.tabW, MORPH_TAB_WIDTH))),
    );
    // How far the bottom band is from its collapsed height to the open one.
    const openness = clamp01((p.botH - MORPH_ROW) / MORPH_PAD);
    setFade(
      themeRef.current,
      reveal(
        Math.min(openness, clamp01(p.gapH / MORPH_ROW), widthCover(p.botW, MORPH_WIDTH)),
      ),
    );
    // The back arrow shows while its lobe is there and the band is dock-sized.
    const dockLobe = DOCK_BACK_WIDTH - MORPH_ROW / 2;
    setFade(
      backRef.current,
      reveal(
        Math.min(
          backLobe.current ? 1 : 0,
          clamp01(p.themeW / dockLobe),
          clamp01((MORPH_WIDTH - p.botW) / (MORPH_WIDTH - DOCK_WIDTH)),
        ),
      ),
    );

    // Burger turns into × as the menu opens.
    const t = openness;
    setStyle(
      burgerTopRef.current,
      'transform',
      `translateY(${-2.5 * (1 - t)}px) rotate(${45 * t}deg) scaleX(${1 + 0.24 * t})`,
    );
    setStyle(
      burgerBottomRef.current,
      'transform',
      `translateY(${2.5 * (1 - t)}px) rotate(${-45 * t}deg) scaleX(${1 + 0.24 * t})`,
    );
  }, []);

  // Redraw after every render, so new elements start at the current frame.
  useLayoutEffect(() => {
    draw();
  });

  useGSAP(
    () => {
      const opening = isOpen && !wasOpen.current;
      const closing = !isOpen && wasOpen.current;
      // Collapsed, and the back button comes or goes: dock to dock.
      const docking = !isOpen && !closing && hasBack !== wasBack.current;
      // Opening from the back dock: the waist fills before the gap deepens.
      const fromDock = opening && wasBack.current;
      if (hasBack) backLobe.current = true;
      wasOpen.current = isOpen;
      wasBack.current = hasBack;

      const target = isOpen ? openParams(panelTarget) : closedParams(hasBack);
      const bands: (keyof MorphParams)[][] = [
        ['topW', 'topH'],
        ['tabW', 'tabH'],
        ['botW', 'botH', 'themeW', 'closeW', 'gapH', 'waistH', 'slant', 'notchR'],
      ];
      // Every band moves together, opening and closing, so the outline stays
      // one shape between the button (or the back dock) and the open menu.
      const duration = reducedMotion ? 0 : NAV_MORPH_DURATION;
      const animate = !reducedMotion;
      const fast = { duration: duration * 0.3, ease: 'power2.out' };

      // Closing, step by step:
      // - the tab row's inset on the left melts into the bands around it,
      // - into the circle: the notch between theme and close fills in fast,
      //   and the theme segment keeps its width (the close button clips it)
      //   until the end,
      // - into the back dock: the theme segment becomes the back lobe, and
      //   the waist is cut in once the bands above have gone,
      // so there are no thin, sharp-cornered strips left behind.
      const shrinkAsOne = closing && animate;
      const toCircle = shrinkAsOne && !hasBack;
      const tabInset = { value: Math.max(0, params.current.botW - params.current.tabW) };

      timeline.current?.kill();
      const moving = duration > 0;
      frameHeight.current = moving
        ? Math.max(morphHeight(params.current), morphHeight(target))
        : 0;
      panelFrame.current = moving
        ? Math.max(params.current.topH, target.topH) - MORPH_TOP_BASE
        : 0;
      isMoving.current = moving;
      const shadowSvg = shadowSvgRef.current;
      if (moving && shadowSvg) {
        shadowSvg.style.transitionDuration = '100ms';
        shadowSvg.style.opacity = '0';
      }
      // A back lobe growing out of the circle starts with the dock's neck
      // (drawn at zero size, so nothing shows until the lobe widens).
      if (docking && hasBack) Object.assign(params.current, dockCutParams());
      const tl = gsap.timeline({
        onUpdate: () => {
          if (shrinkAsOne) params.current.tabW = params.current.botW - tabInset.value;
          draw();
        },
        onComplete: () => {
          frameHeight.current = 0;
          panelFrame.current = 0;
          isMoving.current = false;
          draw();
          if (shadowSvg) {
            shadowSvg.style.transitionDuration = '250ms';
            shadowSvg.style.opacity = '1';
          }
          if (!hasBack) backLobe.current = false;
          if (!isOpen) {
            setRendered(false);
            setLastPanelKind(null);
          } else if (panelKind === null) {
            setLastPanelKind(null);
          }
        },
      });
      const skip: (keyof MorphParams)[] = [];
      if (shrinkAsOne) skip.push('tabW', 'waistH');
      if (toCircle) skip.push('gapH', 'themeW');
      // A lobe melting into the circle keeps its size and the neck's shape:
      // the two lobes slide together into a pill, then the circle.
      if (docking && !hasBack) skip.push('themeW', 'gapH', 'waistH', 'slant', 'notchR');
      if (opening && animate) skip.push('waistH');
      const cutKeys = ['gapH', 'slant', 'notchR'] as const;
      if (fromDock && animate) skip.push(...cutKeys);
      bands.forEach((keys) => {
        const vars = Object.fromEntries(
          keys.filter((key) => !skip.includes(key)).map((key) => [key, target[key]]),
        );
        tl.to(params.current, { ...vars, duration, ease: 'expo.out' }, 0);
      });
      if (opening && animate) {
        // The waist fills in first, before the tab row grows over it.
        tl.to(
          params.current,
          { waistH: target.waistH, duration: duration * 0.2, ease: 'power2.out' },
          0,
        );
      }
      if (fromDock && animate) {
        tl.to(
          params.current,
          {
            ...Object.fromEntries(cutKeys.map((key) => [key, target[key]])),
            duration: duration * 0.85,
            ease: 'expo.out',
          },
          duration * 0.15,
        );
      }
      if (shrinkAsOne) {
        tl.to(tabInset, { value: 0, ...fast }, 0);
        // The waist is cut in once the tab and search bands are gone.
        tl.to(
          params.current,
          { waistH: target.waistH, duration: duration * 0.6, ease: 'power2.out' },
          duration * 0.4,
        );
        tl.set(params.current, { tabW: target.tabW }, duration);
      }
      if (toCircle) {
        tl.to(params.current, { gapH: target.gapH, ...fast }, 0);
        tl.set(params.current, { themeW: target.themeW }, duration);
      }
      if (docking && !hasBack) {
        tl.set(
          params.current,
          {
            themeW: target.themeW,
            gapH: target.gapH,
            waistH: target.waistH,
            slant: target.slant,
            notchR: target.notchR,
          },
          duration,
        );
      }
      timeline.current = tl;
    },
    { dependencies: [isOpen, hasBack, panelTarget, reducedMotion] },
  );

  // The open menu's outline at rest, for the dev grid overlay.
  const restHeight = morphHeight(openParams(panelTarget));

  if (!portalTarget) return null;

  const tabClass = (name: Tab, position: 'start' | 'middle' | 'end') => {
    const isActive = activeTab === name;
    return cn(
      pillClass,
      'bg-(--nav-tab)',
      position === 'start' && 'rounded-l-[20px] rounded-r-[4px]',
      position === 'middle' && 'rounded-[4px]',
      position === 'end' && 'rounded-l-[4px] rounded-r-[20px]',
      isActive && 'rounded-tl-none rounded-tr-none bg-(--nav-panel)',
    );
  };

  const bridge = (name: Tab) =>
    activeTab === name ? (
      <span aria-hidden className="pointer-events-none absolute inset-x-0 -top-2 h-2 bg-(--nav-panel)">
        <span className="absolute -top-0 -left-2 size-2 bg-[radial-gradient(circle_at_0_100%,transparent_8px,var(--nav-panel)_8.5px)]" />
        {name !== 'settings' ? (
          <span className="absolute -top-0 -right-2 size-2 bg-[radial-gradient(circle_at_100%_100%,transparent_8px,var(--nav-panel)_8.5px)]" />
        ) : null}
      </span>
    ) : null;

  const shadowBox = {
    x: -SHADOW_PAD,
    y: -SHADOW_PAD,
    width: MORPH_WIDTH + 2 * SHADOW_PAD,
    height: 4000,
  };

  return createPortal(
    <>
      {/* Tap outside closes the menu. */}
      {isOpen ? (
        <button
          type="button"
          aria-label="Close menu"
          tabIndex={-1}
          className="fixed inset-0 z-[calc(var(--z-nav)-1)] cursor-default bg-transparent"
          onClick={onClose}
        />
      ) : null}
      <nav
        aria-label="Main"
        className={cn(DOCK_POSITION_CLASS, 'pointer-events-none w-[320px]')}
        role={isOpen ? 'dialog' : undefined}
        aria-modal={isOpen ? 'false' : undefined}
      >
        {/*
          Soft shadow behind the glass, masked so it only shows outside the
          outline. A filter or box-shadow on an ancestor would break the
          glass's backdrop blur, so it is a separate layer.
        */}
        <svg
          ref={shadowSvgRef}
          aria-hidden
          className="pointer-events-none absolute max-w-none overflow-visible transition-opacity ease-out"
          style={{ right: -SHADOW_PAD, bottom: -SHADOW_PAD }}
          width={MORPH_WIDTH + 2 * SHADOW_PAD}
          height={2 * SHADOW_PAD}
        >
          <defs>
            <filter id={`${shadowId}-f`} filterUnits="userSpaceOnUse" {...shadowBox}>
              <feDropShadow
                dx={0}
                dy={6}
                stdDeviation={12}
                style={{ floodColor: 'var(--nav-shadow)' }}
              />
            </filter>
            <mask id={`${shadowId}-m`} maskUnits="userSpaceOnUse" {...shadowBox}>
              <rect {...shadowBox} fill="white" />
              <path ref={shadowMaskRef} fill="black" />
            </mask>
          </defs>
          <path
            ref={shadowPathRef}
            fill="black"
            filter={`url(#${shadowId}-f)`}
            mask={`url(#${shadowId}-m)`}
          />
        </svg>

        {/* The glass: one layer, clipped to the morphing outline. */}
        <div
          ref={glassRef}
          aria-hidden
          className="pointer-events-none absolute right-0 bottom-0 w-[320px] bg-(--nav-glass) backdrop-blur-(--nav-blur)"
        />
        <svg
          ref={hairSvgRef}
          aria-hidden
          className="pointer-events-none absolute right-0 bottom-0 max-w-none overflow-visible"
          width={MORPH_WIDTH}
          height={0}
        >
          <path
            ref={hairPathRef}
            fill="none"
            strokeWidth={1}
            style={{ stroke: 'var(--nav-hairline)' }}
          />
        </svg>

        {rendered ? (
          <div
            className={cn(
              'relative flex flex-col items-end p-2',
              isOpen ? 'pointer-events-auto' : 'pointer-events-none',
            )}
          >
            <GridOverlay width={MORPH_WIDTH} height={restHeight} align="right" />

            {/* Search */}
            <div ref={searchRowRef} className="relative flex h-10 w-full">
              <div className="flex h-10 w-full items-center rounded-[20px] bg-(--nav-tab) pr-0.5 pl-3.5">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(event) => onSearchQueryChange(event.target.value)}
                  placeholder="Search…"
                  aria-label="Search posts"
                  className="h-full min-w-0 flex-1 bg-transparent text-body/[1.25] text-(--nav-fg) outline-none placeholder:text-(--nav-fg) [&::-webkit-search-cancel-button]:hidden"
                />
                {isSearching ? (
                  <button
                    type="button"
                    onClick={onClearSearch}
                    aria-label="Clear search"
                    className={cn(iconButtonClass, 'size-9')}
                  >
                    <IconWrapper>
                      <IconClose />
                    </IconWrapper>
                  </button>
                ) : (
                  <span className="flex size-9 items-center justify-center text-(--nav-fg)">
                    <IconWrapper>
                      <IconSearch />
                    </IconWrapper>
                  </span>
                )}
              </div>
            </div>

            {/*
              Panel: search results or the active tab. The wrapper's height
              follows the glass every frame and clips the content; the inner
              node is measured for the glass's target height.
            */}
            <div ref={panelWrapRef} className="relative h-0 w-full shrink-0 overflow-hidden">
              {shownPanel ? (
                <div ref={panelContentRef} className="pt-2">
                  <div
                    ref={panelBoxRef}
                    data-radius={shownPanel === 'settings' ? '20px 20px 4px 20px' : '20px'}
                    className={cn(
                      'rounded-[20px] bg-(--nav-panel) p-1',
                      shownPanel === 'settings' && 'rounded-br-[4px]',
                    )}
                  >
                    <div
                      ref={panelScrollRef}
                      onScroll={updatePanelFade}
                      className={cn(
                        'flex max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-248px)] flex-col gap-1 overflow-y-auto overscroll-contain [&>*]:shrink-0',
                        // Never show a scrollbar.
                        '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&::-webkit-scrollbar]:size-0',
                      )}
                      // Soft fades at the top (once scrolled) and bottom (while
                      // there is more below). Only lists that scroll get them.
                      style={
                        panelFade.top || panelFade.bottom
                          ? {
                              maskImage: `linear-gradient(to bottom, ${
                                panelFade.top ? 'transparent, black 40px' : 'black'
                              }, ${
                                panelFade.bottom
                                  ? 'black calc(100% - 40px), transparent'
                                  : 'black'
                              })`,
                            }
                          : undefined
                      }
                    >
                      {shownPanel === 'search' ? (
                        <SearchResults
                          searchMode={searchMode}
                          results={searchResults}
                          total={searchTotal}
                          onOpen={(id) => {
                            onOpenSearchResult(id);
                            onClose();
                          }}
                        />
                      ) : shownPanel === 'add' ? (
                        <NavAddFeedPanel {...addPanel} onBack={onCloseAdd} />
                      ) : shownPanel === 'edit' ? (
                        <NavEditPanel {...editPanel} onBack={onCloseEdit} />
                      ) : shownPanel === 'tags' ? (
                        <NavTagsPanel {...tagsPanel} onAfterNavigate={onClose} />
                      ) : shownPanel === 'info' ? (
                        <NavInfoPanel />
                      ) : shownPanel === 'settings' ? (
                        <NavSettingsPanel {...settingsPanel} />
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Tabs */}
            <div ref={tabsRowRef} className="relative mt-2 flex h-10 w-[260px] gap-1">
              <button
                type="button"
                className={cn(tabClass('tags', 'start'), 'w-[128px]')}
                onClick={() => toggleTab('tags')}
                aria-expanded={activeTab === 'tags'}
              >
                {bridge('tags')}
                <LabelCount label="Tags" count={tagsPanel.tagCount} />
              </button>
              <button
                type="button"
                className={cn(tabClass('info', 'middle'), 'w-[84px]')}
                onClick={() => toggleTab('info')}
                aria-expanded={activeTab === 'info'}
              >
                {bridge('info')}
                <span>Info</span>
              </button>
              <button
                type="button"
                className={cn(tabClass('settings', 'end'), 'w-10 justify-center px-0')}
                onClick={() => toggleTab('settings')}
                aria-expanded={activeTab === 'settings'}
                aria-label="Settings"
              >
                {bridge('settings')}
                <IconWrapper>
                  <IconCog />
                </IconWrapper>
              </button>
            </div>

            {/* Bottom row: room for the close button (drawn below), theme on the left. */}
            <div className="mt-4 size-10" />
            <div ref={themeRef} className="absolute bottom-2 left-2 size-10">
              <button
                type="button"
                onClick={cycleTheme}
                aria-label="Switch theme"
                className={iconButtonClass}
              >
                <IconWrapper>
                  <IconTheme />
                </IconWrapper>
              </button>
            </div>
          </div>
        ) : null}

        {/* Back arrow on the dock's left lobe; fades as the lobe merges into the menu. */}
        {shownBackLabel ? (
          <button
            ref={backRef}
            type="button"
            onClick={back?.onBack}
            aria-label={shownBackLabel}
            aria-hidden={back ? undefined : true}
            inert={!back || isOpen}
            className={cn(
              pillClass,
              'pointer-events-auto absolute bottom-2 w-[84px] justify-center px-0',
            )}
            style={{ left: MORPH_WIDTH - DOCK_WIDTH + MORPH_PAD }}
          >
            <IconWrapper variant="wide" className="w-14">
              <IconArrowLeft />
            </IconWrapper>
          </button>
        ) : null}

        {/* One burger/close button for the dock and the open menu. */}
        <button
          type="button"
          onClick={isOpen ? onClose : onOpen}
          aria-label={isOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={isOpen}
          className={cn(iconButtonClass, 'pointer-events-auto absolute right-2 bottom-2')}
        >
          <IconWrapper>
            <span aria-hidden className="relative block size-full">
              <span ref={burgerTopRef} className={BURGER_LINE} />
              <span ref={burgerBottomRef} className={BURGER_LINE} />
            </span>
          </IconWrapper>
        </button>
      </nav>
    </>,
    portalTarget,
  );
}

/** The back dock's outline: the morph's collapsed form with a back button. */
const DOCK_BACK_PATH = morphPath(closedParams(true), 0, DOCK_WIDTH - MORPH_WIDTH);

const BURGER_LINE =
  'absolute top-1/2 left-0 -mt-[0.5px] h-px w-full origin-center bg-current';

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const snapPx = (value: number) => Math.round(value * 100) / 100;

// Last value written per node, so a frame only touches what changed.
const written = new WeakMap<Element, Map<string, string>>();
function changed(node: Element, key: string, value: string): boolean {
  let values = written.get(node);
  if (!values) {
    values = new Map();
    written.set(node, values);
  }
  if (values.get(key) === value) return false;
  values.set(key, value);
  return true;
}

type StyleKey = 'height' | 'clipPath' | 'transform' | 'opacity' | 'pointerEvents';
function setStyle(node: HTMLElement | null, key: StyleKey, value: string) {
  if (node && changed(node, key, value)) node.style[key] = value;
}

function setAttr(node: Element | null, name: string, value: string) {
  if (node && changed(node, `@${name}`, value)) node.setAttribute(name, value);
}

function setFade(node: HTMLElement | null, opacity: number) {
  const value = snapPx(opacity);
  setStyle(node, 'opacity', String(value));
  setStyle(node, 'pointerEvents', value < 0.5 ? 'none' : '');
}

export type NavDockBack = { label: string; onBack: () => void };

/** Collapsed dock: burger alone, or back arrow + neck + burger. */
export function NavDock({
  back,
  onOpen,
}: {
  back: NavDockBack | null;
  onOpen: () => void;
}) {
  return (
    <nav aria-label="Main" className={DOCK_POSITION_CLASS}>
      {back ? (
        <div className="relative h-14 w-[188px]">
          <GlassShape d={DOCK_BACK_PATH} width={DOCK_WIDTH} height={MORPH_ROW} className="top-0 left-0" />
          <GridOverlay width={DOCK_WIDTH} height={MORPH_ROW} />
          <button
            type="button"
            onClick={back.onBack}
            aria-label={back.label}
            className={cn(pillClass, 'absolute top-2 left-2 w-[84px] justify-center px-0')}
          >
            <IconWrapper variant="wide" className="w-14">
              <IconArrowLeft />
            </IconWrapper>
          </button>
          <button
            type="button"
            onClick={onOpen}
            aria-label="Open menu"
            aria-expanded={false}
            className={cn(iconButtonClass, 'absolute top-2 right-2')}
          >
            <IconWrapper>
              <MenuToggleIcon open={false} />
            </IconWrapper>
          </button>
        </div>
      ) : (
        <div className="relative size-14">
          <GlassShape d={CIRCLE_PATH} width={56} height={56} className="top-0 left-0" />
          <GridOverlay width={56} height={56} />
          <button
            type="button"
            onClick={onOpen}
            aria-label="Open menu"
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

function SearchResults({
  searchMode,
  results,
  total,
  onOpen,
}: {
  searchMode: boolean;
  results: Entry[];
  total: number;
  onOpen: (entryId: number) => void;
}) {
  if (!searchMode) return <Note>Searching…</Note>;
  if (results.length === 0) return <Note>No posts found.</Note>;
  return (
    <>
      <p className="px-2.5 pt-2 pb-1 text-small text-(--nav-fg-muted)">
        {total} {total === 1 ? 'result' : 'results'}
      </p>
      {results.slice(0, 30).map((entry) => (
        <button
          key={entry.id}
          type="button"
          onClick={() => onOpen(entry.id)}
          className="flex min-h-10 w-full shrink-0 cursor-pointer items-center gap-2 rounded-(--nav-radius-item) px-2.5 py-2 text-left text-body/[1.25] text-(--nav-fg)"
        >
          <span className="line-clamp-2 flex-1">{entry.title || '(untitled)'}</span>
        </button>
      ))}
    </>
  );
}
