// An MP4 file out of the pictures the browser has encoded (WebCodecs, H.264; AAC or Opus): a video track, a sound track if there is one, the index in front, so that it plays
// everywhere at once. No library, no page in here (test/video.test.mjs).
const u32 = (n) => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255], u16 = (n) => [n >>> 8 & 255, n & 255], txt = (s) => [...s].map((c) => c.charCodeAt(0)), zeros = (n) => Array(n).fill(0);
const box = (name, ...parts) => { const body = parts.flat(); return [...u32(body.length + 8), ...txt(name), ...body]; }, full = (name, flags, ...parts) => box(name, u32(flags), ...parts);
const table = (list, f) => { const out = u32(list.length); for (const q of list) out.push(...f(q)); return out; };
const UNIT = [...u32(0x10000), ...zeros(12), ...u32(0x10000), ...zeros(12), ...u32(0x40000000)];      // no turning, no stretching
// what the encoder of the sound says about itself, as the file wants it: AAC (esds) or Opus (dOps)
const voice = ({ kind, rate, head }) => {
  const like = (name, more) => box(name, zeros(6), u16(1), zeros(8), u16(2), u16(16), zeros(4), u32(rate * 65536), more), part = (tag, body) => [tag, 0x80, 0x80, 0x80, body.length, ...body]; if (kind === 'opus') { const h = head?.length >= 19 ? [...head] : null, skip = h ? h[10] | h[11] << 8 : 312; return like('Opus', box('dOps', [0, 2], u16(skip), u32(rate), u16(0), [0])); }
  return like('mp4a', full('esds', 0, part(3, [0, 0, 0, ...part(4, [0x40, 0x15, 0, 0, 0, ...u32(256000), ...u32(160000), ...part(5, [...(head ?? [0x11, 0x90])])]), ...part(6, [2])])));
};
// the pieces of a track, a second each, so that picture and sound lie side by side in the file: [first, how many]
const pieces = (n, each) => Array.from({ length: Math.ceil(n / each) }, (_, k) => [k * each, Math.min(each, n - k * each)]);
const runs = (P) => { const l = []; P.forEach(([, n], k) => { if (!k || P[k - 1][1] !== n) l.push([k + 1, n]); }); return table(l, ([k, n]) => [...u32(k), ...u32(n), ...u32(1)]); };
// frames: [{ data: Uint8Array, key }] in the order they are shown; head: what the encoder says about itself (avcC)
// sound: { kind: 'aac' or 'opus', rate, size: samples in one packet, head, packets: [Uint8Array], late: samples to leave out at the start }
// A frame can also come as { size, key }, when its data is kept elsewhere: lay() says what goes where, and only mp4() puts it all into one piece.
const big = (f) => f.size ?? f.data.length;
export function lay({ width, height, fps, head, frames, sound = null }) {
  const SCALE = fps * 1000, long = frames.length * 1000, ms = Math.round(frames.length / fps * 1000), keys = frames.flatMap((f, i) => (f.key ? [i + 1] : []));
  const ftyp = box('ftyp', txt('isom'), u32(512), txt('isomiso2avc1mp41'));
  const V = pieces(frames.length, fps), S = sound ? pieces(sound.packets.length, Math.round(sound.rate / sound.size)) : [], sum = (l, [a, n], f) => { let q = 0; for (let k = a; k < a + n; k++) q += f(l[k]); return q; }, vs = V.map((p) => sum(frames, p, big)), ss = S.map((p) => sum(sound.packets, p, (d) => d.length)), most = Math.max(V.length, S.length), vat = [], sat = []; let far = 0; for (let k = 0; k < most; k++) { if (k < V.length) { vat.push(far); far += vs[k]; } if (k < S.length) { sat.push(far); far += ss[k]; } }
  const heard = sound ? sound.packets.length * sound.size : 0, track2 = (at) => (sound ? [box('trak', full('tkhd', 3, u32(0), u32(0), u32(2), u32(0), u32(ms), zeros(8), u16(0), u16(1), u16(0x100), u16(0), UNIT, u32(0), u32(0)), box('edts', full('elst', 0, u32(1), u32(ms), u32(sound.late ?? 0), u16(1), u16(0))),
      box('mdia', full('mdhd', 0, u32(0), u32(0), u32(sound.rate), u32(heard), u16(0x55c4), u16(0)), full('hdlr', 0, u32(0), txt('soun'), zeros(12), txt('Generic Browser Racing Game'), [0]),
        box('minf', full('smhd', 0, u32(0)), box('dinf', full('dref', 0, u32(1), full('url ', 1))),
          box('stbl', full('stsd', 0, u32(1), voice(sound)), full('stts', 0, u32(1), u32(sound.packets.length), u32(sound.size)), full('stsc', 0, runs(S)), full('stsz', 0, u32(0), table(sound.packets, (d) => u32(d.length))), full('stco', 0, table(sat, (q) => u32(at + q)))))))] : []);
  const moov = (at) => box('moov',
    full('mvhd', 0, u32(0), u32(0), u32(1000), u32(ms), u32(0x10000), u16(0x100), zeros(10), UNIT, zeros(24), u32(sound ? 3 : 2)),
    box('trak', full('tkhd', 3, u32(0), u32(0), u32(1), u32(0), u32(ms), zeros(8), zeros(8), UNIT, u16(width), u16(0), u16(height), u16(0)),
      box('mdia', full('mdhd', 0, u32(0), u32(0), u32(SCALE), u32(long), u16(0x55c4), u16(0)), full('hdlr', 0, u32(0), txt('vide'), zeros(12), txt('Generic Browser Racing Game'), [0]),
        box('minf', full('vmhd', 1, zeros(8)), box('dinf', full('dref', 0, u32(1), full('url ', 1))),
          box('stbl', full('stsd', 0, u32(1), box('avc1', zeros(6), u16(1), zeros(16), u16(width), u16(height), u32(0x480000), u32(0x480000), u32(0), u16(1), zeros(32), u16(24), u16(0xffff), box('avcC', [...head]))),
            full('stts', 0, u32(1), u32(frames.length), u32(1000)), full('stss', 0, table(keys, u32)), full('stsc', 0, runs(V)), full('stsz', 0, u32(0), table(frames, (f) => u32(big(f)))), full('stco', 0, table(vat, (q) => u32(at + q))))))), ...track2(at));
  const size = moov(0).length, bytes = far, front = ftyp.length + size + 8; if (front + bytes > 4.2e9) throw new Error('Too long for one file');
  const open = new Uint8Array(front); open.set(ftyp); open.set(moov(front), ftyp.length); open.set([...u32(bytes + 8), ...txt('mdat')], front - 8); return { open, V, S, most, bytes };
}
export function mp4(q) {
  const { frames, sound } = q, { open, V, S, most, bytes } = lay(q), out = new Uint8Array(open.length + bytes); out.set(open); let at = open.length; const put = (d) => { out.set(d, at); at += d.length; }; for (let k = 0; k < most; k++) { if (V[k]) for (let q = 0; q < V[k][1]; q++) put(frames[V[k][0] + q].data); if (S[k]) for (let q = 0; q < S[k][1]; q++) put(sound.packets[S[k][0] + q]); } return out;
}
// ---- the encoder. The best the device can do comes first; null if it cannot make such a video at all.
const KINDS = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028', 'avc1.42e01f'];
export async function codec(width, height, fps, bitrate) {
  if (!globalThis.VideoEncoder || !globalThis.VideoFrame) return null;
  for (const kind of KINDS) for (const hardwareAcceleration of ['no-preference', 'prefer-software']) { const c = { codec: kind, width, height, framerate: fps, bitrate, hardwareAcceleration, avc: { format: 'avc' } }; try { if ((await VideoEncoder.isConfigSupported(c)).supported) return c; } catch { /* the next one */ } }
  return null;
}
export class Film {
  constructor(config, fps) { Object.assign(this, { config, fps, frames: [], secs: [], part: [], n: 0, head: null, bad: null }); this.enc = new VideoEncoder({ error: (e) => { this.bad = e; }, output: (c, meta) => { const d = meta?.decoderConfig?.description; if (d) this.head = new Uint8Array(ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d.slice(0)); const data = new Uint8Array(c.byteLength); c.copyTo(data); this.frames.push({ size: data.length, key: c.type === 'key' }); this.part.push(data); if (this.part.length === fps) this.stow(); } }); this.enc.configure(config); }
  // second by second it goes into blobs, which the browser may keep on the disk: the film of a whole drive can be larger than what a page may hold in memory
  stow() { if (this.part.length) this.secs.push(new Blob(this.part)); this.part = []; }
  async add(canvas) {
    if (this.bad) throw this.bad; const f = new VideoFrame(canvas, { timestamp: Math.round(this.n * 1e6 / this.fps), duration: Math.round(1e6 / this.fps) }); this.enc.encode(f, { keyFrame: this.n % (this.fps * 2) === 0 }); f.close(); this.n++;
    while (this.enc.encodeQueueSize > 3 && !this.bad) await new Promise((q) => { this.enc.addEventListener?.('dequeue', q, { once: true }); setTimeout(q, 4); });      // the clock alone ticks once a second when the page is not in view
  }
  async done(sound = null) { await this.enc.flush(); if (this.bad) throw this.bad; this.enc.close(); if (!this.head || !this.frames.length) throw new Error('No picture came out of the encoder'); this.stow();
    const { open, S, most } = lay({ width: this.config.width, height: this.config.height, fps: this.fps, head: this.head, frames: this.frames, sound }), all = [open]; for (let k = 0; k < most; k++) { if (this.secs[k]) all.push(this.secs[k]); if (S[k]) all.push(...sound.packets.slice(S[k][0], S[k][0] + S[k][1])); } return new Blob(all, { type: 'video/mp4' }); }
  stop() { try { this.enc.close(); } catch { /* closed already */ } }
}
// ---- the sound of the film, packed by the browser: AAC, which plays everywhere, or else Opus; null if it can do neither. add() takes one AudioBuffer after the other (n: how many
// samples of it), so that a long film needs only some minutes of sound at a time. A tenth of a second of silence finds out first whether it really works.
export async function packer(rate) {
  if (!globalThis.AudioEncoder || !globalThis.AudioData) return null;
  for (const [kind, c] of [['aac', { codec: 'mp4a.40.2', aac: { format: 'aac' } }], ['opus', { codec: 'opus' }]]) {
    const conf = { ...c, sampleRate: rate, numberOfChannels: 2, bitrate: 160000 }; try { if (!(await AudioEncoder.isConfigSupported(conf)).supported) continue; } catch { continue; }
    const make = () => {
      const packets = []; let head = null, bad = null, size = kind === 'aac' ? 1024 : 960, done = 0; const enc = new AudioEncoder({ error: (e) => { bad = e; }, output: (q, meta) => { const d = meta?.decoderConfig?.description; if (d) head = new Uint8Array(ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d.slice(0)); if (kind === 'opus' && q.duration) size = Math.round(q.duration * rate / 1e6); const data = new Uint8Array(q.byteLength); q.copyTo(data); packets.push(data); } }); enc.configure(conf);
      return {
        async add(L, R, n = L.length) { const N = 4800; for (let a = 0; a < n && !bad; a += N) { const m = Math.min(N, n - a), d = new Float32Array(m * 2); d.set(L.subarray(a, a + m)); d.set(R.subarray(a, a + m), m); const q = new AudioData({ format: 'f32-planar', sampleRate: rate, numberOfFrames: m, numberOfChannels: 2, timestamp: Math.round(done * 1e6 / rate), data: d }); enc.encode(q); q.close(); done += m; } if (bad) throw bad; },
        async done() { await enc.flush(); if (bad) throw bad; enc.close(); return packets.length ? { kind, rate, size, head, packets } : null; },
        stop() { try { enc.close(); } catch { /* closed already */ } },
      };
    };
    try { const still = new Float32Array(rate / 10), t = make(); await t.add(still, still); if (await t.done()) return make(); } catch (e) { console.warn('No sound as', kind, e); }
  }
  return null;
}
