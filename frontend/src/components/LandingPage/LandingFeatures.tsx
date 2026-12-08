'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { landingCopy } from '@/content/landing';
import { AgentPrompt, AgentScreen, useAgentSession } from './AgentScreen';
import { ArticleScreen, type ArticleFormat } from './ArticleScreen';
import { FeedScreen } from './FeedScreen';
import { MOCK_SOURCES, type MockSourceId } from './mockFeed';
import { Phone } from './Phone';
import { SlidingPill, useSlidingPill } from '../Nav/SlidingPill';

/* Nav-style glass, as in the reader's menu. */
const glassPanel =
  'rounded-[24px] border border-[rgb(255_255_255/0.6)] bg-[rgb(255_255_255/0.62)] p-1 backdrop-blur-[24px]';
const row = 'flex h-10 items-center rounded-[20px] px-3 text-[14px] text-[#1f2124]';

/** Text (title, copy, optional controls) beside a phone; `flip` puts the phone first on desktop. */
function FeatureRow({
  title,
  text,
  controls,
  phone,
  flip = false,
  mobileControls = 'inline',
  compact = false,
  titleRef,
}: {
  title: string;
  titleRef?: RefObject<HTMLHeadingElement | null>;
  /** One paragraph, or several. */
  text: string | string[];
  controls?: ReactNode;
  phone: ReactNode;
  flip?: boolean;
  /**
   * Where the controls go on small screens: under the text (`inline`), over
   * the phone's lower-left corner (`overlay`) or centred under the phone (`below`).
   */
  mobileControls?: 'inline' | 'overlay' | 'below';
  /**
   * Small screens: draw the phone a little smaller and let the controls run
   * wider over it, so text, phone and controls fit in about one screen.
   */
  compact?: boolean;
}) {
  const paragraphs = (Array.isArray(text) ? text : [text]).map((paragraph) => (
    <p key={paragraph} className="text-[16px]/[1.5] text-[#4b4f54]">
      {paragraph}
    </p>
  ));
  const heading = (
    <h2
      ref={titleRef}
      className="font-headline text-[32px]/[1.05] font-normal tracking-[-0.01em] text-[#232323] min-[880px]:text-[44px]/[1.05]"
    >
      {title}
    </h2>
  );

  // On small screens the controls can leave the text: the text, then the
  // phone, with the controls resting on its lower-left corner or centred
  // under it. From 880px it's the usual row, with the controls under the text.
  if (controls && mobileControls !== 'inline') {
    const textCol = flip ? 'min-[880px]:col-start-2' : 'min-[880px]:col-start-1';
    const phoneCol = flip ? 'min-[880px]:col-start-1' : 'min-[880px]:col-start-2';
    const overlay = mobileControls === 'overlay';
    return (
      <section
        className={`mx-auto grid w-full max-w-[380px] grid-cols-1 min-[880px]:w-auto min-[880px]:max-w-none min-[880px]:justify-center min-[880px]:gap-x-24 ${
          flip ? 'min-[880px]:grid-cols-[auto_380px]' : 'min-[880px]:grid-cols-[380px_auto]'
        }`}
      >
        <div className={`flex flex-col gap-4 pb-12 min-[880px]:row-start-1 min-[880px]:self-end min-[880px]:pb-0 ${textCol}`}>
          {heading}
          {paragraphs}
        </div>
        <div
          className={`col-start-1 row-start-2 min-[880px]:row-span-2 min-[880px]:row-start-1 min-[880px]:self-center ${phoneCol} ${
            overlay ? 'justify-self-end' : 'justify-self-center'
          } ${compact ? 'max-[879px]:[zoom:0.85]' : ''}`}
        >
          {phone}
        </div>
        <div
          className={`relative z-10 col-start-1 min-[880px]:row-start-2 min-[880px]:translate-y-0 min-[880px]:self-start min-[880px]:justify-self-start min-[880px]:pt-6 ${textCol} ${
            overlay ? 'row-start-2 translate-y-6 self-end justify-self-start' : 'row-start-3 justify-self-center pt-4'
          } ${compact ? 'w-[88%] min-[880px]:w-auto' : ''}`}
        >
          {controls}
        </div>
      </section>
    );
  }

  return (
    <section
      className={`flex flex-col items-center gap-12 min-[880px]:flex-row min-[880px]:justify-center min-[880px]:gap-24 ${
        flip ? 'min-[880px]:flex-row-reverse' : ''
      }`}
    >
      <div className="flex w-full max-w-[380px] flex-col gap-4">
        {heading}
        {paragraphs}
        {controls ? <div className="pt-2">{controls}</div> : null}
      </div>
      {phone}
    </section>
  );
}

const ALL_OFF = Object.fromEntries(MOCK_SOURCES.map((source) => [source.id, false])) as Record<MockSourceId, boolean>;

/** Switched on, one after the other, when the title first comes into view. */
const INTRO: { id: MockSourceId; delay: number }[] = [
  { id: 'friend', delay: 250 },
  { id: 'letter', delay: 800 },
];

/** Autoplay keeps between two and four sources on. */
const MIN_ON = 2;
const MAX_ON = 4;
/** After the reader touches a switch, autoplay waits this long. */
const IDLE_MS = 10_000;

/** A human-ish pause: mostly a few seconds, now and then quick or long. */
function nextPause() {
  const roll = Math.random();
  if (roll < 0.18) return 1100 + Math.random() * 900;
  if (roll > 0.88) return 7000 + Math.random() * 2500;
  return 2500 + Math.random() * 3500;
}

/** Which source to switch next: add at the minimum, remove at the maximum, else either. */
function nextToggle(enabled: Record<MockSourceId, boolean>, last: MockSourceId | null) {
  const on = MOCK_SOURCES.filter((source) => enabled[source.id]).length;
  const add = on <= MIN_ON ? true : on >= MAX_ON ? false : Math.random() < 0.55;
  const options = MOCK_SOURCES.filter((source) => enabled[source.id] !== add && source.id !== last);
  return options[Math.floor(Math.random() * options.length)]?.id ?? null;
}

function SourcesFeature() {
  const [enabled, setEnabled] = useState(ALL_OFF);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const enabledRef = useRef(enabled);
  const lastTouch = useRef(0);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  // Everything starts off; once the title scrolls in, two sources switch on
  // so the list fills in front of the reader. After that, while the section
  // is on screen, a source switches on or off every few seconds, as if
  // someone were trying things out. A touch on a switch pauses it for a while.
  useEffect(() => {
    const title = titleRef.current;
    if (!title) return;
    const turnOn = (id: MockSourceId) => {
      if (!lastTouch.current) setEnabled((current) => ({ ...current, [id]: true }));
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      INTRO.forEach(({ id }) => turnOn(id));
      return;
    }
    const timers: number[] = [];
    let visible = false;
    let last: MockSourceId | null = 'letter';
    let autoplay = 0;

    const step = () => {
      const idle = Date.now() - lastTouch.current > IDLE_MS;
      if (visible && idle) {
        const id = nextToggle(enabledRef.current, last);
        if (id) {
          last = id;
          setEnabled((current) => ({ ...current, [id]: !current[id] }));
        }
      }
      autoplay = window.setTimeout(step, visible && idle ? nextPause() : 1000);
    };

    // The intro waits for the whole title; autoplay runs while the section shows.
    const intro = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        intro.disconnect();
        visible = true;
        INTRO.forEach(({ id, delay }) => timers.push(window.setTimeout(() => turnOn(id), delay)));
        autoplay = window.setTimeout(step, 4000);
      },
      { threshold: 1 },
    );
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = Boolean(entry?.isIntersecting);
      },
      { threshold: 0.25 },
    );
    intro.observe(title);
    const section = title.closest('section');
    if (section) observer.observe(section);
    return () => {
      intro.disconnect();
      observer.disconnect();
      timers.forEach((timer) => window.clearTimeout(timer));
      window.clearTimeout(autoplay);
    };
  }, []);

  return (
    <FeatureRow
      mobileControls="overlay"
      titleRef={titleRef}
      title={landingCopy.features.sources.title}
      text={landingCopy.features.sources.text}
      controls={
        <ul className={`${glassPanel} flex w-[248px] flex-col`}>
          {MOCK_SOURCES.map((source) => {
            const on = enabled[source.id];
            return (
              <li key={source.id}>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  onClick={() => {
                    lastTouch.current = Date.now();
                    setEnabled((current) => ({ ...current, [source.id]: !current[source.id] }));
                  }}
                  className={`${row} w-full cursor-pointer justify-between gap-3 motion-safe:transition-colors ${
                    on ? 'bg-[rgb(255_255_255/0.95)]' : 'text-[rgb(31_33_36/0.7)]'
                  }`}
                >
                  <span className="text-[14px]">{source.name}</span>
                  <span
                    aria-hidden="true"
                    className={`relative h-4 w-7 shrink-0 rounded-full motion-safe:transition-colors ${
                      on ? 'bg-[#1f2124]' : 'bg-[rgb(31_33_36/0.15)]'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 size-3 rounded-full bg-[#fff] motion-safe:transition-transform ${
                        on ? 'translate-x-3' : ''
                      }`}
                    />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      }
      phone={
        <Phone>
          <FeedScreen enabled={enabled} />
        </Phone>
      }
    />
  );
}

const FORMATS: ArticleFormat[] = ['Read', 'Listen', 'Watch'];
/** The phone shows each page in turn, starting with Watch. */
const CYCLE: ArticleFormat[] = ['Watch', 'Read', 'Listen'];
/** How long each page shows; Listen gets longer, so its player can open and run a while. */
const CYCLE_MS: Record<ArticleFormat, number> = { Watch: 6500, Read: 6500, Listen: 7500 };

function FormatsFeature() {
  const [format, setFormat] = useState<ArticleFormat>('Watch');
  const titleRef = useRef<HTMLHeadingElement>(null);
  const lastTouch = useRef(0);
  const listening = useRef(false);
  const formatRef = useRef(format);
  // One dark pill that slides to the picked format, as in the app's menu.
  const { groupRef: pillGroupRef, box: pillBox } = useSlidingPill<HTMLDivElement>(format);

  useEffect(() => {
    formatRef.current = format;
  }, [format]);

  const onPlayingChange = useCallback((playing: boolean) => {
    listening.current = playing;
  }, []);
  const onInteract = useCallback(() => {
    lastTouch.current = Date.now();
  }, []);

  // While the section is on screen, the phone moves on to the next page every
  // few seconds. A pick or a press on the player holds it for a while, and it
  // never moves on while the reader has the player running (the Listen
  // page's own demo play doesn't count).
  useEffect(() => {
    const section = titleRef.current?.closest('section');
    if (!section || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let timer = 0;
    const stop = () => window.clearInterval(timer);
    const observer = new IntersectionObserver(
      ([entry]) => {
        stop();
        if (!entry?.isIntersecting) return;
        let since = Date.now();
        timer = window.setInterval(() => {
          const now = Date.now();
          if (listening.current || now - lastTouch.current < IDLE_MS) {
            since = now;
            return;
          }
          if (now - since < CYCLE_MS[formatRef.current]) return;
          since = now;
          setFormat(CYCLE[(CYCLE.indexOf(formatRef.current) + 1) % CYCLE.length] ?? 'Watch');
        }, 250);
      },
      { threshold: 0.25 },
    );
    observer.observe(section);
    return () => {
      observer.disconnect();
      stop();
    };
  }, []);

  return (
    <FeatureRow
      flip
      mobileControls="below"
      titleRef={titleRef}
      title={landingCopy.features.formats.title}
      text={landingCopy.features.formats.text}
      controls={
        <div
          ref={pillGroupRef}
          role="group"
          aria-label={landingCopy.features.formats.pickerLabel}
          className={`${glassPanel} relative inline-flex gap-1 rounded-full`}
        >
          <SlidingPill box={pillBox} className="bg-[#1f2124]" />
          {FORMATS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={format === option}
              data-pill-active={format === option || undefined}
              onClick={() => {
                lastTouch.current = Date.now();
                setFormat(option);
              }}
              className={`${row} relative cursor-pointer px-4 motion-safe:transition-colors motion-safe:duration-(--duration-base) ${
                format === option ? 'text-[#fff]' : ''
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      }
      phone={
        <Phone>
          <ArticleScreen format={format} onPlayingChange={onPlayingChange} onInteract={onInteract} />
        </Phone>
      }
    />
  );
}

/** The prompt box beside the phone and the phone share one clock. */
function AgentFeature() {
  const session = useAgentSession();
  return (
    <FeatureRow
      mobileControls="overlay"
      compact
      title={landingCopy.features.agent.title}
      text={landingCopy.features.agent.text}
      controls={<AgentPrompt session={session} />}
      phone={
        <Phone>
          <AgentScreen session={session} />
        </Phone>
      }
    />
  );
}

/** Three rows of text and a phone; the middle row puts the phone on the left. */
export function LandingFeatures() {
  return (
    <div className="flex flex-col gap-28 min-[880px]:gap-40">
      <SourcesFeature />
      <FormatsFeature />
      <AgentFeature />
    </div>
  );
}
