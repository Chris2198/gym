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
// a: what is here, b: the same record in the copy. What is here stays, what is missing comes in, and of two lists of sets the longer one stays
const join = (a, b) => Array.isArray(a) ? (b.length > a.length ? b : a) : a && typeof a === 'object' ? { ...a, ...Object.fromEntries(Object.entries(b).map(([k, v]) => [k, k in a ? (k === 'acts' || k === 'other' ? union(a[k], v) : join(a[k], v)) : v])) } : a;
// what was done on a day (acts) and what else was eaten (other): everything of both, and what both have stays as many times as one of them has it
const union = (a, b) => { const left = a.map(x => JSON.stringify(x)); return a.concat(b.filter(x => { const j = left.indexOf(JSON.stringify(x)); if (j < 0) return true; left.splice(j, 1); return false; })); };
const db = { collection: p => { p = lists(p); return { ...query(p), doc: id => ({ async set(v) { put({ ...all(), [p + '/' + id]: v }); }, async delete() { const a = all(); delete a[p + '/' + id]; put(a); } }) }; } };
window.claude = {
  use: async n => n === 'db' ? db : n === 'user' ? { id: async () => 'me' } : null,
  backup: {
    file: () => new File([JSON.stringify({ app: KEY, data: all() })], `gymnastiki-${new Date().toLocaleDateString('sv')}.json`, { type: 'application/json' }),
    count: () => Object.keys(all()).length,
    last: () => localStorage.getItem('gym-backup'), kept: () => localStorage.setItem('gym-backup', new Date().toLocaleDateString('sv')), // the day of the last copy, outside the data
    async restore(file) { // adds to what is here, nothing newer is lost
      const b = JSON.parse(await file.text()), good = b.app === KEY && b.data && Object.entries(b.data).every(([k, v]) => /^(logs|measures|labs|state)\/[\w\-]+$/.test(k) && v && typeof v === 'object');
      if (!good) throw new Error('not a backup');
      const here = all(), next = { ...here };
      for (const [k, v] of Object.entries(b.data)) next[k] = !here[k] ? v : /^state\/(alt|cook)$/.test(k) ? here[k] : join(here[k], v); // those two are only for today
      put(next); return Object.keys(next).filter(k => JSON.stringify(next[k]) !== JSON.stringify(here[k])).length;
    }
  }
};
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
}
