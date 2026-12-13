'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { navCopy } from '@/content/nav';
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
import { readerCopy } from '@/content/reader';
import {
  closedParams,
  DOCK_WIDTH,
  MORPH_PAD,
  MORPH_ROW,
  MORPH_TOP_BASE,
  MORPH_WIDTH,
  morphHeight,
  NAV_MORPH_DURATION,
  morphPath,
  openParams,
  NECK_LAG,
  navMorphEase,
  thinNeckParams,
  type MorphParams,
} from '@/lib/nav/menuMorph';
import type { Entry } from '@/app/_lib/types';
import { IconCog, IconTheme, iconButtonClass, iconSlotClass, LabelCount, NavIconSlot, pillClass } from './navUi';
import { NavTagsPanel, type NavTagsPanelProps } from './NavTagsPanel';
import { NavSettingsPanel, type NavSettingsPanelProps } from './NavSettingsPanel';
import { NavInfoPanel } from './NavInfoPanel';
import { updatePanelNotches } from './panelNotches';
import { NavStartPanel, type NavStartPanelProps } from './NavStartPanel';
import { IconPlus } from '@/components/icons/IconPlus';
import { NavAddFeedPanel, type NavAddFeedPanelProps } from './NavAddFeedPanel';
import { NavEditPanel, type NavEditPanelProps } from './NavEditPanel';
import { PanelResizeContext, type FollowPanelResize } from './panelResize';
import { useHydrated } from '@/hooks/useHydrated';
import {
  THEME_TOAST_DEBOUNCE_MS,
  CONTENT_FADE_OUT,
  CONTENT_FADE_IN,
  CONTENT_FADE_IN_DELAY,
  BACK_FADE_IN,
  CLOSE_LEAD,
  DOCK_POSITION_CLASS,
  ANCHOR_CLASS,
  BURGER_LINE,
  clamp01,
  snapPx,
  setStyle,
  publishNavHeight,
  setAttr,
  Box,
  THEME_BOX,
  TAGS_BOX,
  INFO_BOX,
  COG_BOX,
  PANEL_BOX,
  SEARCH_BOX,
  TOP_SEARCH_BOX,
  TOP_TAGS_BOX,
  TOP_INFO_BOX,
  TOP_COG_BOX,
  TOP_PANEL_BOX,
  LOWER_ROWS_HEIGHT,
  foldedParams,
  COLUMN_BASE,
  covers,
  closeDelay,
  dockSettled,
  reveal,
  COVER_MARGIN,
} from './navMorphDom';
import { revealCovered, revealItems, type CoverBox } from './coverReveal';
import { SearchResults } from './NavSearchResults';

const NAV_PANEL_ID = 'nav-panel';
/** The burger/close button; the reader's skip link focuses it. */
export const NAV_TOGGLE_ID = 'nav-toggle';

/** What the nav shows: collapsed dock, open menu, or a pushed Add/Edit panel. */
export type NavMode = 'closed' | 'menu' | 'add' | 'edit';
type Tab = 'tags' | 'info' | 'settings';
type PanelKind = Tab | 'search' | 'add' | 'edit';

gsap.registerPlugin(useGSAP);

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
  /**
   * Set while the account has no feeds: "Add your first feed" takes the
   * search row's place, "Get started" replaces Organize (and opens with the
   * menu), and the closed menu pulses.
   */
  startPanel: (NavStartPanelProps & { onAddFeed: () => void }) | null;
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
  startPanel,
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
  const hydrated = useHydrated();
  const portalTarget = hydrated ? document.body : null;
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

  // Everything resets when the menu collapses, and starting a search
  // closes the open tab (results take its place). Adjusted during render.
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  const [prevIsSearching, setPrevIsSearching] = useState(isSearching);
  if (prevIsOpen !== isOpen) {
    setPrevIsOpen(isOpen);
    if (!isOpen) setTab(null);
    // A new account opens straight on Get started.
    else if (startPanel) setTab('tags');
  }
  if (prevIsSearching !== isSearching) {
    setPrevIsSearching(isSearching);
    if (isSearching) setTab(null);
  }

  // Closing the menu returns keyboard focus to the burger when focus was in
  // the menu (or got dropped to <body> as its content unmounted).
  const navRef = useRef<HTMLElement | null>(null);
  const focusWasOpen = useRef(isOpen);
  useEffect(() => {
    if (focusWasOpen.current === isOpen) return;
    focusWasOpen.current = isOpen;
    if (isOpen) return;
    const active = document.activeElement;
    if (
      active === null ||
      active === document.body ||
      (navRef.current?.contains(active) ?? false)
    ) {
      closeRef.current?.focus({ preventScroll: true });
    }
  }, [isOpen]);

  useKeydown(
    (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      // Escape steps back one layer at a time: search, then a pushed panel,
      // then a focused field, and only then the menu itself.
      const nav = navRef.current;
      const active = document.activeElement;
      const focusInNav =
        nav !== null && active instanceof HTMLElement && nav.contains(active);
      if (isSearching) {
        onClearSearch();
        if (focusInNav) active.blur();
        return;
      }
      const backButton = nav?.querySelector<HTMLButtonElement>(
        '[data-nav-back]',
      );
      if (backButton) {
        backButton.click();
        return;
      }
      if (
        focusInNav &&
        active.matches('input:not([type="search"]), textarea, select')
      ) {
        active.blur();
        return;
      }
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
  const currentTheme: ThemeOption =
    typeof theme === 'string' && isThemeOption(theme) ? theme : DEFAULT_THEME;
  const cycleTheme = useCallback(() => {
    const current = currentTheme;
    // Step through every option (Auto, Day, Dusk, Evening, Night), even when the
    // next one looks the same as System right now: each has its own icon.
    const next: ThemeOption =
      THEME_OPTIONS[(THEME_OPTIONS.indexOf(current) + 1) % THEME_OPTIONS.length] ??
      DEFAULT_THEME;
    setTheme(next);
    if (themeToastRef.current !== null) {
      window.clearTimeout(themeToastRef.current);
    }
    themeToastRef.current = window.setTimeout(() => {
      toast(readerCopy.toasts.themeChanged(THEME_LABELS[next]));
      themeToastRef.current = null;
    }, THEME_TOAST_DEBOUNCE_MS);
  }, [currentTheme, setTheme]);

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
  // Panel rows and their boxes (relative to the panel content), measured
  // once per layout of the panel for the row reveal in draw().
  const panelRows = useRef<{
    node: HTMLElement;
    rows: HTMLElement[];
    boxes: CoverBox[];
    /** Bottom of the scroll area: rows below it are out of view anyway. */
    limit: number;
  } | null>(null);
  useLayoutEffect(() => {
    const node = panelContentRef.current;
    if (!node) return;
    const update = () => {
      panelRows.current = null;
      panelResized.current(node.offsetHeight);
    };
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
    // A panel opening on its own: its rows fade in one by one as the glass
    // uncovers them (draw()). Replacing another panel: the whole list fades
    // in once the old one has faded out.
    if (fresh && leavingPanel === null) {
      gsap.set(node, { clearProps: 'opacity' });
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
    // leavingPanel is read for the fresh case only; it changes in the same
    // render as shownPanel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    // Notch dividers' bites follow the list as it scrolls or changes.
    updatePanelNotches(panelBoxRef.current, panelShiftRef.current, node);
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
    // The panel's rows, and the rows of a list that scrolls inside it
    // (Organize's middle zone, `[data-panel-scroll]`).
    const lists = () => [node, ...Array.from(node.querySelectorAll<HTMLElement>('[data-panel-scroll]'))];
    const observeRows = () => {
      for (const list of lists()) {
        observer.observe(list);
        for (const child of Array.from(list.children)) observer.observe(child);
      }
    };
    observeRows();
    // Rows added or removed later (tags loading, a section appearing) move
    // the notch dividers without resizing a capped, scrolling list.
    const mutations = new MutationObserver(() => {
      observeRows();
      for (const list of lists()) mutations.observe(list, { childList: true });
      updatePanelFade();
    });
    for (const list of lists()) mutations.observe(list, { childList: true });
    return () => {
      observer.disconnect();
      mutations.disconnect();
    };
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
    // The card's notch mask (panelNotches.ts) moves with the content.
    panelBoxRef.current?.style.setProperty('--panel-shift', `${!atTop ? hidden : 0}px`);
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
    // Panel rows, the same way: each fades in once the opening card shows
    // all of it (the card shows its top `visible - 8` px, gap above
    // included), and closing, the bottom rows fade first. Shown rows stay
    // shown while the menu is open, so resizing panels don't flicker.
    const panelContent = panelContentRef.current;
    if (panelContent) {
      let measured = panelRows.current;
      if (!measured || measured.node !== panelContent) {
        const base = panelContent.getBoundingClientRect();
        const scroller = panelScrollRef.current;
        const limit = scroller
          ? scroller.getBoundingClientRect().bottom - base.top
          : Number.POSITIVE_INFINITY;
        const rows = revealItems(scroller ?? panelContent);
        measured = {
          node: panelContent,
          rows,
          limit,
          boxes: rows.map((row) => {
            const box = row.getBoundingClientRect();
            return {
              left: box.left - base.left,
              right: box.right - base.left,
              top: box.top - base.top,
              bottom: Math.min(box.bottom - base.top, limit),
            };
          }),
        };
        panelRows.current = measured;
      }
      const shownHeight = visible - 8;
      const limit = measured.limit;
      revealCovered(measured.rows, {
        open,
        animate,
        latch: true,
        boxes: measured.boxes,
        origin: { x: 0, y: 0 },
        covered: (box) => box.top >= limit || box.bottom + COVER_MARGIN <= shownHeight + 0.5,
      });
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
      // A back lobe growing out of the circle starts with a thin neck
      // (drawn at zero size, so nothing shows until the lobe widens), which
      // thickens to the dock's waist once the lobe has mostly arrived.
      delete params.current.neckMin;
      const growLobe = docking && hasBack;
      if (growLobe) Object.assign(params.current, thinNeckParams());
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
      if (growLobe) skip.push('gapH', 'waistH');
      const cutKeys = ['gapH', 'slant', 'notchR'] as const;
      if (fromDock && animate) skip.push(...cutKeys);
      bands.forEach((keys) => {
        const vars = Object.fromEntries(
          keys.filter((key) => !skip.includes(key)).map((key) => [key, target[key]]),
        );
        tl.to(params.current, { ...vars, duration, ease: navMorphEase }, lead);
      });
      if (growLobe) {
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
            ease: navMorphEase,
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
        return (
          <NavAddFeedPanel
            {...addPanel}
            onBack={onCloseAdd}
            onShowFeed={
              addPanel.onShowFeed
                ? (feedId) => {
                    onCloseAdd();
                    onClose();
                    addPanel.onShowFeed?.(feedId);
                  }
                : undefined
            }
          />
        );
      case 'edit':
        return <NavEditPanel {...editPanel} onBack={onCloseEdit} />;
      case 'tags':
        return (
          <PanelResizeContext value={followPanelResize}>
            {startPanel ? (
              <NavStartPanel isLoading={startPanel.isLoading} />
            ) : (
              <NavTagsPanel {...tagsPanel} onAfterNavigate={onClose} />
            )}
          </PanelResizeContext>
        );
      case 'info':
        return <NavInfoPanel />;
      case 'settings':
        return <NavSettingsPanel {...settingsPanel} />;
    }
  };

  // The active tab and the panel meet at square 90° corners: the bridge
  // fills the gap between them, with no fillets.
  const bridge = (name: Tab) =>
    activeTab === name ? (
      <span
        aria-hidden
        className={cn(
          'pointer-events-none absolute inset-x-0 h-2 bg-(--nav-panel)',
          top ? '-bottom-2' : '-top-2',
        )}
      />
    ) : null;

  // The menu's rows; their order depends on the corner (see `top`).
  const searchRow = (
    <>
      {/* Search */}
      <div
        ref={searchRowRef}
        className={cn('relative flex h-10', top ? 'mt-4 w-[260px]' : 'w-full')}
      >
        {startPanel ? (
          <button
            type="button"
            onClick={startPanel.onAddFeed}
            className={cn(
              'flex h-10 w-full cursor-pointer items-center justify-between rounded-[20px] bg-(--nav-tab) pr-1 pl-3.5 text-left text-body/[1.25] text-(--nav-fg)',
              'focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-(--nav-fg)',
              // Pulses until the add panel is open.
              mode !== 'add' &&
                'animate-guide-pulse [--guide-pulse-base:var(--nav-tab)] motion-reduce:animate-none motion-reduce:outline-2 motion-reduce:-outline-offset-2 motion-reduce:outline-(--nav-accent)',
            )}
          >
            <span>{navCopy.menu.addFirstSource}</span>
            <NavIconSlot>
              <IconPlus />
            </NavIconSlot>
          </button>
        ) : (
        <div className="field-ring flex h-10 w-full items-center rounded-[20px] bg-(--nav-tab) pr-1 pl-3.5">
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => onSearchQueryChange(event.target.value)}
            placeholder={navCopy.menu.searchPlaceholder}
            aria-label={navCopy.menu.searchLabel}
            className="h-full min-w-0 flex-1 bg-transparent text-body/[1.25] text-(--nav-fg) placeholder:text-(--nav-fg) [&::-webkit-search-cancel-button]:hidden"
            // The ring is drawn on the pill around it (field-ring).
          />
          {isSearching ? (
            <button
              type="button"
              onClick={onClearSearch}
              aria-label={navCopy.menu.clearSearch}
              className={cn(iconButtonClass, iconSlotClass)}
            >
              <IconWrapper>
                <IconClose />
              </IconWrapper>
            </button>
          ) : (
            <NavIconSlot className="text-(--nav-fg)">
              <IconSearch />
            </NavIconSlot>
          )}
        </div>
        )}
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
            id={NAV_PANEL_ID}
            data-radius={
              top
                ? shownPanel === 'settings'
                  ? '20px 0 20px 20px'
                  : shownPanel === 'tags'
                    ? '0 20px 20px 20px'
                    : '20px'
                : shownPanel === 'settings'
                  ? '20px 20px 0 20px'
                  : '20px'
            }
            className={cn(
              'absolute inset-x-0 top-2 bottom-0 overflow-hidden rounded-[20px] bg-(--nav-panel)',
              !top && shownPanel === 'settings' && 'rounded-br-none',
              top && shownPanel === 'settings' && 'rounded-tr-none',
              top && shownPanel === 'tags' && 'rounded-tl-none',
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
                      // Capture: an inner list's scroll moves its notches too.
                      onScrollCapture={current ? updatePanelFade : undefined}
                      className={cn(
                        // overflow-x-hidden + wrap-anywhere: a long URL or path wraps
                        // instead of widening the panel and scrolling it sideways.
                        'flex flex-col gap-1 overflow-x-hidden overflow-y-auto overscroll-contain wrap-anywhere [&>*]:shrink-0',
                        // The menu may grow up to 8px below the status
                        // bar: at least 64px, since iOS Safari reports a
                        // 0 safe-area top but still covers the page with
                        // its status bar. The rest is the menu's own rows
                        // and padding and the gap below the dock.
                        // Top-left: the rows above the panel (176) and its
                        // padding (8), with the inset above and below.
                        top &&
                          'max-h-[calc(var(--visual-height,100dvh)-env(safe-area-inset-top)-var(--spacing-nav-inset)*2-184px)]',
                        !top &&
                          !keyboardOpen &&
                          'max-h-[calc(100dvh-max(env(safe-area-inset-top),64px)-env(safe-area-inset-bottom)-196px)]',
                        // Keyboard open: the menu FILLS the visible space,
                        // from 4px under the top of the visible viewport (or
                        // the safe-area top in the home-screen app) to 4px
                        // above the keyboard (the dock's gap). In Safari the
                        // visible viewport already starts below the status
                        // bar while the keyboard is open (measured Dec 13). Fixed height, so
                        // short panels keep empty glass below their rows.
                        // Around the scroll area: open = the outline's 168
                        // (openParams) + the panel's p-1 (8); folded = the
                        // top band's 64 + p-1 (8).
                        !top &&
                          keyboardOpen &&
                          !folded &&
                          'h-[calc(var(--visual-height,100dvh)-max(env(safe-area-inset-top),4px)-4px-176px)]',
                        folded &&
                          'h-[calc(var(--visual-height,100dvh)-max(env(safe-area-inset-top),4px)-4px-72px)]',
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
          aria-controls={activeTab === 'tags' ? NAV_PANEL_ID : undefined}
        >
          {bridge('tags')}
          {startPanel ? (
            <span>{navCopy.menu.getStarted}</span>
          ) : (
            <LabelCount label={navCopy.menu.organize} count={tagsPanel.tagCount} />
          )}
        </button>
        <button
          ref={infoTabRef}
          type="button"
          className={cn(tabClass('info', 'middle'), 'w-[84px]')}
          onClick={() => toggleTab('info')}
          aria-expanded={activeTab === 'info'}
          aria-controls={activeTab === 'info' ? NAV_PANEL_ID : undefined}
        >
          {bridge('info')}
          <span>{navCopy.menu.info}</span>
        </button>
        <button
          ref={cogTabRef}
          type="button"
          className={cn(tabClass('settings', 'end'), 'w-10 justify-center px-0')}
          onClick={() => toggleTab('settings')}
          aria-expanded={activeTab === 'settings'}
          aria-controls={activeTab === 'settings' ? NAV_PANEL_ID : undefined}
          aria-label={navCopy.menu.settings}
        >
          {bridge('settings')}
          <IconWrapper>
            {/* Cog turns 180° while Settings is open and back on close, on the
                morph's duration with an expo.out-like curve. */}
            <span
              className={cn(
                'inline-flex size-full items-center justify-center transition-transform ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none',
                activeTab === 'settings' && 'rotate-180',
              )}
              style={{ transitionDuration: `${NAV_MORPH_DURATION}s` }}
            >
              <IconCog />
            </span>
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
          aria-label={navCopy.menu.closeMenu}
          tabIndex={-1}
          className="fixed inset-0 z-[calc(var(--z-nav)-1)] cursor-default bg-transparent"
          onClick={onClose}
        />
      ) : null}
      <nav
        aria-label={navCopy.menu.navLabel}
        ref={navRef}
        className={cn(DOCK_POSITION_CLASS, 'pointer-events-none w-[320px]')}
      >
        {/* The glass: one layer, clipped to the morphing outline. */}
        <div
          ref={glassRef}
          aria-hidden
          className={cn(
            'pointer-events-none absolute w-[320px] bg-(--nav-glass) backdrop-blur-(--nav-blur)',
            ANCHOR_CLASS,
            // New account: the closed menu pulses to point the way in.
            startPanel && !isOpen && 'animate-guide-pulse motion-reduce:animate-none',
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
              // Under the tab row's first module (Organize), in the close button's row.
              className={cn('absolute size-10', top ? 'top-2 right-[52px]' : 'bottom-2 left-[52px]')}
            >
              <button
                type="button"
                onClick={cycleTheme}
                aria-label={navCopy.menu.switchTheme(THEME_LABELS[currentTheme])}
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
          id={NAV_TOGGLE_ID}
          type="button"
          onClick={isOpen ? onClose : onOpen}
          aria-label={isOpen ? navCopy.menu.closeMenu : navCopy.menu.openMenu}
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

