// The pixel-art stage curtain, painted pixel by pixel on canvases. Fixed artwork colours: not Material UI, no theme tokens.
/* eslint-disable */
type RGB = number[];
const PX = 3;
const rgb = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const REDS = ['#25080A', '#3E0F10', '#5A1517', '#7C1D1D', '#9E2724', '#C0362D', '#DD5744', '#F08468'].map(rgb);
const GOLDS = ['#5C4300', '#8E6B01', '#BE9207', '#E0B52A', '#FFE27A'].map(rgb);
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (p: number) => p * p * (3 - 2 * p);
function painter(cv: HTMLCanvasElement, w: number, h: number) {
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d')!, img = ctx.createImageData(w, h);
  return {
    set(x: number, y: number, c: RGB) { if (x >= 0 && y >= 0 && x < w && y < h) img.data.set([c[0], c[1], c[2], 255], (y * w + x) * 4); },
    show() { ctx.putImageData(img, 0, 0); },
  };
}
// Ordered dithering between neighbouring palette entries.
const shade = (pal: RGB[], l: number, x: number, y: number) => pal[clamp(Math.floor(l * (pal.length - 1) + (BAYER[(y & 3) * 4 + (x & 3)] + .5) / 16), 0, pal.length - 1)];

// Fraction of its half that the cloth covers when tied back, from top (v = 0) to hem (v = 1).
const tied = (v: number) => (v < .64 ? .19 - .11 * (v / .64) ** 1.6 : .08 + .09 * Math.sqrt((v - .64) / .36));

export class Curtain {
  progress = 0; // 0 closed, 1 open
  private anim = 0;
  constructor(private stage: HTMLElement, private cloth: HTMLCanvasElement, private valance: HTMLCanvasElement) {}

  // Opens or closes over 1.5 s (instantly with reduced motion).
  set(open: boolean) {
    cancelAnimationFrame(this.anim);
    const from = this.progress, t0 = performance.now();
    const ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 1500;
    const frame = (now: number) => {
      const q = clamp((now - t0) / ms);
      this.progress = from + (+open - from) * q;
      this.paint();
      if (q < 1) this.anim = requestAnimationFrame(frame);
    };
    frame(t0);
  }
  stop() { cancelAnimationFrame(this.anim); }

  paint() {
    const progress = this.progress;
    const W = Math.ceil(this.stage.clientWidth / PX), H = Math.ceil(this.stage.clientHeight / PX);
  if (!W || !H) return;
  const p = painter(this.cloth, W, H), half = Math.ceil(W / 2);
  for (let y = 0; y < H; y++) {
    const v = y / (H - 1);
    const k = ease(clamp(progress * 1.3 - .3 * v));   // the hem trails behind the rail
    const width = Math.max(3, Math.round(half * (1 - k * (1 - tied(v)))));
    for (let x = 0; x < width; x++) {
      const u = x / width;
      const phase = u * 6 + .22 * Math.sin(u * 17 + 2) + .12 * Math.sin(v * 5 + u * 9) * (1 - .6 * k);
      const f = phase - Math.floor(phase), ridge = Math.sin(Math.PI * f) ** 1.3;
      let l = .08 + .62 * ridge + .3 * Math.exp(-(((f - .36) / .08) ** 2)) - .18 * v ** 3 - .12 * (1 - v) ** 6;
      if ((x * 7 + y * 13) % 29 === 0) l += .12;
      if (x >= width - 2) l = x === width - 1 ? 0 : l - .2;
      let c: RGB | null = shade(REDS, l, x, y);
      const hem = H - 1 - y - Math.round(1.6 * Math.abs(Math.sin(phase * Math.PI)));
      if (hem < 0) c = null;
      else if (hem < 4) c = (x + +(hem > 1)) % 3 ? shade(GOLDS, .25 + .5 * ridge, x, y) : GOLDS[0];
      else if (hem < 8) c = hem === 4 || hem === 7 ? GOLDS[1] : shade(GOLDS, .35 + .6 * ridge + ((x + y) % 4 ? 0 : .3), x, y);
      else if (hem > 12 && hem < 15) c = shade(GOLDS, .2 + .6 * ridge, x, y);
      if (c) { p.set(x, y, c); p.set(W - 1 - x, y, c); }
    }
    // Rope and tassel appear once the curtain is nearly open.
    const rope = Math.round(.64 * H);
    if (k > .9) {
      const dy = y - rope;
      if (dy >= -2 && dy <= 2) for (let x = 0; x <= width; x++) {
        const c = GOLDS[Math.abs(dy) === 2 ? 1 : (x + dy + 8) % 4 < 2 ? 4 : 2];
        p.set(x, y, c); p.set(W - 1 - x, y, c);
      }
      if (dy > 2 && dy < 17) {
        const r = dy < 7 ? 2 : 3;
        for (let i = -r; i <= r; i++) {
          const c = GOLDS[dy < 7 ? 3 - +(Math.abs(i) > 1) : dy === 7 ? 1 : i % 2 ? 2 : 4];
          p.set(width - 3 + i, y, c); p.set(W - 1 - (width - 3 + i), y, c);
        }
      }
    }
  }
  p.show();
  }

  paintValance() {
  const W = Math.ceil(this.stage.clientWidth / PX), H = 18, p = painter(this.valance, W, H);
  const n = 5, span = W / n;
  for (let x = 0; x < W; x++) {
    const f = (x % span) / span, sag = Math.sin(Math.PI * f), bottom = Math.round(7 + 7 * sag);
    for (let y = 0; y <= bottom; y++) {
      const fold = Math.sin((y - 5 * sag) * 1.15);
      let c = shade(REDS, .42 + .3 * fold + .18 * sag - (y > bottom - 2 ? .2 : 0), x, y);
      if (y < 4) c = y === 0 || y === 3 ? GOLDS[0] : GOLDS[(x + y) % 6 < 3 ? 3 : 2];
      if (y === bottom) c = GOLDS[3];
      if (y === bottom - 1) c = GOLDS[1];
      p.set(x, y, c);
    }
    if (x % 2 === 0) p.set(x, bottom + 1, GOLDS[2]);
  }
  for (let i = 0; i <= n; i++) {
    const cx = Math.round(i * span);
    for (let y = 2; y < 17; y++) {
      const r = y < 6 ? 2 : y < 9 ? 1 : 3;
      for (let j = -r; j <= r; j++) p.set(cx + j, y, GOLDS[y < 6 ? (j < 0 ? 4 : 2) : y < 9 ? 1 : j % 2 ? 2 : 3]);
    }
  }
  p.show();
  }
}
