'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { landingCopy } from '@/content/landing';
import gsap from 'gsap';
import { Flip } from 'gsap/Flip';
import { IconArrowShortRight } from '@/components/icons/IconArrowShortRight';
import { MOCK_POSTS, sourceName } from './mockFeed';
import { GlassShape } from './GlassShape';
import { roundedPolygonPath } from '@/lib/nav/shapePath';

gsap.registerPlugin(Flip);

/* ------------------------------------------------------------------ */
/* The session: four prompts on a loop that never starts over.         */
/* ------------------------------------------------------------------ */

/** A post in a tag: one of feature 1's posts, with its thumbnail. */
type Feed = { id: string; name: string; source: string; image: string };
type Tag = { id: string; name: string; feeds: Feed[] };
type ListState = Tag[];

/** Feature 1's post with this title; `source` overrides who it's from. */
const feed = (title: string, source?: string): Feed => {
  const found = MOCK_POSTS.find((entry) => entry.title === title);
  return { id: title, name: title, source: source ?? (found ? sourceName(found.source) : ''), image: found?.image ?? '' };
};

/** The rename prompt's edit, undone out of view before the next round. */
const RENAME = { tag: { from: 'Reading', to: 'Next reads' } };

const READING: Tag = {
  id: 'reading',
  name: RENAME.tag.from,
  feeds: [feed('Small rituals'), feed('On keeping a commonplace book')],
};
const LISTENING: Tag = { id: 'listening', name: 'Listening', feeds: [feed('A return to focus'), feed('Designing for quiet')] };
const WATCHING: Tag = { id: 'watching', name: 'Watching', feeds: [feed('Studies on color')] };

/**
 * Two sets of sites and writers, used in turn, so each round adds something
 * new. Each brings in its newest post from feature 1. The first two
 * favorites of each set are about Japan.
 */
const ROUNDS = {
  a: {
    favorites: [
      { title: 'Tokyo finds', url: 'https://tokyo-finds.film' },
      { title: 'Three days in Kinosaki Onsen', url: 'https://sarahs.journey.blog' },
      { title: 'A day in Jimbocho', url: 'https://design.podcast' },
    ],
    writers: [
      { name: 'Ada Wren', url: 'https://adawren.news', title: 'Technology looking inward' },
      { name: 'Theo Lindqvist', url: 'https://lindqvist.letter', title: 'The case for fewer tabs' },
      { name: 'Noor Halabi', url: 'https://noorhalabi.blog', title: 'How moss survives a dry summer' },
    ],
  },
  b: {
    favorites: [
      { title: 'The quiet mountain of Osorezan', url: 'https://osorezan.film' },
      { title: 'Walking the Kamo River', url: 'https://kyoto-walks.blog' },
      { title: 'Repairing with gold', url: 'https://kintsugi.podcast' },
    ],
    writers: [
      { name: 'Mila Ferro', url: 'https://milaferro.news', title: 'The colour of fog' },
      { name: 'Sam Okoye', url: 'https://samokoye.letter', title: 'Notes from an old kissaten' },
      { name: 'Ruth Calder', url: 'https://ruthcalder.blog', title: 'Counting Hawks' },
    ],
  },
} as const;
type Round = keyof typeof ROUNDS;

const renameTag = (id: string, name: string) => (state: ListState) =>
  state.map((tag) => (tag.id === id ? { ...tag, name } : tag));

/** Each round starts from this list: it fades in, then the agent builds under Reading. */
const BASE: ListState = [READING, LISTENING, WATCHING];
const START = BASE;
/** Rows of the base list: they fade in with the list, without opening one by one. */
const BASE_IDS = new Set(BASE.flatMap((tag) => [tag.id, ...tag.feeds.map((entry) => `${tag.id}/${entry.id}`)]));

/** A new tag goes in right under `after`, so the list grows in the middle of the screen. */
const insertAfter = (after: string, tag: Tag) => (state: ListState) => {
  const at = state.findIndex((entry) => entry.id === after);
  return [...state.slice(0, at + 1), tag, ...state.slice(at + 1)];
};
const editTag = (id: string, edit: (tag: Tag) => Tag) => (state: ListState) =>
  state.map((tag) => (tag.id === id ? edit(tag) : tag));

type CodeLine = { key: string; text: string };

/** The list as a small source file. */
function codeLines(state: ListState): CodeLine[] {
  const lines: CodeLine[] = [
    { key: 'import', text: 'import { tag, post } from "komorebi";' },
    { key: 'gap-1', text: '' },
    { key: 'open', text: 'export const tags = [' },
  ];
  state.forEach((tag) => {
    lines.push({ key: `${tag.id}-open`, text: `  tag("${tag.name}", [` });
    tag.feeds.forEach((entry) => lines.push({ key: `feed-${entry.id}`, text: `    post("${entry.name}"),` }));
    lines.push({ key: `${tag.id}-close`, text: '  ]),' });
  });
  lines.push({ key: 'close', text: '];' }, { key: 'gap-2', text: '' }, { key: 'export', text: 'export default tags;' });
  return lines;
}

type Step = {
  /** `quiet` steps change the list without a prompt or call: a reset, a hold or the fade-out. */
  kind: 'prompt' | 'call' | 'quiet';
  /** A quiet step's length in ms (default 1). */
  hold?: number;
  /** While this step runs, the list is faded out. */
  hidden?: boolean;
  text: string;
  apply?: (state: ListState) => ListState;
  /** The row the call works on: it turns active in the list. */
  target?: string;
  /** A rename: the row's label is erased and retyped in place. */
  rename?: { from: string; to: string };
};

/**
 * One round: the base list fades in, then the agent adds Favorites under
 * Reading, Travel under Favorites and Writers under Travel, and renames
 * Reading. The round holds, fades out, and the next one starts fresh, so
 * nothing ever travels far across the screen.
 */
function round(set: Round): Step[] {
  const { favorites, writers } = ROUNDS[set];
  const fav = `fav-${set}`;
  const travel = `travel-${set}`;
  const team = `writers-${set}`;
  return [
    { kind: 'quiet', text: '', apply: () => BASE, hold: 900 },
    { kind: 'prompt', text: landingCopy.demo.agent.prompts.favorites },
    {
      kind: 'call',
      text: 'create_tag({name: "Favorites"})',
      apply: insertAfter(READING.id, { id: fav, name: 'Favorites', feeds: [] }),
      target: `tag:${fav}`,
    },
    ...favorites.map(
      (site): Step => ({
        kind: 'call',
        text: `add_feed({url: "${site.url}"})`,
        apply: editTag(fav, (tag) => ({ ...tag, feeds: [...tag.feeds, feed(site.title)] })),
        target: `feed:${site.title}`,
      }),
    ),

    { kind: 'prompt', text: landingCopy.demo.agent.prompts.travel },
    {
      kind: 'call',
      text: 'create_tag({name: "Travel"})',
      apply: insertAfter(fav, { id: travel, name: 'Travel', feeds: [] }),
      target: `tag:${travel}`,
    },
    ...favorites.slice(0, 2).map(
      (site): Step => ({
        kind: 'call',
        text: `move_post({post: "${site.title}", tag: "Travel"})`,
        apply: (state) =>
          editTag(travel, (tag) => ({ ...tag, feeds: [...tag.feeds, feed(site.title)] }))(
            editTag(fav, (tag) => ({ ...tag, feeds: tag.feeds.filter((entry) => entry.id !== site.title) }))(state),
          ),
        target: `feed:${site.title}`,
      }),
    ),

    { kind: 'prompt', text: landingCopy.demo.agent.prompts.writers },
    {
      kind: 'call',
      text: 'create_tag({name: "Writers"})',
      apply: insertAfter(travel, { id: team, name: 'Writers', feeds: [] }),
      target: `tag:${team}`,
    },
    ...writers.map(
      (writer): Step => ({
        kind: 'call',
        text: `add_feed({url: "${writer.url}"})`,
        apply: editTag(team, (tag) => ({ ...tag, feeds: [...tag.feeds, feed(writer.title, writer.name)] })),
        target: `feed:${writer.title}`,
      }),
    ),

    { kind: 'prompt', text: landingCopy.demo.agent.prompts.rename },
    {
      kind: 'call',
      text: `rename_tag({tag: "${RENAME.tag.from}", name: "${RENAME.tag.to}"})`,
      apply: renameTag(READING.id, RENAME.tag.to),
      target: `tag:${READING.id}`,
      rename: RENAME.tag,
    },
    { kind: 'quiet', text: '', hold: 2500 },
    { kind: 'quiet', text: '', hold: 800, hidden: true },
  ];
}

/** Steps in one round (both sets have the same shape). */
const ROUND_LENGTH = round('a').length;

const SCRIPT: Step[] = [...round('a'), ...round('b')];

/** The list before each step runs. */
const BEFORE = SCRIPT.reduce<ListState[]>(
  (list, step, i) => [...list, step.apply ? step.apply(list[i] ?? START) : (list[i] ?? START)],
  [START],
);

/** Longest run of `from` keys that keeps its order in `to`: everything else moved. */
function stayingKeys(from: string[], to: string[]) {
  const toIndex = new Map(to.map((key, i) => [key, i]));
  const seq = from.filter((key) => toIndex.has(key));
  const best: string[][] = [];
  seq.forEach((key, i) => {
    let longest: string[] = [];
    for (let j = 0; j < i; j += 1) {
      const run = best[j] ?? [];
      if ((toIndex.get(seq[j] ?? '') ?? 0) < (toIndex.get(key) ?? 0) && run.length > longest.length) longest = run;
    }
    best.push([...longest, key]);
  });
  return new Set(best.reduce((a, b) => (b.length > a.length ? b : a), [] as string[]));
}

/** What a call does to the code: lines it writes, lines it removes and lines it moves. */
function codeDiff(index: number) {
  const step = SCRIPT[index];
  const before = BEFORE[index] ?? START;
  const after = step?.apply ? step.apply(before) : before;
  const from = codeLines(before);
  const to = codeLines(after);
  const fromKeys = new Set(from.map((line) => line.key));
  const toKeys = new Set(to.map((line) => line.key));
  const staying = stayingKeys(
    from.map((line) => line.key),
    to.map((line) => line.key),
  );
  const added = to.filter((line) => !fromKeys.has(line.key));
  const removed = new Set(from.filter((line) => !toKeys.has(line.key)).map((line) => line.key));
  const moved = new Set(to.filter((line) => fromKeys.has(line.key) && !staying.has(line.key)).map((line) => line.key));
  const fromText = new Map(from.map((line) => [line.key, line.text]));
  // A renamed line counts as written anew: marked first, then retyped.
  to.forEach((line) => {
    if (fromKeys.has(line.key) && fromText.get(line.key) !== line.text) {
      added.push(line);
      removed.add(line.key);
    }
  });
  return { from, to, added, removed, moved };
}

const CHAR_MS = { prompt: 48 };
/** Code is written fast: a few lines at a time, not a slow line-by-line crawl. */
const CODE_CHAR_MS = 9;
/** Lines that move or go are marked for this long first. */
const REPLACE_MS = 800;
/** A label being renamed: erased quickly, then typed. */
const ERASE_MS = 35;
const RETYPE_MS = 70;
const PAUSE_TYPED_MS = { prompt: 450, call: 300, quiet: 0 };
const PAUSE_AFTER_MS = { prompt: 450, call: 900, quiet: 1 };

const DURATIONS = SCRIPT.map((step, i) => {
  if (step.kind === 'quiet') return { mark: 0, typed: 0, done: 0, total: step.hold ?? 1 };
  let mark = 0;
  let typed = step.text.length * CHAR_MS.prompt;
  if (step.kind === 'call') {
    const { added, removed, moved } = codeDiff(i);
    mark = removed.size || moved.size ? REPLACE_MS : 0;
    typed = mark + added.reduce((sum, line) => sum + line.text.length, 0) * CODE_CHAR_MS;
    if (step.rename) {
      typed = Math.max(typed, step.rename.from.length * ERASE_MS + step.rename.to.length * RETYPE_MS);
    }
    if (!typed) typed = 300;
  }
  const done = typed + PAUSE_TYPED_MS[step.kind];
  return { mark, typed, done, total: done + PAUSE_AFTER_MS[step.kind] };
});
const OFFSETS = DURATIONS.reduce<number[]>((list, d, i) => [...list, (list[i] ?? 0) + d.total], [0]);
const CYCLE = OFFSETS[SCRIPT.length] ?? 1;
/** With reduced motion: round `a` done, everything in view. */
const FINAL_TIME = (OFFSETS[ROUND_LENGTH - 2] ?? 0) + CYCLE * 2;

/** Where the session is at `time`: the running step (counted from the start) and its progress. */
function position(time: number) {
  const cycle = Math.floor(time / CYCLE);
  const within = time - cycle * CYCLE;
  let index = 0;
  while (index < SCRIPT.length - 1 && within >= (OFFSETS[index + 1] ?? Infinity)) index += 1;
  return { step: cycle * SCRIPT.length + index, index, elapsed: within - (OFFSETS[index] ?? 0) };
}

function stateAt(time: number) {
  const { index, elapsed } = position(time);
  let state = START;
  SCRIPT.forEach((step, i) => {
    const done = i < index || (i === index && elapsed >= (DURATIONS[i]?.done ?? Infinity));
    if (done && step.apply) state = step.apply(state);
  });
  return state;
}

/** Rows the agent has worked on since the last prompt: they stay active. */
function activeAt(index: number) {
  const active = new Set<string>();
  for (let i = index; i >= 0; i -= 1) {
    const step = SCRIPT[i];
    if (!step || step.kind === 'prompt') break;
    if (step.target) active.add(step.target);
  }
  return active;
}

export type AgentSession = { ref: RefObject<HTMLDivElement | null>; time: number };

/**
 * One clock for the prompt box and the phone. It runs only while the phone
 * is on screen; with reduced motion it rests on a full state.
 */
export function useAgentSession(): AgentSession {
  const ref = useRef<HTMLDivElement>(null);
  const [time, setTime] = useState(0);
  const [running, setRunning] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false;
    const update = () => {
      setReduced(query.matches);
      setRunning(visible && !query.matches);
    };
    update();
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = Boolean(entry?.isIntersecting);
        update();
      },
      { threshold: 0.3 },
    );
    observer.observe(root);
    query.addEventListener('change', update);
    return () => {
      observer.disconnect();
      query.removeEventListener('change', update);
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(100, now - last);
      last = now;
      setTime((value) => value + dt);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running]);

  return { ref, time: reduced ? FINAL_TIME : time };
}

/* ------------------------------------------------------------------ */
/* The prompt box beside the phone.                                    */
/* ------------------------------------------------------------------ */

/** Roughly where a typed prompt wraps in the input. */
const WRAP_AT = 38;

/** How many sent prompts stay in the box; the oldest is clipped off the top. */
const HISTORY = 3;

/**
 * The prompts sent so far, newest last, and the one being typed. Before the
 * first prompt the box shows the end of the previous round, so it's never empty.
 */
function chatAt(time: number) {
  const { step, index, elapsed } = position(time);
  const current = SCRIPT[index];
  const typingNow = current?.kind === 'prompt' && elapsed < (DURATIONS[index]?.done ?? 0);
  const sent: { key: number; text: string }[] = [];
  for (let j = typingNow ? step - 1 : step; sent.length < HISTORY && j > step - SCRIPT.length * 2; j -= 1) {
    const entry = SCRIPT[((j % SCRIPT.length) + SCRIPT.length) % SCRIPT.length];
    if (entry?.kind === 'prompt') sent.unshift({ key: j, text: entry.text });
  }
  const typing = typingNow && current ? current.text.slice(0, Math.floor(elapsed / CHAR_MS.prompt)) : '';
  return { sent, typing };
}

/** Messages take 7 of 8 columns, the input all 8. */
const INDENT_COLUMNS = 1 / 8;
/** Outer corners, as the box had; the inner one is larger so the step reads as one S-curve. */
const OUTER_RADIUS = 24;
const NECK_RADIUS = 40;

/**
 * The prompt box's glass outline: full width around the input, one column
 * narrower (from the left) around the messages, joined by a soft neck.
 * Follows the box as it grows for a two-line prompt.
 */
function useSoftNeck() {
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLDivElement>(null);
  const [shape, setShape] = useState<{ d: string; indent: number } | null>(null);
  useLayoutEffect(() => {
    const box = boxRef.current;
    const input = inputRef.current;
    if (!box || !input) return;
    const measure = () => {
      const w = box.offsetWidth;
      const h = box.offsetHeight;
      const s = w * INDENT_COLUMNS;
      // The input's lobe: the input plus the box padding around it.
      const step = input.offsetTop - (h - input.offsetTop - input.offsetHeight);
      const d = roundedPolygonPath(
        [
          [s, 0],
          [w, 0],
          [w, h],
          [0, h],
          [0, step, OUTER_RADIUS],
          [s, step, NECK_RADIUS],
        ],
        OUTER_RADIUS,
        NECK_RADIUS,
      );
      setShape({ d, indent: s });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    observer.observe(input);
    return () => observer.disconnect();
  }, []);
  return { boxRef, inputRef, shape };
}

/**
 * A chat, as in an agent app: sent prompts stack above the input. Each new
 * one opens its space under the others and pushes them up, past the top.
 */
export function AgentPrompt({ session }: { session: AgentSession }) {
  const { sent, typing } = chatAt(session.time);
  const busy = typing.length > 0;
  // Just before a long prompt reaches the edge, the box opens a second line.
  const twoLines = typing.length > WRAP_AT;
  const { boxRef, inputRef, shape } = useSoftNeck();
  return (
    <div ref={boxRef} aria-hidden="true" className="relative flex w-full max-w-[380px] flex-col gap-2 p-2">
      {shape ? (
        <GlassShape d={shape.d} />
      ) : (
        <span className="absolute inset-0 rounded-[24px] border border-[rgb(255_255_255/0.6)] bg-[rgb(255_255_255/0.62)]" />
      )}
      <div
        className="relative flex h-[72px] flex-col justify-end overflow-hidden min-[880px]:h-[96px] [mask-image:linear-gradient(to_bottom,transparent,#000_36px)]"
        style={{ marginLeft: shape ? shape.indent : '12.5%' }}
      >
        {sent.map((bubble) => (
          <Reveal key={bubble.key} open>
            <div className="flex justify-end pt-2">
              <p className="max-w-full rounded-[18px] bg-[rgb(255_255_255/0.95)] px-3.5 py-2.5 text-[14px]/[1.3] text-[#1f2124]">
                {bubble.text}
              </p>
            </div>
          </Reveal>
        ))}
        {/* Bubbles leaving at the top blur as they fade. */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-9 backdrop-blur-[3px] [mask-image:linear-gradient(to_bottom,#000,transparent)]" />
      </div>
      <div ref={inputRef} className="relative flex items-end gap-2 rounded-[20px] bg-[rgb(255_255_255/0.55)] py-1 pr-1 pl-3.5">
        {/* Typed from the left; a long prompt wraps to a second line and the box grows. */}
        <p
          className={`min-w-0 flex-1 py-1.5 text-[14px]/[20px] motion-safe:transition-[min-height] motion-safe:duration-300 ${
            twoLines ? 'min-h-[52px]' : 'min-h-8'
          }`}
        >
          {busy ? (
            <>
              <span className="text-[14px] text-[#1f2124]">{typing}</span>
              <span className="ml-px inline-block h-[1.05em] w-px translate-y-[0.15em] bg-[#1f2124]" />
            </>
          ) : (
            <span className="text-[14px] text-[rgb(31_33_36/0.45)]">{landingCopy.demo.agent.ask}</span>
          )}
        </p>
        <span
          className={`flex size-8 shrink-0 items-center justify-center rounded-full motion-safe:transition-colors motion-safe:duration-300 ${
            busy ? 'bg-[#1f2124] text-[#fff]' : 'bg-[rgb(31_33_36/0.08)] text-[rgb(31_33_36/0.45)]'
          }`}
        >
          <span className="relative inline-flex size-3.5 -rotate-90 [&_svg]:absolute [&_svg]:inset-0 [&_svg]:size-full">
            <IconArrowShortRight />
          </span>
        </span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* The phone: Tags panel on top, the agent's calls below.              */
/* ------------------------------------------------------------------ */

/* Calm IDE colours on the dark pane. */
const C = {
  fn: 'text-[#8cc8e6]',
  key: 'text-[#b9addb]',
  str: 'text-[#a6cf8a]',
  punct: 'text-[#7c7c7c]',
  kw: 'text-[#c792ea]',
};

/** Colours a line: keywords, calls, keys, strings, punctuation. */
function highlight(code: string): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /("[^"]*"?)|\b(import|from|export|const|default)\b|([a-z_]+)(?=\()|([a-z_]+)(?=:)|([^\s\w"])/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(code))) {
    if (match.index > last) out.push(code.slice(last, match.index));
    const [token, str, num, fn, key] = match;
    const tone = str ? C.str : num ? C.kw : fn ? C.fn : key ? C.key : C.punct;
    out.push(
      <span key={match.index} className={`text-[12px] ${tone}`}>
        {token}
      </span>,
    );
    last = match.index + token.length;
  }
  if (last < code.length) out.push(code.slice(last));
  return out;
}

/**
 * Opens its space first, then fades in; going, fades first, then closes.
 * Mounted open, it does the same from nothing (via @starting-style).
 */
function Reveal({ open, appear = true, children }: { open: boolean; appear?: boolean; children: ReactNode }) {
  return (
    <div
      className={`grid ${
        open
          ? `grid-rows-[1fr] motion-safe:[transition:grid-template-rows_450ms_cubic-bezier(0.22,1,0.36,1)] ${appear ? 'motion-safe:starting:grid-rows-[0fr]' : ''}`
          : 'grid-rows-[0fr] motion-safe:[transition:grid-template-rows_450ms_cubic-bezier(0.22,1,0.36,1)_300ms]'
      }`}
    >
      <div
        className={`overflow-hidden ${
          open
            ? `translate-y-0 opacity-100 motion-safe:[transition:opacity_500ms_ease-out_400ms,translate_600ms_cubic-bezier(0.22,1,0.36,1)_400ms] ${appear ? 'motion-safe:starting:translate-y-1 motion-safe:starting:opacity-0' : ''}`
            : 'translate-y-1 opacity-0 motion-safe:[transition:opacity_300ms_ease-in,translate_300ms_ease-in]'
        }`}
      >
        {children}
      </div>
    </div>
  );
}

/** A row of the app's Tags panel: label with a small count; feeds indented and muted. */
function TagRow({
  label,
  count,
  indent = false,
  active,
  caret = false,
}: {
  label: string;
  count?: number;
  indent?: boolean;
  active: boolean;
  /** Shown while the label is being renamed. */
  caret?: boolean;
}) {
  return (
    <div
      className={`flex h-10 items-center rounded-[16px] px-2.5 motion-safe:transition-colors motion-safe:duration-500 ${
        indent ? 'ml-4' : ''
      } ${active ? 'bg-[rgb(255_255_255/0.95)] text-[hsl(0_0%_7%)]' : indent ? 'text-[rgb(0_0_0/0.58)]' : 'text-[hsl(0_0%_7%)]'}`}
    >
      <span className="flex min-w-0 items-start gap-px">
        <span className="truncate text-[16px]/[1.25] whitespace-pre">
          {label}
          {caret ? <span className="ml-px inline-block h-[1.1em] w-px translate-y-[0.2em] bg-current" /> : null}
        </span>
        {count !== undefined ? (
          <span className="-mt-0.5 shrink-0 text-[10px]/[1] text-[rgb(0_0_0/0.58)] tabular-nums">{count}</span>
        ) : null}
      </span>
    </div>
  );
}

/** A post under a tag: thumbnail, title and who it's from, as in feature 1. */
function PostRow({ entry, active }: { entry: Feed; active: boolean }) {
  return (
    <div
      className={`ml-4 flex items-center gap-2.5 rounded-[12px] p-1 motion-safe:transition-colors motion-safe:duration-500 ${
        active ? 'bg-[rgb(255_255_255/0.95)]' : ''
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={entry.image} alt="" width={48} height={36} className="aspect-4/3 w-12 shrink-0 rounded-[4px] object-cover" />
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-[14px]/[1.3] text-[hsl(0_0%_7%)]">{entry.name}</span>
        <span className="truncate text-[12px]/[1.3] text-[rgb(0_0_0/0.5)]">{entry.source}</span>
      </span>
    </div>
  );
}

/* What the list draws: the tags and feeds that are in, plus those just going. */
type ShownFeed = Feed & { open: boolean };
type ShownTag = Omit<Tag, 'feeds'> & { open: boolean; feeds: ShownFeed[] };

/** Puts items that just left back where they were, closed, so they can close in place. */
function keepLeaving<T extends { id: string; open: boolean }>(previous: T[], next: T[], close: (item: T) => T) {
  const list = [...next];
  previous.forEach((item, i) => {
    if (!item.open || next.some((entry) => entry.id === item.id)) return;
    let at = 0;
    for (let j = i - 1; j >= 0; j -= 1) {
      const found = list.findIndex((entry) => entry.id === previous[j]?.id);
      if (found >= 0) {
        at = found + 1;
        break;
      }
    }
    list.splice(at, 0, close(item));
  });
  return list;
}

function shownList(previous: ShownTag[], state: ListState): ShownTag[] {
  const tags = state.map((tag): ShownTag => {
    const before = previous.find((entry) => entry.id === tag.id && entry.open);
    const feeds = tag.feeds.map((entry) => ({ ...entry, open: true }));
    return { ...tag, open: true, feeds: keepLeaving(before?.feeds ?? [], feeds, (entry) => ({ ...entry, open: false })) };
  });
  return keepLeaving(previous, tags, (tag) => ({ ...tag, open: false }));
}

/** A rename at `elapsed`: the old label erased, then the new one typed. */
function renameLabel(rename: { from: string; to: string }, elapsed: number) {
  const erase = rename.from.length * ERASE_MS;
  if (elapsed < erase) return rename.from.slice(0, rename.from.length - Math.floor(elapsed / ERASE_MS));
  return rename.to.slice(0, Math.floor((elapsed - erase) / RETYPE_MS));
}

/**
 * Phone 3: the Tags panel on top (60%), the agent's code below (40%). Each
 * call edits the list in place: tags open at the top, move, get renamed.
 * What's pushed below the fold is tidied away there, so it never starts over.
 */
export function AgentScreen({ session }: { session: AgentSession }) {
  const listRef = useRef<HTMLDivElement>(null);
  const { ref: rootRef, time } = session;

  const target = useMemo(() => stateAt(time), [time]);
  const now = position(time);
  const roundIndex = Math.floor(now.step / ROUND_LENGTH);
  const hidden = Boolean(SCRIPT[now.index]?.hidden);
  const [view, setView] = useState(() => ({ round: roundIndex, state: target, shown: shownList([], target) }));
  const flipState = useRef<Flip.FlipState | null>(null);

  // When a call lands: if the same tags only change order, note where they
  // are; then draw the new list...
  useEffect(() => {
    // A new round starts from scratch: the list is drawn whole and fades in as one.
    if (roundIndex !== view.round) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setView({ round: roundIndex, state: target, shown: shownList([], target) });
      return;
    }
    if (JSON.stringify(target) === JSON.stringify(view.state)) return;
    const list = listRef.current;
    const before = view.state.map((tag) => tag.id);
    const after = target.map((tag) => tag.id);
    const reordered = before.join() !== after.join() && [...before].sort().join() === [...after].sort().join();
    if (list && reordered) flipState.current = Flip.getState(list.querySelectorAll('[data-flip-id]'));
    setView((current) => ({ ...current, state: target, shown: shownList(current.shown, target) }));
  }, [target, view.state, view.round, roundIndex]);

  // ...and move them from their old places to the new ones.
  useLayoutEffect(() => {
    const saved = flipState.current;
    const list = listRef.current;
    flipState.current = null;
    if (!saved || !list) return;
    Flip.from(saved, { targets: list.querySelectorAll('[data-flip-id]'), duration: 0.8, ease: 'power2.inOut' });
  }, [view]);

  const current = SCRIPT[now.index];
  const timing = DURATIONS[now.index];
  const active = activeAt(now.index);

  // A rename in progress: that row's label is being edited.
  const renaming =
    current?.kind === 'call' && current.rename && current.target && timing && now.elapsed < timing.done
      ? { target: current.target, label: renameLabel(current.rename, now.elapsed) }
      : null;
  const label = (key: string, name: string) => (renaming?.target === key ? renaming.label : name);

  // The code pane: the whole file, edited in blocks. A call first marks the
  // lines it moves, renames or removes, then writes its new lines quickly;
  // when it lands, the changed lines glow green for a moment.
  type Shown = CodeLine & { mark?: 'old' | 'new'; caret?: boolean };
  let code: Shown[] = codeLines(stateAt(time));
  if (current?.kind === 'call' && timing) {
    const { from, to, added, removed, moved } = codeDiff(now.index);
    const addedKeys = new Set(added.map((line) => line.key));
    if (now.elapsed < timing.mark) {
      code = from.map((line) => (removed.has(line.key) || moved.has(line.key) ? { ...line, mark: 'old' } : line));
    } else if (now.elapsed < timing.done) {
      let budget = Math.floor((now.elapsed - timing.mark) / CODE_CHAR_MS);
      code = [];
      for (const line of to) {
        if (!addedKeys.has(line.key)) {
          code.push(moved.has(line.key) ? { ...line, mark: 'new' } : line);
          continue;
        }
        if (budget <= 0) continue;
        const shown = Math.min(line.text.length, budget);
        budget -= line.text.length;
        code.push({ ...line, text: line.text.slice(0, shown), mark: 'new', caret: shown < line.text.length });
      }
    } else if (now.elapsed < timing.done + 1500) {
      code = to.map((line) => (addedKeys.has(line.key) || moved.has(line.key) ? { ...line, mark: 'new' } : line));
    }
  }

  return (
    <div ref={rootRef} className="flex h-full flex-col">
      {/* No heading: the list starts just above the top edge and runs past the bottom. */}
      <div className="h-[60%] overflow-clip bg-[#f2f2f1] px-3">
        <div
          key={view.round}
          ref={listRef}
          className={`-mt-3 flex flex-col motion-safe:transition-opacity motion-safe:duration-700 motion-safe:starting:opacity-0 ${
            hidden ? 'opacity-0' : 'opacity-100'
          }`}
        >
          {view.shown.map((tag) => (
            <div key={tag.id} data-flip-id={tag.id}>
              <Reveal open={tag.open} appear={!BASE_IDS.has(tag.id)}>
                <div className="flex flex-col pb-4">
                  <TagRow
                    label={label(`tag:${tag.id}`, tag.name)}
                    caret={renaming?.target === `tag:${tag.id}`}
                    count={tag.feeds.filter((entry) => entry.open).length}
                    active={active.has(`tag:${tag.id}`)}
                  />
                  {tag.feeds.map((entry) => (
                    <Reveal key={entry.id} open={entry.open} appear={!BASE_IDS.has(`${tag.id}/${entry.id}`)}>
                      <div className="pt-1">
                        <PostRow entry={entry} active={active.has(`feed:${entry.id}`)} />
                      </div>
                    </Reveal>
                  ))}
                </div>
              </Reveal>
            </div>
          ))}
        </div>
      </div>

      <div className="h-[40%] overflow-clip border-t border-[#2a2a2a] bg-[#111] pt-4 font-[ui-monospace,SFMono-Regular,Menlo,monospace] text-[12px]/[1.6] text-[#d8d8d8]">
        {code.map((line, index) => (
          <p
            key={line.key}
            className={`flex min-h-[1.6em] gap-3 px-4 text-[12px] whitespace-pre motion-safe:transition-colors motion-safe:duration-700 ${
              line.mark === 'new'
                ? 'bg-[rgb(120_190_110/0.16)]'
                : line.mark === 'old'
                  ? 'bg-[rgb(220_95_95/0.18)]'
                  : 'bg-[rgb(0_0_0/0)]'
            }`}
          >
            <span className="w-4 shrink-0 text-right text-[12px] text-[#555]">{index + 1}</span>
            <span className="text-[12px]">
              {highlight(line.text)}
              {line.caret ? (
                <span className="ml-px inline-block h-[1.1em] w-[0.55em] translate-y-[0.2em] bg-[#d8d8d8]" />
              ) : null}
            </span>
          </p>
        ))}
      </div>
    </div>
  );
}
