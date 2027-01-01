// The private course pack and its videos live only in this browser (IndexedDB). Nothing here is
// uploaded, and none of it belongs in the repository.
const DB = 'ltt-course';
let db, packCache;
const open = () => (db ||= new Promise((ok, no) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('pack'); r.result.createObjectStore('videos'); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => { db = null; no(r.error); };
}));
const run = async (store, mode, fn) => {
  const d = await open();
  return new Promise((ok, no) => {
    const t = d.transaction(store, mode), req = fn(t.objectStore(store));
    t.oncomplete = () => ok(req?.result);
    t.onerror = t.onabort = () => no(t.error);
  });
};

// A pack is data from a file, so its shape is checked before anything is drawn from it.
export function checkPack(p) {
  const str = v => typeof v === 'string';
  return !!p && p.type === 'ltt-course' && Array.isArray(p.modules) && Array.isArray(p.lessons) && p.lessons.length > 0
    && p.modules.every(m => str(m.title) && Array.isArray(m.quiz) && m.quiz.every(q => Array.isArray(q) && q.length === 5 && q.every(str)))
    && p.lessons.every(l => str(l.id) && str(l.title) && str(l.summary) && str(l.file) && Array.isArray(l.rules) && l.rules.every(str));
}
// A copy of the app run from your own computer can keep the course beside it in course/ (never committed).
// Then there is nothing to pick: course/DTR-course-pack.json and course/videos/<name> are used directly.
export const localVideo = name => `course/videos/${encodeURIComponent(name)}`;
export const hasLocalVideo = name => fetch(localVideo(name), { method: 'HEAD' }).then(r => r.ok, () => false);
async function localPack() {
  try { const r = await fetch('course/DTR-course-pack.json'); const p = r.ok ? await r.json() : null; return checkPack(p) ? p : null; }
  catch { return null; }
}
export async function getPack() {
  if (packCache === undefined) packCache = (await run('pack', 'readonly', s => s.get('pack'))) || (await localPack());
  return packCache;
}
export async function putPack(p) { if (!checkPack(p)) throw new Error('not a course pack'); await run('pack', 'readwrite', s => s.put(p, 'pack')); packCache = p; }

export const videoNames = () => run('videos', 'readonly', s => s.getAllKeys());
export const getVideo = name => run('videos', 'readonly', s => s.get(name));
export const putVideo = (name, file) => run('videos', 'readwrite', s => s.put(file, name));
export async function removeAll() { await run('pack', 'readwrite', s => s.clear()); await run('videos', 'readwrite', s => s.clear()); packCache = null; }

// Match a picked file to the name the course expects, forgiving " (1)" copies and letter case.
export function matchName(picked, wanted) {
  const norm = n => n.toLowerCase().replace(/\s*\(\d+\)(?=\.\w+$)/, '');
  return wanted.find(w => norm(w) === norm(picked)) || null;
}
