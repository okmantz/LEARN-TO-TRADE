// The fewest drill moments each class may hold: 50 wherever the history can supply it. A full search of
// 2019 to 2026 found only 21 MS-LSD buys and 26 sells that meet every rule and then win, so its floor is 20.
export const FLOORS = { mslsd: { long: 20, short: 20 } };
export const floorFor = (key, cls) => FLOORS[key]?.[cls] ?? 50;
