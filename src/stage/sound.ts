// Sounds and the celebration. Fixed artwork colours: not Material UI.
/* eslint-disable */
let audio: AudioContext | undefined;
function context() {
  audio ||= new AudioContext();
  void audio.resume();
  return audio;
}
// Brass: two detuned saws through a low-pass that opens with the attack.
function horn(a: AudioContext, out: AudioNode, freq: number, at: number, len: number) {
  const lp = a.createBiquadFilter(), g = a.createGain(), lfo = a.createOscillator(), depth = a.createGain();
  lp.type = 'lowpass'; lp.Q.value = 1.5;
  lp.frequency.setValueAtTime(freq, at);
  lp.frequency.linearRampToValueAtTime(freq * 6, at + .05);
  lp.frequency.exponentialRampToValueAtTime(freq * 3, at + len);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(.09, at + .025);
  g.gain.setValueAtTime(.075, at + len * .75);
  g.gain.linearRampToValueAtTime(0, at + len);
  lfo.frequency.value = 5.5;
  depth.gain.setValueAtTime(0, at);
  depth.gain.linearRampToValueAtTime(len > .3 ? freq * .012 : 0, at + len * .6);
  lfo.connect(depth);
  for (const cents of [-6, 6]) {
    const o = a.createOscillator();
    o.type = 'sawtooth'; o.frequency.value = freq; o.detune.value = cents;
    depth.connect(o.frequency);
    o.connect(lp); o.start(at); o.stop(at + len);
  }
  lp.connect(g).connect(out);
  lfo.start(at); lfo.stop(at + len);
}
export function fanfare() {
  try {
    const a = context(), t = a.currentTime + .03;
    horn(a, a.destination, 392, t, .13);
    horn(a, a.destination, 392, t + .15, .11);
    for (const f of [523.25, 659.25, 783.99]) horn(a, a.destination, f, t + .29, 1.1);
  } catch { /* no audio available */ }
}
export function bubbleSound() {
  try {
    const audio = context();
    for (let i = 0; i < 16; i++) {
      const t = audio.currentTime + i * .07 + Math.random() * .05, f = 250 + Math.random() * 600 + i * 30;
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * 2.4, t + .09);
      g.gain.setValueAtTime(.0001, t);
      g.gain.exponentialRampToValueAtTime(.18, t + .012);
      g.gain.exponentialRampToValueAtTime(.0001, t + .11);
      o.connect(g).connect(audio.destination);
      o.start(t); o.stop(t + .12);
    }
  } catch { /* no audio available */ }
}
