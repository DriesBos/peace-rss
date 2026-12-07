'use client';

import {
  useCallback,
  useEffect,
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
import { useKeyboardInset } from '@/hooks/useKeyboardInset';
import { useNavTop } from '@/hooks/useNavPlacement';
import { rotatePath180 } from '@/lib/nav/shapePath';
import { IconWrapper } from '@/components/icons/IconWrapper/IconWrapper';
import { IconClose } from '@/components/icons/IconClose';
import { IconSearch } from '@/components/icons/IconSearch';
import { IconArrowLeft } from '@/components/icons/IconArrowLeft';
import {
  DEFAULT_THEME,
  isThemeOption,
  THEME_LABELS,
  THEME_OPTIONS,
  type ThemeOption,
} from '@/lib/theme';
import { NOTIFICATION_COPY } from '@/lib/notificationCopy';
import {
  closedParams,
  DOCK_WIDTH,
  dockCutParams,
  MORPH_PAD,
  MORPH_ROW,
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
import { PanelResizeContext, type FollowPanelResize } from './panelResize';

/** What the nav shows: collapsed dock, open menu, or a pushed Add/Edit panel. */
export type NavMode = 'closed' | 'menu' | 'add' | 'edit';
type Tab = 'tags' | 'info' | 'settings';
type PanelKind = Tab | 'search' | 'add' | 'edit';

gsap.registerPlugin(useGSAP);

// Grid (40px modules, 4px gutter, 8px padding) lives in lib/nav/menuMorph.ts.
const THEME_TOAST_DEBOUNCE_MS = 350;
const CIRCLE_PATH = 'M 28 0 A 28 28 0 1 1 28 56 A 28 28 0 1 1 28 0 Z';
/** Panel content fades (s): the old list out, then the new one in. */
const CONTENT_FADE_OUT = 0.15;
const CONTENT_FADE_IN = 0.25;
const CONTENT_FADE_IN_DELAY = NAV_MORPH_DURATION * 0.3;
/** Menu items: fade in once the glass covers them, out fast (s). */
const ITEM_FADE_IN = 0.2;
const ITEM_FADE_OUT = 0.1;
/** The back arrow fades in once its lobe has settled. */
const BACK_FADE_IN = 0.15;
/** Closing: the content fades out first; the glass starts moving this much later. */
const CLOSE_LEAD = 0.08;
/** Closing: spread of the fade-outs, from the leftmost item to the rightmost. */
const CLOSE_STAGGER = 0.08;
// With the iOS keyboard open (--keyboard-inset, see useKeyboardInset) the dock
// lifts to sit 8px above it instead of hiding behind it.
// Landscape/desktop (nav-top, see useNavPlacement): top-left instead, twice
// the gutter from the edges (max() so a landscape notch doesn't add to it).
const DOCK_POSITION_CLASS =
  'nav-type fixed right-[calc(env(safe-area-inset-right)+12px)] bottom-[max(calc(env(safe-area-inset-bottom)+12px),calc(var(--keyboard-inset,0px)+8px))] nav-top:top-[calc(env(safe-area-inset-top)+var(--spacing-nav-inset))] nav-top:right-auto nav-top:bottom-auto nav-top:left-[max(env(safe-area-inset-left),var(--spacing-nav-inset))] z-(--z-nav) transition-[bottom] duration-200 ease-out motion-reduce:transition-none';
/** Pins a layer to the nav's bottom-right, or its top-left on nav-top. */
const ANCHOR_CLASS =
  'right-0 bottom-0 nav-top:top-0 nav-top:right-auto nav-top:bottom-auto nav-top:left-0';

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
  /** A search request is in flight; the previous results stay on screen. */
  searchLoading: boolean;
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
  searchLoading,
  onOpenSearchResult,
  tagsPanel,
  settingsPanel,
  addPanel,
  onCloseAdd,
  editPanel,
  onCloseEdit,
}: NavMenuProps) {
  const isOpen = mode !== 'closed';
  const keyboardOpen = useKeyboardInset(isOpen);
  // Landscape/desktop: the nav sits top-left and the whole menu is turned
  // 180° (toggle row on top, then search, tabs and the panel growing down).
  const top = useNavTop();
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
  // Typing a search with the keyboard open: the tab row and the bottom row
  // (theme, ×) fold away so the results get their room. The search field's
  // × still clears search.
  // Not top-left: the toggle row (with ×) is on top there, and only the panel grows.
  const folded = !top && isOpen && keyboardOpen && isSearching;
  const activeTab: Tab | null = isSearching
    ? null
    : mode === 'add' || mode === 'edit'
      ? 'tags'
      : tab;

  // The nav jumps corners when the placement flips (a device rotates):
  // close the menu rather than morph across the screen.
  const wasTop = useRef(top);
  useEffect(() => {
    if (wasTop.current === top) return;
    wasTop.current = top;
    if (isOpen) onClose();
  }, [top, isOpen, onClose]);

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
  const { theme, setTheme } = useTheme();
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
    // Step through every option (System, Light, Dark, Night), even when the
    // next one looks the same as System right now: each has its own icon.
    const next: ThemeOption =
      THEME_OPTIONS[(THEME_OPTIONS.indexOf(current) + 1) % THEME_OPTIONS.length];
    setTheme(next);
    if (themeToastRef.current !== null) {
      window.clearTimeout(themeToastRef.current);
    }
    themeToastRef.current = window.setTimeout(() => {
      toast(NOTIFICATION_COPY.app.themeChanged(THEME_LABELS[next]));
      themeToastRef.current = null;
    }, THEME_TOAST_DEBOUNCE_MS);
  }, [setTheme, theme]);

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
  const reducedMotion = usePrefersReducedMotion();
  // Content shows while its panel is open (and while the whole menu closes
  // over it); closing a tab or clearing search fades it out first.
  const contentVisible = panelKind !== null || !isOpen;
  // Switching panels keeps the old content mounted (inert) while it fades out.
  const [seenPanel, setSeenPanel] = useState(shownPanel);
  const [leavingPanel, setLeavingPanel] = useState<PanelKind | null>(null);
  if (shownPanel !== seenPanel) {
    setSeenPanel(shownPanel);
    setLeavingPanel(
      seenPanel !== null && shownPanel !== null && !reducedMotion ? seenPanel : null,
    );
  }

  // The open menu stays mounted until the close animation ends.
  const [rendered, setRendered] = useState(isOpen);
  if (isOpen && !rendered) setRendered(true);

  // Measure the panel content; the glass and the panel card tween to it.
  const panelContentRef = useRef<HTMLDivElement | null>(null);
  const leavingContentRef = useRef<HTMLDivElement | null>(null);
  const [panelHeight, setPanelHeight] = useState(0);
  // The card: pinned to the tab row, its top follows the glass every frame.
  const panelBoxRef = useRef<HTMLDivElement | null>(null);
  // Moves both content layers with the card's visible top.
  const panelShiftRef = useRef<HTMLDivElement | null>(null);
  // Replaced below once draw() exists: while a panel animates its own
  // height (followPanelResize), the glass follows it frame by frame.
  const panelResized = useRef((height: number) => setPanelHeight(height));
  useLayoutEffect(() => {
    const node = panelContentRef.current;
    if (!node) return;
    const update = () => panelResized.current(node.offsetHeight);
    // Measure before paint whenever the panel's content changes, so the
    // glass never starts from a stale height.
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [shownPanel, portalTarget, rendered]);
  // The measured node is the card's content alone; openParams adds the 8px
  // gap above it.
  const panelTarget = hasPanel ? panelHeight : 0;

  // Content fades: the old list out fast, the new one in once the card has
  // mostly resized (expo.out does most of its move early).
  const layerKind = useRef<PanelKind | null>(null);
  useLayoutEffect(() => {
    const node = panelContentRef.current;
    const fresh = layerKind.current !== shownPanel;
    layerKind.current = shownPanel;
    if (!node) return;
    gsap.killTweensOf(node, 'opacity');
    if (reducedMotion) {
      gsap.set(node, { clearProps: 'opacity' });
      return;
    }
    if (!contentVisible) {
      gsap.to(node, { opacity: 0, duration: CONTENT_FADE_OUT, ease: 'power1.out' });
      return;
    }
    if (fresh) gsap.set(node, { opacity: 0 });
    gsap.to(node, {
      opacity: 1,
      duration: CONTENT_FADE_IN,
      delay: fresh ? CONTENT_FADE_IN_DELAY : 0,
      ease: 'power1.out',
      clearProps: 'opacity',
    });
  }, [shownPanel, contentVisible, reducedMotion, portalTarget, rendered]);
  useLayoutEffect(() => {
    const node = leavingContentRef.current;
    if (!node || leavingPanel === null) return;
    gsap.killTweensOf(node, 'opacity');
    const tween = gsap.to(node, {
      opacity: 0,
      duration: CONTENT_FADE_OUT,
      ease: 'power1.out',
      onComplete: () => setLeavingPanel(null),
    });
    return () => {
      tween.kill();
    };
  }, [leavingPanel]);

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
  // frame redraws the clip-path and hairline from the same path, and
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
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const lowerRowsRef = useRef<HTMLDivElement | null>(null);
  // 0 = open menu, 1 = folded (tab and bottom rows gone); tweened with the
  // outline so the rows' height and the glass stay in step.
  const fold = useRef({ value: 0 });
  const hairSvgRef = useRef<SVGSVGElement | null>(null);
  const hairPathRef = useRef<SVGPathElement | null>(null);
  const panelWrapRef = useRef<HTMLDivElement | null>(null);
  const searchRowRef = useRef<HTMLDivElement | null>(null);
  const tagsTabRef = useRef<HTMLButtonElement | null>(null);
  const infoTabRef = useRef<HTMLButtonElement | null>(null);
  const cogTabRef = useRef<HTMLButtonElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const themeRef = useRef<HTMLDivElement | null>(null);
  const burgerTopRef = useRef<HTMLSpanElement | null>(null);
  const burgerBottomRef = useRef<HTMLSpanElement | null>(null);
  // Props draw() needs; it is stable and runs every frame. Synced before the
  // redraw below, which is declared after this effect.
  const live = useRef({ isOpen, hasBack, animate: !reducedMotion, top });
  useLayoutEffect(() => {
    live.current = { isOpen, hasBack, animate: !reducedMotion, top };
  });

  // While a tween runs, the glass and its layers keep one fixed height (the
  // taller of start and end) and only their path changes: no layout and no
  // resized backdrop-blur surface every frame. 0 = follow the shape.
  const frameHeight = useRef(0);
  // Height the panel wrapper keeps while the top band moves (0 = follow it).
  const panelFrame = useRef(0);

  const draw = useCallback(() => {
    const p = params.current;
    const f = fold.current.value;
    // What the folded rows take off the content column's height.
    const foldOff = LOWER_ROWS_HEIGHT * f;
    setStyle(lowerRowsRef.current, 'height', f > 0 ? `${snapPx(LOWER_ROWS_HEIGHT - foldOff)}px` : '');
    const { isOpen: open, hasBack: back, animate, top: atTop } = live.current;
    const h = Math.max(0, morphHeight(p));
    publishNavHeight(h);
    const box = Math.max(h, frameHeight.current);
    // Top-left: the same outline turned 180°, pinned to the top of its box.
    const d = atTop ? rotatePath180(morphPath(p), MORPH_WIDTH, h) : morphPath(p);
    const glass = glassRef.current;
    setStyle(glass, 'height', `${box}px`);
    setStyle(
      glass,
      'clipPath',
      `path('${box > h && !atTop ? morphPath(p, box - h) : d}')`,
    );
    const hair = hairSvgRef.current;
    setAttr(hair, 'height', String(box));
    setAttr(hair, 'viewBox', `0 ${atTop ? 0 : h - box} ${MORPH_WIDTH} ${box}`);
    setAttr(hairPathRef.current, 'd', d);

    // The panel fills all the room the top band has below the search row,
    // from the same tweened numbers as the outline, so no gap can open
    // between it and the tab row. While the band moves, the wrapper keeps
    // one height (no layout per frame) and the card, pinned to its bottom
    // (the tab row), is cut from the top with its own rounded corners. The
    // content and the search row move down by the same amount.
    const visible = Math.max(0, p.topH - MORPH_TOP_BASE);
    const wrapHeight = Math.max(visible, panelFrame.current);
    const hidden = snapPx(wrapHeight - visible);
    setStyle(panelWrapRef.current, 'height', `${wrapHeight}px`);
    // Top-left, the panel hangs below the tab row: it is cut from the
    // bottom instead, and nothing above it moves.
    const cut = atTop ? `0 0 ${hidden}px 0` : `${hidden}px 0 0 0`;
    setStyle(panelWrapRef.current, 'clipPath', hidden > 0 ? `inset(${cut})` : '');
    const shift = hidden > 0 && !atTop ? `translateY(${hidden}px)` : '';
    setStyle(panelShiftRef.current, 'transform', shift);
    setStyle(searchRowRef.current, 'transform', shift);
    const card = panelBoxRef.current;
    if (card) {
      setStyle(
        card,
        'clipPath',
        hidden > 0 ? `inset(${cut} round ${card.dataset.radius ?? '20px'})` : '',
      );
    }

    // While the outline moves, the content is clipped to it as a safety
    // net: nothing ever shows outside the glass.
    setStyle(
      contentRef.current,
      'clipPath',
      frameHeight.current > 0
        ? `path('${atTop ? d : morphPath(p, COLUMN_BASE - foldOff + wrapHeight - h)}')`
        : '',
    );

    // Each item fades in once the glass covers it, so the content follows
    // the shape from the bottom right to the top left. Closing, everything
    // fades out first, leftmost first, before the glass moves.
    // Folded rows hide as soon as they start to fold and come back once
    // they're (almost) unfolded.
    const unfolded = f < 0.05;
    const items: [HTMLElement | null, Box, boolean][] = atTop
      ? [
          [themeRef.current, THEME_BOX, false],
          [searchRowRef.current, TOP_SEARCH_BOX, false],
          [tagsTabRef.current, TOP_TAGS_BOX, false],
          [infoTabRef.current, TOP_INFO_BOX, false],
          [cogTabRef.current, TOP_COG_BOX, false],
          [panelWrapRef.current, TOP_PANEL_BOX, false],
        ]
      : [
          [themeRef.current, THEME_BOX, true],
          [tagsTabRef.current, TAGS_BOX, true],
          [infoTabRef.current, INFO_BOX, true],
          [cogTabRef.current, COG_BOX, true],
          [
            panelWrapRef.current,
            { ...PANEL_BOX, y0: PANEL_BOX.y0 - foldOff, y1: PANEL_BOX.y1 - foldOff },
            false,
          ],
          [
            searchRowRef.current,
            {
              ...SEARCH_BOX,
              y0: SEARCH_BOX.y0 + visible - foldOff,
              y1: SEARCH_BOX.y1 + visible - foldOff,
            },
            false,
          ],
        ];
    for (const [node, box, folds] of items) {
      reveal(
        node,
        open && (unfolded || !folds) && covers(p, box),
        animate,
        open ? 0 : closeDelay(box),
      );
    }
    reveal(closeRef.current, unfolded || !open, animate);
    // The back arrow waits until its lobe has settled into the dock.
    reveal(backRef.current, back && !open && dockSettled(p), animate, 0, BACK_FADE_IN);

    // How far the bottom band is from its collapsed height to the open one.
    const openness = clamp01((p.botH - MORPH_ROW) / MORPH_PAD);

    // Burger turns into × as the menu opens.
    const t = open && f > 0 ? 1 : openness;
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

      const target = isOpen
        ? folded
          ? foldedParams(panelTarget)
          : openParams(panelTarget)
        : closedParams(hasBack);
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
      // Closing, or the back lobe going away: the content fades out first.
      const lead = animate && (closing || (docking && !hasBack)) ? CLOSE_LEAD : 0;

      timeline.current?.kill();
      const moving = duration > 0;
      frameHeight.current = moving
        ? Math.max(morphHeight(params.current), morphHeight(target))
        : 0;
      panelFrame.current = moving
        ? Math.max(params.current.topH, target.topH) - MORPH_TOP_BASE
        : 0;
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
          draw();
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
        tl.to(params.current, { ...vars, duration, ease: 'expo.out' }, lead);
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
        tl.to(tabInset, { value: 0, ...fast }, lead);
        // The waist is cut in once the tab and search bands are gone.
        tl.to(
          params.current,
          { waistH: target.waistH, duration: duration * 0.6, ease: 'power2.out' },
          lead + duration * 0.4,
        );
        tl.set(params.current, { tabW: target.tabW }, lead + duration);
      }
      if (toCircle) {
        tl.to(params.current, { gapH: target.gapH, ...fast }, lead);
        tl.set(params.current, { themeW: target.themeW }, lead + duration);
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
          lead + duration,
        );
      }
      tl.to(fold.current, { value: folded ? 1 : 0, duration, ease: 'expo.out' }, lead);
      timeline.current = tl;
    },
    { dependencies: [isOpen, hasBack, panelTarget, reducedMotion, folded] },
  );

  // A panel animating its own height (a tag's feed list in Organize): the
  // top band follows the measured content every frame instead of tweening
  // after it, with the glass held at the taller size so the blur surface
  // isn't resized per frame. Once it settles, the height is stored as usual.
  const follow = useRef({ until: 0, timer: 0 });
  useLayoutEffect(() => {
    panelResized.current = (height) => {
      const following =
        performance.now() < follow.current.until &&
        live.current.isOpen &&
        !timeline.current?.isActive();
      if (!following) {
        setPanelHeight(height);
        return;
      }
      params.current.topH = MORPH_TOP_BASE + (height > 0 ? height + MORPH_PAD : 0);
      draw();
    };
  });
  useEffect(() => {
    const state = follow.current;
    return () => window.clearTimeout(state.timer);
  }, []);
  const followPanelResize = useCallback<FollowPanelResize>(
    (seconds, delta) => {
      if (seconds <= 0 || !live.current.isOpen || timeline.current?.isActive()) return;
      const p = params.current;
      const grown = { ...p, topH: p.topH + Math.max(0, delta) };
      frameHeight.current = Math.max(frameHeight.current, morphHeight(grown));
      panelFrame.current = Math.max(panelFrame.current, grown.topH - MORPH_TOP_BASE);
      follow.current.until = performance.now() + seconds * 1000;
      window.clearTimeout(follow.current.timer);
      follow.current.timer = window.setTimeout(() => {
        follow.current.until = 0;
        frameHeight.current = 0;
        panelFrame.current = 0;
        const node = panelContentRef.current;
        if (node) setPanelHeight(node.offsetHeight);
        draw();
      }, seconds * 1000 + 50);
    },
    [draw],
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
      isActive && 'bg-(--nav-panel)',
      isActive && (top ? 'rounded-br-none rounded-bl-none' : 'rounded-tl-none rounded-tr-none'),
    );
  };

  const renderPanel = (kind: PanelKind) => {
    switch (kind) {
      case 'search':
        return (
          <SearchResults
            searchMode={searchMode}
            results={searchResults}
            total={searchTotal}
            loading={searchLoading}
            onOpen={(id) => {
              onOpenSearchResult(id);
              onClose();
            }}
          />
        );
      case 'add':
        return <NavAddFeedPanel {...addPanel} onBack={onCloseAdd} />;
      case 'edit':
        return <NavEditPanel {...editPanel} onBack={onCloseEdit} />;
      case 'tags':
        return (
          <PanelResizeContext value={followPanelResize}>
            <NavTagsPanel {...tagsPanel} onAfterNavigate={onClose} />
          </PanelResizeContext>
        );
      case 'info':
        return <NavInfoPanel />;
      case 'settings':
        return <NavSettingsPanel {...settingsPanel} />;
    }
  };

  const bridge = (name: Tab) =>
    activeTab === name && top ? (
      // Top-left: the panel hangs below, so the bridge runs down to it. The
      // outer tabs line up with the panel's edges and need no fillet there.
      <span aria-hidden className="pointer-events-none absolute inset-x-0 -bottom-2 h-2 bg-(--nav-panel)">
        {name !== 'tags' ? (
          <span className="absolute top-0 -left-2 size-2 bg-[radial-gradient(circle_at_0_0,transparent_8px,var(--nav-panel)_8.5px)]" />
        ) : null}
        {name !== 'settings' ? (
          <span className="absolute top-0 -right-2 size-2 bg-[radial-gradient(circle_at_100%_0,transparent_8px,var(--nav-panel)_8.5px)]" />
        ) : null}
      </span>
    ) : activeTab === name ? (
      <span aria-hidden className="pointer-events-none absolute inset-x-0 -top-2 h-2 bg-(--nav-panel)">
        <span className="absolute -top-0 -left-2 size-2 bg-[radial-gradient(circle_at_0_100%,transparent_8px,var(--nav-panel)_8.5px)]" />
        {name !== 'settings' ? (
          <span className="absolute -top-0 -right-2 size-2 bg-[radial-gradient(circle_at_100%_100%,transparent_8px,var(--nav-panel)_8.5px)]" />
        ) : null}
      </span>
    ) : null;

  // The menu's rows; their order depends on the corner (see `top`).
  const searchRow = (
    <>
      {/* Search */}
      <div
        ref={searchRowRef}
        className={cn('relative flex h-10', top ? 'mt-4 w-[260px]' : 'w-full')}
      >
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

    </>
  );
  const panelBlock = (
    <>
      {/*
        Panel: search results or the active tab. The wrapper's height
        follows the glass every frame; the card fills it below an 8px
        gap, pinned to the tab row. The current content layer is
        measured for the glass's target height; a panel being switched
        away from stays on top of it, inert, while it fades out.
      */}
      <div ref={panelWrapRef} className="relative h-0 w-full shrink-0 overflow-hidden">
        {shownPanel ? (
          <div
            ref={panelBoxRef}
            data-radius={
              top
                ? shownPanel === 'settings'
                  ? '20px 4px 20px 20px'
                  : shownPanel === 'tags'
                    ? '4px 20px 20px 20px'
                    : '20px'
                : shownPanel === 'settings'
                  ? '20px 20px 4px 20px'
                  : '20px'
            }
            className={cn(
              'absolute inset-x-0 top-2 bottom-0 overflow-hidden rounded-[20px] bg-(--nav-panel)',
              !top && shownPanel === 'settings' && 'rounded-br-[4px]',
              top && shownPanel === 'settings' && 'rounded-tr-[4px]',
              top && shownPanel === 'tags' && 'rounded-tl-[4px]',
            )}
          >
            <div ref={panelShiftRef} className="absolute inset-x-0 top-0">
              {[leavingPanel, shownPanel].map((kind) => {
                if (kind === null) return null;
                const current = kind === shownPanel;
                return (
                  <div
                    key={kind}
                    ref={current ? panelContentRef : leavingContentRef}
                    aria-hidden={current ? undefined : true}
                    inert={!current}
                    className={cn(
                      'p-1',
                      !current && 'pointer-events-none absolute inset-x-0 top-0',
                    )}
                  >
                    <div
                      ref={current ? panelScrollRef : undefined}
                      onScroll={current ? updatePanelFade : undefined}
                      className={cn(
                        'flex flex-col gap-1 overflow-y-auto overscroll-contain [&>*]:shrink-0',
                        // The menu may grow up to 8px below the status
                        // bar: at least 64px, since iOS Safari reports a
                        // 0 safe-area top but still covers the page with
                        // its status bar. The rest is the menu's own rows
                        // and padding and the gap below the dock: with
                        // the keyboard open, the dock sits 8px above it.
                        // Top-left: the rows above the panel (176) and its
                        // padding (8), with the inset above and below.
                        top &&
                          'max-h-[calc(var(--visual-height,100dvh)-env(safe-area-inset-top)-var(--spacing-nav-inset)*2-184px)]',
                        !top &&
                          !keyboardOpen &&
                          'max-h-[calc(100dvh-max(env(safe-area-inset-top),64px)-env(safe-area-inset-bottom)-196px)]',
                        !top &&
                          keyboardOpen &&
                          !folded &&
                          'max-h-[calc(var(--visual-height,100dvh)-max(env(safe-area-inset-top),64px)-200px)]',
                        folded &&
                          'max-h-[calc(var(--visual-height,100dvh)-max(env(safe-area-inset-top),64px)-96px)]',
                        // Never show a scrollbar.
                        '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&::-webkit-scrollbar]:size-0',
                      )}
                      // Soft fades at the top (once scrolled) and bottom
                      // (while there is more below). Only lists that
                      // scroll get them.
                      style={
                        current && (panelFade.top || panelFade.bottom)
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
                      {renderPanel(kind)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

    </>
  );
  const tabsRow = (
    <>
      {/* Tabs */}
      <div className={cn('relative mt-2 flex h-10 gap-1', top ? 'w-full' : 'w-[260px]')}>
        <button
          ref={tagsTabRef}
          type="button"
          className={cn(tabClass('tags', 'start'), top ? 'w-[172px]' : 'w-[128px]')}
          onClick={() => toggleTab('tags')}
          aria-expanded={activeTab === 'tags'}
        >
          {bridge('tags')}
          <LabelCount label="Organize" count={tagsPanel.tagCount} />
        </button>
        <button
          ref={infoTabRef}
          type="button"
          className={cn(tabClass('info', 'middle'), 'w-[84px]')}
          onClick={() => toggleTab('info')}
          aria-expanded={activeTab === 'info'}
        >
          {bridge('info')}
          <span>Info</span>
        </button>
        <button
          ref={cogTabRef}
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

    </>
  );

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
        {/* The glass: one layer, clipped to the morphing outline. */}
        <div
          ref={glassRef}
          aria-hidden
          className={cn(
            'pointer-events-none absolute w-[320px] bg-(--nav-glass) backdrop-blur-(--nav-blur)',
            ANCHOR_CLASS,
          )}
        />
        <svg
          ref={hairSvgRef}
          aria-hidden
          className={cn('pointer-events-none absolute max-w-none overflow-visible', ANCHOR_CLASS)}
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
            ref={contentRef}
            className={cn(
              'relative flex flex-col p-2',
              top ? 'items-start' : 'items-end',
              isOpen ? 'pointer-events-auto' : 'pointer-events-none',
            )}
          >
            <GridOverlay width={MORPH_WIDTH} height={restHeight} align={top ? 'left' : 'right'} />

            {top ? (
              <>
                {/* Toggle row: room for the close button (drawn below), theme on the right. */}
                <div className="size-10 shrink-0" />
                {searchRow}
                {tabsRow}
                {panelBlock}
              </>
            ) : (
              <>
                {searchRow}
                {panelBlock}
                {/* Tab row and bottom row; they fold away while typing a search. */}
                <div
                  ref={lowerRowsRef}
                  className="flex w-full shrink-0 flex-col items-end overflow-hidden"
                >
                  {tabsRow}
                  {/* Bottom row: room for the close button (drawn below), theme on the left. */}
                  <div className="mt-4 size-10" />
                </div>
              </>
            )}
            <div
              ref={themeRef}
              className={cn('absolute size-10', top ? 'top-2 right-2' : 'bottom-2 left-2')}
            >
              <button
                type="button"
                onClick={cycleTheme}
                aria-label="Switch theme"
                className={iconButtonClass}
              >
                <IconWrapper>
                  <IconTheme theme={theme} />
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
              'pointer-events-auto absolute w-[84px] justify-center px-0',
              top ? 'top-2' : 'bottom-2',
            )}
            // Top-left, the back lobe sits right of the burger.
            style={{ left: top ? DOCK_WIDTH - MORPH_PAD - 84 : MORPH_WIDTH - DOCK_WIDTH + MORPH_PAD }}
          >
            <IconWrapper variant="wide" className="w-14">
              <IconArrowLeft />
            </IconWrapper>
          </button>
        ) : null}

        {/* One burger/close button for the dock and the open menu. */}
        <button
          ref={closeRef}
          type="button"
          onClick={isOpen ? onClose : onOpen}
          aria-label={isOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={isOpen}
          className={cn(
            iconButtonClass,
            'pointer-events-auto absolute right-2 bottom-2 nav-top:top-2 nav-top:right-auto nav-top:bottom-auto nav-top:left-2',
          )}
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

let publishedNavHeight = '';
/**
 * The outline's current height as `--nav-height` on <html>, every frame, so
 * the toasts (see Notifications) stack right next to the dock or open menu.
 */
function publishNavHeight(height: number) {
  const value = `${Math.round(height)}px`;
  if (value === publishedNavHeight) return;
  publishedNavHeight = value;
  document.documentElement.style.setProperty('--nav-height', value);
}

function setAttr(node: Element | null, name: string, value: string) {
  if (node && changed(node, `@${name}`, value)) node.setAttribute(name, value);
}

// --- Content reveal ------------------------------------------------------
// Item boxes in the open menu: x from the left of the 320px frame, y up from
// its bottom (the content column is bottom-aligned with the glass).
type Box = { x0: number; x1: number; y0: number; y1: number };
const THEME_BOX: Box = { x0: 8, x1: 48, y0: 8, y1: 48 };
const TAGS_BOX: Box = { x0: 52, x1: 180, y0: 64, y1: 104 };
const INFO_BOX: Box = { x0: 184, x1: 268, y0: 64, y1: 104 };
const COG_BOX: Box = { x0: 272, x1: 312, y0: 64, y1: 104 };
/** The panel, tested just above the tab row (its own clip follows the glass up). */
const PANEL_BOX: Box = { x0: 8, x1: 312, y0: 120, y1: 120 };
/** The search row without a panel; it moves up by the panel's visible height. */
const SEARCH_BOX: Box = { x0: 8, x1: 312, y0: 112, y1: 152 };
/**
 * Top-left menu (nav-top): the same outline turned 180°, so these boxes are
 * the items' places on screen turned 180° too (x from the right edge of the
 * 320px frame, y down from the top).
 */
const TOP_SEARCH_BOX: Box = { x0: 52, x1: 312, y0: 64, y1: 104 };
const TOP_TAGS_BOX: Box = { x0: 140, x1: 312, y0: 112, y1: 152 };
const TOP_INFO_BOX: Box = { x0: 52, x1: 136, y0: 112, y1: 152 };
const TOP_COG_BOX: Box = { x0: 8, x1: 48, y0: 112, y1: 152 };
/** The panel, tested just below the tab row. */
const TOP_PANEL_BOX: Box = { x0: 8, x1: 312, y0: 160, y1: 160 };
/** Tab row (8 + 40) and bottom row (16 + 40) in the content column. */
const LOWER_ROWS_HEIGHT = 104;
/**
 * Open menu with the tab and bottom rows folded away: just the top band
 * (search and panel), its bottom padding taking the tab row's place.
 */
const foldedParams = (panelHeight: number): MorphParams => ({
  ...openParams(panelHeight),
  tabW: MORPH_WIDTH,
  tabH: 0,
  botW: MORPH_WIDTH,
  botH: 0,
  themeW: 0,
  closeW: MORPH_WIDTH,
  gapH: 0,
});
/** Height of the content column without a panel: same as the open outline. */
const COLUMN_BASE = morphHeight(openParams(0));
/** How far the glass must reach past an item before it shows. */
const COVER_MARGIN = 4;
const DOCK_REST = closedParams(true);

/** Is (x, y) inside the outline? y up from the bottom; corners count as square. */
function insideOutline(p: MorphParams, x: number, y: number): boolean {
  if (x > MORPH_WIDTH || y < 0 || y >= morphHeight(p)) return false;
  if (y < p.botH) {
    const left = MORPH_WIDTH - p.botW;
    const right = MORPH_WIDTH - p.closeW;
    // The gap cut between the theme (or back) lobe and the close button.
    const cutLeft = Math.min(left + p.themeW, right);
    if (y < p.gapH && x > cutLeft && x < right) return false;
    return x >= left;
  }
  if (y < p.botH + p.tabH) return x >= MORPH_WIDTH - p.tabW;
  return x >= MORPH_WIDTH - p.topW;
}

/** The glass covers the box, its edges and middle, with a margin around it. */
function covers(p: MorphParams, box: Box): boolean {
  const m = COVER_MARGIN;
  const xs = [box.x0 - m, (box.x0 + box.x1) / 2, box.x1 + m];
  const ys = [box.y0 - m, (box.y0 + box.y1) / 2, box.y1 + m];
  return xs.every((x) => ys.every((y) => insideOutline(p, x, y)));
}

/** Closing: the leftmost items fade first, as the glass uncovers them first. */
const closeDelay = (box: Box) =>
  CLOSE_STAGGER * clamp01((box.x0 - TAGS_BOX.x0) / (COG_BOX.x0 - TAGS_BOX.x0));

/** The outline is (within 2px) the resting back dock. */
function dockSettled(p: MorphParams): boolean {
  const near = (a: number, b: number) => Math.abs(a - b) < 2;
  return (
    near(p.botW, DOCK_REST.botW) &&
    near(p.botH, DOCK_REST.botH) &&
    near(p.themeW, DOCK_REST.themeW) &&
    near(p.waistH, DOCK_REST.waistH) &&
    p.topH < 2 &&
    p.tabH < 2
  );
}

// Whether each node was last told to show; a node seen for the first time
// is set at once, so freshly mounted items start at the current frame.
const shown = new WeakMap<HTMLElement, boolean>();
function reveal(
  node: HTMLElement | null,
  show: boolean,
  animate: boolean,
  delay = 0,
  fadeIn = ITEM_FADE_IN,
) {
  if (!node) return;
  const was = shown.get(node);
  if (was === show) return;
  shown.set(node, show);
  node.style.pointerEvents = show ? '' : 'none';
  gsap.killTweensOf(node, 'opacity');
  if (was === undefined || !animate) {
    gsap.set(node, { opacity: show ? 1 : 0 });
    return;
  }
  gsap.to(node, {
    opacity: show ? 1 : 0,
    duration: show ? fadeIn : ITEM_FADE_OUT,
    delay: show ? 0 : delay,
    ease: 'power1.out',
  });
}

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

/** The back dock, morphing to the burger circle while the back lobe is hidden. */
function MorphingBackDock({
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
      // A lobe growing out of the circle starts with the neck's shape.
      if (showBack) Object.assign(params.current, dockCutParams());
      const keys = (Object.keys(target) as (keyof MorphParams)[]).filter(
        (key) => showBack || !(cut as readonly string[]).includes(key),
      );
      const tl = gsap.timeline({ onUpdate: draw, onComplete: draw });
      tl.to(
        params.current,
        {
          ...Object.fromEntries(keys.map((key) => [key, target[key]])),
          duration,
          ease: 'expo.out',
        },
        lead,
      );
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
      <GridOverlay width={DOCK_WIDTH} height={MORPH_ROW} />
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
        aria-label="Open menu"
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

function SearchResults({
  searchMode,
  results,
  total,
  loading,
  onOpen,
}: {
  searchMode: boolean;
  results: Entry[];
  total: number;
  loading: boolean;
  onOpen: (entryId: number) => void;
}) {
  // Each new query is a fresh request with no data yet. Keep showing the last
  // settled results until the new ones arrive, so the list resizes from its
  // current height instead of collapsing to a one-line note in between.
  const settled = searchMode && !loading;
  const [shown, setShown] = useState<{ results: Entry[]; total: number } | null>(null);
  if (settled && (shown?.results !== results || shown.total !== total)) {
    setShown({ results, total });
  } else if (!searchMode && shown !== null) {
    setShown(null);
  }
  const current = settled ? { results, total } : shown;
  if (!current) return <Note>Searching…</Note>;
  if (current.results.length === 0) return <Note>No posts found.</Note>;
  return (
    <>
      <p className="px-2.5 pt-2 pb-1 text-small text-(--nav-fg-muted)">
        {current.total} {current.total === 1 ? 'result' : 'results'}
      </p>
      {current.results.slice(0, 30).map((entry) => (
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
