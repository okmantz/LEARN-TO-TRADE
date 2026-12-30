// DTR grades. Every app trade already passes the full rule set; the grade counts five extra qualities.
// Each is known when the order is placed.
// A grade is NOT a result: win rates per grade are measured and shown on the DTR rulebook screen.
export const TRAITS = [
  ['fresh', 'First trade from this zone', f => f.use === 0],
  ['recent', 'Zone candle is 36 hours old or less', f => f.ageH <= 36],
  ['strong', 'Zone body is at least 4x the usual M30 body', f => f.bodyUsual >= 4],
  ['room', 'The nearest untaken M30 swing pays at least 2R', f => f.roomR >= 2],
  ['session', 'Filled 09:30 to 15:00 New York', (f, et) => et >= 570 && et < 900],
];
export const GRADES = ['A+', 'A', 'B+', 'B', 'C'];
// 5 of 5 = A+, 4 = A, 3 = B+, 2 = B, 1 or none = C. C is the floor: it means do not take it.
export function gradeOf(facts, et) {
  const met = TRAITS.filter(([, , test]) => test(facts, et)).map(([id]) => id);
  return { grade: met.length === 5 ? 'A+' : met.length === 4 ? 'A' : met.length === 3 ? 'B+' : met.length === 2 ? 'B' : 'C', met };
}
