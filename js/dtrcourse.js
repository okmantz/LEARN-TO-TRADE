// The course screens: setup, the five weeks, each lesson with its video, clips and notes, and quizzes.
// All course text comes from the private pack the user loads; it is only ever inserted as text.
import { h, icon, state, save, head, row, toast, seg } from './ui.js';
import * as S from './coursestore.js';
import { toolsView } from './dtrtools.js';

const prog = () => { const c = (state.dtrc ||= {}); c.done ||= {}; c.pos ||= {}; c.clips ||= {}; c.notes ||= {}; c.quiz ||= {}; return c; };

// Which part of the app practices each lesson.
const go = (href, title, sub) => ({ href, title, sub });
const drill = (id, title) => go(`#/drill/${id}`, title, 'Graded drill');
const tool = (t, title) => go(`#/dtrcourse/tools/${t}`, title, 'Course tool');
export const PRACTICE = {
  '1.1': [go('#/vocab', 'The words', 'Contracts, ticks, sessions')], '1.2': [tool('calc', 'Position size calculator')], '1.3': [go('#/vocab', 'The words', 'Sessions and costs')],
  '1.4': [go('#/replay', 'Place orders in replay', 'Practice orders, no money')], '2.1': [go('#/learn/concepts', 'Candle lessons', 'Concept library')],
  '2.2': [go('#/coach/dtr/h4', 'Read H4 on real charts', 'Chapter 1')], '2.3': [drill('dtr-h4', 'Read the H4 phase')], '2.4': [],
  '3.1': [go('#/learn/concepts', 'Swing lessons', 'Concept library')], '3.2': [drill('dtr-h4', 'Pullback or turning back')], '3.3': [go('#/learn/concept/liquidity', 'Liquidity lesson', 'Where stops rest')], '3.4': [go('#/learn/concepts', 'Sweeps and breaks', 'Concept library')],
  '4.1': [tool('morning', 'Write today\u2019s bias')], '4.2': [tool('morning', 'Morning routine')], '4.3': [tool('morning', 'Gold bias sentence')], '4.4': [tool('morning', 'Index bias sentence')], '4.5': [tool('morning', 'Morning routine')],
  '5.1': [drill('dtr-h4', 'Read the H4 phase')], '5.2': [drill('dtr-macro', 'Pick the M30 candle')], '5.3': [drill('dtrmid', 'Mark the midpoint')], '5.4': [drill('plan-dtr', 'Place stop and target')],
  '6.1': [drill('tap-displacement', 'Find the displacement')], '6.2': [drill('dtr50', 'Draw the 0.50')], '6.3': [drill('dtr-entry', 'Enter on the close')], '6.4': [drill('dtr-entry', 'Take, wait or dead')], '6.5': [go('#/guided/dtr', 'Coached full trade', 'Every step in order')],
  '7.1': [drill('plan-dtr', 'Place the stop')], '7.2': [tool('calc', 'Position size')], '7.3': [tool('calc', 'Halfway price')], '7.4': [tool('gate', 'Take or pass checklist')], '7.5': [go('#/journal', 'Journal', 'Log the decision')],
  '8.1': [go('#/replay/strategy/dtr', 'Replay a session', 'One day, candle by candle')], '8.2': [go('#/journal', 'Journal', 'Before, entry, after')], '8.3': [tool('calc', 'Evaluation calculators'), go('#/prop', 'Prop-firm mode', 'Practice an evaluation')], '8.4': [tool('calc', 'Evaluation calculators')], '8.5': [tool('calc', 'Losses you can survive')],
};

const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const nextLesson = pack => pack.lessons.find(l => !prog().done[l.id]) || pack.lessons[0];

// A file button that looks like every other button.
function picker(label, accept, multiple, onFiles, primary) {
  const input = h('input', { type: 'file', accept, multiple, class: 'sr', onchange: async e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) await onFiles(f); } });
  return h('label', { class: `btn wide ${primary ? 'primary' : ''}` }, icon('plus', 16), label, input);
}
const refresh = () => dispatchEvent(new Event('hashchange'));

async function loadPack([file]) {
  try { await S.putPack(JSON.parse(await file.text())); toast('Course loaded'); refresh(); }
  catch { toast('That is not the course file. Pick DTR-course-pack.json'); }
}
async function loadVideos(files, pack, status) {
  const wanted = [...new Set(pack.lessons.map(l => l.file))];
  navigator.storage?.persist?.().catch(() => {});
  let added = 0, unknown = 0;
  for (const [i, f] of files.entries()) {
    const name = S.matchName(f.name, wanted);
    if (!name) { unknown++; continue; }
    status.textContent = `Saving ${i + 1} of ${files.length}. Keep this page open.`;
    try { await S.putVideo(name, f); added++; }
    catch { toast('This device ran out of space for videos'); break; }
  }
  toast(`${added} video${added === 1 ? '' : 's'} added${unknown ? `, ${unknown} not recognized` : ''}`);
  refresh();
}

function setup(root) {
  root.append(head('DTR Full Course', 'Two steps, once per device.', '#/'),
    h('section', { class: 'card tool' }, h('h2', {}, '1. Load the course file'), h('p', { class: 'sub' }, 'Pick DTR-course-pack.json. It stays on this device and is never uploaded.'), picker('Choose course file', '.json,application/json', false, loadPack, true)),
    h('section', { class: 'card tool' }, h('h2', {}, '2. Add the videos'), h('p', { class: 'sub' }, 'Available after step 1. Run the downloader on your computer, then select all the videos.')),
    h('div', { class: 'list' }, row('#/dtrcourse/tools', 'Trading tools', 'Checklist, morning bias and calculators work right now'), row('#/coach/dtr/h4', 'Practice DTR on real charts', 'Works without the course file')));
}

async function hub(root, pack, body) {
  const files = [...new Set(pack.lessons.map(l => l.file))], have = new Set(await S.videoNames());
  await Promise.all(files.filter(f => !have.has(f)).map(async f => { if (await S.hasLocalVideo(f)) have.add(f); }));
  const missing = files.filter(f => !have.has(f));
  const p = prog(), done = pack.lessons.filter(l => p.done[l.id]).length, next = nextLesson(pack);
  const status = h('p', { class: 'sub', 'aria-live': 'polite' }, `${files.length - missing.length} of ${files.length} videos on this device.`);
  body.append(head(pack.title, `${done} of ${pack.lessons.length} lessons done.`, '#/'),
    h('div', { class: 'next-card' }, h('span', { class: 'eyebrow' }, done === pack.lessons.length ? 'Course complete' : `Up next: lesson ${next.id}`), h('h2', {}, next.title), h('p', {}, next.gist || ''),
      h('div', { class: 'progress' }, h('i', { style: `width:${Math.round(100 * done / pack.lessons.length)}%` })),
      h('a', { class: 'btn primary wide', href: `#/dtrcourse/lesson/${next.id}` }, done ? 'Continue' : 'Start lesson 1', icon('next', 16))),
    h('div', { class: 'list' }, row('#/dtrcourse/tools', 'Trading tools', 'Take or pass, morning bias, calculators'), row('#/dtrcourse/clips', 'My clips and notes', 'Moments you saved from the videos'), row('#/coach/dtr/h4', 'Practice on real charts', 'Chapter by chapter, graded')),
    h('details', { class: 'fold', open: missing.length === files.length }, h('summary', {}, h('span', {}, 'Videos'), h('small', {}, missing.length ? `${missing.length} missing` : 'All saved')), status,
      picker('Add videos (select them all)', 'video/*,.mp4', true, f => loadVideos(f, pack, status), missing.length > 0), picker('Replace the course file', '.json,application/json', false, loadPack)));
  for (const week of [...new Set(pack.modules.map(m => m.week))]) {
    body.append(h('h2', { class: 'section' }, `Week ${week}`));
    for (const m of pack.modules.filter(x => x.week === week)) {
      const ls = pack.lessons.filter(l => l.module === m.n), n = ls.filter(l => p.done[l.id]).length, q = p.quiz[m.n];
      body.append(h('details', { class: 'fold', open: ls.some(l => l.id === next.id) }, h('summary', {}, h('span', {}, `${m.n}. ${m.title}`), h('small', {}, `${n}/${ls.length}${q != null ? `, quiz ${q}/${m.quiz.length}` : ''}`)),
        h('p', { class: 'sub' }, m.intro || ''),
        h('div', { class: 'list' }, ls.map(l => row(`#/dtrcourse/lesson/${l.id}`, `${l.id} ${l.title}`, `${l.length}${have.has(l.file) ? '' : ', video not added'}`, p.done[l.id] ? h('span', { class: 'tick' }, icon('check', 18)) : null)),
          row(`#/dtrcourse/quiz/${m.n}`, `Module ${m.n} check`, `${m.quiz.length} questions`))));
    }
  }
}

async function lessonView(body, pack, id, cleanup) {
  const i = pack.lessons.findIndex(l => l.id === id), l = pack.lessons[i];
  if (!l) { location.hash = '#/dtrcourse'; return; }
  const p = prog(), key = l.file, prev = pack.lessons[i - 1], next = pack.lessons[i + 1];
  const shared = pack.lessons.filter(x => x.file === key);
  const video = h('video', { controls: true, playsinline: true, preload: 'metadata' });
  const note = h('p', { class: 'sub' });
  const local = await S.getVideo(key).catch(() => null);
  let url = null;
  if (local) { url = URL.createObjectURL(local); video.src = url; }
  else if (await S.hasLocalVideo(key)) video.src = S.localVideo(key);
  else if (/^https:\/\/cdn\.discordapp\.com\//.test(l.url || '')) { video.src = l.url; note.textContent = 'Playing from the Discord link, which expires. Add the video to keep it.'; }
  video.addEventListener('error', () => { note.textContent = 'This video is not on this device and its link no longer works. Add it from the course screen.'; });
  let loop = null, last = 0, mark = null;
  video.addEventListener('loadedmetadata', () => { const at = p.pos[key] || 0; if (at > 5 && at < video.duration - 10) video.currentTime = at; video.playbackRate = p.rate || 1; });
  video.addEventListener('timeupdate', () => {
    if (loop && video.currentTime >= loop.b) video.currentTime = loop.a;
    if (Math.abs(video.currentTime - last) > 5) { last = video.currentTime; p.pos[key] = video.currentTime; save(); }
  });
  video.addEventListener('ratechange', () => { p.rate = video.playbackRate; save(); });
  cleanup.push(() => { if (video.currentTime > 5) { p.pos[key] = video.currentTime; save(); } video.pause(); video.removeAttribute('src'); video.load(); if (url) URL.revokeObjectURL(url); });

  const jump = d => (video.currentTime = Math.max(0, video.currentTime + d));
  const btn = (label, on, aria) => h('button', { type: 'button', class: 'btn small', onclick: on, 'aria-label': aria || label }, label);
  const speed = h('select', { 'aria-label': 'Playback speed', onchange: e => (video.playbackRate = +e.target.value) }, [.75, 1, 1.25, 1.5, 2].map(r => h('option', { value: r, selected: r === (p.rate || 1) }, `${r}x`)));

  // clips and notes belong to the video file, so lessons that share a video share them
  const clipList = h('div', { class: 'list' }), noteList = h('div', { class: 'list' });
  const remove = (store, x) => { store[key] = store[key].filter(y => y !== x); save(); draw(); };
  const item = (title, sub, onPlay, onDelete) => h('div', { class: 'row static' }, h('button', { type: 'button', class: 'grow link', onclick: onPlay }, h('div', { class: 'title' }, title), h('div', { class: 'sub' }, sub)), h('button', { type: 'button', class: 'iconbtn', 'aria-label': `Delete ${title}`, onclick: onDelete }, icon('trash', 16)));
  const draw = () => {
    const playClip = c => { loop = c; video.currentTime = c.a; video.play().catch(() => {}); stopLoop.hidden = false; video.scrollIntoView({ block: 'nearest' }); };
    clipList.replaceChildren(...(p.clips[key] || []).map(c => item(c.label, `${clock(c.a)} to ${clock(c.b)}, plays on a loop`, () => playClip(c), () => remove(p.clips, c))));
    noteList.replaceChildren(...(p.notes[key] || []).map(n => item(n.text, clock(n.t), () => { loop = null; video.currentTime = n.t; video.scrollIntoView({ block: 'nearest' }); }, () => remove(p.notes, n))));
  };
  const stopLoop = h('button', { type: 'button', class: 'btn small', onclick: () => { loop = null; stopLoop.hidden = true; } }, 'Stop loop');
  stopLoop.hidden = true;
  const clipBtn = h('button', { type: 'button', class: 'btn small', onclick: () => {
    const t = video.currentTime;
    if (mark === null) { mark = t; clipBtn.textContent = `End clip (from ${clock(t)})`; return; }
    if (t - mark < 2) return toast('Let it play a little, then end the clip');
    const label = prompt('Name this clip', `${l.title} ${clock(mark)}`);
    if (label !== null) { (p.clips[key] ||= []).push({ a: mark, b: t, label: label.trim() || `Clip at ${clock(mark)}` }); save(); draw(); }
    mark = null; clipBtn.textContent = 'Start clip';
  } }, 'Start clip');
  const noteInput = h('input', { type: 'text', placeholder: 'Note at this moment', 'aria-label': 'Note at this moment' });
  const addNote = () => { const text = noteInput.value.trim(); if (!text) return; (p.notes[key] ||= []).push({ t: video.currentTime, text }); noteInput.value = ''; save(); draw(); };
  noteInput.addEventListener('keydown', e => e.key === 'Enter' && addNote());
  draw();

  const doneBtn = h('button', { class: `btn wide ${p.done[id] ? '' : 'primary'}`, onclick: () => {
    if (p.done[id]) { delete p.done[id]; save(); refresh(); return; }
    p.done[id] = Date.now(); save();
    const lastInModule = !next || next.module !== l.module;
    location.hash = lastInModule ? `#/dtrcourse/quiz/${l.module}` : `#/dtrcourse/lesson/${next.id}`;
  } }, p.done[id] ? 'Done. Tap to undo' : 'Mark done and continue');

  const practice = PRACTICE[id] || [];
  body.append(head(`${l.id} ${l.title}`, `Lesson ${i + 1} of ${pack.lessons.length}, ${l.length}`, '#/dtrcourse'),
    l.gist ? h('p', { class: 'gist' }, l.gist) : '',
    h('div', { class: 'vidplayer' }, video),
    h('div', { class: 'player-bar' }, btn('-10s', () => jump(-10), 'Back 10 seconds'), btn('+10s', () => jump(10), 'Forward 10 seconds'), speed, clipBtn, stopLoop), note,
    shared.length > 1 ? h('p', { class: 'sub' }, `This video covers lessons ${shared.map(x => x.id).join(', ')}.`) : '',
    l.note ? h('div', { class: 'card warn' }, h('strong', {}, 'Watch out'), h('p', {}, l.note)) : '',
    h('section', { class: 'card tool' }, h('h2', {}, 'Key rules'), h('ul', { class: 'plain' }, l.rules.map(r => h('li', {}, r)))),
    h('details', { class: 'fold' }, h('summary', {}, h('span', {}, 'Lesson summary'), h('small', {}, 'Read it in a minute')), h('p', {}, l.summary)),
    practice.length ? h('h2', { class: 'section' }, 'Now do it') : '', practice.length ? h('div', { class: 'list' }, practice.map(x => row(x.href, x.title, x.sub))) : '',
    h('h2', { class: 'section' }, 'Your clips'), h('p', { class: 'sub' }, 'Press Start clip, let it play, press End clip.'), clipList,
    h('h2', { class: 'section' }, 'Your notes'), h('div', { class: 'note-add' }, noteInput, h('button', { type: 'button', class: 'btn', onclick: addNote }, 'Save')), noteList,
    doneBtn,
    h('div', { class: 'pager' }, prev ? h('a', { class: 'btn quiet', href: `#/dtrcourse/lesson/${prev.id}` }, `Previous: ${prev.id}`) : h('span'), next ? h('a', { class: 'btn quiet', href: `#/dtrcourse/lesson/${next.id}` }, `Next: ${next.id}`) : h('span')));
}

function quizView(body, pack, n) {
  const m = pack.modules.find(x => String(x.n) === n);
  if (!m) { location.hash = '#/dtrcourse'; return; }
  const answered = new Set(); let right = 0;
  const out = h('div', { 'aria-live': 'polite' });
  const next = pack.lessons.find(l => l.module === m.n + 1);
  body.append(head(`Module ${m.n} check`, m.title, '#/dtrcourse'), ...m.quiz.map(([q, a, w1, w2, why], qi) => {
    const opts = [a, w1, w2].map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
    const explain = h('p', { class: 'sub' });
    return h('div', { class: 'question card' }, h('p', {}, h('strong', {}, `${qi + 1}. ${q}`)), h('div', { class: 'actions stack' }, opts.map(o => h('button', { class: 'btn choice', onclick: e => {
      if (answered.has(qi)) return; answered.add(qi);
      const ok = o === a; if (ok) right++;
      e.currentTarget.classList.add(ok ? 'good' : 'bad');
      if (!ok) [...e.currentTarget.parentNode.children].find(b => b.textContent === a)?.classList.add('good');
      explain.textContent = why;
      if (answered.size === m.quiz.length) {
        const p = prog(); p.quiz[m.n] = Math.max(right, p.quiz[m.n] || 0); save();
        out.replaceChildren(h('div', { class: `verdict ${right === m.quiz.length ? 'yes' : 'no'}` }, h('strong', {}, `${right} of ${m.quiz.length} correct.`)),
          h('button', { class: 'btn wide', onclick: refresh }, 'Try again'),
          h('a', { class: 'btn primary wide', href: next ? `#/dtrcourse/lesson/${next.id}` : '#/dtrcourse' }, next ? `Next module: lesson ${next.id}` : 'Back to the course'));
      }
    } }, o))), explain);
  }), out);
}

function clipsView(body, pack) {
  const p = prog(), files = [...new Set(pack.lessons.map(l => l.file))];
  const rows = files.flatMap(f => { const l = pack.lessons.find(x => x.file === f); return [...(p.clips[f] || []).map(c => [l, c.label, `Clip, ${clock(c.a)} to ${clock(c.b)}`]), ...(p.notes[f] || []).map(n => [l, n.text, `Note at ${clock(n.t)}`])]; });
  body.append(head('My clips and notes', 'Open the lesson to play them.', '#/dtrcourse'),
    rows.length ? h('div', { class: 'list' }, rows.map(([l, title, sub]) => row(`#/dtrcourse/lesson/${l.id}`, title, `${sub}, lesson ${l.id} ${l.title}`))) : h('p', { class: 'sub' }, 'Nothing saved yet. In any lesson press Start clip, or write a note.'));
}

export function courseHub(root, { page, id }) {
  if (page === 'tools') return toolsView(root, id);
  const body = h('div', {}, h('div', { class: 'loading' }, 'Loading'));
  root.append(body);
  const cleanup = [];
  let dead = false;
  (async () => {
    const pack = await S.getPack();
    if (dead) return;
    body.replaceChildren();
    if (!pack) return setup(body);
    if (page === 'lesson') { await lessonView(body, pack, id, cleanup); if (dead) cleanup.forEach(f => f()); }
    else if (page === 'quiz') quizView(body, pack, id);
    else if (page === 'clips') clipsView(body, pack);
    else await hub(root, pack, body);
  })().catch(e => { console.error(e); body.replaceChildren(head('Could not open the course', 'This browser blocked storage. Try a normal (not private) window.', '#/')); });
  return () => { dead = true; cleanup.forEach(f => f()); };
}
