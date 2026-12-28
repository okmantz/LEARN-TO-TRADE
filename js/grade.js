// DTR grades. Every trade here already passes the full rule set; the grade counts five extra qualities
// that were all true of Owen's marked example (10 Nov 2026, NQ). Each is known when the order is placed.
// A grade is NOT a result: win rates per grade are measured and shown on the DTR rulebook screen.
export const TRAITS = [
  ['fresh', 'First trade from this zone', f => f.use === 0],
  ['recent', 'Zone candle is 36 hours old or less', f => f.ageH <= 36],
  ['strong', 'Zone body is at least 3x the M30 ATR', f => f.bodyAtr >= 3],
  ['room', 'Swing target pays at least 3R', f => f.rr >= 3],
  ['session', 'Filled 09:30 to 15:00 New York', (f, et) => et >= 570 && et < 900],
];
export const GRADES = ['A+', 'A', 'B+', 'B'];
// 5 of 5 = A+, 4 = A, 3 = B+, 2 or fewer = B
export function gradeOf(facts, et) {
  const met = TRAITS.filter(([, , test]) => test(facts, et)).map(([id]) => id);
  return { grade: met.length === 5 ? 'A+' : met.length === 4 ? 'A' : met.length === 3 ? 'B+' : 'B', met };
}
