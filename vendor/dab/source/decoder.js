// SPDX-License-Identifier: GPL-3.0-or-later
// OFFgrid-SDR contributors, extracted without changes from index.html, commit 4df4ec704754d821454bc076d2a6a992f604c3b1.
// ---- DAB / DAB+ receiver (mode I, 2.048 MHz). OFFgrid-SDR, from 2.1. Tables from ETSI EN 300 401, as in welle.io.
const DAB_Tu = 2048, DAB_Tg = 504, DAB_Ts = 2552, DAB_Tn = 2656, DAB_K = 1536, DAB_L = 76, DAB_FR = 196608, DAB_FS = 2048000;
const DAB_PT = [[-768,0,1],[-736,1,2],[-704,2,0],[-672,3,1],[-640,0,3],[-608,1,2],[-576,2,2],[-544,3,3],[-512,0,2],[-480,1,1],[-448,2,2],[-416,3,3],
  [-384,0,1],[-352,1,2],[-320,2,3],[-288,3,3],[-256,0,2],[-224,1,2],[-192,2,2],[-160,3,1],[-128,0,1],[-96,1,3],[-64,2,1],[-32,3,2],
  [1,0,3],[33,3,1],[65,2,1],[97,1,1],[129,0,2],[161,3,2],[193,2,1],[225,1,0],[257,0,2],[289,3,2],[321,2,3],[353,1,3],[385,0,0],
  [417,3,2],[449,2,1],[481,1,3],[513,0,3],[545,3,3],[577,2,3],[609,1,0],[641,0,3],[673,3,0],[705,2,1],[737,1,1]];
const DAB_H = [[0,2,0,0,0,0,1,1,2,0,0,0,2,2,1,1],[0,3,2,3,0,1,3,0,2,1,2,3,2,3,3,0],[0,0,0,2,0,2,1,3,2,2,0,2,2,0,1,3],[0,1,2,1,0,3,3,2,2,3,2,1,2,1,3,2]];
const DAB_CARRIERS = []; for (let k = -768; k <= 768; k++) if (k) DAB_CARRIERS.push(k);
const DAB_PRS = new Float32Array(2 * DAB_K);          // the phase reference symbol, by carrier position
DAB_CARRIERS.forEach((k, i) => { let r; for (let j = DAB_PT.length - 1; j >= 0; j--) if (k >= DAB_PT[j][0]) { r = DAB_PT[j]; break; }
  const ph = Math.PI / 2 * (DAB_H[r[1]][(k - r[0]) % 16] + r[2]); DAB_PRS[2 * i] = Math.cos(ph); DAB_PRS[2 * i + 1] = Math.sin(ph); });
const DAB_BIN = Int32Array.from(DAB_CARRIERS, k => ((k % DAB_Tu) + DAB_Tu) % DAB_Tu);
const DAB_WIN = (() => { const t = new Float64Array(2 * DAB_K); DAB_CARRIERS.forEach((k, q) => { const a = 2 * Math.PI * k * 32 / DAB_Tu; t[2 * q] = Math.cos(a); t[2 * q + 1] = Math.sin(a); }); return t; })();
const DAB_PERM = (() => { const t = [0]; for (let i = 1; i < DAB_Tu; i++) t.push((13 * t[i - 1] + 511) % DAB_Tu);     // bit position -> carrier position
  const pos = new Map(DAB_CARRIERS.map((k, i) => [k, i])); return Int32Array.from(t.filter(x => x !== 1024 && x >= 256 && x <= 256 + DAB_K).map(x => pos.get(x - 1024))); })();
const DAB_PCODES = `11001000100010001000100010001000 11001000100010001100100010001000 11001000110010001100100010001000 11001000110010001100100011001000
11001100110010001100100011001000 11001100110010001100110011001000 11001100110011001100110011001000 11001100110011001100110011001100
11101100110011001100110011001100 11101100110011001110110011001100 11101100111011001110110011001100 11101100111011001110110011101100
11101110111011001110110011101100 11101110111011001110111011101100 11101110111011101110111011101100 11101110111011101110111011101110
11111110111011101110111011101110 11111110111011101111111011101110 11111110111111101111111011101110 11111110111111101111111011111110
11111111111111101111111011111110 11111111111111101111111111111110 11111111111111111111111111111110 11111111111111111111111111111111`.split(/\s+/).map(s => Uint8Array.from(s, c => +c));
const DAB_PIX = Uint8Array.from([1,1,0,0,1,1,0,0,1,1,0,0,1,1,0,0,1,1,0,0,1,1,0,0]);
// the convolutional code (0133, 0171, 0145, 0133), and Viterbi over 64 states; soft input: positive means a 1
const DAB_OUT = (() => { const P = [0o133, 0o171, 0o145, 0o133], o = new Int8Array(128 * 4);
  for (let w = 0; w < 128; w++) for (let j = 0; j < 4; j++) { let x = w & P[j], c = 0; while (x) { c ^= x & 1; x >>= 1; } o[w * 4 + j] = c ? 1 : -1; } return o; })();
// Viterbi in the fast "butterfly" form: each step's four soft values combine only 16 ways, so the 16 branch scores are
// worked out once; each new state has exactly two predecessors (2s' and 2s'+1, modulo 64, with the same input bit), taken
// in turn; unused start states begin at a large score, so no "impossible" checks are needed. Results identical to the
// straightforward form (tested bit for bit), several times faster: it's the receiver's heaviest step, most of all for
// MP2 stations, whose bit rates are high
const DAB_VCODE = (() => { const t = new Uint8Array(128); for (let w = 0; w < 128; w++) { let c = 0; for (let j = 0; j < 4; j++) if (DAB_OUT[w * 4 + j] > 0) c |= 8 >> j; t[w] = c; } return t; })();
function dabViterbi(soft, nbits) {
  const n = nbits + 6, BIG = 1e15; let pm = new Float64Array(64).fill(BIG); pm[0] = 0; let nm = new Float64Array(64);
  const dec = new Uint8Array(n * 64), bm = new Float64Array(16), C = DAB_VCODE;
  for (let t = 0; t < n; t++) {
    const s0 = soft[4 * t], s1 = soft[4 * t + 1], s2 = soft[4 * t + 2], s3 = soft[4 * t + 3];
    for (let c = 0; c < 16; c++) bm[c] = ((c & 8) ? s0 : -s0) + ((c & 4) ? s1 : -s1) + ((c & 2) ? s2 : -s2) + ((c & 1) ? s3 : -s3);
    const base = t * 64;
    for (let ns = 0; ns < 64; ns++) {
      const b = ns >> 5, p0 = (ns << 1) & 63, p1 = p0 | 1, hi = b << 6;
      const m0 = pm[p0] - bm[C[hi | p0]], m1 = pm[p1] - bm[C[hi | p1]];
      if (m1 < m0) { nm[ns] = m1; dec[base + ns] = 1; } else { nm[ns] = m0; dec[base + ns] = 0; }
    }
    const tmp = pm; pm = nm; nm = tmp;
  }
  let s = 0, best = Infinity; for (let i = 0; i < 64; i++) if (pm[i] < best) { best = pm[i]; s = i; }
  const out = new Uint8Array(n); for (let t = n - 1; t >= 0; t--) { out[t] = s >> 5; s = ((s << 1) & 63) | dec[t * 64 + s]; }
  return out.subarray(0, nbits);
}
function dabPrbs(n) { const r = new Uint8Array(9).fill(1), o = new Uint8Array(n); for (let i = 0; i < n; i++) { const b = r[8] ^ r[4]; o[i] = b; r.copyWithin(1, 0, 8); r[0] = b; } return o; }
const DAB_PRBS768 = dabPrbs(768);
function dabCrc16(by, n) { let c = 0xffff; for (let i = 0; i < n; i++) { c ^= by[i] << 8; for (let j = 0; j < 8; j++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff; } return c ^ 0xffff; }
// depuncturing: [pattern index (1-24), blocks of 128] in turn, then the 24-bit tail
function dabDepunct(soft, sections, nout) {
  const vb = new Float32Array(nout * 4 + 24); let c = 0, loc = 0;
  for (const [pi, reps] of sections) { const pat = DAB_PCODES[pi - 1]; for (let i = 0; i < reps; i++) for (let k = 0; k < 128; k++, loc++) if (pat[k & 31]) vb[loc] = soft[c++]; }
  for (let k = 0; k < 24; k++, loc++) if (DAB_PIX[k]) vb[loc] = soft[c++];
  return vb;
}
// ---- the FFT (radix 2, 2048 points)
const DAB_FFT = (() => { const n = DAB_Tu, rev = new Uint16Array(n), cs = new Float64Array(n / 2), sn = new Float64Array(n / 2);
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 1, x = i; b < n; b <<= 1, x >>= 1) r = (r << 1) | (x & 1); rev[i] = r; }
  for (let i = 0; i < n / 2; i++) { cs[i] = Math.cos(-2 * Math.PI * i / n); sn[i] = Math.sin(-2 * Math.PI * i / n); }
  return (re, im) => { for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let len = 2; len <= n; len <<= 1) { const h = len >> 1, st = n / len;
      for (let i = 0; i < n; i += len) for (let j = 0, w = 0; j < h; j++, w += st) { const a = i + j, b = a + h, xr = re[b] * cs[w] - im[b] * sn[w], xi = re[b] * sn[w] + im[b] * cs[w];
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; } } }; })();
// ---- the stream receiver: lock (null symbol, phase reference, frequency), track frame by frame, demodulate.
// The frequency correction is computed from each sample's absolute position, so it's continuous across frames.
class DabRx {
  constructor() { this.re = new Float32Array(0); this.im = new Float32Array(0); this.base = 0; this.locked = false; this.f = 0; this.next = 0;
    this.fibs = 0; this.fibsOk = 0; this.ens = null; this.labels = new Map(); this.subch = new Map(); this.services = new Map(); this.frames = 0; }
  push(re, im) {          // raw samples (Float32), any block size
    const a = new Float32Array(this.re.length + re.length), b = new Float32Array(this.im.length + im.length);
    a.set(this.re); a.set(re, this.re.length); b.set(this.im); b.set(im, this.im.length); this.re = a; this.im = b;
    const out = []; for (;;) { const r = this.step(); if (!r) break; out.push(r); } return out;
  }
  drop(n) { this.re = this.re.slice(n); this.im = this.im.slice(n); this.base += n; }
  guard(i) { let cr = 0, ci = 0, e = 0; const { re, im } = this;      // the guard interval against the symbol's end, at local index i
    for (let j = i; j < i + DAB_Tg; j++) { const k = j + DAB_Tu, ar = re[j], ai = im[j], br = re[k], bi = im[k]; cr += ar * br + ai * bi; ci += ai * br - ar * bi; e += Math.sqrt((ar * ar + ai * ai) * (br * br + bi * bi)); }
    return [cr, ci, e]; }
  // the guard-interval match at every second position from lo to hi, in one pass: running sums over the range instead of
  // 504 samples summed afresh for each (and one square root a sample, not two hypot calls): returns [best i, its metric]
  guardScan(lo, hi) {
    lo = Math.max(0, lo); const { re, im } = this, end = Math.min(hi + DAB_Tg, re.length - DAB_Tu), L = end - lo; if (L <= DAB_Tg) return [lo, 0];
    const cr = new Float64Array(L + 1), ci = new Float64Array(L + 1), ee = new Float64Array(L + 1);
    for (let j = 0; j < L; j++) { const a = lo + j, b = a + DAB_Tu, ar = re[a], ai = im[a], br = re[b], bi = im[b];
      cr[j + 1] = cr[j] + ar * br + ai * bi; ci[j + 1] = ci[j] + ai * br - ar * bi; ee[j + 1] = ee[j] + Math.sqrt((ar * ar + ai * ai) * (br * br + bi * bi)); }
    let best = -1, at = lo;
    for (let i = lo; i <= hi && i - lo + DAB_Tg <= L; i += 2) { const k = i - lo, x = cr[k + DAB_Tg] - cr[k], y = ci[k + DAB_Tg] - ci[k], e = ee[k + DAB_Tg] - ee[k];
      const g = Math.sqrt(x * x + y * y) / (e || 1); if (g > best) { best = g; at = i; } }
    return [at, best];
  }
  // (from 2.4) how quiet the 2,048 samples before position i are, against the two symbols from i: a phase reference has
  // the null symbol before it (noise alone, about N / (S + N): under 0.5 down to a 0 dB signal), any other symbol hasn't (1).
  // Taken in 8 parts and the loudest part kept: a null symbol only partly there (a gap took the rest) is caught by the
  // part that isn't quiet; a shift too small to show in any part (under about 120 samples) is inside the guard interval
  nullRatio(i) { const { re, im } = this; if (i < 2048 || i + 2 * DAB_Ts > re.length) return 0; let b = 0, worst = 0;
    for (let j = i; j < i + 2 * DAB_Ts; j++) b += re[j] * re[j] + im[j] * im[j]; b /= 2 * DAB_Ts;
    for (let k = 0; k < 8; k++) { let a = 0; const j0 = i - 2048 + 64 + k * 240; for (let j = j0; j < j0 + 240; j++) a += re[j] * re[j] + im[j] * im[j]; worst = Math.max(worst, a / 240); }
    return worst / (b || 1e-30); }
  // (from 2.4) the next frame from position lo: its null symbol (the quietest 2,656 samples in a frame's length), then
  // the phase reference's guard peak; returns [its position, the guard match]
  findFrame(lo) { const p = i => this.re[i] * this.re[i] + this.im[i] * this.im[i]; let best = Infinity, at = lo, s = 0;
    for (let i = lo; i < lo + DAB_Tn; i++) s += p(i);
    for (let i = lo; i < lo + DAB_FR; i++) { if (s < best) { best = s; at = i; } s += p(i + DAB_Tn) - p(i); }
    // (a null symbol cut short by the start of what's kept is less quiet than the next one, a frame on: so the frame a
    //  frame earlier is tried too, and taken if it's there. Otherwise a frame merely retimed by an echo read as one lost)
    const [q, g] = this.guardScan(at + DAB_Tn - 600, at + DAB_Tn + 600);
    if (q - DAB_FR >= lo + 64) { const [q0, g0] = this.guardScan(q - DAB_FR - 600, q - DAB_FR + 600); if (g0 >= 0.3 && g0 >= 0.8 * g && this.nullRatio(q0) < 0.5) return [q0, g0]; }
    return [q, g]; }
  step() {
    const n = this.re.length;
    if (!this.locked) {
      if (n < 2 * DAB_FR + DAB_Tn) return null;
      // the null symbol: the quietest 2,656 samples in a frame's length
      let best = Infinity, at = 0, s = 0; const p = i => this.re[i] * this.re[i] + this.im[i] * this.im[i];
      for (let i = 0; i < DAB_Tn; i++) s += p(i);
      for (let i = 0; i < DAB_FR; i++) { if (s < best) { best = s; at = i; } s += p(i + DAB_Tn) - p(i); }
      let prs = at + DAB_Tn, gbest;                       // refined to the phase reference's guard peak
      [at, gbest] = this.guardScan(prs - 600, prs + 600);
      if (gbest < 0.3) { this.drop(DAB_FR); return { state: "no DAB signal", quality: gbest }; }
      prs = at; let cr = 0, ci = 0; for (let l = 0; l < DAB_L; l++) { const [a, b] = this.guard(prs + l * DAB_Ts); cr += a; ci += b; }
      const ff = -Math.atan2(ci, cr) / (2 * Math.PI) * DAB_FS / DAB_Tu;   // (the signal's fractional offset)
      // whole carriers: neighbouring carriers' phase steps against the phase reference's (timing can't spoil them)
      const X = this.fftAt(prs, ff); let bestM = -1, sh = 0;
      for (let d = -40; d <= 40; d++) { let vr = 0, vi = 0, a = 0;
        for (let i = 0; i + 1 < DAB_K; i++) { const k1 = DAB_CARRIERS[i] + d, k2 = DAB_CARRIERS[i + 1] + d, b1 = ((k1 % DAB_Tu) + DAB_Tu) % DAB_Tu, b2 = ((k2 % DAB_Tu) + DAB_Tu) % DAB_Tu;
          const dr = X[0][b2] * X[0][b1] + X[1][b2] * X[1][b1], di = X[1][b2] * X[0][b1] - X[0][b2] * X[1][b1];
          const rr = DAB_PRS[2 * i + 2] * DAB_PRS[2 * i] + DAB_PRS[2 * i + 3] * DAB_PRS[2 * i + 1], ri = DAB_PRS[2 * i + 3] * DAB_PRS[2 * i] - DAB_PRS[2 * i + 2] * DAB_PRS[2 * i + 1];
          vr += dr * rr + di * ri; vi += di * rr - dr * ri; a += Math.hypot(dr, di); }
        const m = Math.hypot(vr, vi) / (a || 1); if (m > bestM) { bestM = m; sh = d; } }
      if (bestM < 0.3) { this.drop(DAB_FR); return { state: "no DAB signal", quality: bestM }; }
      this.f = ff + sh * DAB_FS / DAB_Tu; this.locked = true; this.next = prs; this.lockQ = bestM; this.lockFic = false; this.lockN = 0;
    }
    // a whole frame: track its timing from the phase reference's guard peak near where it's expected
    if (this.next + DAB_L * DAB_Ts + 64 > n) return null;
    let [at, gbest] = this.guardScan(this.next - 48, this.next + 48);
    // (from 2.4) the forgiving re-lock. A group of samples lost on the way (a busy computer, a USB transfer dropped, a gap
    //  in SDRconnect's stream) moves every frame after it earlier by that many samples: the phase reference is no longer
    //  where it's expected, and what comes before the place it's looked for isn't the quiet null symbol. Rather than coast
    //  for 3 frames, give up and search the whole multiplex afresh (a cut-out of a second or more), the next frame is found
    //  at once from its null symbol, the frequency kept. The frames that went missing are counted, from the FIC's CIF count
    //  or failing that from where the frame turned up, and go into the time interleavers as "unknown" (below), so the
    //  error correction mends what it can and the DAB+ super frames keep their alignment: a blip at most
    let gap = null;
    // (the null symbol's test at 0.75: an echo arriving before the main signal puts some of its power there, about half
    //  when the two are equally strong; a gap puts in a whole symbol's, about 1)
    // (only a lock that has read the FIC is carried over a gap: one that hasn't may be on the wrong multiplex, the last
    //  channel's samples still arriving just after a retune (seen through SDRconnect, from 11D to 12B), and carrying it
    //  over kept that multiplex's frequency correction: locked, 15 dB, nothing read, until retuned. Such a lock coasts
    //  and is let go as before, and the search starts afresh)
    if (this.lockFic && (gbest < 0.25 || this.nullRatio(at) > 0.75)) {
      const lo = this.next - 2048;
      if (n < lo + DAB_FR + DAB_Tn + 600 + DAB_L * DAB_Ts + 64) return null;           // (a frame more is needed, to look in)
      const [p, g] = this.findFrame(lo);
      // (a move of under 600 samples, within reach of an echo, only retimes the frame: nothing counted as lost. Beyond that
      //  it's a gap; how many frames went is then taken only from the CIF count (below): where can't, the interleavers
      //  are cleared rather than guessed at, as a wrong guess puts every CIF after it out of step)
      if (g >= 0.3 && Math.abs(p - at) > 64 && this.nullRatio(p) < 0.5) {
        if (Math.abs(p - this.next) >= 600) { gap = { shift: this.next - p, frames: null }; this.ficForce = true; this.bridgeCheck = 8; }
        at = p; gbest = g; this.poorRun = 0; }
    }
    // (a poor frame: up to 3 in a row, the receiver coasts on the expected timing rather than searching from scratch, so
    //  a brief dip in the signal costs at most those frames, not the lock, and DAB+ keeps its super frames' alignment)
    (this.gHist ||= []).push(+gbest.toFixed(2)); if (this.gHist.length > 8) this.gHist.shift();      // (the last frames' guard correlation, for the log)
    if (gbest < 0.25) { this.poorRun = (this.poorRun || 0) + 1;
      if (this.poorRun > 3) { this.locked = false; this.poorRun = 0; this.lostCount = (this.lostCount || 0) + 1; this.lostWhy = { guard: this.gHist.slice(), coasted: this.coasted || 0, frames: this.frames || 0 };
        // (the lock really lost: frames will be missed while it's found again, so the chosen station's time interleaver is
        //  cleared of stale data and DAB+'s super frame alignment searched for afresh at once, rather than assumed)
        if (this.sel) { this.sel.il.fill(null); this.sel.ilCount = 0; this.sel.cifs = []; this.sel.sfSynced = false; this.sel.misses = 0; }
        if (this.spi) { this.spi.il.fill(null); this.spi.ilCount = 0; }
        return { state: "lost" }; }
      at = this.next; this.coasted = (this.coasted || 0) + 1; }
    else this.poorRun = 0;
    // only the symbols needed: the phase reference and the FIC (0-3), and the chosen station's sub-channel in each CIF,
    // each with the symbol before it (the differential). A station needs a dozen or so of the 76: several times less work
    const need = new Uint8Array(DAB_L); for (let l = 0; l <= 3; l++) need[l] = 1;
    for (const ch of [this.sel, this.spi]) if (ch) for (let c = 0; c < 4; c++) { const b0 = c * 55296 + ch.start * 64, b1 = b0 + ch.size * 64 - 1;
      for (let l = 4 + Math.floor(b0 / (2 * DAB_K)); l <= 4 + Math.floor(b1 / (2 * DAB_K)); l++) { need[l] = 1; need[l - 1] = 1; } }
    const syms = []; for (let l = 0; l < DAB_L; l++) syms.push(need[l] ? this.fftAt(at + l * DAB_Ts, this.f, true) : null);
    // (from 2.4) where a gap in the samples falls inside this frame, every symbol after it is out of place and its guard no
    //  longer matches: those are decoded as "unknown" (zeros, in demod), not as confidently wrong data. Only a run of poor
    //  symbols that lasts to the end of the frame counts, at least 3 of them: on a single-frequency network the echoes make
    //  single symbols' guard matches dip at random, and erasing those (2.4's first try) stopped real multiplexes decoding
    //  at all. (Against the guard match usual for this signal, so a frame out of place from its start is caught too)
    if (gbest >= 0.25) this.gRef = this.gRef ? this.gRef + 0.1 * (gbest - this.gRef) : gbest;
    //  (and under 0.12 as well: a symbol a gap put out of place matches its guard hardly at all, about 0.05, while a weak
    //  signal with an echo can sit near 0.3 and dip below 40% of its usual match by chance)
    const gMin = Math.min(0.12, 0.4 * Math.max(gbest, this.gRef || 0)), chk = [];
    for (let l = 1; l < DAB_L; l++) if (syms[l]) { const [a, b, e] = this.guard(at + l * DAB_Ts); chk.push([l, Math.hypot(a, b) / (e || 1)]); }
    let run = chk.length; while (run > 0 && chk[run - 1][1] < gMin) run--;
    //  (and only after at least 3 good ones: a frame poor all through is an echo's doing or a weak moment, not a gap,
    //  and decodes better as it is; a frame out of place from its start is found again before this, by the re-find)
    this.badSyms = chk.length - run >= 3 && run >= 3 ? chk.slice(run).map(x => x[0]) : [];
    if (this.badSyms.length) this.badCount = (this.badCount || 0) + this.badSyms.length;
    // the frequency: followed slowly, from this frame's guard correlation (after the correction)
    let cr = 0, ci = 0; for (let l = 1; l < DAB_L; l += 3) { const [a, b] = this.guard(at + l * DAB_Ts); cr += a; ci += b; }
    { const w = 2 * Math.PI * this.f * DAB_Tu / DAB_FS, c = Math.cos(w), sn = Math.sin(w), x = cr * c - ci * sn; ci = cr * sn + ci * c; cr = x; }
    // (only good frames adjust it, by 20 Hz a frame at most: a poor frame's estimate is mostly noise, and enough random
    //  nudges once carried the receiver over to the neighbouring carrier, locked yet decoding nothing, on any station)
    if (gbest >= 0.5) this.f += Math.max(-20, Math.min(20, 0.2 * (-Math.atan2(ci, cr) / (2 * Math.PI) * DAB_FS / DAB_Tu)));
    // the signal's quality in dB, as for DRM: the null symbol (the transmitter silent) gives the noise in the carriers'
    // frequencies, the phase reference symbol the signal and the noise; per carrier, S/N = (P_ref - P_null) / P_null
    { const nre = new Float64Array(DAB_Tu), nim = new Float64Array(DAB_Tu), w = -2 * Math.PI * this.f / DAB_FS, s0 = at - DAB_Tu;
      if (s0 >= 0) { for (let j = 0; j < DAB_Tu; j++) { const ph = w * (this.base + s0 + j), c = Math.cos(ph), sn = Math.sin(ph); nre[j] = this.re[s0 + j] * c - this.im[s0 + j] * sn; nim[j] = this.re[s0 + j] * sn + this.im[s0 + j] * c; }
        DAB_FFT(nre, nim); let pn = 0, ps = 0; const x = syms[0];
        for (let q = 0; q < DAB_K; q++) { const b = DAB_BIN[q]; pn += nre[b] * nre[b] + nim[b] * nim[b]; ps += x[2 * q] * x[2 * q] + x[2 * q + 1] * x[2 * q + 1]; }
        // (a frame whose "silent" window holds as much power as the signal is a timing glitch, not noise: a busy computer
        //  delaying samples can do that. It's skipped, and the figure is the median of the last 9 good frames, so a glitch
        //  can't drag it down: a playing station once read -26 dB on a dual-core Chromebook)
        const r = ps / Math.max(pn, 1e-30);
        if (r > 1.05) { (this.snrHist ||= []).push(10 * Math.log10(r - 1)); if (this.snrHist.length > 9) this.snrHist.shift();
          const h = this.snrHist.slice().sort((a, b) => a - b); this.snrDb = h[h.length >> 1]; } } }
    const fib0 = this.fibsOk;
    // (from 2.4) the CIF count: 4 more each frame (mode I), read from FIG 0/0 whenever the FIC is decoded. Trusted once
    //  it has twice matched what was expected, so a multiplex whose count doesn't move can't mislead the re-lock
    if (this.cifNow != null) this.cifNow = (this.cifNow + 4) % 5000;
    this.cifRead = null;
    const res = this.demod(syms); res.quality = gbest; this.frames++;
    let pre = 0;
    if (this.cifRead != null) { const m = this.cifNow != null ? (this.cifRead - this.cifNow + 5000) % 5000 : -1;
      if (gap && this.cifTrust >= 2 && m >= 0 && m % 4 === 0 && m <= 400) { gap.frames = m / 4; gap.via = "CIF count"; }
      else if (gap) gap.via = "CIF count unclear";
      this.cifTrust = m === 0 ? (this.cifTrust || 0) + 1 : gap ? (this.cifTrust || 0) : 0; this.cifNow = this.cifRead; }
    if (gap) { gap.via ||= "no CIF count"; gap.missed = gap.frames === null ? null : 4 * gap.frames; this.gaps = (this.gaps || 0) + 1; this.gapLast = gap;
      // (more than 3 frames gone, or how many unknown: the interleavers (16 CIFs) are cleared, as before)
      if (gap.missed === null || gap.missed > 12) { for (const ch of [this.sel, this.spi]) if (ch) { ch.il.fill(null); ch.ilCount = 0; ch.cifs = []; ch.sfSynced = false; ch.misses = 0; } }
      else pre = gap.missed; }
    if (this.sel) res.audio = this.audio(res.soft, this.sel, pre);
    // the multiplex's SPI service (station logos), decoded alongside the station once it's been described
    // (found partway through a frame, after its symbols were chosen: decoded from the next frame)
    if (this.spiOn) { if (!this.spi) { const c = this.spiChannel(); if (c) { this.spi = this.dataChannel(c.sub); if (this.spi) { this.spi.addr = c.addr; this.spi.dec = new DabSpi(c.addr); this.spi.fresh = true; } } }
      else if (this.spi.fresh) this.spi.fresh = false;
      else { const r = this.audio(res.soft, this.spi, pre); if (r && r.data) for (const b of r.data) this.spi.dec.cif(b); } }
    // the watchdog: the FIC is strongly protected and reads down to about 3 dB, so locked but without a single FIB for
    // 2 s (21 frames) means the lock itself is wrong (a carrier or a symbol out): found again from scratch, as a retune would
    if (!this.ficLight && this.frames > 60) { const st = this.stations(); this.ficLight = st.length > 0 && st.every(x => x.format !== "?" && x.start !== undefined) && (!this.spiOn || !!this.spi || this.frames > 300); }
    if (this.ficSkipped) { } else if (this.fibsOk > fib0) this.noFicRun = 0; else if (++this.noFicRun > (this.ficLight ? 5 : 20) && this.everFic) {
      this.noFicRun = 0; this.locked = false; this.lostCount = (this.lostCount || 0) + 1; this.watchdog = (this.watchdog || 0) + 1;
      if (this.sel) { this.sel.il.fill(null); this.sel.ilCount = 0; this.sel.cifs = []; this.sel.sfSynced = false; this.sel.misses = 0; } }
    if (this.fibsOk > fib0) { this.everFic = true; this.lockFic = true; this.bridgeCheck = 0; }
    // (from 2.4) after a gap is bridged, the FIC is read every frame, and must come through within 8 frames (0.8 s; it
    //  reads down to about 3 dB): if it doesn't, what was bridged to isn't this multiplex as it was locked (the retune
    //  case above, where the old channel's FIC had already been read), and the lock is let go to be found afresh
    else if (this.bridgeCheck > 0 && --this.bridgeCheck === 0) { this.locked = false; this.lostCount = (this.lostCount || 0) + 1; this.watchdog = (this.watchdog || 0) + 1;
      for (const ch of [this.sel, this.spi]) if (ch) { ch.il.fill(null); ch.ilCount = 0; ch.cifs = []; ch.sfSynced = false; ch.misses = 0; } }
    // (from 2.4) and a lock that has read no FIC at all in 3 s (30 frames) is let go too: the watchdog above only acts once
    //  the FIC has been read, so a lock that never read it (the wrong multiplex, or a wrong carrier) was kept for good
    else if (!this.lockFic && this.locked && ++this.lockN > 30) { this.locked = false; this.lockN = 0; this.lostCount = (this.lostCount || 0) + 1; this.watchdog = (this.watchdog || 0) + 1;
      if (this.sel) { this.sel.il.fill(null); this.sel.ilCount = 0; this.sel.cifs = []; this.sel.sfSynced = false; this.sel.misses = 0; } }
    this.next = at + DAB_FR - (at + DAB_FR - DAB_Tn - 4096 > 0 ? 0 : 0);
    const keep = Math.max(0, this.next - 2048); this.drop(keep); this.next -= keep;
    return res;
  }
  fftAt(i, f, carriersOnly) {        // the symbol whose guard starts at local index i, frequency-corrected, FFT window 32 samples into the guard
    const s = i + DAB_Tg - 32, re = new Float64Array(DAB_Tu), im = new Float64Array(DAB_Tu), w = -2 * Math.PI * f / DAB_FS;
    // (a rotating phasor: cos and sin once a symbol, from the absolute sample position, then one complex step a sample)
    const ph0 = (w * (this.base + s)) % (2 * Math.PI), sc = Math.cos(w), ss = Math.sin(w); let c = Math.cos(ph0), sn = Math.sin(ph0);
    for (let j = 0; j < DAB_Tu; j++) { const x = this.re[s + j], y = this.im[s + j]; re[j] = x * c - y * sn; im[j] = x * sn + y * c; const t = c * sc - sn * ss; sn = c * ss + sn * sc; c = t; }
    DAB_FFT(re, im);
    // (the window starts 32 samples early: each carrier turned back by its delay)
    if (!carriersOnly) return [re, im];
    const out = new Float32Array(2 * DAB_K);
    for (let q = 0; q < DAB_K; q++) { const b = DAB_BIN[q], c = DAB_WIN[2 * q], sn = DAB_WIN[2 * q + 1]; out[2 * q] = re[b] * c - im[b] * sn; out[2 * q + 1] = re[b] * sn + im[b] * c; }
    return out;
  }
  guardCorrected(i) { const w = -2 * Math.PI * this.f / DAB_FS; let cr = 0, ci = 0;
    for (let j = i; j < i + DAB_Tg; j += 2) { const k = j + DAB_Tu, p1 = w * (this.base + j), p2 = w * (this.base + k);
      const ar = this.re[j] * Math.cos(p1) - this.im[j] * Math.sin(p1), ai = this.re[j] * Math.sin(p1) + this.im[j] * Math.cos(p1), br = this.re[k] * Math.cos(p2) - this.im[k] * Math.sin(p2), bi = this.re[k] * Math.sin(p2) + this.im[k] * Math.cos(p2);
      cr += ar * br + ai * bi; ci += ai * br - ar * bi; } return [cr, ci]; }
  demod(syms) {
    // differential, common phase removed per symbol, each carrier weighted by its reliability over the frame. (The
    // error per carrier from the fourth power: for a small error e, 1 - Re(-u^4) = 1 - cos 4e, about 8 e^2)
    const D = [], err = new Float64Array(DAB_K), amp = new Float64Array(DAB_K), u4 = new Float64Array(2 * DAB_K);
    let nPairs = 0;
    for (let l = 1; l < DAB_L; l++) { const a = syms[l - 1], b = syms[l]; if (!a || !b) { D.push(null); continue; } nPairs++; const d = new Float32Array(2 * DAB_K); let sr = 0, si = 0;
      for (let q = 0; q < DAB_K; q++) { const dr = b[2 * q] * a[2 * q] + b[2 * q + 1] * a[2 * q + 1], di = b[2 * q + 1] * a[2 * q] - b[2 * q] * a[2 * q + 1]; d[2 * q] = dr; d[2 * q + 1] = di;
        const m2 = dr * dr + di * di + 1e-24, m = Math.sqrt(m2), r2 = (dr * dr - di * di) / m2, i2 = 2 * dr * di / m2, r4 = r2 * r2 - i2 * i2, i4 = 2 * r2 * i2;
        u4[2 * q] = r4; u4[2 * q + 1] = i4; sr -= r4 * m; si -= i4 * m; amp[q] += m; }
      const cpe = Math.atan2(si, sr) / 4, c = Math.cos(-cpe), s = Math.sin(-cpe), c4 = Math.cos(-4 * cpe), s4 = Math.sin(-4 * cpe);
      for (let q = 0; q < DAB_K; q++) { const dr = d[2 * q] * c - d[2 * q + 1] * s, di = d[2 * q] * s + d[2 * q + 1] * c; d[2 * q] = dr; d[2 * q + 1] = di;
        err[q] += 1 + (u4[2 * q] * c4 - u4[2 * q + 1] * s4); }      // (1 - Re(-u^4), turned by the common phase)
      D.push(d); }
    const w = new Float32Array(DAB_K); let wm = 0, e2 = 0; for (let q = 0; q < DAB_K; q++) { w[q] = (amp[q] / nPairs) / (err[q] / 8 / nPairs + 1e-3); wm += w[q]; e2 += err[q]; } wm /= DAB_K;

    const soft = D.map(d => { if (!d) return null; const o = new Float32Array(2 * DAB_K);
      for (let i = 0; i < DAB_K; i++) { const q = DAB_PERM[i], m = Math.sqrt(d[2 * q] * d[2 * q] + d[2 * q + 1] * d[2 * q + 1]) + 1e-12, g = w[q] / wm / m; o[i] = -d[2 * q] * g; o[DAB_K + i] = -d[2 * q + 1] * g; } return o; });
    // (from 2.4: a symbol out of place, see step: both differences it's part of become "unknown")
    for (const l of this.badSyms || []) { if (soft[l - 1]) soft[l - 1].fill(0); if (soft[l]) soft[l].fill(0); }
    return { soft, fic: this.fic(soft) };
  }
  fic(soft) {
    // (once the station list, its formats and the logo service are known, the FIC is decoded in one frame of four: it
    //  rarely changes, and decoding it every frame was a good part of the receiver's work)
    this.ficSkipped = !!this.ficLight && this.frames % 4 !== 0 && !this.ficForce && !this.bridgeCheck; this.ficForce = false; if (this.ficSkipped) return [];
    const all = new Float32Array(3 * 2 * DAB_K); for (let l = 0; l < 3; l++) all.set(soft[l], l * 2 * DAB_K); const fibs = [];
    for (let b = 0; b < 4; b++) { const bits = dabViterbi(dabDepunct(all.subarray(b * 2304, (b + 1) * 2304), [[16, 21], [15, 3]], 768), 768);
      for (let f = 0; f < 3; f++) { const by = new Uint8Array(32); for (let i = 0; i < 256; i++) by[i >> 3] |= ((bits[f * 256 + i] ^ DAB_PRBS768[f * 256 + i]) & 1) << (7 - (i & 7));
        this.fibs++; if (dabCrc16(by, 30) === ((by[30] << 8) | by[31])) { this.fibsOk++; this.figBlock = b; this.figs(by); fibs.push(by); } } }
    return fibs;
  }
  figs(by) {
    let p = 0;
    while (p < 30 && by[p] !== 0xff) { const typ = by[p] >> 5, ln = by[p] & 31, d = by.subarray(p + 1, p + 1 + ln); p += 1 + ln; if (!ln) break;
      if (typ === 1 && ln >= 19) { const ext = d[0] & 7, id = (d[1] << 8) | d[2], txt = dabText(d.subarray(3, 19), d[0] >> 4).replace(/\s+$/, "");
        if (ext === 0) this.ens = { id, label: txt }; else if (ext === 1) this.labels.set(id, txt); }
      if (typ === 0 && ln > 1) { const ext = d[0] & 31, pd = (d[0] >> 5) & 1, cn = d[0] >> 7; let q = 1;
        // (from 2.4) FIG 0/0: the CIF count (0-4999), of the CIF its FIB group goes with: this frame's first is that, less the group
        // (and its multiplex ID: a different one from what's been heard means everything learned so far came from another
        //  multiplex (the last channel's samples, still arriving just after a retune): forgotten, so its stations don't
        //  stay in this one's list; a station already chosen is chosen again once this multiplex lists it)
        if (ext === 0 && d.length >= 5) { const eid = (d[1] << 8) | d[2]; if (this.eid !== undefined && eid !== this.eid) this.forget(); this.eid = eid; }
        if (ext === 0 && d.length >= 5 && (d[3] & 31) < 20) this.cifRead = ((d[3] & 31) * 250 + d[4] - (this.figBlock || 0) + 5000) % 5000;
        if (ext === 1 && !cn) while (q + 2 < d.length) { const id = d[q] >> 2, start = ((d[q] & 3) << 8) | d[q + 1];
          if (d[q + 2] & 0x80) { const opt = (d[q + 2] >> 4) & 7, lev = (d[q + 2] >> 2) & 3, size = ((d[q + 2] & 3) << 8) | d[q + 3]; this.subch.set(id, { start, size, eep: { opt, lev } }); q += 4; }
          else { const idx = d[q + 2] & 63; this.subch.set(id, { start, uep: idx, size: DAB_UEP_CUS[idx] }); q += 3; } }
        // FIG 0/17: each station's programme type (as welle.io: SId, a flags byte saying whether a language byte or
        // extra codes follow, and the type in the last 5 bits)
        if (ext === 17 && !pd) while (q + 3 < d.length) { const sid = (d[q] << 8) | d[q + 1], L = (d[q + 2] >> 5) & 1, CC = (d[q + 2] >> 4) & 1;
          const tb = d[q + 3 + L]; if (tb === undefined) break; (this.ptys ||= new Map()).set(sid, tb & 31); q += 4 + L + CC; }
        // data services (32-bit IDs), their packet-mode components (FIG 0/3) and applications (FIG 0/13): SPI is
        // application 7, carried as MOT (DSCTy 60) in packet mode: the station logos
        if (ext === 2 && pd) while (q + 4 < d.length) { const sid = ((d[q] << 24) | (d[q + 1] << 16) | (d[q + 2] << 8) | d[q + 3]) >>> 0, nc = d[q + 4] & 15; q += 5;
          const comps = []; for (let c = 0; c < nc && q + 1 < d.length; c++, q += 2) comps.push({ tmid: d[q] >> 6, scid: ((d[q] & 63) << 6) | (d[q + 1] >> 2) });
          (this.dataSvc ||= new Map()).set(sid, comps); }
        if (ext === 3) while (q + 4 < d.length) { const scid = (d[q] << 4) | (d[q + 1] >> 4), scca = (d[q + 1] >> 1) & 1, dscty = d[q + 2] & 63, sub = d[q + 3] >> 2, addr = ((d[q + 3] & 3) << 8) | d[q + 4];
          (this.packetComps ||= new Map()).set(scid, { dscty, sub, addr }); q += 5 + (scca ? 2 : 0); }
        if (ext === 13) { const w = pd ? 4 : 2; while (q + w < d.length) { const sid = pd ? (((d[q] << 24) | (d[q + 1] << 16) | (d[q + 2] << 8) | d[q + 3]) >>> 0) : ((d[q] << 8) | d[q + 1]); q += w;
            const na = d[q] & 15; q++; const apps = []; for (let a = 0; a < na && q + 1 < d.length; a++) { const type = (d[q] << 3) | (d[q + 1] >> 5), L = d[q + 1] & 31; apps.push(type); q += 2 + L; }
            (this.userApps ||= new Map()).set(sid, apps); } }
        if (ext === 2 && !pd) while (q + 2 < d.length) { const sid = (d[q] << 8) | d[q + 1], nc = d[q + 2] & 15; q += 3; const comps = [];
          for (let c = 0; c < nc && q + 1 < d.length; c++, q += 2) comps.push({ tmid: d[q] >> 6, ascty: d[q] & 63, subch: d[q + 1] >> 2, primary: (d[q + 1] >> 1) & 1 });
          this.services.set(sid, comps); } } }
  }
  forget() {
    this.reselect = this.sel ? this.sel.sid : null; this.sel = null; this.spi = null; this.ens = null; this.ficLight = false;
    this.labels = new Map(); this.subch = new Map(); this.services = new Map(); this.ptys = null; this.dataSvc = null; this.packetComps = null; this.userApps = null;
    this.cifNow = null; this.cifTrust = 0; this.forgot = (this.forgot || 0) + 1; }
  stations() {      // the station list: each labelled audio service, with its sub-channel and format
    const out = []; for (const [sid, label] of this.labels) { const c = (this.services.get(sid) || []).find(x => x.tmid === 0); const sc = c && this.subch.get(c.subch);
      out.push({ sid, label, format: c ? (c.ascty === 63 ? "DAB+" : c.ascty === 0 ? "DAB" : "other") : "?", subch: c ? c.subch : null, pty: this.ptys ? this.ptys.get(sid) : undefined, ...(sc || {}) }); }
    return out.sort((a, b) => a.label.localeCompare(b.label));
  }
}
// programme types (as RDS in Europe): their names by number
const DAB_PTY = ["", "News", "Current Affairs", "Information", "Sport", "Education", "Drama", "Culture", "Science", "Varied", "Pop Music", "Rock Music",
  "Easy Listening", "Light Classical", "Serious Classical", "Other Music", "Weather", "Finance", "Children's", "Social Affairs", "Religion", "Phone In",
  "Travel", "Leisure", "Jazz Music", "Country Music", "National Music", "Oldies Music", "Folk Music", "Documentary", "", ""];
// the UEP table (EN 300 401, table 8): index -> [CUs, protection level, kbit/s]
const DAB_UEP = [[16,5,32],[21,4,32],[24,3,32],[29,2,32],[35,1,32],[24,5,48],[29,4,48],[35,3,48],[42,2,48],[52,1,48],[29,5,56],[35,4,56],[42,3,56],[52,2,56],[32,5,64],
  [42,4,64],[48,3,64],[58,2,64],[70,1,64],[40,5,80],[52,4,80],[58,3,80],[70,2,80],[84,1,80],[48,5,96],[58,4,96],[70,3,96],[84,2,96],[104,1,96],[58,5,112],[70,4,112],
  [84,3,112],[104,2,112],[64,5,128],[84,4,128],[96,3,128],[116,2,128],[140,1,128],[80,5,160],[104,4,160],[116,3,160],[140,2,160],[168,1,160],[96,5,192],[116,4,192],
  [128,3,192],[168,2,192],[208,1,192],[116,5,224],[140,4,224],[168,3,224],[208,2,224],[232,1,224],[128,5,256],[168,4,256],[192,3,256],[232,2,256],[280,1,256],
  [160,5,320],[208,4,320],[280,2,320],[192,5,384],[280,3,384],[416,1,384]];
const DAB_UEP_CUS = DAB_UEP.map(r => r[0]);
// ---- Reed-Solomon RS(120,110) for DAB+ (shortened RS(255,245), GF(256) with 0x11D, first root alpha^0, 10 roots):
// corrects up to 5 bytes a codeword; returns the number corrected, or -1 if it can't
const DAB_GF = (() => { const exp = new Uint8Array(512), log = new Uint8Array(256); let x = 1;
  for (let i = 0; i < 255; i++) { exp[i] = x; log[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; } for (let i = 255; i < 512; i++) exp[i] = exp[i - 255]; return { exp, log }; })();
function dabGfMul(a, b) { return a && b ? DAB_GF.exp[DAB_GF.log[a] + DAB_GF.log[b]] : 0; }
function dabGfDiv(a, b) { return a ? DAB_GF.exp[(DAB_GF.log[a] + 255 - DAB_GF.log[b]) % 255] : 0; }
function dabGfPow(e) { return DAB_GF.exp[((e % 255) + 255) % 255]; }
function dabRsDecode(cw) {         // cw: 120 bytes, data first; corrected in place
  const n = cw.length, S = new Uint8Array(10); let any = 0;
  for (let j = 0; j < 10; j++) { let s = 0; for (let i = 0; i < n; i++) s = dabGfMul(s, dabGfPow(j)) ^ cw[i]; S[j] = s; any |= s; }
  if (!any) return 0;
  // Berlekamp-Massey: the error locator
  let C = [1], B = [1], Lg = 0, m = 1, b = 1;
  for (let k = 0; k < 10; k++) { let d = S[k]; for (let i = 1; i <= Lg; i++) d ^= dabGfMul(C[i] || 0, S[k - i]);
    if (!d) { m++; continue; } const T = C.slice(), coef = dabGfDiv(d, b);
    for (let i = 0; i < B.length; i++) { while (C.length <= i + m) C.push(0); C[i + m] ^= dabGfMul(coef, B[i]); }
    if (2 * Lg <= k) { Lg = k + 1 - Lg; B = T; b = d; m = 1; } else m++; }
  if (Lg > 5) return -1;
  // Chien search: a byte at index i (power 119 - i) is in error where C(alpha^-(n-1-i)) = 0
  const pos = []; for (let i = 0; i < n; i++) { const xinv = dabGfPow(-(n - 1 - i)); let v = 0; for (let k = C.length - 1; k >= 0; k--) v = dabGfMul(v, xinv) ^ C[k]; if (!v) pos.push(i); }
  if (pos.length !== Lg) return -1;
  // Forney: Omega = S(x) C(x) mod x^10; value = X * Omega(1/X) / C'(1/X) (first root alpha^0)
  const Om = new Uint8Array(10); for (let i = 0; i < 10; i++) for (let k = 0; k <= i && k < C.length; k++) Om[i] ^= dabGfMul(C[k], S[i - k]);
  for (const i of pos) { const X = dabGfPow(n - 1 - i), xi = dabGfPow(-(n - 1 - i)); let om = 0, dc = 0;
    for (let k = 9; k >= 0; k--) om = dabGfMul(om, xi) ^ Om[k];
    for (let k = 1; k < C.length; k += 2) dc ^= dabGfMul(C[k], dabGfPow(-(n - 1 - i) * (k - 1)));     // (odd terms: the derivative in GF(2^m))
    if (!dc) return -1; cw[i] ^= dabGfMul(X, dabGfDiv(om, dc)); }
  return pos.length;
}
// ---- the chosen station's audio: sub-channel -> time de-interleaving -> depuncturing -> Viterbi -> descrambling
const DAB_IMAP = [0, 8, 4, 12, 2, 10, 6, 14, 1, 9, 5, 13, 3, 11, 7, 15];
const DAB_UEP_PROF = { "320,5": [11,26,200,3,8,5,2,6], "320,4": [11,25,201,3,13,9,5,10], "320,2": [11,26,200,3,24,17,9,17], "384,5": [11,27,247,3,8,6,2,7], "384,3": [11,24,250,3,16,9,7,10], "384,1": [12,28,245,3,24,20,14,23],   // (the 320 and 384 kbit/s rows, from 2.2: as welle.io)
  "32,5": [3,4,17,0,5,3,2,-1], "32,4": [3,3,18,0,11,6,5,-1], "32,3": [3,4,14,3,15,9,6,8], "32,2": [3,4,14,3,22,13,8,13], "32,1": [3,5,13,3,24,17,12,17],
  "48,5": [4,3,26,3,5,4,2,3], "48,4": [3,4,26,3,9,6,4,6], "48,3": [3,4,26,3,15,10,6,9], "48,2": [3,4,26,3,24,14,8,15], "48,1": [3,5,25,3,24,18,13,18],
  "56,5": [6,10,23,3,5,4,2,3], "56,4": [6,10,23,3,9,6,4,5], "56,3": [6,12,21,3,16,7,6,9], "56,2": [6,10,23,3,23,13,8,13],
  "64,5": [6,9,31,2,5,3,2,3], "64,4": [6,9,33,0,11,6,5,-1], "64,3": [6,12,27,3,16,8,6,9], "64,2": [6,10,29,3,23,13,8,13], "64,1": [6,11,28,3,24,18,12,18],
  "80,5": [6,10,41,3,6,3,2,3], "80,4": [6,10,41,3,11,6,5,6], "80,3": [6,11,40,3,16,8,6,7], "80,2": [6,10,41,3,23,13,8,13], "80,1": [6,10,41,3,24,7,12,18],
  "96,5": [7,9,53,3,5,4,2,4], "96,4": [7,10,52,3,9,6,4,6], "96,3": [6,12,51,3,16,9,6,10], "96,2": [6,10,53,3,22,12,9,12], "96,1": [6,13,50,3,24,18,13,19],
  "112,5": [14,17,50,3,5,4,2,5], "112,4": [11,21,49,3,9,6,4,8], "112,3": [11,23,47,3,16,8,6,9], "112,2": [11,21,49,3,23,12,9,14],
  "128,5": [12,19,62,3,5,3,2,4], "128,4": [11,21,61,3,11,6,5,7], "128,3": [11,22,60,3,16,9,6,10], "128,2": [11,21,61,3,22,12,9,14], "128,1": [11,20,62,3,24,17,13,19],
  "160,5": [11,19,87,3,5,4,2,4], "160,4": [11,23,83,3,11,6,5,9], "160,3": [11,24,82,3,16,8,6,11], "160,2": [11,21,85,3,22,11,9,13], "160,1": [11,22,84,3,24,18,12,19],
  "192,5": [11,20,110,3,6,4,2,5], "192,4": [11,22,108,3,10,6,4,9], "192,3": [11,24,106,3,16,10,6,11], "192,2": [11,20,110,3,22,13,9,13], "192,1": [11,21,109,3,24,20,13,24],
  "224,5": [12,22,131,3,8,6,2,6], "224,4": [12,26,127,3,12,8,4,11], "224,3": [11,20,134,3,16,10,7,9], "224,2": [11,22,132,3,24,16,10,15], "224,1": [11,24,130,3,24,20,12,20],
  "256,5": [11,24,154,3,6,5,2,5], "256,4": [11,24,154,3,12,9,5,10], "256,3": [11,27,151,3,16,10,7,10], "256,2": [11,22,156,3,24,14,10,13], "256,1": [11,26,152,3,24,19,14,18] };
function dabProtection(sc) {       // -> { kbps, sections: [[pattern, blocks]...] }, or null if not supported
  if (sc.uep !== undefined) { const [, lev, kbps] = DAB_UEP[sc.uep] || []; const p = DAB_UEP_PROF[kbps + "," + lev]; if (!p) return null;
    return { kbps, sections: [[p[4], p[0]], [p[5], p[1]], [p[6], p[2]], ...(p[3] ? [[p[7], p[3]]] : [])] }; }
  const { opt, lev } = sc.eep;
  if (opt === 0) { const n = sc.size / [12, 8, 6, 4][lev], kbps = 8 * n;
    if (lev === 1 && n === 1) return { kbps, sections: [[13, 5], [12, 1]] };       // (EEP 2-A at 8 kbit/s: the standard's special case, table 15)
    return { kbps, sections: [[[24, 14, 8, 3][lev], [6 * n - 3, 2 * n - 3, 6 * n - 3, 4 * n - 3][lev]], [[23, 13, 7, 2][lev], [3, 4 * n + 3, 3, 2 * n + 3][lev]]] }; }
  if (opt === 1) { const n = sc.size / [27, 21, 18, 15][lev], kbps = 32 * n;
    return { kbps, sections: [[[10, 6, 4, 2][lev], 24 * n - 3], [[9, 5, 3, 1][lev], 3]] }; }
  return null;
}
// a super frame's header is real only if its fire code passes AND its audio units' start positions make sense: there are
// at least two units, so they must increase, inside the frame. (Zeros pass the fire code, the checksum of zeros being
// zero, and each super frame's last CIF begins with zero padding: the receiver once aligned itself to that, one CIF
// early, and stayed "aligned" to nothing, silent until retuned)
function dabSfOk(sf, s) {
  if (!dabFire(sf)) return false;
  const dac = (sf[2] >> 6) & 1, sbr = (sf[2] >> 5) & 1, n = dac ? (sbr ? 3 : 6) : (sbr ? 2 : 4);
  const st = [dac ? (sbr ? 6 : 11) : (sbr ? 5 : 8), (sf[3] << 4) | (sf[4] >> 4), ((sf[4] & 15) << 8) | sf[5], (sf[6] << 4) | (sf[7] >> 4), ((sf[7] & 15) << 8) | sf[8], (sf[9] << 4) | (sf[10] >> 4)].slice(0, n);
  for (let j = 1; j < n; j++) if (st[j] <= st[j - 1] || st[j] >= 110 * s) return false;
  return true;
}
function dabFire(by) { let c = 0; for (let i = 2; i < 11; i++) for (let b = 7; b >= 0; b--) { const fb = ((c >> 15) & 1) ^ ((by[i] >> b) & 1); c = ((c << 1) & 0xffff) ^ (fb ? 0x782f : 0); } return c === ((by[0] << 8) | by[1]); }
DabRx.prototype.spiChannel = function () {
  if (!this.dataSvc || !this.packetComps || !this.userApps) return null;
  for (const [sid, comps] of this.dataSvc) { if (!(this.userApps.get(sid) || []).includes(7)) continue;
    for (const c of comps) { const pc = c.tmid === 3 && this.packetComps.get(c.scid); if (pc && this.subch.has(pc.sub)) return { sid, sub: pc.sub, addr: pc.addr }; } }
  return null;
};
// a data sub-channel (packet mode: SPI, for station logos), alongside the station: its own state, as select() makes
DabRx.prototype.dataChannel = function (subchId) {
  const sc = this.subch.get(subchId); if (!sc) return null; const prot = dabProtection(sc); if (!prot) return null;
  return { ...sc, ...prot, format: "data", nout: 24 * prot.kbps, prbs: dabPrbs(24 * prot.kbps), il: Array(16).fill(null), ilk: 0, ilCount: 0, cifs: [], sfSynced: false };
};
DabRx.prototype.select = function (sid) {
  const st = this.stations().find(s => s.sid === sid); if (!st || st.start === undefined) return false;
  const prot = dabProtection(st); if (!prot) return false;
  this.sel = { ...st, ...prot, nout: 24 * prot.kbps, prbs: dabPrbs(24 * prot.kbps), il: Array(16).fill(null), ilk: 0, ilCount: 0, cifs: [], sfSynced: false, pad: new DabPad() };
  return true;
};
// (pre, from 2.4: that many CIFs lost in a gap go in first, as zeros: "unknown" to the Viterbi decoder, so the time
//  interleaver stays in step and spreads the loss thinly over the 16 CIFs each byte's bits are sent across)
DabRx.prototype.audio = function (soft, sel = this.sel, pre = 0) {          // soft: this frame's symbols 1-75; returns { mp2 } or { aus, format } (or { data })
  if (!sel) return null; const out = { mp2: [], aus: [], sfOk: 0, sfBad: 0, rsFixed: 0 };
  const len = sel.size * 64, perSym = 2 * DAB_K;
  for (let c = -pre; c < 4; c++) {
    const cif = new Float32Array(len); if (c >= 0) for (let i = 0; i < len; i++) { const bit = c * 55296 + sel.start * 64 + i, l = 3 + Math.floor(bit / perSym); cif[i] = soft[l][bit % perSym]; }
    const temp = new Float32Array(len); for (let i = 0; i < len; i++) { const b = sel.il[(sel.ilk + DAB_IMAP[i & 15]) & 15]; temp[i] = b ? b[i] : 0; }
    sel.il[sel.ilk] = cif; sel.ilk = (sel.ilk + 1) & 15; if (sel.ilCount < 16) { sel.ilCount++; continue; }
    const bits = dabViterbi(dabDepunct(temp, sel.sections, sel.nout), sel.nout), by = new Uint8Array(sel.nout >> 3);
    for (let i = 0; i < sel.nout; i++) by[i >> 3] |= ((bits[i] ^ sel.prbs[i]) & 1) << (7 - (i & 7));
    if (sel.format === "data") { (out.data ||= []).push(by); continue; }       // (a data sub-channel: its bytes, for packet mode)
    if (sel.format === "DAB") { let fr = by;
      // (MPEG-2's half sample rate, 24 kHz: each frame lasts 48 ms, two CIFs: the first, which starts with its header, is
      //  held and the second joined to it, so the decoder and the PAD reader get the whole frame. A second half on its
      //  own (after a lost CIF) is skipped, so the pairing realigns at the next header)
      if (sel.mp2Hold) { fr = new Uint8Array(sel.mp2Hold.length + by.length); fr.set(sel.mp2Hold); fr.set(by, sel.mp2Hold.length); sel.mp2Hold = null; }
      else if (by[0] === 0xff && (by[1] & 0xf0) === 0xf0 && !((by[1] >> 3) & 1)) { sel.mp2Hold = by.slice(); continue; }
      if (fr[0] === 0xff && (fr[1] & 0xf0) === 0xf0) {
        // (the frame's header: MPEG-1 at 48 kHz, or MPEG-2's 24 kHz; its bit rate; mono, stereo, joint stereo or dual)
        const mpeg1 = (fr[1] >> 3) & 1, bi = fr[2] >> 4, si = (fr[2] >> 2) & 3, md = fr[3] >> 6;
        const br = (mpeg1 ? [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384] : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160])[bi];
        // (a real DAB MP2 frame states its sub-channel's bit rate and one of DAB's two sample rates, 48 or 24 kHz, Layer II:
        //  a damaged frame that merely starts like one is dropped, not played or shown: on a weak signal, one once showed
        //  BBC Radio 1 as "mono, 22.05 kHz")
        const rate = (mpeg1 ? [44100, 48000, 32000] : [22050, 24000, 16000])[si], layer2 = ((fr[1] >> 1) & 3) === 2;
        if (!layer2 || br !== sel.kbps || (rate !== 48000 && rate !== 24000)) { out.mp2bad = (out.mp2bad || 0) + 1; continue; }
        out.mp2.push(fr);
        out.mp2info = { kbps: br, rate: (mpeg1 ? [44100, 48000, 32000] : [22050, 24000, 16000])[si], mode: ["stereo", "joint stereo", "dual channel", "mono"][md] };
        const body = fr.subarray(4), L = body.length, scf = mpeg1 && br < (md === 3 ? 56 : 112) ? 2 : 4;
        if (L > 2 + scf) { sel.pad.process(body, L - 2 - scf, false, body[L - 2], body[L - 1]); if (sel.pad.changed) { sel.pad.changed = false; out.label = sel.pad.label; } if (sel.pad.slides && sel.pad.slides.ready.length) (out.slides ||= []).push(...sel.pad.slides.ready.splice(0)); } }
      continue; }
    // DAB+: super frames of 5 CIFs, found by the fire code (after Reed-Solomon when synchronised)
    // DAB+: super frames of 5 CIFs. Searching: a sliding window of 5, tested by the fire code on the raw bytes;
    // synchronised: each next 5, corrected by Reed-Solomon, then checked by the fire code
    sel.cifs.push(by);
    if (!sel.sfSynced) { if (sel.cifs.length > 5) sel.cifs.shift(); if (sel.cifs.length < 5) continue; }
    else if (sel.cifs.length < 5) continue;
    { const s = sel.kbps / 8, sf = new Uint8Array(120 * s); let o = 0; for (const x of sel.cifs) { sf.set(x, o); o += x.length; }
      // (searching: each position tested after Reed-Solomon, as when aligned: on a weak signal the raw bytes nearly always
      //  hold a few errors, so the right position failed a raw test again and again; a copy, so a wrong one isn't kept)
      if (!sel.sfSynced) { if (!dabSfOk(sf, s)) { const t = sf.slice(), col = new Uint8Array(120);
          for (let i = 0; i < s; i++) { for (let p = 0; p < 120; p++) col[p] = t[p * s + i]; if (dabRsDecode(col) >= 0) for (let p = 0; p < 120; p++) t[p * s + i] = col[p]; }
          if (!dabSfOk(t, s)) continue; } }
      let fixed = 0, failed = false; const col = new Uint8Array(120);
      for (let i = 0; i < s; i++) { for (let p = 0; p < 120; p++) col[p] = sf[p * s + i]; const r = dabRsDecode(col); if (r < 0) failed = true; else { fixed += r; for (let p = 0; p < 120; p++) sf[p * s + i] = col[p]; } }
      if (!dabSfOk(sf, s)) { out.sfBad++; sel.misses = (sel.misses || 0) + 1; if (sel.misses > 3) { sel.sfSynced = false; sel.cifs = sel.cifs.slice(1); this.sfResyncs = (this.sfResyncs || 0) + 1; } else sel.cifs = []; continue; }
      sel.sfSynced = true; sel.misses = 0; out.sfOk++; out.rsFixed += fixed;
      const dac = (sf[2] >> 6) & 1, sbr = (sf[2] >> 5) & 1, n = dac ? (sbr ? 3 : 6) : (sbr ? 2 : 4);
      out.format = { rate: dac ? 48000 : 32000, sbr, stereo: (sf[2] >> 4) & 1, ps: (sf[2] >> 3) & 1 };
      const starts = [dac ? (sbr ? 6 : 11) : (sbr ? 5 : 8), (sf[3] << 4) | (sf[4] >> 4), ((sf[4] & 15) << 8) | sf[5], (sf[6] << 4) | (sf[7] >> 4), ((sf[7] & 15) << 8) | sf[8], (sf[9] << 4) | (sf[10] >> 4)].slice(0, n);
      starts.push(110 * s);
      for (let j = 0; j < n; j++) { let a = sf.subarray(starts[j], starts[j + 1]);
        if (j === n - 1) for (let L = a.length; L > 2; L--) if (dabCrc16(a, L - 2) === ((a[L - 2] << 8) | a[L - 1])) { a = a.subarray(0, L); break; }
        if (a.length > 2 && dabCrc16(a, a.length - 2) === ((a[a.length - 2] << 8) | a[a.length - 1])) { const au = a.slice(0, a.length - 2); out.aus.push(au);
          if (au.length >= 3 && (au[0] >> 5) === 4) { let ps = 2, pl = au[1]; if (pl === 255) { pl += au[2]; ps++; }
            if (pl >= 2 && au.length >= ps + pl) { sel.pad.process(au.subarray(ps), pl - 2, true, au[ps + pl - 2], au[ps + pl - 1]); if (sel.pad.changed) { sel.pad.changed = false; out.label = sel.pad.label; } if (sel.pad.slides && sel.pad.slides.ready.length) (out.slides ||= []).push(...sel.pad.slides.ready.splice(0)); } } } }
      sel.cifs = [];
    }
  }
  return out;
};
// the AudioSpecificConfig FAAD2 needs for a DAB+ station (as DAB+ receivers build it): AAC-LC with 960-sample frames,
// at the core rate (half, with SBR), then explicit SBR (0x2B7) and parametric stereo (0x548) signalling
function dabPlusAsc(f) {
  const SR = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000], core = f.sbr ? f.rate / 2 : f.rate;
  let bits = "", put = (v, n) => { bits += v.toString(2).padStart(n, "0"); };
  put(2, 5); put(SR.indexOf(core), 4); put(f.stereo && !f.ps ? 2 : 1, 4); put(0b100, 3);
  if (f.sbr) { put(0x2b7, 11); put(5, 5); put(1, 1); put(SR.indexOf(f.rate), 4); if (f.ps) { put(0x548, 11); put(1, 1); } }
  while (bits.length % 8) bits += "0";
  return Uint8Array.from(bits.match(/.{8}/g), b => parseInt(b, 2));
}
// ---- station text (dynamic label, DLS) from PAD, as welle.io decodes it (ETSI EN 300 401 7.4 and 7.4.5.2). PAD comes
// with each audio frame: MP2 at the end of the frame, DAB+ in a data stream element at the start of an audio unit.
// The X-PAD is read in reverse; its contents list (up to 4 entries, each a type and a length) splits it into subfields:
// 2 and 3 are dynamic label segments (start, continuation). Segments carry a toggle, first/last flags, a segment number
// (0-7) and up to 16 characters, with a CRC; a label is complete when segments 0 to the last have come, same toggle.
const DAB_CI_LEN = [4, 6, 8, 12, 16, 24, 32, 48];
// ---- the SlideShow's MOT reassembly (EN 301 234, header mode; ETSI TS 101 499): MSC data groups (as the SPI service's:
// header, segment field, user access with the transport ID, CRC), type 3 the header (body size, content type, name), type
// 4 the body; a picture is ready when both are whole. (As the DRM SlideShow's, for DAB's PAD.)
class DabSlides {
  constructor() { this.objs = new Map(); this.ready = []; }
  group(g) {
    if (g.length < 4) return; const ext = g[0] >> 7, crcF = (g[0] >> 6) & 1, segF = (g[0] >> 5) & 1, uaF = (g[0] >> 4) & 1, type = g[0] & 15;
    if (crcF && dabCrc16(g, g.length - 2) !== ((g[g.length - 2] << 8) | g[g.length - 1])) return;
    let q = 2 + (ext ? 2 : 0), last = 0, seg = 0, tid = -1;
    if (segF) { last = g[q] >> 7; seg = ((g[q] & 127) << 8) | g[q + 1]; q += 2; }
    if (uaF) { const L = g[q] & 15; if ((g[q] >> 4) & 1) tid = (g[q + 1] << 8) | g[q + 2]; q += 1 + L; }
    if ((type !== 3 && type !== 4) || tid < 0) return;
    const body = g.subarray(q, g.length - (crcF ? 2 : 0)); if (body.length < 2) return; const size = ((body[0] & 31) << 8) | body[1];
    let o = this.objs.get(tid); if (!o || (type === 3 && seg === 0 && o.hl >= 0 && o.body.size === 0)) { o = { hdr: new Map(), hl: -1, body: new Map(), bl: -1 }; this.objs.set(tid, o); }
    if (type === 3) { o.hdr.set(seg, body.slice(2, 2 + size)); if (last) o.hl = seg; } else { o.body.set(seg, body.slice(2, 2 + size)); if (last) o.bl = seg; }
    if (this.objs.size > 8) this.objs.delete(this.objs.keys().next().value);                      // (a few at a time, at most)
    const whole = (m, l) => l >= 0 && m.size === l + 1, join = (m, l) => { let n = 0; for (let i = 0; i <= l; i++) n += m.get(i).length; const a = new Uint8Array(n); let k = 0; for (let i = 0; i <= l; i++) { a.set(m.get(i), k); k += m.get(i).length; } return a; };
    if (!whole(o.hdr, o.hl) || !whole(o.body, o.bl)) return;
    const h = join(o.hdr, o.hl), b = join(o.body, o.bl); this.objs.delete(tid);
    const ctype = (h[5] >> 1) & 63, csub = ((h[5] & 1) << 8) | h[6]; let r = 7, name = "";
    while (r < h.length) { const pli = h[r] >> 6, id = h[r] & 63; r++; let len = [0, 1, 4, -1][pli];
      if (len < 0) { if (h[r] & 0x80) { len = ((h[r] & 127) << 8) | h[r + 1]; r += 2; } else { len = h[r]; r += 1; } }
      if (id === 12 && len > 1) for (let i = r + 1; i < r + len; i++) name += String.fromCharCode(h[i]); r += len; }
    if (ctype === 2 && (csub === 1 || csub === 3)) this.ready.push({ name, mime: csub === 3 ? "image/png" : "image/jpeg", bytes: b });
  }
}
class DabPad {
  constructor() { this.last = { type: -1, len: 0 }; this.dg = null; this.segs = new Map(); this.toggle = -1; this.label = null; this.charset = 0; }
  process(xd, xlen, exact, f0, f1) {
    const x = new Uint8Array(Math.min(xlen, 196)); for (let i = 0; i < x.length; i++) x[i] = xd[xlen - 1 - i];
    const ftype = f0 >> 6, ind = (f0 & 0x30) >> 4, ciFlag = (f1 & 0x02) !== 0, prev = this.last; let cis = [], cisLen = -1;
    this.last = { type: -1, len: 0 };
    if (ftype === 0) {
      if (ciFlag) {
        if (ind === 1) { if (x.length < 1) return; const t = x[0] & 31; if (t) { cisLen = 1; cis.push({ type: t, len: 3 }); } }
        else if (ind === 2) { cisLen = 0; for (let i = 0; i < 4; i++) { if (x.length < i + 1) return; const c = x[i]; cisLen++; if (!(c & 31)) break; cis.push({ type: c & 31, len: DAB_CI_LEN[c >> 5] }); } }
      } else if ((ind === 1 || ind === 2) && prev.type !== -1) { cisLen = 0; cis.push(prev); }
    }
    if (!cis.length) return;
    let ann = cisLen; for (const c of cis) ann += c.len; if (ann > x.length) return;
    if (exact && ann < x.length) return;                                   // (DAB+: announced shorter than given: discarded, TS 102 563 5.4.3)
    let off = cisLen, cont = -1;
    for (const c of cis) {
      if (c.type === 2 || c.type === 3) { this.dlSubfield(c.type === 2, x.subarray(off, off + c.len)); cont = 3; }
      // (the SlideShow, from 2.2: type 1 announces the next MOT data group's length (14 bits, then a CRC); 12 starts the
      //  data group, 13 continues it; once the announced length is in, it goes to the MOT reassembly (header mode))
      else if (c.type === 1 && c.len >= 4) { const d = x.subarray(off, off + 4); if (dabCrc16(d, 2) === ((d[2] << 8) | d[3])) this.motLen = ((d[0] & 0x3f) << 8) | d[1]; cont = -1; }
      else if (c.type === 12 || c.type === 13) { this.motSubfield(c.type === 12, x.subarray(off, off + c.len)); cont = 13; }
      off += c.len;
    }
    this.last = { type: cont, len: off };
  }
  motSubfield(start, d) {
    if (start) { if (!this.motLen) { this.mot = null; return; } this.mot = { buf: [], need: this.motLen }; this.motLen = 0; }
    const m = this.mot; if (!m) return;
    for (const b of d) { if (m.buf.length >= m.need) break; m.buf.push(b); }
    if (m.buf.length >= m.need) { this.mot = null; (this.slides ||= new DabSlides()).group(Uint8Array.from(m.buf)); }
  }
  dlSubfield(start, d) {                                                    // a data group, gathered across subfields
    if (start) this.dg = { buf: [], need: 2 }; else if (!this.dg || !this.dg.buf.length) return;
    const g = this.dg; if (g.buf.length >= g.need) return;
    for (const b of d) { if (g.buf.length >= 256) break; g.buf.push(b); }     // (every byte kept: the length is known only later)
    if (g.buf.length < g.need) return;
    const p0 = g.buf[0], cmd = (p0 & 0x10) !== 0, flen = cmd ? 0 : (p0 & 15) + 1, real = 2 + flen;
    if (cmd && (p0 & 15) !== 1) { this.dg = null; return; }               // (commands other than "remove label" ignored here)
    if (g.need < real + 2) { g.need = real + 2; if (g.buf.length < g.need) return; }
    const by = Uint8Array.from(g.buf.slice(0, real + 2)); this.dg = null;
    if (dabCrc16(by, real) !== ((by[real] << 8) | by[real + 1])) return;  // (a damaged segment: dropped)
    if (cmd) { this.label = ""; this.segs.clear(); return; }
    const tog = p0 >> 7, first = (p0 >> 6) & 1, last = (p0 >> 5) & 1, num = first ? 0 : (by[1] >> 4) & 7;
    if (tog !== this.toggle) { this.segs.clear(); this.toggle = tog; }
    if (first) this.charset = by[1] >> 4;
    this.segs.set(num, { last, chars: by.slice(2, real) });
    const parts = []; for (let i = 0; i < 8; i++) { const s = this.segs.get(i); if (!s) return; parts.push(s.chars); if (s.last) break; if (i === 7) return; }
    const all = new Uint8Array(parts.reduce((t, p) => t + p.length, 0)); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
    const text = dabText(all, this.charset); if (text !== this.label) { this.label = text; this.changed = true; }
  }
}
// characters: DAB's own EBU Latin (charset 0; ETSI TS 101 756 annex C, the table as in welle.io: not ASCII even below
// 0x80), UCS-2 (6) or UTF-8 (15)
const DAB_EBU_LATIN = [0,280,302,370,258,278,270,536,538,266,10,11,288,313,379,323,261,281,303,371,259,279,271,537,539,267,327,282,289,314,380,130,32,33,34,35,322,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88,89,90,91,366,93,321,95,260,97,98,99,100,101,102,103,104,105,106,107,108,109,110,111,112,113,114,115,116,117,118,119,120,121,122,171,367,187,317,294,225,224,233,232,237,236,243,242,250,249,209,199,350,223,161,376,226,228,234,235,238,239,244,246,251,252,241,231,351,287,305,255,310,325,169,290,286,283,328,337,336,8364,163,36,256,274,298,362,311,326,315,291,316,304,324,369,368,191,318,176,257,275,299,363,193,192,201,200,205,204,211,210,218,217,344,268,352,381,208,319,194,196,202,203,206,207,212,214,219,220,345,269,353,382,273,320,195,197,198,338,375,221,213,216,222,330,340,262,346,377,356,240,227,229,230,339,373,253,245,248,254,331,341,263,347,378,357,295];
function dabText(b, cs) {
  if (cs === 15) { try { return new TextDecoder("utf-8").decode(b).trim(); } catch { } }
  if (cs === 6) { let s = ""; for (let i = 0; i + 1 < b.length; i += 2) s += String.fromCharCode((b[i] << 8) | b[i + 1]); return s.trim(); }
  let s = ""; for (const c of b) s += String.fromCharCode(DAB_EBU_LATIN[c]); return s.trim();
}
// ---- SPI (EN 300 401 5.3.2 packets, 5.3.3 data groups; EN 301 234 MOT, directory mode; TS 102 818 SPI): station
// logos. Packets (24/48/72/96 bytes, never crossing a CIF; address, first/last, CRC; address 1022 is padding) join into
// data groups (CRC); type 6 is the directory, type 4 bodies, each in MOT segments (2-byte header: size in 13 bits).
// The directory lists every file: transport ID, size, content type (2 = image: 1 JPEG, 3 PNG) and name (parameter 12).
// The BBC names each logo "si" + the station's ID + a size number; the image's own header gives its pixel size.
class DabSpi {
  constructor(addr) { this.addr = addr; this.cur = null; this.objs = new Map(); this.dir = null; this.done = new Set(); this.ready = []; this.packets = 0; this.groups = 0; }
  cif(by) {
    for (let p = 0; p + 24 <= by.length;) { const L = [24, 48, 72, 96][by[p] >> 6]; if (p + L > by.length) break;
      const addr = ((by[p] & 3) << 8) | by[p + 1];
      if (addr === this.addr && dabCrc16(by.subarray(p, p + L), L - 2) === ((by[p + L - 2] << 8) | by[p + L - 1])) { this.packets++;
        const first = (by[p] >> 3) & 1, last = (by[p] >> 2) & 1, n = by[p + 2] & 127, data = by.subarray(p + 3, p + 3 + n);
        if (first) this.cur = []; if (this.cur) { for (const b of data) this.cur.push(b); if (this.cur.length > 9000) this.cur = null; }
        if (last && this.cur) { this.group(Uint8Array.from(this.cur)); this.cur = null; } }
      p += L; }
  }
  group(g) {
    if (g.length < 4) return; const ext = g[0] >> 7, crcF = (g[0] >> 6) & 1, segF = (g[0] >> 5) & 1, uaF = (g[0] >> 4) & 1, type = g[0] & 15;
    if (crcF && dabCrc16(g, g.length - 2) !== ((g[g.length - 2] << 8) | g[g.length - 1])) return;
    this.groups++; let q = 2 + (ext ? 2 : 0), last = 0, seg = 0, tid = -1;
    if (segF) { last = g[q] >> 7; seg = ((g[q] & 127) << 8) | g[q + 1]; q += 2; }
    if (uaF) { const L = g[q] & 15; if ((g[q] >> 4) & 1) tid = (g[q + 1] << 8) | g[q + 2]; q += 1 + L; }
    if ((type !== 4 && type !== 6) || tid < 0) return;
    const body = g.subarray(q, g.length - (crcF ? 2 : 0)); if (body.length < 2) return; const size = ((body[0] & 31) << 8) | body[1];
    const key = type + ":" + tid; let o = this.objs.get(key);
    if (!o) { if (type === 4 && this.dir && !this.dir.has(tid)) return; o = { type, tid, segs: new Map(), last: -1 }; this.objs.set(key, o); }
    o.segs.set(seg, body.slice(2, 2 + size)); if (last) o.last = seg;
    if (o.last >= 0 && o.segs.size === o.last + 1) this.complete(o);
  }
  complete(o) {
    const parts = []; let n = 0; for (let i = 0; i <= o.last; i++) { const s = o.segs.get(i); parts.push(s); n += s.length; }
    const all = new Uint8Array(n); let k = 0; for (const s of parts) { all.set(s, k); k += s.length; }
    this.objs.delete(o.type + ":" + o.tid);
    if (o.type === 6) { this.directory(all); return; }
    if (this.done.has(o.tid)) return;
    const e = this.dir && this.dir.get(o.tid); if (e) this.file(e, all); else (this.waiting ||= new Map()).set(o.tid, all);   // (the directory still to come)
  }
  directory(d) {
    if (d.length < 13) return; const num = (d[4] << 8) | d[5], extLen = (d[11] << 8) | d[12]; let q = 13 + extLen; const dir = new Map();
    for (let k = 0; k < num && q + 9 <= d.length; k++) { const tid = (d[q] << 8) | d[q + 1]; q += 2;
      const hdr = ((d[q + 3] & 15) << 9) | (d[q + 4] << 1) | (d[q + 5] >> 7), ctype = (d[q + 5] >> 1) & 63, csub = ((d[q + 5] & 1) << 8) | d[q + 6];
      let r = q + 7, name = ""; const end = q + hdr;
      while (r < end) { const pli = d[r] >> 6, id = d[r] & 63; r++; let len = [0, 1, 4, -1][pli];
        if (len < 0) { if (d[r] & 0x80) { len = ((d[r] & 127) << 8) | d[r + 1]; r += 2; } else { len = d[r]; r += 1; } }
        if (id === 12 && len > 1) { name = ""; for (let i = r + 1; i < r + len; i++) name += String.fromCharCode(d[i]); }
        r += len; }
      dir.set(tid, { ctype, csub, name }); q = end; }
    this.dir = dir;
    for (const key of [...this.objs.keys()]) { const o = this.objs.get(key); if (o.type === 4 && !dir.has(o.tid)) this.objs.delete(key); }   // (files no longer listed)
    if (this.waiting) { for (const [tid, all] of this.waiting) { const e = dir.get(tid); if (e) this.file(e, all); } this.waiting = null; }
  }
  file(e, b) {
    this.done.add(e.tid);
    if (e.ctype !== 2 || (e.csub !== 1 && e.csub !== 3)) return;                              // (images only: JPEG and PNG)
    let w = 0, h = 0;
    if (e.csub === 3 && b.length > 24) { w = (b[16] << 24 | b[17] << 16 | b[18] << 8 | b[19]) >>> 0; h = (b[20] << 24 | b[21] << 16 | b[22] << 8 | b[23]) >>> 0; }
    else for (let i = 2; i + 9 < b.length;) { if (b[i] !== 0xff) break; const m = b[i + 1], L = (b[i + 2] << 8) | b[i + 3]; if (m >= 0xc0 && m <= 0xc3) { h = (b[i + 5] << 8) | b[i + 6]; w = (b[i + 7] << 8) | b[i + 8]; break; } i += 2 + L; }
    this.ready.push({ name: e.name, w, h, mime: e.csub === 3 ? "image/png" : "image/jpeg", bytes: b });      // (matched to its station by the worker)
  }
}

// ---- the demo's DAB multiplex (from 2.1): "OFFgrid DAB" with two stations, the jingle in DAB+ ("OFFgrid Plus",
// AAC-LC 32 kHz in a 40 kbit/s sub-channel, EEP A-3, with station text in each audio unit's PAD, from 2.2) and in classic DAB ("OFFgrid Classic", MP2 48 kbit/s mono, UEP
// index 7). The heavy parts were done ahead (the super frames' Reed-Solomon parity, the MP2 encoding); here: the FIC,
// the convolutional coding, puncturing and time interleaving once, then each 96 ms frame built on demand by inverse
// FFT (a loop of 120 frames, 11.52 s, holds both stations' audio exactly). Uses the receiver's own tables.
function dabDemoSignal(D, plusSf, mp2Frames, spiCifs) {
  const { DAB_Tu, DAB_Tg, DAB_Tn, DAB_K, DAB_FR, DAB_PRS, DAB_PERM, DAB_BIN, DAB_FFT, DAB_OUT, DAB_PCODES, DAB_PIX, DAB_IMAP, DAB_UEP, DAB_UEP_PROF, dabPrbs, dabCrc16 } = D;
  const conv = bits => { const out = new Uint8Array(4 * (bits.length + 6)); let reg = 0;
    for (let t = 0; t < bits.length + 6; t++) { const b = t < bits.length ? bits[t] : 0; reg = ((b << 6) | (reg >> 1)) & 0x7f; for (let j = 0; j < 4; j++) out[4 * t + j] = DAB_OUT[reg * 4 + j] > 0 ? 1 : 0; } return out; };
  const punct = (c, sections) => { const out = []; let loc = 0;
    for (const [pi, reps] of sections) { const pat = DAB_PCODES[pi - 1]; for (let i = 0; i < reps; i++) for (let k = 0; k < 128; k++, loc++) if (pat[k & 31]) out.push(c[loc]); }
    for (let k = 0; k < 24; k++, loc++) if (DAB_PIX[k]) out.push(c[loc]); return Uint8Array.from(out); };
  const bitsOf = by => { const b = new Uint8Array(by.length * 8); for (let i = 0; i < b.length; i++) b[i] = (by[i >> 3] >> (7 - (i & 7))) & 1; return b; };
  // the FIC: FIG 0/0, 1/0 (the multiplex's name), 0/1 (sub-channels), 0/2 (services), 1/1 (names), in 12 FIBs
  // (the multiplex's ID, from 2.4: 0x0FF6. Until 2.3.1 it was 0xCE15, the real BBC National DAB's own; an ID's first
  //  digit is its country, and 0 belongs to none, so no multiplex on the air can share this one)
  const EID = 0x0ff6, lbl = t => { const b = new Uint8Array(16).fill(32); for (let i = 0; i < Math.min(16, t.length); i++) b[i] = t.charCodeAt(i); return b; };
  const fig1 = (ext, id, t) => Uint8Array.from([(1 << 5) | 21, ext, id >> 8, id & 255, ...lbl(t), 0xff, 0x00]);
  const fig0 = (ext, body) => Uint8Array.from([(0 << 5) | (body.length + 1), ext, ...body]);
  const figs = [fig1(0, EID, "OFFgrid DAB"), fig0(0, [EID >> 8, EID & 255, 0, 0]),
    fig0(1, [(1 << 2) | 0, 0, 0x80 | (0 << 4) | (2 << 2) | 0, 36]),          // sub-channel 1: CU 0, long form, EEP A-3, 36 CUs (48 kbit/s: room for text and a SlideShow)
    fig0(1, [(2 << 2) | 0, 36, 7]),                                           // sub-channel 2: CU 36, short form, UEP index 7 (48 kbit/s, level 3, 35 CUs)
    fig0(13, [0xf0, 0xd1, 0x01, 0x00, 0x42, 0x0c, 0x3c]),                     // OFFgrid Plus's application: 2, the SlideShow, in its X-PAD (type 12, MOT)
    fig0(17, [0xf0, 0xd1, 0x00, 10, 0xf0, 0xd2, 0x00, 15]),                   // programme types: Pop Music, Other Music
    // (from 2.2) the station logos: an SPI data service (application 7), as MOT in packet mode (address 1) in sub-channel 3
    fig0(1, [(3 << 2) | 0, 71, 0x80 | (0 << 4) | (2 << 2) | 0, 12]),          // sub-channel 3: CU 71, EEP A-3, 12 CUs (16 kbit/s)
    fig0(0x20 | 2, [0xe1, 0xf0, 0xd9, 0xff, 1, 0xc0, 0x06]),                  // data service E1F0D9FF: one packet-mode component, SCId 1
    fig0(3, [0x00, 0x10, 60, (3 << 2) | 0, 1]),                               // SCId 1: MOT (DSCTy 60), sub-channel 3, packet address 1
    fig0(0x20 | 13, [0xe1, 0xf0, 0xd9, 0xff, 0x01, 0x00, 0xe1, 0x01]),        // its application: 7, SPI
    fig0(2, [0xf0, 0xd1, 1, 63, (1 << 2) | 2]), fig0(2, [0xf0, 0xd2, 1, 0, (2 << 2) | 2]),     // services: DAB+ (ASCTy 63) on 1; DAB (MP2) on 2
    fig1(1, 0xf0d1, "OFFgrid Plus"), fig1(1, 0xf0d2, "OFFgrid Classic")];
  const fibs = []; let cur = [], used = 0;
  const flush = () => { const d = new Uint8Array(32); let p = 0; for (const g of cur) { d.set(g, p); p += g.length; } if (p < 30) d[p] = 0xff; const c = dabCrc16(d, 30); d[30] = c >> 8; d[31] = c & 255; fibs.push(d); cur = []; used = 0; };
  for (const g of figs) { if (used + g.length > 30) flush(); cur.push(g); used += g.length; } flush(); while (fibs.length < 12) { cur = []; flush(); }
  const PR768 = dabPrbs(768), fic = new Uint8Array(9216);
  for (let b = 0; b < 4; b++) { const u = new Uint8Array(768); for (let f = 0; f < 3; f++) u.set(bitsOf(fibs[(b * 3 + f) % fibs.length]), f * 256);
    for (let i = 0; i < 768; i++) u[i] ^= PR768[i]; fic.set(punct(conv(u), [[16, 21], [15, 3]]), b * 2304); }
  // (from 2.4) FIG 0/0's CIF count, as a real multiplex sends it, 4 more each frame: the first FIB group recoded per frame
  //  (FIG 0/0 is in its first FIB), so the forgiving re-lock can count the frames a gap took away
  const fib0 = fibs[0], c00 = (() => { for (let p = 0; p < 30 && fib0[p] !== 0xff;) { const ln = fib0[p] & 31; if (!ln) break;
    if ((fib0[p] >> 5) === 0 && (fib0[p + 1] & 31) === 0) return p + 4; p += 1 + ln; } return -1; })();
  const ficGroup0 = cif => { const f0 = fib0.slice(); if (c00 < 0) return fic.subarray(0, 2304);
    f0[c00] = (f0[c00] & 0xe0) | Math.floor(cif / 250); f0[c00 + 1] = cif % 250; const c = dabCrc16(f0, 30); f0[30] = c >> 8; f0[31] = c & 255;
    const u = new Uint8Array(768); u.set(bitsOf(f0), 0); for (let f = 1; f < 3; f++) u.set(bitsOf(fibs[f % fibs.length]), f * 256);
    for (let i = 0; i < 768; i++) u[i] ^= PR768[i]; return punct(conv(u), [[16, 21], [15, 3]]); };
  // the two stations: each CIF's bytes scrambled, coded and punctured, then time-interleaved over the loop
  const NC = 480, chans = [];
  const prep = (start, size, sections, nout, cifBytes) => { const pr = dabPrbs(nout), coded = [];
    for (let c = 0; c < NC; c++) { const u = bitsOf(cifBytes(c)); for (let i = 0; i < nout; i++) u[i] ^= pr[i]; coded.push(punct(conv(u), sections)); }
    const n = size * 64, il = []; for (let c = 0; c < NC; c++) { const o = new Uint8Array(n); for (let i = 0; i < n; i++) o[i] = coded[(c - DAB_IMAP[i & 15] + NC) % NC][i]; il.push(o); }
    chans.push({ start, il }); };
  prep(0, 36, [[8, 6 * 6 - 3], [7, 3]], 1152, c => plusSf.subarray(c * 144, c * 144 + 144));        // EEP A-3, 48 kbit/s (n = 6)
  if (spiCifs) prep(71, 12, [[8, 6 * 2 - 3], [7, 3]], 384, c => spiCifs.subarray(c * 48, c * 48 + 48));    // the logos, 16 kbit/s
  const up = DAB_UEP_PROF["48,3"]; prep(36, DAB_UEP[7][0], [[up[4], up[0]], [up[5], up[1]], [up[6], up[2]], ...(up[3] ? [[up[7], up[3]]] : [])], 48 * 24, c => mp2Frames.subarray(c * 144, c * 144 + 144));
  // a frame, built on demand: null, phase reference, 75 DQPSK symbols (FIC, then 4 CIFs), by inverse FFT
  let seed = 12345;
  const cache = new Map();
  function frame(k) {
    if (cache.has(k)) return cache.get(k);
    const bits = new Uint8Array(75 * 2 * DAB_K); bits.set(fic, 0); bits.set(ficGroup0((4 * k) % 5000), 0); seed = (0x9e3779b9 ^ Math.imul(k + 1, 2654435761)) >>> 0;
    // (the filler: other stations' data, random; 32 bits a draw)
    for (let i = 9216; i < bits.length; i += 32) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; let w = seed; for (let j = 0; j < 32 && i + j < bits.length; j++, w >>>= 1) bits[i + j] = w & 1; }
    for (let c = 0; c < 4; c++) for (const ch of chans) bits.set(ch.il[(4 * k + c) % NC], 9216 + c * 55296 + ch.start * 64);
    const re = new Float32Array(DAB_FR), im = new Float32Array(DAB_FR); let zr = Float64Array.from({ length: DAB_K }, (_, q) => DAB_PRS[2 * q]), zi = Float64Array.from({ length: DAB_K }, (_, q) => DAB_PRS[2 * q + 1]);
    const sym = (l, o) => { const xr = new Float64Array(DAB_Tu), xi = new Float64Array(DAB_Tu);
      for (let q = 0; q < DAB_K; q++) { xr[DAB_BIN[q]] = zr[q]; xi[DAB_BIN[q]] = -zi[q]; }              // (inverse FFT: conjugate, FFT, conjugate)
      DAB_FFT(xr, xi); const s = 1 / Math.sqrt(DAB_Tu);
      for (let j = 0; j < DAB_Tu; j++) { re[o + DAB_Tg + j] = xr[j] * s; im[o + DAB_Tg + j] = -xi[j] * s; }
      for (let j = 0; j < DAB_Tg; j++) { re[o + j] = re[o + DAB_Tu + j]; im[o + j] = im[o + DAB_Tu + j]; } };
    let o = DAB_Tn; sym(0, o); o += DAB_Tu + DAB_Tg;
    for (let l = 0; l < 75; l++) { const off = l * 2 * DAB_K;
      for (let i = 0; i < DAB_K; i++) { const q = DAB_PERM[i], yr = bits[off + i] ? -1 : 1, yi = bits[off + DAB_K + i] ? -1 : 1, a = zr[q], b = zi[q];
        zr[q] = (a * yr - b * yi) / Math.SQRT2; zi[q] = (a * yi + b * yr) / Math.SQRT2; }
      sym(l + 1, o); o += DAB_Tu + DAB_Tg; }
    if (cache.size > 2) cache.delete(cache.keys().next().value); cache.set(k, { re, im }); return { re, im };
  }
  return { frame, frames: 120, rate: 2048000 };
}

// ---- the worker. Messages in: { faad: base64 } and { mp2: base64 } once (gzip, base64); { re, im } raw samples at
// 2.048 MHz, the multiplex in the middle; { select: service ID }; { reset: true } (retuned). Out, for each block:
// { ens, stations, quality: { locked, frames, fibsOk, fibs, lock }, sel, pcm (stereo pairs, Float32), rate }.
let dabPending = null;
self.__spiOn = true;
function dabTrySelect() { if (dabPending === null) return; if (dabRx.select(dabPending)) { self.postMessage({ selected: dabPending, ok: true }); dabPending = null; } }
// a logo's station: the BBC names each "si" + the station's ID (4 hex digits, or 8 for a data service) + a size number,
// so the name is matched against the multiplex's real station IDs (not guessed from the name's length)
function dabLogoStation(name) { const n = name.replace(/^.*\//, "").toUpperCase();
  for (const st of dabRx.stations()) { const h = st.sid.toString(16).toUpperCase().padStart(4, "0"); if (n.startsWith("SI" + h)) return st.sid; } return null; }
let dabRx = Object.assign(new DabRx(), { spiOn: true }), faadMod = null, mp2Mod = null, aacDec = null, aacKey = "", mp2Dec = null, lastInfo = 0;
async function dabLoad(b64) { const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  return WebAssembly.compile(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()); }
function dabInst(mod) { const imp = {}; for (const i of WebAssembly.Module.imports(mod)) { imp[i.module] ??= {}; imp[i.module][i.name] = () => 0; } return new WebAssembly.Instance(mod, imp).exports; }
function dabAac(fmt) {       // FAAD2, (re)configured when the station's format changes
  const asc = dabPlusAsc(fmt), key = Array.from(asc).join(","); if (aacDec && key === aacKey) return aacDec;
  const x = dabInst(faadMod), h = x.NeAACDecOpen(), ap = x.malloc(64), rp = x.malloc(8), cp = x.malloc(4);
  new Uint8Array(x.memory.buffer).set(asc, ap); if (x.NeAACDecInit2(h, ap, asc.length, rp, cp) < 0) return null;
  aacKey = key; aacDec = { x, h, info: x.malloc(512), buf: x.malloc(8192) }; return aacDec;
}
function dabMp2() { if (mp2Dec) return mp2Dec; const x = dabInst(mp2Mod); x.mp2_open(); mp2Dec = { x, fb: x.malloc(4096), ob: x.malloc(1152 * 8) }; return mp2Dec; }
self.onmessage = async e => {
  const d = e.data;
  if (d.faad) { try { faadMod = await dabLoad(d.faad); } catch (err) { self.postMessage({ error: "FAAD2 didn't load: " + err }); } return; }
  if (d.mp2) { try { mp2Mod = await dabLoad(d.mp2); } catch (err) { self.postMessage({ error: "the MP2 decoder didn't load: " + err }); } return; }
  if (d.reset) { dabRx = new DabRx(); dabRx.spiOn = true; aacDec = null; aacKey = ""; mp2Dec = null; dabPending = null; return; }
  // (a station chosen before the list has it, after a retune say, is kept and selected as soon as it's heard of)
  if (d.select !== undefined) { aacDec = null; aacKey = ""; mp2Dec = null; dabRx.sel = null; dabPending = d.select; dabTrySelect(); return; }
  if (!d.re) return;
  const t0 = performance.now(), parts = []; let rate = 0, fmt = null, mp2info = null, label, sfOk = 0, sfBad = 0, units = 0, unitsBad = 0;
  for (const r of dabRx.push(d.re, d.im)) {
    const a = r.audio; if (!a) continue; sfOk += a.sfOk; sfBad += a.sfBad; unitsBad += a.mp2bad || 0;
    // (the station's SlideShow pictures, from its PAD: each sent to the page with the station it came from)
    if (a.slides && dabRx.sel) for (const sl of a.slides) self.postMessage({ slide: { sid: dabRx.sel.sid, name: sl.name, mime: sl.mime, bytes: sl.bytes } }, [sl.bytes.buffer]); if (a.format) fmt = a.format; if (a.mp2info) mp2info = a.mp2info; if (a.label !== undefined) label = a.label;
    dabRx.ausSeen = (dabRx.ausSeen || 0) + a.aus.length;
    if (a.aus.length && faadMod && fmt) { const dec = dabAac(fmt); if (!dec) self.postMessage({ error: "FAAD2 couldn't be set up for " + JSON.stringify(fmt) });
      for (const au of a.aus) { if (!dec) break; const x = dec.x; if (au.length > 8192) continue; new Uint8Array(x.memory.buffer).set(au, dec.buf);
        const o = x.NeAACDecDecode(dec.h, dec.info, dec.buf, au.length), mb = new Uint8Array(x.memory.buffer), dv = new DataView(x.memory.buffer);
        if (mb[dec.info + 9] || !o) { unitsBad++; continue; } units++;
        const k = dv.getUint32(dec.info + 4, true), ch = mb[dec.info + 8] || 1, s16 = new Int16Array(x.memory.buffer, o, k); rate = dv.getUint32(dec.info + 12, true);
        const f = new Float32Array(2 * (k / ch)); for (let i = 0, j = 0; i < k; i += ch, j += 2) { f[j] = s16[i] / 32768; f[j + 1] = s16[ch > 1 ? i + 1 : i] / 32768; } parts.push(f); } }
    if (a.mp2.length && mp2Mod) { const dec = dabMp2();
      for (const fr of a.mp2) { new Uint8Array(dec.x.memory.buffer).set(fr, dec.fb); const k = dec.x.mp2_decode(dec.fb, fr.length, dec.ob);
        if (!k) { unitsBad++; continue; } units++; rate = dec.x.mp2_rate(); parts.push(Float32Array.from(new Float32Array(dec.x.memory.buffer, dec.ob, 2 * k))); } }
  }
  if (dabRx.reselect != null) { if (dabPending === null) dabPending = dabRx.reselect; dabRx.reselect = null; }     // (after forget: chosen again)
  if (dabPending !== null) dabTrySelect();
  // logos completed by the SPI decoder: matched to their stations and sent to the page (each is small)
  if (dabRx.spi && dabRx.spi.dec.ready.length && dabRx.ens) for (const l of dabRx.spi.dec.ready.splice(0)) { const sid = dabLogoStation(l.name);
    if (sid !== null) self.postMessage({ logo: { ens: dabRx.ens.id, sid, name: l.name, w: l.w, h: l.h, mime: l.mime, bytes: l.bytes } }, [l.bytes.buffer]); }
  let pcm = null; if (parts.length) { pcm = new Float32Array(parts.reduce((t, p) => t + p.length, 0)); let o = 0; for (const p of parts) { pcm.set(p, o); o += p.length; } }
  const now = performance.now(), msg = { pcm, rate, workMs: now - t0, sel: dabRx.sel ? { sid: dabRx.sel.sid, format: dabRx.sel.format, kbps: dabRx.sel.kbps, sfOk, sfBad, units, unitsBad, audio: fmt, mp2: mp2info, label } : null,
    quality: { locked: dabRx.locked, frames: dabRx.frames, spi: !!dabRx.spi, listDone: !!dabRx.ficLight, fibsOk: dabRx.fibsOk, fibs: dabRx.fibs, lock: dabRx.lockQ || 0, snr: dabRx.snrDb, lost: dabRx.lostCount || 0, lostWhy: dabRx.lostWhy || null, gaps: dabRx.gaps || 0, gapLast: dabRx.gapLast || null, resyncs: dabRx.sfResyncs || 0, faad: !!faadMod, mp2: !!mp2Mod, aac: !!aacDec, ausSeen: (dabRx.ausSeen || 0) } };
  if (now - lastInfo > 1000) { lastInfo = now; msg.ens = dabRx.ens; msg.stations = dabRx.stations(); }     // (the list, once a second)
  self.postMessage(msg, pcm ? [pcm.buffer] : []);
};
