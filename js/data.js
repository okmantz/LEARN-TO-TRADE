// Market data: packed 1-minute futures bars, timezone math and timeframe aggregation.
export const SYMBOLS = {
  NQ: { name: 'Nasdaq 100', tick: 0.25, mini: { code: 'NQ', point: 20, fee: 2.0 }, micro: { code: 'MNQ', point: 2, fee: 0.6 } },
  ES: { name: 'S&P 500', tick: 0.25, mini: { code: 'ES', point: 50, fee: 2.0 }, micro: { code: 'MES', point: 5, fee: 0.6 } },
  GC: { name: 'Gold', tick: 0.1, mini: { code: 'GC', point: 100, fee: 2.2 }, micro: { code: 'MGC', point: 10, fee: 0.7 } },
};
export const TFS = [[1, '1m'], [3, '3m'], [5, '5m'], [15, '15m'], [30, '30m'], [60, '1H'], [240, '4H'], [1440, 'D']];

// US Eastern offset in seconds for a UTC epoch (second Sunday of March to first Sunday of November).
const dst = {};
function dstRange(y) {
  if (!dst[y]) {
    const nth = (m, n) => { const d = new Date(Date.UTC(y, m, 1)).getUTCDay(); return 1 + ((7 - d) % 7) + 7 * (n - 1); };
    dst[y] = [Date.UTC(y, 2, nth(2, 2), 7) / 1000, Date.UTC(y, 10, nth(10, 1), 6) / 1000];
  }
  return dst[y];
}
let span = [0, 0, 0, 0]; // year start, year end, DST start, DST end of the last year looked up
export function etOffset(t) {
  if (t < span[0] || t >= span[1]) { const y = new Date(t * 1000).getUTCFullYear(); span = [Date.UTC(y, 0, 1) / 1000, Date.UTC(y + 1, 0, 1) / 1000, ...dstRange(y)]; }
  return t >= span[2] && t < span[3] ? -14400 : -18000;
}
export const wall = t => t + etOffset(t);                       // ET wall-clock seconds
export const etMin = t => Math.floor((((wall(t) % 86400) + 86400) % 86400) / 60); // minute of ET day
export const dayNum = t => Math.floor((wall(t) + 6 * 3600) / 86400); // the futures day rolls at 18:00 ET
const dayNames = new Map();
export const tradingDay = t => { const n = dayNum(t); let s = dayNames.get(n); if (!s) dayNames.set(n, s = new Date(n * 864e5).toISOString().slice(0, 10)); return s; };

export function bucketKey(t, tf) {
  if (tf >= 1440) return Math.floor((wall(t) + 6 * 3600) / 86400);
  return Math.floor((wall(t) - 18 * 3600) / (tf * 60));
}
// Aggregate 1m bars [start,end) into the timeframe. The last bar is the forming candle.
export function aggregate(m1, tf, start = 0, end = m1.length) {
  if (tf === 1) return m1.slice(start, end);
  const out = []; let key = null, cur = null;
  for (let i = start; i < end; i++) {
    const b = m1[i], k = bucketKey(b.t, tf);
    if (k !== key) { key = k; cur = { t: b.t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v }; out.push(cur); }
    else { if (b.h > cur.h) cur.h = b.h; if (b.l < cur.l) cur.l = b.l; cur.c = b.c; cur.v += b.v; }
  }
  return out;
}
export function decodeMonth(buf, tick) {
  const dv = new DataView(buf), n = dv.getUint32(0, true);
  let min = dv.getUint32(4, true), prevClose = dv.getInt32(8, true), off = 12;
  const take = (Type, size) => { const a = new Type(buf, off, n); off += n * size; return a; };
  const dmin = take(Uint16Array, 2), dop = take(Int16Array, 2), hi = take(Uint16Array, 2),
    lo = take(Uint16Array, 2), co = take(Int16Array, 2), vol = take(Uint16Array, 2);
  const out = new Array(n), r = x => Math.round(x * tick * 100) / 100;
  for (let i = 0; i < n; i++) {
    min += dmin[i];
    const o = prevClose + dop[i], c = o + co[i];
    out[i] = { t: min * 60, o: r(o), h: r(o + hi[i]), l: r(o - lo[i]), c: r(c), v: vol[i] };
    prevClose = c;
  }
  return out;
}
const monthCache = new Map(), dailyCache = {};
export const traffic = { busy: 0 }; // chart files being loaded for the screen right now
export async function gunzip(res) {
  let buf = await res.arrayBuffer();
  const b = new Uint8Array(buf, 0, 2);
  if (b[0] === 0x1f && b[1] === 0x8b)
    buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return buf;
}
export async function loadDaily(sym) {
  if (!dailyCache[sym]) {
    dailyCache[sym] = fetch(`data/${sym}/daily.json`).then(r => { if (!r.ok) throw new Error('Market data not found'); return r.json(); }).then(j => {
      const c = Object.fromEntries(j.cols.map((k, i) => [k, i]));
      const px = x => Math.round(x * j.tick * 100) / 100;
      const days = j.days.map(d => ({ d: d[c.d], o: px(d[c.o]), h: px(d[c.h]), l: px(d[c.l]), c: px(d[c.c]), v: d[c.v], n: d[c.n], rth: d[c.rth], spike: d[c.spike], roll: d[c.roll], t: d[c.start] * 60 }));
      return { days, index: new Map(days.map((d, i) => [d.d, i])) };
    }).catch(e => { delete dailyCache[sym]; throw e; });
  }
  return dailyCache[sym];
}
export async function loadMonth(sym, ym) {
  const key = sym + ym;
  if (!monthCache.has(key)) {
    traffic.busy++;
    monthCache.set(key, fetch(`data/${sym}/${ym}.bin.gz`).then(async r => {
      if (!r.ok) throw new Error(`No data for ${sym} ${ym}`);
      return decodeMonth(await gunzip(r), SYMBOLS[sym].tick);
    }).catch(e => { monthCache.delete(key); throw e; }).finally(() => traffic.busy--));
    if (monthCache.size > 8) monthCache.delete(monthCache.keys().next().value);
  }
  return monthCache.get(key);
}
export const prevMonth = ym => { let [y, m] = ym.split('-').map(Number); m--; if (!m) { m = 12; y--; } return `${y}-${String(m).padStart(2, '0')}`; };
// 1m bars for every month from one time to another (at most `cap` months, keeping the newest).
export async function loadRange(sym, t0, t1, cap = 8) {
  const ym = t => new Date(t * 1000).toISOString().slice(0, 7), first = ym(t0), months = [ym(t1)];
  while (months[0] > first && months.length < cap) months.unshift(prevMonth(months[0]));
  const parts = await Promise.all(months.map(m => loadMonth(sym, m).catch(() => [])));
  return parts.flat();
}
// 1m bars covering `day` plus at least `back` earlier calendar months.
export async function loadWindow(sym, day, back = 1) {
  let ym = day.slice(0, 7); const months = [ym];
  for (let i = 0; i < back; i++) months.unshift(ym = prevMonth(ym));
  const parts = await Promise.all(months.map((m, i) => loadMonth(sym, m).catch(e => { if (i === months.length - 1) throw e; return []; })));
  return parts.flat();
}
