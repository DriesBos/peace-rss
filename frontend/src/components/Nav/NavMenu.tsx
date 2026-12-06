'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { useTheme } from 'next-themes';
import { toast } from 'sonner';
import { cn } from '@/lib/cn';
import { useKeydown } from '@/hooks/useKeydown';
import { IconWrapper } from '@/components/icons/IconWrapper/IconWrapper';
import { IconClose } from '@/components/icons/IconClose';
import { IconSearch } from '@/components/icons/IconSearch';
import { IconArrowLeft } from '@/components/icons/IconArrowLeft';
import {
  DEFAULT_THEME,
  isThemeOption,
  THEME_LABELS,
  THEME_OPTIONS,
} from '@/lib/theme';
import { NOTIFICATION_COPY } from '@/lib/notificationCopy';
import {
  DOCK_BACK_PATH,
  roundedPolygonPath,
  type Point,
} from '@/lib/nav/shapePath';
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

// Grid: 40px modules, 4px gutter, 8px outer padding (NAV_PADDING).
const PAD = 8;
const ITEM = 40; // one module, also the item height
const MENU_WIDTH = 320; // 7 modules (304) + padding
const TAB_ROW_WIDTH = 260; // 6 modules, items only
const ROW = ITEM + PAD * 2; // 56: a lone item with its padding
const THEME_TOAST_DEBOUNCE_MS = 350;
const CIRCLE_PATH = 'M 28 0 A 28 28 0 1 1 28 56 A 28 28 0 1 1 28 0 Z';
const THEME_SEGMENT_WIDTH = 100; // 2 modules (84) + padding, like the footer's Prev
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

  // Theme: the round button cycles through the themes.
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
    const next =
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

  // The panel row is the only one that changes height; measure it.
  const panelRowRef = useRef<HTMLDivElement | null>(null);
  const [panelHeight, setPanelHeight] = useState(0);
  const hasPanel = isOpen && (isSearching || activeTab !== null);
  useLayoutEffect(() => {
    const node = panelRowRef.current;
    if (!node || !hasPanel) {
      setPanelHeight(0);
      return;
    }
    const update = () => setPanelHeight(node.offsetHeight);
    // Measure right away (before paint) whenever the panel's content changes,
    // so the glass outline never shows one frame at the old height.
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasPanel, portalTarget, activeTab, mode, isSearching]);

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
  }, [hasPanel, portalTarget, activeTab, mode, isSearching, updatePanelFade]);

  // One glass path for the whole open menu. Left side: Search, then the tab
  // row indented by one module, then the theme segment stepping back out,
  // the same indent as the article footer. Bottom: theme segment (2 modules)
  // and close (1 module) with a gap under the tabs.
  const shape = useMemo(() => {
    // Each glass edge sits PAD away from the items on that row.
    const tabTop = PAD + ITEM + PAD + (hasPanel ? panelHeight + PAD : 0);
    const tabBottom = tabTop + ITEM;
    const bottomTop = tabBottom + PAD;
    const height = bottomTop + ROW;
    const tabLeft = MENU_WIDTH - TAB_ROW_WIDTH - 2 * PAD; // one module in
    const points: Point[] = [
      [0, 0],
      [MENU_WIDTH, 0],
      [MENU_WIDTH, height],
      [MENU_WIDTH - ROW, height],
      [MENU_WIDTH - ROW, bottomTop],
      [THEME_SEGMENT_WIDTH, bottomTop],
      [THEME_SEGMENT_WIDTH, height],
      [0, height],
      [0, tabBottom],
      [tabLeft, tabBottom],
      [tabLeft, tabTop],
      [0, tabTop],
    ];
    return { d: roundedPolygonPath(points), width: MENU_WIDTH, height };
  }, [hasPanel, panelHeight]);

  const positionClass = DOCK_POSITION_CLASS;

  if (!portalTarget) return null;

  if (!isOpen) {
    return createPortal(<NavDock back={back} onOpen={onOpen} />, portalTarget);
  }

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

  return createPortal(
    <>
      {/* Tap outside closes the menu. */}
      <button
        type="button"
        aria-label="Close menu"
        tabIndex={-1}
        className="fixed inset-0 z-[calc(var(--z-nav)-1)] cursor-default bg-transparent"
        onClick={onClose}
      />
      <nav
        aria-label="Main"
        className={cn(positionClass, 'w-[320px]')}
        role="dialog"
        aria-modal="false"
      >
        <div className="relative flex flex-col items-end gap-2 p-2">
          <GlassShape d={shape.d} width={shape.width} height={shape.height} className="top-0 right-0" />
          <GridOverlay width={shape.width} height={shape.height} align="right" />

          {/* Search */}
          <div className="relative flex h-10 w-full">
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

          {/* Panel: search results or the active tab */}
          {hasPanel ? (
            <div ref={panelRowRef} className="relative w-full">
              <div
                className={cn(
                  'rounded-[20px] bg-(--nav-panel) p-1',
                  activeTab === 'settings' && 'rounded-br-[4px]',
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
                {isSearching ? (
                  <SearchResults
                    searchMode={searchMode}
                    results={searchResults}
                    total={searchTotal}
                    onOpen={(id) => {
                      onOpenSearchResult(id);
                      onClose();
                    }}
                  />
                ) : mode === 'add' ? (
                  <NavAddFeedPanel {...addPanel} onBack={onCloseAdd} />
                ) : mode === 'edit' ? (
                  <NavEditPanel {...editPanel} onBack={onCloseEdit} />
                ) : activeTab === 'tags' ? (
                  <NavTagsPanel {...tagsPanel} onAfterNavigate={onClose} />
                ) : activeTab === 'info' ? (
                  <NavInfoPanel />
                ) : activeTab === 'settings' ? (
                  <NavSettingsPanel {...settingsPanel} />
                ) : null}
              </div>
              </div>
            </div>
          ) : null}

          {/* Tabs */}
          <div className="relative flex h-10 w-[260px] gap-1">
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

          {/* Bottom: close on the right, theme segment on the left */}
          <div className="relative flex size-10">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close menu"
              aria-expanded
              className={iconButtonClass}
            >
              <IconWrapper>
                <MenuToggleIcon open />
              </IconWrapper>
            </button>
          </div>
          <div className="absolute bottom-2 left-2 size-10">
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
      </nav>
    </>,
    portalTarget,
  );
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
          <GlassShape d={DOCK_BACK_PATH} width={188} height={56} className="top-0 left-0" />
          <GridOverlay width={188} height={56} />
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
