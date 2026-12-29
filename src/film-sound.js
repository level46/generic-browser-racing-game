// The sound of the film of a drive (reel.js, mp4.js): the same mixing desk as in the game (sound.js), but built where nobody hears it and worked out at once
// instead of as time goes by. Every picture says where the cars are at its moment; a worker computes the engines for the time until the next picture.
import { Sound } from './sound.js';
export const RATE = 48000;
export class FilmSound extends Sound {
  constructor(secs, fps) {
    super(true); Object.assign(this, { on: true, ready: true, fps, n: 0, got: [], bad: null }); this.ac = new OfflineAudioContext(2, Math.ceil(secs * RATE), RATE); this.desk(this.ac); this.answer(null);
    this.work = new Worker(new URL('./engine-worker.js', import.meta.url)); this.work.onerror = (e) => { this.bad = e; this.told?.(); }; this.work.onmessage = ({ data }) => { this.got.push(data); this.told?.(); }; this.work.postMessage({ rate: RATE }); this.eng = { port: this.work };
  }
  now() { return this.n / this.fps; }
  // one picture further. dark: how far the picture has faded out between two scenes, 0 to 1
  frame(race, ear, dark = 0) { this.update(race, [ear], .8 * (1 - dark)); const a = Math.round(this.n * RATE / this.fps); this.n++; this.work.postMessage({ want: Math.round(this.n * RATE / this.fps) - a }); }
  // all of it, as an AudioBuffer
  async done() {
    while (this.got.length < this.n && !this.bad) await new Promise((q) => { this.told = q; }); this.work.terminate(); if (this.bad) throw new Error('The engines could not be computed');
    const b = this.ac.createBuffer(2, Math.max(1, this.got.reduce((a, q) => a + q[0].length, 0)), RATE); let at = 0; for (const [l, r] of this.got) { b.copyToChannel(l, 0, at); b.copyToChannel(r, 1, at); at += l.length; } this.got = [];
    const s = this.ac.createBufferSource(); s.buffer = b; s.connect(this.master); s.connect(this.echo); s.start(0); return this.ac.startRendering();
  }
  stop() { this.work.terminate(); this.got = []; }
}
