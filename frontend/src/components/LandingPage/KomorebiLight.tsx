'use client';

import { useEffect, useRef } from 'react';

/** Canvas pixels per CSS pixel: the light is soft, so half resolution is plenty. */
const RENDER_SCALE = 0.5;
/** Radius of the bloom around the page's bottom-left corner, in CSS pixels. */
const BLOOM_RADIUS = 1100;
/**
 * The size of the light, as the CSS pixels one unit of the pattern spans:
 * 2.5× the width, at least 2200 (phones) and at most 4000 (wide screens).
 * Never the page's height, so short pages (About, Terms) get the same large,
 * calm pieces as the home page.
 */
const MIN_SCALE_HEIGHT = 2200;
const MAX_SCALE_HEIGHT = 4000;
const WIDTH_TO_SCALE_HEIGHT = 2.5;
/** The clock starts here, so the first frame already looks settled. */
const START_TIME = 20;
const POINTER_EASE = 0.03;
/**
 * The canvas is part of the page, so the browser scrolls it with everything
 * else (smooth, on the compositor, also in iOS momentum scrolling). It's the
 * large viewport tall plus this margin above and below, in viewport heights;
 * when the screen gets within EDGE of either end, it's moved to centre again.
 */
const MARGIN = 0.35;
const EDGE = 0.08;

const VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAGMENT = `
precision highp float;
uniform float uTime;
uniform float uDocH;
uniform float uScaleH;
uniform float uTop;
uniform float uViewH;
uniform float uBloomR;
uniform vec2 uPtr;

vec2 h2(vec2 p) {
  return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453);
}
float h1(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}
float vn(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = h1(i);
  float b = h1(i + vec2(1.0, 0.0));
  float c = h1(i + vec2(0.0, 1.0));
  float d = h1(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * vn(p);
    p = p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}
float spots(vec2 p, float t, float size, float soft, float fill) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float m = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(float(x), float(y));
      vec2 h = h2(i + o);
      vec2 c = o + 0.5 + 0.32 * sin(t * (0.35 + 0.3 * h.y) + 6.2831 * h);
      vec2 d = f - c;
      d.x *= 1.0 + 0.35 * (h.x - 0.5);
      float on = step(1.0 - fill, fract(h.x * 7.13 + h.y * 3.7));
      float r = size * (0.7 + 0.6 * h.y);
      m = max(m, on * (1.0 - smoothstep(r - soft, r + soft, length(d))));
    }
  }
  return m;
}
void main() {
  // Page coordinates (from the page's bottom), whatever part of the page the
  // canvas covers: one uv unit per page height (capped on narrow, tall pages
  // so the pieces of light stay screen-sized).
  float pageY = (uDocH - uTop - uViewH) + gl_FragCoord.y;
  vec2 uv = vec2(gl_FragCoord.x, pageY) / uScaleH;
  float t = uTime;
  // Bloom: more and brighter light toward the page's bottom-left, by the footer.
  float bloom = 1.0 - smoothstep(0.0, uBloomR, length(uv * vec2(0.8, 1.0)));
  bloom *= bloom;
  float gust = 0.6 + 0.4 * sin(t * 0.11) * sin(t * 0.07 + 1.3);
  vec2 sway = vec2(sin(t * 0.45 + uv.y * 1.3), cos(t * 0.37 + uv.x * 1.1)) * 0.035 * gust;
  vec2 par = (uPtr - 0.5) * 0.04;
  vec2 warp = vec2(fbm(uv * 2.5 + t * 0.04), fbm(uv * 2.5 + 7.3 - t * 0.03)) * 0.28;
  float canopy = fbm(uv * 1.3 + vec2(t * 0.015, 0.0) + sway * 1.5);
  float gate = max(smoothstep(0.40, 0.64, canopy), bloom * 0.8);
  float nearS = spots((uv + warp + sway + par) * 10.0, t, 0.26, 0.09, 0.75);
  float farS = spots((uv + warp * 0.7 + sway * 0.6 + par * 0.4) * 5.5 + 3.1, t * 0.8, 0.30, 0.2, 0.6);
  float pch = smoothstep(0.56, 0.70, fbm((uv + warp + sway) * 4.2 + 11.0));
  float l = gate * max(max(nearS * 0.95, farS * 0.55), pch * 0.75);
  l = max(l, bloom * max(nearS, max(farS * 0.85, pch * 0.7)));
  vec3 ground = vec3(0.795, 0.815, 0.835) * (0.95 + 0.06 * canopy);
  vec3 sun = vec3(1.0, 0.975, 0.92);
  vec3 col = mix(ground, sun, clamp(l, 0.0, 1.0) * 0.92);
  col = mix(col, sun, bloom * 0.12);
  col += (h1(gl_FragCoord.xy + fract(t) * 91.0) - 0.5) * 0.02;
  gl_FragColor = vec4(col, 1.0);
}
`;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

/**
 * Komorebi: sunlight through leaves, drawn in WebGL behind the landing page.
 * The canvas sits in the page around the screen and draws in page
 * coordinates, so the light scrolls with the page natively and moving the
 * canvas is seamless. Decorative only. Without WebGL the page's flat
 * background shows instead; with reduced motion it draws one still frame.
 */
export function KomorebiLight() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!gl) return;

    const vs = compile(gl, gl.VERTEX_SHADER, VERTEX);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    const program = gl.createProgram();
    if (!vs || !fs || !program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);

    // One triangle that covers the screen.
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uTime = gl.getUniformLocation(program, 'uTime');
    const uPtr = gl.getUniformLocation(program, 'uPtr');
    const uDocH = gl.getUniformLocation(program, 'uDocH');
    const uScaleH = gl.getUniformLocation(program, 'uScaleH');
    const uTop = gl.getUniformLocation(program, 'uTop');
    const uViewH = gl.getUniformLocation(program, 'uViewH');
    const uBloomR = gl.getUniformLocation(program, 'uBloomR');

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const pointer = { x: 0.5, y: 0.5 };
    const target = { x: 0.5, y: 0.5 };
    let scale = RENDER_SCALE;
    let frame = 0;
    let start = performance.now();
    // The frame covers the page's content exactly (see below): its height is
    // the page's, and the canvas inside it can never make the page longer.
    const frameEl = canvas.parentElement;
    const pageHeight = () => Math.max(frameEl?.clientHeight ?? 0, window.innerHeight);
    let docHeight = pageHeight();
    /** The canvas's top in page pixels, and its height in CSS pixels. */
    let top = 0;
    let canvasHeight = canvas.clientHeight;
    let lastTime = START_TIME;

    const draw = (time: number) => {
      lastTime = time;
      gl.uniform1f(uTime, time);
      gl.uniform1f(uTop, top * scale);
      gl.uniform2f(uPtr, pointer.x, pointer.y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    /** Centres the canvas on the screen again (and redraws in the same frame). */
    const anchor = () => {
      const view = canvasHeight / (1 + 2 * MARGIN);
      const next = Math.round(
        Math.min(Math.max(0, window.scrollY - view * MARGIN), Math.max(0, docHeight - canvasHeight)),
      );
      if (next === top) return;
      top = next;
      canvas.style.transform = `translate3d(0, ${top}px, 0)`;
      draw(lastTime);
    };

    /** Moves the canvas only when the screen nears one of its ends. */
    const onScroll = () => {
      const view = canvasHeight / (1 + 2 * MARGIN);
      const y = window.scrollY;
      const nearTop = top > 0 && y < top + view * EDGE;
      const nearBottom = top + canvasHeight < docHeight && y + window.innerHeight > top + canvasHeight - view * EDGE;
      if (nearTop || nearBottom) anchor();
    };

    const resize = () => {
      scale = RENDER_SCALE * Math.min(window.devicePixelRatio || 1, 2);
      // The canvas is as tall as the largest viewport (behind iOS's bars too).
      const width = Math.max(1, Math.round((canvas.clientWidth || window.innerWidth) * scale));
      canvasHeight = canvas.clientHeight || window.innerHeight;
      const height = Math.max(1, Math.round(canvasHeight * scale));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      docHeight = pageHeight();
      const scaleHeight = Math.min(
        MAX_SCALE_HEIGHT,
        Math.max(window.innerWidth * WIDTH_TO_SCALE_HEIGHT, MIN_SCALE_HEIGHT),
      );
      gl.uniform1f(uDocH, docHeight * scale);
      gl.uniform1f(uScaleH, scaleHeight * scale);
      gl.uniform1f(uViewH, height);
      gl.uniform1f(uBloomR, BLOOM_RADIUS / scaleHeight);
      top = -1;
      anchor();
    };

    // The page grows as fonts and content load: keep the page height current.
    const observer = new ResizeObserver(() => {
      if (pageHeight() !== docHeight) resize();
    });
    if (frameEl) observer.observe(frameEl);

    const tick = (now: number) => {
      pointer.x += (target.x - pointer.x) * POINTER_EASE;
      pointer.y += (target.y - pointer.y) * POINTER_EASE;
      draw(START_TIME + (now - start) / 1000);
      frame = requestAnimationFrame(tick);
    };

    const run = () => {
      cancelAnimationFrame(frame);
      if (reduceMotion.matches) {
        pointer.x = 0.5;
        pointer.y = 0.5;
        draw(START_TIME);
        return;
      }
      start = performance.now();
      frame = requestAnimationFrame(tick);
    };

    const onPointer = (event: PointerEvent) => {
      target.x = event.clientX / window.innerWidth;
      target.y = 1 - event.clientY / window.innerHeight;
    };

    resize();
    run();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    reduceMotion.addEventListener('change', run);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointermove', onPointer);
      reduceMotion.removeEventListener('change', run);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  // The frame clips the canvas to the page: on a page shorter than the
  // canvas (1.7 screens), it would otherwise add scroll room past the footer.
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-1 overflow-clip">
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="absolute top-0 left-0 block h-[170lvh] w-full bg-[#cdd1d5] will-change-transform"
      />
    </div>
  );
}
