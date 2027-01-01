// The frame around every screen: the install button (bottom left) and the profile menu (top right).
import { h, $, icon, state, save, avatar, sheet, toast, streak } from './ui.js';
import { applyTheme } from './profile.js';

let prompt = null;
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

// Browsers that can install hand us a prompt; the others (Safari, Firefox) get the two steps in words.
async function install() {
  if (prompt) {
    const p = prompt; prompt = null; p.prompt();
    const { outcome } = await p.userChoice;
    if (outcome === 'accepted') toast('Installed. Open it from your home screen or app list.');
    return;
  }
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
  sheet('Install Learn to Trade', h('div', {}, h('ol', { class: 'steps-list' },
    (ios ? ['Open this page in Safari.', 'Tap the Share button.', 'Choose “Add to Home Screen”, then Add.']
      : ['Open your browser menu (or the install icon in the address bar).', 'Choose “Install app” or “Add to Home screen”.', 'On a Mac in Safari: File, then “Add to Dock”.']).map(x => h('li', {}, x))),
  h('p', { class: 'sub' }, 'The installed app opens full screen and works offline once its copy has downloaded.')));
}

function menu(button) {
  const open = $('#menu');
  if (open) { open.remove(); button.setAttribute('aria-expanded', 'false'); return; }
  const close = () => { $('#menu')?.remove(); button.setAttribute('aria-expanded', 'false'); removeEventListener('pointerdown', outside, true); removeEventListener('keydown', esc); removeEventListener('hashchange', close); };
  const outside = e => { if (!e.target.closest('#menu, .profile-btn')) close(); };
  const esc = e => { if (e.key === 'Escape') { close(); button.focus(); } };
  const link = (href, ic, label) => h('a', { href, role: 'menuitem', onclick: close }, icon(ic, 18), label);
  const theme = (v, label) => h('button', { class: state.settings.theme === v ? 'on' : '', 'aria-pressed': String(state.settings.theme === v), onclick: e => { state.settings.theme = v; save(); applyTheme(); [...e.currentTarget.parentNode.children].forEach(b => b.classList.toggle('on', b === e.currentTarget)); dispatchEvent(new Event('hashchange')); } }, label);
  const el = h('div', { id: 'menu', role: 'menu' },
    h('div', { class: 'menu-who' }, avatar(44), h('div', {}, h('strong', {}, state.profile.name || 'Trader'), h('span', {}, `${streak()} day streak`))),
    link('#/you', 'user', 'Profile and settings'), link('#/progress', 'chart', 'Progress and rank'), link('#/journal', 'journal', 'Journal'), link('#/prop', 'target', 'Prop-firm mode'), link('#/basics', 'learn', 'Beginners course'), link('#/dtrcourse', 'play', 'DTR Full Course'), link('#/library', 'book', 'Course library'), link('#/help', 'help', 'How to use the app'),
    h('div', { class: 'menu-theme' }, theme('dark', 'Dark'), theme('light', 'Light'), theme('blacktie', 'Black tie')),
    installed() ? '' : h('button', { class: 'menu-row', role: 'menuitem', onclick: () => { close(); install(); } }, icon('download', 18), 'Install app'));
  document.body.append(el);
  button.setAttribute('aria-expanded', 'true');
  addEventListener('pointerdown', outside, true); addEventListener('keydown', esc); addEventListener('hashchange', close);
}

export function shell() {
  const button = h('button', { class: 'profile-btn', 'aria-label': 'Profile options', 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: () => menu(button) });
  const fill = () => button.replaceChildren(avatar(36), h('span', { class: 'who' }, state.profile.name || 'Profile'), icon('next', 14));
  const dock = h('div', { id: 'dock' }, h('button', { class: 'install', 'aria-label': 'Install app', title: 'Install app', onclick: install }, icon('download', 17), h('span', {}, 'Install app')));
  dock.hidden = installed();
  fill(); document.body.append(button, dock);
  addEventListener('scroll', () => document.body.classList.toggle('scrolled', scrollY > 60), { passive: true });
  addEventListener('profile', fill);
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; dock.hidden = false; });
  addEventListener('appinstalled', () => { dock.hidden = true; prompt = null; });
}
