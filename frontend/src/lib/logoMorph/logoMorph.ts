/**
 * Logo morph: round spots that sit on a word swell, merge like metaballs and
 * flow into the letter forms. Framework-free so it can be tuned in isolation.
 *
 * How it works
 * - The word is rasterised (one fillText per character, at the positions the
 *   real text has on the page) and turned into a signed distance field (SDF)
 *   with an exact Euclidean distance transform.
 * - Spots are spread evenly over the inside of the strokes (farthest-point
 *   sampling over pixels well inside the ink).
 * - A WebGL fragment shader draws, per pixel, a blend of two distance fields:
 *   the spots merged with a smooth minimum (the metaball necks) and the
 *   letters' SDF. Blending distance fields moves the outline continuously
 *   from blobs to glyphs, so the dots grow into the letters rather than
 *   revealing them. Each pixel starts its blend at its own time (left to
 *   right plus a soft noise), and a small wobble lives only mid-morph.
 * - At the end the field is exactly the letters' SDF, so the plain heading
 *   text can take over without a visible change.
 */

export type LogoMorphSettings = {
  /** Spots on the letters when the page opens. */
  spots: number;
  /** Spot radius at the start, px at a 200px logo (all sizes scale with the font). */
  startSize: number;
  /** Extra radius each spot swells by before and while the letters take over. */
  grow: number;
  /** Wait before anything moves (s). */
  pause: number;
  /** Time the spots take to swell (s). */
  swell: number;
  /** From the end of the pause until the morph into letters starts (s). */
  morphDelay: number;
  /** How long one point of the outline takes to flow from blobs to letter (s). */
  morph: number;
  /** Spread of the morph start across the word (s). */
  stagger: number;
  /** 0: morph order follows a soft noise, 1: strictly left to right. */
  leftToRight: number;
  /** Smooth-minimum radius between spots, px: bigger = wider, softer necks. */
  merge: number;
  /** Organic wobble of the outline mid-morph, px. */
  wobble: number;
  /** Soft fade on the spots' outer edge at the start, px; sharpens to a crisp edge as they morph. */
  soften: number;
  /** How far into its morph (0–1) a point has turned from sunlight to ink. */
  inkAt: number;
  ease: 'inout' | 'menu' | 'out';
  /**
   * Where in the effect the page starts showing it (0–1). Above 0 the logo is
   * already mostly formed on first paint and only its last moments play.
   */
  startFrom: number;
  /** Real time the visible part takes (s): the effect from `startFrom` to the end is stretched to it. */
  playFor: number;
  /** Picks the spot layout. */
  seed: number;
};

export const LOGO_MORPH_DEFAULTS: LogoMorphSettings = {
  spots: 11,
  startSize: 24,
  grow: 11,
  pause: 0,
  swell: 1.05,
  morphDelay: 0,
  morph: 1.1,
  stagger: 0.4,
  leftToRight: 0,
  merge: 34,
  wobble: 12,
  soften: 10,
  inkAt: 0.6,
  ease: 'inout',
  startFrom: 0.8,
  playFor: 3,
  seed: 3,
};

/** The sun colour of the landing page's dappled light (KomorebiLight's `sun`). */
export const LOGO_LIGHT: [number, number, number] = [1, 0.975, 0.92];

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export const logoMorphDuration = (s: LogoMorphSettings) =>
  s.pause + Math.max(s.swell, s.morphDelay + s.stagger + s.morph);

/** Effect time shown at `real` seconds after the intro starts (see startFrom / playFor). */
export const logoMorphClock = (s: LogoMorphSettings, real: number) => {
  const total = logoMorphDuration(s);
  const from = clamp01(s.startFrom) * total;
  return Math.min(total, from + (real / Math.max(0.05, s.playFor)) * (total - from));
};

const MAX_SPOTS = 96;
const navRaw = (x: number) => 1 - Math.exp(-7 * x) * Math.cos(4 * x);
const EASES: Record<LogoMorphSettings['ease'], (t: number) => number> = {
  inout: (t) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(t)),
  out: (t) => 1 - (1 - clamp01(t)) ** 3,
  menu: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : navRaw(t) + t * (1 - navRaw(1))),
};

function seeded(seed: number) {
  let s = (seed * 7919 + 13) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** 1D squared distance transform (Felzenszwalb & Huttenlocher). */
function edt1d(f: Float32Array, n: number, d: Float32Array, v: Int32Array, z: Float32Array) {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
    while (s <= z[k]!) {
      k--;
      s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1]! < q) k++;
    d[q] = (q - v[k]!) ** 2 + f[v[k]!]!;
  }
}

/** Squared distance from every pixel to the nearest pixel where `on` is true. */
function edt(on: Uint8Array, w: number, h: number): Float32Array {
  const INF = 1e20;
  const grid = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) grid[i] = on[i] ? 0 : INF;
  const n = Math.max(w, h);
  const f = new Float32Array(n);
  const d = new Float32Array(n);
  const v = new Int32Array(n);
  const z = new Float32Array(n + 1);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x]!;
    edt1d(f, h, d, v, z);
    for (let y = 0; y < h; y++) grid[y * w + x] = d[y]!;
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = grid[y * w + x]!;
    edt1d(f, w, d, v, z);
    for (let x = 0; x < w; x++) grid[y * w + x] = d[x]!;
  }
  return grid;
}

export type LogoLayout = {
  /** Room around the heading's box so swelling spots aren't cut off, CSS px. */
  pad: number;
  /** Overlay size in CSS px: the heading's box plus `pad` on every side. */
  width: number;
  height: number;
  /** Device pixels per CSS px used for the field. */
  dpr: number;
  /** font size / 200: the settings' px values are multiplied by this. */
  scale: number;
  /** Signed distance, CSS px, encoded 0..255 around 128 over ±range. */
  sdf: Uint8Array;
  range: number;
  /** Candidate spot centres: inside the strokes, CSS px. */
  candidates: [number, number][];
};

/**
 * Reads the letters from the heading (first child must be its text node) and
 * builds the distance field. `marker` is a zero-size inline-block at the end
 * of the text, whose bottom is the baseline.
 */
export function measureLogo(h1: HTMLElement, marker: HTMLElement): LogoLayout | null {
  const text = h1.firstChild;
  if (!text || text.nodeType !== Node.TEXT_NODE) return null;
  const box = h1.getBoundingClientRect();
  const value = text.textContent ?? '';
  const range = document.createRange();
  const chars: { ch: string; x: number }[] = [];
  for (let i = 0; i < value.length; i++) {
    range.setStart(text, i);
    range.setEnd(text, i + 1);
    chars.push({ ch: value[i] ?? '', x: range.getBoundingClientRect().left - box.left });
  }
  const baseline = marker.getBoundingClientRect().bottom - box.top;
  const cs = getComputedStyle(h1);
  const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const scale = parseFloat(cs.fontSize) / 200 || 1;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const pad = Math.ceil(48 * scale);
  const width = Math.ceil(box.width) + pad * 2;
  const height = Math.ceil(box.height) + pad * 2;
  const W = Math.ceil(width * dpr);
  const H = Math.ceil(height * dpr);
  if (!W || !H) return null;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.scale(dpr, dpr);
  ctx.font = font;
  chars.forEach((c) => ctx.fillText(c.ch, c.x + pad, baseline + pad));
  const px = ctx.getImageData(0, 0, W, H).data;

  const ink = new Uint8Array(W * H);
  const out = new Uint8Array(W * H);
  let any = false;
  for (let i = 0; i < W * H; i++) {
    const a = px[i * 4 + 3]! > 127;
    ink[i] = a ? 1 : 0;
    out[i] = a ? 0 : 1;
    any ||= a;
  }
  if (!any) return null;
  const toInk = edt(ink, W, H);
  const toOut = edt(out, W, H);
  const rangePx = 40 * scale;
  const sdf = new Uint8Array(W * H);
  const candidates: [number, number][] = [];
  const depth = 6 * scale; // only pick spots at least this deep inside a stroke
  const step = Math.max(1, Math.round(2 * dpr * scale));
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      // Pixel-centred signed distance, in CSS px (negative inside).
      const d = (ink[i] ? -(Math.sqrt(toOut[i]!) - 0.5) : Math.sqrt(toInk[i]!) - 0.5) / dpr;
      sdf[i] = Math.round(255 * clamp01(0.5 + d / (2 * rangePx)));
      if (d < -depth && x % step === 0 && y % step === 0) candidates.push([x / dpr, y / dpr]);
    }
  }
  if (!candidates.length) {
    for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) if (ink[y * W + x]) candidates.push([x / dpr, y / dpr]);
  }
  return { pad, width, height, dpr, scale, sdf, range: rangePx, candidates };
}

export type LogoSpot = { x: number; y: number; delay: number };

/** Even spread over the strokes: farthest-point sampling with a little jitter. */
export function placeSpots(layout: LogoLayout, s: LogoMorphSettings): LogoSpot[] {
  const cands = layout.candidates;
  const n = Math.min(s.spots, cands.length, MAX_SPOTS);
  const rand = seeded(s.seed);
  const dist = new Float32Array(cands.length).fill(Infinity);
  const jitter = Float32Array.from(cands, () => 0.8 + 0.4 * rand());
  const spots: LogoSpot[] = [];
  let pick = Math.floor(rand() * cands.length);
  for (let k = 0; k < n; k++) {
    const [px, py] = cands[pick]!;
    spots.push({ x: px, y: py, delay: rand() * 0.35 });
    let best = 0;
    let bestScore = -1;
    for (let i = 0; i < cands.length; i++) {
      const [cx, cy] = cands[i]!;
      const d = (cx - px) ** 2 + (cy - py) ** 2;
      if (d < dist[i]!) dist[i] = d;
      const score = dist[i]! * jitter[i]!;
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    pick = best;
  }
  return spots;
}

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `
#extension GL_OES_standard_derivatives : enable
precision highp float;
varying vec2 vUv;
uniform sampler2D uSdf;
uniform vec2 uSize;      // CSS px
uniform float uDpr;
uniform float uRange;
uniform vec3 uSpots[${MAX_SPOTS}];
uniform int uCount;
uniform float uK;        // smooth-min radius
uniform float uTime;     // morph clock: seconds since the morph could start
uniform float uMorph;
uniform float uStagger;
uniform float uLtr;
uniform float uWobble;
uniform float uScale;
uniform int uEase;
uniform vec3 uColor;
uniform vec3 uLight;
uniform float uSoften;
uniform float uInkAt;

float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
float ease(float t) {
  t = clamp(t, 0.0, 1.0);
  if (uEase == 1) {
    float r = 1.0 - exp(-7.0 * t) * cos(4.0 * t);
    return r + t * (1.0 - (1.0 - exp(-7.0) * cos(4.0)));
  }
  if (uEase == 2) return 1.0 - pow(1.0 - t, 3.0);
  return 0.5 - 0.5 * cos(3.14159265 * t);
}
void main() {
  vec2 p = vec2(vUv.x, 1.0 - vUv.y) * uSize;
  float letter = (texture2D(uSdf, vec2(vUv.x, 1.0 - vUv.y)).r - 0.5) * 2.0 * uRange;
  float blob = 1e5;
  for (int i = 0; i < ${MAX_SPOTS}; i++) {
    if (i >= uCount) break;
    vec3 s = uSpots[i];
    blob = smin(blob, length(p - s.xy) - s.z, uK);
  }
  vec2 q = p / uScale;
  float noise = 0.5 + 0.5 * sin(q.x * 0.013 + 1.7) * cos(q.y * 0.021 + 0.4);
  float order = uLtr * (p.x / uSize.x) + (1.0 - uLtr) * noise;
  float m = ease((uTime - uStagger * order) / uMorph);
  float d = mix(blob, letter, m);
  float w = sin(q.x * 0.06 + uTime * 2.3) * sin(q.y * 0.07 - uTime * 1.9);
  d += uWobble * uScale * w * 4.0 * m * (1.0 - m);
  // Mid-morph the blended field isn't a true distance (its slope drifts from
  // 1), so the edge is anti-aliased by its screen-space slope, not by dpr.
  // Spots start as soft sun spots and end as crisp ink: the edge fade
  // shrinks from uSoften to one pixel and the colour runs from light to ink.
  float aa = max(fwidth(d), 1e-3);
  float soft = max(aa, uSoften * uScale * (1.0 - m));
  float a = clamp(0.5 - d / soft, 0.0, 1.0);
  vec3 col = mix(uLight, uColor, smoothstep(0.0, max(uInkAt, 0.01), m));
  gl_FragColor = vec4(col * a, a);
}`;

/**
 * Draws the morph into `canvas` (sized here to the layout). Returns null when
 * WebGL isn't available; the caller then just shows the text.
 */
export function createLogoMorph(
  canvas: HTMLCanvasElement,
  layout: LogoLayout,
  color: [number, number, number],
  light: [number, number, number] = LOGO_LIGHT,
) {
  const W = Math.ceil(layout.width * layout.dpr);
  const H = Math.ceil(layout.height * layout.dpr);
  canvas.width = W;
  canvas.height = H;
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl || !gl.getExtension('OES_standard_derivatives')) return null;
  const shader = (type: number, src: string) => {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
  };
  const vs = shader(gl.VERTEX_SHADER, VERT);
  const fs = shader(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;
  const prog = gl.createProgram()!;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, W, H, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, layout.sdf);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const u = (name: string) => gl.getUniformLocation(prog, name);
  gl.uniform1i(u('uSdf'), 0);
  gl.uniform2f(u('uSize'), layout.width, layout.height);
  gl.uniform1f(u('uDpr'), layout.dpr);
  gl.uniform1f(u('uRange'), layout.range);
  gl.uniform1f(u('uScale'), layout.scale);
  gl.uniform3f(u('uColor'), color[0], color[1], color[2]);
  gl.uniform3f(u('uLight'), light[0], light[1], light[2]);
  gl.viewport(0, 0, W, H);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const spotData = new Float32Array(MAX_SPOTS * 3);
  const loc = {
    spots: u('uSpots[0]'),
    count: u('uCount'),
    k: u('uK'),
    time: u('uTime'),
    morph: u('uMorph'),
    stagger: u('uStagger'),
    ltr: u('uLtr'),
    wobble: u('uWobble'),
    ease: u('uEase'),
    soften: u('uSoften'),
    inkAt: u('uInkAt'),
  };

  return {
    /** Draw the frame at `t` seconds from the start. */
    draw(t: number, spots: LogoSpot[], s: LogoMorphSettings) {
      const ease = EASES[s.ease] ?? EASES.inout;
      const k = layout.scale;
      const swellT = t - s.pause;
      spots.forEach((sp, i) => {
        const g = ease((swellT - sp.delay * Math.min(1, s.swell)) / s.swell);
        spotData[i * 3] = sp.x;
        spotData[i * 3 + 1] = sp.y;
        spotData[i * 3 + 2] = (s.startSize + s.grow * g) * k;
      });
      gl.uniform3fv(loc.spots, spotData);
      gl.uniform1i(loc.count, spots.length);
      gl.uniform1f(loc.k, Math.max(0.01, s.merge * k));
      gl.uniform1f(loc.time, t - s.pause - s.morphDelay);
      gl.uniform1f(loc.morph, Math.max(0.01, s.morph));
      gl.uniform1f(loc.stagger, s.stagger);
      gl.uniform1f(loc.ltr, s.leftToRight);
      gl.uniform1f(loc.wobble, s.wobble);
      gl.uniform1f(loc.soften, s.soften);
      gl.uniform1f(loc.inkAt, s.inkAt);
      gl.uniform1i(loc.ease, s.ease === 'menu' ? 1 : s.ease === 'out' ? 2 : 0);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    dispose() {
      gl.deleteTexture(tex);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
