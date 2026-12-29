// The engines on a thread of their own for browsers that allow no audio worklet (a phone that reaches the game over plain
// http): sound.js asks for the next piece, this computes it, so the picture never has to wait for the sound.
let P; self.AudioWorkletProcessor = class { constructor() { this.port = {}; } }; self.registerProcessor = (_, C) => { P = new C(); };
onmessage = ({ data }) => {
  if (data.rate && !data.tape) { self.sampleRate = data.rate; importScripts('./engine-worklet.js'); return; }
  if (!data.want) return P.port.onmessage({ data });
  const L = new Float32Array(data.want), R = new Float32Array(data.want); for (let i = 0; i < data.want; i += 256) P.process([], [[L.subarray(i, i + 256), R.subarray(i, i + 256)]]); postMessage([L, R], [L.buffer, R.buffer]);
};
