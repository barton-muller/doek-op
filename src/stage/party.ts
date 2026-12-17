// Pixel-art celebration after a task is done: bubbles rise, sparkles twinkle and "GOED GEDAAN!" pops up in a bitmap font.
// Everything is drawn on a small canvas (about 100 pixels wide on a phone) that CSS scales up without smoothing, and the
// animation moves in steps, like a sprite sheet. Fixed artwork colours: not Material UI.
/* eslint-disable */
import { bubbleSound } from './sound';

const INK = '#100F0F', PAPER = '#FFFCF0', BLUE = '#205EA6', SKY = '#4385BE', FOAM = '#92D2EB';
const SPARK = ['#D0A215', '#FFFCF0', '#CE5D97', '#3AA99F'];
const FPS = 14, LENGTH = 2.8;

// 5x7 letters, one string per row. Only the letters this message needs.
const FONT: Record<string, string[]> = {
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '##..#', '#.#.#', '#..##', '#..##', '#...#'],
  '!': ['#', '#', '#', '#', '#', '.', '#'],
};
const LINES = ['GOED', 'GEDAAN!'];
const lineWidth = (s: string) => [...s].reduce((n, ch, i) => n + FONT[ch][0].length + (i ? 1 : 0), 0);

// 4x4 ordered-dither thresholds, used to dissolve the picture at the end instead of fading it.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

// A bubble: dark-blue ring, light dithered inside, a few white pixels as the shine. Drawn once per radius.
const bubbleCache = new Map<number, HTMLCanvasElement>();
function bubble(r: number) {
  let c = bubbleCache.get(r);
  if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = r * 2 + 1;
  const x = c.getContext('2d')!;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const d = Math.hypot(dx, dy);
    if (d > r + .4) continue;
    if (d > r - 1) x.fillStyle = SKY;
    else if ((dx + dy) & 1) x.fillStyle = FOAM;
    else continue;
    x.fillRect(dx + r, dy + r, 1, 1);
  }
  x.fillStyle = PAPER;
  const h = Math.max(1, Math.round(r * .4));
  x.fillRect(r - h - 1, r - h - 1, 2, 1); x.fillRect(r - h - 1, r - h, 1, 1);
  bubbleCache.set(r, c);
  return c;
}

export function party(cv: HTMLCanvasElement, yay: HTMLElement, sound: boolean, done: () => void) {
  if (sound) bubbleSound();
  navigator.vibrate?.(60);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const px = Math.max(3, Math.round(Math.min(innerWidth, innerHeight) / 100)); // screen pixels per art pixel
  const w = Math.ceil(innerWidth / px), h = Math.ceil(innerHeight / px);
  cv.width = w; cv.height = h;
  cv.style.imageRendering = 'pixelated';
  cv.hidden = yay.hidden = false;
  const x = cv.getContext('2d', { willReadFrequently: true })!;
  x.imageSmoothingEnabled = false;
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const bubbles = Array.from({ length: still ? 0 : 38 }, () => ({ x: rnd(0, w), y: h + rnd(6, h * .5), r: Math.round(rnd(3, 9)), v: rnd(h * .3, h * .75), p: rnd(0, 6) }));
  const sparks = Array.from({ length: still ? 0 : 26 }, () => ({ x: Math.round(rnd(2, w - 2)), y: Math.round(rnd(h * .1, h * .85)), t: rnd(0, 1.6), c: SPARK[Math.random() * 4 | 0] }));
  const scale = Math.max(1, Math.min(4, Math.floor((w * .8) / lineWidth(LINES[1]))));
  const peak = Math.max(scale, Math.min(scale + 1, Math.floor((w * .95) / lineWidth(LINES[1]))));
  const t0 = performance.now();
  let last = -1;

  // One glyph pixel is a scale x scale block. Outline first, then the shadow, then the letters.
  const text = (top: number, s: number) => {
    const gap = s;
    const total = LINES.length * 7 * s + (LINES.length - 1) * 2 * s;
    let y = Math.round(top - total / 2);
    for (const line of LINES) {
      let cx = Math.round((w - (lineWidth(line) * s + (line.length - 1) * (gap - s) - 0)) / 2);
      const spots: [number, number][] = [];
      for (const ch of line) {
        const g = FONT[ch];
        g.forEach((row, ry) => [...row].forEach((c, rx) => { if (c === '#') spots.push([cx + rx * s, y + ry * s]); }));
        cx += g[0].length * s + gap;
      }
      for (const [col, ox, oy] of [[BLUE, 1, 0], [BLUE, -1, 0], [BLUE, 0, 1], [BLUE, 0, -1], [BLUE, 1, 1], [BLUE, -1, -1], [BLUE, 1, -1], [BLUE, -1, 1], [INK, 0, 2], [INK, 1, 2], [PAPER, 0, 0]] as [string, number, number][]) {
        x.fillStyle = col;
        for (const [sx, sy] of spots) x.fillRect(sx + ox, sy + oy, s, s);
      }
      y += 9 * s;
    }
  };

  (function frame(now: number) {
    const real = Math.max(0, (now - t0) / 1000), step = Math.floor(real * FPS);
    if (step !== last) {
      last = step;
      const t = step / FPS;
      x.clearRect(0, 0, w, h);
      for (const b of bubbles) {
        const cx = Math.round(b.x + Math.sin(t * 4 + b.p) * 3), cy = Math.round(b.y - b.v * t);
        if (cy > -b.r * 2 && cy < h + b.r * 2) x.drawImage(bubble(b.r), cx - b.r, cy - b.r);
      }
      for (const s of sparks) {
        const k = Math.round(((t - s.t) / .7) * 6);
        if (k < 0 || k > 6) continue;
        const arm = [0, 1, 2, 3, 2, 1, 0][k];
        x.fillStyle = s.c;
        x.fillRect(s.x - arm, s.y, arm * 2 + 1, 1); x.fillRect(s.x, s.y - arm, 1, arm * 2 + 1);
        x.fillStyle = PAPER; x.fillRect(s.x, s.y, 1, 1);
      }
      // The message pops: small, big, then settles, and bobs a little.
      const pop = still || t >= .22 ? scale : t < .08 ? Math.max(1, scale - 1) : peak;
      const bob = still ? 0 : Math.round(Math.sin(t * 6) * 1.2);
      if (t > .02) text(h * .45 + bob, pop);
      // Dissolve at the end: a dithered pattern eats the picture away.
      const gone = (t - (LENGTH - .6)) / .6;
      if (gone > 0) {
        const img = x.getImageData(0, 0, w, h), cut = Math.min(16, Math.ceil(gone * 16));
        for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) if (BAYER[(yy & 3) * 4 + (xx & 3)] < cut) img.data[(yy * w + xx) * 4 + 3] = 0;
        x.putImageData(img, 0, 0);
      }
    }
    if (real < LENGTH) requestAnimationFrame(frame);
    else { cv.hidden = yay.hidden = true; done(); }
  })(t0);
}
