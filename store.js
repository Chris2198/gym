// Phone version: the saved data lives only on this phone. Same calls as the database of the claude.ai page, so app.js is shared.
{
const KEY = 'gym-data', all = () => JSON.parse(localStorage.getItem(KEY) || '{}'), subs = new Set(), fire = () => subs.forEach(f => f());
const put = a => { localStorage.setItem(KEY, JSON.stringify(a)); setTimeout(fire); };
const query = (p, W = [], O, L) => ({
  where: (f, o, v) => query(p, [...W, [f, v]], O, L), orderBy: (f, d) => query(p, W, [f, d], L), limit: n => query(p, W, O, n),
  onSnapshot(next) {
    const run = () => {
      let d = Object.entries(all()).filter(([k]) => k.startsWith(p + '/')).map(([k, v]) => ({ id: k.slice(p.length + 1), data: () => v }));
      for (const [f, v] of W) d = d.filter(q => q.data()[f] >= v);
      if (O) d.sort((a, b) => (a.data()[O[0]] < b.data()[O[0]] ? -1 : 1) * (O[1] === 'desc' ? -1 : 1));
      next({ docs: L ? d.slice(0, L) : d, metadata: { fromCache: false } });
    };
    subs.add(run); setTimeout(run);
  }
});
const lists = p => p.split('/').pop();
const db = { collection: p => { p = lists(p); return { ...query(p), doc: id => ({ async set(v) { put({ ...all(), [p + '/' + id]: v }); }, async delete() { const a = all(); delete a[p + '/' + id]; put(a); } }) }; } };
window.claude = {
  use: async n => n === 'db' ? db : n === 'user' ? { id: async () => 'me' } : null,
  backup: {
    file: () => new File([JSON.stringify({ app: KEY, data: all() })], `gymnastiki-${new Date().toLocaleDateString('sv')}.json`, { type: 'application/json' }),
    count: () => Object.keys(all()).length,
    async restore(file) { // adds to what is here, nothing is deleted
      const b = JSON.parse(await file.text()), good = b.app === KEY && b.data && Object.entries(b.data).every(([k, v]) => /^(logs|measures|labs|state)\/[\w\-]+$/.test(k) && v && typeof v === 'object');
      if (!good) throw new Error('not a backup');
      put({ ...all(), ...b.data }); return Object.keys(b.data).length;
    }
  }
};
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
// The app stays open for days on a phone: redraw when it comes back on another day
let seen = new Date().toDateString();
document.addEventListener('visibilitychange', () => { const d = new Date().toDateString(); if (!document.hidden && d !== seen) { seen = d; fire(); } });
}
