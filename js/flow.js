// The same four stages for every strategy, so it is always clear what comes next.
import { h } from './ui.js';
const STAGES = [['Learn', k => `#/learn/strategy/${k}/charts`], ['Guided', k => `#/guided/${k}`], ['Drill', k => `#/practice/strategy/${k}`], ['Replay', k => `#/replay/strategy/${k}`]];
export function flowRail(key, at = 0) {
  return h('nav', { class: 'flow-rail', 'aria-label': 'Practice stages' }, STAGES.map(([label, href], i) =>
    h('a', { href: href(key), class: i + 1 === at ? 'on' : '' }, h('b', {}, String(i + 1)), h('span', {}, label))));
}
