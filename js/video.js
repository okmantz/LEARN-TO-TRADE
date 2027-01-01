// Videos that play inside the app. Nothing is loaded from YouTube until you press play.
import { h, icon } from './ui.js';
import { VIDEOS } from './content.js';
import { sceneArt } from './art.js';

const art = Object.fromEntries(VIDEOS.map(([id, , scene]) => [id, scene || 'mslsd']));

export function videoCard(id, title) {
  const frame = h('div', { class: 'video-frame' });
  const play = () => {
    if (navigator.onLine === false) return note.replaceChildren('Videos need a connection. The animations work offline.');
    frame.replaceChildren(h('iframe', { src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1`, title, allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: 'true', referrerpolicy: 'strict-origin-when-cross-origin' }));
  };
  const note = h('small', {}, 'Video from YouTube. Needs a connection.');
  // a copy saved in the repository wins over YouTube: it loads with the app and plays with no connection
  fetch(`videos/${id}.mp4`, { method: 'HEAD' }).then(r => {
    if (!r.ok) return;
    frame.replaceChildren(h('video', { src: `videos/${id}.mp4`, controls: true, playsinline: true, preload: 'metadata', 'aria-label': title }));
    note.textContent = 'Saved in the app.';
  }, () => {});
  frame.append(h('button', { type: 'button', class: 'video-poster', 'aria-label': `Play video: ${title}`, onclick: play }, sceneArt(art[id]), h('span', { class: 'video-play' }, icon('play', 24))));
  return h('figure', { class: 'video' }, frame, h('figcaption', {}, h('strong', {}, title), note));
}

const FOR = {
  orb: ['lMpPVd1N11I', '6VaSD6_a4kw', '4bv5c2hwNjA'],
  m15: ['6VaSD6_a4kw', 'IvW0nmaHLrc', 'bs44RB2ZBeo'],
  mslsd: ['6VaSD6_a4kw', 'IvW0nmaHLrc', 'KkPUeRWPLXM', 'bs44RB2ZBeo'],
  dtr: ['6VaSD6_a4kw', 'bs44RB2ZBeo', '4bv5c2hwNjA'],
};
export const videosFor = key => FOR[key].map(id => videoCard(id, VIDEOS.find(v => v[0] === id)[1]));
