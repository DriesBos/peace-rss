"use client";

import { cn } from "@/lib/cn";
import {
  type CSSProperties,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { AccountMenu } from "@/components/AccountMenu/AccountMenu";
import { useTheme } from "next-themes";
import { useQueryClient } from "@tanstack/react-query";
import { ModalContainer } from "@/components/ModalContainer/ModalContainer";
import { IconEdit } from "@/components/icons/IconEdit";
import { Button } from "@/components/Button/Button";
import { IconPlus } from "@/components/icons/IconPlus";
import { IconStar } from "@/components/icons/IconStar";
import { IconWrapper } from "@/components/icons/IconWrapper/IconWrapper";
import { LabelWithCount } from "@/components/LabelWithCount/LabelWithCount";
import { LabeledSelect } from "@/components/LabeledSelect/LabeledSelect";
import type { Entry, Feed, Tag } from "@/app/_lib/types";
import { toast } from "sonner";
import {
  DEFAULT_FONT_FAMILY,
  FONT_FAMILY_LABELS,
  getAppliedFontFamily,
  isFontFamilyPreference,
  setFontFamily,
  type FontFamilyPreference,
} from "@/lib/fontFamily";
import { NOTIFICATION_COPY } from "@/lib/notificationCopy";
import { useKeydown } from "@/hooks/useKeydown";
import { isProtectedCategoryTitle } from "@/lib/protectedCategories";
import {
  DEFAULT_TYPE_SIZE,
  getAppliedTypeSize,
  isTypeSize,
  setTypeSize,
  TYPE_SIZE_LABELS,
  type TypeSize,
} from "@/lib/typeSize";
import {
  DEFAULT_KOMOREBI_MAIN,
  getAppliedKomorebiMain,
  isKomorebiMainPreference,
  KOMOREBI_MAIN_LABELS,
  setKomorebiMain,
  type KomorebiMainPreference,
} from "@/lib/komorebi";
import {
  DEFAULT_THEME,
  isThemeOption,
  THEME_LABELS,
  THEME_OPTIONS,
  type ThemeOption,
} from "@/lib/theme";
import { IconArrowShortRight } from "../icons/IconArrowShortRight";
import { fetchJson } from "@/app/_lib/fetchJson";
import { readerQueryKeys } from "@/lib/readerQueryKeys";
import { DEV_PAGES, DEV_TOOLS_ENABLED } from "@/lib/devTools";
import {
  isListLayout,
  LIST_LAYOUT_LABELS,
  type ListLayout,
} from "@/lib/listLayout";

type MenuView = "feeds" | "theme" | "settings" | "other" | "dev";

export type MenuModalProps = {
  isOpen: boolean;
  onClose: () => void;
  tags: Tag[];
  feeds: Feed[];
  openEditModal: (type: "feed" | "tag", item: Feed | Tag) => void;
  openAddModal: () => void;
  isLoading: boolean;
  starredEntries: Entry[];
  onToggleEntryStar: (entryId: number) => Promise<void>;
  listLayout: ListLayout;
  onListLayoutChange: (layout: ListLayout) => void;
};

const THEME_TOAST_DEBOUNCE_MS = 350;
const MAX_OPML_FILE_SIZE_BYTES = 5 * 1024 * 1024;

function buildInitialCollapsedCategories(categories: Tag[]) {
  const initialSet = new Set<number | string>();
  initialSet.add("starred");
  initialSet.add("uncategorized");
  categories.forEach((cat) => {
    initialSet.add(cat.id);
  });
  return initialSet;
}

const menuClasses = {
  view: "flex flex-col gap-12 pr-4 pl-gutter-modal",
  categoryGroup:
    "flex flex-col gap-4 pl-[calc(16px+var(--spacing-gutter-modal))]",
  // Feeds under a tag. Opens to its content height with calc-size where the
  // browser has it, else to the tallest panel's height (--feeds-max-height).
  feedsPanel: [
    "pointer-events-none flex flex-col gap-4 overflow-hidden pl-8 opacity-0 [&>div:last-child]:pb-4",
    "transition-opacity duration-200 ease-[ease] data-[open=true]:pointer-events-auto data-[open=true]:opacity-100",
    "supports-[height:calc-size(auto,size)]:h-0 supports-[height:calc-size(auto,size)]:[transition:height_0.24s_ease-in-out,opacity_0.2s_ease-in-out]",
    "supports-[height:calc-size(auto,size)]:data-[open=true]:h-[calc-size(auto,size)]",
    "not-supports-[height:calc-size(auto,size)]:max-h-0 not-supports-[height:calc-size(auto,size)]:[transition:max-height_0.24s_ease-in-out,opacity_0.2s_ease-in-out]",
    "not-supports-[height:calc-size(auto,size)]:data-[open=true]:max-h-[var(--feeds-max-height,9999px)]",
  ].join(" "),
  feedItem: "flex items-center justify-between gap-2 text-body text-fg",
  feedTitle: "truncate",
  lookRow: "flex w-full",
  lookField: "flex flex-auto",
  link: "text-body/[1.25] text-fg no-underline",
} as const;

export function MenuModal({
  isOpen,
  onClose,
  tags,
  feeds,
  openEditModal,
  openAddModal,
  isLoading,
  starredEntries,
  onToggleEntryStar,
  listLayout,
  onListLayoutChange,
}: MenuModalProps) {
  // Feeds are grouped by tag here; a feed with several tags shows up
  // under each of them. Automatic tags belong to posts, not feeds.
  const categories = useMemo(
    () => tags.filter((tag) => tag.kind === "manual"),
    [tags],
  );

  const [activeView, setActiveView] = useState<MenuView>("feeds");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [fontFamily, setFontFamilyChoice] =
    useState<FontFamilyPreference>(DEFAULT_FONT_FAMILY);
  const [komorebiMain, setKomorebiMainChoice] =
    useState<KomorebiMainPreference>(DEFAULT_KOMOREBI_MAIN);
  const [typeSize, setTypeSizeChoice] = useState<TypeSize>(DEFAULT_TYPE_SIZE);
  const { theme, setTheme } = useTheme();
  const queryClient = useQueryClient();
  const opmlFileInputRef = useRef<HTMLInputElement>(null);
  const [selectedOpmlFile, setSelectedOpmlFile] = useState<File | null>(null);
  const [opmlImportLoading, setOpmlImportLoading] = useState(false);
  const [opmlExportLoading, setOpmlExportLoading] = useState(false);

  const handleOpmlFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setSelectedOpmlFile(null);
    if (file && (file.size === 0 || file.size > MAX_OPML_FILE_SIZE_BYTES)) {
      toast.error(
        file.size === 0
          ? "OPML file is empty."
          : "Choose an OPML file no larger than 5 MB.",
      );
      event.target.value = "";
      return;
    }
    setSelectedOpmlFile(file);
  };

  const handleImportOpml = async () => {
    if (!selectedOpmlFile || opmlImportLoading || opmlExportLoading) return;
    setOpmlImportLoading(true);
    try {
      const body = new FormData();
      body.append("file", selectedOpmlFile);
      await fetchJson("/api/opml/import", { method: "POST", body });
      setSelectedOpmlFile(null);
      if (opmlFileInputRef.current) opmlFileInputRef.current.value = "";
      await queryClient.invalidateQueries({ queryKey: readerQueryKeys.all });
      toast.success(
        "Subscriptions imported. Articles may take a moment to arrive; refresh feeds to check.",
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not import subscriptions.",
      );
    } finally {
      setOpmlImportLoading(false);
    }
  };

  const handleExportOpml = async () => {
    if (opmlImportLoading || opmlExportLoading) return;
    setOpmlExportLoading(true);
    try {
      const response = await fetch("/api/opml/export", { cache: "no-store" });
      if (!response.ok) throw new Error("Could not export subscriptions.");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "feeds.opml";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not export subscriptions.",
      );
    } finally {
      setOpmlExportLoading(false);
    }
  };

  const displayTheme =
    typeof theme === "string" && isThemeOption(theme) ? theme : DEFAULT_THEME;
  const hasUserAdjustedCollapse = useRef(false);
  const categoriesListRef = useRef<HTMLDivElement | null>(null);
  const [feedsMaxHeight, setFeedsMaxHeight] = useState(0);
  const themeToastTimeoutRef = useRef<number | null>(null);
  const [collapsedCategories, setCollapsedCategories] = useState<
    Set<number | string>
  >(() => buildInitialCollapsedCategories(categories));

  const resetCollapsedCategories = useCallback(() => {
    hasUserAdjustedCollapse.current = false;
    setCollapsedCategories(buildInitialCollapsedCategories(categories));
  }, [categories]);

  const resetMenuState = useCallback(() => {
    setActiveView("feeds");
    resetCollapsedCategories();
  }, [resetCollapsedCategories]);

  const toggleCategoryCollapse = useCallback((categoryId: number | string) => {
    hasUserAdjustedCollapse.current = true;
    setCollapsedCategories((prev) => {
      const updated = new Set(prev);
      if (updated.has(categoryId)) {
        updated.delete(categoryId);
      } else {
        updated.add(categoryId);
      }
      return updated;
    });
  }, []);

  const handleClose = useCallback(() => {
    onClose();
  }, [onClose]);

  const handleAfterClose = useCallback(() => {
    resetMenuState();
  }, [resetMenuState]);

  useEffect(() => {
    if (!isOpen) {
      hasUserAdjustedCollapse.current = false;
      return;
    }

    setFontFamilyChoice(getAppliedFontFamily());
    setKomorebiMainChoice(getAppliedKomorebiMain());
    setTypeSizeChoice(getAppliedTypeSize());
  }, [isOpen]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    if (hasUserAdjustedCollapse.current) return;

    const desired = buildInitialCollapsedCategories(categories);
    const isSame =
      desired.size === collapsedCategories.size &&
      Array.from(desired).every((key) => collapsedCategories.has(key));

    if (!isSame) {
      setCollapsedCategories(desired);
    }
  }, [isOpen, categories, collapsedCategories]);

  useKeydown(
    (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        handleClose();
      }
    },
    {
      enabled: isOpen,
      target: typeof document !== "undefined" ? document : null,
    },
  );

  useEffect(() => {
    if (!isOpen) return;

    const tick = () => {
      setNowMs(Date.now());
      const msUntilNextMinute = 60_000 - (Date.now() % 60_000);
      timeout = window.setTimeout(tick, msUntilNextMinute);
    };

    let timeout = window.setTimeout(tick, 60_000 - (Date.now() % 60_000));
    return () => window.clearTimeout(timeout);
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (themeToastTimeoutRef.current !== null) {
        window.clearTimeout(themeToastTimeoutRef.current);
      }
    };
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) return;
    if (activeView !== "feeds") return;

    const container = categoriesListRef.current;
    if (!container) return;

    const panels = Array.from(
      container.querySelectorAll<HTMLElement>("[data-feeds-panel]"),
    );
    const maxHeight = panels.reduce(
      (max, panel) => Math.max(max, panel.scrollHeight),
      0,
    );

    setFeedsMaxHeight(maxHeight);
  }, [isOpen, activeView, feeds, categories, starredEntries]);

  const timeParts = useMemo(() => {
    const date = new Date(nowMs);
    const hours24 = date.getHours();
    const period = hours24 >= 12 ? "PM" : "AM";
    const hours12 = ((hours24 + 11) % 12) + 1;

    return {
      hours: String(hours12).padStart(2, "0"),
      minutes: String(date.getMinutes()).padStart(2, "0"),
      period,
    };
  }, [nowMs]);

  const uncategorizedFeeds = useMemo(
    () => feeds.filter((feed) => (feed.tag_ids ?? []).length === 0),
    [feeds],
  );

  const protectedCategoryIds = useMemo(() => {
    return new Set<number>(
      categories
        .filter((cat) => isProtectedCategoryTitle(cat.title))
        .map((cat) => cat.id),
    );
  }, [categories]);

  const nonProtectedFeeds = useMemo(() => {
    if (protectedCategoryIds.size === 0) return feeds;
    return feeds.filter(
      (feed) =>
        !(feed.tag_ids ?? []).some((id) => protectedCategoryIds.has(id)),
    );
  }, [feeds, protectedCategoryIds]);

  const uncategorizedNonProtectedFeeds = useMemo(() => {
    if (protectedCategoryIds.size === 0) return uncategorizedFeeds;
    return uncategorizedFeeds;
  }, [uncategorizedFeeds, protectedCategoryIds]);

  const regularCategories = useMemo(() => {
    if (protectedCategoryIds.size === 0) return categories;
    return categories.filter((cat) => !protectedCategoryIds.has(cat.id));
  }, [categories, protectedCategoryIds]);

  const handleOpenAddModal = useCallback(() => {
    setActiveView("feeds");
    resetCollapsedCategories();
    onClose();
    openAddModal();
  }, [onClose, openAddModal, resetCollapsedCategories]);

  const handleOpenEditModal = useCallback(
    (type: "feed" | "tag", item: Feed | Tag) => {
      setActiveView("feeds");
      resetCollapsedCategories();
      onClose();
      openEditModal(type, item);
    },
    [onClose, openEditModal, resetCollapsedCategories],
  );

  const queueThemeToast = useCallback((label: string) => {
    if (themeToastTimeoutRef.current !== null) {
      window.clearTimeout(themeToastTimeoutRef.current);
    }
    themeToastTimeoutRef.current = window.setTimeout(() => {
      toast(NOTIFICATION_COPY.app.themeChanged(label));
      themeToastTimeoutRef.current = null;
    }, THEME_TOAST_DEBOUNCE_MS);
  }, []);

  const handleThemeChange = useCallback(
    (nextTheme: ThemeOption) => {
      if (nextTheme === theme) return;
      setTheme(nextTheme);
      const label = THEME_LABELS[nextTheme] ?? nextTheme;
      queueThemeToast(label);
    },
    [queueThemeToast, setTheme, theme],
  );

  const themeOptions = useMemo(
    () =>
      THEME_OPTIONS.map((value) => ({
        value,
        label: `${THEME_LABELS[value]}`,
      })),
    [],
  );

  const handleThemeChoiceChange = useCallback(
    (nextTheme: string) => {
      if (!isThemeOption(nextTheme)) return;
      handleThemeChange(nextTheme);
    },
    [handleThemeChange],
  );

  const listLayoutOptions = useMemo(
    () =>
      Object.entries(LIST_LAYOUT_LABELS).map(([value, label]) => ({
        value,
        label,
      })),
    [],
  );

  const handleListLayoutChange = useCallback(
    (next: string) => {
      if (!isListLayout(next)) return;
      onListLayoutChange(next);
    },
    [onListLayoutChange],
  );

  const typeSizeOptions = useMemo(
    () =>
      Object.entries(TYPE_SIZE_LABELS).map(([value, label]) => ({
        value,
        label,
      })),
    [],
  );

  const handleTypeSizeChange = useCallback((nextTypeSize: string) => {
    if (!isTypeSize(nextTypeSize)) return;

    setTypeSizeChoice(nextTypeSize);
    setTypeSize(nextTypeSize);
  }, []);

  const fontFamilyOptions = useMemo(
    () =>
      Object.entries(FONT_FAMILY_LABELS).map(([value, label]) => ({
        value,
        label,
      })),
    [],
  );

  const komorebiMainOptions = useMemo(
    () =>
      Object.entries(KOMOREBI_MAIN_LABELS).map(([value, label]) => ({
        value,
        label,
      })),
    [],
  );

  const handleFontFamilyChange = useCallback((nextFontFamily: string) => {
    if (!isFontFamilyPreference(nextFontFamily)) return;

    setFontFamilyChoice(nextFontFamily);
    setFontFamily(nextFontFamily);
  }, []);

  const handleKomorebiMainChange = useCallback((nextKomorebiMain: string) => {
    if (!isKomorebiMainPreference(nextKomorebiMain)) return;

    setKomorebiMainChoice(nextKomorebiMain);
    setKomorebiMain(nextKomorebiMain);
  }, []);

  return (
    <ModalContainer
      isOpen={isOpen}
      onClose={handleClose}
      onAfterClose={handleAfterClose}
      ariaLabel="Menu"
    >
      <div className="flex w-full flex-col gap-12">
        <div className="flex items-center justify-between gap-4 pr-4 pl-gutter-modal">
          <div className="flex gap-4">
            <Button
              variant="nav"
              type="button"
              active={activeView === "feeds"}
              onClick={() => setActiveView("feeds")}
            >
              <span>Organise</span>
            </Button>
            <Button
              variant="nav"
              type="button"
              active={activeView === "theme"}
              onClick={() => setActiveView("theme")}
            >
              <span>Theme</span>
            </Button>
            <Button
              variant="nav"
              type="button"
              active={activeView === "settings"}
              onClick={() => setActiveView("settings")}
            >
              <span>Settings</span>
            </Button>
            <Button
              variant="nav"
              type="button"
              active={activeView === "other"}
              onClick={() => setActiveView("other")}
            >
              <span>Info</span>
            </Button>
            {DEV_TOOLS_ENABLED && (
              <Button
                variant="nav"
                type="button"
                active={activeView === "dev"}
                onClick={() => setActiveView("dev")}
              >
                <span>Dev</span>
              </Button>
            )}
          </div>
          <LabelWithCount count={timeParts.period}>
            <span>{timeParts.hours}</span>
            <span className="w-[0.45em] animate-blink text-center">:</span>
            <span>{timeParts.minutes}</span>
          </LabelWithCount>
        </div>

        {/* FEEDS VIEW (organise) */}
        {activeView === "feeds" && (
          <div className={menuClasses.view}>
            {/* FEEDS LIST */}
            <div
              className="flex flex-col [&>:is(div,button):first-child]:mb-6"
              ref={categoriesListRef}
              style={
                feedsMaxHeight > 0
                  ? ({
                      "--feeds-max-height": `${feedsMaxHeight}px`,
                    } as CSSProperties)
                  : undefined
              }
            >
              <div
                className="flex w-full cursor-pointer items-center justify-between text-left text-fg"
                onClick={handleOpenAddModal}
              >
                <LabelWithCount as="span" count={nonProtectedFeeds.length}>
                  <span>All feeds</span>
                </LabelWithCount>
                <IconWrapper as="span">
                  <IconPlus />
                </IconWrapper>
              </div>
              {starredEntries.length > 0 && (
                <div className={menuClasses.categoryGroup}>
                  <Button
                    type="button"
                    variant="nav"
                    onClick={() => toggleCategoryCollapse("starred")}
                    disabled={isLoading}
                    active={!collapsedCategories.has("starred")}
                    count={starredEntries.length}
                  >
                    <IconWrapper>
                      <IconPlus />
                    </IconWrapper>
                    <span>Starred</span>
                  </Button>
                  <div
                    className={menuClasses.feedsPanel}
                    data-feeds-panel
                    data-open={!collapsedCategories.has("starred")}
                  >
                    {starredEntries.map((entry) => (
                      <div key={entry.id} className={menuClasses.feedItem}>
                        <span className={menuClasses.feedTitle}>
                          {entry.title}
                        </span>
                        <Button
                          variant="icon"
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation();
                            try {
                              await onToggleEntryStar(entry.id);
                              toast(NOTIFICATION_COPY.app.starRemoved);
                            } catch {
                              toast.error(
                                NOTIFICATION_COPY.app.starRemoveError,
                              );
                            }
                          }}
                          disabled={isLoading}
                          title="Remove from starred"
                          aria-label={`Remove story from starred`}
                        >
                          <IconWrapper>
                            <IconStar />
                          </IconWrapper>
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {regularCategories.map((cat) => {
                const categoryFeeds = nonProtectedFeeds.filter((feed) =>
                  (feed.tag_ids ?? []).includes(cat.id),
                );
                const isCollapsed = collapsedCategories.has(cat.id);

                return (
                  <div key={cat.id} className={menuClasses.categoryGroup}>
                    <div className="flex items-center justify-between">
                      <Button
                        type="button"
                        variant="nav"
                        active={!isCollapsed}
                        icon="plus"
                        onClick={() => toggleCategoryCollapse(cat.id)}
                        disabled={isLoading}
                        count={categoryFeeds.length}
                      >
                        <IconWrapper>
                          <IconPlus />
                        </IconWrapper>
                        <span>{cat.title}</span>
                      </Button>
                      <Button
                        variant="icon"
                        type="button"
                        onClick={() => handleOpenEditModal("tag", cat)}
                        disabled={isLoading}
                        aria-label={`Edit tag ${cat.title}`}
                      >
                        <IconWrapper>
                          <IconEdit />
                        </IconWrapper>
                      </Button>
                    </div>

                    {categoryFeeds.length > 0 ? (
                      <div
                        className={menuClasses.feedsPanel}
                        data-feeds-panel
                        data-open={!isCollapsed}
                      >
                        {categoryFeeds.map((feed) => (
                          <div key={feed.id} className={menuClasses.feedItem}>
                            <span className={menuClasses.feedTitle}>
                              {feed.title}
                            </span>
                            <Button
                              variant="icon"
                              type="button"
                              onClick={() => handleOpenEditModal("feed", feed)}
                              disabled={isLoading}
                              aria-label={`Edit feed ${feed.title}`}
                            >
                              <IconWrapper>
                                <IconEdit />
                              </IconWrapper>
                            </Button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="h-px opacity-10" />
                    )}
                  </div>
                );
              })}

              {uncategorizedNonProtectedFeeds.length > 0 && (
                <div className={menuClasses.categoryGroup}>
                  <Button
                    type="button"
                    variant="nav"
                    onClick={() => toggleCategoryCollapse("uncategorized")}
                    disabled={isLoading}
                    count={uncategorizedNonProtectedFeeds.length}
                    active={!collapsedCategories.has("uncategorized")}
                  >
                    <IconWrapper>
                      <IconPlus />
                    </IconWrapper>
                    <span>Untagged</span>
                  </Button>
                  <div
                    className={menuClasses.feedsPanel}
                    data-feeds-panel
                    data-open={!collapsedCategories.has("uncategorized")}
                  >
                    {uncategorizedNonProtectedFeeds.map((feed) => (
                      <div key={feed.id} className={menuClasses.feedItem}>
                        <span className={menuClasses.feedTitle}>
                          {feed.title}
                        </span>
                        <Button
                          variant="icon"
                          type="button"
                          onClick={() => handleOpenEditModal("feed", feed)}
                          disabled={isLoading}
                          aria-label={`Edit feed ${feed.title}`}
                        >
                          <IconWrapper>
                            <IconEdit />
                          </IconWrapper>
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {activeView === "theme" && (
          <div className={cn(menuClasses.view, "gap-4")}>
            <div className={menuClasses.lookRow}>
              <div className={menuClasses.lookField}>
                <LabeledSelect
                  id="theme-select"
                  value={displayTheme}
                  onChange={handleThemeChoiceChange}
                  options={themeOptions}
                  label="Theme"
                  disabled={isLoading}
                />
              </div>
            </div>

            <div className={menuClasses.lookRow}>
              <div className={menuClasses.lookField}>
                <LabeledSelect
                  id="list-layout-select"
                  value={listLayout}
                  onChange={handleListLayoutChange}
                  options={listLayoutOptions}
                  label="List"
                  disabled={isLoading}
                />
              </div>
            </div>

            <div className={menuClasses.lookRow}>
              <div className={menuClasses.lookField}>
                <LabeledSelect
                  id="type-size-select"
                  value={typeSize}
                  onChange={handleTypeSizeChange}
                  options={typeSizeOptions}
                  placeholder="Select type size"
                  label="Type size"
                  disabled={isLoading}
                />
              </div>
            </div>

            <div className={menuClasses.lookRow}>
              <div className={menuClasses.lookField}>
                <LabeledSelect
                  id="font-family-select"
                  value={fontFamily}
                  onChange={handleFontFamilyChange}
                  options={fontFamilyOptions}
                  label="Typography"
                  disabled={isLoading}
                />
              </div>
            </div>

            <div className={menuClasses.lookRow}>
              <div className={menuClasses.lookField}>
                <LabeledSelect
                  id="komorebi-main-select"
                  value={komorebiMain}
                  onChange={handleKomorebiMainChange}
                  options={komorebiMainOptions}
                  label="Background effect"
                  disabled={isLoading}
                />
              </div>
            </div>
          </div>
        )}

        {activeView === "settings" && (
          <div className={cn(menuClasses.view, "gap-4")}>
            <div className={menuClasses.lookRow}>
              <div className="flex min-h-5 flex-auto items-center justify-between gap-2 overflow-visible text-body/[1.25]">
                <span>Profile</span>
                <AccountMenu />
              </div>
            </div>

            <div
              className="flex flex-col gap-4"
              aria-busy={opmlImportLoading || opmlExportLoading}
            >
              <LabelWithCount count="OPML">
                <span>Subscriptions</span>
              </LabelWithCount>
              <p id="opml-help">
                Import an OPML export from another reader to copy its
                subscriptions. Saved articles and reading history stay in the
                original reader.
              </p>
              <div className="flex items-center gap-4">
                <Button
                  type="button"
                  variant="nav"
                  onClick={handleExportOpml}
                  disabled={isLoading || opmlExportLoading || opmlImportLoading}
                >
                  <span>
                    {opmlExportLoading ? "Exporting..." : "Export OPML"}
                  </span>
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <input
                  ref={opmlFileInputRef}
                  className="text-body text-fg"
                  type="file"
                  aria-label="Choose OPML subscriptions file"
                  aria-describedby="opml-help"
                  accept=".opml,.xml,text/xml,application/xml"
                  onChange={handleOpmlFileChange}
                  disabled={isLoading || opmlExportLoading || opmlImportLoading}
                />
                <Button
                  type="button"
                  variant="nav"
                  onClick={handleImportOpml}
                  disabled={
                    isLoading ||
                    opmlImportLoading ||
                    opmlExportLoading ||
                    !selectedOpmlFile
                  }
                >
                  <span>
                    {opmlImportLoading ? "Importing..." : "Import OPML"}
                  </span>
                </Button>
              </div>
            </div>
          </div>
        )}

        {activeView === "other" && (
          <div className={menuClasses.view}>
            <div className="flex flex-col gap-6">
              <Link
                href="/about"
                className={cn(
                  menuClasses.link,
                  "flex items-center justify-between",
                )}
              >
                <span>About</span>
                <IconWrapper>
                  <IconArrowShortRight />
                </IconWrapper>
              </Link>
              <Link
                href="/updates"
                className={cn(
                  menuClasses.link,
                  "flex items-center justify-between",
                )}
              >
                <span>Updates</span>
                <IconWrapper>
                  <IconArrowShortRight />
                </IconWrapper>
              </Link>
              <Link
                href="/tips"
                className={cn(
                  menuClasses.link,
                  "flex items-center justify-between",
                )}
              >
                <span>Tips</span>
                <IconWrapper>
                  <IconArrowShortRight />
                </IconWrapper>
              </Link>
            </div>

            <div className="mt-auto flex justify-between [&_a]:text-body/[1.25] [&_a]:text-fg [&_a]:no-underline">
              <a href="mailto:hello@driesbos.com?subject=Komorebi Reader">
                Feedback
              </a>
              <a
                href="https://www.instagram.com/dries_bos"
                target="_blank"
                rel="noreferrer"
              >
                IG
              </a>
            </div>
          </div>
        )}

        {DEV_TOOLS_ENABLED && activeView === "dev" && (
          <div className={menuClasses.view}>
            <div className="flex flex-col gap-6">
              {DEV_PAGES.map((page) => (
                <Link
                  key={page.href}
                  href={page.href}
                  className={cn(
                    menuClasses.link,
                    "flex items-center justify-between",
                  )}
                >
                  <span>{page.label}</span>
                  <IconWrapper>
                    <IconArrowShortRight />
                  </IconWrapper>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </ModalContainer>
  );
}
