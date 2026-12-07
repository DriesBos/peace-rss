/**
 * Invented sources and posts for the landing page's phone mock-ups.
 * Images, all taken in Japan, live in public/landing/feed (credits in CREDITS.md there).
 */

export type MockSourceId = 'friend' | 'podcast' | 'letter' | 'science' | 'doc';

export const MOCK_SOURCES: { id: MockSourceId; name: string }[] = [
  { id: 'friend', name: 'A friend’s blog' },
  { id: 'podcast', name: 'A design podcast' },
  { id: 'letter', name: 'A weekly newsletter' },
  { id: 'science', name: 'A slow science journal' },
  { id: 'doc', name: 'A YouTube documentary' },
];

export type MockPost = {
  source: MockSourceId;
  title: string;
  /** Two or three lines in the list. */
  excerpt: string;
  image: string;
  /** Hours before now: the list is newest first. */
  hoursAgo: number;
};

const img = (name: string) => `/landing/feed/${name}.webp`;

export const MOCK_POSTS: MockPost[] = [
  { source: 'science', title: 'Why leaves make round suns', excerpt: 'Every gap between two leaves works like a tiny pinhole camera.', image: img('science-shadows'), hoursAgo: 1 },
  { source: 'friend', title: 'Three days in Kinosaki Onsen', excerpt: 'Seven baths, one yukata, no plans.', image: img('friend-cabin'), hoursAgo: 3 },
  { source: 'doc', title: 'Five studies on light', excerpt: 'One bamboo grove and a single day, filmed from the first light until the long gold of the evening, without a word.', image: img('doc-forest'), hoursAgo: 5 },
  { source: 'podcast', title: '41. The long middle', excerpt: 'Most projects start with energy and end with relief. This one is about the middle.', image: img('podcast-window'), hoursAgo: 8 },
  { source: 'letter', title: 'Small rituals', excerpt: 'The kettle, the cup, four minutes of waiting.', image: img('letter-pour'), hoursAgo: 11 },
  { source: 'friend', title: 'Walking the Kamo River', excerpt: 'From Demachiyanagi to Gojo, past herons and students on the stepping stones.', image: img('friend-canal'), hoursAgo: 20 },
  { source: 'science', title: 'The colour of fog', excerpt: 'Fog isn’t grey, it’s every colour at once, scattered evenly. Why the world goes soft and quiet on a November morning.', image: img('science-fog'), hoursAgo: 26 },
  { source: 'doc', title: 'The quiet mountain of Osorezan', excerpt: 'A volcanic lake, sulphur and wind at the edge of the north.', image: img('doc-lighthouse'), hoursAgo: 30 },
  { source: 'podcast', title: '40. Designing for quiet', excerpt: 'On calm defaults, empty states and enough.', image: img('podcast-quiet'), hoursAgo: 34 },
  { source: 'letter', title: 'Notes from an old kissaten', excerpt: 'Siphon coffee, a thick slice of toast and a radio playing jazz very softly.', image: img('letter-coffee'), hoursAgo: 44 },
  { source: 'friend', title: 'A week without my phone', excerpt: 'Day one was strange, day three was boring, and by day five I had read two books and started writing letters again.', image: img('friend-desk'), hoursAgo: 52 },
  { source: 'science', title: 'What bamboo knows about wind', excerpt: 'It bends almost to the ground and comes back. A short study of hollow stems.', image: img('science-mushrooms'), hoursAgo: 60 },
  { source: 'podcast', title: '39. A day in Jimbocho', excerpt: 'An afternoon in Tokyo’s book town, looking for type that aged well.', image: img('podcast-type'), hoursAgo: 70 },
  { source: 'doc', title: 'A year on Yakushima', excerpt: 'Rain, cedar forest and an old logging track.', image: img('doc-island'), hoursAgo: 76 },
  { source: 'letter', title: 'The case for fewer tabs', excerpt: 'Read one thing at a time, all the way through.', image: img('letter-desk'), hoursAgo: 90 },
  { source: 'friend', title: 'The bakery on the corner', excerpt: 'They start at four with the radio on low. By seven the queue reaches the bus stop.', image: img('friend-bakery'), hoursAgo: 100 },
  { source: 'science', title: 'How moss survives a dry summer', excerpt: 'Moss can lose almost all its water and simply wait. One rain later it turns green again within the hour, as if nothing happened.', image: img('science-moss'), hoursAgo: 112 },
  { source: 'podcast', title: '38. Repairing with gold', excerpt: 'A potter on kintsugi, and why a mended bowl can be more beautiful than new.', image: img('podcast-ceramics'), hoursAgo: 120 },
  { source: 'doc', title: 'A Kyoto side street at dawn', excerpt: 'Before the shops open, only the sweepers and the cats.', image: img('doc-glass'), hoursAgo: 130 },
  { source: 'letter', title: 'Letters from the rice field', excerpt: 'The water is let in, the seedlings go in by hand, and then everyone waits.', image: img('letter-allotment'), hoursAgo: 142 },
  { source: 'friend', title: 'What I read in November', excerpt: 'Two novels, one about mushrooms, one unfinished.', image: img('friend-books'), hoursAgo: 160 },
  { source: 'science', title: 'Counting hawks over the river', excerpt: 'Every winter afternoon they ride the warm air above the water. Volunteers try to count them.', image: img('science-starlings'), hoursAgo: 170 },
  { source: 'podcast', title: '37. Paper prototypes, still', excerpt: 'Why a pen and index cards still win.', image: img('podcast-notebook'), hoursAgo: 182 },
  { source: 'letter', title: 'On keeping a commonplace book', excerpt: 'A notebook for other people’s sentences. How the habit worked for centuries of readers, and how to start one today by a quiet window.', image: img('letter-journal'), hoursAgo: 190 },
  { source: 'doc', title: 'Where rivers braid', excerpt: 'In wide valleys rivers split, wander and meet again.', image: img('doc-river'), hoursAgo: 200 },
];

export function sourceName(id: MockSourceId) {
  return MOCK_SOURCES.find((source) => source.id === id)?.name ?? '';
}

/** DD.MM.YYYY, like the app's article meta. */
export function mockDate(hoursAgo: number) {
  const date = new Date(Date.now() - hoursAgo * 3_600_000);
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}.${month}.${date.getFullYear()}`;
}
