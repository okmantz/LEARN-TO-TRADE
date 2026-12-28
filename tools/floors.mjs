// The fewest drill moments each class may hold: 50 wherever the history can supply it. MS-LSD is the
// rarest setup, so its floor is 20 (valid moments are kept win or lose; see tools/build.mjs).
export const FLOORS = { mslsd: { long: 20, short: 20 } };
export const floorFor = (key, cls) => FLOORS[key]?.[cls] ?? 50;
