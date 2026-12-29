// node test/awake.test.mjs: the screen is kept on while driving, let go in a pause, and asked for again after the browser took it away.
import assert from 'node:assert/strict'; import { awake } from '../src/awake.js';
let asked = 0, lock = null, drive = false, refuse = false, seen; const real = setInterval; globalThis.setInterval = () => 0;
const nav = { wakeLock: { request: async (k) => { assert.equal(k, 'screen'); asked++; if (refuse) throw new Error('battery'); return (lock = { released: false, release: async () => { lock.released = true; } }); } } }, doc = { hidden: false, addEventListener: (_, f) => { seen = f; } };
const look = awake(() => drive, nav, doc); globalThis.setInterval = real;
await look(); assert.equal(asked, 0, 'nothing in the menu'); drive = true; await look(); await look(); assert.equal(asked, 1, 'once while driving'); assert.equal(lock.released, false);
drive = false; await look(); assert.equal(lock.released, true, 'let go in a pause'); drive = true; await look(); assert.equal(asked, 2);
lock.released = true; doc.hidden = true; await seen(); assert.equal(asked, 2, 'not while hidden'); doc.hidden = false; await seen(); assert.equal(asked, 3, 'again when the page is back');
lock.released = true; refuse = true; await look(); refuse = false; await look(); assert.equal(asked, 5, 'tried again after a refusal'); assert.equal(lock.released, false);
await awake(() => true, {}, doc)(); console.log('  ok  the screen stays on while driving'); process.exit(0);
