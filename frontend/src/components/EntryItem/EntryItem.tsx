"use client";

import {
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { readerCopy } from "@/content/reader";
import { useImageLoadState } from "@/hooks/useImageLoadState";
import { cn } from "@/lib/cn";
import { formatMediaLength } from "@/lib/mediaLength";
import { optimizedThumbnail } from "@/lib/thumbnail";
import { FormattedDate } from "../FormattedDate";
import { IconBookmark } from "../icons/IconBookmark";
import { IconHeadphones } from "../icons/IconHeadphones";
import { IconStack } from "../icons/IconStack";
import { IconVideo } from "../icons/IconVideo";

/** How long a mouse rests on a card before its post is loaded ahead. */
const HOVER_INTENT_MS = 80;

type EntryItemProps = {
  /** On the card as data-entry-id / data-feed-id, so scroll can find it. */
  entryId?: number;
  feedId?: number;
  title?: string;
  feedTitle?: string;
  author?: string;
  publishedAt?: string;
  preview?: string;
  thumbnailUrl?: string;
  active?: boolean;
  marked: boolean;
  starred?: boolean;
  /** Stacked layout: posts in this source's stack. Shown when above 1. */
  stackCount?: number;
  /** Video or audio post: an icon (play / headphones) plus its length. */
  media?: "video" | "audio";
  /** Length in minutes, when known; otherwise the icon shows alone. */
  mediaMinutes?: number;
  /** The feed was added in the last 24 hours: a "New" pill after the source. */
  isNewSource?: boolean;
  /** Opens the source's own list (the posts in this stack). */
  onStackClick?: () => void;
  onClick?: () => void;
  /** A finger or cursor is on the card: a good moment to load the post. */
  onIntent?: () => void;
};

export function EntryItem({
  entryId,
  feedId,
  title,
  feedTitle,
  author,
  publishedAt,
  preview,
  thumbnailUrl,
  active,
  marked,
  starred,
  stackCount,
  media,
  mediaMinutes,
  isNewSource,
  onStackClick,
  onClick,
  onIntent,
}: EntryItemProps) {
  // A touch or keyboard focus counts at once; a mouse has to rest on the
  // card briefly, so sweeping across the list loads nothing.
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelHoverIntent = () => {
    if (hoverTimerRef.current === null) return;
    clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = null;
  };
  useEffect(() => cancelHoverIntent, []);
  const onPointerEnter = (event: ReactPointerEvent) => {
    if (!onIntent) return;
    if (event.pointerType !== "mouse") {
      onIntent();
      return;
    }
    cancelHoverIntent();
    hoverTimerRef.current = setTimeout(onIntent, HOVER_INTENT_MS);
  };
  // Resized through the image optimizer; if that fails (blocked host,
  // odd format), fall back to the original file once.
  const [optimizeFailedFor, setOptimizeFailedFor] = useState<string | null>(
    null,
  );
  const optimized =
    thumbnailUrl && optimizeFailedFor !== thumbnailUrl
      ? optimizedThumbnail(thumbnailUrl)
      : null;
  const thumbnailSrc = optimized?.src ?? thumbnailUrl;
  const {
    state: thumbnailState,
    dataLoading: thumbnailLoading,
    attachImage: attachThumbnail,
    onLoad: onThumbnailLoad,
    onError: onImageError,
  } = useImageLoadState(thumbnailSrc);
  const onThumbnailError = () => {
    if (optimized && thumbnailUrl) setOptimizeFailedFor(thumbnailUrl);
    else onImageError();
  };
  const hasMetaPrefix = Boolean(publishedAt);
  const hasSourceMeta = Boolean(author || feedTitle);
  // YouTube feeds are named after their channel, which is also the post's
  // author: show the name once instead of "X, X".
  const sameName =
    author && feedTitle && author.trim().toLowerCase() === feedTitle.trim().toLowerCase();
  const sourceText =
    author && feedTitle && !sameName ? `${author}, ${feedTitle}` : feedTitle || author;
  const mediaLength = media ? formatMediaLength(mediaMinutes) : undefined;
  const isStack = typeof stackCount === "number" && stackCount > 1;
  // Read and not saved: dim the card.
  const dimmed = marked && !starred;

  return (
    // The title is the card's one button; its ::after stretches over the
    // whole card, so a click anywhere opens the post. The ring is drawn on
    // the card. The stack label sits above that layer (z-1).
    <article
      className={cn(
        "relative flex flex-row items-start gap-1",
        "has-[[data-open]:focus-visible]:outline-1 has-[[data-open]:focus-visible]:outline-offset-4 has-[[data-open]:focus-visible]:outline-(--focus-color)",
      )}
      data-entry-id={entryId}
      data-feed-id={feedId}
      data-active={active}
      data-marked={marked ? "true" : "false"}
      data-starred={starred ? "true" : "false"}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-col gap-1">
          <h2 className={cn(dimmed && "text-fg-faint")}>
            <button
              type="button"
              data-open
              onClick={onClick}
              onPointerEnter={onPointerEnter}
              onPointerLeave={cancelHoverIntent}
              onFocus={onIntent}
              aria-current={active ? "true" : undefined}
              title={title}
              className="cursor-pointer text-left outline-none after:absolute after:inset-0 after:content-['']"
            >
              {/* Max 3 lines in the list; the article shows the full title. */}
              <span className="line-clamp-3">{title}</span>
              {marked ? <span className="sr-only">{readerCopy.entry.read}</span> : null}
              {starred ? <span className="sr-only">{readerCopy.entry.saved}</span> : null}
              {isNewSource ? <span className="sr-only">{readerCopy.entry.newSourceLabel}</span> : null}
            </button>
          </h2>
          <div
            className={cn(
              "pl-indent text-small text-fg-muted",
              "[&_:is(p,i,span)]:inline [&_:is(p,i,span):not(.sr-only)]:w-full [&_:is(p,i,span)]:text-small",
              dimmed && "text-fg-faint",
            )}
          >
            {publishedAt ? (
              <span>
                <FormattedDate date={publishedAt} />
              </span>
            ) : null}
            {hasMetaPrefix && hasSourceMeta ? <span>{" — "}</span> : null}
            {hasSourceMeta ? (
              <span>
                {readerCopy.entry.by} <i>{sourceText}</i>
              </span>
            ) : null}
            {media ? (
              // Video or audio post: icon + length, styled like the stack label.
              <span
                className={cn(
                  "ml-[6px] inline-flex! w-auto! items-center gap-[3px] align-baseline whitespace-nowrap text-fg",
                  "[&_svg]:size-[0.9em] [&_svg]:shrink-0 [&_svg]:self-center",
                  dimmed && "text-fg-faint",
                )}
              >
                {media === "video" ? <IconVideo /> : <IconHeadphones />}
                {mediaLength ? <span aria-hidden="true">{mediaLength}</span> : null}
                <span className="sr-only">{readerCopy.entry.mediaLabel(media, mediaLength)}</span>
              </span>
            ) : null}
            {isNewSource ? (
              // Feed added in the last day: a solid pill in the user's accent
              // (Settings > Accent).
              <span
                aria-hidden="true"
                className={cn(
                  "ml-[6px] inline-block! w-auto! rounded-full bg-(--content-accent-fill) shadow-[inset_0_0_0_1px_var(--content-accent)] px-[6px] pt-[5px] pb-[4px] align-[0.1em] leading-none [text-box:trim-both_ex_alphabetic] text-[12px]! lowercase whitespace-nowrap text-(--content-accent-fg)!",
                )}
              >
                {readerCopy.entry.newSource}
              </span>
            ) : null}
            {starred ? (
              // Saved: a small filled bookmark (the title carries the sr-only text).
              <span
                aria-hidden="true"
                className="ml-[6px] inline-flex! w-auto! items-center align-[-0.1em] text-fg [&_svg]:size-[0.9em] [&_svg]:shrink-0"
              >
                <IconBookmark filled />
              </span>
            ) : null}
            {isStack ? (
              <button
                type="button"
                className={cn(
                  "relative z-1 -my-3 mr-0 ml-[2px] inline-flex w-auto cursor-pointer items-center gap-[3px] border-0 bg-none px-[6px] py-3",
                  "align-baseline text-small whitespace-nowrap text-fg",
                  "hover:[&_span]:underline hover:[&_span]:underline-offset-2 disabled:cursor-default",
                  "[&_svg]:size-[0.9em] [&_svg]:shrink-0",
                  dimmed && "text-fg-faint",
                )}
                aria-label={readerCopy.entry.stackLabel(stackCount, feedTitle ?? readerCopy.entry.thisSource)}
                onClick={(event) => {
                  // The card opens the newest post; the label opens the stack.
                  event.stopPropagation();
                  onStackClick?.();
                }}
                disabled={!onStackClick}
              >
                <IconStack />
                <span aria-hidden="true">{readerCopy.entry.stack(stackCount)}</span>
              </button>
            ) : null}
          </div>
        </div>
        {preview && (
          <p
            className={cn(
              "line-clamp-3 text-small text-fg-muted",
              dimmed && "text-fg-faint",
            )}
          >
            {preview}
          </p>
        )}
      </div>
      {thumbnailUrl && thumbnailState !== "error" && (
        <div
          className={cn(
            "relative aspect-4/3 w-[108px] shrink-0 overflow-hidden rounded-sm [@media(max-width:745px)]:w-[27vw]",
            "[&_img]:block [&_img]:size-full [&_img]:object-cover",
            dimmed && "opacity-25",
          )}
          data-loading={thumbnailLoading}
          data-media
        >
          {/* Plain img with an optimizer srcSet: next/image needs fixed sizes. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={thumbnailSrc}
            srcSet={optimized?.srcSet}
            sizes={optimized ? "(max-width: 745px) 27vw, 108px" : undefined}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            ref={attachThumbnail}
            onLoad={onThumbnailLoad}
            onError={onThumbnailError}
          />
        </div>
      )}
    </article>
  );
}
