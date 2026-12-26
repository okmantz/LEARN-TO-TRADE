// Small artwork used across the app: thumbnails drawn from the animated lessons' own candles, tiles and rings.
import { h, icon } from './ui.js';
import { SCENES } from './scenes.js';

export const TONES = { Foundations: 'blue', 'Market structure': 'cyan', Liquidity: 'gold', Zones: 'violet', 'Strategy tools': 'mint',
  Basics: 'blue', 'Mark up': 'rose', Structure: 'cyan', DTR: 'blue', ORB: 'gold', Risk: 'mint', Rules: 'violet',
  'M15 Pro Trend': 'cyan', 'MS-LSD': 'violet', Program: 'blue', 'Market Structure': 'cyan', 'Supply and Demand': 'violet', 'Psychology and Risk': 'mint', Research: 'rose' };
export const tone = name => `tone-${TONES[name] || 'blue'}`;

// A still of a lesson scene, as SVG. Returns an element that fills its box.
export function sceneArt(id) {
  const sc = SCENES[id] || SCENES.trend, W = 200, H = 112, cs = sc.candles, n = cs.length, ov = sc.steps[sc.steps.length - 1].ov;
  const prices = ov.flatMap(o => [o.price, o.bot, o.top]).filter(v => v !== undefined);
  const lo = Math.min(...cs.map(c => c[2]), ...prices), hi = Math.max(...cs.map(c => c[1]), ...prices);
  const step = (W - 16) / n, x = i => 8 + i * step + step / 2, y = v => H - 14 - (v - lo) / (hi - lo || 1) * (H - 28);
  const cls = c => (c === 'up' || c === 'down' ? c : 'key');
  let s = '';
  for (const o of ov) if (o.kind === 'box') s += `<rect class="g-box" x="${x(o.from) - step / 2}" y="${y(o.top)}" width="${x(o.to ?? n - 1) - x(o.from) + step}" height="${Math.max(2, y(o.bot) - y(o.top))}" rx="3"/>`;
    else if (o.kind === 'band') s += `<rect class="g-band" x="${x(o.from) - step / 2}" y="4" width="${x(o.to) - x(o.from) + step}" height="${H - 8}" rx="4"/>`;
  cs.forEach(([o, top, bot, c], i) => {
    const d = c >= o ? 'up' : 'down', w = Math.min(9, step * .62);
    s += `<path class="g-wick ${d}" d="M${x(i)} ${y(top)}V${y(bot)}"/><rect class="g-body ${d}" x="${x(i) - w / 2}" y="${y(Math.max(o, c))}" width="${w}" height="${Math.max(1.6, Math.abs(y(o) - y(c)))}" rx="1.3"/>`;
  });
  for (const o of ov) {
    if (o.kind === 'seg') s += `<path class="g-line ${cls(o.color)}" d="M${x(o.from ?? 0)} ${y(o.price)}H${x(o.to ?? n - 1) + step / 2}"/>`;
    else if (o.kind === 'mark' && cs[o.i]) s += `<circle class="g-dot" cx="${x(o.i)}" cy="${o.pos === 'above' ? y(cs[o.i][1]) - 5 : y(cs[o.i][2]) + 5}" r="2.2"/>`;
    else if (o.kind === 'focus' && cs[o.i]) s += `<rect class="g-focus" x="${x(o.i) - step / 2}" y="${y(cs[o.i][1]) - 3}" width="${step}" height="${y(cs[o.i][2]) - y(cs[o.i][1]) + 6}" rx="3"/>`;
  }
  return h('span', { class: 'glyph art', 'aria-hidden': 'true', html: `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${s}</svg>` });
}

export const ring = (pct, label) => h('span', { class: 'ring', style: `--p:${Math.max(0, Math.min(100, pct))}`, role: 'img', 'aria-label': `${pct}%` }, h('b', {}, label ?? `${pct}%`));

// A glowing card: artwork on top, words underneath.
export function tile({ href, toneName, art, title, sub, badge, corner, play, cls = '', ext, onclick }) {
  return h(onclick ? 'button' : 'a', { class: `tile ${tone(toneName)} ${cls}`, ...(onclick ? { type: 'button', onclick } : { href }), ...(ext ? { target: '_blank', rel: 'noopener' } : {}) },
    h('span', { class: 'tile-art' }, art, play ? h('span', { class: 'play-btn' }, icon('play', 18)) : '', badge ? h('span', { class: 'tile-badge' }, badge) : '', corner || ''),
    h('span', { class: 'tile-body' }, h('strong', {}, title), sub ? h('small', {}, sub) : ''));
}
export const bigIcon = name => h('span', { class: 'big-icon' }, icon(name, 40));
export const groupHead = (name, right) => h('div', { class: `group-head ${tone(name)}` }, h('h2', { class: 'section' }, name), right ? h('span', {}, right) : '');
