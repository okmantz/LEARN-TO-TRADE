// One page that says how to use the app.
import { h, head, row } from './ui.js';
export function helpView(root) {
  const step = (n, href, title, sub) => h('a', { class: 'level', href }, h('b', {}, String(n)), h('div', { class: 'grow' }, h('strong', {}, title), h('small', {}, sub)));
  root.append(head('How to use this app', 'Do these in order.', '#/'),
    step(1, '#/dtrcourse', 'Watch a course lesson', 'Video, key rules, then Now do it'),
    step(2, '#/coach/dtr/h4', 'Practice that step on a real chart', 'The coach asks one question at a time'),
    step(3, '#/dtrcourse/tools/gate', 'Before any trade, run Take or pass', 'Six gates, first No ends it'),
    step(4, '#/journal', 'Write it down', 'Did you follow every step?'),
    h('h2', { class: 'section' }, 'Find things'), h('div', { class: 'list' }, row('#/search', 'Search', 'Lessons, drills and words'), row('#/vocab', 'The words', 'Plain meanings'), row('#/library', 'Course library', 'Handbooks and guides'), row('#/you', 'Back up your progress', 'It lives only in this browser')));
}
