// Full-screen bubbles and stars after a task is done. Draws on #party and shows #yay while it runs.
/* eslint-disable */
import { bubbleSound } from './sound';

export function party(cv: HTMLCanvasElement, yay: HTMLElement, sound: boolean, done: () => void) {
  if (sound) bubbleSound();
  navigator.vibrate?.(60);
  const x = cv.getContext('2d')!, w = innerWidth, h = innerHeight, q = devicePixelRatio || 1;
  cv.width = w * q; cv.height = h * q; x.scale(q, q);
  cv.hidden = yay.hidden = false;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const bubbles = Array.from({ length: still ? 0 : 55 }, () => ({ x: rnd(0, w), y: h + rnd(10, h * .5), r: rnd(7, 26), v: rnd(h * .35, h * .8), p: rnd(0, 6) }));
  const stars = Array.from({ length: still ? 0 : 40 }, () => ({ x: rnd(0, w), y: rnd(h * .1, h * .85), r: rnd(6, 17), t: rnd(0, 1.6), c: ['#D0A215', '#FFFCF0', '#CE5D97', '#3AA99F'][Math.random() * 4 | 0] }));
  const t0 = performance.now();
  (function frame(now: number) {
    const t = Math.max(0, (now - t0) / 1000);
    x.clearRect(0, 0, w, h);
    x.globalAlpha = Math.min(1, (2.8 - t) * 2);
    for (const b of bubbles) {
      const cx = b.x + Math.sin(t * 4 + b.p) * 10, cy = b.y - b.v * t;
      x.beginPath(); x.arc(cx, cy, b.r, 0, 7); x.fillStyle = 'rgba(146,210,235,.3)'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#4385BE'; x.stroke();
      x.beginPath(); x.arc(cx - b.r * .3, cy - b.r * .3, b.r * .28, 0, 7); x.fillStyle = '#fff'; x.fill();
    }
    for (const s of stars) {
      const k = (t - s.t) / .7;
      if (k < 0 || k > 1) continue;
      const R2 = s.r * Math.sin(Math.PI * k), c = R2 * .18;
      x.beginPath(); x.moveTo(s.x, s.y - R2);
      for (const [a, b, p, q2] of [[c, -c, R2, 0], [c, c, 0, R2], [-c, c, -R2, 0], [-c, -c, 0, -R2]]) x.quadraticCurveTo(s.x + a, s.y + b, s.x + p, s.y + q2);
      x.fillStyle = s.c; x.strokeStyle = '#AD8301'; x.lineWidth = 1; x.fill(); x.stroke();
    }
    if (t < 2.8) requestAnimationFrame(frame);
    else { cv.hidden = yay.hidden = true; done(); }
  })(t0);
}

