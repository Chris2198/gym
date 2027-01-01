// Phone version: the saved data lives on this phone, and a locked copy of it on our server. Same calls as the database of the claude.ai page, so app.js is shared.
{
const KEY = 'gym-data', all = () => JSON.parse(localStorage.getItem(KEY) || '{}'), subs = new Set(), fire = () => { const a = shown = all(); subs.forEach(f => f(a)); };
let shown; // what the app has in front of him
const put = a => { localStorage.setItem(KEY, JSON.stringify(a)); shown = a; setTimeout(fire); soon(); };
const records = () => { const { '~': _, ...r } = all(); return r; }; // without the notes of the automatic copy
const query = (p, W = [], O, L) => ({
  where: (f, o, v) => query(p, [...W, [f, v]], O, L), orderBy: (f, d) => query(p, W, [f, d], L), limit: n => query(p, W, O, n),
  onSnapshot(next) {
    const run = a => {
      let d = Object.entries(a).filter(([k]) => k.startsWith(p + '/')).map(([k, v]) => ({ id: k.slice(p.length + 1), data: () => v }));
      for (const [f, v] of W) d = d.filter(q => q.data()[f] >= v);
      if (O) d.sort((a, b) => (a.data()[O[0]] < b.data()[O[0]] ? -1 : 1) * (O[1] === 'desc' ? -1 : 1));
      if (p === 'logs') for (const q of d.slice(0, 20)) lines(pieces(a, 'logs/' + q.id), 'sets').forEach(([i], n) => { q.data().sets[n][ID] = i; }); // the newest: the sets that he may still correct
      next({ docs: L ? d.slice(0, L) : d, metadata: { fromCache: false } });
    };
    subs.add(run); setTimeout(() => run(all()));
  }
});
const lists = p => p.split('/').pop();
const db = { collection: p => { p = lists(p); return { ...query(p), doc: id => ({ async set(v) { save(p + '/' + id, v); }, async delete() { save(p + '/' + id); } }) }; } };

// ---------- The pieces of a record, each with the time of its last change ----------
// { path: [time, value] }, or [time] alone for what was taken out. '' is the record itself, «weight» a field of it, «sets/…» one line of a list, which also has its place in it: [time, value, place].
// Two copies of a record are joined piece by piece and the newer one stays, as if every change had been made on one phone, one after the other. So a lost answer, an older state of the phone or a second device
// cannot lose what he wrote or bring back what he changed. What nobody knows when it was written (the version before this one, time 0) is older than everything that has a time, and what only an old file has older still
const OLD = -1e15, ID = Symbol.for('set'), whole = /^state\/(alt|cook|training)$/, live = q => q?.length > 1, is = x => x && typeof x === 'object'; // whole: one thing, never joined from parts of two (which workout was the last, and which is next). ID: the name of a set, on the set that the app gets, so that it is known again when the app corrects it or writes it back
const str = v => JSON.stringify(v ?? null, (_, x) => is(x) && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x), eq = (x, y) => str(x) === str(y);
const table = (p, i) => Object.fromEntries(Object.entries(p).filter(([j, q]) => live(q) && j.startsWith(i + '/')).map(([j, q]) => [j.slice(i.length + 1), q[1]]));
const lines = (p, f) => Object.entries(p).filter(([i, q]) => q.length > 2 && i.startsWith(f + '/')).map(([i, q]) => [i, f === 'sets' ? table(p, i) : q[1], q[2]]).sort((a, b) => a[2] - b[2] || (a[0] < b[0] ? -1 : 1));
const next = p => Math.max(Date.now(), 1 + Math.max(...Object.values(p).map(q => q[0]))); // later than all that is known of it, also when the clock goes back
const join = (a, b) => { const p = { ...a }; for (const i in b) if (!(a[i]?.[0] > b[i][0])) p[i] = b[i]; return p; };
// The app wrote the whole record (v, null: it deleted it). What changed takes the time t, the rest keeps its own. now: he writes it at this moment, so a set that was not there is a new one
const write = (k, v, old, t, now) => {
  const p = { ...old }, left = new Set(Object.keys(p).filter(i => live(p[i]) && !/^sets\/.*\//.test(i))), lay = (i, ...q) => { if (q[0] === undefined) return; left.delete(i); if (!eq(p[i]?.slice(1), q)) p[i] = [t, ...q]; };
  if (!v) { // a day or an exercise goes when it is empty: only what he saw in it goes. Everything else goes as it is, and comes back whole if it is changed later elsewhere. The same for a set
    for (const i of left) if (/^logs/.test(k) ? i.startsWith('sets/') : /^state\/(ate|day)/.test(k) || !i) p[i] = [t];
    return p;
  }
  p[''] = [t, whole.test(k) ? v : 1]; left.delete('');
  if (!whole.test(k)) for (const [f, x] of Object.entries(v)) {
    if (!is(x)) lay(f, x);
    else if (!Array.isArray(x)) { lay(f, {}); for (const i in x) lay(f + '/' + i, x[i]); }
    else { // the app changes one line at a time: it is between the same beginning and the same end. As many sets as before: one of them was corrected
      lay(f, []); const was = lines(p, f), n = x.length, m = was.length, same = (y, q) => (!y[ID] || y[ID] === q[0]) && eq(y, q[1]); let a = 0, z = 0;
      while (a < n && a < m && same(x[a], was[a])) a++;
      while (z < n - a && z < m - a && same(x[n - 1 - z], was[m - 1 - z])) z++;
      const used = new Set([...was.slice(0, a), ...was.slice(m - z)].map(q => q[0])), end = was[m - z]?.[2], start = was[a - 1]?.[2] ?? (end ?? 1) - 2; for (const i of used) left.delete(i);
      x.slice(a, n - z).forEach((y, i, { length }) => {
        if (f === 'sets' && n === m) p[was[a + i][0]] = [t, {}, was[a + i][2]];
        // every set is its own, also when two are equal. A glass, an activity, a meal is the same one on every device: its name is what it says, and how many times
        // So is a set that the version before this one wrote, together with when its exercise began: of two states of the same day every set stays, once, and what was done on another device is not taken for the same
        let c = 0, name = f === 'sets' && n === m ? was[a + i][0] : y[ID]; while (!name || used.has(name)) name = f + '/' + (now && f === 'sets' ? Math.random().toString(36).slice(2, 10) : str(f === 'sets' ? { ...y, at: v.at } : y) + '#' + c++); used.add(name);
        lay(name, f === 'sets' ? {} : y, p[name]?.[2] ?? (typeof y === 'number' ? y : end === undefined ? Math.max(Math.abs(t) || v.at || 0, start + 1) + i : start + (end - start) * (i + 1) / (length + 1)));
        if (f === 'sets') for (const e in { ...table(p, name), ...y }) y[e] === undefined ? p[name + '/' + e] = [t] : lay(name + '/' + e, y[e]);
      });
    }
  }
  for (const i of left) p[i] = [t];
  return p;
};
// The record that its pieces make, or null
const view = (k, p) => {
  if (whole.test(k)) return p['']?.[1] ?? null;
  const r = {};
  for (const f of new Set(Object.keys(p).filter(i => i && live(p[i])).map(i => i.split('/')[0]))) { const x = p[f]?.[1], l = lines(p, f); r[f] = l.length || Array.isArray(x) ? l.map(q => q[1]) : live(p[f]) && !is(x) ? x : table(p, f); }
  return (/^logs/.test(k) ? r.sets?.length : /^state\/day/.test(k) ? r.acts?.length || r.note : /^state\/ate/.test(k) ? Object.keys(r).length : live(p[''])) ? r : null;
};
// What stands on the phone is always what counts: if it is not what its pieces make, he has just written it
const pieces = (a, k) => { const s = a['~'], p = s?.p[k] || {}, v = a[k] ?? null; return !s ? write(k, v, {}, 0) : eq(view(k, p), v) ? p : write(k, v, p, next(p)); };
// He writes on what he sees. The storage may have gone back to an older state with the app open, or another window of it may have written: what he changed is joined with what is there
const save = (k, v) => {
  const a = all(), s = a['~'] ||= fresh(a), here = pieces(a, k), saw = pieces(shown, k), p = join(here, eq(view(k, saw), v) ? saw : write(k, v, saw, Math.max(next(here), next(saw)), 1)), r = view(k, p);
  r ? a[k] = r : delete a[k]; s.p[k] = p; s.dirty[k] = 1; put(a);
};

// ---------- The automatic copy (owner 30/12): every change leaves by itself for our small server (server/worker.js), locked with a key that only the phone has ----------
const SERVER = 'https://gym-sync.chris2198.workers.dev/', CODE = 'gym-key', te = new TextEncoder(), random = n => crypto.getRandomValues(new Uint8Array(n));
const b64 = b => btoa(Array.from(new Uint8Array(b), x => String.fromCharCode(x)).join('')), unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const code = () => localStorage.getItem(CODE);
// '~' stands beside the records, in the same place of the phone, so that the two are never out of step. since: the last line of the server that this phone has seen, at: when it last reached the server,
// face and code: the ways back that were tried, lost: the server does not know it, open: he has just made the key and its place has to be opened, once (a server that was emptied then knows no phone, and each of them says that it stopped), p: the pieces of the records, dirty: the ones that the server does not have like this yet
const fresh = a => { const { '~': s, ...r } = a, mine = f => Object.fromEntries(Object.keys({ ...s?.p, ...r }).map(k => [k, f(k)])); return { since: 0, p: mine(k => pieces(a, k)), dirty: mine(() => 1) }; };
const waits = () => Object.keys(all()['~']?.dirty || {}).length;
// From one secret: the word that opens its place on the server, the key of the records, and the one that hides their names
async function keys(secret) {
  const raw = await crypto.subtle.importKey('raw', typeof secret === 'string' ? te.encode(secret) : secret, 'HKDF', false, ['deriveBits']), bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: te.encode('gym-sync') }, raw, 768);
  const aes = await crypto.subtle.importKey('raw', bits.slice(32, 64), 'AES-GCM', false, ['encrypt', 'decrypt']), mac = await crypto.subtle.importKey('raw', bits.slice(64), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return {
    token: b64(bits.slice(0, 32)), name: async k => b64(await crypto.subtle.sign('HMAC', mac, te.encode(k))),
    lock: async v => { const iv = random(12); return b64(iv) + b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, te.encode(JSON.stringify(v)))); },
    unlock: async s => JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(s.slice(0, 16)) }, aes, unb64(s.slice(16)))))
  };
}
async function post(m, of, to = '') { // of: the code that it is about. If the server does not know the one of this phone, the phone says so at once. keepalive: it arrives even if the app closes at once
  const body = JSON.stringify(m), r = await fetch(SERVER + to, { method: 'POST', body, keepalive: body.length < 5e4, signal: AbortSignal.timeout(20000) });
  if (r.status === 403) { if (of === code()) { trouble = 'unknown'; note({ lost: 1, open: 0 }); } throw new Error('unknown'); } if (!r.ok) throw new Error('server ' + r.status);
  return r.json();
}
// One message at a time: it takes what changed here and brings what changed elsewhere
// When it opens, what it knew holds until the server answers: it does not know this phone, or nothing has reached it for a day, or ever
let sending = null, again = false, timer, trouble = all()['~']?.lost ? 'unknown' : code() && !(Date.now() - all()['~']?.at < 864e5) ? 'wait' : '', pause = 500;
const soon = (ms = 0) => { clearTimeout(timer); timer = setTimeout(sync, ms); }, tell = () => cloud.onchange?.();
function sync() {
  clearTimeout(timer); if (!code()) return; if (sending) { again = true; return sending; }
  again = false;
  sending = talk(code()).then(() => { trouble = ''; pause = 500; knock().catch(() => {}); }, e => { trouble ||= 'wait'; return e; }).finally(() => { sending = null; tell(); if (trouble === 'wait') soon(pause = Math.min(pause * 2, 30000)); else if (!trouble && (again || waits())) sync(); });
  tell(); return sending;
}
// first: this phone enters a place that exists already. It only asks, and keeps the code if the server knows it. What it has of its own leaves with the next message
async function talk(secret, first) {
  const K = await keys(secret), a = all(), s = first || !a['~'] ? fresh(a) : a['~'], sent = first ? [] : Object.keys(s.dirty).map(k => [k, a[k] ?? null, pieces(a, k)]);
  const m = await post({ token: K.token, open: !first && !!s.open, since: s.since, put: await Promise.all(sent.map(async r => ({ id: await K.name(r[0]), body: await K.lock(r) }))) }, secret), got = await Promise.all(m.got.map(g => K.unlock(g.body)));
  // Nothing waits from here on: what changed during the message stays marked and leaves with the next one
  const now = all(); if (!first && (now['~']?.since || 0) !== s.since) { again = true; return; } // the phone lost its records in the meantime, or another window of the app got a newer answer: this one is old, ask again
  if (first) localStorage.setItem(CODE, secret);
  const mine = first || !now['~'] ? fresh(now) : now['~']; let news;
  // What the server has now: the lines that this phone had not seen, and the ones that this message wrote
  for (const [k, , p] of [...got, ...sent.filter(r => !got.some(g => g[0] === r[0]))]) {
    const was = pieces(now, k), r = join(was, p), v = view(k, r); if (!eq([r, v], [was, now[k]])) { news = true; v ? now[k] = v : delete now[k]; }
    mine.p[k] = r; if (eq(r, p)) delete mine.dirty[k]; else mine.dirty[k] = 1;
  }
  localStorage.setItem(KEY, JSON.stringify({ ...now, '~': { ...mine, since: m.rev, at: Date.now(), lost: 0, open: 0 } })); if (news) fire();
}
const note = v => { const a = all(); a['~'] = { ...a['~'] || fresh(a), ...v }; localStorage.setItem(KEY, JSON.stringify(a)); tell(); };
// Face ID (a passkey) gives the same secret every time. It opens a second place on the server, where the code of the first one waits
const face = async () => { const c = await navigator.credentials.get({ publicKey: { challenge: random(32), rpId: location.hostname, userVerification: 'required', extensions: { prf: { eval: { first: te.encode('gym-sync') } } } } }), p = c.getClientExtensionResults().prf?.results?.first; if (!p) throw new Error('no prf'); return keys(p); };
const enter = async (secret, how) => { while (sending) await sending.catch(() => 0); sending = talk(secret, true); tell(); try { await sending; } finally { sending = null; tell(); if (again) sync(); } trouble = ''; note({ [how]: 1 }); sync(); remind(); };
const cloud = {
  state: () => { const s = all()['~']; return { on: !!code(), sending: !!sending, trouble, wait: waits(), at: s?.at, face: s?.face, code: s?.code }; },
  async start() { // the code is kept before the first message: if the answer is lost, the next one enters the same place. If the server refuses the new one too, the one that was here comes back: it may know it again
    while (sending) await sending.catch(() => 0); const was = code(); let e = was && await sync(); if (was && !e) return; if (e && e.message !== 'unknown') throw e; // without an answer nothing changes: it still says that it stopped
    const a = all(); a['~'] = { ...fresh(a), lost: was ? 1 : 0, open: 1 }; localStorage.setItem(CODE, Array.from(random(25), b => '0123456789ABCDEFGHJKMNPQRSTVWXYZ'[b & 31]).join('')); if (!was) trouble = ''; put(a); e = await sync(); const no = e?.message === 'unknown';
    if (no && was) localStorage.setItem(CODE, was); else if (no) { localStorage.removeItem(CODE); note({ lost: 0 }); } remind(); if (e && (was || no)) throw e;
  },
  make: () => navigator.credentials.create({ publicKey: { challenge: random(32), rp: { id: location.hostname, name: 'Γυμναστική και διατροφή' }, user: { id: te.encode('gym'), name: 'Γυμναστική και διατροφή', displayName: 'Γυμναστική και διατροφή' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { residentKey: 'required', userVerification: 'required' }, extensions: { prf: {} } } }),
  async test() { // first of all the server has to know this phone: otherwise Face ID would keep the code of a place that is not there
    const F = await face(), e = await sync(), c = code(); if (e || !c) throw e || new Error('off');
    const { token: by } = await keys(c), { rev: since } = await post({ token: F.token, by, open: true, since: 0, put: [] }, c); await post({ token: F.token, since, put: [{ id: await F.name('code'), body: await F.lock(c) }] }, c); note({ face: 1 });
  },
  async back() { const F = await face(), { got: [c] } = await post({ token: F.token, since: 0, put: [] }); if (!c) throw new Error('unknown'); await enter(await F.unlock(c.body), 'face'); },
  // typed by hand: Greek letters that look the same, and the ones that are easy to mix up
  async type(s) { const c = s.toUpperCase().replace(/[ΑΒΕΖΗΚΜΝΡΤΧΥ]/g, c => 'ABEZHKMNPTXY'['ΑΒΕΖΗΚΜΝΡΤΧΥ'.indexOf(c)]).replace(/[OΟ]/g, '0').replace(/[ILΙ]/g, '1').replace(/[^0-9A-Z]/g, ''); if (c.length !== 25) throw new Error('unknown'); await enter(c, 'code'); },
  code: () => code().match(/.{5}/g).join('-'), kept: () => note({ code: 1 })
};
// If an older version of the app is ever put back for a while, what he writes in it has no pieces: it counts as written now, and it leaves too
const settle = a => { const s = a['~'], left = s ? [...new Set([...Object.keys(s.p), ...Object.keys(a)])].filter(k => k !== '~' && !eq(view(k, s.p[k] || {}), a[k])) : []; for (const k of left) { const p = s.p[k] || {}; s.p[k] = write(k, a[k], p, next(p), 1); s.dirty[k] = 1; } return left.length; };
{ const a = all(); if (settle(a)) localStorage.setItem(KEY, JSON.stringify(a)); shown = a; }
sync(); addEventListener('online', sync);
document.addEventListener('visibilitychange', () => { if (!document.hidden || waits()) sync(); }); // back in the app: what changed elsewhere. Leaving it: what has not left yet

// ---------- Reminders (owner 25/12): the server sends each one at its time, also with the app closed ----------
// The phone locks every one of them for itself (RFC 8291), so the server and Apple carry them and cannot read them
const BELL = 'gym-push', bell = () => JSON.parse(localStorage.getItem(BELL) || '{}'), ring = v => localStorage.setItem(BELL, JSON.stringify({ ...bell(), ...v })), P256 = { name: 'ECDH', namedCurve: 'P-256' }; // on, key: the server's, has: the reminders that it holds, rev: the last message to it
const glue = (...a) => new Uint8Array(a.flatMap(x => [...(typeof x === 'string' ? te.encode(x) : new Uint8Array(x))]));
const derive = async (secret, salt, info, n) => crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info: te.encode(info) }, await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']), n * 8);
async function seal(theirs, auth, text) {
  const me = await crypto.subtle.generateKey(P256, true, ['deriveBits']), mine = await crypto.subtle.exportKey('raw', me.publicKey), salt = random(16), both = await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, P256, false, []) }, me.privateKey, 256);
  const one = await crypto.subtle.importKey('raw', both, 'HKDF', false, ['deriveBits']), all = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: auth, info: glue('WebPush: info\0', theirs, mine) }, one, 256);
  const key = await crypto.subtle.importKey('raw', await derive(all, salt, 'Content-Encoding: aes128gcm\0', 16), 'AES-GCM', false, ['encrypt']), iv = await derive(all, salt, 'Content-Encoding: nonce\0', 12);
  return b64(glue(salt, [0, 0, 16, 0, 65], mine, await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, glue(text, [2]))));
}
let plan = [], last, trial = [], busy = null, more = false, late, wait = 1000, wrong = null, drawn, closing;
const subscribe = async () => { await knock(); return window.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bell().key }); };
const knock = async () => { if (!window.pushManager || bell().key) return; const { key } = await post({ token: (await keys(code())).token }, code(), 'push'); ring({ key }); told(); }; // before the button: after the tap there is no time to ask
const told = () => { const t = JSON.stringify(push.state()); if (t !== drawn) { drawn = t; push.onchange?.(); } }; // the screen is drawn again only for something it says: not under his finger, after every ✓
// What is written here and the address that Apple gave have to agree. He closed them and the app closed before that had finished: once more. The phone lost what it had written: he had them open. Until his records are back nobody knows what he did, so nothing comes, and with the records they open by themselves
const agree = async () => { if (bell().on && code()) return; const sub = await window.pushManager?.getSubscription(); if (!sub) return; if (bell().on === 0) return push.stop(); ring({ on: 1 }); if (!code()) await sub.unsubscribe(); };
async function remind() { // one message at a time, like the copy. What fails is tried again. Also when the code of the copy comes, changes or goes: the list is the same, and nobody else would send it
  clearTimeout(late); await agree().catch(() => {}); if (!bell().on || !code()) return told(); more = true; if (busy) return busy;
  busy = (async () => { while (more) { more = false; wrong = await schedule().catch(e => e); } busy = null; })(); await busy;
  if (wrong) late = setTimeout(remind, wait = Math.min(wait * 2, 6e4)); else wait = 1000; told();
}
async function schedule(items = [...plan, ...trial]) {
  // Closed in the settings of the iPhone, the address stays, and counts again the moment he opens them there. So the server hears what he does meanwhile too
  const sub = await window.pushManager.getSubscription() || Notification.permission === 'granted' && await subscribe(); if (!sub) return;
  const K = await keys(code()), theirs = sub.getKey('p256dh'), auth = sub.getKey('auth'), now = Date.now(), navigate = location.href.split('#')[0] + '#diatrofi';
  const all = await Promise.all(items.filter(q => q.at > now).map(async q => { const text = JSON.stringify({ web_push: 8030, notification: { title: q.title, body: q.body, tag: String(q.at), navigate } }); return { ...q, text, id: (await K.name([sub.endpoint, b64(theirs), q.at, text].join())).slice(0, 16) }; })), list = all.map(q => q.id);
  // The name of a reminder comes from all of it, and from the address: what changed has another name. The server answers which ones it has no text for
  const send = async need => { const rev = Math.max(Date.now(), (bell().rev || 0) + 1); ring({ rev }); return post({ token: K.token, to: sub.endpoint, rev, list, put: await Promise.all(all.filter(q => need.includes(q.id)).map(async q => [q.id, q.at, q.until, await seal(theirs, auth, q.text)])) }, code(), 'push'); };
  const has = bell().has || []; let r = await send(list.filter(i => !has.includes(i)));
  if (!r.miss) { ring({ rev: r.rev }); r = await send(list); } // the clock went back: to the server this message was an old one
  if (r.miss.length) r = await send(r.miss);
  if (!r.gone && r.key === bell().key) return ring({ has: list });
  await sub.unsubscribe(); ring({ key: r.key, has: [] }); more = true; // Apple does not know this address any more, or the server is another one: a new address
}
const push = {
  // denied: closed in the settings of the iPhone. It says so only to a page that has asked since it opened, the others hear «default», and then the button says it
  state() { const here = !!code(), may = window.Notification?.permission; return { can: !!window.pushManager, ready: here && !!bell().key, on: here && !!bell().on && may === 'granted', denied: may === 'denied', wrong: !!wrong }; },
  plan(list, back) { plan = list; if (!back) drawn = JSON.stringify(push.state()); const t = JSON.stringify(list); if (back || t !== last) { last = t; remind(); } }, // back: he came back to the app. The two are compared again: a ✓ that did not leave, another time zone, an address that Apple forgot
  async start() { const may = await Notification.requestPermission(); await closing?.catch(() => {}); ring({ on: 1 }); if (may !== 'granted') throw new DOMException('', 'NotAllowedError'); await remind(); }, // closing: he closed them a moment ago, and that has not finished yet. Not allowed: he wants them all the same, and they open by themselves when he allows them in the settings of the iPhone
  async test() { while (busy) await busy; trial = [{ at: Date.now() + 1e4, until: Date.now() + 6e5, title: 'Δοκιμή', body: 'Οι υπενθυμίσεις δουλεύουν.' }]; await remind(); if (wrong) throw wrong; },
  stop: () => closing ||= (async () => { ring({ on: 0 }); while (busy) await busy; await schedule([]).catch(() => {}); await (await window.pushManager.getSubscription())?.unsubscribe(); ring({ has: [] }); })().finally(() => { closing = null; }) // offline: Apple says to the server that the address is gone
};

window.claude = {
  cloud, push,
  use: async n => n === 'db' ? db : n === 'user' ? { id: async () => 'me' } : null,
  backup: {
    renew(idle) { newer && idle ? location.reload() : navigator.serviceWorker?.getRegistration().then(r => r?.update()).catch(() => {}); }, // he came back to the app
    file: () => new File([JSON.stringify({ app: KEY, data: records(), p: (a => Object.fromEntries(Object.keys(records()).map(k => [k, pieces(a, k)])))(all()) })], `gymnastiki-${new Date().toLocaleDateString('sv')}.json`, { type: 'application/json' }),
    count: () => Object.keys(records()).length,
    last: () => localStorage.getItem('gym-backup'), kept: () => localStorage.setItem('gym-backup', new Date().toLocaleDateString('sv')), // the day of the last copy, outside the data
    async restore(file) { // puts in what is missing here, also what he deleted here. Nothing newer is lost
      const b = JSON.parse(await file.text()), good = b.app === KEY && b.data && Object.entries(b.data).every(([k, v]) => /^(logs|measures|labs|state)\/[\w\-]+$/.test(k) && v && typeof v === 'object');
      if (!good) throw new Error('not a backup');
      const a = all(); a['~'] ||= fresh(a); let count = 0;
      for (const [k, v] of Object.entries(b.data)) {
        const old = pieces(a, k), p = { ...old }, own = b.p?.[k], known = own && eq(view(k, own), v), q = known ? own : write(k, v, {}, OLD);
        // of a list comes in what is not here, by its name or by what it says. The sets of a file with times are known by their names alone. Of a file without them: as many sets as it has more, the last ones
        const come = Object.keys(v).filter(f => Array.isArray(v[f])).flatMap(f => {
          const sets = f === 'sets', same = sets && known ? [] : lines(old, f).filter(x => !live(q[x[0]])).map(x => str(x[1])), n = sets && !known ? v[f].length - (a[k]?.[f]?.length || 0) : 1 / 0;
          const miss = lines(q, f).filter(([i, y]) => { const at = same.indexOf(str(y)); return !live(old[i]) && (at < 0 || !same.splice(at, 1)); }).map(x => x[0]); return n > 0 ? miss.slice(-n) : [];
        });
        for (const i in q) if (live(q[i]) && !(live(old[i]) && old[i][0] >= q[i][0])) {
          const line = /^sets\/[^/]+/.exec(i)?.[0] || i; if (q[line].length > 2 && !live(old[line]) && !come.includes(line)) continue;
          p[i] = old[i] && !live(old[i]) ? [next(old), ...q[i].slice(1)] : q[i];
        }
        const r = view(k, p); if (!eq(r, a[k])) count++; if (!eq(p, old)) { a['~'].p[k] = p; a['~'].dirty[k] = 1; r ? a[k] = r : delete a[k]; }
      }
      put(a); return count;
    }
  }
};
navigator.storage?.persist?.();
// A phone keeps the app open for days. A new version is fetched when he comes back to it, and shown the next time, if nothing is open and nothing runs
let newer = false;
if ('serviceWorker' in navigator) { let had = !!navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange', () => { newer = had; had = true; }); navigator.serviceWorker.register('sw.js'); }
}
