import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const name = readdirSync('/input')[0];
const buf = readFileSync('/input/' + name);
const n = buf.length;

// Open-addressing hash table over word bytes in the input buffer.
// Each slot stores the first occurrence offset, length, count, hash and,
// for words up to 10 letters, a packed base-32 key for fast equality.
let cap = 8192;
while (cap < n / 8 && cap < 262144) cap <<= 1;
let mask = cap - 1;
let starts = new Int32Array(cap).fill(-1);
let lens = new Int32Array(cap);
let counts = new Int32Array(cap);
let hashes = new Int32Array(cap);
let keys = new Float64Array(cap);
let used = 0;

function grow() {
  const oldStarts = starts, oldLens = lens, oldCounts = counts;
  const oldHashes = hashes, oldKeys = keys;
  cap <<= 1;
  mask = cap - 1;
  starts = new Int32Array(cap).fill(-1);
  lens = new Int32Array(cap);
  counts = new Int32Array(cap);
  hashes = new Int32Array(cap);
  keys = new Float64Array(cap);
  for (let i = 0; i < oldStarts.length; i++) {
    const s = oldStarts[i];
    if (s === -1) continue;
    const h = oldHashes[i];
    let idx = (h ^ (h >>> 16)) & mask;
    while (starts[idx] !== -1) idx = (idx + 1) & mask;
    starts[idx] = s;
    lens[idx] = oldLens[i];
    counts[idx] = oldCounts[i];
    hashes[idx] = h;
    keys[idx] = oldKeys[i];
  }
}

let i = 0;
while (i < n) {
  let c = buf[i];
  if (c < 97 || c > 122) { i++; continue; }
  const start = i;
  let h = 0;
  let key = 0;
  while (i < n && (c = buf[i]) >= 97 && c <= 122) {
    h = (Math.imul(h, 131) + c) | 0;
    key = key * 32 + (c - 96);
    i++;
  }
  const len = i - start;
  if (len > 10) key = -1;
  let idx = (h ^ (h >>> 16)) & mask;
  for (;;) {
    const s = starts[idx];
    if (s === -1) {
      starts[idx] = start;
      lens[idx] = len;
      counts[idx] = 1;
      hashes[idx] = h;
      keys[idx] = key;
      if (++used > cap * 0.7) grow();
      break;
    }
    if (len <= 10) {
      if (lens[idx] === len && keys[idx] === key) { counts[idx]++; break; }
    } else if (hashes[idx] === h && lens[idx] === len) {
      let same = true;
      for (let j = 0; j < len; j++) {
        if (buf[s + j] !== buf[start + j]) { same = false; break; }
      }
      if (same) { counts[idx]++; break; }
    }
    idx = (idx + 1) & mask;
  }
}

// Select the top 10: count descending, then word ascending (byte order).
// Compare words in place in the buffer; no strings are built for losers.
function wordLess(aStart: number, aLen: number, bStart: number, bLen: number): boolean {
  const m = aLen < bLen ? aLen : bLen;
  for (let j = 0; j < m; j++) {
    const d = buf[aStart + j] - buf[bStart + j];
    if (d !== 0) return d < 0;
  }
  return aLen < bLen;
}

const top: number[] = []; // slot indices, best first
for (let slot = 0; slot < cap; slot++) {
  if (starts[slot] === -1) continue;
  const cnt = counts[slot];
  if (top.length === 10) {
    const worst = top[9];
    if (cnt < counts[worst]) continue;
    if (cnt === counts[worst] &&
        !wordLess(starts[slot], lens[slot], starts[worst], lens[worst])) continue;
  }
  let pos = top.length;
  while (pos > 0) {
    const other = top[pos - 1];
    if (counts[other] > cnt) break;
    if (counts[other] === cnt &&
        wordLess(starts[other], lens[other], starts[slot], lens[slot])) break;
    pos--;
  }
  top.splice(pos, 0, slot);
  if (top.length > 10) top.pop();
}

let out = '';
for (const slot of top) {
  out += buf.toString('latin1', starts[slot], starts[slot] + lens[slot]) +
    ' ' + counts[slot] + '\n';
}
writeFileSync('/output/' + name.slice(0, -2) + 'out', out);
