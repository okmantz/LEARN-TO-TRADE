// "You": profile, preferences, offline copy and backups.
import { h, icon, state, save, replaceState, seg, toast, head, row, today, avatar, streak, PIECES, pieceSrc } from './ui.js';
import { images, shrink } from './journal.js';
import * as off from './offline.js';

export function applyTheme() {
  const t = state.settings.theme;
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'light' ? '#f2f4f9' : t === 'blacktie' ? '#050607' : '#040507');
}

export function profileView(root) {
  const p = state.profile, s = state.settings;
  const keep = () => { if (!save()) toast('Storage is full. Remove some journal screenshots.'); };
  const field = (label, el) => h('label', { class: 'field' }, h('span', {}, label), el);
  const face = h('div', { class: 'face profile-hero' }), picker = h('div', { class: 'piece-grid', role: 'radiogroup', 'aria-label': 'Chess piece avatar' });
  const wear = v => { const before = p.avatar; p.avatar = v; if (!save()) { p.avatar = before; toast('Storage is full. Remove some journal screenshots.'); } drawFace(); dispatchEvent(new Event('profile')); };
  const drawFace = () => {
    face.replaceChildren(avatar(104), h('div', { class: 'grow' }, h('strong', {}, p.name || 'Add your name'), h('p', { class: 'sub' }, p.bio || 'A line about how you want to trade'),
      h('div', { class: 'actions' }, h('button', { class: 'btn small', onclick: () => file.click() }, icon('camera', 15), 'Upload photo'), p.avatar ? h('button', { class: 'btn small', onclick: () => wear('') }, 'Use initials') : '')));
    picker.replaceChildren(...PIECES.map(([id, name]) => {
      const on = p.avatar === 'piece:' + id;
      return h('button', { type: 'button', class: `piece ${on ? 'on' : ''}`, role: 'radio', 'aria-checked': String(on), onclick: () => wear('piece:' + id) }, h('img', { src: pieceSrc(id), alt: '' }), h('span', {}, name));
    }));
  };
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async e => { const f = e.target.files[0]; if (!f) return; try { wear(await shrink(f, 320, .86, true)); } catch (err) { toast(err.message); } e.target.value = ''; } });
  const text = (k, label, max, hint) => field(label, h('input', { type: 'text', maxlength: max, value: p[k], placeholder: hint, onchange: e => { p[k] = e.target.value.trim(); keep(); drawFace(); dispatchEvent(new Event('profile')); } }));
  const num = (obj, k, label, step, min) => field(label, h('input', { type: 'number', inputmode: 'decimal', step, min, value: obj[k], onchange: e => { const v = parseFloat(e.target.value); if (v >= min) { obj[k] = v; keep(); } else e.target.value = obj[k]; } }));
  const set = (k, v) => { s[k] = v; keep(); applyTheme(); };

  const offText = h('p', {}), offBar = h('i'), offBtn = h('button', { class: 'btn small', onclick: () => off.download() }, 'Check again');
  const stop = off.watch(st => { offText.textContent = off.label(st); offBar.style.width = `${st.bytes ? Math.round(st.doneBytes / st.bytes * 100) : 0}%`; offBtn.disabled = st.state === 'downloading' || st.state === 'checking'; });

  const backup = async () => {
    let shots = {}; try { shots = await images.all(); } catch { toast('Screenshots could not be read and are not in the backup'); }
    const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify({ ...state, images: shots })], { type: 'application/json' })), download: `learn-to-trade-${today()}.json` }); document.body.append(a); a.click(); a.remove();
  };
  const restore = h('input', { type: 'file', accept: 'application/json', hidden: true, onchange: async e => {
    try {
      const d = JSON.parse(await e.target.files[0].text()); if (!d.settings || !Array.isArray(d.trades)) throw new Error('That is not a backup from this app');
      if (!confirm('Replace everything on this device with the backup?')) return;
      const shots = d.images || {}; delete d.images;
      if (!replaceState(d)) throw new Error('The backup is too large for this browser');
      for (const [id, v] of Object.entries(shots)) await images.put(id, v);
      applyTheme(); toast('Backup restored'); dispatchEvent(new Event('profile')); location.hash = '#/';
    } catch (err) { toast(err instanceof SyntaxError ? 'That is not a backup from this app' : err.message); } finally { e.target.value = ''; }
  } });

  const days = Object.values(state.days);
  drawFace();
  root.append(head('You'), face, file, h('h2', { class: 'section' }, 'Choose your piece'), picker,
    h('div', { class: 'ledger' }, [['Day streak', streak()], ['Skill reps', days.reduce((a, d) => a + d.drill, 0)], ['Charts traded', state.tradeDrills.length]].map(([k, v]) => h('div', {}, h('span', {}, k), h('strong', {}, String(v))))),
    text('name', 'Username', 30, 'What should we call you?'), text('bio', 'About your trading', 90, 'For example: patient, one setup, New York open'),
    field('Main market', h('select', { onchange: e => { p.market = e.target.value; keep(); } }, ['NQ', 'MNQ', 'ES', 'MES', 'GC', 'MGC'].map(m => h('option', { value: m, selected: m === p.market }, m)))),
    field('Main strategy', h('select', { onchange: e => { p.strategy = e.target.value; if (state.path?.key) state.path.key = p.strategy; keep(); } }, [['mslsd', 'MS-LSD'], ['m15', 'M15 Pro Trend'], ['orb', 'ORB'], ['dtr', 'DTR']].map(([v, l]) => h('option', { value: v, selected: v === p.strategy }, l)))),
    num(p, 'goal', 'Daily goal, practice reps', 1, 1),
    h('h2', { class: 'section' }, 'More'), h('div', { class: 'list' }, row('#/library', 'Course library', 'Playbooks, guides and research'), row('#/journal/practice', 'Practice record', 'Accuracy, mistakes and scorecards'), row('#/progress', 'Progress', 'Rank, waiting, calibration'), row('#/prop', 'Prop-firm mode', 'Persistent evaluation account'), row('#/selfcheck', 'Self-check', 'Version, data dates and bank counts')),
    h('h2', { class: 'section' }, 'Offline'), h('div', { class: 'card' }, offText, h('div', { class: 'bar' }, offBar), h('p', { class: 'sub' }, 'Lessons, animations, drills, replay, charts and documents all work with no connection once this is full. YouTube and Google Drive links still need one. On iPhone, add the app to your Home Screen so the copy is kept.'), offBtn),
    h('h2', { class: 'section' }, 'Appearance and charts'),
    seg([['dark', 'Dark'], ['light', 'Light'], ['blacktie', 'Black tie']], s.theme, v => set('theme', v)),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: s.askFirst !== false, onchange: e => set('askFirst', e.target.checked) }), h('span', {}, 'Ask "was that a good trade?" before showing the result')),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: s.costs !== false, onchange: e => set('costs', e.target.checked) }), h('span', {}, 'Count commissions and 1 tick of slippage in drills and replay')),
    field('Chart time', seg([['ET', 'New York'], ['CT', 'Chicago']], s.tz, v => set('tz', v))),
    field('Liquidity labels', seg([['conventional', 'BSL above highs'], ['flipped', 'BSL below lows']], s.bsl, v => set('bsl', v))),
    num(s, 'account', 'Practice account size ($)', 1000, 1000), num(s, 'riskPct', 'Maximum risk per trade (%)', .25, .05),
    h('h2', { class: 'section' }, 'Your data'), h('p', { class: 'sub' }, 'Everything is stored in this browser only. Download a backup to move devices or before clearing browser data.'),
    h('button', { class: 'btn wide', onclick: backup }, icon('download', 16), 'Download backup'), h('button', { class: 'btn wide', onclick: () => restore.click() }, 'Restore backup'), restore,
    h('button', { class: 'btn wide danger', onclick: async () => { if (confirm('Erase your profile, journal, progress and settings on this device?')) { replaceState({}); await images.clear().catch(() => {}); applyTheme(); dispatchEvent(new Event('profile')); toast('Everything erased'); location.hash = '#/'; } } }, 'Erase everything'),
    h('h2', { class: 'section' }, 'About the simulator'),
    h('p', { class: 'sub' }, 'Data: 1 minute NQ, ES and gold futures, Aug 2019 to 13 Nov 2026, unadjusted. Fills assume 1 tick of slippage and take the stop first when one candle touches both. Real fills can be worse, especially around news. Rule grades approximate judgment calls, and no strategy here is proven to make money. Education only, not financial advice.'));
  return stop;
}
