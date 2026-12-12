/**
 * Dev only: one article that holds every kind of markup feeds send, for
 * styling `.entry-content` (styles/entry-content.css) at /dev/article.
 * Sections are numbered so feedback can point at them ("3b looks off").
 * The last part copies real-world markup (Substack, WordPress, Guardian).
 * Images are the landing page's own (public/landing), so it works offline.
 */

const IMG = {
  wide: '/landing/article/read-full.webp',
  forest: '/landing/feed/doc-forest-v2.webp',
  moss: '/landing/feed/science-moss-v3.webp',
  fog: '/landing/feed/science-fog.webp',
  coffee: '/landing/feed/letter-coffee-v2.webp',
  cabin: '/landing/feed/friend-cabin-v3.webp',
  books: '/landing/feed/friend-books.webp',
};

export const MOCK_ARTICLE_HTML = `
<p>This is a test article with every element a feed can send. Each section is numbered, so you can point at one. It renders through the real article view, so what you see here is what a post looks like.</p>

<h2>1. Text and inline styles</h2>
<h3>1a. Inline styles</h3>
<p>A normal paragraph with <strong>bold text</strong>, <em>italic text</em>, <strong><em>both at once</em></strong>, a <a href="https://example.com">link to somewhere</a>, <code>inline code</code>, <mark>highlighted text</mark>, <del>deleted text</del> and <ins>inserted text</ins>, <s>struck text</s>, <u>underlined text</u>, <small>small print</small>, an abbreviation like <abbr title="Really Simple Syndication">RSS</abbr>, a keyboard shortcut <kbd>Cmd</kbd> + <kbd>K</kbd>, a variable <var>x</var>, sample output <samp>OK</samp>, a date <time datetime="2026-12-12">12 December</time>, an inline quote <q>like this one</q>, and a <cite>Book Title</cite>.</p>
<h3>1b. Italic</h3>
<p>Italic with <em>em (emphasis)</em>, with <i>i (alternate voice)</i>, a book title in <cite>cite</cite>, a term being defined with <dfn>dfn</dfn>, and <strong><em>bold italic</em></strong>.</p>
<p><em>A whole paragraph in italics, as sites write standfirsts, editor's notes and photo credits. It runs over two lines so you can see how italic text wraps in the column.</em></p>
<h3>1c. Feed's own inline styles (should look like normal text)</h3>
<p style="color:#ff0000; font-family: Comic Sans MS, cursive; font-size: 30px; background-color: #ffff00;">This paragraph asks for red Comic Sans on yellow. Komorebi ignores the feed's colours and fonts, so it reads like the rest.</p>
<p><span style="color:#000000">Black text that would vanish in Dark</span> and <font color="#ffffff">white text that would vanish in Light</font>.</p>
<div style="background:#000; color:#fff; padding:12px; position:absolute; float:left">A box with its own background, position and float, shown as a plain block.</div>
<h3>1d. Emoji and tiny images in a line</h3>
<p>WordPress emoji <img class="wp-smiley emoji" src="https://s.w.org/images/core/emoji/15.0.3/svg/1f600.svg" alt="😀"> stay in the text, as does a small icon <img src="/images/apple-touch-icon.png" alt="" width="24" height="24"> and a 40px avatar <img src="/landing/feed/friend-cabin-v3.webp" alt="" width="40" height="40"> next to a name.</p>
<h3>1e. Sub, sup and other text</h3>
<p>Chemistry and maths use sub and sup: H<sub>2</sub>O and E = mc<sup>2</sup>. Footnote markers look like this; tap one to read its note.<sup id="fnref1"><a href="#fn1">1</a></sup> Another one follows.<sup id="fnref2"><a href="#fn2">2</a></sup> Substack writes them differently.<a class="footnote-anchor" id="footnote-anchor-3" href="#footnote-3">3</a></p>
<p>A long unbroken URL has to wrap: https://example.com/a/very/long/path/that/keeps/going/and/going/without/any/spaces/at/all/to-test-wrapping-in-a-narrow-column</p>
<p>Line one of a poem<br>line two after a line break<br>and line three.</p>

<h2>2. Headings</h2>
<h1>Heading 1 inside a post</h1>
<p>Some feeds repeat an h1 in the body.</p>
<h2>Heading 2</h2>
<p>Text under heading 2.</p>
<h3>Heading 3</h3>
<p>Text under heading 3.</p>
<h4>Heading 4</h4>
<p>Text under heading 4.</p>
<h5>Heading 5</h5>
<p>Text under heading 5.</p>
<h6>Heading 6</h6>
<p>Text under heading 6.</p>

<h2>3. Quotes</h2>
<h3>3a. Short blockquote</h3>
<blockquote><p>The best way to predict the future is to invent it.</p></blockquote>
<h3>3b. Blockquote with several paragraphs and a source</h3>
<blockquote>
  <p>It was a bright cold day in April, and the clocks were striking thirteen. Winston Smith, his chin nuzzled into his breast in an effort to escape the vile wind, slipped quickly through the glass doors.</p>
  <p>The hallway smelt of boiled cabbage and old rag mats.</p>
  <footer>— <cite>George Orwell, Nineteen Eighty-Four</cite></footer>
</blockquote>
<h3>3c. Bare blockquote (text without a paragraph)</h3>
<blockquote>Some feeds put the text straight in the blockquote, without a paragraph.</blockquote>
<h3>3d. Nested blockquote (email or forum reply)</h3>
<blockquote>
  <p>I agree with this part.</p>
  <blockquote><p>The original message that was quoted.</p></blockquote>
  <p>And this is the reply below it.</p>
</blockquote>
<h3>3e. Pull quote</h3>
<p>Magazines lift one line out of the text and set it large.</p>
<blockquote class="pullquote"><p>Pull quotes repeat a line from the article, larger.</p></blockquote>
<h3>3f. Blockquote with a list and a link</h3>
<blockquote>
  <p>Three rules from the <a href="https://example.com">style guide</a>:</p>
  <ul><li>Short sentences</li><li>Active voice</li><li>No jargon</li></ul>
</blockquote>

<h2>4. Lists</h2>
<h3>4a. Bulleted list</h3>
<ul>
  <li>First item</li>
  <li>Second item, long enough to wrap onto a second line on a phone, so you can see how the text lines up under the first line</li>
  <li>Third item with <strong>bold</strong> and a <a href="https://example.com">link</a></li>
</ul>
<h3>4b. Numbered list</h3>
<ol>
  <li>Preheat the oven</li>
  <li>Mix the dry ingredients</li>
  <li>Fold in the wet ingredients</li>
  <li>Bake for 25 minutes</li>
</ol>
<h3>4c. Nested lists</h3>
<ul>
  <li>Fruit
    <ul>
      <li>Apples
        <ul><li>Granny Smith</li><li>Braeburn</li></ul>
      </li>
      <li>Pears</li>
    </ul>
  </li>
  <li>Vegetables
    <ol><li>Carrots</li><li>Leeks</li></ol>
  </li>
</ul>
<h3>4d. Numbered list starting at 7, with paragraphs inside items</h3>
<ol start="7">
  <li><p>An item with a paragraph inside, as Markdown converters write it.</p></li>
  <li><p>Another one. It has a second paragraph.</p><p>Here it is.</p></li>
</ol>
<h3>4e. Long numbered list (two-digit numbers)</h3>
<ol>
  <li>One</li><li>Two</li><li>Three</li><li>Four</li><li>Five</li><li>Six</li><li>Seven</li><li>Eight</li><li>Nine</li><li>Ten</li><li>Eleven</li><li>Twelve</li>
</ol>
<h3>4f. Task list (GitHub style)</h3>
<ul class="contains-task-list">
  <li class="task-list-item"><input type="checkbox" checked disabled> Done task</li>
  <li class="task-list-item"><input type="checkbox" disabled> Open task</li>
</ul>
<h3>4g. Definition list</h3>
<dl>
  <dt>Komorebi</dt>
  <dd>Sunlight filtering through the leaves of trees.</dd>
  <dt>RSS</dt>
  <dd>A format for following websites. Readers fetch it and show new posts.</dd>
  <dt>Q: Is this an interview?</dt>
  <dd>A: Some sites write interviews as definition lists.</dd>
</dl>

<h2>5. Code</h2>
<h3>5a. Code block</h3>
<pre><code class="language-ts">// Count unread posts per feed
export function unreadByFeed(entries: Entry[]): Map&lt;number, number&gt; {
  const counts = new Map&lt;number, number&gt;();
  for (const entry of entries) {
    if (entry.status !== 'unread') continue;
    counts.set(entry.feed_id, (counts.get(entry.feed_id) ?? 0) + 1);
  }
  return counts;
}</code></pre>
<h3>5b. Code block with a very long line</h3>
<pre><code>curl -sL "https://example.com/api/v1/entries?status=unread&amp;order=published_at&amp;direction=desc&amp;limit=100&amp;offset=0" -H "X-Auth-Token: $TOKEN" | jq '.entries[] | {id, title, url}'</code></pre>
<h3>5c. Preformatted text without code</h3>
<pre>  ASCII art and tables
  +------+------+
  | col1 | col2 |
  +------+------+</pre>
<h3>5d. Highlighted code (spans with classes, as from a syntax highlighter)</h3>
<pre class="highlight"><code><span class="k">const</span> <span class="nx">greeting</span> <span class="o">=</span> <span class="s1">'hello'</span><span class="p">;</span>
<span class="nx">console</span><span class="p">.</span><span class="nx">log</span><span class="p">(</span><span class="nx">greeting</span><span class="p">);</span></code></pre>

<h2>6. Images</h2>
<h3>6a. Image with a caption (figure)</h3>
<figure>
  <img src="${IMG.forest}" alt="A forest" width="1200" height="800">
  <figcaption>A caption under the image. Photo: Credit Name / Agency</figcaption>
</figure>
<h3>6b. Image without a caption</h3>
<p><img src="${IMG.moss}" alt="Moss" width="1200" height="800"></p>
<h3>6c. Image in a link</h3>
<p><a href="https://example.com"><img src="${IMG.fog}" alt="Fog" width="1200" height="800"></a></p>
<h3>6d. Picture element with sources</h3>
<picture>
  <source srcset="${IMG.coffee}" type="image/webp">
  <img src="${IMG.coffee}" alt="Coffee" width="1200" height="800">
</picture>
<h3>6e. Small image (an icon or avatar) inline in text</h3>
<p><img src="${IMG.cabin}" alt="" width="40" height="40"> Text next to a small inline image, like an author avatar.</p>
<h3>6h. Image with align="left" (should not float)</h3>
<p><img src="${IMG.books}" alt="Books" width="600" height="400" align="left">Old feeds float images with align. The text should sit under the image, not beside it.</p>
<h3>6f. Gallery (several images in a row)</h3>
<figure class="gallery">
  <img src="${IMG.books}" alt="Books" width="600" height="400">
  <img src="${IMG.cabin}" alt="Cabin" width="600" height="400">
  <img src="${IMG.coffee}" alt="Coffee" width="600" height="400">
  <figcaption>A gallery caption for all three images.</figcaption>
</figure>
<h3>6g. Wide image (breaks out of the column on desktop)</h3>
<figure><img src="${IMG.wide}" alt="Wide image" width="2400" height="1200"><figcaption>Wide images can be wider than the text on desktop.</figcaption></figure>

<h2>7. Media</h2>
<h3>7a. YouTube embed</h3>
<iframe width="560" height="315" src="https://www.youtube.com/embed/aqz-KE-bpKQ" frameborder="0" allowfullscreen></iframe>
<h3>7b. Vimeo</h3>
<iframe src="https://player.vimeo.com/video/76979871?dnt=1" width="640" height="360" frameborder="0" allowfullscreen></iframe>
<h3>7c. Spotify (track, 152px player)</h3>
<iframe src="https://open.spotify.com/embed/track/11dFghVXANMlKmJXsNCbNl" width="100%" height="152" frameborder="0"></iframe>
<h3>7d. SoundCloud</h3>
<iframe width="100%" height="166" src="https://w.soundcloud.com/player/?url=https%3A//api.soundcloud.com/tracks/293&amp;color=%23ff5500"></iframe>
<h3>7e. Bandcamp (made-up album id: the player may show an error)</h3>
<iframe style="border: 0; width: 100%; height: 120px;" src="https://bandcamp.com/EmbeddedPlayer/album=1/size=large/bgcol=ffffff/linkcol=0687f5/tracklist=false/artwork=small/transparent=true/"></iframe>
<h3>7f. Video with a poster</h3>
<video controls poster="${IMG.fog}" width="1200" height="800"></video>
<h3>7g. Embedded post (a tweet without its script)</h3>
<blockquote class="twitter-tweet"><p lang="en">Embedded social posts arrive as a blockquote with a link, because the script is removed.</p>— Someone (@someone) <a href="https://example.com">December 12, 2026</a></blockquote>

<h2>8. Tables</h2>
<h3>8a. Simple table</h3>
<table>
  <thead><tr><th>Feed</th><th>Posts</th><th>Unread</th></tr></thead>
  <tbody>
    <tr><td>The Guardian</td><td>120</td><td>14</td></tr>
    <tr><td>Altered States</td><td>8</td><td>1</td></tr>
    <tr><td>Quiet Blog</td><td>2</td><td>0</td></tr>
  </tbody>
</table>
<h3>8b. Wide table (scrolls sideways)</h3>
<table>
  <thead><tr><th>Year</th><th>January</th><th>February</th><th>March</th><th>April</th><th>May</th><th>June</th><th>July</th><th>August</th><th>September</th></tr></thead>
  <tbody>
    <tr><td>2025</td><td>10.2</td><td>11.4</td><td>13.9</td><td>16.1</td><td>19.8</td><td>22.3</td><td>24.0</td><td>23.7</td><td>20.5</td></tr>
    <tr><td>2026</td><td>9.8</td><td>12.0</td><td>14.2</td><td>15.7</td><td>20.1</td><td>23.0</td><td>25.2</td><td>24.1</td><td>21.0</td></tr>
  </tbody>
</table>
<h3>8c. Table with a caption</h3>
<table>
  <caption>Table 1. A caption above the table.</caption>
  <tr><th>Key</th><td>Value</td></tr>
  <tr><th>Other key</th><td>Other value</td></tr>
</table>

<h2>9. Asides, notes and dividers</h2>
<h3>9a. Aside</h3>
<aside><p>An aside is a side note: a fact box, an editor's note or a disclosure.</p></aside>
<h3>9b. Editor's note (a paragraph with only italics)</h3>
<p><em>This article was updated on 12 December to correct a date.</em></p>
<h3>9c. Horizontal rule</h3>
<p>Text above the divider.</p>
<hr>
<p>Text below the divider.</p>
<h3>9d. Details (collapsible)</h3>
<details>
  <summary>Show the full transcript</summary>
  <p>The hidden text, shown when you open it.</p>
</details>
<h3>9e. Address and contact block</h3>
<address>Komorebi Reader<br>123 Example Street<br>Amsterdam</address>

<h2>10. Other languages</h2>
<h3>10a. Right-to-left paragraph</h3>
<p dir="rtl" lang="ar">هذه فقرة باللغة العربية لاختبار اتجاه النص من اليمين إلى اليسار.</p>
<h3>10b. Long German word (hyphenation)</h3>
<p lang="de">Donaudampfschifffahrtsgesellschaftskapitän und Rechtsschutzversicherungsgesellschaften sind lange Wörter.</p>
<h3>10c. Japanese text</h3>
<p lang="ja">木漏れ日は、木の葉の間から差し込む日の光のことです。</p>

<h2>11. Real-world markup</h2>
<h3>11a. Substack image with caption</h3>
<div class="captioned-image-container"><figure><a class="image-link image2 is-viewable-img" href="${IMG.forest}"><div class="image2-inset"><picture><source type="image/webp" srcset="${IMG.forest} 424w, ${IMG.forest} 848w"><img src="${IMG.forest}" width="1200" height="800" alt="" class="sizing-normal"></picture></div></a><figcaption class="image-caption">A Substack caption.</figcaption></figure></div>
<h3>11b. Substack pull quote</h3>
<div class="pullquote"><p>Substack wraps pull quotes in a div with a paragraph.</p></div>
<h3>11c. WordPress quote block</h3>
<blockquote class="wp-block-quote"><p>A WordPress quote block.</p><cite>The Author</cite></blockquote>
<h3>11d. Guardian-style figure</h3>
<figure class="element element-image" data-media-id="abc"><img src="${IMG.moss}" alt="Moss close up" width="1000" height="600"><figcaption><span class="element-image__caption">A Guardian caption.</span> <span class="element-image__credit">Photograph: Name/Agency</span></figcaption></figure>
<h3>11e. Medium-style drop of empty paragraphs</h3>
<p></p>
<p>&nbsp;</p>
<p>Empty paragraphs above this one should not leave big gaps.</p>

<h2>12. Footnotes</h2>
<hr>
<ol class="footnotes">
  <li id="fn1"><p>The first footnote, with a link back. <a href="#fnref1">↩</a></p></li>
  <li id="fn2"><p>The second footnote. <a href="#fnref2">↩</a></p></li>
</ol>
<div class="footnote" id="footnote-3"><a class="footnote-number" href="#footnote-anchor-3">3</a><div class="footnote-content"><p>A Substack-style footnote, with a <a href="https://example.com">link</a> inside.</p></div></div>
<p>The end. Read more on the <a href="https://example.com">original site</a>.</p>
`;
