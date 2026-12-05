"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/Button/Button";
import { IconMenu } from "@/components/icons/IconMenu";
import { IconWrapper } from "@/components/icons/IconWrapper/IconWrapper";
import type { Tag } from "@/app/_lib/types";
import { IconSearch } from "@/components/icons/IconSearch";
import { IconCategories } from "../icons/IconCategories";
import { IconStar } from "../icons/IconStar";

export type TheHeaderProps = {
  isMenuOpen: boolean;
  onOpenMenu: () => void;
  isCategoriesOpen: boolean;
  onToggleCategories: () => void;
  isOffline: boolean;
  tags: Tag[];
  /** Tags that are toggled on; the list shows posts with all of them. */
  selectedTagIds: number[];
  isUnreadView: boolean;
  isAllEntriesView: boolean;
  isStarredView: boolean;
  totalUnreadCount: number;
  totalAllCount: number;
  totalStarredCount: number;
  isLoading: boolean;
  isSearchOpen: boolean;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  onToggleSearch: () => void;
  onSelectUnread: () => void;
  onSelectAll: () => void;
  onSelectStarred: () => void;
  onToggleTag: (tagId: number) => void;
};

export function TheHeader({
  isMenuOpen,
  onOpenMenu,
  isCategoriesOpen,
  onToggleCategories,
  isOffline,
  tags,
  selectedTagIds,
  isUnreadView,
  isAllEntriesView,
  isStarredView,
  totalUnreadCount,
  totalAllCount,
  totalStarredCount,
  isLoading,
  isSearchOpen,
  searchQuery,
  onSearchQueryChange,
  onToggleSearch,
  onSelectUnread,
  onSelectAll,
  onSelectStarred,
  onToggleTag,
}: TheHeaderProps) {
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const [isStuck, setIsStuck] = useState(false);

  useEffect(() => {
    if (!isSearchOpen) return;
    searchInputRef.current?.focus();
    searchInputRef.current?.select();
  }, [isSearchOpen]);

  const syncStickyState = useCallback(() => {
    const header = headerRef.current;
    if (!header) return;

    setIsStuck(header.getBoundingClientRect().top <= 0.5);
  }, []);

  useEffect(() => {
    syncStickyState();

    const onScroll = () => {
      syncStickyState();
    };

    const onResize = () => {
      syncStickyState();
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, [syncStickyState]);

  return (
    <header
      ref={headerRef}
      className={cn(
        "group/header sticky top-0 z-[calc(var(--z-feed)+1)] flex h-[50px] w-full flex-row items-center justify-start overflow-visible",
        "border-b-0 border-b-line bg-transparent data-[stuck=true]:border-b data-[stuck=true]:bg-app",
        "[transition:background-color_var(--duration-slow)_ease,border-bottom-width_var(--duration-fast)_ease]",
      )}
      data-categories-open={isCategoriesOpen}
      data-stuck={isStuck}
    >
      <div
        className={cn(
          "relative flex h-8 flex-none flex-row items-center border-r border-r-transparent",
          "transition-[border-color] duration-(--duration-slow) ease-[ease-in]",
          "group-data-[categories-open=true]/header:border-r-fg",
        )}
      >
        <div className="w-auto pr-2 pl-gutter transition-[width] duration-(--duration-slow) ease-[ease-in]">
          <Button
            type="button"
            variant={"nav"}
            onClick={onOpenMenu}
            aria-haspopup="dialog"
            aria-expanded={isMenuOpen}
            aria-label={isCategoriesOpen ? "Open menu" : undefined}
            data-active={isMenuOpen}
            data-collapse={isCategoriesOpen}
          >
            <IconWrapper>
              <IconMenu />
            </IconWrapper>
            <span>Menu</span>
          </Button>
        </div>
        <div
          className={cn(
            "group/search flex w-auto flex-nowrap items-center pr-4 pl-2 data-[open=true]:h-5",
            "transition-all duration-(--duration-slow) ease-[ease-in]",
          )}
          data-open={isSearchOpen}
        >
          <Button
            type="button"
            variant={"nav"}
            icon="search"
            onClick={onToggleSearch}
            aria-expanded={isSearchOpen}
            aria-controls="header-search-input"
            aria-label={isSearchOpen ? "Close search" : "Open search"}
            data-collapse={isCategoriesOpen || isSearchOpen}
          >
            <IconWrapper>
              <IconSearch />
            </IconWrapper>
            <span>Search</span>
          </Button>
          <input
            id="header-search-input"
            ref={searchInputRef}
            className={cn(
              "relative ml-0 h-5 w-0 max-w-0 min-w-0 overflow-hidden [field-sizing:content]",
              "border-b border-fg-muted text-(length:--text-body) leading-none text-fg outline-none",
              "transition-all duration-(--duration-base) ease-[ease] placeholder:text-fg-muted focus:border-fg",
              "group-data-[open=true]/search:ml-2 group-data-[open=true]/search:w-auto",
              "group-data-[open=true]/search:max-w-[35vw] group-data-[open=true]/search:min-w-[150px]",
            )}
            type="search"
            placeholder="Search.."
            value={searchQuery}
            onChange={(event) => onSearchQueryChange(event.target.value)}
            aria-label="Search entries"
          />
        </div>
      </div>
      <div className="flex h-8 w-full flex-auto flex-row items-center justify-start gap-4 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {!isCategoriesOpen && (
          <div className="px-2 opacity-100 transition-opacity duration-(--duration-fast) ease-[ease-in]">
            <Button
              type="button"
              variant="nav"
              icon="categories"
              onClick={onToggleCategories}
              aria-expanded={isCategoriesOpen}
              aria-controls="header-categories-list"
              aria-label="Toggle tags"
            >
              <IconWrapper>
                <IconCategories />
              </IconWrapper>
              <span>Tags</span>
            </Button>
          </div>
        )}
        {isCategoriesOpen && (
          <ul
            className={cn(
              "flex flex-auto list-none flex-row flex-nowrap items-center justify-start gap-4 pr-6 pl-4",
              "opacity-0 transition-opacity delay-(--duration-fast) duration-(--duration-fast) ease-[ease-in]",
              "group-data-[categories-open=true]/header:opacity-100 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
            )}
            id="header-categories-list"
          >
            <li>
              <Button
                type="button"
                variant="nav"
                active={isUnreadView}
                className={cn(isUnreadView && "text-fg")}
                onClick={onSelectUnread}
                disabled={isLoading}
                count={totalUnreadCount ?? 0}
              >
                <span>Unread</span>
              </Button>
            </li>
            <li>
              <Button
                type="button"
                variant="nav"
                active={isAllEntriesView}
                className={cn(isAllEntriesView && "text-fg")}
                onClick={onSelectAll}
                disabled={isLoading}
                count={totalAllCount ?? 0}
              >
                <span>All</span>
              </Button>
            </li>
            <li>
              <Button
                type="button"
                variant="nav"
                active={isStarredView}
                className={cn(isStarredView && "text-fg")}
                onClick={onSelectStarred}
                disabled={isLoading}
                count={totalStarredCount ?? 0}
              >
                <IconWrapper>
                  <IconStar />
                </IconWrapper>
                <span>Starred</span>
              </Button>
            </li>
            {tags.map((tag) => {
              const isOn = selectedTagIds.includes(tag.id);
              return (
                <li key={tag.id}>
                  <Button
                    type="button"
                    variant="nav"
                    active={isOn}
                    aria-pressed={isOn}
                    data-tag-kind={tag.kind}
                    className={cn(isOn && "text-fg")}
                    onClick={() => onToggleTag(tag.id)}
                    disabled={isLoading}
                    count={tag.total_unread ?? 0}
                  >
                    <span>{tag.title}</span>
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {isOffline && (
        <div className="px-2 text-body/[1.25] text-fg-muted">
          app is offline
        </div>
      )}
    </header>
  );
}
