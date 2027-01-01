// The checklist that stays on screen while you practice. Items tied to a chart rule carry its id,
// so after the order your ticks are compared with what the chart really showed. Items without an id
// are the judgment calls a drill cannot measure (news, account risk).
import { h, icon, state, save } from './ui.js';

export const CHECKLISTS = {
  dtr: [
    ['Direction and location', [['macro', 'Macro stated and the trade agrees', 'Read news against expectations.'], [null, 'No major report in the last 1 to 2 hours or about to print', 'CPI, PCE, jobs, claims, ISM, Fed.'], ['h4', 'H4 phase read', 'Delivering, retracing or resuming.'], ['mid', 'Price left and came back to a big M30 body midpoint', '(open + close) ÷ 2. A close beyond the candle open removes it.']]],
    ['M3 execution', [['disp', 'M3 displacement away from the midpoint', 'Body to body.'], ['retrace', 'A completed candle shows the 0.50 holding', 'No trigger candle, no trade. A touch is not enough.'], ['close', 'Leg and trigger read on closed candles', 'Re-draw if the leg extends.'], ['valid', 'Leg origin not closed through', '']]],
    ['Risk and management', [['room', 'Stop past the confirmation candle, target at visible liquidity with room', 'Body by default, wick for a skinny rejection candle.'], [null, 'Halfway price calculated: (entry + target) ÷ 2', 'Stop moves to entry when price gets there.'], [null, 'Size checked against account risk', 'Use the size shown under the chart.']]],
  ],
  mslsd: [
    ['Bias', [['trend', '4H structure agrees, and no 15m change of character against it', 'A 15m close through its protected low cancels buys, through its protected high cancels sells.']]],
    ['Location', [['zone', 'Fresh, unmitigated 15m zone', 'Break of structure, gap left, first visit.'], ['sweep', 'Internal 5m liquidity swept and reclaimed', 'Wick through, close back. A close through is a break.']]],
    ['Trigger', [['choch', '1m CHoCH after the sweep', 'Sweep first, then the turn.'], ['tap', 'Back into the new 1m zone and reacting', 'A candle closes away from the zone.'], ['asia', 'Not in the Asian session', '']]],
    ['Risk', [['room', 'Previous 15m swing is at least 1R', 'Under 1:1: pass.'], [null, 'Stop beyond the 1m zone, size checked', '']]],
  ],
  m15: [
    ['Bias and time', [['trend', 'M15 trend is clear and agrees', ''], ['window', 'Inside 02:00 to 10:00 ET', ''], [null, 'No CPI, NFP or FOMC this session', 'Check a calendar. The drill cannot.']]],
    ['Area of interest', [['poi', 'A named session setup is in play', 'Asia, Frankfurt or London level run and reclaimed, or New York back at a London POI.']]],
    ['Trigger', [['trigger', '1m CHoCH or BOS with the M15', 'A close through structure.'], ['tap', 'Pullback into the 1m OB or FVG and reaction', '']]],
    ['Risk', [['room', 'A real level gives at least 1:1', '1:3 is the aim.'], [null, 'Stop beyond the entry swing, size checked', 'Half off halfway; breakeven after the swing breaks.']]],
  ],
  orb: [
    ['Before 9:45', [['trend', 'Yesterday\u2019s close vs its 20-day average gives my side', 'Above: longs only. Below: shorts only.'], [null, 'Full session, not a roll day or holiday', 'Short days were left out of the test.']]],
    ['At 9:45', [['range', '9:30 to 9:45 ET range is marked', 'High, low and width.'], ['color', 'The range candle color matches my side', 'Green to buy, red to sell.']]],
    ['Trigger', [['break', 'First 5m close outside is on my side, by 11:00', 'Wicks do not count.'], ['chase', 'Closed no more than half a range past the edge', '']]],
    ['Risk', [[null, 'Stop 1 tick beyond the far side of the range', ''], [null, 'Target 0.5R, then hands off until 16:00', 'One trade a day.']]],
  ],
  sweep: [
    ['Setup', [['level', 'An obvious, untouched level was run', ''], ['back', 'Closed back on the other side', ''], ['body', 'Rejecting close', ''], ['htf', 'Not against a clear 1H trend', '']]],
    ['Risk', [[null, 'Stop beyond the sweep wick, target 2R', '']]],
  ],
  fvg: [
    ['Setup', [['trend', '15m trend agrees', ''], ['zone', 'First return to a fresh fair value gap', ''], ['react', 'Gap held and a candle closed your way', '']]],
    ['Risk', [[null, 'Stop beyond the far side, target 2R', '']]],
  ],
  ob: [
    ['Setup', [['trend', '15m trend agrees', ''], ['zone', 'First return to a fresh order block', ''], ['react', 'Block held and a candle closed your way', '']]],
    ['Risk', [[null, 'Stop beyond the far side, target 2R', '']]],
  ],
};
const flat = key => CHECKLISTS[key].flatMap(g => g[1]);

// A collapsible panel. `ticks` is a Set of item indexes owned by the caller.
export function checklistPanel(key, ticks = new Set(), { onChange } = {}) {
  const total = flat(key).length;
  const count = h('span', { class: 'cl-count' }), bar = h('i');
  const body = h('div', { class: 'cl-body' });
  let n = 0;
  for (const [group, items] of CHECKLISTS[key]) {
    body.append(h('h4', {}, group));
    for (const [id, label, tip] of items) {
      const at = n++;
      body.append(h('label', { class: 'cl-item', 'data-rule': id || '' },
        h('input', { type: 'checkbox', checked: ticks.has(at), onchange: e => { e.target.checked ? ticks.add(at) : ticks.delete(at); paint(); onChange?.(ticks); } }),
        h('span', {}, h('b', {}, label), tip ? h('small', {}, tip) : '')));
    }
  }
  const el = h('details', { class: 'checklist', open: state.settings.clOpen ?? window.matchMedia('(min-width:900px)').matches },
    h('summary', {}, h('span', { class: 'cl-title' }, icon('check', 16), 'Checklist'), h('span', { class: 'cl-bar' }, bar), count), body);
  el.addEventListener('toggle', () => { state.settings.clOpen = el.open; save(); });
  function paint() { count.textContent = `${ticks.size}/${total}`; bar.style.width = `${ticks.size / total * 100}%`; el.classList.toggle('full', ticks.size === total); }
  paint();
  return {
    el, ticks,
    // tick an item from code (guided mode ticks as you confirm each rule)
    set(ruleId, on) { const at = flat(key).findIndex(x => x[0] === ruleId); if (at < 0) return; on ? ticks.add(at) : ticks.delete(at); body.querySelectorAll('input')[at].checked = on; paint(); },
    // compare the ticks with what the chart showed
    reveal(rules) {
      const truth = Object.fromEntries(rules.map(r => [r.id, r.pass]));
      [...body.querySelectorAll('.cl-item')].forEach((row, at) => {
        const id = row.dataset.rule; row.querySelector('input').disabled = true;
        if (!id || !(id in truth)) return;
        row.classList.add(truth[id] === ticks.has(at) ? 'right' : 'wrong', truth[id] ? 'met' : 'unmet');
      });
    },
    // chart rules ticked / not ticked, as booleans in the order of `rules`
    answers(rules) { const items = flat(key); return rules.map(r => { const at = items.findIndex(x => x[0] === r.id); return at < 0 ? r.pass : ticks.has(at); }); },
  };
}
