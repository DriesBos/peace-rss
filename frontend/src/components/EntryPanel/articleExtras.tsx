"use client";

/**
 * Pieces of the article body (EntryPanel's HTML → React transform) that
 * carry their own behaviour: footnote popovers, third-party embeds, and the
 * rules for feed inline styles and tiny images.
 */

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { readerCopy } from "@/content/reader";

/* ----------------------------------------------------------------------------
 * Feed inline styles
 * ------------------------------------------------------------------------- */

/**
 * Inline style properties a feed may not set: colours, backgrounds and fonts
 * come from our theme and type settings, and layout escapes (position,
 * floats, size caps) would break the column. As NetNewsWire does.
 */
const BLOCKED_STYLE_PROPERTY =
  /^(color|background(-.*)?|font(-.*)?|line-height|letter-spacing|text-shadow|position|top|right|bottom|left|inset(-.*)?|z-index|float|max-width|max-height)$/i;

export function isAllowedFeedStyle(property: string): boolean {
  return !BLOCKED_STYLE_PROPERTY.test(property.trim());
}

/** Old presentational HTML attributes with the same effect. */
export const BLOCKED_FEED_ATTRIBUTES = ["bgcolor", "color", "face", "background"];

/* ----------------------------------------------------------------------------
 * Emoji and tiny images
 * ------------------------------------------------------------------------- */

/** Images this small (both sides, px) sit in the line instead of a block. */
export const TINY_IMAGE_PX = 48;

const EMOJI_HINT = /(^|[\s_-])(emoji|wp-smiley|smiley)([\s_-]|$)/i;

/** Emoji images: sized to the text around them. */
export function isEmojiImage(element: Element, src: string): boolean {
  return (
    EMOJI_HINT.test(element.getAttribute("class") ?? "") ||
    /\/emoji\//i.test(src) ||
    element.getAttribute("role") === "emoji"
  );
}

/** Known from the HTML alone: width and height attributes both tiny. */
export function isTinyBySize(width?: number, height?: number): boolean {
  return Boolean(width && height && width <= TINY_IMAGE_PX && height <= TINY_IMAGE_PX);
}

/* ----------------------------------------------------------------------------
 * Footnotes
 * ------------------------------------------------------------------------- */

const BACKLINK_SELECTOR = [
  'a[href^="#fnref"]',
  'a[href^="#footnote-anchor"]',
  "a.footnote-backref",
  "a.footnote-back",
  "a.footnote-number",
  'a[rev="footnote"]',
  '[role="doc-backlink"]',
].join(", ");

const BACKLINK_TEXT = /^[\s↩↑^⤴︎]+$/;

/**
 * Footnote markers in the post, by the id they point at: a link to "#id"
 * in a <sup> or marked as a footnote, whose target is a real note (not a
 * link back up to the marker).
 */
export function findFootnoteTargets(doc: Document): Map<string, Element> {
  const targets = new Map<string, Element>();
  doc.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    const href = anchor.getAttribute("href") ?? "";
    const className = anchor.getAttribute("class") ?? "";
    const role = anchor.getAttribute("role") ?? "";
    const looksLikeRef =
      Boolean(anchor.closest("sup")) ||
      /footnote|fnref|noteref/i.test(className) ||
      role === "doc-noteref";
    if (!looksLikeRef) return;
    if (/back|footnote-number/i.test(className) || role === "doc-backlink") return;
    if (BACKLINK_TEXT.test(anchor.textContent ?? "")) return;

    let id = href.slice(1);
    try {
      id = decodeURIComponent(id);
    } catch {
      /* keep as written */
    }
    if (!id || targets.has(id)) return;
    const target = doc.getElementById(id);
    if (!target || target.contains(anchor) || target.closest("sup")) return;
    if ((target.textContent ?? "").trim().length < 3) return;
    targets.set(id, target);
  });
  return targets;
}

/** The note's content without its "back to text" links. */
export function cleanFootnote(target: Element): Element {
  const clone = target.cloneNode(true) as Element;
  clone.querySelectorAll(BACKLINK_SELECTOR).forEach((node) => node.remove());
  clone.querySelectorAll("a").forEach((anchor) => {
    if (BACKLINK_TEXT.test(anchor.textContent ?? "")) anchor.remove();
  });
  return clone;
}

const POPOVER_MAX_WIDTH = 320;
const POPOVER_MARGIN = 12;

/** A footnote marker: tap shows the note in a small card next to it. */
export function FootnoteRef({
  label,
  targetId,
  note,
}: {
  label: string;
  targetId: string;
  note: ReactNode[];
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const markerRef = useRef<HTMLAnchorElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);

  // Under the marker, kept inside the screen; above it when there is no room.
  useLayoutEffect(() => {
    if (!open) return;
    const marker = markerRef.current;
    const pop = popRef.current;
    if (!marker || !pop) return;
    const rect = marker.getBoundingClientRect();
    const width = Math.min(POPOVER_MAX_WIDTH, window.innerWidth - POPOVER_MARGIN * 2);
    const left = Math.min(
      Math.max(rect.left + rect.width / 2 - width / 2, POPOVER_MARGIN),
      window.innerWidth - width - POPOVER_MARGIN,
    );
    const height = pop.offsetHeight;
    const below = rect.bottom + 8;
    const top =
      below + height > window.innerHeight - POPOVER_MARGIN && rect.top - 8 - height > POPOVER_MARGIN
        ? rect.top - 8 - height
        : below;
    setPosition({ left, top, width });
  }, [open]);

  // Closes on a tap elsewhere, Escape, scroll or resize.
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (popRef.current?.contains(target) || markerRef.current?.contains(target)) return;
      close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Escape closes the note only, not the article.
      event.stopPropagation();
      close();
      markerRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("scroll", close, { passive: true });
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("scroll", close);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  const popId = `footnote-pop-${targetId}`;

  return (
    <>
      <a
        ref={markerRef}
        href={`#${targetId}`}
        className="entry-footnote-ref"
        aria-expanded={open}
        aria-controls={open ? popId : undefined}
        onClick={(event) => {
          event.preventDefault();
          setPosition(null);
          setOpen((value) => !value);
        }}
      >
        {label}
      </a>
      {open
        ? createPortal(
            <div
              ref={popRef}
              id={popId}
              role="note"
              className="entry-footnote-pop"
              // Measured first (hidden), then placed.
              style={position ?? { visibility: "hidden", left: 0, top: 0, width: POPOVER_MAX_WIDTH }}
            >
              {note}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

/* ----------------------------------------------------------------------------
 * Embeds
 * ------------------------------------------------------------------------- */

type EmbedKind = "video" | "audio";

type EmbedInfo = {
  name: string;
  kind: EmbedKind;
  /** Height for audio players when the HTML gives none. */
  defaultHeight?: number;
};

/** The players Miniflux lets through (its iframe allow list), minus YouTube. */
const EMBEDS: Record<string, EmbedInfo> = {
  "player.vimeo.com": { name: "Vimeo", kind: "video" },
  "dailymotion.com": { name: "Dailymotion", kind: "video" },
  "geo.dailymotion.com": { name: "Dailymotion", kind: "video" },
  "player.twitch.tv": { name: "Twitch", kind: "video" },
  "player.bilibili.com": { name: "Bilibili", kind: "video" },
  "framatube.org": { name: "Framatube", kind: "video" },
  "vk.com": { name: "VK", kind: "video" },
  "cdn.embedly.com": { name: "Embedly", kind: "video" },
  "open.spotify.com": { name: "Spotify", kind: "audio", defaultHeight: 152 },
  "bandcamp.com": { name: "Bandcamp", kind: "audio", defaultHeight: 120 },
  "w.soundcloud.com": { name: "SoundCloud", kind: "audio", defaultHeight: 166 },
  "soundcloud.com": { name: "SoundCloud", kind: "audio", defaultHeight: 166 },
};

function embedInfo(host: string): EmbedInfo {
  const bare = host.replace(/^www\./, "");
  return EMBEDS[bare] ?? { name: bare, kind: "video" };
}

/** The page behind a player, for the "Open on …" link, when it can be told. */
function embedPageUrl(url: URL): string | null {
  const host = url.hostname.replace(/^www\./, "");
  const path = url.pathname;
  if (host === "player.vimeo.com") {
    const id = path.match(/^\/video\/(\d+)/)?.[1];
    return id ? `https://vimeo.com/${id}` : null;
  }
  if (host === "open.spotify.com") {
    const match = path.match(/^\/embed(?:-podcast)?\/(\w+)\/(\w+)/);
    return match ? `https://open.spotify.com/${match[1]}/${match[2]}` : null;
  }
  if (host === "dailymotion.com") {
    const id = path.match(/^\/embed\/video\/(\w+)/)?.[1];
    return id ? `https://www.dailymotion.com/video/${id}` : null;
  }
  if (host === "player.twitch.tv") {
    const channel = url.searchParams.get("channel");
    const video = url.searchParams.get("video");
    if (channel) return `https://www.twitch.tv/${channel}`;
    if (video) return `https://www.twitch.tv/videos/${video.replace(/^v/, "")}`;
    return null;
  }
  return null;
}

function toNumber(value: string | null): number | undefined {
  const number = Number.parseInt(value ?? "", 10);
  return Number.isFinite(number) && number > 0 ? number : undefined;
}

/** Parses an embed iframe; null when it isn't a web URL we can show. */
export function readEmbed(element: Element, baseUrl?: string) {
  const raw = element.getAttribute("src") ?? element.getAttribute("data-src") ?? "";
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw.startsWith("//") ? `https:${raw}` : raw, baseUrl);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  return {
    url,
    width: toNumber(element.getAttribute("width")),
    height: toNumber(element.getAttribute("height")),
    title: element.getAttribute("title") ?? undefined,
  };
}

/**
 * A third-party player (Vimeo, Spotify, Bandcamp, SoundCloud…). Video
 * players keep their aspect ratio (16:9 when unknown); audio players keep
 * their own height across the full column. A line under it opens the
 * original page when the player can't be used here.
 */
export function ArticleEmbed({
  url,
  width,
  height,
  title,
}: {
  url: URL;
  width?: number;
  height?: number;
  title?: string;
}) {
  const info = embedInfo(url.hostname);
  const src = new URL(url.href);
  // Twitch only plays when told which site embeds it.
  if (info.name === "Twitch" && typeof window !== "undefined") {
    src.searchParams.set("parent", window.location.hostname);
  }
  const pageUrl = embedPageUrl(url);

  const frameStyle: CSSProperties =
    info.kind === "audio"
      ? {
          height: height ?? info.defaultHeight ?? 152,
          // Tall players with a set width (Bandcamp's big player) keep it.
          maxWidth: width && (height ?? 0) > 300 ? width : undefined,
        }
      : { aspectRatio: width && height ? `${width} / ${height}` : "16 / 9" };

  return (
    <div className="entry-embed" data-kind={info.kind}>
      <div className="entry-embed-frame" style={frameStyle}>
        <iframe
          src={src.href}
          title={title || readerCopy.article.embedPlayer(info.name)}
          loading="lazy"
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
      {pageUrl ? (
        <p className="entry-embed-caption">
          <a href={pageUrl} target="_blank" rel="noreferrer">
            {readerCopy.article.openOnSite(info.name)}
          </a>
        </p>
      ) : null}
    </div>
  );
}
