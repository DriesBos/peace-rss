"use client";

import { createContext, createElement, useContext, useEffect, useMemo, useRef, useState } from "react";
import { registerVideoSlot, unregisterVideoSlot, useVideoPlayer } from "@/lib/videoPlayer";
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
import { buttonVariants } from "@/components/Button/Button";
import { ScrollToTop } from "@/components/ScrollToTop/ScrollToTop";
import { entryCardSelector } from "@/lib/scrollAnchor";
import type { Entry, Feed, Tag } from "@/app/_lib/types";
import { EntryFooterCard } from "@/components/Nav/EntryFooterCard";
import { AudioCard } from "@/components/AudioCard/AudioCard";
import { titleFromUrl } from "@/lib/audioPlayer";
import { isPinchZoomed } from "@/lib/pinchZoom";
import {
  extractYouTubeVideoId,
  getYouTubePosterUrl,
} from "@/lib/youtube";
import { IconPlay } from "@/components/icons/IconPlay";
import { useHydrated } from "@/hooks/useHydrated";
import { isIOS } from "@/lib/isIOS";
import {
  extractImageSrcSetFromElement,
  extractImageUrlFromElement,
  extractThumbnailFromDoc,
} from "@/lib/entryThumbnail";
import {
  ArticleEmbed,
  BLOCKED_FEED_ATTRIBUTES,
  FootnoteRef,
  TINY_IMAGE_PX,
  cleanFootnote,
  findFootnoteTargets,
  isAllowedFeedStyle,
  isEmojiImage,
  isTinyBySize,
  readEmbed,
} from "./articleExtras";

type LazyEntryContent = {
  nodes: ReactNode[];
  /** The post has an image, video poster or YouTube embed of its own. */
  hasMedia: boolean;
};

type YouTubeInlineProps = {
  videoId: string;
  /** The node's key in the post: tells two embeds of one video apart. */
  slotKey: string;
  href?: string;
  title?: string;
  onOpenLink?: () => void;
};

const SWIPE_THRESHOLD_PX = 60;
const SWIPE_MAX_VERTICAL_PX = 50;

/** Video titles already looked up this session, by video id. */
const youTubeTitles = new Map<string, Promise<string | null>>();

function fetchYouTubeTitle(videoId: string): Promise<string | null> {
  let pending = youTubeTitles.get(videoId);
  if (!pending) {
    pending = fetch(`/api/youtube/title?id=${encodeURIComponent(videoId)}`)
      .then((res) => (res.ok ? res.json() : { title: null }))
      .then((data: { title?: string | null }) => data.title ?? null)
      .catch(() => null);
    youTubeTitles.set(videoId, pending);
  }
  return pending;
}

/*
 * YouTube in an article. Before the tap: the poster with a small round play
 * button bottom-left (as on the homepage's Watch demo) and the video title
 * underneath, so nothing loads from YouTube yet. The tap swaps in YouTube's
 * player, autoplaying, with YouTube's own controls. Nothing is drawn over the
 * player itself: YouTube's Required Minimum Functionality forbids overlays.
 */
/** The open post, for the video layer's docked player. */
const ArticleVideoContext = createContext<{ entryId: number }>({ entryId: 0 });

function YouTubeInline({
  videoId,
  slotKey,
  href,
  title,
  onOpenLink,
}: YouTubeInlineProps) {
  const [active, setActive] = useState(false);
  const { entryId } = useContext(ArticleVideoContext);
  const itemKey = `${entryId}:${videoId}:${slotKey}`;
  // A video still docked from an earlier visit goes straight back in.
  const { items } = useVideoPlayer();
  // iOS: YouTube's own player straight away (one tap, with sound); our poster
  // would need a second tap there (Dries, Dec 10).
  const hydrated = useHydrated();
  const nativePlayer = hydrated && isIOS();
  const started =
    active || nativePlayer || items.some((item) => item.key === itemKey);
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const [videoTitle, setVideoTitle] = useState<string | null>(null);
  // Sharp 1280px poster when the video has one, else the reliable 480px one.
  const [posterUrl, setPosterUrl] = useState(
    `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`,
  );
  const fallbackPosterUrl = getYouTubePosterUrl(videoId);
  const showFallbackPoster = () => {
    if (posterUrl !== fallbackPosterUrl) setPosterUrl(fallbackPosterUrl);
  };
  const watchUrl = href || `https://www.youtube.com/watch?v=${videoId}`;

  useEffect(() => {
    let cancelled = false;
    void fetchYouTubeTitle(videoId).then((value) => {
      if (!cancelled) setVideoTitle(value);
    });
    return () => {
      cancelled = true;
    };
  }, [videoId]);

  // The link text in the post is often the bare URL; prefer YouTube's title.
  const linkText = title?.trim();
  const caption =
    videoTitle || (linkText && !/^https?:\/\//.test(linkText) ? linkText : null);
  const label = caption || readerCopy.article.youtubeVideo;

  useEffect(() => {
    if (!slot) return;
    registerVideoSlot({
      key: itemKey,
      videoId,
      entryId,
      title: label,
      slot,
      autoplay: !nativePlayer,
    });
    return () => unregisterVideoSlot(itemKey, slot);
  }, [slot, itemKey, videoId, entryId, label, nativePlayer]);

  return (
    <div className="entry-youtube">
      <div className="entry-youtube-player">
        {started ? (
          // The player itself lives in the app's video layer, laid over
          // this slot, so it can keep playing docked (components/VideoLayer).
          <div ref={setSlot} className="absolute inset-0" />
        ) : (
          <button
            type="button"
            className="entry-youtube-poster"
            onClick={() => setActive(true)}
            aria-label={readerCopy.article.playVideo(label)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className="entry-youtube-thumb"
              src={posterUrl}
              onLoad={(event) => {
                // A missing maxres poster comes back as a 120px placeholder.
                if (event.currentTarget.naturalWidth <= 120) showFallbackPoster();
              }}
              onError={showFallbackPoster}
              alt=""
              loading="lazy"
              decoding="async"
            />
            <span className="absolute bottom-3 left-3 flex size-9 items-center justify-center rounded-full bg-[rgb(255_255_255/0.78)] text-[hsl(0_0%_7%)] backdrop-blur-[12px]">
              <span className="relative inline-flex size-3.5 [&_svg]:absolute [&_svg]:inset-0 [&_svg]:size-full">
                <IconPlay />
              </span>
            </span>
          </button>
        )}
      </div>
      <p className="entry-youtube-caption">
        {caption ? <span className="entry-youtube-title">{caption}</span> : null}
        <a
          className="entry-youtube-link"
          href={watchUrl}
          target="_blank"
          rel="noreferrer"
          onClick={onOpenLink}
          onAuxClick={onOpenLink}
        >
          {readerCopy.article.openOnYouTube}
        </a>
      </p>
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
      // Footnote notes, as React nodes, by the id their markers link to.
      const footnotes = new Map<string, ReactNode[]>();
      findFootnoteTargets(doc).forEach((target, id) => {
        const note = cleanFootnote(target);
        footnotes.set(
          id,
          Array.from(note.childNodes)
            .map((child, index) =>
              transformNodeToReact(child, `footnote-${id}-${index}`, baseUrl),
            )
            .filter((child) => child !== null && child !== undefined),
        );
      });
      return {
        // Checked on the same parse, before the nodes are built from it.
        hasMedia: Boolean(extractThumbnailFromDoc(doc)),
        nodes: convertDocToReactNodes(doc, baseUrl, { footnotes }),
      };
    } catch {
      return null;
    }
  }, [html, baseUrl]);
}

/** What the transform needs to know about the whole post. */
type TransformContext = {
  footnotes: Map<string, ReactNode[]>;
};

function convertDocToReactNodes(
  doc: Document,
  baseUrl?: string,
  context?: TransformContext,
): ReactNode[] {
  return Array.from(doc.body.childNodes)
    .map((node, index) =>
      transformNodeToReact(node, `entry-node-${index}`, baseUrl, context),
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

const TABLE_PARTS = new Set(["table", "thead", "tbody", "tfoot", "tr", "colgroup"]);

type ElementProps = Record<string, unknown> & {
  className?: string;
  style?: CSSProperties;
};

function transformNodeToReact(
  node: ChildNode,
  key: string,
  baseUrl?: string,
  context?: TransformContext,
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
              slotKey={key}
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
    if (videoId) {
      return <YouTubeInline key={key} slotKey={key} videoId={videoId} />;
    }
    // Vimeo, Spotify, Bandcamp, SoundCloud… (whatever Miniflux let through).
    const embed = readEmbed(element, baseUrl);
    return embed ? <ArticleEmbed key={key} {...embed} /> : null;
  }

  if (tagName === "a" && context) {
    const href = element.getAttribute("href") ?? "";
    if (href.startsWith("#")) {
      let targetId = href.slice(1);
      try {
        targetId = decodeURIComponent(targetId);
      } catch {
        /* keep as written */
      }
      const note = context.footnotes.get(targetId);
      if (note) {
        return (
          <FootnoteRef
            key={key}
            label={element.textContent?.trim() || "*"}
            targetId={targetId}
            note={note}
          />
        );
      }
    }
  }

  if (tagName === "img") {
    return createLazyImageElement(element as HTMLImageElement, key, baseUrl);
  }

  const props = buildElementProps(element, { baseUrl });

  if (tagName === "input") {
    // Task-list checkboxes: shown, not editable.
    return createElement(tagName, { ...props, key, readOnly: true, disabled: true });
  }

  if (VOID_ELEMENTS.has(tagName)) {
    return createElement(tagName, { ...props, key });
  }

  // Tables can't hold whitespace text (React warns, the DOM drops it).
  const skipWhitespace = TABLE_PARTS.has(tagName);
  const children = Array.from(element.childNodes).map((child, childIndex) =>
    skipWhitespace &&
    child.nodeType === Node.TEXT_NODE &&
    !child.textContent?.trim()
      ? null
      : transformNodeToReact(child, `${key}-${childIndex}`, baseUrl, context),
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

    if (BLOCKED_FEED_ATTRIBUTES.includes(lowerName)) {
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
      // align="left|right" floats the image out of the column.
      "align",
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

  // Emoji and tiny images (icons, avatars) stay in the line of text.
  const isEmoji = isEmojiImage(element, resolvedSrc);
  if (isEmoji || isTinyBySize(width, height)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        key={key}
        {...restProps}
        src={resolvedSrc}
        alt={alt}
        width={width}
        height={height}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        style={
          isEmoji
            ? htmlStyle
            : { ...(htmlStyle ?? {}), width: `${width}px`, height: `${height}px` }
        }
        className={cn(
          "entry-inline-image",
          isEmoji && "entry-emoji",
          htmlClassName,
        )}
      />
    );
  }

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
  // Size unknown from the HTML: a tiny image found on load joins the line.
  const [tiny, setTiny] = useState(false);
  const img = (
    // Native img is more reliable here than next/image for arbitrary article HTML.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt=""
      {...imgAttrs}
      className={cn(imgAttrs.className, tiny && "entry-inline-image")}
      ref={attachImage}
      onLoad={(event) => {
        const { naturalWidth, naturalHeight } = event.currentTarget;
        if (
          naturalWidth > 0 &&
          naturalWidth <= TINY_IMAGE_PX &&
          naturalHeight <= TINY_IMAGE_PX
        ) {
          setTiny(true);
        }
        onLoad();
      }}
      onError={onError}
    />
  );
  if (!framed || tiny) return img;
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
    // A feed's own colours, fonts and layout escapes don't come along.
    if (!isAllowedFeedStyle(property)) {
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
  onToggleSave: () => void;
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
  isTogglingSave: boolean;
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
  onToggleSave,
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
  isTogglingSave,
  isUpdatingStatus,
  phase,
  onPhaseChange,
}: EntryPanelProps) {
  const [displayEntry, setDisplayEntry] = useState<Entry | null>(entry);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const currentEntry = entry ?? displayEntry;
  const entryId = currentEntry?.id ?? null;
  const lazy = useLazyEntryContent(currentEntry?.content, currentEntry?.url);
  const selectedIsSaved = Boolean(currentEntry?.starred);
  const content = currentEntry?.content?.trim() ?? "";
  const hasContent = Boolean(content);
  const sourceFeedTitle =
    currentEntry?.feed_title ??
    currentEntry?.feed?.title ??
    (currentEntry ? feedsById.get(currentEntry.feed_id)?.title : undefined);
  const hasSourceMeta = Boolean(sourceFeedTitle || currentEntry?.author);
  const readingMinutes = currentEntry?.reading_time ?? 0;
  // The post's language (from the feed) for hyphenation and screen
  // readers; without one the page's lang="en" applies.
  const articleLang = currentEntry?.language?.trim() || undefined;
  // Feeds like The Guardian send their image as an attachment, not in the
  // post: the list shows it, the content has none. Show that image at the
  // top only when the content has no image or video of its own, so it can
  // never appear twice.
  const fallbackImageUrl =
    lazy && !lazy.hasMedia && currentEntry?.thumbnail_url?.trim()
      ? currentEntry.thumbnail_url.trim()
      : null;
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


  useEffect(() => {
    if (entryId === null) return;

    const node = rootRef.current;
    if (!node) return;

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      const touch = event.touches[0];
      if (!touch) return;
      if (isPinchZoomed()) {
        swipeStartRef.current = null;
        return;
      }
      swipeStartRef.current = { x: touch.clientX, y: touch.clientY };
    };

    const onTouchEnd = (event: TouchEvent) => {
      const swipeStart = swipeStartRef.current;
      swipeStartRef.current = null;

      if (!swipeStart) return;
      if (isPinchZoomed()) return;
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
          // Landscape/desktop: one centred reading column (title, copy,
          // footer), 38em of body text wide (about 70 characters a line), so
          // it widens with Settings > Type size. Images can break out wider.
          className="relative flex grow flex-col gap-section bg-app select-auto tablet:mx-auto tablet:w-full tablet:max-w-[calc(var(--text-body)*38)]"
        >
          <div className="flex flex-col gap-1 px-gutter">
            <h1
              ref={headingRef}
              tabIndex={-1}
              lang={articleLang}
              dir="auto"
              className="outline-none"
            >
              {currentEntry.title || "(untitled)"}
            </h1>
            <div className="flex gap-2 pl-indent text-small text-fg-muted [&_:is(p,i,span)]:text-small">
              {hasSourceMeta || currentEntry.published_at || readingMinutes ? (
                <>
                  {currentEntry.published_at || readingMinutes ? (
                    // Date with the reading time under it: keeps the source
                    // column as wide as before on phones.
                    <div className="flex shrink-0 flex-col">
                      {currentEntry.published_at ? (
                        <p>
                          <FormattedDate date={currentEntry.published_at} />
                        </p>
                      ) : null}
                      {readingMinutes ? (
                        <p>{readerCopy.article.readingTime(readingMinutes)}</p>
                      ) : null}
                    </div>
                  ) : null}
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

          {showLoading ? (
            <Loader />
          ) : showContent ? (
            lazy ? (
              <ArticleVideoContext.Provider value={{ entryId: currentEntry.id }}>
                <div
                  className="entry-content"
                  lang={articleLang}
                  dir="auto"
                  onClickCapture={handleExternalLinkIntent}
                  onAuxClickCapture={handleExternalLinkIntent}
                >
                  {fallbackImageUrl ? (
                    <ArticleImage
                      key={`fallback-${currentEntry.id}`}
                      framed
                      src={fallbackImageUrl}
                      alt=""
                      loading="eager"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="entry-image"
                    />
                  ) : null}
                  {lazy.nodes}
                </div>
              </ArticleVideoContext.Provider>
            ) : (
              <div
                className="entry-content"
                lang={articleLang}
                dir="auto"
                onClickCapture={handleExternalLinkIntent}
                onAuxClickCapture={handleExternalLinkIntent}
                dangerouslySetInnerHTML={{
                  __html: content,
                }}
              />
            )
          ) : (
            <div className="flex flex-col items-center justify-center gap-4 px-gutter text-center text-body">
              <p className="text-fg-muted">
                {originalFetchFailed
                  ? readerCopy.article.fetchFailed
                  : readerCopy.article.noContent}
              </p>
              {/* Same permanent underline as primary buttons. */}
              <a
                href={currentEntry.url}
                target="_blank"
                rel="noreferrer"
                className={cn(buttonVariants({ variant: "primary" }), "no-underline")}
                onClick={onOpenExternalLink}
                onAuxClick={onOpenExternalLink}
              >
                <span>{readerCopy.article.openSource}</span>
              </a>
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
              isSaved={selectedIsSaved}
              isTogglingSave={isTogglingSave}
              onToggleSave={onToggleSave}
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
