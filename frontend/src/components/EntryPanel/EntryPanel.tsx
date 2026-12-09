"use client";

import { createElement, useEffect, useMemo, useRef, useState } from "react";
import { readerCopy } from "@/content/reader";
import type { CSSProperties, ImgHTMLAttributes, ReactNode } from "react";
import { Loader } from "@/components/Loader/Loader";
import { useImageLoadState } from "@/hooks/useImageLoadState";
import {
  ArticleView,
  type ArticlePhase,
} from "@/components/ArticleView/ArticleView";
import { FormattedDate } from "@/components/FormattedDate";
import { cn } from "@/lib/cn";
import { ScrollToTop } from "@/components/ScrollToTop/ScrollToTop";
import { entryCardSelector } from "@/lib/scrollAnchor";
import type { Entry, Feed, Tag } from "@/app/_lib/types";
import { EntryFooterCard } from "@/components/Nav/EntryFooterCard";
import { AudioCard } from "@/components/AudioCard/AudioCard";
import { titleFromUrl } from "@/lib/audioPlayer";
import { extractYouTubeVideoId, getYouTubeEmbedUrl } from "@/lib/youtube";
import {
  extractImageSrcSetFromElement,
  extractImageUrlFromElement,
  extractThumbnailFromHtml,
  resolveAbsoluteUrl,
} from "@/lib/entryThumbnail";

type LazyEntryContent = {
  nodes: ReactNode[];
  leadImage: LeadImageData | null;
};

type LeadImageData = {
  url: string;
  width?: number;
  height?: number;
};

type YouTubeInlineProps = {
  videoId: string;
  href?: string;
  title?: string;
  onOpenLink?: () => void;
};

const SWIPE_THRESHOLD_PX = 60;
const SWIPE_MAX_VERTICAL_PX = 50;

function YouTubeInline({
  videoId,
  href,
  title,
  onOpenLink,
}: YouTubeInlineProps) {
  const embedUrl = getYouTubeEmbedUrl(videoId);

  return (
    <div className="entry-youtube">
      <div className="entry-youtube-player">
        <iframe
          className="entry-youtube-iframe"
          src={embedUrl}
          title={title || readerCopy.article.youtubeVideo}
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
      {href ? (
        <a
          className="entry-youtube-link"
          href={href}
          target="_blank"
          rel="noreferrer"
          onClick={onOpenLink}
          onAuxClick={onOpenLink}
        >
          {readerCopy.article.openOnYouTube}
        </a>
      ) : null}
    </div>
  );
}

function resolveUrl(value: string, baseUrl?: string): string {
  if (!baseUrl) return value;

  try {
    return new URL(value, baseUrl).href;
  } catch {
    return value;
  }
}

function resolveSrcSet(value: string, baseUrl?: string): string {
  if (!baseUrl) return value;

  return value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [url, ...rest] = part.split(/\s+/);
      const resolvedUrl = resolveUrl(url ?? "", baseUrl);
      return [resolvedUrl, ...rest].join(" ");
    })
    .join(", ");
}

function useLazyEntryContent(html?: string, baseUrl?: string) {
  return useMemo<LazyEntryContent | null>(() => {
    const canUseDom =
      typeof window !== "undefined" && typeof window.DOMParser !== "undefined";

    if (!html || !canUseDom) return null;

    try {
      const parser = new window.DOMParser();
      const doc = parser.parseFromString(html, "text/html");
      const leadImage = extractLeadImage(doc, baseUrl);
      leadImage?.cleanup?.();
      return {
        nodes: convertDocToReactNodes(doc, baseUrl),
        leadImage: leadImage
          ? {
              url: leadImage.url,
              width: leadImage.width,
              height: leadImage.height,
            }
          : null,
      };
    } catch {
      return null;
    }
  }, [html, baseUrl]);
}

type ExtractedLeadImage = {
  url: string;
  width?: number;
  height?: number;
  cleanup?: () => void;
};

function extractLeadImage(
  doc: Document,
  baseUrl?: string,
): ExtractedLeadImage | null {
  const blocks = Array.from(doc.body.children).slice(0, 4);

  for (const block of blocks) {
    const tagName = block.tagName.toLowerCase();

    let img: HTMLImageElement | null = null;
    let elementToRemove: Element | null = null;

    if (tagName === "img") {
      img = block as HTMLImageElement;
      elementToRemove = block;
    } else {
      img = block.querySelector("img") as HTMLImageElement | null;
      if (img) {
        const hasNonWhitespaceText = Boolean(block.textContent?.trim());
        const childElements = Array.from(block.children);
        const hasOnlyImageElement =
          childElements.length === 1 && childElements[0] === img;

        if (!hasNonWhitespaceText && hasOnlyImageElement) {
          elementToRemove = block;
        } else {
          img = null;
        }
      }
    }

    if (img) {
      const src = extractImageUrlFromElement(img);
      if (!src) continue;

      const widthAttr = img.getAttribute("width");
      const heightAttr = img.getAttribute("height");
      const parsedWidth = widthAttr ? Number.parseInt(widthAttr, 10) : NaN;
      const parsedHeight = heightAttr ? Number.parseInt(heightAttr, 10) : NaN;

      const resolvedUrl = resolveUrl(src, baseUrl);

      return {
        url: resolvedUrl,
        width:
          Number.isFinite(parsedWidth) && parsedWidth > 0
            ? parsedWidth
            : undefined,
        height:
          Number.isFinite(parsedHeight) && parsedHeight > 0
            ? parsedHeight
            : undefined,
        cleanup: elementToRemove
          ? () => {
              elementToRemove.remove();
            }
          : undefined,
      };
    }
  }

  return null;
}

function convertDocToReactNodes(doc: Document, baseUrl?: string): ReactNode[] {
  return Array.from(doc.body.childNodes)
    .map((node, index) =>
      transformNodeToReact(node, `entry-node-${index}`, baseUrl),
    )
    .filter(
      (child): child is ReactNode => child !== null && child !== undefined,
    );
}

const VOID_ELEMENTS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

type ElementProps = Record<string, unknown> & {
  className?: string;
  style?: CSSProperties;
};

function transformNodeToReact(
  node: ChildNode,
  key: string,
  baseUrl?: string,
): ReactNode | null {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }

  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const element = node as HTMLElement;
  const tagName = element.tagName.toLowerCase();

  if (tagName === "script" || tagName === "style") {
    return null;
  }

  if (tagName === "p" || tagName === "div") {
    const hasNonWhitespaceText = Array.from(element.childNodes).some(
      (child) =>
        child.nodeType === Node.TEXT_NODE && Boolean(child.textContent?.trim()),
    );
    const childElements = Array.from(element.children);
    if (!hasNonWhitespaceText && childElements.length === 1) {
      const onlyChild = childElements[0] as HTMLElement;
      if (onlyChild.tagName.toLowerCase() === "a") {
        const rawHref = onlyChild.getAttribute("href") ?? "";
        const resolvedHref = rawHref ? resolveUrl(rawHref, baseUrl) : "";
        const videoId = rawHref ? extractYouTubeVideoId(resolvedHref) : null;
        if (videoId) {
          return (
            <YouTubeInline
              key={key}
              videoId={videoId}
              href={resolvedHref}
              title={onlyChild.textContent ?? undefined}
            />
          );
        }
      }
    }
  }

  if (tagName === "iframe") {
    const src = element.getAttribute("src") ?? "";
    const videoId = extractYouTubeVideoId(src);
    if (!videoId) return null;
    return <YouTubeInline key={key} videoId={videoId} />;
  }

  if (tagName === "img") {
    return createLazyImageElement(element as HTMLImageElement, key, baseUrl);
  }

  const props = buildElementProps(element, { baseUrl });

  if (VOID_ELEMENTS.has(tagName)) {
    return createElement(tagName, { ...props, key });
  }

  const children = Array.from(element.childNodes).map((child, childIndex) =>
    transformNodeToReact(child, `${key}-${childIndex}`, baseUrl),
  );

  return createElement(tagName, { ...props, key }, children);
}

function buildElementProps(
  element: Element,
  options: { omit?: string[]; baseUrl?: string } = {},
): ElementProps {
  const props: ElementProps = {};
  const omit = new Set(
    (options.omit ?? []).map((attrName) => attrName.toLowerCase()),
  );

  Array.from(element.attributes).forEach((attr) => {
    const lowerName = attr.name.toLowerCase();
    if (omit.has(lowerName)) {
      return;
    }

    if (lowerName.startsWith("on")) {
      return;
    }

    if (lowerName === "style") {
      const styleObj = styleStringToObject(attr.value);
      if (styleObj) {
        props.style = { ...(props.style ?? {}), ...styleObj };
      }
      return;
    }

    if (
      lowerName === "data-srcset" &&
      element.tagName.toLowerCase() === "source" &&
      !props.srcSet
    ) {
      props.srcSet = attr.value;
      return;
    }

    const mappedName = mapAttributeName(attr.name);

    if (mappedName === "href") {
      const rawHref = attr.value.trim();
      if (/^javascript:/i.test(rawHref)) {
        return;
      }
      props[mappedName] = options.baseUrl
        ? resolveUrl(rawHref, options.baseUrl)
        : rawHref;
      return;
    }

    if (mappedName === "className") {
      props.className = props.className
        ? `${props.className} ${attr.value}`
        : attr.value;
      return;
    }

    props[mappedName] = attr.value;
  });

  return props;
}

function createLazyImageElement(
  element: HTMLImageElement,
  key: string,
  baseUrl?: string,
): ReactNode | null {
  const src = extractImageUrlFromElement(element);

  if (!src) {
    return null;
  }

  const baseProps = buildElementProps(element, {
    omit: [
      "src",
      "srcset",
      "sizes",
      "data-src",
      "data-srcset",
      "data-lazy-src",
      "data-original",
    ],
  });

  const {
    className: htmlClassName,
    style: htmlStyle,
    ...restProps
  } = baseProps;

  const combinedClassName = ["entry-image", htmlClassName]
    .filter(Boolean)
    .join(" ")
    .trim();

  const mergedStyle: CSSProperties = {
    ...(htmlStyle ?? {}),
  };

  if (!mergedStyle.transition) {
    mergedStyle.transition = "opacity 0.6s ease-in-out";
  }

  const resolvedSrc = resolveUrl(src, baseUrl);
  const srcSet = extractImageSrcSetFromElement(element);
  const resolvedSrcSet = srcSet ? resolveSrcSet(srcSet, baseUrl) : null;
  const sizes = element.getAttribute("sizes");
  const alt = element.getAttribute("alt") ?? "";
  const loadingAttr = element.getAttribute("loading");
  const loading: "lazy" | "eager" = loadingAttr === "eager" ? "eager" : "lazy";
  const decodingAttr = element.getAttribute("decoding");
  const decoding: "async" | "auto" | "sync" =
    decodingAttr === "auto" || decodingAttr === "sync" ? decodingAttr : "async";

  const inPicture = element.parentElement?.tagName.toLowerCase() === "picture";
  const width = Number(element.getAttribute("width")) || undefined;
  const height = Number(element.getAttribute("height")) || undefined;

  return (
    <ArticleImage
      key={key}
      framed={!inPicture}
      aspectRatio={width && height ? `${width} / ${height}` : undefined}
      {...restProps}
      src={resolvedSrc}
      alt={alt}
      srcSet={resolvedSrcSet ?? undefined}
      sizes={sizes ?? undefined}
      loading={loading as "lazy" | "eager"}
      decoding={decoding as "async" | "auto" | "sync"}
      referrerPolicy="no-referrer"
      className={combinedClassName || undefined}
      style={Object.keys(mergedStyle).length ? mergedStyle : {}}
    />
  );
}

type ArticleImageProps = ImgHTMLAttributes<HTMLImageElement> & {
  framed: boolean;
  aspectRatio?: string;
};

// Article image on a pulsing data-loading surface until it loads.
// Images inside <picture> stay unwrapped so <source> keeps working.
function ArticleImage({ framed, aspectRatio, ...imgAttrs }: ArticleImageProps) {
  const { dataLoading, attachImage, onLoad, onError } = useImageLoadState(
    typeof imgAttrs.src === "string" ? imgAttrs.src : undefined,
  );
  const img = (
    // Native img is more reliable here than next/image for arbitrary article HTML.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt=""
      {...imgAttrs}
      ref={attachImage}
      onLoad={onLoad}
      onError={onError}
    />
  );
  if (!framed) return img;
  return (
    <span
      className="entry-image-frame"
      data-loading={dataLoading}
      style={aspectRatio ? { aspectRatio } : undefined}
    >
      {img}
    </span>
  );
}

function styleStringToObject(value: string): CSSProperties | undefined {
  const declarations = value
    .split(";")
    .map((declaration) => declaration.trim())
    .filter(Boolean);

  if (declarations.length === 0) {
    return undefined;
  }

  const styleObject: Record<string, string> = {};

  declarations.forEach((declaration) => {
    const separatorIndex = declaration.indexOf(":");
    if (separatorIndex === -1) {
      return;
    }

    const property = declaration.slice(0, separatorIndex).trim();
    const rawValue = declaration.slice(separatorIndex + 1).trim();

    if (!property || !rawValue) {
      return;
    }

    const camelCased = property.startsWith("--")
      ? property
      : property.replace(/-([a-z])/g, (_, char) => char.toUpperCase());

    styleObject[camelCased] = rawValue;
  });

  return Object.keys(styleObject).length
    ? (styleObject as CSSProperties)
    : undefined;
}

function mapAttributeName(name: string): string {
  const normalized = name.toLowerCase();

  switch (normalized) {
    case "class":
      return "className";
    case "for":
      return "htmlFor";
    case "http-equiv":
      return "httpEquiv";
    case "accept-charset":
      return "acceptCharset";
    case "maxlength":
      return "maxLength";
    case "tabindex":
      return "tabIndex";
    case "readonly":
      return "readOnly";
    case "colspan":
      return "colSpan";
    case "rowspan":
      return "rowSpan";
    case "frameborder":
      return "frameBorder";
    case "allowfullscreen":
      return "allowFullScreen";
    case "srcset":
      return "srcSet";
    case "referrerpolicy":
      return "referrerPolicy";
    case "crossorigin":
      return "crossOrigin";
    case "allowtransparency":
      return "allowTransparency";
    case "datetime":
      return "dateTime";
    case "xlink:href":
      return "xlinkHref";
    case "xml:space":
      return "xmlSpace";
    default:
      // data-*/aria-* stay hyphenated; other hyphenated attributes (mostly
      // SVG presentation ones like clip-path or stroke-width) are camelCase
      // in React.
      if (
        normalized.includes("-") &&
        !normalized.startsWith("data-") &&
        !normalized.startsWith("aria-")
      ) {
        return normalized.replace(/-([a-z])/g, (_, char) => char.toUpperCase());
      }
      return name;
  }
}

export type EntryPanelProps = {
  entry: Entry | null;
  feedsById: Map<number, Feed>;
  tags: Tag[];
  /** Tags a person can put on an article (footer "edit"). */
  assignableTags: Tag[];
  onToggleTag: (tagId: number, on: boolean) => void;
  /** Footer tag tap: back to the feed with only that tag on. */
  onFilterByTag: (tagId: number) => void;
  onToggleStar: () => void;
  onOpenExternalLink: () => void;
  onFetchOriginal: () => void;
  fetchingOriginal: boolean;
  originalFetchStatus?: "success" | "error";
  onSetStatus: (status: "read" | "unread") => void;
  /** Footer "Unsubscribe": drop the article's feed (after a confirm). */
  onUnsubscribe: () => Promise<boolean>;
  onNavigatePrev: () => void;
  onNavigateNext: () => void;
  hasPrev: boolean;
  hasNext: boolean;
  isTogglingStar: boolean;
  isUpdatingStatus: boolean;
  phase: ArticlePhase;
  onPhaseChange: (phase: ArticlePhase) => void;
};

export function EntryPanel({
  entry,
  feedsById,
  tags,
  assignableTags,
  onToggleTag,
  onFilterByTag,
  onToggleStar,
  onOpenExternalLink,
  onFetchOriginal,
  fetchingOriginal,
  originalFetchStatus,
  onSetStatus,
  onNavigatePrev,
  onNavigateNext,
  onUnsubscribe,
  hasPrev,
  hasNext,
  isTogglingStar,
  isUpdatingStatus,
  phase,
  onPhaseChange,
}: EntryPanelProps) {
  const [displayEntry, setDisplayEntry] = useState<Entry | null>(entry);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastEntryIdRef = useRef<number | null>(null);
  const currentEntry = entry ?? displayEntry;
  const entryId = currentEntry?.id ?? null;
  const lazy = useLazyEntryContent(currentEntry?.content, currentEntry?.url);
  const selectedIsStarred = Boolean(currentEntry?.starred);
  const [pinnedLeadImage, setPinnedLeadImage] = useState<LeadImageData | null>(
    null,
  );
  const [isPinnedLeadImageErrored, setIsPinnedLeadImageErrored] =
    useState(false);
  const {
    dataLoading: leadImageLoading,
    attachImage: attachLeadImage,
    onLoad: onLeadImageLoad,
    onError: onLeadImageError,
  } = useImageLoadState(pinnedLeadImage?.url);
  const content = currentEntry?.content?.trim() ?? "";
  const hasContent = Boolean(content);
  const sourceFeedTitle =
    currentEntry?.feed_title ??
    currentEntry?.feed?.title ??
    (currentEntry ? feedsById.get(currentEntry.feed_id)?.title : undefined);
  const hasSourceMeta = Boolean(sourceFeedTitle || currentEntry?.author);
  const originalFetchFailed = originalFetchStatus === "error";
  const showContent = hasContent;
  const showLoading = Boolean(currentEntry) && fetchingOriginal && !showContent;

  // Keep the last entry on screen while the panel animates closed.
  if (entry && entry !== displayEntry) setDisplayEntry(entry);

  const handleExternalLinkIntent = (event: { target: EventTarget | null }) => {
    if (!(event.target instanceof Element)) return;
    const anchor = event.target.closest("a[href]");
    if (!anchor) return;
    onOpenExternalLink();
  };

  const leadImage = lazy?.leadImage ?? null;
  const fallbackThumbnailUrl = useMemo(() => {
    const extracted = extractThumbnailFromHtml(currentEntry?.content);
    return resolveAbsoluteUrl(extracted, currentEntry?.url);
  }, [currentEntry?.content, currentEntry?.url]);
  const preferredThumbnail = useMemo<LeadImageData | null>(() => {
    if (leadImage) {
      const leadImageUrl = leadImage.url.trim();
      if (leadImageUrl) {
        return {
          url: leadImageUrl,
          width: leadImage.width,
          height: leadImage.height,
        };
      }
    }

    const fallbackUrl = fallbackThumbnailUrl?.trim();
    if (fallbackUrl) {
      return { url: fallbackUrl };
    }

    return null;
  }, [fallbackThumbnailUrl, leadImage]);

  // Pins the lead image per entry; it settles once the lazy content has
  // parsed, so this follows a ref, not render-time state.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const isEntryChanged = lastEntryIdRef.current !== entryId;
    if (isEntryChanged) {
      lastEntryIdRef.current = entryId;
      setPinnedLeadImage(preferredThumbnail);
      setIsPinnedLeadImageErrored(false);
      return;
    }

    if (!preferredThumbnail) return;

    setIsPinnedLeadImageErrored(false);
    setPinnedLeadImage((current) => {
      if (
        current?.url === preferredThumbnail.url &&
        current.width === preferredThumbnail.width &&
        current.height === preferredThumbnail.height
      ) {
        return current;
      }
      return {
        url: preferredThumbnail.url,
        width: preferredThumbnail.width,
        height: preferredThumbnail.height,
      };
    });
  }, [entryId, preferredThumbnail]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (entryId === null) return;

    const node = rootRef.current;
    if (!node) return;

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      const touch = event.touches[0];
      if (!touch) return;
      swipeStartRef.current = { x: touch.clientX, y: touch.clientY };
    };

    const onTouchEnd = (event: TouchEvent) => {
      const swipeStart = swipeStartRef.current;
      swipeStartRef.current = null;

      if (!swipeStart) return;
      const touch = event.changedTouches?.[0];
      if (!touch) return;

      const deltaX = touch.clientX - swipeStart.x;
      const deltaY = touch.clientY - swipeStart.y;

      if (
        Math.abs(deltaX) < SWIPE_THRESHOLD_PX ||
        Math.abs(deltaY) > SWIPE_MAX_VERTICAL_PX
      ) {
        return;
      }

      if (deltaX < 0 && hasNext) {
        onNavigateNext();
      } else if (deltaX > 0 && hasPrev) {
        onNavigatePrev();
      }
    };

    const onTouchCancel = () => {
      swipeStartRef.current = null;
    };

    node.addEventListener("touchstart", onTouchStart, { passive: true });
    node.addEventListener("touchend", onTouchEnd, { passive: true });
    node.addEventListener("touchcancel", onTouchCancel);

    return () => {
      node.removeEventListener("touchstart", onTouchStart);
      node.removeEventListener("touchend", onTouchEnd);
      node.removeEventListener("touchcancel", onTouchCancel);
    };
  }, [entryId, phase, hasNext, hasPrev, onNavigateNext, onNavigatePrev]);

  return (
    <ArticleView
      isOpen={!!entry}
      phase={phase}
      onPhaseChange={onPhaseChange}
      onAfterClose={() => setDisplayEntry(null)}
      ariaLabel={readerCopy.article.label}
      focusRef={headingRef}
      anchorSelector={entry ? entryCardSelector(entry.id) : null}
    >
      {/* The window scrolls the article: back to the top on prev/next. */}
      <ScrollToTop
        triggerKey={currentEntry?.id}
        isActive={phase === "open"}
        behavior="instant"
      />
      {currentEntry && (
        // Full-width query container: article images break out of the
        // 720px column against it (see .entry-content.css, 100cqw).
        // overflow-x-clip: nothing in a feed's HTML can widen the page.
        <div className="@container flex grow flex-col overflow-x-clip">
        <div
          ref={rootRef}
          // Landscape/desktop: one centred 720px reading column (title,
          // image, copy and footer).
          className="relative flex grow flex-col gap-section bg-app select-auto tablet:mx-auto tablet:w-full tablet:max-w-[720px]"
        >
          <div className="flex flex-col gap-1 px-gutter">
            <h1 ref={headingRef} tabIndex={-1} className="outline-none">
              {currentEntry.title || "(untitled)"}
            </h1>
            <div className="flex gap-2 pl-indent text-small text-fg-muted [&_:is(p,i,span)]:text-small">
              {hasSourceMeta || currentEntry.published_at ? (
                <>
                  {currentEntry.published_at && (
                    <p>
                      <FormattedDate date={currentEntry.published_at} />
                    </p>
                  )}
                  {hasSourceMeta ? (
                    <p>
                      <i>
                        {currentEntry.author && readerCopy.article.byAuthor(currentEntry.author)}
                        {sourceFeedTitle ?? ""}
                      </i>
                    </p>
                  ) : null}
                </>
              ) : null}
            </div>
          </div>

          {currentEntry.audio?.length ? (
            <div className="flex flex-col gap-2 px-gutter">
              {currentEntry.audio.map((file, index, files) => (
                <AudioCard
                  key={file.url}
                  track={{
                    url: file.url,
                    // Feeds give files no title: one file is the episode
                    // itself, several get their file names.
                    title:
                      files.length === 1
                        ? currentEntry.title || readerCopy.article.episode
                        : titleFromUrl(file.url) ||
                          `${currentEntry.title || "Audio"} (${index + 1})`,
                    entryId: currentEntry.id,
                    feedTitle: sourceFeedTitle ?? undefined,
                  }}
                />
              ))}
            </div>
          ) : null}

          {pinnedLeadImage && !isPinnedLeadImageErrored ? (
            <div
              className="entry-lead"
              data-loading={leadImageLoading}
              style={
                pinnedLeadImage.width && pinnedLeadImage.height
                  ? {
                      aspectRatio: `${pinnedLeadImage.width} / ${pinnedLeadImage.height}`,
                    }
                  : undefined
              }
            >
              {/* ponytail: RSS lead images use arbitrary hosts; keep plain img. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={pinnedLeadImage.url}
                alt=""
                loading="eager"
                fetchPriority="high"
                referrerPolicy="no-referrer"
                ref={attachLeadImage}
                onLoad={onLeadImageLoad}
                onError={() => {
                  onLeadImageError();
                  setIsPinnedLeadImageErrored(true);
                }}
              />
            </div>
          ) : null}

          {showLoading ? (
            <Loader />
          ) : showContent ? (
            lazy ? (
              <div
                className="entry-content"
                onClickCapture={handleExternalLinkIntent}
                onAuxClickCapture={handleExternalLinkIntent}
              >
                {lazy.nodes}
              </div>
            ) : (
              <div
                className="entry-content"
                onClickCapture={handleExternalLinkIntent}
                onAuxClickCapture={handleExternalLinkIntent}
                dangerouslySetInnerHTML={{
                  __html: content,
                }}
              />
            )
          ) : (
            <div>
              <div className="flex flex-col items-center justify-center gap-4 px-gutter text-body text-fg-muted">
                {originalFetchFailed
                  ? readerCopy.article.fetchFailed
                  : readerCopy.article.noContent}
              </div>
              <div>
                <a
                  href={currentEntry.url}
                  target="_blank"
                  rel="noreferrer"
                  onClick={onOpenExternalLink}
                  onAuxClick={onOpenExternalLink}
                >
                  {readerCopy.article.openSource}
                </a>
              </div>
            </div>
          )}
          <div
            className={cn(
              "relative flex flex-col pt-8",
              // Same side padding as the article copy (.entry-content).
              "pr-[calc(env(safe-area-inset-right)+var(--spacing-gutter-story))]",
              // <main> already pads the bottom safe area.
              "pb-24",
              "pl-[calc(env(safe-area-inset-left)+var(--spacing-gutter-story))]",
              // Landscape/desktop: line up with the title and media cards
              // (page gutter), the full width of the 720px column.
              "tablet:px-gutter",
            )}
          >
            <EntryFooterCard
              entryTags={tags.filter((tag) =>
                (currentEntry.tag_ids ?? []).includes(tag.id),
              )}
              assignableTags={assignableTags}
              entryTagIds={currentEntry.tag_ids ?? []}
              onToggleTag={onToggleTag}
              onFilterByTag={onFilterByTag}
              isStarred={selectedIsStarred}
              isTogglingStar={isTogglingStar}
              onToggleStar={onToggleStar}
              url={currentEntry.url}
              onOpenExternalLink={onOpenExternalLink}
              fetchingOriginal={fetchingOriginal}
              originalFetchStatus={originalFetchStatus}
              onFetchOriginal={onFetchOriginal}
              isUnread={currentEntry.status === "unread"}
              isUpdatingStatus={isUpdatingStatus}
              onToggleStatus={() =>
                onSetStatus(currentEntry.status === "unread" ? "read" : "unread")
              }
              feedTitle={sourceFeedTitle}
              onUnsubscribe={onUnsubscribe}
              hasPrev={hasPrev}
              hasNext={hasNext}
              onNavigatePrev={onNavigatePrev}
              onNavigateNext={onNavigateNext}
            />
          </div>
        </div>
        </div>
      )}
    </ArticleView>
  );
}
