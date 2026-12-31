// Player for the animated lessons: play, pause, step, optional spoken narration.
import { h, icon } from './ui.js';
import { Chart } from './chart.js';
import { SCENES } from './scenes.js';

const TF = 900, T0 = 1700000000;
// `first` and `last` show only that part of a lesson, for course pages that teach one piece of it.
export function player(id, first = 0, last) {
  const full = SCENES[id]; if (!full) return { el: h('div'), destroy() {} };
  const sc = { ...full, steps: full.steps.slice(first, last === undefined ? undefined : last + 1) };
  const bars = sc.candles.map(([o, hi, l, c], i) => ({ t: T0 + i * TF, o, h: hi, l, c, v: 0 }));
  const lo = Math.min(...bars.map(b => b.l)), hi = Math.max(...bars.map(b => b.h));
  const extra = sc.steps.flatMap(s => s.ov).filter(o => o.price !== undefined || o.top !== undefined);
  const min = Math.min(lo, ...extra.map(o => o.price ?? o.bot)), max = Math.max(hi, ...extra.map(o => o.price ?? o.top));
  let step = 0, shown = 0, timer = null, voice = false, chart = null, dead = false, speed = 1;
  const stage = h('div', { class: 'chart player-chart' }), cap = h('p', { class: 'caption', 'aria-live': 'polite' });
  const dots = h('div', { class: 'dots' }, sc.steps.map((_, i) => h('button', { 'aria-label': `Step ${i + 1}`, onclick: () => { stop(); go(i, false); } })));
  const playBtn = h('button', { class: 'btn small primary', onclick: () => (timer ? stop() : play()) });
  const canSpeak = 'speechSynthesis' in window;
  const voiceBtn = h('button', { class: 'btn small', 'aria-pressed': 'false', onclick: () => { voice = !voice; voiceBtn.setAttribute('aria-pressed', String(voice)); voiceBtn.classList.toggle('on', voice); voice ? speak() : speechSynthesis.cancel(); } }, icon('sound', 16), 'Narrate');
  const label = () => playBtn.replaceChildren(icon(timer ? 'pause' : 'play', 16), timer ? 'Pause' : step >= sc.steps.length - 1 ? 'Replay' : 'Play');
  const speak = () => { if (!voice || !canSpeak) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(sc.steps[step].say); u.rate = speed; speechSynthesis.speak(u); };
  const speedBtn = h('button', { class: 'btn small', 'aria-label': 'Playback speed', onclick: () => { speed = speed === 1 ? 1.5 : speed === 1.5 ? .75 : 1; speedBtn.textContent = `${speed}x`; if (timer) { stop(); play(); } } }, '1x');
  function render() {
    // padding candles keep every candle in the same place while the story unfolds
    chart.bars = bars.slice(0, shown);
    chart.fixed = { min: min - (max - min) * .08, max: max + (max - min) * .14 };
    chart.bw = Math.min(30, chart.pw / (bars.length + 2));
    chart.offset = bars.length - shown + 1;
    chart.overlays = sc.steps[step].ov.filter(o => (o.i ?? o.from ?? 0) < shown);
    chart.draw();
  }
  let reveal = null;
  function go(i, animate) {
    step = i; clearInterval(reveal);
    const want = sc.steps[step].n;
    cap.textContent = sc.steps[step].say;
    [...dots.children].forEach((d, k) => d.classList.toggle('on', k <= step));
    if (animate && want > shown) reveal = setInterval(() => { shown++; render(); if (shown >= want) clearInterval(reveal); }, 220);
    else shown = want;
    if (chart) render();
    speak(); label();
  }
  const wait = () => Math.max(3200, sc.steps[step].say.length * 62) / speed;
  function play() {
    if (step >= sc.steps.length - 1) { shown = 0; go(0, true); } else go(step, true);
    const next = () => { timer = setTimeout(() => { if (dead) return; if (step >= sc.steps.length - 1) return stop(); go(step + 1, true); next(); }, wait()); };
    next(); label();
  }
  function stop() { clearTimeout(timer); timer = null; label(); }
  const el = h('figure', { class: 'player' }, h('figcaption', {}, h('strong', {}, sc.title), h('span', {}, `${sc.tf} example`)), stage, cap,
    h('div', { class: 'player-controls' }, h('button', { class: 'iconbtn', 'aria-label': 'Previous step', onclick: () => { stop(); go(Math.max(0, step - 1), false); } }, icon('back')), playBtn,
      h('button', { class: 'iconbtn', 'aria-label': 'Next step', onclick: () => { stop(); go(Math.min(sc.steps.length - 1, step + 1), true); } }, icon('next')), speedBtn, dots, canSpeak ? voiceBtn : ''));
  queueMicrotask(() => { if (dead) return; chart = new Chart(stage, { static: true, axisTime: false, decimals: 0 }); go(0, false); chart.onResize = render; render(); });
  return { el, destroy() { dead = true; stop(); clearInterval(reveal); if (canSpeak) speechSynthesis.cancel(); chart?.destroy(); } };
}
