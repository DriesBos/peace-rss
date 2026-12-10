import { MetaLine } from '@/components/LandingPage/Phone';

/*
 * Dev only: candidate videos for feature 2's Watch example, shown as the
 * phone would. Thumbnails come straight from YouTube (dev only, not on the
 * landing) and are greyed with CSS, as the real clip would be.
 */
const CANDIDATES = [
  {
    key: 'A',
    youtube: 'C74amJRp730',
    title: 'A handful of companies, billions of minds',
    source: 'TED',
    paragraphs: [
      'Tristan Harris spent three years as a design ethicist at Google. In this talk he explains how a few rooms of engineers decide what billions of people think about each day.',
      'The trick is not one app but the race between them. Every feed has to be a little more compelling than the last, so they all reach further down, to fear, outrage and the urge to check.',
      'His ask is not to throw the phone away. It is to design for the time we would choose to spend, and to treat attention as something worth protecting.',
    ],
  },
  {
    key: 'B',
    youtube: '3E7hkPZ-HTk',
    title: 'Quit social media',
    source: 'TEDx',
    paragraphs: [
      'Cal Newport, a computer scientist, has never had a social media account. Here he makes the case that you can leave too, and that most of what you fear losing is not real.',
      'His point is about depth. Hard, valuable work needs long stretches of unbroken attention, and a feed trains the opposite: a mind that reaches for something new every few minutes.',
      'What replaces it is slower: doing a few things well, and letting people find you through the work itself.',
    ],
  },
  {
    key: 'C',
    youtube: null,
    title: 'Moments in a white cube',
    source: 'YouTube documentary',
    paragraphs: [
      'One fixed camera, one white room, four small works on the wall. No music, no voice, no cuts. People walk in, stand still, and leave again.',
      'Made as an answer to the 47-second screen: what happens to your eyes when nothing asks for them. The first minute feels long. By the fourth you start to see the shadows.',
      'Watch it with the sound off. It works the way a window does.',
    ],
  },
] as const;

export function WatchCandidates() {
  return (
    <div className="flex flex-wrap items-start justify-center gap-10">
      {CANDIDATES.map((c) => (
        <div key={c.key} className="flex flex-col items-center gap-3">
          <p className="text-[20px] text-[#0d0d0d]">Watch {c.key}</p>
          <div className="w-[410px] rounded-[52px] bg-[#0d0d0d] p-[10px]">
            <div className="rounded-[42px] bg-[#fff] text-[hsl(0_0%_15%)]">
              <div className="flex flex-col gap-6 px-2 pt-24 pb-24">
                <div className="flex flex-col gap-1">
                  <h3 className="font-sans text-[20px]/[1.45] font-normal">{c.title}</h3>
                  <MetaLine date="10.12.2026" source={c.source} />
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={c.youtube ? `https://i.ytimg.com/vi/${c.youtube}/hqdefault.jpg` : '/landing/feed/letter-pour-v2.webp'}
                  alt=""
                  width={374}
                  height={280}
                  className="aspect-4/3 w-full object-cover grayscale"
                />
                {c.paragraphs.map((text) => (
                  <p key={text} className="px-4 text-[16px]/[1.54] tracking-[0.02em]">
                    {text}
                  </p>
                ))}
              </div>
            </div>
          </div>
          {c.youtube ? (
            <a className="text-[14px] text-[#0d0d0d] underline" href={`https://www.youtube.com/watch?v=${c.youtube}`} target="_blank" rel="noreferrer">
              Open on YouTube
            </a>
          ) : (
            <p className="text-[14px] text-[#0d0d0d]">Made-up film, still from Small rituals</p>
          )}
        </div>
      ))}
    </div>
  );
}
