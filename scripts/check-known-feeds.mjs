#!/usr/bin/env node
// Checks the built-in publisher feed list (frontend/src/lib/knownFeeds.ts):
// for each site, does its homepage block us, and does each feed load?
// Run it from the VPS, since bot walls judge the server's IP:
//   docker run --rm -v /opt/peace-rss:/app -w /app node:24-alpine \
//     node --no-warnings scripts/check-known-feeds.mjs
// A site belongs on the list when its homepage is blocked and its feeds load.
import { allKnownFeeds } from '../frontend/src/lib/knownFeeds.ts';

const UA = 'Mozilla/5.0 (compatible; KomorebiReader/1.0; +https://komorebi-reader.com)';

async function check(url) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: '*/*' },
      redirect: 'follow',
      signal: AbortSignal.timeout(15000),
    });
    const body = res.ok ? (await res.text()).slice(0, 4000) : '';
    const feed = /<(rss|feed|rdf:RDF)[\s>]/i.test(body);
    return { status: res.status, feed };
  } catch (err) {
    return { status: 0, feed: false, error: err.cause?.code ?? err.name };
  }
}

const bySite = new Map();
for (const { host, feed } of allKnownFeeds()) {
  if (!bySite.has(host)) bySite.set(host, []);
  bySite.get(host).push(feed);
}

let broken = 0;
for (const [host, feeds] of bySite) {
  const home = await check(`https://www.${host}/`);
  const results = await Promise.all(feeds.map((f) => check(f.url)));
  const ok = results.filter((r) => r.feed).length;
  // A bot wall answers 401/403/429, or just never answers (washingtonpost.com).
  const blocked = [401, 403, 429].includes(home.status) || home.error === 'TimeoutError';
  console.log(
    `\n${host}: homepage ${home.status || home.error}${blocked ? ' (blocked)' : ''}, feeds ${ok}/${feeds.length} OK`,
  );
  feeds.forEach((f, i) => {
    const r = results[i];
    if (!r.feed) broken += 1;
    console.log(`  ${r.feed ? 'ok  ' : 'FAIL'} ${r.status || r.error}  ${f.url}`);
  });
  if (!blocked) console.log('  note: homepage not blocked, so discovery may work without the list');
}
console.log(`\n${broken} broken feed(s).`);
process.exit(broken ? 1 : 0);
