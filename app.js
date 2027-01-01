{
// ---------- Helpers ----------
const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (v, d = 0) => Number(v).toLocaleString('el-GR', { maximumFractionDigits: d });
const fix = (v, d) => Number(v).toLocaleString('el-GR', { minimumFractionDigits: d, maximumFractionDigits: d });
const signed = (v, d = 1) => { const r = Math.round(v * 10 ** d) / 10 ** d; return (r > 0 ? '+' : r < 0 ? '−' : '') + nf(Math.abs(r), d); };
const parse = s => { const t = String(s).trim().replace(',', '.'); return t === '' ? null : /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN; };
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const day0 = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const addDays = (s, n) => { const d = day0(s); d.setDate(d.getDate() + n); return iso(d); };
const between = (a, b) => Math.round((day0(b) - day0(a)) / 864e5);
const mod = (a, n) => ((a % n) + n) % n;
const dmy = s => { const d = day0(s); return `${d.getDate()}/${d.getMonth() + 1}`; };
const dmyy = s => dmy(s) + '/' + s.slice(0, 4);
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(day0(s)) === s;
const today = () => iso(new Date());
const WD = ['Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο', 'Κυριακή'];
const WDacc = ['τη Δευτέρα', 'την Τρίτη', 'την Τετάρτη', 'την Πέμπτη', 'την Παρασκευή', 'το Σάββατο', 'την Κυριακή'];
const link = (t, u) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`;
const ios = (en, el) => /^el/i.test(navigator.language) ? el : en; // the names on the iPhone's own screens, in the language that the iPhone speaks
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const span = n => n < 14 ? `${n} ${n === 1 ? 'μέρα' : 'μέρες'}` : `${Math.round(n / 7)} εβδομάδες`;
const TICK = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>', GO = '<svg class="ic go" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
const seg = (name, now, list, label, on = ' on') => `<div class="seg${on}" role="group" aria-label="${label}">${list.map(([k, v]) => `<button type="button" data-${name}="${k}" aria-pressed="${k === now}">${esc(v)}</button>`).join('')}</div>`;
const stepper = (id, label, v, mode = 'decimal') => `<div class="num"><label for="${id}">${label}</label><div><button type="button" data-bump="${id}:-1" aria-label="${label}: λιγότερα">−</button><input id="${id}" inputmode="${mode}" autocomplete="off" placeholder="–" value="${esc(v)}"><button type="button" data-bump="${id}:1" aria-label="${label}: περισσότερα">+</button></div></div>`;

const front = () => sheet.open ? sheet : document.body; // an open sheet covers the page, so messages and clocks move into it
let toastTimer;
function toast(text, undo) {
  const t = $('#toast'); front().append(t); t.innerHTML = `<span>${esc(text)}</span>${undo ? '<button type="button">Αναίρεση</button>' : ''}`; t.hidden = false;
  if (undo) $('button', t).onclick = () => { t.hidden = true; undo(); };
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, undo ? 8000 : 3500);
}

// ---------- Saved data: the viewer's own private part of the page's database ----------
const S = { ready: false, logs: [], measures: [], labs: [], state: {} };
let col = null;
const offline = t => { const o = $('#offline'); o.textContent = t; o.hidden = !t; };
const byDate = v => v.filter(m => isDate(m.date)).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
async function connect() {
  const slow = setTimeout(() => offline('Τα αποθηκευμένα στοιχεία αργούν να έρθουν. Μπορείς να διαβάζεις κανονικά.'), 10000);
  const db = await window.claude?.use?.('db'), user = await window.claude?.use?.('user'), id = await user?.id?.();
  if (!db || !id) { clearTimeout(slow); offline('Δεν γίνεται αποθήκευση εδώ. Άνοιξε τη σελίδα στο claude.ai με τον λογαριασμό σου.'); return; }
  col = name => db.collection(`data/users/${id}/lists/${name}`);
  let left = 4;
  const sub = (name, q, put) => {
    let first = true;
    q.onSnapshot(s => {
      const c = cooking(); put(s.docs.map(d => ({ id: d.id, ...d.data() })));
      if (first && !s.metadata.fromCache) { first = false; if (!--left) { clearTimeout(slow); offline(''); S.ready = true; if (!location.hash && unfinished() && S.logs.some(l => l.date === today() && Date.now() - l.at < 72e5)) location.hash = 'programma'; } } // the app closed in the middle of a workout: back to it
      renderAll(); if (cooking() !== c && open?.[0] === 'cook') cook() ? sameCook() : closeSheet(); else if (cooking() !== c && open?.[0] === 'recipe') again();
    }, () => { clearTimeout(slow); offline('Χάθηκε η σύνδεση με τα αποθηκευμένα στοιχεία. Κλείσε και άνοιξε ξανά τη σελίδα.'); S.ready = false; });
  };
  const mine = (name, docs) => docs.filter(d => !busy[name + '/' + d.id]).concat((name === 'state' ? Object.values(S.state) : S[name]).filter(d => busy[name + '/' + d.id]));
  sub('logs', col('logs').where('date', '>=', addDays(today(), -400)).orderBy('date', 'desc').limit(1000), v => { S.logs = mine('logs', v); S.cut = v.length >= 1000 ? v.at(-1).date : null; }); // cut: the oldest day that came, when the limit left older ones out
  sub('measures', col('measures'), v => S.measures = byDate(mine('measures', v)));
  sub('labs', col('labs'), v => S.labs = byDate(mine('labs', v)));
  sub('state', col('state'), v => S.state = Object.fromEntries(mine('state', v).map(d => [d.id, d])));
}
// The screen changes at once and the database follows: two quick taps must not overwrite each other.
// busy: writes on their way. A snapshot taken before them must not bring the old value back
const busy = {};
function local(name, id, data) {
  const old = name === 'state' ? S.state[id] : S[name].find(q => q.id === id);
  if (name === 'state') data ? S.state[id] = { ...data, id } : delete S.state[id];
  else { const rest = S[name].filter(q => q.id !== id).concat(data ? { ...data, id } : []); S[name] = name === 'logs' ? rest : byDate(rest); }
  return old;
}
async function save(name, id, data) {
  if (!col || !S.ready) { toast('Δεν αποθηκεύτηκε: δεν υπάρχει σύνδεση ακόμη.'); return false; }
  const { id: _, ...body } = data || {}, old = local(name, id, data && body), k = name + '/' + id;
  busy[k] = (busy[k] || 0) + 1;
  try { data ? await col(name).doc(id).set(body) : await col(name).doc(id).delete(); return true; }
  catch (e) { local(name, id, old); renderAll(); toast(e?.code === 'quota_exceeded' ? 'Δεν αποθηκεύτηκε: γέμισε ο χώρος.' : 'Δεν αποθηκεύτηκε. Δοκίμασε ξανά.'); return false; }
  finally { busy[k]--; }
}

// ---------- Moving figures ----------
const anims = new Map();
const still = (id, t) => FIG.svg(id, t);
const live = id => calm ? `<div class="two">${still(id, 0)}${still(id, 1)}</div>` : `<div class="live" data-fig="${id}">${still(id, 0)}</div>`;
const alternates = { walk: 1 };
function frame(now) {
  for (const el of $$('.live')) {
    if (!el.offsetParent) continue;
    const c = 3400, p = ((now % c) / c), u = p < .12 ? 0 : p < .46 ? (p - .12) / .34 : p < .58 ? 1 : p < .96 ? 1 - (p - .58) / .38 : 0;
    const v = alternates[el.dataset.fig] ? (1 - Math.cos(now / 480)) / 2 : u * u * (3 - 2 * u);
    if (anims.get(el) !== v) { anims.set(el, v); el.firstElementChild.innerHTML = FIG.draw(el.dataset.fig, v); }
  }
  requestAnimationFrame(frame);
}
if (!calm) requestAnimationFrame(frame);

// ---------- Timers: the rest between sets and the pots on the stove ----------
let rest = null, ticking = null, audio = null, lock = null; const rung = new Set();
const bell = () => { try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch { /* no sound on this device */ } }; // a phone allows sound only after a tap
function ring() {
  if (!audio) return;
  for (const k of [0, .3, .6]) { const o = audio.createOscillator(), v = audio.createGain(), t = audio.currentTime + k; o.frequency.value = 880; v.gain.setValueAtTime(.4, t); v.gain.exponentialRampToValueAtTime(.001, t + .24); o.connect(v).connect(audio.destination); o.start(t); o.stop(t + .25); }
}
// The screen stays on while a rest runs or a recipe is open: a phone that locks cannot ring
function stayOn() {
  const want = !!rest || open?.[0] === 'cook';
  if (want && !document.hidden && !lock) { const mine = lock = navigator.wakeLock?.request('screen').then(l => { l.addEventListener('release', gone); return l; }, () => gone()), gone = () => { if (lock === mine) lock = null; }; }
  else if (!want && lock) { lock.then(l => l?.release()); lock = null; }
}
// A phone keeps the page open for days: on another day it shows that day, and a tap made for the old screen does not count
let opened = today();
function newDay() { if (opened === today()) return false; opened = today(); pickedDay = seen = day = shopSel = progMonth = foodMonth = null; calmExercise(); renderAll(); return true; }
document.addEventListener('visibilitychange', () => { stayOn(); tick(); if (!document.hidden) { audio?.resume(); not.clear(); for (const b of $$('.snap')) b.hidden ? b.remove() : b.firstChild.again = !b.firstChild.complete; newDay() || keep(() => foodView === 'shop' ? renderFood() : stock()); if (S.ready && F) push?.plan(ahead(), true); phone?.renew(!open && !rest && !cook() && !unfinished()); } });
const stove = () => cook()?.timers || [];
function tick() {
  const now = Date.now();
  if (rest && now > rest.end + 45000) endRest();
  for (const end of [rest?.end, ...stove().map(t => t.end)]) if (end <= now && !rung.has(end)) { rung.add(end); ring(); }
  for (const el of $$('[data-end]')) { const s = Math.ceil((el.dataset.end - now) / 1000), t = s > 0 ? clock(s) : el.dataset.done; if (el.textContent !== t) el.textContent = t; el.parentElement.classList.toggle('over', s <= 0); }
  if (!rest && !stove().length) { clearInterval(ticking); ticking = null; } else ticking ||= setInterval(tick, 200);
}
function startRest(ex, big = EX[ex].big) { bell(); rest = { end: Date.now() + (big ? 120 : 60) * 1000, ex, day: curDay() }; bar(); }
function endRest() { rest = null; bar(); }
function bar() { // at the foot of the open sheet, or above the tabs
  const box = $('#timer'), c = cook(), t = c?.timers.reduce((a, q) => !a || q.end < a.end ? q : a, null), dish = (t || c)?.r, to = rest && (comesNext(rest.ex, rest.day) || { ex: rest.ex, text: '' });
  front().append(box);
  box.innerHTML = open?.[0] === 'cook' ? '' : rest ? `<div class="rest"><button type="button" class="cd" data-ex="${to.ex}"><b data-end="${rest.end}" data-done="Πάμε"></b><span><i>Διάλειμμα</i><small>${esc(to.text)}</small></span></button><button type="button" data-rest="-15">−15″</button><button type="button" data-rest="15">+15″</button><button type="button" data-rest="0">Τέλος</button></div>`
    : c ? `<div class="rest"><button type="button" class="cd" data-dish="${dish}">${t ? `<b data-end="${t.end}" data-done="Έτοιμο"></b>` : ''}<span>${esc(short(dish))}<small>${t ? 'Βήμα ' + t.s : 'Μαγειρεύεις τώρα'}</small></span></button><button type="button" data-dish="${dish}">Άνοιξε</button></div>` : '';
  stayOn(); tick();
}

// ---------- Tab 1: programme ----------
let pickedDay = null, morning = 'floor', trainView = 'day';
const training = () => S.state.training || {};
const unfinished = () => { const l = S.logs.filter(q => q.date === today() && DAYS.some(d => d.id === q.day)).sort((a, b) => (b.at || 0) - (a.at || 0))[0], t = training().last; return l && !(t?.date === today() && t.day === l.day) && l.day; }; // the phone may reload the page in the middle of a workout
const curDay = () => DAYS.find(d => d.id === (seen?.day || pickedDay || unfinished() || training().next)) || DAYS[0];
const logsOf = ex => S.logs.filter(l => l.ex === ex && isDate(l.date) && Array.isArray(l.sets)).sort((a, b) => a.date < b.date ? 1 : -1);
const lastBefore = (ex, date) => logsOf(ex).find(l => l.date < date);
const nowLog = ex => S.logs.find(l => l.id === today() + '_' + ex), nowSets = ex => nowLog(ex)?.sets || [];
const setsText = (l, ex) => {
  const u = EX[ex].unit === 's' ? '″' : '', kg = [...new Set(l.sets.map(s => s.kg ?? null))];
  return kg.length === 1 ? `${kg[0] == null ? '' : nf(kg[0], 2) + ' kg × '}${l.sets.map(s => nf(s.reps) + u).join(', ')}` : l.sets.map(s => `${s.kg == null ? '' : nf(s.kg, 2) + ' × '}${nf(s.reps)}${u}`).join(', ');
};
const totalOf = (ex, l) => { // what a day adds up to, with the kilos of most of its sets
  const n = {}; for (const s of l.sets) n[s.kg ?? 0] = (n[s.kg ?? 0] || 0) + 1; const kg = +Object.keys(n).sort((a, b) => n[b] - n[a] || b - a)[0], L = l.sets.filter(s => (s.kg ?? 0) === kg); return { date: l.date, kg, sets: L.length, n: L.reduce((a, s) => a + s.reps, 0) };
};
function compared(ex, name) { // the sets of today are done: beside the last time
  const now = nowLog(ex), was = lastBefore(ex, today()); if (!now?.sets.length || !was?.sets.length) return ''; const e = EX[ex], a = totalOf(ex, now), b = totalOf(ex, was), kg = q => e.body ? '' : ` με ${nf(q.kg, 2)} kg`, sets = q => a.sets === b.sets ? '' : ` σε ${q.sets} σετ`;
  return `<p class="hint">${name ? `<b>${esc(e.name)}:</b> σήμερα` : 'Σήμερα'} ${nf(a.n)} ${e.unit === 's' ? 'δευτερόλεπτα' : a.n === 1 ? 'επανάληψη' : 'επαναλήψεις'}${kg(a)}${sets(a)}. Στις ${dmy(b.date)} ήταν ${nf(b.n)}${a.kg === b.kg ? '' : kg(b)}${sets(b)}.</p>`;
}
function progView(ex) { // one column for each of the last 8 times, as high as what it adds up to. The times with the same kilos stand together, those of the last time at the end
  const n = planOf(ex)?.[1], L = logsOf(ex).filter(l => l.sets.length && (l.date < today() || l.sets.length >= n)).slice(0, 8).reverse().map(l => totalOf(ex, l)), top = Math.max(...L.map(q => q.n)), G = new Map(); if (L.length < 2) return '';
  for (const q of L) { const g = G.get(q.kg) || []; G.delete(q.kg); G.set(q.kg, [...g, q]); }
  return `<figure class="progress"><figcaption>${EX[ex].unit === 's' ? 'Δευτερόλεπτα' : 'Επαναλήψεις'} κάθε φοράς${EX[ex].body ? '' : ', και από κάτω τα κιλά'}</figcaption><div>${[...G.values()].slice(-5).map(g => `<div><p>${g.map(q => `<b style="--h:${(q.n / top).toFixed(3)}">${nf(q.n)}</b>`).join('')}</p>${EX[ex].body ? '' : `<span>${nf(g[0].kg, 2)} kg</span>`}</div>`).join('')}</div></figure>`; // five weights: as many as a small phone holds
}
// The day's list with today's changes. slot: the exercise of the programme, x: what is done in its place
let seen = null; // the workout, and today's other exercises, as he saw them when he began to write in the open one. What comes from elsewhere waits until he closes it
const swapsNow = () => seen?.swaps || (S.state.alt?.date === today() ? S.state.alt.swaps : {});
const listOf = d => { const sw = swapsNow(); return d.list.map(x => { const q = (ALT[x[0]] || []).find(q => q[0] === sw[d.id + ':' + x[0]]); return { slot: x[0], x: q ? q[1] ? q : [q[0], x[1], x[2], x[3]] : x }; }); };
const nextOf = (ex, d = curDay()) => { const L = listOf(d), at = L.findIndex(q => q.x[0] === ex); return [...L.slice(at + 1), ...L.slice(0, at)].find(q => nowSets(q.x[0]).length < q.x[1])?.x[0]; }; // the next exercise with sets left
const mate = (ex, d) => { const L = listOf(d), i = L.findIndex(q => q.x[0] === ex), j = d.list[i]?.[4]?.pair ? i + 1 : d.list[i - 1]?.[4]?.pair ? i - 1 : -1; return L[j] && { ex: L[j].x[0], n: L[j].x[1], second: j < i }; }; // a super set: pair: 1 on the first of two, and it stays when another exercise takes a place
const both = ex => { const m = mate(ex, curDay()); return !m || nowSets(m.ex).length < m.n ? [ex] : m.second ? [m.ex, ex] : [ex, m.ex]; }; // of a super set that is done, the two together: the first one was left behind at once
const comesNext = (ex, d) => { const n = listOf(d).find(q => q.x[0] === ex)?.x[1], k = nowSets(ex).length, to = k < n ? ex : nextOf(ex, d); return to && { ex: to, text: (k < n ? `σετ ${k + 1} από ${n}, ` : '') + EX[to].name }; }; // after the rest: the same exercise, or the next one with sets left
const others = (d, slot) => (ALT[slot] || []).filter(q => !listOf(d).some(z => z.x[0] === q[0]));
const planOf = ex => { for (const d of [curDay(), ...DAYS]) { const q = listOf(d).find(q => q.x[0] === ex); if (q) return q.x; } };
const planText = ([ex, sets, lo, hi, o = {}]) => `${sets} × ${lo === hi ? lo : lo + '–' + hi}${EX[ex].unit === 's' ? '″' : ''}${o.side ? ' ' + o.side : ''}`;
const sz = ex => ` (${EX[ex].big ? 'Μεγ.' : 'Μικ.'})`; // big or small, as the rest: 2 or 1 minute
const barbell = ['bench', 'squat', 'thrust'];
const away = l => l ? between(l.date, today()) : 0; // the days since then
const topped = (ex, l) => { const p = planOf(ex); return !!p && !!l && away(l) <= 21 && !EX[ex].body && l.sets.every(s => s.reps >= p[3]) && l.sets.filter(s => (s.kg ?? 0) >= totalOf(ex, l).kg).length >= p[1]; }; // a set with fewer kilos does not count as one of them
function rise(ex, l) { // every set of the last time reached the top. The bar goes up a little every time, the rest as much as the weights of the gym do: more than a tenth at once is too much, unless he has done 2 more in every set
  const p = planOf(ex), { kg } = totalOf(ex, l); if (barbell.includes(ex)) return 'σήμερα +2,5 kg.'; if (!kg) return 'βάλε το επόμενο βάρος.';
  return l.sets.every(s => s.reps >= p[3] + 2) ? `βάλε το επόμενο βάρος. Αν δεν βγαίνουν ούτε ${p[2]} επαναλήψεις, γύρνα στα ${nf(kg, 2)} kg.` : `βάλε το επόμενο βάρος, αν είναι ως ${nf(Math.floor(kg * 11) / 10, 1)} kg. Αν είναι πιο βαρύ, κάνε πρώτα 2 επαναλήψεις παραπάνω σε κάθε σετ.`;
}
function nextStep(ex) {
  const l = logsOf(ex)[0]; if (!topped(ex, l)) return null;
  const { kg } = totalOf(ex, l);
  return `${l.date === today() ? 'επόμενη φορά' : 'σήμερα'} ${barbell.includes(ex) && kg ? nf(kg + 2.5, 2) + ' kg' : 'ένα βήμα πάνω'}`;
}
const doneOf = d => { const L = listOf(d), n = L.reduce((a, q) => a + q.x[1], 0), k = L.reduce((a, q) => a + (nowLog(q.x[0])?.day === d.id ? Math.min(q.x[1], nowSets(q.x[0]).length) : 0), 0); return { n, k }; };
function exRow({ slot, x }, duo) {
  const [ex, n, , , o = {}] = x, e = EX[ex], k = nowSets(ex).length, last = logsOf(ex)[0], up = nextStep(ex);
  return `<li${duo ? ` class="${duo}"` : ''}><button type="button" class="ex" data-ex="${ex}"><span class="thumb">${still(ex, .85)}</span><span class="t"><b>${esc(e.name)}${sz(ex)}</b><span class="plan">${planText(x)}${o.kg && !last ? `, ξεκίνα με ${nf(o.kg, 1)} kg${e.hand ? ' σε κάθε χέρι' : ''}` : ''}${up ? `, <span class="up">${esc(up)}</span>` : ''}</span>${slot !== ex ? `<span class="last">Αντί για: ${esc(EX[slot].name)}</span>` : ''}${last ? `<span class="last">${last.date === today() ? 'Σήμερα' : 'Στις ' + dmy(last.date)}: ${esc(setsText(last, ex))}</span>` : ''}</span><span class="prog" role="img" aria-label="${k} από ${n} σετ">${k >= n ? `<i class="ok">${TICK}</i>` : Array.from({ length: n }, (_, i) => `<i${i < k ? ' class="y"' : ''}></i>`).join('')}</span></button></li>`;
}
function dayView(d) {
  const duo = d.list.map((x, i) => x[4]?.pair ? 'duo1' : d.list[i - 1]?.[4]?.pair ? 'duo2' : ''); // one frame around the two of a pair: duo1 the first, duo2 the second
  const t = training().last, L = listOf(d), more = S.logs.filter(l => l.date === today() && l.day === d.id && EX[l.ex] && !L.some(q => q.x[0] === l.ex)); // done before another exercise took its place
  return `<section class="wrap"><ul class="group exs">${L.map((q, i) => exRow(q, duo[i])).join('')}</ul>${more.map(l => `<p class="small">Έκανες και: ${esc(EX[l.ex].name)}, ${esc(setsText(l, l.ex))}.</p>`).join('')}
  <div class="dayend"><button type="button" class="main wide" data-finish>Τελείωσα την ${esc(d.name)}</button>
  <button type="button" class="warn" data-train="rules" data-to="stop"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 2h8l6 6v8l-6 6H8l-6-6V8z"/></svg><span><b>Πότε σταματάς</b>Αν μουδιάσει ή πονέσει το πόδι. Δες και πότε καλείς 112.</span>${GO}</button></div>
  ${t && isDate(t.date) ? `<p class="small mid">Τελευταία προπόνηση: ${esc(DAYS.find(q => q.id === t.day)?.name)}, ${dmyy(t.date)}.</p>` : ''}</section>`;
}
function workView() {
  const m = MORNING[morning], on = actsOn(today()).some(a => a.k === 'work');
  return `<section class="wrap">${seg('morning', morning, Object.entries(MORNING).map(([k, v]) => [k, v.name]), 'Εκδοχή', '')}
  <p>${esc(m.rounds)}. 3 πρωινά την εβδομάδα τις πρώτες 2 εβδομάδες, μετά 4 με 5. Όταν γίνει εύκολο, κράτημα 8″ και μετά τρίτος γύρος.</p>
  <ul class="tiles">${m.list.map(([ex, t]) => `<li><button type="button" class="tile" data-ex="${ex}" data-info="1">${still(ex, .9)}<b>${esc(EX[ex].name)}</b><span>${esc(t)}</span></button></li>`).join('')}</ul>
  <button type="button" class="main wide done" data-workdone aria-pressed="${on}">${on ? TICK : ''}Έγινε σήμερα</button></section>`;
}
const rulesView = () => `<section class="wrap cols three"><div><h2>Η εβδομάδα</h2><ol class="week"><li>Πάνω 1</li><li>Κάτω 1</li><li class="rest">Ξεκούραση</li><li>Πάνω 2</li><li>Κάτω 2</li></ol><p>Αν προλάβεις μόνο 3 μέρες, την επόμενη εβδομάδα συνεχίζεις από εκεί που έμεινες.</p>
  <h3>Αερόβιο</h3><p>3 φορές την εβδομάδα 30–35 λεπτά και 1 φορά 45 λεπτά περπάτημα, σε ρυθμό όπου μπορείς να μιλάς αλλά όχι να τραγουδάς.</p><button type="button" class="btn" data-ex="walk" data-info="1">Πώς γίνεται το γρήγορο περπάτημα</button></div>
  <div><h2>Κανόνες</h2><ul class="group rules"><li><b>Ζέσταμα:</b> 5 λεπτά και 2 ελαφριά σετ στην πρώτη άσκηση.</li><li><b>Πόσο βαριά:</b> σταματάς όταν νιώθεις ότι βγαίνουν άλλες 2 επαναλήψεις.</li><li><b>Διάλειμμα:</b> 2 λεπτά στις μεγάλες ασκήσεις, 1 στις μικρές. Ξεκινά μόνο του όταν πατάς «Έγινε». Με το κινητό στο αθόρυβο το βλέπεις στην οθόνη, δεν χτυπά. Στα ζευγάρια (super set) η εφαρμογή σε πηγαίνει μόνη της στη 2η άσκηση, και το διάλειμμα ξεκινά μετά τη 2η: 2 λεπτά αν η μία από τις δύο είναι μεγάλη.</li><li><b>Πρόοδος:</b> όταν βγάλεις το πάνω όριο σε όλα τα σετ, βάλε +2,5 kg στην μπάρα, ή το επόμενο βάρος στους αλτήρες και στα μηχανήματα. Αν εκείνο είναι πάνω από 10% πιο βαρύ, κάνε πρώτα 2 επαναλήψεις παραπάνω σε κάθε σετ.</li><li><b>Μέση:</b> την κρατάς ίσια. Όχι plank (να κρατιέσαι σαν σανίδα στους αγκώνες) και όχι διάταση προς τις μύτες των ποδιών.</li><li><b>Αναπνοή:</b> βγάζεις αέρα στη δύσκολη φάση, δεν την κρατάς.</li><li><b>Όριο:</b> όχι δοκιμή στο μέγιστο βάρος.</li></ul></div>
  <div class="stop" id="stop"><h2>Πότε σταματάς</h2><p>Σταμάτα την άσκηση αν <b>μουδιάσει ή πονέσει το πόδι</b>, και συνέχισε με τις υπόλοιπες μόνο αν περάσει αμέσως. Αν ξανασυμβεί, πήγαινε στον γιατρό σου πριν ανεβάσεις τα κιλά.</p><p><b>Κάλεσε αμέσως 112 ή 199</b> αν έχεις μούδιασμα γύρω από τα γεννητικά όργανα ή τον πρωκτό, δυσκολία να ελέγξεις ούρα ή κόπρανα, μούδιασμα ή αδυναμία που χειροτερεύει και στα δύο πόδια, πόνο στο στήθος ή λιποθυμία στην άσκηση.</p></div></section>`;
function renderTrain() {
  const d = curDay(), next = training().next || DAYS[0].id;
  $('#programma').innerHTML = `<header class="band"><div class="wrap">${seg('train', trainView, [['day', 'Προπόνηση'], ['work', 'Δουλειά'], ['rules', 'Οδηγίες'], ['arxeio', 'Αρχείο']], 'Μέρος του προγράμματος')}
${trainView === 'day' ? `<div class="hero"><div><h1>${esc(d.name)}</h1><p class="lead">${esc(d.focus)}.${d.id === next ? '' : ' Επόμενη στη σειρά: ' + esc(DAYS.find(q => q.id === next).name) + '.'}</p>
  <div class="plates" role="group" aria-label="Διάλεξε προπόνηση">${DAYS.map(q => { const { n, k } = doneOf(q); return `<button type="button" class="pl ${q.id}" data-day="${q.id}" aria-pressed="${q.id === d.id}"${k ? ` aria-label="${esc(q.name)}, ${k} από ${n} σετ"` : ''} style="--f:${k / n}"><i>${k >= n ? TICK : ''}</i><span>${esc(q.name)}</span></button>`; }).join('')}</div></div>
  <div class="pic">${live(listOf(d)[0].x[0])}</div></div>` : trainView === 'work' ? '<h1>Το πρωί στη δουλειά</h1><p class="lead">Κορμός και ισορροπία, χωρίς βάρη.</p>' : trainView === 'arxeio' ? `<h1>Αρχείο</h1><p class="lead">${progWeek(gymLogs())}</p>` : '<h1>Οδηγίες</h1><p class="lead">Πόσο συχνά, πόσο βαριά και πότε σταματάς.</p>'}</div></header>${{ day: dayView, work: workView, rules: rulesView, arxeio: archView }[trainView](d)}`;
}

// ---------- An open exercise: first the sets, then how it is done ----------
const ID = Symbol.for('set'); // the name that the phone version gives to every set (phone/store.js)
let edit = null, held = null, draft = null, extra = false, panel = null; // the set being corrected: its place and its name, numbers typed but not saved, one more set, 'alt' or 'note'
const calmExercise = () => { edit = draft = panel = null; extra = false; };
function suggest(ex, i) { // the numbers that wait in the boxes: the last time's, and today's own changes carried on. When the last time reached the top, every set starts from the kilos of that day, as the list writes them
  const p = planOf(ex), now = nowSets(ex), prev = lastBefore(ex, today()), L = prev?.sets || [], at = k => L[Math.min(k, L.length - 1)], top = topped(ex, prev), up = top && barbell.includes(ex);
  if (i) return { kg: Math.max(0, now[i - 1].kg + (L.length && !top ? at(i).kg - at(i - 1).kg : 0)), reps: up || !L.length ? now[i - 1].reps : at(i).reps };
  return L.length ? { kg: (top ? totalOf(ex, prev).kg : L[0].kg) + (up ? 2.5 : 0), reps: up ? p[2] : L[0].reps } : { kg: p[4]?.kg, reps: p[2] };
}
function logView(ex) {
  const e = EX[ex], d = curDay(), L = listOf(d), at = L.findIndex(q => q.x[0] === ex), { slot, x: p } = L[at], n = p[1], sets = nowSets(ex), prev = lastBefore(ex, today()), u = e.unit === 's' ? '″' : '';
  const cur = edit ?? (sets.length < n || extra || draft ? sets.length : null), txt = s => (s.kg == null ? '' : nf(s.kg, 2) + '\u00a0×\u00a0') + nf(s.reps) + u, val = v => typeof v === 'string' ? v : Number.isFinite(v) ? nf(v, 2) : '';
  const note = S.state.notes?.text?.[ex] || '', opts = others(d, slot);
  const card = i => {
    const v = { ...(edit === null ? suggest(ex, i) : sets[i]), ...draft }, was = prev?.sets[i];
    return `<form class="card" id="logForm" novalidate><p class="nowt"><b>${edit === null ? `Σετ ${i + 1} από ${Math.max(n, i + 1)}` : `Διόρθωση στο σετ ${i + 1}`}</b><span>${was ? 'Τελευταία φορά ' + txt(was) : prev ? '' : 'Πρώτη φορά'}</span></p>
${edit === null && !i && prev && !e.body && away(prev) > 21 ? `<p class="hint">Έχεις ${away(prev)} μέρες να την κάνεις. Κάνε πρώτα ένα σετ με λιγότερα κιλά, και μην το γράψεις.</p>` : ''}${edit === null && !i && topped(ex, prev) ? `<p class="up">Έβγαλες το πάνω όριο: ${rise(ex, prev)}</p>` : ''}<div class="nums">${e.body ? '' : stepper('kg', e.hand ? 'Κιλά ανά χέρι' : 'Κιλά', val(v.kg))}${stepper('rep', u ? 'Δευτερόλεπτα' : 'Επαναλήψεις', val(v.reps), 'numeric')}</div>
<p class="err" id="logErr" role="alert"></p><button class="main wide" id="ok">${edit === null ? TICK + 'Έγινε' : 'Αποθήκευση'}</button>${edit === null ? '' : '<div class="acts"><button type="button" class="text" data-setdel>Σβήσε το σετ</button><button type="button" class="text" data-setedit="">Άκυρο</button></div>'}</form>`;
  };
  const rows = Array.from({ length: Math.max(sets.length, cur === null ? 0 : cur + 1) }, (_, i) => i === cur ? card(i) : `<button type="button" class="did" data-setedit="${i}" aria-label="Σετ ${i + 1}: ${sets[i].kg == null ? '' : nf(sets[i].kg, 2) + ' κιλά, '}${nf(sets[i].reps)} ${u ? 'δευτερόλεπτα' : 'επαναλήψεις'}. Πάτησε για διόρθωση."><span>${i + 1}</span><b>${sets[i].kg == null ? '' : nf(sets[i].kg, 2) + ' kg × '}${nf(sets[i].reps)}${u}</b><small>${prev?.sets[i] ? 'τελευταία φορά ' + txt(prev.sets[i]) : ''}</small>${TICK}</button>`).join('');
  const after = nextOf(ex), alt = (q, back) => `<button type="button" class="ex" data-alt="${slot}:${q[0]}"><span class="thumb">${still(q[0], .85)}</span><span class="t"><b>${esc(EX[q[0]].name)}${sz(q[0])}</b><span class="plan">${planText(q)}</span><span class="last">${back ? 'Η άσκηση του προγράμματος' : esc(EX[q[0]].muscles)}</span></span>${GO}</button>`;
  return `<div class="chips"><button type="button" data-how>Πώς γίνεται</button>${opts.length || slot !== ex ? `<button type="button" data-panel="alt" aria-expanded="${panel === 'alt'}">Άλλη άσκηση</button>` : ''}${note ? '' : `<button type="button" data-panel="note" aria-expanded="${panel === 'note'}">Σημείωση</button>`}</div>
${panel === 'alt' ? `<div class="alts"><p class="small">Για σήμερα μόνο, αν το μηχάνημα είναι πιασμένο. Ο ίδιος μυς, άλλη κίνηση.</p><div class="group">${slot !== ex ? alt(d.list.find(x => x[0] === slot), 1) : ''}${opts.map(q => alt(q[1] ? q : [q[0], p[1], p[2], p[3]])).join('')}</div></div>` : ''}
${panel === 'note' ? `<form id="noteForm" class="alts" novalidate><label class="f">Η σημείωσή σου για αυτή την άσκηση<input id="note" maxlength="120" autocomplete="off" placeholder="π.χ. κάθισμα στο 4" value="${esc(note)}"></label><button class="main">Αποθήκευση</button></form>` : note ? `<button type="button" class="note1" data-panel="note" aria-label="Σημείωση: ${esc(note)}. Πάτησε για αλλαγή.">${esc(note)}</button>` : ''}
${S.logs.some(l => l.date === today()) ? '' : '<p class="hint">Πρώτα ζέσταμα: 5 λεπτά και 2 ελαφριά σετ.</p>'}<div class="sets">${rows}</div>
${cur === null ? both(ex).map((q, i, L) => compared(q, L[1])).join('') + `<div class="after">${after ? `<button type="button" class="main wide" data-ex="${after}">Επόμενη: ${esc(EX[after].name)}</button>` : `<button type="button" class="main wide" data-finish>Τελείωσα την ${esc(d.name)}</button>`}<button type="button" class="text" data-extra>Κι άλλο σετ</button></div>` : ''}`;
}
const elapsed = () => { const a = S.logs.filter(l => l.date === today() && l.at).map(l => l.at), m = a.length ? Math.floor((Date.now() - Math.min(...a)) / 6e4) : 0; return m > 0 && m < 240 ? `, ${m} ${m === 1 ? 'λεπτό' : 'λεπτά'}` : ''; };
function strip(ex) {
  const d = curDay(), L = listOf(d);
  return `<p class="day"><b>${esc(d.name)}</b> Άσκηση ${L.findIndex(q => q.x[0] === ex) + 1} από ${L.length}${elapsed()}</p><div class="strip" role="group" aria-label="Οι ασκήσεις της ημέρας">${L.map(({ x }) => { const k = nowSets(x[0]).length; return `<button type="button" data-ex="${x[0]}"${x[0] === ex ? ' aria-current="true"' : ''} aria-label="${esc(EX[x[0]].name)}, ${k} από ${x[1]} σετ">${still(x[0], .85)}${k >= x[1] ? `<i>${TICK}</i>` : ''}</button>`; }).join('')}</div>`;
}
const histView = ex => { const h = logsOf(ex).filter(l => l.date < today()).slice(0, 12); return h.length ? `<summary>Ιστορικό</summary>${progView(ex)}<ul>${h.map(l => `<li><span>${dmyy(l.date)}</span><span>${esc(setsText(l, ex))}</span></li>`).join('')}</ul>` : ''; };
function exSheet(ex, info) {
  const e = EX[ex], p = !info && listOf(curDay()).find(q => q.x[0] === ex)?.x, h = p && histView(ex);
  return `${p ? `<header class="band" id="strip">${strip(ex)}</header>` : ''}<div class="pad"><h2 id="sheetTitle">${esc(e.name)}${p ? sz(ex) : ''}</h2><p class="sub">${esc(e.en)}${p ? ', ' + planText(p) : ''}</p>
${p ? `<div id="log" data-ex="${ex}">${logView(ex)}</div><details class="hist"${h ? '' : ' hidden'}>${h}</details>` : ''}
<h3 id="how">Πώς γίνεται</h3><div class="stage">${live(ex)}</div><p class="mus"><i></i>${esc(e.muscles)}</p>
${e.video ? `<p><a class="btn" href="https://www.youtube.com/watch?v=${e.video}" target="_blank" rel="noopener">Δες βίντεο, ${e.sec} δευτερόλεπτα</a></p>${e.videoNote ? `<p class="small">${esc(e.videoNote)}</p>` : ''}` : ''}
<ol class="steps">${e.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
<div class="pair"><figure>${still(ex, 0)}<figcaption>Αρχή</figcaption></figure><figure>${still(ex, 1)}<figcaption>Τέλος</figcaption></figure></div>
<h3>Συχνά λάθη</h3><ul class="bad">${e.wrong.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
${e.photo ? `<figure class="photo"><img src="photos/${e.photo}.jpg" alt="Το μηχάνημα στο γυμναστήριό σου" loading="lazy"><figcaption>Στο γυμναστήριό σου</figcaption></figure>` : ''}</div>`;
}
function renderLog() {
  const box = $('#log'); if (!box) return; const ex = box.dataset.ex, a = document.activeElement, id = a?.id, at = a?.selectionStart, to = a?.selectionEnd;
  if (!listOf(curDay()).some(q => q.x[0] === ex)) return closeSheet();
  if (edit !== null && held) { edit = nowSets(ex).findIndex(s => s[ID] === held); if (edit < 0) { edit = draft = null; extra = false; } } // sets may have come or gone in the meantime: the same one, wherever it stands now
  const x = $('.strip').scrollLeft, n = $('#note'), t = n && n.value !== n.defaultValue ? n.value : null; box.innerHTML = logView(ex); if (t !== null && $('#note')) $('#note').value = t; $('#strip').innerHTML = strip(ex); $('.strip').scrollLeft = x; const q = id && document.getElementById(id); if (q && box.contains(q)) { q.focus({ preventScroll: true }); if (at != null) q.setSelectionRange(at, to); }
  const h = histView(ex); $('.hist').innerHTML = h; $('.hist').hidden = !h;
}
const keepNote = () => { const n = $('#note'); if (n && n.value !== n.defaultValue) setNote(); }; // a note that he wrote and did not save: it is saved with the set
const toButton = () => $('#ok')?.scrollIntoView({ block: 'nearest' }); // on a short screen the rest clock may cover it
async function doSet() {
  const ex = $('#log').dataset.ex, sets = [...nowSets(ex)], i = edit ?? sets.length, kgEl = $('#kg'), kg = kgEl && parse(kgEl.value), r = parse($('#rep').value), sec = EX[ex].unit === 's', err = t => { $('#logErr').textContent = t; };
  if (r === null) return err(`Γράψε ${sec ? 'τα δευτερόλεπτα' : 'τις επαναλήψεις'}.`);
  if (!(r >= 1 && r <= 600 && Number.isInteger(r))) return err(`${sec ? 'Τα δευτερόλεπτα' : 'Οι επαναλήψεις'} θέλουν ακέραιο αριθμό, π.χ. ${sec ? 30 : 10}.`);
  if (kgEl && kg === null) return err('Γράψε και τα κιλά. Αν δεν είχες βάρος, γράψε 0.');
  if (kgEl && !(kg >= 0 && kg <= 400)) return err('Τα κιλά θέλουν αριθμό από 0 ως 400, π.χ. 62,5.');
  const fresh = edit === null, typed = [edit, extra, { kg: kgEl?.value, reps: $('#rep').value }]; keepNote(); calmExercise();
  sets[i] = kgEl ? { kg, reps: r } : { reps: r };
  const saved = save('logs', today() + '_' + ex, { date: today(), ex, day: curDay().id, at: nowLog(ex)?.at || Date.now(), sets });
  const m = fresh && mate(ex, curDay()), k = m && nowSets(m.ex).length, go = m && k < m.n && sets.length - k === (m.second ? 0 : 1) && m.ex; // a pair done in turn: first, second, first...
  if (go) { m.second ? startRest(go, EX[ex].big || EX[go].big) : endRest(); showSheet('ex', go); }
  else if (fresh) comesNext(ex, curDay()) ? startRest(ex) : endRest();
  renderLog(); renderTrain(); toButton();
  if (!await saved) { if (go) showSheet('ex', ex); [edit, extra, draft] = typed; if (fresh) endRest(); renderLog(); } // the numbers stay in the boxes
}
async function delSet() {
  const ex = $('#log').dataset.ex, old = nowLog(ex), at = edit, sets = old.sets.filter((_, i) => i !== at); keepNote(); calmExercise();
  if (await save('logs', old.id, sets.length ? { ...old, sets } : null)) toast('Σβήστηκε το σετ.', () => save('logs', old.id, { ...old, sets: (S.logs.find(q => q.id === old.id)?.sets || []).toSpliced(at, 0, old.sets[at]) }).then(renderAll)); // sets done in the meantime stay
  renderAll();
}
async function setAlt(v) {
  const [slot, id] = v.split(':'), a = S.state.alt, swaps = a?.date === today() ? { ...a.swaps } : {}, k = curDay().id + ':' + slot;
  id === slot ? delete swaps[k] : swaps[k] = id;
  if (await save('state', 'alt', { date: today(), swaps })) { if (seen) seen.swaps = swaps; showSheet('ex', id); renderTrain(); }
}
async function setNote() {
  const ex = $('#log').dataset.ex, t = $('#note').value.trim(), text = { ...(S.state.notes?.text || {}) }; t ? text[ex] = t : delete text[ex];
  if (await save('state', 'notes', { text })) { panel = null; renderLog(); }
}
async function finish() {
  const c = curDay(), old = S.state.training || null, next = DAYS[(DAYS.indexOf(c) + 1) % 4].id;
  if (await save('state', 'training', { next, last: { day: c.id, date: today() } })) { pickedDay = null; endRest(); if (sheet.open) closeSheet(); renderAll(); scrollTo(0, 0); toast(`Μπράβο. Επόμενη: ${DAYS.find(q => q.id === next).name}.`, () => save('state', 'training', old).then(renderAll)); }
}

// ---------- Tab 2: measurements ----------
const T = {
  measures: { title: 'μέτρηση', fields: [
    { k: 'weight', name: 'Βάρος', unit: 'kg', min: 30, max: 250, d: 1 }, { k: 'waist', name: 'Μέση', unit: 'cm', min: 40, max: 200, d: 1, help: 'Με μεζούρα, στο ύψος του αφαλού' }, { k: 'fat', name: 'Λίπος', unit: '%', min: 3, max: 60, d: 1 }, { k: 'skeletal', name: 'Σκελετικοί μύες', unit: '%', min: 10, max: 70, d: 1, help: 'Αν η ζυγαριά τους δίνει σε ποσοστό' },
    { k: 'muscle', name: 'Μυϊκή μάζα', unit: 'kg', min: 10, max: 120, d: 1, help: 'Αν τη δίνει σε κιλά' }, { k: 'visceral', name: 'Σπλαχνικό λίπος', unit: '', min: 1, max: 60, d: 1, help: 'Το λίπος γύρω από τα όργανα, ο δείκτης που δείχνει η ζυγαριά' }, { k: 'water', name: 'Νερό', unit: '%', min: 20, max: 80, d: 1 }] },
  labs: { title: 'ανάλυση', fields: [
    { k: 'ldl', name: 'LDL', unit: 'mg/dL', min: 10, max: 600, d: 0, help: 'Η «κακή» χοληστερίνη' }, { k: 'total', name: 'Ολική χοληστερίνη', unit: 'mg/dL', min: 50, max: 900, d: 0 }, { k: 'hdl', name: 'HDL', unit: 'mg/dL', min: 5, max: 200, d: 0, help: 'Η «καλή» χοληστερίνη' }, { k: 'tg', name: 'Τριγλυκερίδια', unit: 'mg/dL', min: 10, max: 5000, d: 0, help: 'Λίπος που κυκλοφορεί στο αίμα' }] }
};
const metric = { measures: 'weight', labs: 'ldl' };
let measureView = 'measures', range = null, allRecs = false;
const field = list => T[list].fields.find(f => f.k === metric[list]);
const series = (list, k) => S[list].filter(m => typeof m[k] === 'number').map(m => ({ date: m.date, v: m[k] }));
// Average weight: every weighing pulls the line towards itself, more when more days have passed (7-day formula of https://libra-app.eu/support/trend/).
// It starts from the mean of the first week, so that one odd first day does not count for a month.
function trend() {
  const d = Object.values(series('measures', 'weight').reduce((a, p) => { const q = a[p.date] ||= { date: p.date, v: 0, n: 0 }; q.v = (q.v * q.n + p.v) / ++q.n; return a; }, {})), w = d.filter(q => between(d[0].date, q.date) < 7);
  let t = w.reduce((a, q) => a + q.v, 0) / w.length;
  return d.map((q, i) => ({ date: q.date, v: q.v, t: t += i ? (1 - Math.exp(-between(d[i - 1].date, q.date) / 7)) * (q.v - t) : 0 }));
}
const ranges = (list, s) => { const d = between(s[0].date, today()); return list === 'measures' && d > 31 ? [['30', '1 μήνας'], ...(d > 92 ? [['91', '3 μήνες']] : []), ['0', 'Όλα']] : []; };
const rangeNow = (list, s) => ranges(list, s).some(q => q[0] === range) ? range : '0';
const points = list => list === 'measures' && metric.measures === 'weight' ? trend() : series(list, metric[list]).map(p => ({ ...p, t: p.v }));
function hero(list) {
  const t = T[list], F = field(list), s = points(list), last = s.at(-1), avg = F.k === 'weight' && s.length > 1;
  if (!S[list].length) return `<div class="empty"><p>${S.ready ? 'Δεν υπάρχει ακόμη ' + t.title + '. Βάλε την πρώτη και από τη δεύτερη θα βλέπεις τη διαφορά.' : 'Φορτώνω τα στοιχεία σου…'}</p></div>`;
  if (!last) return `<p class="empty">Δεν έχεις βάλει τιμή για «${esc(F.name)}».</p>`;
  const R = ranges(list, s);
  return `<div class="big"><b>${fix(last.t, F.d)}</b><p>${esc(F.unit)}${avg ? ', μέσος όρος' : ''}<br>${avg ? `${last.date === today() ? 'σήμερα' : 'στις ' + (last.date.slice(0, 4) === today().slice(0, 4) ? dmy : dmyy)(last.date)} έδειξε ${nf(last.v, F.d)}` : dmyy(last.date)}</p></div>
${s.length < 2 ? '' : `<div class="chart" data-chart="${list}" tabindex="0" role="img" aria-label="${esc(F.name)}${avg ? ', μέσος όρος' : ''}: από ${nf(s[0].t, F.d)} στις ${dmyy(s[0].date)} σε ${nf(last.t, F.d)} στις ${dmyy(last.date)}"><svg></svg><div class="tip" hidden></div></div>`}
${avg ? '<p class="key"><i class="dot"></i>κάθε ζύγιση <i class="line"></i>μέσος όρος</p>' : ''}${R.length ? seg('range', rangeNow(list, s), R, 'Διάστημα') : ''}`;
}
const tiles = list => `<div class="chipset" role="group" aria-label="Τι δείχνει το γράφημα">${T[list].fields.filter((f, i) => i < 3 || list === 'labs' || series(list, f.k).length).map(f => { const q = f.k === 'weight' ? trend().map(p => ({ v: p.t })) : series(list, f.k), l = q.at(-1); return `<button type="button" data-metric="${list}:${f.k}" aria-pressed="${f.k === metric[list]}"><span>${esc(f.name)}</span><b>${l ? nf(l.v, f.d) + (f.unit && f.unit !== 'mg/dL' ? ' ' + f.unit : '') : '–'}</b><small>${q.length > 1 ? signed(l.v - q[0].v, f.d) + ' από την αρχή' : q.length ? 'πρώτη τιμή' : 'καμία τιμή'}</small></button>`; }).join('')}</div>`;
function records(list) {
  const t = T[list], all = [...S[list]].reverse(), few = allRecs ? all : all.slice(0, 7);
  if (!all.length) return '';
  return `<ul class="group recs">${few.map(m => `<li><button type="button" data-edit="${list}:${esc(m.id)}"><span><b>${dmyy(m.date)}</b>${t.fields.filter(f => typeof m[f.k] === 'number').map(f => `<span>${esc(f.name)} ${nf(m[f.k], f.d)}${f.unit ? (f.unit === '%' ? '' : ' ') + f.unit : ''}</span>`).join('')}</span>${GO}</button></li>`).join('')}</ul>${all.length > few.length ? `<button type="button" class="text" data-all>Δείξε και τις ${all.length}</button>` : ''}`;
}
function summary() {
  const w = S.measures.filter(m => typeof m.weight === 'number' && typeof m.fat === 'number');
  if (w.length < 2) return '';
  const fatKg = m => m.weight * m.fat / 100, a = w[0], b = w.at(-1), df = fatKg(b) - fatKg(a), dl = (b.weight - fatKg(b)) - (a.weight - fatKg(a));
  return `<p>Από ${dmyy(a.date)}, κατά τη ζυγαριά: <b>${signed(df)} kg λίπος</b> και <b>${signed(dl)} kg όλα τα υπόλοιπα</b> (μύες, νερό, οστά).</p>`;
}
// What the numbers mean. Food changes only on the rule of «Οδηγίες»: more than 1 kg in 3 weeks, and for less food the waist has to grow too.
// The pace is a straight line through the weighings of the last 4 weeks without the oddest one, and it has to hold whichever other is left out: one odd day decides nothing
const less = l => l.map((_, i) => l.filter((_, j) => j !== i)), days = l => between(l[0].date, l.at(-1).date);
function line(l) { // [kg in 3 weeks, how far the weighings are from the line]
  const mean = q => q.reduce((a, v) => a + v, 0) / q.length, t = l.map(p => between(l[0].date, p.date)), mt = mean(t), mv = mean(l.map(p => p.v)), b = l.reduce((a, p, i) => a + (t[i] - mt) * (p.v - mv), 0) / t.reduce((a, q) => a + (q - mt) ** 2, 0);
  return [21 * b, l.reduce((a, p, i) => a + (p.v - mv - b * (t[i] - mt)) ** 2, 0)];
}
function weightSays() {
  const s = trend(), last = s.at(-1); if (!last) return ['none'];
  if (between(last.date, today()) > 14) return ['old', last];
  const w = s.filter(p => between(p.date, last.date) <= 28), few = ['few', w.length, days(w)]; if (w.length < 6 || days(w) < 21) return few;
  const sure = less(w).sort((a, b) => line(a)[1] - line(b)[1])[0], raw = line(sure)[0], pace = Math.sign(raw) * Math.round(Math.abs(raw) * 10) / 10; if (days(sure) < 14) return few; // to the tenth shown on the screen
  return [Math.abs(pace) <= 1 ? 'same' : !less(sure).every(l => line(l)[0] * Math.sign(pace) > 1) ? 'maybe' : pace < 0 ? 'down' : 'up', pace];
}
// The first weeks of creatine bring about 1 kg of water. Counted from its first ✓, or from the first one after a month without it
function newCreatine() {
  const c = Object.keys(S.state).filter(k => k.startsWith('ate-') && S.state[k].cr).map(k => k.slice(4)).sort(), start = c.filter((d, i) => !i || between(c[i - 1], d) > 30).at(-1);
  return !!start && between(start, today()) <= 42;
}
// gain: the weight went up. Then only a tape of the last 2 weeks counts, against the one nearest to 4 weeks before it, 2 at least: what the waist did earlier says nothing about these kilos
function waistSays(gain) {
  const s = series('measures', 'waist'), last = s.at(-1), ago = p => between(p.date, last.date); if (!last) return ['none'];
  if (gain && between(last.date, today()) > 14) return ['old', last.date];
  const old = s.filter(p => ago(p) >= (gain ? 14 : 28)), a = gain ? old.sort((p, q) => Math.abs(ago(p) - 28) - Math.abs(ago(q) - 28))[0] : old.find(p => ago(p) <= 100) || old.at(-1); if (!a) return ['few', last.v];
  const d = last.v - a.v; return [d <= -2 ? 'down' : d >= 2 ? 'up' : 'same', d, ago(a)];
}
function meaning() {
  const [w, a, n] = weightSays(), [m, c, k] = waistSays(w === 'up'), three = 'σε 3 εβδομάδες', kg = v => nf(Math.abs(v), 1) + ' kg';
  const one = { none: '<b>Ξεκίνα με μια ζύγιση.</b> Δύο με τρεις φορές την εβδομάδα αρκούν, πρωί, πριν φας.', old: () => `Η τελευταία ζύγιση είναι από τις ${dmyy(a.date)}. Ζυγίσου ξανά, για να ξέρουμε πού βρίσκεσαι.`, few: () => `<b>Είναι νωρίς για συμπέρασμα.</b> Θέλω 4 εβδομάδες με 2 ή 3 ζυγίσεις την καθεμία. Τώρα έχεις ${a === 1 ? 'μία ζύγιση' : `${a} ζυγίσεις σε ${span(n)}`}.`,
    same: () => `<b>Το βάρος μένει σταθερό.</b> Το φαγητό μένει όπως είναι.`, maybe: () => `<b>Το βάρος ίσως ${a < 0 ? 'πέφτει' : 'ανεβαίνει'}, αλλά δεν φαίνεται καθαρά ακόμη.</b> Συνέχισε τις ζυγίσεις. Το φαγητό μένει όπως είναι.`, down: () => `<b>Έχασες ${kg(a)} ${three}</b>, πιο γρήγορα από όσο θέλουμε. Πρόσθεσε μια φέτα ψωμί και ένα φρούτο τη μέρα.`, up: () => a <= 2 && newCreatine() ? `<b>Πήρες ${kg(a)} ${three}.</b> Τις πρώτες εβδομάδες με κρεατίνη περίπου 1 κιλό είναι νερό, όχι λίπος. Το φαγητό μένει όπως είναι.` : m === 'down' || m === 'same' ? `<b>Πήρες ${kg(a)} ${three}, αλλά η μέση δεν μεγάλωσε.</b> Το φαγητό μένει όπως είναι.` : `<b>Πήρες ${kg(a)} ${three}${m === 'up' ? ' και μεγάλωσε και η μέση' : ''}.</b> ${m === 'up' ? 'Βγάλε' : 'Αν μεγαλώνει και η μέση, βγάλε'} από το μενού το ψωμί με ταχίνι ή τη σοκολάτα.` }[w];
  const two = { none: 'Μέτρα και τη μέση με μεζούρα, μία φορά τον μήνα.', few: () => `Η μέση είναι ${nf(c, 1)} cm. Ξαναμέτρησέ τη σε ${w === 'up' ? '2 εβδομάδες' : 'έναν μήνα'}.`, old: () => `Η τελευταία μέτρηση της μέσης είναι από τις ${dmyy(c)}. Μέτρησέ την ξανά.`,
    same: () => `Η μέση μένει ίδια, με διαφορά κάτω από 2 cm.${w === 'up' ? ' Μέτρησέ την ξανά σε 2 εβδομάδες.' : ''}`, down: () => `<b>Η μέση μίκρυνε ${nf(-c, 1)} cm</b> σε ${span(k)}.${w === 'same' ? ' Αυτό θέλουμε: φεύγει λίπος, όχι κιλά.' : ''}`, up: () => `<b>Η μέση μεγάλωσε ${nf(c, 1)} cm</b> σε ${span(k)}. Μέτρησέ την ξανά σε 2 εβδομάδες, στο ίδιο σημείο.` }[m];
  const say = q => typeof q === 'function' ? q() : q;
  return `<p>${say(one)}</p><p>${say(two)}</p>${summary()}`;
}
const phone = window.claude?.backup; // only in the phone version (phone/store.js)
const howTo = () => `<section class="wrap cols"><div><h2>Κάθε πότε</h2><ul class="group rules"><li><b>Βάρος:</b> 2 με 3 φορές την εβδομάδα.</li><li><b>Μέση:</b> μία φορά τον μήνα, με μεζούρα.</li><li><b>Λίπος και μύες:</b> μία φορά τον μήνα. Αλλαγή 1 ή 2 μονάδων μπορεί να είναι λάθος της ζυγαριάς.</li><li><b>Ύπνος:</b> κάθε πρωί, πότε κοιμήθηκες και πότε ξύπνησες.</li></ul></div>
<div><h2>Για να συγκρίνονται σωστά</h2><ul class="group rules"><li><b>Ίδια ζυγαριά</b> κάθε φορά.</li><li><b>Ίδια ώρα:</b> πρωί, μετά την τουαλέτα, πριν φας και πιεις.</li><li><b>Όχι μετά από προπόνηση.</b></li><li><b>Η μεζούρα στο ύψος του αφαλού,</b> οριζόντια, με την κοιλιά χαλαρή, αφού βγάλεις αέρα. Μέτρα δύο φορές και κράτα τον μέσο όρο.</li></ul></div></section>`;
// Sleep (owner 28/12, K46): state/sleep-<the day he woke up> = { bed, wake } as HH:MM. One night for each morning: a second one corrects it
const SLEEP = { bed: '22:00', wake: '05:30' }; // the first time: the hours he gave on 25/12 (ΠΡΟΔΙΑΓΡΑΦΕΣ)
const mins = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
const slept = r => (mins(r.wake) - mins(r.bed) + 1440) % 1440; // over midnight: 22:00 to 05:30 is 7 hours 30
const hm = m => `${Math.floor(m / 60)} ${Math.floor(m / 60) === 1 ? 'ώρα' : 'ώρες'}${m % 60 ? ' ' + String(m % 60).padStart(2, '0') + '′' : ''}`;
const asTyped = (q, now) => q.value === q.defaultValue ? now : q.value; // from a form only what he changed in it: the rest as it is now, not as it was when the form opened
const nights = () => Object.keys(S.state).filter(k => /^sleep-\d{4}-\d\d-\d\d$/.test(k)).map(k => ({ ...S.state[k], date: k.slice(6) })).sort((a, b) => a.date < b.date ? 1 : -1); // the newest first
function sleepTop() {
  const r = nights()[0], m = r && slept(r);
  return `<div class="row"><h1>Ύπνος</h1><button type="button" class="main light" data-sleep="">+ Ύπνος</button></div>${r ? `<div class="big"><b>${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}</b><p>ώρες ύπνου<br>κοιμήθηκες ${esc(r.bed)}, ξύπνησες ${esc(r.wake)} ${r.date === today() ? 'σήμερα' : 'στις ' + (r.date.slice(0, 4) === today().slice(0, 4) ? dmy : dmyy)(r.date)}</p></div>` : `<div class="empty"><p>${S.ready ? 'Δεν έχεις γράψει ακόμη ύπνο. Κάθε πρωί πατάς «+ Ύπνος» και γράφεις πότε κοιμήθηκες και πότε ξύπνησες.' : 'Φορτώνω τα στοιχεία σου…'}</p></div>`}`;
}
function sleepView() { // the average of the nights of the last 7 days, against 7 hours or more (CDC, in «ΓΙΑΤΙ ΕΤΣΙ»), and beside it how many of those nights reached 7 hours (owner 29/12)
  const l = nights(), week = l.filter(r => r.date > addDays(today(), -7)), avg = week.length ? Math.round(week.reduce((a, r) => a + slept(r), 0) / week.length) : 0, fine = avg >= 420, hit = week.filter(r => slept(r) >= 420).length, few = allRecs ? l : l.slice(0, 7);
  return `<section class="wrap cols"><div>${week.length ? `<div class="goals"><div class="goal ${fine ? 'ok' : 'off'}"><span>Μέσος όρος 7 ημερών</span><b>${hm(avg)}</b><small>${fine ? 'μέσα στον στόχο' : 'έξω από τον στόχο'}, ${week.length === 1 ? '1 νύχτα' : week.length + ' νύχτες'}</small></div><div class="goal"><span>Νύχτες στον στόχο</span><b>${hit} από ${week.length}</b><small>με 7 ώρες ή περισσότερες</small></div></div>` : ''}</div>
<div>${l.length ? `<h2>Όλες οι νύχτες</h2><ul class="group recs">${few.map(r => `<li><button type="button" data-sleep="${r.date}"><span><b>${dmyy(r.date)}</b><span>${esc(r.bed)} – ${esc(r.wake)}</span><span>${hm(slept(r))}</span></span>${GO}</button></li>`).join('')}</ul>${l.length > few.length ? `<button type="button" class="text" data-all>Δείξε και τις ${l.length}</button>` : ''}` : ''}</div></section>`;
}
function sleepSheet(date) { // a new night, ready with the hours of the last one, or the correction of a night
  const r = date && S.state['sleep-' + date], v = r || nights()[0] || SLEEP;
  return `<h2 id="sheetTitle">${r ? 'Διόρθωση' : 'Ύπνος'}</h2>${r ? `<p class="sub">Ξύπνησες ${WDacc[wd(date)]} ${dmyy(date)}</p>` : ''}<form id="sleepForm" data-date="${r ? date : ''}" novalidate>${r ? '' : `<label class="f">Μέρα<input id="sDate" type="date" min="${START}" max="${today()}" value="${today()}"><small>Η μέρα που ξύπνησες</small></label>`}
<div class="grid2"><label class="f">Κοιμήθηκα<input id="sBed" type="time" value="${esc(v.bed)}"></label><label class="f">Ξύπνησα<input id="sWake" type="time" value="${esc(v.wake)}"></label></div>
<p class="err" id="sErr" role="alert"></p><button class="main wide">Αποθήκευση</button>${r ? `<button type="button" class="text mid" data-sleepdel="${date}">Σβήσε τη νύχτα</button>` : ''}</form>`;
}
async function saveSleep(f) {
  const r = S.state['sleep-' + f.dataset.date], date = f.dataset.date || $('#sDate').value, [bed, wake] = [['#sBed', 'bed'], ['#sWake', 'wake']].map(([q, k]) => (r ? asTyped($(q), r[k]) : $(q).value).slice(0, 5)), err = t => { $('#sErr').textContent = t; }, hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!isDate(date) || date < START || date > today()) return err(`Διάλεξε μέρα από τις ${dmyy(START)} ως σήμερα.`);
  if (!hhmm.test(bed) || !hhmm.test(wake)) return err('Γράψε πότε κοιμήθηκες και πότε ξύπνησες.');
  const m = slept({ bed, wake });
  if (!m || m > 840) return err(`Έλεγξε τις ώρες: βγαίνουν ${hm(m)} ύπνου.`); // the same hour twice, or the two swapped (05:30 to 22:00)
  if (await save('state', 'sleep-' + date, { bed, wake })) { closeSheet(); renderMeasure(); toast('Αποθηκεύτηκε.'); }
}
function renderMeasure() {
  const v = measureView, L = v === 'labs' ? 'labs' : 'measures';
  $('#metriseis').innerHTML = `<header class="band"><div class="wrap">${seg('measure', v, [['measures', 'Σώμα'], ['labs', 'Αίμα'], ['sleep', 'Ύπνος'], ['how', 'Οδηγίες']], 'Μέρος των μετρήσεων')}
${v === 'how' ? '<h1>Οδηγίες</h1><p class="lead">Πότε και πώς μετράς.</p>' : v === 'sleep' ? sleepTop() : `<div class="row"><h1>${S[L].length ? esc(field(L).name) : v === 'labs' ? 'Αναλύσεις αίματος' : 'Μετρήσεις'}</h1>${v === 'labs' ? '<button type="button" class="main light" data-add="labs">Νέα ανάλυση</button>' : '<button type="button" class="main light" data-weigh>+ Βάρος</button>'}</div>${hero(L)}`}</div></header>
${v === 'how' ? howTo() : v === 'sleep' ? sleepView() : v === 'labs' ? `<section class="wrap cols"><div>${S.labs.length ? tiles('labs') : ''}<p class="small">Η σελίδα κρατά μόνο τις τιμές. Τους στόχους και τη θεραπεία τα αποφασίζει ο γιατρός σου.</p></div><div>${S.labs.length ? '<h2>Όλες οι αναλύσεις</h2>' : ''}${records('labs')}</div></section>`
    : `<section class="wrap cols"><div>${S.ready ? `<h2>Τι σημαίνει</h2><div class="group say">${meaning()}</div>` : ''}${S.measures.length ? tiles('measures') : ''}<button type="button" class="btn wide" data-add="measures">Νέα πλήρης μέτρηση</button></div>
<div><h2>Όλες οι μετρήσεις</h2>${records('measures') || '<p>Εδώ θα μαζεύονται. Πατάς μια εγγραφή για διόρθωση ή διαγραφή.</p>'}</div></section>${phone ? `<section class="wrap"><h2>Αντίγραφο ${cloud?.state().on ? 'σε αρχείο' : 'ασφαλείας'}</h2><div class="group say"><p>${cloud?.state().on ? 'Κάθε αλλαγή φεύγει μόνη της σε αντίγραφο: το γράφει η πρώτη γραμμή της οθόνης. Για να δει το Claude την πρόοδό σου, κράτα και ένα αρχείο στο OneDrive:' : 'Τα στοιχεία σου υπάρχουν μόνο σε αυτό το κινητό. Άνοιγε την εφαρμογή πάντα από το εικονίδιο στην οθόνη: το Safari κρατά χωριστές εγγραφές. Κράτα ένα αντίγραφο κάθε εβδομάδα στο OneDrive:'} πατάς «Κράτα αντίγραφο», μετά «${ios('Save to Files', 'Αποθήκευση στα Αρχεία')}», και διαλέγεις τον φάκελο OneDrive › Claude Code › Γυμναστικη και διατροφη › Αντιγραφα κινητου.</p>${phone.last() ? `<p>Τελευταίο αντίγραφο: ${longDay(phone.last())}.</p>` : ''}<button type="button" class="main wide" id="backup">Κράτα αντίγραφο</button><button type="button" class="text" id="restore">Φέρε στοιχεία από αντίγραφο</button></div><input type="file" id="restoreFile" accept=".json,application/json" hidden></section>` : ''}`}`;
  drawCharts();
}
function drawCharts() {
  for (const box of $$('[data-chart]')) {
    const list = box.dataset.chart, F = field(list), all = points(list), from = all.length && +rangeNow(list, all) ? addDays(today(), -range) : '', cut = all.filter(p => p.date >= from), s = cut.length ? cut : all.slice(-1), avg = F.k === 'weight' && all.length > 1, svg = $('svg', box), W = box.clientWidth, H = 184;
    if (!W || !s.length) continue;
    const vs = s.flatMap(p => [p.v, p.t]), wide = Math.max(Math.max(...vs) - Math.min(...vs), F.d ? 2 : 20), lo = Math.min(...vs) - wide * .25, hi = Math.max(...vs) + wide * .3;
    const t0 = day0(s[0].date), t1 = day0(s.at(-1).date), L = 42, X = p => t1 > t0 ? L + 8 + (day0(p.date) - t0) / (t1 - t0) * (W - L - 34) : (L + W) / 2, Y = v => 14 + (hi - v) / (hi - lo) * (H - 44);
    const step = [.5, 1, 2, 5, 10, 20, 50, 100, 200, 500].find(q => (hi - lo) / q <= 4) || 1000, marks = []; for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) marks.push(v);
    const P = s.map(p => [X(p), Y(p.t), Y(p.v)]), e = P.at(-1), many = s.length > 1;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.style.height = H + 'px';
    svg.innerHTML = marks.map(v => `<path class="grid" d="M${L} ${Y(v)}H${W}"/><text class="ax" x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${nf(v, 1)}</text>`).join('') +
      (avg ? P.map(p => `<circle class="raw" cx="${p[0]}" cy="${p[2]}" r="3.5"/>`).join('') : '') + (P.length > 1 ? `<path class="ln" d="M${P.map(p => p[0] + ' ' + p[1]).join('L')}"/>` : '') + (avg ? `<circle class="pt" cx="${e[0]}" cy="${e[1]}" r="5.5"/>` : P.map(p => `<circle class="pt" cx="${p[0]}" cy="${p[1]}" r="5"/>`).join('')) +
      `<text class="ax" x="${many ? L + 4 : P[0][0]}" y="${H - 4}" text-anchor="${many ? 'start' : 'middle'}">${dmyy(s[0].date)}</text>${many ? `<text class="ax" x="${W - 2}" y="${H - 4}" text-anchor="end">${dmyy(s.at(-1).date)}</text>` : ''}<path class="cur" d=""/>`;
    let at = s.length - 1; const tip = $('.tip', box), u = F.unit ? ' ' + F.unit : '';
    const show = i => { at = i; tip.hidden = false; tip.textContent = `${dmyy(s[i].date)}: ${nf(s[i].v, F.d)}${u}${avg ? `, μέσος όρος ${nf(s[i].t, F.d)}` : ''}`; $('.cur', svg).setAttribute('d', `M${P[i][0]} 8V${H - 26}`); const half = tip.offsetWidth / 2; tip.style.left = Math.min(Math.max(P[i][0], half), W - half) + 'px'; };
    const hide = () => { tip.hidden = true; $('.cur', svg).setAttribute('d', ''); };
    box.onpointermove = box.onpointerdown = ev => { const x = ev.clientX - box.getBoundingClientRect().left; show(P.reduce((b, p, i) => Math.abs(p[0] - x) < Math.abs(P[b][0] - x) ? i : b, 0)); };
    box.onpointerleave = hide; box.onblur = hide; box.onfocus = () => show(at);
    box.onkeydown = ev => { const k = { ArrowLeft: -1, ArrowRight: 1 }[ev.key]; if (k) { ev.preventDefault(); show(Math.min(Math.max(at + k, 0), s.length - 1)); } };
  }
}
function weighSheet() {
  const last = series('measures', 'weight').at(-1);
  return `<h2 id="sheetTitle">Βάρος σήμερα</h2><form id="weighForm" novalidate><div class="nums one">${stepper('w', 'Κιλά', last ? nf(last.v, 1) : '')}</div><p class="err" id="wErr" role="alert"></p><button class="main wide">Αποθήκευση</button></form><button type="button" class="text mid" data-add="measures">Θέλω να γράψω και λίπος ή μέση</button>`;
}
async function saveWeight() {
  const v = parse($('#w').value), F = T.measures.fields[0], m = S.measures.filter(q => q.date === today()).at(-1);
  if (!(v >= F.min && v <= F.max)) return $('#wErr').textContent = `Γράψε αριθμό από ${F.min} ως ${F.max}, π.χ. 72,5.`;
  if (await save('measures', m?.id || 'm' + Date.now().toString(36), { ...m, date: today(), weight: v })) { metric.measures = 'weight'; closeSheet(); renderMeasure(); toast('Αποθηκεύτηκε.'); }
}
function recSheet(list, id) {
  const m = S[list].find(q => q.id === id), t = T[list];
  return `<h2 id="sheetTitle">${m ? 'Διόρθωση' : 'Νέα ' + t.title}</h2><form id="recForm" data-list="${list}" data-id="${esc(id || '')}" novalidate>
<label class="f">Ημερομηνία<input id="r_date" type="date" max="${today()}" value="${esc(m?.date || today())}"></label><div class="grid2">${t.fields.map(f => `<label class="f">${esc(f.name)}${f.unit ? ` (${f.unit})` : ''}<input id="r_${f.k}" inputmode="decimal" autocomplete="off" value="${typeof m?.[f.k] === 'number' ? nf(m[f.k], 2).replace(/\./g, '') : ''}">${f.help ? `<small>${esc(f.help)}</small>` : ''}</label>`).join('')}</div>
<p class="small">${list === 'labs' ? 'Συμπλήρωσε όσα γράφει το χαρτί της ανάλυσης.' : 'Συμπλήρωσε όσα δείχνει η ζυγαριά.'} Τα υπόλοιπα άφησέ τα κενά.</p><p class="err" id="recErr" role="alert"></p><button class="main wide">Αποθήκευση</button>${m ? `<button type="button" class="text mid" data-del="${list}:${esc(m.id)}">Σβήσε την εγγραφή</button>` : ''}</form>`;
}
async function saveRec(f) {
  const list = f.dataset.list, m = S[list].find(q => q.id === f.dataset.id), err = $('#recErr'), date = m ? asTyped($('#r_date'), m.date) : $('#r_date').value, out = { date }; let any = 0;
  err.textContent = '';
  if (!isDate(date) || date > today() || date < '1990-01-01') return err.textContent = 'Διάλεξε μια ημερομηνία ως σήμερα.';
  for (const q of T[list].fields) {
    const el = $('#r_' + q.k), v = m && el.value === el.defaultValue ? m[q.k] ?? null : parse(el.value); if (v === null) continue;
    if (!(v >= q.min && v <= q.max)) { $('#r_' + q.k).focus(); return err.textContent = `${q.name}: γράψε αριθμό από ${nf(q.min)} ως ${nf(q.max)}${q.unit ? ' ' + q.unit : ''}.`; }
    out[q.k] = v; any++;
  }
  if (!any) return err.textContent = 'Γράψε τουλάχιστον μία τιμή.';
  if (out.muscle && out.weight && out.muscle >= out.weight) return err.textContent = 'Η μυϊκή μάζα δεν μπορεί να είναι ίση με το βάρος ή μεγαλύτερη. Αν η ζυγαριά δίνει ποσοστό, γράψε το στο «Σκελετικοί μύες».';
  const id = f.dataset.id || 'm' + Date.now().toString(36);
  if (await save(list, id, out)) { closeSheet(); renderMeasure(); toast('Αποθηκεύτηκε.'); }
}

// ---------- Tab 3: food ----------
const START = '2026-12-28'; // Monday of week 1
const GOAL = { kcal: 2470, pmin: 130, pmax: 176, sat: 7, fib: 30 };
let F = null, R = {}, day = null, foodView = 'menu', kind = 'batch', find = '', shopSel = null;
const TYPE = { batch: 'Κατσαρόλα και φούρνος', quick: 'Γρήγορα', breakfast: 'Πρωινά', snack: 'Σνακ' };
const SLOT = { b: 'Πρωινό', l: 'Μεσημεριανό', d: 'Βραδινό', s: 'Σνακ' };
const early = () => today() < START; // the first cooking is the Sunday before week 1
const refDay = () => early() ? addDays(START, -1) : today();
const todayIdx = () => early() ? -1 : mod(between(START, today()), 14);
// A "pot" is one dish made once and eaten in one or more meals; a swap replaces the whole pot.
function pots(sw = S.state.menu?.swaps || {}) {
  const P = {};
  F.menu.forEach((m, i) => { for (const slot of 'blds') { const x = m[slot]; if (!x) continue; const cook = mod(x[1], 14), key = cook + ':' + x[0]; (P[key] ||= { key, cook, orig: x[0], id: R[sw[key]] ? sw[key] : x[0], uses: [] }).uses.push({ i, slot, age: i - x[1] }); } });
  return P;
}
const potOf = (P, i, slot) => Object.values(P).find(p => p.uses.some(u => u.i === i && u.slot === slot));
// In the fridge up to 48 hours (owner 28/12): the snack and the dinner at the limit, and anything later, come from the freezer
const chilled = (days, u) => u.age < days || u.age === days && !'sd'.includes(u.slot);
const riceOut = (r, u) => r.rice && r.keeps_days > 1 && !chilled(1, u); // cooked apart, and after the next day's lunch it waits in the freezer
// What he made on the evening before its day is one day older than the menu says. date: of the meal
const aged = (p, u, date) => {
  const ago = between(addDays(date, -u.age), today()); if (finished(p, ago + 1)) return finished(p, ago) ? u : { ...u, age: u.age + 1 };
  const last = q => { let k = ago + 1; while (k >= 0 && !cooked(k).some(q)) k--; return k; }, mine = last(z => z === p.key + ':' + p.id); // so many days ago he made it, -1 never
  const ate = p.uses.map(v => ateOn(addDays(date, v.age - u.age))[v.slot]), was = ate.some(z => R[z] && z !== p.id) ? ago : last(z => z.startsWith(p.key + ':')); // another dish for this cooking, that he made or ate: the one that he ate was there since the menu's own day
  return ago > 0 && was > mine && (mine >= 0 || !ate.includes(p.id)) ? { ...u, age: mine < 0 ? 0 : Math.max(0, u.age - ago + mine) } : u; // he changed it: until he makes this one, it is not ready
};
const spoilt = (r, u) => !chilled(r.keeps_days, u) && !r.freezes; // only after that: the menu itself has no such meal
const fits = (r, p, P) => {
  const main = 'ld'.includes(p.uses[0].slot), kinds = !main ? [R[p.orig].type] : p.cook % 7 === 2 || p.cook % 7 === 6 ? ['batch', 'quick'] : ['quick']; // cooking stays on Sunday and Wednesday
  return kinds.includes(r.type) && p.uses.every(u => (chilled(r.keeps_days, u) || r.freezes) && !(u.slot === 'l' && u.i % 7 < 5 && !r.microwave_ok)) &&
    !Object.values(P).some(q => q !== p && q.id === r.id && q.uses.some(a => p.uses.some(b => a.i === b.i)));
};
// The dish of a meal: the one ticked as eaten, whatever the menu became later, otherwise the menu's. The first version wrote true instead of the dish
const dishOf = (P, i, slot, a) => R[a?.[slot]] ? a[slot] : potOf(P, i, slot)?.id;
function dayTotal(P, i, a) {
  const t = { kcal: 0, p: 0, sat: 0, fib: 0 };
  for (const k in t) { for (const slot of 'blds') t[k] += R[dishOf(P, i, slot, a)]?.n[k] || 0; for (const x of F.menu[i].x) t[k] += F.extras[x].n[k]; }
  return { ...t, satp: t.sat * 900 / t.kcal };
}
// Everything is counted for one person and one portion (owner 29/12 and 30/12). He multiplies it himself, or with − and +
const mer = n => n === 1 ? '1 μερίδα' : n + ' μερίδες';
const howMany = (what, n, text) => `<div class="num many"><div><button type="button" data-n="${what}:-1" aria-label="Λιγότερα" ${n === 1 ? 'disabled' : ''}>−</button><b role="status">${text}</b><button type="button" data-n="${what}:1" aria-label="Περισσότερα">+</button></div></div>`;
const g = v => v >= 1000 ? nf(v / 1000, 2) + (Math.round(v / 10) === 100 ? ' κιλό' : ' κιλά') : nf(v < 10 ? Math.round(v * 2) / 2 || .5 : v < 50 ? Math.round(v) : Math.round(v / 5) * 5, 1) + ' γρ.';
// Spoons, eggs, onions: quarters below 2, then halves, and whole from 20
const count = (v, one, many) => { const u = v < 2 ? 4 : v < 20 ? 2 : 1, q = Math.round(v * u) / u || .25; return `${Math.floor(q) || ''}${{ .25: '¼', .5: '½', .75: '¾' }[q % 1] || ''} ${q <= 1.5 ? one : many}`; };
// A step writes {600 γρ.}, {100 ml} or {2 κουταλιά/κουταλιές} for the recipe's portions; it is shown for the portions cooked
const amt = (s, k) => s.replace(/\{([\d.]+)( γρ\.| ml| ([^{}/]+)\/([^{}]+))\}/g, (m, n, u, one, many, at, all) => { const v = n * k, ml = v >= 100 ? 25 : 5, stop = v >= 1000 && /^( [Α-ΩΆΈΉΊΌΎΏ]|$)/.test(all.slice(at + m.length)) ? '.' : ''; // «600 γρ.» ends a sentence by itself, «1,2 κιλά» does not
  return u === ' γρ.' ? g(v) + stop : u === ' ml' ? (v >= 1000 ? (q => nf(q, 2) + (q === 1 ? ' λίτρο' : ' λίτρα'))(Math.round(v / 250) / 4) : nf(Math.round(v / ml) * ml) + ' ml') : count(v, one, many); });
// Shopping goes with the cooking day: Sunday covers Sunday to Tuesday, Wednesday covers Wednesday to Saturday.
// A breakfast made and eaten the same morning, and the fruit and nuts of 10:00, are bought on the trip before.
const buyDay = p => p.uses.every(u => u.slot === 'b' && !u.age) ? mod(p.cook - 1, 14) : p.cook;
const TRIPS = [{ cook: 13, days: [13, 0, 1] }, { cook: 2, days: [2, 3, 4, 5] }, { cook: 6, days: [6, 7, 8] }, { cook: 9, days: [9, 10, 11, 12] }];
const tripDate = t => addDays(refDay(), mod(t.cook - between(START, refDay()), 14));
function shopping(P, t, ppl) {
  const sum = {}, put = (id, w) => { const r = RAW[id]; if (r) { id = r[0]; w *= r[1]; } sum[id] = (sum[id] || 0) + w; };
  for (const p of Object.values(P)) if (t.days.includes(buyDay(p))) for (const q of R[p.id].ingredients) put(NAMED[q.gr] || q.id, q.g * p.uses.length * ppl / R[p.id].portions);
  F.menu.forEach((m, i) => { for (const x of m.x) if (t.days.includes(XAT[x] === '10:00' ? mod(i - 1, 14) : i)) for (const q of F.extras[x].ingredients) put(q.id, q.g * ppl); });
  const packs = (id, w) => BUY[id].map(([name, pack]) => { const c = pack && Math.ceil(w * .95 / pack); return (c > 1 ? c + ' × ' : '') + name; }); // never more than 5% short
  return AISLES.map((name, a) => ({ name, items: Object.entries(sum).filter(([id]) => SHOP[id][1] === a).map(([id, w]) => { const [n, , pc, pn, dry] = SHOP[id]; const c = pc && Math.ceil(w / pc - .15); return { id, n, buy: packs(id, w), pic: BUY[id].map(q => q[2]), q: ['167747', '168156'].includes(id) ? `περίπου ${c}, για ${g(w)} χυμό` : a === 7 ? g(w) : g(w) + (dry ? ' χωρίς το υγρό' : '') + (id === '172183' ? `, από ${c} ${c > 1 ? 'αυγά' : 'αυγό'}` : pc ? `, περίπου ${c}${c > 1 ? ' ' + pn : ''}` : '') }; }).sort((x, y) => x.n.localeCompare(y.n, 'el')) })).filter(q => q.items.length);
}
const inGoals = t => ({ kcal: Math.abs(t.kcal / GOAL.kcal - 1) <= .07, p: t.p >= GOAL.pmin && t.p <= GOAL.pmax, sat: t.satp < GOAL.sat, fib: t.fib >= GOAL.fib });
const goal = (name, txt, ok) => `<div class="goal ${ok ? 'ok' : 'off'}"><span>${name}</span><b>${txt}</b><small>${ok ? 'μέσα στον στόχο' : 'έξω από τον στόχο'}</small></div>`;
function goals(t) {
  const ok = inGoals(t);
  return `<div class="goals">${goal('Θερμίδες', nf(t.kcal), ok.kcal)}${goal('Πρωτεΐνη', nf(t.p) + ' γρ.', ok.p)}${goal('Κορεσμένα λιπαρά', nf(t.satp, 1) + '%', ok.sat)}${goal('Φυτικές ίνες', nf(t.fib) + ' γρ.', ok.fib)}</div>`;
}
// What was eaten: one tick for each meal and for each extra, and anything else with its calories
const ateOn = date => S.state['ate-' + date] || {};
function eaten(P, i, a) {
  const t = { kcal: 0, p: 0 };
  for (const k in t) { for (const slot of 'blds') if (a[slot]) t[k] += R[dishOf(P, i, slot, a)]?.n[k] || 0; F.menu[i].x.forEach((x, j) => { if (a['x' + j]) t[k] += F.extras[x].n[k]; }); for (const o of a.other || []) t[k] += o[k] || 0; }
  return t;
}
const eatBar = (name, v, max, u = '') => `<div class="eat"><p><span>${name}</span><span><b>${nf(v)}</b> από ${nf(max)}${u}</span></p><i><u style="width:${Math.min(100, v / max * 100)}%"></u></i></div>`;
const tickBtn = (slot, on, name, did = 'Το έφαγα') => `<button type="button" class="tick" data-eat="${slot}" aria-pressed="${!!on}" aria-label="${did}: ${esc(name)}">${TICK}</button>`;
// The day by the clock (owner 25/12: up at 5:30, in bed by 22:00). phone/build.py puts the same hours in the calendar file
const AT = { b: '06:00', l: '12:30', s: '16:00', d: '19:00' }, WATER = ['06:00', '08:00', '10:00', '12:30', '14:30', '16:00', '17:30', '19:00'];
// A day without work (owner 1/1: he gets up at 9 to 10): the same 8 hours, later in the morning and from 14:30 on as every day, so dinner stays 3 hours before sleep
const LATE = ['10:00', '11:00', '12:00', '13:30', ...WATER.slice(4)];
const FEAST = { '01-01': 'Πρωτοχρονιά', '01-06': 'Θεοφάνια', '03-25': '25η Μαρτίου', '04-01': '1η Απριλίου', '05-01': 'Πρωτομαγιά', '08-15': 'Δεκαπενταύγουστος', '10-01': '1η Οκτωβρίου', '10-28': '28η Οκτωβρίου', '12-25': 'Χριστούγεννα', '12-26': '26η Δεκεμβρίου',
  '-48': 'Καθαρά Δευτέρα', '-2': 'Μεγάλη Παρασκευή', 0: 'Πάσχα', 1: 'Δευτέρα του Πάσχα', 50: 'Κατακλυσμός' }; // the public holidays of Cyprus: by date, or so many days from Easter
const easter = y => { const d = (19 * (y % 19) + 15) % 30; return addDays(y + '-04-04', d + (2 * (y % 4) + 4 * (y % 7) - d + 34) % 7); }; // the Orthodox one, until 2099
const feast = date => FEAST[date.slice(5)] || FEAST[between(easter(+date.slice(0, 4)), date)] || '';
const free = date => (S.state.off?.d?.[date] || (feast(date) ? 10 : 6)) > 6, hours = date => free(date) ? LATE : WATER; // state/off { d: { date: 6 | 10 } }: his own choice for a day, the hour that it starts
const works = date => !free(date) && day0(date).getDay() % 6 > 0;
// The extras by the clock too (owner 27/12): fruit and nuts at 10:00, the yoghurt or the bread as the snack, the salad with dinner (the first of two with lunch) and the chocolate after it
const XAT = { orange: '10:00', apple: '10:00', pear: '10:00', banana: '10:00', kiwi: '10:00', almonds: '10:00', walnuts: '10:00', yog: '16:00', tahinitoast: '16:00', bananatoast: '16:00', salad: '19:00', choc: '19:00' };
const xAt = (m, j) => m.x[j] === 'salad' && m.x.includes('salad', j + 1) ? AT.l : XAT[m.x[j]];
const byHour = m => [...m.x.keys()].sort((p, q) => Object.keys(XAT).indexOf(m.x[p]) - Object.keys(XAT).indexOf(m.x[q])); // the fruit before the nuts, the salad before the chocolate
const extraRow = (x, j, a) => `<li class="meal">${a ? tickBtn('x' + j, a['x' + j], F.extras[x].name) : ''}<div class="open"><b>${esc(F.extras[x].name)}</b></div></li>`;
const creatineRow = a => `<li class="meal">${a ? tickBtn('cr', a.cr, 'Κρεατίνη', 'Την πήρα') : ''}<div class="open"><b>Κρεατίνη</b><span>3 με 5 γρ., σε νερό ή γιαούρτι</span></div></li>`;
const sips = () => S.state['water-' + today()]?.s || []; // the glasses of today, by their place in WATER
const waterRow = w => `<li class="meal"><button type="button" class="tick" data-water="${w}" aria-pressed="${sips().includes(w)}" aria-label="Το ήπια: νερό, ${hours(today())[w]}">${TICK}</button><div class="open"><b>Νερό</b><span>1 ποτήρι</span></div></li>`;
// ---------- Reminders (owner 25/12): 5 minutes before an hour of the menu, for what has no ✓ yet. The phone version sends them (phone/store.js) ----------
const push = window.claude?.push;
function ahead() { // today and the next 7 days, at each of the 8 hours: what is still without ✓
  const P = pots(), out = [];
  for (let k = 0; k < 8; k++) {
    const date = addDays(today(), k), i = mod(between(START, date), F.menu.length), m = F.menu[i], a = ateOn(date), drunk = S.state['water-' + date]?.s || [];
    WATER.forEach((t, w) => {
      const at = hours(date)[w], hour = +new Date(`${date}T${at}:00`), slot = [...'blsd'].find(q => AT[q] === t), dish = slot && !a[slot] && potOf(P, i, slot), more = byHour(m).filter(j => xAt(m, j) === t && !a['x' + j]), cr = t === AT.b && !a.cr;
      const what = [...(dish ? [eats(P, i, slot, date).bad ? 'Κάτι άλλο: το φαγητό του μενού δεν αντέχει' : R[dish.id].name] : []), ...more.map(j => F.extras[m.x[j]].name), ...(cr ? ['Κρεατίνη'] : []), ...(drunk.includes(w) ? [] : ['1 ποτήρι νερό'])];
      if (what.length) out.push({ at: hour - 3e5, until: hour + 18e5, title: `${slot && (dish || more.length) ? SLOT[slot] : more.length ? 'Σνακ' : cr ? 'Κρεατίνη' : 'Νερό'} στις ${at}`, body: what.join('\n') });
    });
  }
  return out;
}
const pushBtn = (k, t, c = 'btn') => `<button type="button" class="${c}" data-push="${k}">${t}</button>`;
const pushOffer = s => s.ready && !s.on && !s.denied ? `<div class="note"><b>Υπενθυμίσεις:</b> μία 5 λεπτά πριν από κάθε ώρα, μόνο για ό,τι δεν έχει ✓. ${pushBtn('on', 'Άνοιξέ τες', 'btn wide')}</div>` : ''; // in the menu, until he opens them
const pushView = s => `<h3>Υπενθυμίσεις</h3>${s.on ? `<p>Ανοιχτές. Έρχεται μία 5 λεπτά πριν από κάθε ώρα του μενού, μόνο για ό,τι δεν έχει ✓. Φτάνει να ανοίγεις την εφαρμογή μία φορά την εβδομάδα.</p>${s.wrong ? '<p>Η τελευταία αλλαγή δεν έφυγε ακόμη. Ξαναδοκιμάζει μόνη της.</p>' : ''}<div class="row">${pushBtn('test', 'Στείλε μου μία τώρα')}${pushBtn('off', 'Κλείσ’ τες')}</div>`
  : s.denied ? `<p>Είναι κλειστές από το iPhone. Άνοιξε ${ios('Settings › Notifications', 'Ρυθμίσεις › Γνωστοποιήσεις')} › Γυμναστική, και βάλε το «${ios('Allow Notifications', 'Επιτρέπονται γνωστοποιήσεις')}». Μετά γύρνα εδώ.</p>`
  : s.ready ? `<p>Μία 5 λεπτά πριν από κάθε ώρα του μενού, μόνο για ό,τι δεν έχει ✓. Έρχεται και με την εφαρμογή κλειστή.</p>${pushBtn('on', 'Άνοιξε τις υπενθυμίσεις')}` : `<p>${window.claude.cloud.state().on ? 'Ετοιμάζονται. Θέλουν μία φορά σύνδεση στο ίντερνετ.' : 'Θέλουν πρώτα το αυτόματο αντίγραφο: πάτα την πρώτη γραμμή της οθόνης.'}</p>`}`;
async function doPush(k, b) {
  b.disabled = true;
  try { if (k === 'on') { await push.start(); toast(push.state().wrong ? 'Ανοιχτές. Ξεκινούν μόλις ανοίξεις την εφαρμογή με σύνδεση.' : 'Ανοιχτές. Η επόμενη θα έρθει στην ώρα της.'); } else if (k === 'test') { await push.test(); toast('Κλείδωσε το κινητό. Έρχεται σε 10 δευτερόλεπτα.'); } else { await push.stop(); toast('Έκλεισαν.'); } }
  catch (e) { toast(e.name === 'NotAllowedError' ? 'Το iPhone δεν έδωσε άδεια. Στις Οδηγίες γράφει πού ανοίγουν.' : 'Δεν υπάρχει σύνδεση. Δοκίμασε ξανά.'); }
  b.disabled = false; keep(renderFood);
}
function mealRow(P, i, slot, a, date) {
  const p = potOf(P, i, slot); if (!p) return '';
  const id = dishOf(P, i, slot, a), r = R[id], u = aged({ ...p, id }, p.uses.find(q => q.i === i && q.slot === slot), date), main = 'ld'.includes(slot), from = WDacc[mod(i - u.age, 7)];
  const note = spoilt(r, u) ? `έγινε ${from}${a?.[slot] ? '' : ' και δεν αντέχει τόσο: <span class="off">μην το φας</span>'}` : !main ? (!chilled(r.keeps_days, u) || (u.age && r.keeps_days > 5) ? 'από την κατάψυξη' : u.age ? 'έτοιμο από ' + from : `${r.minutes} λεπτά`) : !chilled(r.keeps_days, u) ? 'από την κατάψυξη' : u.age ? `έτοιμο από ${from}${r.rice && !chilled(1, u) ? ', το ρύζι από την κατάψυξη' : ''}` : r.type === 'quick' ? `${r.minutes} λεπτά` : 'φρέσκο';
  return `<li class="meal">${a ? tickBtn(slot, a[slot], SLOT[slot]) : ''}<button type="button" class="open" data-recipe="${id}" data-pot="${esc(p.key)}"><small>${SLOT[slot]}${slot === 'l' && works(date) ? ' στη δουλειά' : ''}, ${note}</small><b>${esc(r.name)}</b><span>${nf(r.n.kcal)} θερμίδες, ${nf(r.n.p)} γρ. πρωτεΐνη</span></button>${a?.[slot] ? '' : `<button type="button" class="text" data-swap="${esc(p.key)}" aria-label="Άλλαξε: ${esc(r.name)}">Άλλαξε</button>`}</li>`;
}
const cooksOf = (P, i) => Object.values(P).filter(p => p.cook === i && 'ld'.includes(p.uses[0].slot) && (i % 7 === 2 || i % 7 === 6));
const prepsOf = (P, i) => Object.values(P).filter(p => p.cook === i && 'bs'.includes(p.uses[0].slot) && p.uses.some(u => u.age)); // breakfasts and snacks made ahead
const WHEN = { b: ' πρωί', l: ' μεσημέρι', d: ' βράδυ', s: ' σνακ' };
const potCard = (p, on) => { const r = R[p.id], ice = p.uses.filter(u => !chilled(r.keeps_days, aged(p, u, addDays(on, u.age))) && r.freezes).length; return `<li><button type="button" class="open pot" data-recipe="${p.id}" data-pot="${esc(p.key)}"><b>${esc(r.name)}</b><span>${mer(p.uses.length)} το άτομο, ${r.active_minutes ? `${r.active_minutes} λεπτά στην κουζίνα από ${r.minutes} συνολικά` : r.minutes + ' λεπτά'}</span><span>Για: ${[...p.uses].sort((a, b) => a.age - b.age).map(u => WD[u.i % 7] + ' ' + dmy(addDays(on, u.age)) + WHEN[u.slot]).join(', ')}</span>${ice ? `<span class="up">${mer(ice)} το άτομο ${ice === 1 ? 'πάει' : 'πάνε'} στην κατάψυξη</span>` : r.keeps_days > 5 ? '<span class="up">Μπαίνει στην κατάψυξη</span>' : ''}</button><button type="button" class="btn" data-cookstart="${p.id}" data-pot="${esc(p.key)}" aria-label="Βήμα βήμα: ${esc(r.name)}">${'ld'.includes(p.uses[0].slot) ? 'Μαγείρεψέ το' : 'Φτιάξ’ το'}</button></li>`; };
const cookView = (cooks, preps, title, on) => `<section class="wrap cooking"><h2>${title}</h2>${cooks.length ? `<ul class="group cook">${cooks.map(p => potCard(p, on)).join('')}</ul>` : ''}${preps.length ? `<h3>${cooks.length ? 'Ετοίμασε και για' : 'Για'} πρωινό και σνακ</h3><ul class="group cook preps">${preps.map(p => potCard(p, on)).join('')}</ul>` : ''}</section>`;
const dateOf = q => addDays(early() ? START : addDays(today(), -todayIdx()), q); // the date of a menu day in the two weeks we are in
const dayNow = () => day ?? Math.max(0, todayIdx());
function menuTop(P) {
  const q = dayNow(), i = q % 14, date = dateOf(q), a = ateOn(date), t = dayTotal(P, i, a), now = eaten(P, i, a);
  return `<h1>${[`${WD[i % 7]} ${dmy(date)}`, date === today() && 'σήμερα', feast(date)].filter(Boolean).join(', ')}</h1>${early() || date > today() ? `<p class="lead">${nf(t.kcal)} θερμίδες και ${nf(t.p)} γρ. πρωτεΐνη το άτομο.</p>` : `<div class="eats">${eatBar('Θερμίδες', now.kcal, t.kcal)}${eatBar('Πρωτεΐνη', now.p, t.p, ' γρ.')}</div>`}`;
}
const eats = (P, d, q, date) => { const p = potOf(P, d, q); if (!p) return {}; const r = R[p.id], u = aged(p, p.uses.find(u => u.i === d && u.slot === q), date), bad = spoilt(r, u); return { r, bad, cold: !bad && !chilled(r.keeps_days, u), rice: !bad && riceOut(r, u) }; };
const starts = p => R[p.id].eve && ('ld'.includes(p.uses[0].slot) || p.uses.some(u => !u.age)), eveFor = (P, d) => Object.values(P).filter(p => p.cook === d && p.id !== p.key.split(':')[1] && starts(p)); // a dish that he changed to, and starts the evening before day d
const linesOf = L => L.length > 1 ? L.map(t => '• ' + esc(t)).join('<br>') : esc(L[0] || '');
const thawFor = (P, d, date) => [...'blsd'].flatMap(q => { const { r, cold, rice } = eats(P, d, q, date); return cold ? r.name + (rice ? ', μαζί με το ρύζι' : '') : rice && q === 'l' ? 'το ρύζι για ' + r.name : []; }); // what comes out of the freezer on the evening before day d
function menuView(P) {
  const n = dayNow(), i = n % 14, t = dayTotal(P, i, ateOn(dateOf(n))), m = F.menu[i], // n: from 14 on it is a day of the next two weeks
    thaw = thawFor(P, (i + 1) % 14, addDays(dateOf(n), 1)), soak = eveFor(P, (i + 1) % 14).map(p => R[p.id].name), late = eats(P, i, 'd', dateOf(n)), cooks = cooksOf(P, i), preps = prepsOf(P, i), from = TRIPS.find(q => q.days.includes(i)).cook, verb = cooks.length ? ['Μαγειρεύεις', 'μαγειρεύεις'] : ['Ετοιμάζεις', 'ετοιμάζεις'], date = dateOf(n);
  const cooked = addDays(date, -mod(i - from, 14)); // the Sunday or Wednesday that feeds the chosen day
  const a = early() || date > today() ? null : ateOn(date);
  const cell = q => { const k = q % 7, ck = k === 2 || k === 6; return `<button type="button" data-mday="${q}" aria-pressed="${q === n}" class="${q === todayIdx() ? 'now' : ''}${ck ? ' ck' : ''}" aria-label="${WD[k]} ${dmy(dateOf(q))}${q === todayIdx() ? ', σήμερα' : ''}${ck ? ', μέρα μαγειρέματος' : ''}">${day0(dateOf(q)).getDate()}</button>`; };
  return `<section class="wrap"><div class="cal" role="group" aria-label="Διάλεξε μέρα">${WD.map(n => `<span aria-hidden="true">${n.slice(0, 2)}</span>`).join('')}${Array.from({ length: 14 }, (_, q) => cell(n - i + q)).join('')}</div><p class="small mid"><i class="pan"></i>μέρα που μαγειρεύεις</p>${push?.state().can && date === today() ? pushOffer(push.state()) : ''}
${early() ? `<p class="note">Το μενού ξεκινά <b>Δευτέρα ${dmy(START)}</b>. Ψωνίζεις και μαγειρεύεις πρώτη φορά την <b>Κυριακή ${dmy(addDays(START, -1))}</b>, και τρως από αυτά ήδη το ίδιο βράδυ.</p>` : ''}</section>
<section class="wrap cols wide"><div><h2>${a ? 'Τι έφαγα' : 'Τι τρώω'}</h2>${date < today() ? '' : seg('off', free(date) ? 10 : 6, i % 7 < 5 ? [[6, 'Δουλειά, 06:00'], [10, 'Ρεπό, 10:00']] : [[6, 'Νωρίς, 06:00'], [10, 'Αργά, 10:00']], 'Πότε ξεκινά η μέρα', '')}<ul class="group meals">${[...[...'blsd'].map(q => [AT[q], 0, mealRow(P, i, q, a, date)]), ...byHour(m).map(j => [xAt(m, j), 0, extraRow(m.x[j], j, a)]), ...(date === today() ? WATER.map((t, w) => [t, 1, waterRow(w)]) : []), [AT.b, 2, creatineRow(a)]].filter(r => r[2]).sort((x, y) => x[0].localeCompare(y[0]) || x[1] - y[1]).map((r, k, l) => (k && l[k - 1][0] === r[0] ? '' : `<li class="at">${hours(date)[WATER.indexOf(r[0])]}</li>`) + r[2]).join('')}${(a?.other || []).map((o, k) => `<li class="meal"><span class="tick on">${TICK}</span><div class="open"><small>Κάτι άλλο</small><b>${esc(o.t || 'Εκτός μενού')}</b><span>${nf(o.kcal)} θερμίδες${o.p ? `, ${nf(o.p)} γρ. πρωτεΐνη` : ''}</span></div><button type="button" class="text" data-otherdel="${k}" aria-label="Σβήσε: ${esc(o.t || 'Εκτός μενού')}">Σβήσε</button></li>`).join('')}</ul>${a ? '<button type="button" class="btn wide" data-other>Έφαγα κάτι άλλο</button>' : ''}${thaw.length ? `<p class="note"><b>Για αύριο:</b> βάλε απόψε από την κατάψυξη στο ψυγείο${thaw.length > 1 ? ':<br>' + linesOf(thaw) : ' ' + linesOf(thaw) + '.'}</p>` : ''}${soak.length ? `<p class="note"><b>Ξεκίνα απόψε:</b>${soak.length > 1 ? '<br>' : ' '}${linesOf(soak)}</p>` : ''}${late.rice && !late.cold ? '<p class="note"><b>Για το βραδινό:</b> βάλε το πρωί το ρύζι του από την κατάψυξη στο ψυγείο.</p>' : ''}</div>
<div><h2>Όλη η μέρα</h2>${goals(t)}<p class="small">Αν φας όλο το μενού. Ανά άτομο, χωρίς το αλάτι που προσθέτεις εσύ.</p></div></section>
${cooks.length || preps.length ? cookView(cooks, preps, n === todayIdx() ? `Σήμερα ${verb[1]}` : `${verb[0]} ${WDacc[i % 7]} ${dmy(date)}`, date) : ''}${from === i ? '' : cookView(cooksOf(P, from), prepsOf(P, from), `${cooked < START ? 'Πρώτο μαγείρεμα' : 'Μαγείρεμα'}: ${WD[from % 7]} ${dmy(cooked)}`, cooked)}`;
}
async function setAte(patch, date = dateOf(dayNow())) { const k = 'ate-' + date, a = { ...(S.state[k] || {}), ...patch }; const saved = save('state', k, a); keep(renderFood); return saved; }
const OTHER = [['Σνακ ή γλυκό', 250], ['Φαστ φουντ', 800], ['Εστιατόριο', 1300]];
const otherSheet = () => `<h2 id="sheetTitle">Έφαγα κάτι άλλο</h2><p class="sub">Διάλεξε περίπου πόσο ήταν.</p><div class="group">${OTHER.map(([t, v]) => `<button type="button" class="open line" data-otheradd="${t}:${v}"><b>${t}</b><span>περίπου ${nf(v)} θερμίδες</span></button>`).join('')}</div>
<form id="otherForm" novalidate><h3>Ή γράψε το εσύ</h3><label class="f">Τι ήταν<input id="oName" maxlength="60" autocomplete="off"></label><div class="grid2"><label class="f">Θερμίδες<input id="oKcal" inputmode="numeric" autocomplete="off"></label><label class="f">Πρωτεΐνη (γρ.), αν την ξέρεις<input id="oP" inputmode="numeric" autocomplete="off"></label></div><p class="err" id="oErr" role="alert"></p><button class="main wide">Πρόσθεσέ το</button></form>`;
async function addOther(t, kcal, p) { const date = open[1], other = [...(ateOn(date).other || []), { t, kcal, ...(p ? { p } : {}) }]; closeSheet(); if (await setAte({ other }, date)) toast(date === dateOf(dayNow()) ? 'Μπήκε στη μέρα.' : `Μπήκε στις ${dmy(date)}.`); }
function saveOther() {
  const v = parse($('#oKcal').value), p = parse($('#oP').value), err = t => { $('#oErr').textContent = t; };
  if (!(v >= 1 && v <= 5000)) return err('Θερμίδες: γράψε αριθμό από 1 ως 5.000, π.χ. 400.');
  if (p !== null && !(p >= 0 && p <= 300)) return err('Πρωτεΐνη: γράψε αριθμό από 0 ως 300, ή άφησέ το κενό.');
  addOther($('#oName').value.trim(), v, p);
}
const shopOf = (P, sel = shopSel) => { const order = [...TRIPS].sort((a, b) => tripDate(a) < tripDate(b) ? -1 : 1), t = order.find(q => q.cook === sel) || order[0], date = tripDate(t), { done = {}, n: ppl = 1 } = S.state['shop-' + date] || {}, list = shopping(P, t, ppl), all = list.flatMap(q => q.items), n = all.filter(q => done[q.id]).length; return { order, t, date, done, ppl, list, all, n }; };
const HOME = 'αλάτι, πιπέρι, χαρτί κουζίνας, αλουμινόχαρτο, λαδόκολλα, μεμβράνη, σακουλάκια τροφίμων και υγρό πιάτων'; // what the steps want and is no ingredient
const eves = (P, date) => eveFor(P, mod(between(START, date), F.menu.length)).filter(p => 'ld'.includes(p.uses[0].slot)); // of the cooking of this day, what starts the evening before
const buyOn = (date, P) => { if (date > today() && eves(P, date).length) date = addDays(date, -1); while (SHUT[date]) date = addDays(date, -1); return date; }, named = (date, W = WD) => `${W[mod(between(START, date), 7)]} ${dmy(date)}`; // the day he shops for the cooking of this date: the last open day, and the evening before when something starts then
const shopTop = P => { const { n, all, date } = shopOf(P); return `<h1>Λίστα αγορών</h1><p class="lead">${named(buyOn(date, P))}</p><div class="eats"><div class="eat"><p><span>Στο καλάθι</span><span><b>${n}</b> από ${all.length}</span></p><i><u style="width:${n / all.length * 100}%"></u></i></div></div>`; };
const tight = s => esc(s).replace(/(\d) (?=γρ|κιλ|ml|λίτρ)/g, '$1&nbsp;'); // «600 γρ.» stays on one line
// A photo of each product (owner 31/12), from the site of the shop. None is in our files, because they are the shop's: the phone keeps them for where there is no signal (phone/sw.js)
const shot = c => c > 0 ? `https://www.alphamega.com.cy/Files/Images/Products/${c}.jpg` : c, photo = (c, how = '') => `<img src="${shot(c)}" alt="" crossorigin="anonymous"${how}>`;
function photoSheet(id) { const q = shopOf(pots()).all.find(q => q.id === id); return `<h2 id="sheetTitle">${esc(q.n)}</h2><p>${esc(q.q)}</p>${q.buy.map((b, i) => `${i ? '<h3>Αν λείπει</h3>' : ''}<figure class="product">${q.pic[i] ? photo(q.pic[i]) : ''}<figcaption>${esc(b)}</figcaption></figure>`).join('')}`; }
addEventListener('error', e => { const q = e.target; if (q.again) { q.again = false; q.src = q.src; } else { const b = q.closest?.('.snap, .product img'); if (b) b.hidden = true; } }, true); // a photo that does not come, or not in 10 seconds (phone/sw.js), leaves the line as it was without it
const had = new Set(), not = new Set(); let having = false; // not: the ones that did not come. They are asked again when he comes back to the app
async function stock() { // all the photos of the list, one by one, as soon as the app opens: also of what he takes when something is missing
  if (having || !F || !navigator.serviceWorker?.controller) return; having = true;
  for (let c; c = shopOf(pots()).all.flatMap(q => q.pic).find(c => c && !had.has(c) && !not.has(c));) await fetch(shot(c)).then(r => r.blob()).then(() => had.add(c), () => not.add(c));
  having = false;
}
navigator.serviceWorker?.addEventListener('controllerchange', stock); // the very first time, the service worker comes after the list
function shopView(P) {
  const { order, t, date, done, ppl, list } = shopOf(P), on = buyOn(date, P);
  return `<section class="wrap"><div class="pills trips" role="group" aria-label="Ποια αγορά">${order.map(q => `<button type="button" data-trip="${q.cook}" aria-pressed="${q === t}">${named(buyOn(tripDate(q), P))}</button>`).join('')}</div>
${on < date ? `<p class="note">${SHUT[date] ? `Τα καταστήματα είναι κλειστά ${named(date, WDacc)} (${SHUT[date]})` : `Ετοιμασία από το προηγούμενο βράδυ: ${eves(P, date).map(p => esc(R[p.id].name)).join(', ')}`}. Ψώνισε ${named(on, WDacc)}.</p>` : ''}<p>Για το μαγείρεμα της ${t.cook % 7 === 6 ? 'Κυριακής' : 'Τετάρτης'} ${dmy(date)} και όσα τρως από ${WD[t.days[0] % 7]} ως ${WD[t.days.at(-1) % 7]}, και την ${t.cook % 7 === 6 ? 'Τετάρτη' : 'Κυριακή'} ως τις ${hours(addDays(date, t.cook % 7 === 6 ? 3 : 4))[2]}.</p>${howMany('shop', ppl, ppl === 1 ? '1 άτομο' : ppl + ' άτομα')}
<div class="aisles">${list.map(a => `<div><h3>${esc(a.name)}</h3><ul class="group shop">${a.items.map(q => `<li><label><input type="checkbox" id="c_${q.id}" data-shop="${date}:${q.id}" ${done[q.id] ? 'checked' : ''}><span><b>${esc(q.n)}</b> ${esc(q.q)}<span class="buy">${tight(q.buy[0])}</span>${q.buy[1] ? `<small>Αν λείπει: ${tight(q.buy[1])}</small>` : ''}</span></label>${q.pic[0] ? `<button type="button" class="snap" data-photo="${q.id}" aria-label="Φωτογραφία: ${esc(q.n)}">${photo(q.pic[0], ' loading="lazy"')}</button>` : ''}</li>`).join('')}</ul></div>`).join('')}</div>
<p class="small">Στις κονσέρβες με όσπρια τα γραμμάρια είναι χωρίς το νερό: το κουτί γράφει 400 γρ.</p><p class="small">Αν δεν έχεις στο σπίτι: ${HOME}.</p><button type="button" class="btn wide" id="copyList">Αντιγραφή της λίστας</button></section>`;
}
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const recCard = r => `<li><button type="button" class="open" data-recipe="${r.id}"><b>${esc(r.name)}</b><span>${nf(r.n.kcal)} θερμίδες, ${nf(r.n.p)} γρ. πρωτεΐνη, ${nf(r.n.sat, 1)} γρ. κορεσμένα</span><span>${r.active_minutes && r.active_minutes < r.minutes ? `${r.active_minutes} λεπτά στην κουζίνα, ${r.minutes} συνολικά` : r.minutes + ' λεπτά'}</span></button></li>`;
const recList = () => { const q = plain(find.trim()), l = F.recipes.filter(r => q ? plain(r.name + ' ' + r.ingredients.map(i => i.gr).join(' ')).includes(q) : r.type === kind); return l.length ? l.map(recCard).join('') : '<li class="empty">Καμία συνταγή με αυτό. Δοκίμασε ένα υλικό, π.χ. «ρεβίθια».</li>'; };
const recView = () => `<section class="wrap"><label class="f">Ψάξε με όνομα ή υλικό<input id="find" type="search" value="${esc(find)}" autocomplete="off"></label><div class="pills" role="group" aria-label="Είδος">${Object.entries(TYPE).map(([k, v]) => `<button type="button" data-kind="${k}" aria-pressed="${!find && k === kind}">${v}</button>`).join('')}</div><ul class="group recipes" id="recList">${recList()}</ul></section>`;
const tipsView = () => `<section class="wrap cols"><div><h2>Οι στόχοι της ημέρας</h2><ul class="group rules"><li><b>Περίπου ${nf(GOAL.kcal)}</b> θερμίδες</li><li><b>130–175 γρ.</b> πρωτεΐνη</li><li><b>Κάτω από 7%</b> των θερμίδων από κορεσμένα λιπαρά</li><li><b>Τουλάχιστον 30 γρ.</b> φυτικές ίνες</li><li><b>8 ποτήρια</b> νερό, στις ώρες του μενού</li></ul>
<h3>Κάθε 3 εβδομάδες</h3><p>Αν έχασες πάνω από 1 κιλό, πρόσθεσε μια φέτα ψωμί και ένα φρούτο τη μέρα. Αν πήρες πάνω από 1 κιλό και μεγάλωσε και η μέση, βγάλε το ψωμί με ταχίνι ή τη σοκολάτα. Τις πρώτες 6 εβδομάδες με κρεατίνη, μόνο αν πήρες πάνω από 2. Σου το λένε και οι Μετρήσεις.</p>
<h3>Την πρώτη εβδομάδα</h3><p>Αν δεν τρως συχνά όσπρια, βάλε τη μισή ποσότητα και πίνε νερό.</p><h3>Νερό</h3><p>Περισσότερο στη ζέστη ή όταν ιδρώνεις, ώστε τα ούρα να είναι ανοιχτό κίτρινο. Αν χάσεις ένα ποτήρι, πίνεις το επόμενο στην ώρα του, όχι δύο μαζί. Μετά τις 19:00 πίνεις όταν διψάς.</p>${push?.state().can ? pushView(push.state()) : phone ? '<p>Οι 8 ώρες του μενού μπαίνουν στο Ημερολόγιο του iPhone, με ειδοποίηση 5 λεπτά πριν από καθεμία.</p><a class="btn" href="ypenthymiseis.ics" target="_blank" rel="noopener">Υπενθυμίσεις στο ημερολόγιο</a><p class="small">Αν δεν έρθει ειδοποίηση: άνοιξε κάθε ώρα στο Ημερολόγιο, βάλε ειδοποίηση 5 λεπτά πριν, και διάλεξε να ισχύει για όλες τις επόμενες.</p>' : ''}</div>
<div><h2>Στο ψυγείο και στην κατάψυξη</h2><ul class="group rules"><li><b>Μαγειρεμένο φαγητό:</b> από το ψυγείο ως το μεσημεριανό της μεθεπόμενης μέρας. Μαγειρεύεις Κυριακή, τρως από το ψυγείο ως το μεσημεριανό της Τρίτης. Οι άλλες μερίδες πάνε στην κατάψυξη μόλις κρυώσουν, μέσα σε 1 με 2 ώρες.</li><li><b>Ξεπάγωμα:</b> στο ψυγείο από το προηγούμενο βράδυ. Φάε το μέσα σε 24 ώρες. Αν είναι ακόμη παγωμένο, βάλ’ το στα μικροκύματα στο ξεπάγωμα, αμέσως πριν το ζεστάνεις.</li><li><b>Φαγητό για τη δουλειά:</b> πάρ’ το κρύο, κατευθείαν από το ψυγείο, σε ισοθερμική τσάντα με παγοκύστη, και βάλ’ το στο ψυγείο της δουλειάς μόλις φτάσεις. Έξω από το ψυγείο, χωρίς πάγο, το πολύ 2 ώρες.</li><li><b>Ρύζι:</b> κρύωσέ το μέσα σε 1 ώρα και φάε το ως το μεσημεριανό της επόμενης μέρας. Τις άλλες μερίδες βάλ’ τες στην κατάψυξη.</li><li><b>Κατεψυγμένα μούρα:</b> βράσ’ τα 1 λεπτό πριν τα φας, και όταν μπαίνουν σε κρύο φαγητό.</li><li><b>Ζέσταμα:</b> μία φορά, μέχρι να αχνίζει παντού. Στα μικροκύματα βάλε δύο λεπτά, ανακάτεψε και συνέχισε ένα λεπτό κάθε φορά.</li><li><b>Ωμό κρέας ή ψάρι που περίσσεψε:</b> στην κατάψυξη την ίδια μέρα, σε κλειστό σακουλάκι. Αν ήταν κατεψυγμένο και ξεπάγωσε, μην το ξαναπαγώσεις ωμό: μαγείρεψέ το.</li><li><b>Ανοιγμένη κονσέρβα:</b> άδειασέ τη σε τάπερ, στο ψυγείο, και φάε ό,τι έμεινε μέσα σε 2 μέρες.</li><li><b>Θερμοκρασία:</b> το ψυγείο στους 0 με 5 βαθμούς, η κατάψυξη στους −18 ή πιο κάτω.</li></ul>
<h3>Κρεατίνη</h3><ul class="group rules"><li><b>3 με 5 γρ. κάθε μέρα,</b> και τις μέρες χωρίς γυμναστήριο, σε νερό ή γιαούρτι.</li><li><b>Ποια:</b> σκέτη μονοϋδρική κρεατίνη. Τα 300 γρ. φτάνουν για 2 με 3 μήνες.</li><li><b>Πριν ξεκινήσεις:</b> κάνε ανάλυση αίματος, μαζί με την κρεατινίνη (δείχνει πώς δουλεύουν τα νεφρά), και πες στον γιατρό σου ότι θα παίρνεις κρεατίνη. Αν έχεις πρόβλημα στα νεφρά ή παίρνεις φάρμακα, περίμενε να σου πει ναι.</li><li><b>Τον πρώτο μήνα</b> η ζυγαριά ανεβαίνει περίπου 1 κιλό. Είναι νερό, όχι λίπος.</li></ul>
<h3>Στα ψώνια</h3><p>Κονσέρβες χωρίς αλάτι και ανάλατοι ξηροί καρποί. Κανένα άλλο συμπλήρωμα πριν ρωτήσεις τον γιατρό σου.</p></div></section>`;
function renderFood() {
  const el = $('#diatrofi');
  if (!F) { el.innerHTML = '<header class="band"><div class="wrap"><h1>Διατροφή</h1><p class="lead">Φορτώνω το μενού…</p></div></header>'; return; }
  const P = pots(), was = new Map($$('.snap').map(b => [b.dataset.photo, b]));
  el.innerHTML = `<header class="band"><div class="wrap">${seg('food', foodView, [['menu', 'Μενού'], ['shop', 'Αγορές'], ['recipes', 'Συνταγές'], ['tips', 'Οδηγίες'], ['arxeio', 'Αρχείο']], 'Μέρος της διατροφής')}${{ menu: menuTop, shop: shopTop, recipes: () => `<h1>${F.recipes.length} συνταγές</h1><p class="lead">Όλες εύκολες, με λίγα κορεσμένα λιπαρά.</p>`, tips: () => '<h1>Οδηγίες</h1><p class="lead">Οι στόχοι σου, πώς φυλάς το φαγητό και η κρεατίνη.</p>', arxeio: () => `<h1>Αρχείο</h1><p class="lead">${early() ? `Ξεκινά Δευτέρα ${dmy(START)}, μαζί με το μενού.` : foodWeek()}</p>` }[foodView](P)}</div></header>${{ menu: menuView, shop: shopView, recipes: recView, tips: tipsView, arxeio: foodArch }[foodView](P)}`;
  for (const b of $$('.snap')) if (was.has(b.dataset.photo)) b.replaceWith(was.get(b.dataset.photo)); // the same picture stays in its place: a new one would blink at every tick
  stock();
  if (S.ready) push?.plan(ahead()); // not before the records are here: everything would look undone
}
const ingName = (i, k) => `${esc(i.gr)}${i.note && !/\d/.test(i.note) ? ', ' + esc(i.note) : ''}${/^egg, whole/.test(i.en) ? ` (${count(i.g * k / 50, 'αυγό', 'αυγά')})` : ''}`;
const keeps = r => `Κρατά ${r.keeps_days > 5 ? 'έναν μήνα στην κατάψυξη' : `στο ψυγείο ως το μεσημεριανό της ${r.keeps_days > 1 ? 'μεθ' : ''}επόμενης μέρας`}${r.freezes && r.keeps_days <= 5 ? ' και μπαίνει στην κατάψυξη' : ''}.${r.rice && r.keeps_days > 1 ? ' Το ρύζι κρατά ως το μεσημεριανό της επόμενης μέρας· για πιο μετά, σε δικό του μικρό τάπερ στην κατάψυξη.' : ''}${r.ingredients.some(i => /κονσέρβα|ελτέ/.test(i.gr)) ? ' Ό,τι έμεινε από ανοιγμένη κονσέρβα κρατά 2 μέρες στο ψυγείο, σε τάπερ.' : ''}`;
let want = 1; // the portions of the recipe on screen; a dish on the fire keeps its own
const farthest = o => Math.max(o.far || 0, o.step); // of its steps: he may be looking at an older one again. The version before this one did not keep it
const going = (r, key) => { const o = cook()?.d[r]; return o && farthest(o) <= R[r].steps.length && (!key || key === (o.key || potNow(r))) ? o : null; }; // this cooking is open, and he has not finished it. From the list, without a day: the one that he would make now
function setServings(dir) {
  const c = cook(), here = open[0] === 'cook', id = here ? c.r : open[1], o = here ? c.d[id] : going(id, open[2]), n = Math.min(20, (o?.n || want) + dir), y = sheet.scrollTop;
  if (o) setCook({ ...c, d: { ...c.d, [id]: { ...o, n } } }); else want = n;
  showSheet(...open); sheet.scrollTop = y;
}
// The pots and the times of these recipes are for four
const smaller = (r, n) => r.type === 'batch' && n < r.portions ? '<p class="small">Λίγες μερίδες στεγνώνουν πιο γρήγορα: πάρε μικρότερη κατσαρόλα ή ταψί και κοίτα το φαγητό 5 λεπτά νωρίτερα.</p>' : '';
function recipeSheet(id, key) { // the pot holds another dish if the menu changed after this one was eaten
  const r = R[id], q = pots()[key], p = q?.id === id && q, n = going(id, key)?.n || want, k = n / r.portions;
  return `<h2 id="sheetTitle">${esc(r.name)}</h2><p class="sub">${r.active_minutes && r.active_minutes < r.minutes ? `${r.active_minutes} λεπτά στην κουζίνα, ${r.minutes} συνολικά` : r.minutes + ' λεπτά'}.${p ? ` Το μενού έχει ${mer(p.uses.length)} το άτομο.` : ''}</p>
<button type="button" class="main wide" data-cookstart="${id}" data-pot="${esc(key || '')}">${r.type === 'batch' || r.type === 'quick' ? 'Μαγείρεψέ το' : 'Φτιάξ’ το'} βήμα βήμα</button>
<dl class="nut"><div><dt>Θερμίδες</dt><dd>${nf(r.n.kcal)}</dd></div><div><dt>Πρωτεΐνη</dt><dd>${nf(r.n.p)} γρ.</dd></div><div><dt>Κορεσμένα</dt><dd>${nf(r.n.sat, 1)} γρ.</dd></div><div><dt>Ίνες</dt><dd>${nf(r.n.fib)} γρ.</dd></div></dl><p class="small">Ανά μερίδα.</p>
<h3>Υλικά</h3>${howMany('dish', n, mer(n))}${smaller(r, n)}<ul class="ing">${r.ingredients.map(i => `<li><span>${ingName(i, k)}</span><b>${g(i.g * k)}</b></li>`).join('')}</ul>
<h3>Εκτέλεση</h3><ol class="steps">${r.steps.map(s => `<li>${esc(amt(s, k))}</li>`).join('')}</ol>
<p><a class="btn" href="https://www.youtube.com/watch?v=${r.video}" target="_blank" rel="noopener">Δες βίντεο στο YouTube</a></p><p class="small">${r.videoNote ? esc(r.videoNote) + ' ' : ''}Ποσότητες, βήματα και χρόνους κράτα από τη συνταγή.</p>
<p><b>Για αλλαγή:</b> ${esc(r.tip)}</p>
<p class="small">${keeps(r)} Αρχική συνταγή: ${link(r.source_name, r.source_url)}.</p>`;
}
function swapSheet(key) {
  const P = pots(), p = P[key], n = dayNow(), own = p.uses.find(u => u.i === n % 14)?.age || 0, ate = u => ateOn(dateOf(n + u.age - own)), now = R[p.id], list = F.recipes.filter(r => r.id !== p.id && fits(r, p, P)).map(r => { const Q = pots({ ...(S.state.menu?.swaps || {}), [key]: r.id }); return { ...r, good: p.uses.every(u => Object.values(inGoals(dayTotal(Q, u.i, ate(u)))).every(Boolean)) }; }).sort((a, b) => b.good - a.good || Math.abs(a.n.kcal - now.n.kcal) - Math.abs(b.n.kcal - now.n.kcal));
  return `<h2 id="sheetTitle">Τι θες αντί για αυτό;</h2><p class="sub">${esc(now.name)}, ${nf(now.n.kcal)} θερμίδες</p><p>${p.uses.length > 1 ? `Το τρως σε ${p.uses.length} γεύματα (${p.uses.map(u => WD[u.i % 7] + (new Set(p.uses.map(q => q.i > 6)).size > 1 ? ' της εβδομάδας ' + (u.i > 6 ? 2 : 1) : '')).join(', ')}) και αλλάζει σε όλα. ` : ''}${p.uses.some(u => R[ate(u)[u.slot]]) ? 'Όσα σημείωσες ότι έφαγες μένουν όπως είναι. ' : ''}Αλλάζει μαζί και η λίστα αγορών.</p>${p.id !== p.orig ? `<button type="button" class="btn wide" data-setswap="${esc(key)}:">Γύρνα στο αρχικό: ${esc(R[p.orig].name)}</button>` : ''}
<ul class="group recipes one">${list.map(r => `<li><button type="button" class="open" data-setswap="${esc(key)}:${r.id}"><b>${esc(r.name)}</b><span>${nf(r.n.kcal)} θερμίδες, ${nf(r.n.p)} γρ. πρωτεΐνη, ${r.active_minutes || r.minutes} λεπτά στην κουζίνα</span>${r.eve ? `<span>Θέλει ετοιμασία από το προηγούμενο βράδυ${'ld'.includes(p.uses[0].slot) && [2, 6].includes(p.cook % 7) ? ': ψώνισε μία μέρα πριν' : ''}</span>` : ''}${r.good ? '' : '<span class="off">Βγάζει τη μέρα έξω από τους στόχους</span>'}</button></li>`).join('')}</ul>`;
}
async function setSwap(v) {
  const at = v.lastIndexOf(':'), key = v.slice(0, at), id = v.slice(at + 1), was = S.state.menu?.swaps?.[key], put = q => { const swaps = { ...(S.state.menu?.swaps || {}) }; q ? swaps[key] = q : delete swaps[key]; return save('state', 'menu', { swaps }); };
  if (await put(id)) { closeSheet(); renderFood(); toast(id ? 'Άλλαξε το μενού και η λίστα αγορών.' : 'Γύρισε στο αρχικό.', () => put(was).then(renderAll)); }
}

// ---------- Cooking: one step at a time ----------
// state/cook: { r: the dish on screen, d: { dish: { key, step, far: the furthest step, on: the day it was cooked, have, n: portions } }, timers: [{ r, s, text, end }], at }. Kept for 12 hours, because a phone may close the page
const cook = () => { const c = S.state.cook; return c?.d?.[c.r]?.n && R[c.r] && Date.now() - c.at < 432e5 ? c : null; };
const cooking = () => { const { r, d, timers } = S.state.cook || {}; return JSON.stringify([r, d, timers]); }; // to see if it changed elsewhere while its sheet is open
function setCook(c) { S.state.cook = { ...c, at: Date.now() }; if (S.ready) save('state', 'cook', S.state.cook); }
const setDish = (r, patch) => { const c = S.state.cook; setCook({ ...c, r, d: { ...c.d, [r]: { ...c.d[r], ...patch } } }); };
function startCook(r, key) {
  bell(); const c = cook() || { d: {}, timers: [] }, o = going(r, key);
  setCook({ r, d: { ...c.d, [r]: o || { key: key || potNow(r), step: 0, have: {}, n: want } }, timers: c.timers.filter(t => o || t.r !== r) }); showSheet('cook');
}
// He opened the recipe from the list, which has no day: it is today's cooking of this dish, or an older one that still has a meal to come, or tomorrow's. The first that was not made, and of two on the same day the one that he eats first. One with no meal left goes last: a meal is behind him when it has its ✓, or when the next one comes
function potNow(id) {
  const L = F.menu.length, ago = p => mod(todayIdx() - p.cook, L), real = p => ago(p) === L - 1 ? -1 : ago(p); // L - 1: its day is tomorrow
  const next = p => Math.min(...p.uses.filter(u => u.age > real(p) || u.age === real(p) && !ateOn(today())[u.slot] && turnNow() < { b: 3, l: 5, s: 7, d: 8 }[u.slot]).map(u => u.age * 4 + 'blsd'.indexOf(u.slot))); // the numbers: the place in WATER of the meal after it
  return Object.values(pots()).filter(p => p.id === id && (!ago(p) || next(p) < Infinity) && !made(p, real(p))).sort((a, b) => (next(a) === Infinity) - (next(b) === Infinity) || ago(a) - ago(b) || next(a) - next(b))[0]?.key || '';
}
function markCooked(r) {
  const { key, on = today() } = S.state.cook.d[r], k = 'cooked-' + on, it = (key || potNow(r)) + ':' + r;
  if (S.ready) save('state', k, { r: [...(S.state[k]?.r || []).filter(q => q !== it), it] });
}
function endCook(r) { // the other dishes and their timers go on
  const c = S.state.cook, d = { ...c.d }, timers = c.timers.filter(t => t.r !== r); if (!d[r].on) markCooked(r); delete d[r]; const left = Object.keys(d)[0]; // without a day: left on its last page in the version before this one
  if (left) { setCook({ ...c, r: left, d, timers }); showSheet('cook'); } else { delete S.state.cook; if (S.ready) save('state', 'cook', null); closeSheet(); }
}
const short = r => R[r].name.split(/ με | και |,| \(/)[0];
const timesIn = s => [...s.matchAll(/(\d+)(?:[–-](\d+))? λεπτ(?:ά|ό)(?![α-ωά-ώ])/g)].map(m => ({ min: +m[1], text: m[0] }));
function cookSheet() {
  const c = cook(); if (!c) return ''; const r = R[c.r], { key, step: i, have, on, n } = c.d[c.r], N = r.steps.length, p = pots()[key || potNow(c.r)], q = p?.id === c.r ? p : null, k = n / r.portions, names = Object.keys(c.d), got = r.ingredients.filter((_, j) => have[j]).length;
  const list = `<ul class="shop">${r.ingredients.map((x, j) => `<li><label><input type="checkbox" data-have="${j}" ${have[j] ? 'checked' : ''}><span><b>${ingName(x, k)}</b> <span class="nb">${g(x.g * k)}</span></span></label></li>`).join('')}</ul>`;
  const at = i > N && on || refDay(), lead = q && mod(q.cook - between(START, at), 14), L = q && lead < 2 ? q.uses.map(u => ({ ...u, age: u.age + lead })) : [], days = f => L.filter(f).sort((a, b) => a.age - b.age).map(u => WD[u.i % 7] + ' ' + dmy(addDays(at, u.age)) + WHEN[u.slot]).join(', '), plan = L.length && n % L.length === 0, where = f => plan ? days(f) : '', bad = days(u => spoilt(r, u)), cold = u => !chilled(r.keeps_days, u) || r.keeps_days > 5, fridge = where(u => u.age && !cold(u)), frozen = where(u => cold(u) && !spoilt(r, u)), rice = where(u => riceOut(r, u) && !spoilt(r, u)), eatNow = plan && at === refDay() && L.find(u => !u.age && !cold(u));
  const view = i === 0 ? `${bad && !starts(q) ? `<p class="note"><b>Στο μενού είναι για αύριο.</b> Αν το φτιάξεις σήμερα, δεν αντέχει ως: ${bad}. Καλύτερα φτιάξε το αύριο.</p>` : ''}${howMany('dish', n, mer(n))}<p class="small">${q ? `Το μενού έχει ${mer(q.uses.length)} το άτομο. ` : ''}<span id="got">${got}</span> από ${r.ingredients.length} έτοιμα.</p>${smaller(r, n)}<div class="group">${list}</div>`
    : i > N ? `<h3>${n > 1 ? `Μοίρασέ το σε ${n} μερίδες` : 'Μία μερίδα'}</h3><div class="group say">${eatNow ? `<p><b>Για σήμερα${WHEN[eatNow.slot]}:</b> μία μερίδα το άτομο.</p>` : ''}${fridge ? `<p><b>Στο ψυγείο:</b> ${fridge}.</p>` : ''}${frozen ? `<p><b>Στην κατάψυξη:</b> ${frozen}.</p>` : ''}${bad ? `<p><b>Δεν αντέχει ως:</b> ${bad}. Για τότε φτιάξε κάτι άλλο.</p>` : ''}${rice ? `<p><b>Το ρύζι</b> για ${rice}: σε δικό του μικρό τάπερ, στην κατάψυξη.</p>` : ''}<p>${keeps(r)}</p></div>`
    : `<p class="stp">${esc(amt(r.steps[i - 1], k))}</p>${timesIn(r.steps[i - 1]).map((t, j) => c.timers.some(z => z.r === c.r && z.s === i && z.j === j) ? '' : `<button type="button" class="btn wide" data-timer="${j}">Χρονόμετρο: ${t.text}</button>`).join('')}`;
  return `<header class="band">${names.length > 1 ? seg('dish', c.r, names.map(z => [z, short(z)]), 'Τι μαγειρεύεις') : ''}<p class="day">${esc(r.name)}</p><h2 id="sheetTitle">${i === 0 ? 'Μάζεψε τα υλικά' : i > N ? 'Έτοιμο' : `Βήμα ${i} από ${N}`}</h2><div class="dots" aria-hidden="true">${r.steps.map((_, j) => `<i${j < i ? ' class="y"' : ''}></i>`).join('')}</div></header>
<div class="pad">${c.timers.map((t, j) => `<div class="tm"><b data-end="${t.end}" data-done="Τέλος"></b><span>${t.r === c.r ? 'Βήμα' : esc(short(t.r)) + ', βήμα'} ${t.s}<small>${t.text}</small></span><button type="button" data-tmore="${j}" aria-label="Ένα λεπτό ακόμη">+1′</button><button type="button" data-tstop="${j}" aria-label="Κλείσε το χρονόμετρο">${TICK}</button></div>`).join('')}${view}
${i > 0 && i <= N ? `<details class="ings"><summary>Υλικά</summary>${list}</details>` : ''}${i === 0 ? `<p class="small">Πώς ζυγίζεις: βάλε στη ζυγαριά το άδειο μπολ, πάτα το κουμπί μηδενισμού (0 ή TARE) και ρίξε το υλικό. Για άλλο υλικό στο ίδιο μπολ, πάτα το ξανά πρώτα. Μετά από ωμό κρέας, ψάρι ή αυγό: πέτα τη συσκευασία μόλις αδειάσει και τα τσόφλια, σκούπισε ζυγαριά και πάγκο με χαρτί και υγρό πιάτων, και πλύνε τα χέρια σου. Όπου λέει «πλύνε», θέλει ζεστό νερό και υγρό πιάτων, και τα χέρια σαπούνι. Μαζί με τον νεροχύτη πλένεις και τη βρύση.</p><p class="small">${navigator.wakeLock ? 'Η οθόνη μένει αναμμένη όσο μαγειρεύεις, για να ακούς τα χρονόμετρα.' : 'Αυτή η συσκευή μπορεί να σβήνει την οθόνη, και τότε τα χρονόμετρα δεν ακούγονται.'}</p>` : ''}</div>
<div class="nav2">${i ? `<button type="button" class="btn" data-step="${i - 1}">Πίσω</button>` : ''}<button type="button" class="main" ${i > N ? 'data-cookend' : `data-step="${i + 1}"`}>${i === 0 ? 'Ξεκίνα' : i === N ? 'Τελείωσα' : i > N ? 'Κλείσε τη συνταγή' : 'Επόμενο βήμα'}</button></div>`;
}

// ---------- Archive: a calendar that fills itself from what was saved ----------
// The day's own record, state/day-<date>: acts, what else was done ({ k: work, cardio, other or gym without sets; t: its name; min; day; for cardio where: treadmill or outside, kmh, incline }), and a note
const KIND = { gym: 'Γυμναστήριο', work: 'Πρωί στη δουλειά', cardio: 'Αερόβιο', other: 'Άλλο' }, SHORT = { gym: 'γυμναστήριο', work: 'πρωί', cardio: 'αερόβιο', other: 'άλλο' };
// «Περπάτημα στον διάδρομο, 5,5 km/h, κλίση 8%» or «Περπάτημα έξω» (owner 28/12)
const cardioName = a => [a.t + ({ treadmill: ' στον διάδρομο', outside: ' έξω' }[a.where] || ''), a.kmh != null && nf(a.kmh, 2) + ' km/h', a.incline != null && `κλίση ${nf(a.incline, 2)}%`].filter(Boolean).join(', ');
const MONTH = ['Ιανουάριος', 'Φεβρουάριος', 'Μάρτιος', 'Απρίλιος', 'Μάιος', 'Ιούνιος', 'Ιούλιος', 'Αύγουστος', 'Σεπτέμβριος', 'Οκτώβριος', 'Νοέμβριος', 'Δεκέμβριος'];
const MONTHof = ['Ιανουαρίου', 'Φεβρουαρίου', 'Μαρτίου', 'Απριλίου', 'Μαΐου', 'Ιουνίου', 'Ιουλίου', 'Αυγούστου', 'Σεπτεμβρίου', 'Οκτωβρίου', 'Νοεμβρίου', 'Δεκεμβρίου'];
let progMonth = null, foodMonth = null; // the month on the screen, null: this one
const wd = date => mod(day0(date).getDay() - 1, 7); // 0 is Monday
const longDay = date => { const x = day0(date); return `${WD[wd(date)]} ${x.getDate()} ${MONTHof[x.getMonth()]}${date.slice(0, 4) === today().slice(0, 4) ? '' : ' ' + date.slice(0, 4)}`; };
const dayRec = date => S.state['day-' + date] || {}, actsOn = date => dayRec(date).acts || [];
function saveDay(date, v) { const saved = save('state', 'day-' + date, v.acts?.length || v.note ? v : null); keep(renderTrain); return saved; }
const gymLogs = () => { const m = {}; for (const l of S.logs) if (isDate(l.date) && EX[l.ex] && DAYS.some(d => d.id === l.day) && Array.isArray(l.sets) && l.sets.length) (m[l.date] ||= []).push(l); return m; };
const kindsOn = (date, G) => { const A = actsOn(date); return Object.keys(KIND).filter(k => A.some(a => a.k === k) || (k === 'gym' && !!G[date])); };
// The first day the calendar can speak for: the first record, not before the programme started (START, owner 28/12), and no day whose sets may not have come (the last 400 days, at most 1000 exercises)
const oldest = () => { const o = S.cut ? addDays(S.cut, 1) : addDays(today(), -400); return o > START ? o : START; };
function knownFrom(G) {
  const first = [...Object.keys(G), ...Object.keys(S.state).filter(k => k.startsWith('day-') && (S.state[k].acts?.length || S.state[k].note)).map(k => k.slice(4))].filter(isDate).sort()[0], floor = oldest();
  return first && (first > floor ? first : floor);
}
// What a day shows: the kinds done, 'x' (blue) for a past day with nothing, null for no colour
const progMark = (date, G, from) => { if (!from || date < from || date > today()) return null; const k = kindsOn(date, G); return k.length ? k : date < today() ? 'x' : null; };
const ateDays = () => Object.keys(S.state).filter(k => /^ate-\d{4}-\d\d-\d\d$/.test(k) && k.slice(4) >= START).map(k => k.slice(4)).sort();
// Green: a tick on every meal of the day's menu, and something else up to 250 calories, one «Σνακ ή γλυκό» at most. A colour changed by hand wins
const autoFollowed = date => { const a = ateOn(date), m = F.menu[mod(between(START, date), 14)]; return [...'blsd'].every(s => !m[s] || a[s]) && (a.other || []).reduce((t, o) => t + (o.kcal || 0), 0) <= 250; };
const followed = date => { const v = ateOn(date).mark; return v ? v === 'y' : autoFollowed(date); };
const foodMark = (date, from) => { if (!from || date < from || date > today()) return null; return followed(date) ? ['diet'] : date < today() || ateOn(date).mark ? 'x' : null; };
const weekDays = () => { const l = []; for (let d = addDays(today(), -wd(today())); d <= today(); d = addDays(d, 1)) l.push(d); return l; };
function progWeek(G) { const n = {}; for (const d of weekDays()) for (const k of kindsOn(d, G)) n[k] = (n[k] || 0) + 1; const t = Object.keys(KIND).filter(k => n[k]).map(k => `${SHORT[k]} ${n[k]}`); return t.length ? 'Αυτή την εβδομάδα: ' + t.join(' · ') : 'Αυτή την εβδομάδα δεν έχεις γράψει τίποτα ακόμα.'; }
const foodWeek = () => { const W = weekDays().filter(d => d >= START), n = W.filter(followed).length; return W.some(d => S.state['ate-' + d]) ? `Αυτή την εβδομάδα: ${n} ${n === 1 ? 'πράσινη μέρα' : 'πράσινες μέρες'}` : 'Αυτή την εβδομάδα δεν έχεις γράψει τίποτα ακόμα.'; };
function monthNav(ym, name) {
  const [y, m] = ym.split('-').map(Number), to = k => iso(new Date(y, m - 1 + k, 1)).slice(0, 7);
  return `<div class="mnav"><button type="button" data-${name}="${to(-1)}" aria-label="Προηγούμενος μήνας">‹</button><h2>${MONTH[m - 1]} ${y}</h2><button type="button" data-${name}="${to(1)}" aria-label="Επόμενος μήνας">›</button><button type="button" class="now" data-${name}="">Σήμερα</button></div>`;
}
function monthGrid(ym, markOf, name, say, todayOpens = true) {
  const [y, m] = ym.split('-').map(Number), n = new Date(y, m, 0).getDate();
  let h = WD.map(w => `<span aria-hidden="true">${w.slice(0, 2)}</span>`).join('') + '<i></i>'.repeat(wd(ym + '-01'));
  for (let i = 1; i <= n; i++) {
    const date = `${ym}-${String(i).padStart(2, '0')}`, k = markOf(date), now = date === today();
    h += k || (now && todayOpens) ? `<button type="button" class="d" data-${name}="${date}"${now ? ' aria-current="date"' : ''} aria-label="${longDay(date)}${now ? ', σήμερα' : ''}: ${k ? say(k) : 'τίποτα ακόμα'}">${k ? `<span class="st">${(k === 'x' ? ['rest'] : k).map(c => `<i class="c-${c}"></i>`).join('')}</span>` : ''}<b>${i}</b></button>` : `<b class="d"${now ? ' aria-current="date"' : ''}>${i}</b>`;
  }
  return `<div class="month">${h}</div>`;
}
const legend = l => `<ul class="legend">${l.map(([c, t]) => `<li><i class="c-${c}"></i>${t}</li>`).join('')}<li><i class="ring"></i>Σήμερα</li></ul>`;
function archView() {
  const G = gymLogs(), from = knownFrom(G), ym = progMonth || today().slice(0, 7);
  return `<section class="wrap arch">${monthNav(ym, 'amonth')}${monthGrid(ym, date => progMark(date, G, from), 'aday', k => k === 'x' ? 'τίποτα' : k.map(x => KIND[x].toLowerCase()).join(', '))}
${legend([['gym', 'Γυμναστήριο'], ['work', 'Πρωί στη δουλειά'], ['cardio', 'Αερόβιο'], ['other', 'Άλλο'], ['rest', 'Τίποτα']])}<button type="button" class="main wide" data-addact="${today()}">+ Πρόσθεσε</button></section>`;
}
function foodArch() {
  const from = ateDays()[0], ym = foodMonth || today().slice(0, 7);
  return `<section class="wrap arch">${monthNav(ym, 'fmonth')}${monthGrid(ym, date => foodMark(date, from), 'fday', k => k === 'x' ? 'δεν ακολούθησα' : 'ακολούθησα', !early())}${legend([['diet', 'Ακολούθησα'], ['rest', 'Όχι']])}</section>`;
}
// A day of the programme: the sets as saved, what else was done, the note
function daySheet(date, writing) {
  const G = gymLogs(), A = actsOn(date), k = kindsOn(date, G), r = dayRec(date), by = {};
  for (const l of (G[date] || []).sort((a, b) => (a.at || 0) - (b.at || 0))) (by[l.day] ||= []).push(l);
  const part = (kind, title) => { const l = A.map((a, i) => [a, i]).filter(([a]) => a.k === kind); return l.length ? `<h3>${title}</h3><ul class="group rows">${l.map(([a, i]) => { const t = kind === 'gym' ? DAYS.find(d => d.id === a.day)?.name || 'Γυμναστήριο' : kind === 'work' ? 'Έγινε' : kind === 'cardio' ? cardioName(a) : a.t; return `<li><b>${esc(t)}</b>${a.min ? `<span>${nf(a.min)} λεπτά</span>` : ''}${writing ? '' : `<button type="button" class="text" data-actdel="${date}:${i}" aria-label="Σβήσε: ${esc(t)}">Σβήσε</button>`}</li>`; }).join('')}</ul>` : ''; };
  return `<h2 id="sheetTitle">${longDay(date)}</h2>${k.length ? `<p class="tags">${k.map(x => `<span class="c-${x}">${KIND[x]}</span>`).join('')}</p>` : `<p class="sub">${date === today() ? 'Δεν έχεις γράψει κάτι ακόμα σήμερα.' : 'Δεν έγραψες τίποτα αυτή τη μέρα.'}</p>`}
${Object.entries(by).map(([id, l]) => `<h3>${esc(DAYS.find(d => d.id === id).name)} · ${l.length} ${l.length === 1 ? 'άσκηση' : 'ασκήσεις'}</h3><ul class="group rows">${l.map(q => `<li><b>${esc(EX[q.ex].name)}</b><span>${esc(setsText(q, q.ex))}</span></li>`).join('')}</ul>`).join('')}
${part('gym', 'Γυμναστήριο χωρίς σετ')}${part('work', 'Πρωί στη δουλειά')}${part('cardio', 'Αερόβιο')}${part('other', 'Άλλο')}
${writing ? `<form id="dayNoteForm" data-date="${date}" novalidate><label class="f">Σχόλιο της ημέρας<textarea id="dayNote" maxlength="200" rows="3">${esc(r.note || '')}</textarea></label><button class="main wide">Αποθήκευση</button></form>` : `${r.note ? `<h3>Σχόλιο της ημέρας</h3><p class="group dnote">${esc(r.note)}</p>` : ''}<div class="pair2"><button type="button" class="main" data-addact="${date}" data-from="day">+ Πρόσθεσε</button><button type="button" class="btn" data-daynote="${date}">Σχόλιο</button></div>`}`;
}
// A day of the menu: the meals with or without a tick, anything else, the creatine, and the colour by hand
function foodDaySheet(date) {
  const a = ateOn(date), i = mod(between(START, date), 14), P = pots(), g = followed(date), c = foodMark(date, date), tick = (on, t) => `<span class="tick${on ? ' on' : ''}" role="img" aria-label="${on ? t : 'Χωρίς ✓'}">${TICK}</span>`;
  return `<h2 id="sheetTitle">${longDay(date)}</h2><p class="tags">${c ? `<span class="c-${g ? 'diet' : 'rest'}">${g ? 'Ακολούθησα' : 'Δεν ακολούθησα'} · ${a.mark ? 'το άλλαξες εσύ' : 'αυτόματα'}</span>` : '<span>Ακόμα χωρίς χρώμα</span>'}</p>
<ul class="group meals">${[...'blsd'].filter(s => F.menu[i][s]).map(s => `<li class="meal">${tick(a[s], 'Το έφαγα')}<div class="open"><small>${SLOT[s]}</small><b>${esc(R[dishOf(P, i, s, a)].name)}</b></div></li>`).join('')}${(a.other || []).map(o => `<li class="meal">${tick(true, 'Το έφαγα')}<div class="open"><small>Κάτι άλλο</small><b>${esc(o.t || 'Εκτός μενού')}</b><span>${nf(o.kcal)} θερμίδες</span></div></li>`).join('')}<li class="meal">${tick(a.cr, 'Την πήρα')}<div class="open"><small>Κρεατίνη</small><b>${a.cr ? 'Την πήρα' : 'Δεν τη σημείωσες'}</b></div></li></ul>
<button type="button" class="btn wide" data-dietmark="${date}">Άλλαξε το χρώμα</button>${a.mark ? `<button type="button" class="text mid" data-dietauto="${date}">Πίσω στο αυτόματο</button>` : ''}`;
}
async function setMark(date, v) { const a = { ...ateOn(date) }; delete a.id; v ? a.mark = v : delete a.mark; if (await save('state', 'ate-' + date, Object.keys(a).length ? a : null)) { keep(renderFood); showSheet('fday', date); } }
// Adding: today or a day of the past, what kind, its name, the minutes
const choice = (v, t, on) => `<button type="button" data-apick="${esc(v)}" aria-pressed="${!!on}">${esc(t)}</button>`;
const addSheet = (date, from) => `<h2 id="sheetTitle">Πρόσθεσε</h2><form id="actForm" data-from="${from || ''}" novalidate><label class="f">Μέρα<input id="aDate" type="date" min="${oldest()}" max="${today()}" value="${date}"></label>
<p class="lab">Τι έκανες</p><div class="kinds" role="group" aria-label="Τι έκανες">${[['work', 'Πρωί στη δουλειά'], ['cardio', 'Αερόβιο'], ['other', 'Άλλο'], ['gym', 'Γυμναστήριο χωρίς σετ']].map(([k, t]) => `<button type="button" data-akind="${k}" aria-pressed="false"><i class="c-${k}"></i>${t}</button>`).join('')}</div>
<div class="pills" data-for="cardio" role="group" aria-label="Ποιο αερόβιο" hidden>${choice('Περπάτημα', 'Περπάτημα', 1)}${choice('', '+ Άλλο όνομα')}</div>
<div class="pills" data-for="other" role="group" aria-label="Ποια δραστηριότητα" hidden>${choice('Padel', 'Padel', 1)}${choice('Κολύμπι', 'Κολύμπι')}${choice('', '+ Άλλο όνομα')}</div>
<div class="pills" data-for="gym" role="group" aria-label="Ποια μέρα του προγράμματος" hidden>${DAYS.map((d, i) => choice(d.id, d.name, !i)).join('')}</div>
<label class="f" id="aNameBox" hidden>Όνομα<input id="aName" maxlength="40" autocomplete="off" placeholder="π.χ. Ποδόσφαιρο"></label>
<div id="aWhere" hidden><p class="lab">Πού, αν θες</p><div class="pills" role="group" aria-label="Πού">${[['treadmill', 'Διάδρομος'], ['outside', 'Έξω']].map(([v, t]) => `<button type="button" data-where="${v}" aria-pressed="false">${t}</button>`).join('')}</div></div>
<div class="grid2" id="aTm" hidden><label class="f">Ταχύτητα, km/h<input id="aKmh" inputmode="decimal" autocomplete="off"></label><label class="f">Κλίση, %<input id="aInc" inputmode="decimal" autocomplete="off"></label></div>
<label class="f" id="aMinBox" hidden>Λεπτά, αν θες<input id="aMin" inputmode="numeric" autocomplete="off"></label>
<p class="err" id="aErr" role="alert"></p><button class="main wide">Αποθήκευση</button></form>`;
const nameBox = () => { $('#aNameBox').hidden = $('[data-for]:not([hidden]) [aria-pressed=true]')?.dataset.apick !== ''; $('#aErr').textContent = ''; };
function pickKind(b) { const k = b.dataset.akind; for (const q of $$('[data-akind]')) q.setAttribute('aria-pressed', q === b); for (const g of $$('[data-for]')) g.hidden = g.dataset.for !== k; $('#aMinBox').hidden = k !== 'cardio' && k !== 'other'; $('#aWhere').hidden = k !== 'cardio'; whereBox(); nameBox(); }
function pickName(b) { for (const q of $$('button', b.parentElement)) q.setAttribute('aria-pressed', q === b); nameBox(); }
const whereBox = () => { $('#aTm').hidden = $('#aWhere').hidden || !$('[data-where=treadmill][aria-pressed=true]'); };
function pickWhere(b) { const on = b.getAttribute('aria-pressed') !== 'true'; for (const q of $$('[data-where]')) q.setAttribute('aria-pressed', q === b && on); whereBox(); $('#aErr').textContent = ''; } // optional: a second tap takes it away
async function saveAct(f) {
  const date = $('#aDate').value, k = $('[data-akind][aria-pressed=true]')?.dataset.akind, v = $('[data-for]:not([hidden]) [aria-pressed=true]')?.dataset.apick, name = v === '' ? $('#aName').value.trim() : v, m = parse($('#aMin').value), where = k === 'cardio' ? $('[data-where][aria-pressed=true]')?.dataset.where : undefined, tm = where === 'treadmill', kmh = tm ? parse($('#aKmh').value) : null, inc = tm ? parse($('#aInc').value) : null, err = t => { $('#aErr').textContent = t; };
  if (!isDate(date) || date < oldest() || date > today()) return err(`Διάλεξε μέρα από τις ${dmyy(oldest())} ως σήμερα.`);
  if (!k) return err('Διάλεξε τι έκανες.');
  if (!name && k !== 'work') return err('Γράψε το όνομα, π.χ. Ποδόσφαιρο.');
  if ((k === 'cardio' || k === 'other') && m !== null && !(Number.isInteger(m) && m >= 1 && m <= 600)) return err('Λεπτά: ακέραιος αριθμός από 1 ως 600, ή άφησέ το κενό.');
  if (kmh !== null && !(kmh >= 1 && kmh <= 25)) return err('Ταχύτητα: αριθμός από 1 ως 25, π.χ. 5,5, ή άφησέ το κενό.');
  if (inc !== null && !(inc >= 0 && inc <= 40)) return err('Κλίση: αριθμός από 0 ως 40, π.χ. 8, ή άφησέ το κενό.');
  const a = k === 'work' ? { k } : k === 'gym' ? { k, day: name } : { k, t: name, ...(m ? { min: m } : {}), ...(where ? { where } : {}), ...(kmh !== null ? { kmh } : {}), ...(inc !== null ? { incline: inc } : {}) }, r = dayRec(date);
  if (await saveDay(date, { ...r, acts: [...(r.acts || []), a] })) { if (f.dataset.from) showSheet('aday', date); else { closeSheet(); toast(`Μπήκε στις ${dmy(date)}.`); } }
}
async function delAct(v) {
  const date = v.slice(0, 10), i = +v.slice(11), r = dayRec(date), a = r.acts[i];
  if (await saveDay(date, { ...r, acts: r.acts.filter((_, j) => j !== i) })) { showSheet('aday', date); toast('Σβήστηκε.', () => { const n = dayRec(date); saveDay(date, { ...n, acts: (n.acts || []).toSpliced(i, 0, a) }).then(() => { if (open?.[0] === 'aday' && open[1] === date && !open[2]) showSheet('aday', date); }); }); }
}
async function saveDayNote(f) { const date = f.dataset.date, r = { ...dayRec(date) }, t = asTyped($('#dayNote'), r.note || '').trim(); t ? r.note = t : delete r.note; if (await saveDay(date, r)) showSheet('aday', date); }
async function toggleWork() { // «Έγινε σήμερα» in the morning at work; a second tap takes it away
  const d = today(), r = dayRec(d), A = r.acts || [], on = A.some(a => a.k === 'work');
  if (await saveDay(d, { ...r, acts: on ? A.filter(a => a.k !== 'work') : [...A, { k: 'work' }] })) toast(on ? 'Σβήστηκε από το Αρχείο.' : 'Γράφτηκε στο Αρχείο.');
}

// ---------- Sheet ----------
const sheet = $('#sheet'); let open = null;
function showSheet(type, a, b) {
  calmExercise(); open = [type, a, b];
  $('.sheet-in').innerHTML = `<button type="button" class="close" aria-label="Κλείσε"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>${{ ex: exSheet, rec: recSheet, weigh: weighSheet, recipe: recipeSheet, swap: swapSheet, other: otherSheet, cook: cookSheet, aday: daySheet, fday: foodDaySheet, add: addSheet, sleep: sleepSheet, cloud: cloudSheet, photo: photoSheet }[type](a, b)}`; renderCloud();
  sheet.className = 's-' + type; sheet.open ? $('.close').focus({ preventScroll: true }) : sheet.showModal();
  sheet.scrollTop = 0; const s = $('.strip'), c = $('.strip [aria-current]'); if (c) s.scrollLeft = c.offsetLeft - (s.clientWidth - c.clientWidth) / 2; bar(); toButton();
}
function closeSheet() { sheet.close(); }
sheet.addEventListener('close', () => { open = null; want = 1; $('.sheet-in').innerHTML = ''; calmExercise(); document.body.append($('#toast')); if (seen) { seen = null; keep(renderTrain); } bar(); });
sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });
const again = () => { const y = sheet.scrollTop; showSheet(...open); sheet.scrollTop = y; }, sameCook = () => { const y = sheet.scrollTop; showSheet('cook'); sheet.scrollTop = y; };

// ---------- The automatic copy (owner 30/12): only in the phone version (phone/store.js). The first line of the screen says where it stands ----------
const cloud = window.claude?.cloud, CLOUD = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 19a5 5 0 0 1-.7-9.950 6 6 0 0 1 11.500 1.400A4.300 4.300 0 0 1 17.500 19z"/>';
const when = t => { const d = iso(new Date(t)); return (d === today() ? '' : dmy(d) + ', ') + new Date(t).toTimeString().slice(0, 5); };
const cloudNow = s => s.trouble === 'unknown' ? 'Το αντίγραφο σταμάτησε' : !s.wait && s.at ? 'Αποθηκεύτηκε ' + when(s.at) : !s.trouble ? 'Αποθηκεύεται…' : s.wait === 1 ? 'Χωρίς σύνδεση: 1 αλλαγή θα φύγει μόνη της' : `Χωρίς σύνδεση: ${s.wait} αλλαγές θα φύγουν μόνες τους`;
const cloudAsk = s => !s.on ? navigator.standalone === false ? 'Άνοιξες από το Safari. Πάτα εδώ.' : phone.count() ? 'Δεν υπάρχει αντίγραφο. Πάτα εδώ.' : 'Δεν βλέπεις τα στοιχεία σου; Πάτα εδώ.'
  : s.trouble === 'unknown' ? 'Το αντίγραφο σταμάτησε. Πάτα εδώ.' : !s.at ? s.trouble && 'Το αντίγραφο δεν ξεκίνησε. Πάτα εδώ.' : s.wait && s.trouble && Date.now() - s.at > 864e5 ? `Τελευταίο αντίγραφο: ${dmy(iso(new Date(s.at)))}. Πάτα εδώ.` : !s.face && !s.code ? 'Το αντίγραφο θέλει ένα βήμα. Πάτα εδώ.' : '';
function renderCloud() {
  const el = $('#cloud'); if (!cloud || !el) return; const s = cloud.state(), ask = cloudAsk(s), now = s.on ? cloudNow(s) : '', pic = CLOUD + (ask || s.wait ? '</svg>' : '<path d="M9.500 13.500l2 2 3.500-4"/></svg>');
  el.hidden = false; el.className = ask ? 'ask' : ''; el.innerHTML = `${pic}<span>${ask || now}</span>`; for (const q of $$('.sync')) q.innerHTML = pic + now;
  // the open sheet has the buttons that it would have if he opened it now. While one of them works it stays as it is
  const keys = t => t.match(/data-cloud="\w+"/g) + ''; if (open?.[0] === 'cloud' && !$('.sheet-in [data-cloud]:disabled') && keys($('.sheet-in').innerHTML) !== keys(cloudSheet(open[1]))) showSheet('cloud');
}
function cloudSheet(step, err = '') {
  const s = cloud.state(), btn = (k, t, c = 'main wide') => `<button type="button" class="${c}" data-cloud="${k}">${t}</button>`, page = (h, ...x) => `<h2 id="sheetTitle">${h}</h2>${x.map(t => t[0] === '<' ? t : `<p>${t}</p>`).join('')}<p class="err" role="alert">${esc(err)}</p>`;
  if (step === 'back') return page('Φέρε τα στοιχεία μου', 'Κοίτα το κινητό για το Face ID, και τα στοιχεία σου γυρίζουν όλα εδώ.', btn('face', 'Με το Face ID'), `<form id="codeForm" novalidate><label class="f">Ή με τον κωδικό ανάγκης<input id="cCode" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="5 ομάδες των 5"></label><button class="btn wide">Με τον κωδικό</button></form>`);
  if (!s.on && navigator.standalone === false) return page('Άνοιξες από το Safari', 'Το Safari κρατά άλλα στοιχεία από την εφαρμογή. Κλείσε εδώ και άνοιξέ την από το εικονίδιο στην οθόνη του κινητού.', btn('back', 'Φέρε τα στοιχεία μου εδώ', 'btn wide'));
  if (!s.on) { const fresh = btn('start', 'Ενεργοποίηση', phone.count() ? 'main wide' : 'btn wide'), back = btn('back', 'Φέρε τα στοιχεία μου', phone.count() ? 'btn wide' : 'main wide');
    return page('Αυτόματο αντίγραφο', 'Κάθε αλλαγή φεύγει μόνη της από το κινητό, μέσα σε 1 με 2 δευτερόλεπτα. Δεν πατάς τίποτα.', 'Αν χαθούν τα στοιχεία σου ή αλλάξεις κινητό, τα φέρνεις όλα πίσω με το Face ID.', 'Φεύγουν κλειδωμένα και το κλειδί το έχεις μόνο εσύ.', ...(phone.count() ? [fresh, '<p class="small mid gap">Το είχες και πριν;</p>', back] : [back, '<p class="small mid gap">Πρώτη φορά;</p>', fresh])); }
  if (s.trouble === 'unknown') return page('Το αντίγραφο σταμάτησε', 'Ο διακομιστής δεν γνωρίζει πια αυτό το κινητό. Τα στοιχεία σου είναι όλα εδώ. Ενεργοποίησε το αντίγραφο από την αρχή.', btn('start', 'Ενεργοποίηση ξανά'));
  if (step === 'code') return page('Κωδικός ανάγκης', `Με αυτόν γυρίζουν όλα τα στοιχεία σου, και σε άλλο κινητό. Φύλαξέ τον έξω από την εφαρμογή, για παράδειγμα ${ios('στο Notes', 'στις Σημειώσεις')}, και γράψ’ τον και σε ένα χαρτί.`, `<p class="codebox">${cloud.code()}</p>`, 'Μην τον στείλεις σε κανέναν, ούτε στο Claude.', btn('keep', 'Φύλαξέ τον'));
  if (step === 'try') return page('Δοκίμασέ το', 'Το κλειδί φτιάχτηκε. Μία δοκιμή τώρα, για να είσαι σίγουρος ότι θα δουλέψει όταν το χρειαστείς.', btn('test', 'Δοκίμασε το Face ID'));
  const now = '<p class="sync"></p>';
  if (!s.at) return page('Αυτόματο αντίγραφο', now, 'Ξεκινά μόνο του μόλις υπάρξει σύνδεση. Μετά μένει ένα βήμα, το Face ID.');
  if (!s.face && !s.code) return page('Ένα βήμα ακόμη', now, 'Διάλεξε με τι θα φέρεις πίσω τα στοιχεία σου αν χαθεί το κινητό. Αρκεί το ένα από τα δύο.', `Με το Face ID, το iPhone ρωτά για ένα passkey: διάλεξε «${ios('Passwords', 'Συνθηματικά')}» και πάτα «${ios('Continue', 'Συνέχεια')}».`, btn('make', 'Βάλε το Face ID'), btn('code', 'Χωρίς Face ID, με κωδικό', 'btn wide'));
  return page('Αυτόματο αντίγραφο', now, 'Κάθε αλλαγή φεύγει μόνη της. Δεν χρειάζεται να πατάς τίποτα.', `<ul class="group rows"><li><b>Face ID</b><span>${s.face ? 'έτοιμο' : 'προαιρετικό'}</span></li><li><b>Κωδικός ανάγκης</b><span>${s.code ? 'φυλαγμένος' : 'δεν φυλάχτηκε ακόμη'}</span></li></ul>`, ...(s.face ? [] : [btn('make', 'Βάλε το Face ID', 'btn wide')]), btn('code', s.code ? 'Δες τον κωδικό' : 'Φύλαξε τον κωδικό', s.code || !s.face ? 'btn wide' : 'main wide'));
}
async function doCloud(k, b) { // k: what the button b asks. What goes wrong is written in the same sheet, and the button works again. If he closed it in the meantime, what he opened after it stays
  b.disabled = true;
  const here = () => open?.[0] === 'cloud', show = (...a) => { if (here()) showSheet('cloud', ...a); }, say = t => { if (here()) $('.sheet-in .err').textContent = t; };
  try {
    if (k === 'start') { await cloud.start(); show(); }
    else if (k === 'make') { await cloud.make(); show('try'); }
    else if (k === 'test') { await cloud.test(); show(); toast('Δουλεύει. Τα στοιχεία σου γυρίζουν με το Face ID.'); }
    else if (k === 'keep') { const text = 'Γυμναστική και διατροφή, κωδικός ανάγκης: ' + cloud.code(); navigator.share ? await navigator.share({ text }) : await navigator.clipboard.writeText(text); cloud.kept(); show(); toast(navigator.share ? 'Φυλάχτηκε.' : 'Αντιγράφηκε. Κόλλησέ τον στις Σημειώσεις.'); }
    else { k === 'face' ? await cloud.back() : await cloud.type($('#cCode').value); if (here()) closeSheet(); toast('Ήρθαν όλα τα στοιχεία σου.'); }
  } catch (e) {
    if (e.name === 'AbortError') return; // closed the share without choosing
    if (e.message === 'unknown') return k === 'start' ? show('back', 'Υπάρχει ήδη αντίγραφο από πριν. Φέρε το εδώ.') : say(k === 'face' ? 'Αυτό το Face ID δεν έχει αντίγραφο. Δοκίμασε με τον κωδικό.' : 'Ο κωδικός δεν ταιριάζει. Κοίταξέ τον ξανά.');
    const or = { make: ', ή κράτα μόνο τον κωδικό: αρκεί', face: ', ή γράψε τον κωδικό' }[k]; // the iPhone keeps the key in Apple's app Passwords. Without it, its list has only other apps, and they cannot keep it (31/12)
    say(e.name === 'NotAllowedError' ? 'Δεν ολοκληρώθηκε. Δοκίμασε ξανά' + (or ? `${or}. Αν στη λίστα του iPhone λείπει το «${ios('Passwords', 'Συνθηματικά')}», κατέβασέ το από το App Store.` : '.') : e.message === 'no prf' ? 'Σε αυτό το κινητό το Face ID δεν μπορεί να γίνει κλειδί. Φύλαξε τον κωδικό ανάγκης.' : 'Δεν υπάρχει σύνδεση. Δοκίμασε ξανά.');
  } finally { b.disabled = false; renderCloud(); }
}

// ---------- Today: what has its turn, the workout, what comes after it, what was left without ✓ ----------
const HALF = 30; // an hour has its turn half an hour before it, until half an hour before the next one
const turnNow = () => { const d = new Date(), n = d.getHours() * 60 + d.getMinutes(); return Math.max(0, hours(today()).findLastIndex(t => mins(t) - HALF <= n)); };
function hoursOf(P) { // the 8 hours of today: their rows, and what has no ✓ yet
  const i = Math.max(0, todayIdx()), m = F.menu[i], a = ateOn(today());
  return WATER.map((t, w) => {
    const slot = [...'blsd'].find(q => AT[q] === t && potOf(P, i, q)), all = [
      ...(slot ? [{ key: slot, on: a[slot], val: potOf(P, i, slot).id, name: SLOT[slot], row: mealRow(P, i, slot, a, today()) }] : []),
      ...byHour(m).filter(j => xAt(m, j) === t).map(j => ({ key: 'x' + j, on: a['x' + j], val: true, name: F.extras[m.x[j]].name, row: extraRow(m.x[j], j, a) })),
      { sip: w, on: sips().includes(w), name: 'Νερό', row: waterRow(w) }, ...(t === AT.b ? [{ key: 'cr', on: a.cr, val: true, name: 'Κρεατίνη', row: creatineRow(a) }] : [])];
    return { t: hours(today())[w], w, all, left: all.filter(q => !q.on) };
  });
}
const low = s => s[0].toLowerCase() + s.slice(1), listed = L => esc(L.map((q, k) => k ? low(q) : q).join(', '));
const missed = L => { const w = L.filter(q => 'sip' in q).length; return listed([...L.filter(q => !('sip' in q)).map(q => q.name), ...(w ? [w === 1 ? '1 ποτήρι νερό' : w + ' ποτήρια νερό'] : [])]); };
const firstOf = h => (h.left.find(q => !('sip' in q)) || h.left[0]).name;
const cooked = ago => S.state['cooked-' + addDays(today(), -ago)]?.r || []; // what he finished today, or so many days ago: '<the cooking of the menu>:<the dish>'
const finished = (p, ago) => cooked(ago).includes(p.key + ':' + p.id);
// Made already, so nothing asks for it again: he finished it, from the day before its own on, or has eaten from it. n: so many days ago was its day, -1 is tomorrow
const made = (p, n = 0) => Array(n + 2).fill().some((_, k) => finished(p, k)) || p.uses.some(u => u.age <= n && ateOn(addDays(today(), u.age - n))[u.slot] === p.id);
let drawn = '';
function renderToday() { // only while it is on the screen: a ✓ is never twice on the page
  const el = $('#simera'); if (tab() !== 'simera') { if (el) el.innerHTML = drawn = ''; return; }
  if (!F) { el.innerHTML = drawn = '<header class="band"><div class="wrap"><h1>Σήμερα</h1><p class="lead">Φορτώνω το μενού…</p></div></header>'; return; }
  const P = pots(), i = Math.max(0, todayIdx()), j = (i + 1) % 14, H = hoursOf(P), k = turnNow(), h = H[k], later = H.slice(k + 1), next = later.find(q => q.left.length), late = H.slice(0, k).filter(q => q.left.length), lost = late.flatMap(q => q.left), noon = k < 3;
  const G = gymLogs(), gym = n => kindsOn(addDays(today(), -n), G).includes('gym'), began = unfinished(), d = DAYS.find(q => q.id === began) || curDay(), { n, k: did } = doneOf(d), last = training().last, done = began ? null : last?.date === today() ? DAYS.find(q => q.id === last.day) : gym(0) ? DAYS.find(q => q.id === actsOn(today()).find(z => z.k === 'gym')?.day) || { name: 'Γυμναστήριο' } : null, rests = !began && gym(1) && gym(2);
  const work = actsOn(today()).some(a => a.k === 'work'), runs = weekDays().filter(q => kindsOn(q, G).includes('cardio')).length;
  const shop = shopOf(P, null), missing = shop.n < shop.all.length, on = buyOn(shop.date, P), cooks = cooksOf(P, i).filter(p => !made(p)), preps = prepsOf(P, i).filter(p => !made(p)), soak = eveFor(P, j).filter(p => { const o = going(p.id, p.key); return !made(p, -1) && !(o && farthest(o) > 1); }).map(p => R[p.id].name), w = S.measures.filter(m => m.weight).map(m => m.date).at(-1), days = w ? between(w, today()) : 99;
  const wide = new Set($$('#simera details[open]').map(q => q.dataset.t)), box = (t, b, s, rows) => `<details class="group hour" data-t="${t}"${wide.has(t) ? ' open' : ''}><summary><span><b>${b}</b><span>${s}</span></span></summary><ul class="meals">${rows}</ul></details>`;
  const line = (attr, b, s) => `<li><button type="button" ${attr}><span><b>${b}</b><span>${s}</span></span>${GO}</button></li>`, list = l => l.filter(Boolean).join('');
  const tonight = eats(P, i, 'd', today()); // cooked the day before: the dish waits in the fridge and its rice in the freezer
  const pack = (d, date) => { const { r, bad } = eats(P, d, 'l', date), a = ateOn(date); return linesOf([a.l ? '' : bad ? 'Άλλο μεσημεριανό: αυτό του μενού δεν αντέχει' : r.name + (r.rice ? ', μαζί με το ρύζι' : ''), ...byHour(F.menu[d]).filter(z => !a['x' + z] && ['10:00', AT.l].includes(xAt(F.menu[d], z))).map(z => F.extras[F.menu[d].x[z]].name)].filter(Boolean)); }; // what he takes to work: said in the evening, and again before he leaves. Rice that was cooked apart is in a box of its own
  const bag = !k && works(today()) && pack(i, today());
  const also = S.ready ? list([noon && !S.state['sleep-' + today()] && line('data-sleep=""', 'Ύπνος της νύχτας', 'Πότε κοιμήθηκες και πότε ξύπνησες'), noon && days > 2 && line('data-weigh', 'Ζύγιση', days > 90 ? 'Πριν φας και πιεις' : `Η τελευταία ήταν πριν από ${days} μέρες`), bag && line('data-go="job"', 'Πάρε στη δουλειά', bag), noon && tonight.rice && !tonight.cold && !ateOn(today()).d && line('data-go="menu"', 'Βάλε τώρα στο ψυγείο', 'Το ρύζι για το βραδινό, από την κατάψυξη'), on <= today() && missing && line('data-go="shop"', 'Ψώνια για το μαγείρεμα', `${shop.all.length - shop.n === 1 ? 'Μένει' : 'Μένουν'} ${shop.all.length - shop.n} από ${shop.all.length} υλικά${SHUT[today()] ? '. Σήμερα τα καταστήματα είναι κλειστά' : shop.date === today() ? '' : SHUT[addDays(today(), 1)] ? '. Αύριο τα καταστήματα είναι κλειστά' : '. Το μαγείρεμα ξεκινά από απόψε'}`), cooks.length && line('data-go="cook"', 'Μαγειρεύεις σήμερα', linesOf(cooks.map(p => R[p.id].name))), preps.length && line('data-go="prep"', 'Ετοιμάζεις σήμερα', linesOf(preps.map(p => R[p.id].name)))]) : '';
  const thaw = thawFor(P, j, addDays(today(), 1));
  const pans = cooksOf(P, j).filter(p => !made(p, -1)), buy = pans.length && shopOf(P, j), bought = buy && (buy.n === buy.all.length || buyOn(buy.date, P) < buy.date);
  const tomorrow = k < WATER.length - 1 ? '' : list([thaw.length && line('data-go="menu"', 'Βάλε απόψε στο ψυγείο', linesOf(thaw.map(t => t[0].toUpperCase() + t.slice(1)))), soak.length && line('data-go="eve"', 'Ξεκίνα απόψε', linesOf(soak)), free(addDays(today(), 1)) && line('data-go="next"', feast(addDays(today(), 1)) || (j % 7 < 5 ? 'Ρεπό' : WD[j % 7]), 'Πρωινό στις 10:00'), works(addDays(today(), 1)) && line('data-go="next"', 'Για τη δουλειά', pack(j, addDays(today(), 1))), on < shop.date && on === addDays(today(), 1) && missing && line('data-go="shop"', 'Ψώνια', SHUT[addDays(today(), 2)] ? 'Μεθαύριο τα καταστήματα είναι κλειστά' : 'Το μαγείρεμα ξεκινά από αύριο το βράδυ'), pans.length && line(`data-go="${bought ? 'pans' : 'shop'}"`, bought ? 'Μαγείρεμα' : 'Ψώνια και μαγείρεμα', linesOf(pans.map(p => R[p.id].name)))]);
  const html = `<header class="band"><div class="wrap"><p class="lead">${[`${WD[i % 7]} ${dmy(today())}`, feast(today())].filter(Boolean).join(', ')}</p><h1>${h.left.length ? `${esc(firstOf(h))} στις ${h.t}` : next ? `Μετά: ${esc(low(firstOf(next)))} στις ${next.t}` : lost.length ? `${lost.length > 1 ? 'Έμειναν' : 'Έμεινε'} ${lost.length} χωρίς ✓` : 'Φαγητό και νερό: έγιναν'}</h1></div></header>
<section class="wrap cols three today"><div><ul class="group meals"><li class="at">${h.t}</li>${h.all.map(q => q.row).join('')}</ul>${h.left.length > 1 ? `<button type="button" class="main wide" data-hour="${k}">${TICK}Έγιναν και τα ${{ 2: 'δύο', 3: 'τρία', 4: 'τέσσερα' }[h.left.length] || h.left.length}</button>` : ''}
${late.length ? box('late', 'Χωρίς ✓', missed(lost), late.map(q => `<li class="at">${q.t}</li>${q.left.map(z => z.row).join('')}`).join('')) : ''}</div>
<div><h2>Προπόνηση</h2><ul class="group"><li class="meal gym"><span class="pl ${done ? done.id || '' : d.id}" style="--f:${done ? 1 : did / n}" aria-hidden="true"><i></i></span><div class="open"><b>${done ? esc(done.name) : rests ? 'Ξεκούραση σήμερα' : esc(d.name)}</b><span>${done ? 'Έγινε σήμερα' : began ? `${did} από ${n} σετ` : rests ? 'Επόμενη: ' + esc(d.name) : `${d.list.length} ασκήσεις, ${n} σετ`}</span></div>${done ? `<span class="tick on">${TICK}</span>` : `<button type="button" class="${began ? 'main' : 'btn'}" data-go="train">${began ? 'Συνέχισε' : 'Ξεκίνα'}</button>`}</li>
${works(today()) ? `<li class="meal"><button type="button" class="tick" data-workdone aria-pressed="${work}" aria-label="Έγινε: κορμός στη δουλειά">${TICK}</button><button type="button" class="open" data-go="work"><b>Κορμός στη δουλειά</b><span>Χωρίς βάρη</span></button></li>` : ''}
<li class="meal"><button type="button" class="tick plus" data-go="cardio" aria-label="Πρόσθεσε αερόβιο"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg></button><button type="button" class="open" data-go="cardio"><b>Αερόβιο</b><span>${runs} από 4 αυτή την εβδομάδα</span></button></li></ul>
${also ? `<h2>Και σήμερα</h2><ul class="group recs">${also}</ul>` : ''}${tomorrow ? `<h2>Για αύριο</h2><ul class="group recs">${tomorrow}</ul>` : ''}</div>
<div>${later.length ? `<h2>Μετά</h2>${later.slice(0, 2).map(q => box(q.t, q.t, q.left.length ? listed(q.left.map(z => z.name)) : 'Έγιναν', q.all.map(z => z.row).join(''))).join('')}` : ''}<button type="button" class="btn wide" data-go="menu">Όλη η μέρα</button></div></section>`;
  if (html !== drawn) el.innerHTML = drawn = html; // a tap is lost when what is under the finger is drawn again
}

setInterval(() => { if (!document.hidden && tab() === 'simera' && !open) newDay() || renderToday(); }, 3e4); // the phone stays open in front of him: the next hour comes by itself
const tabs = ['simera', 'programma', 'metriseis', 'diatrofi'].filter(t => $('#' + t)); // in the moment of an update the page is still the one before, without the new tab
const tab = () => tabs.includes(location.hash.slice(1)) ? location.hash.slice(1) : tabs[0];
function route() { for (const t of tabs) $('#' + t).hidden = t !== tab(); for (const a of $$('.tabs a')) a.dataset.tab === tab() ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); if (tab() === 'simera' && day !== null) { day = null; renderFood(); } renderToday(); drawCharts(); scrollTo(0, 0); }
addEventListener('hashchange', route); addEventListener('popstate', () => { if (sheet.open) closeSheet(); }); // the tap on a reminder finds the page open, with a sheet on top
const keep = fn => { const a = document.activeElement, id = a?.id, sel = a && [...(a.attributes || [])].find(q => q.name.startsWith('data-')); const y = scrollY; fn(); renderToday(); const q = id ? document.getElementById(id) : sel && document.querySelector(`[${sel.name}="${CSS.escape(sel.value)}"]`); if (q && q !== document.activeElement && !sheet.open) q.focus({ preventScroll: true }); scrollTo(0, y); };
function renderAll() { keep(() => { renderTrain(); renderMeasure(); if (document.activeElement?.id !== 'find') renderFood(); }); renderLog(); if (open?.[0] === 'fday' || (open?.[0] === 'aday' && !open[2])) again(); bar(); renderCloud(); } // a day of the Archive: its buttons are for what it shows
function bump(v) { // the − and + beside a number
  const [id, dir] = v.split(':'), el = $('#' + id), e = EX[$('#log')?.dataset.ex], step = id === 'w' ? .1 : id === 'kg' ? e.hand ? 1 : 2.5 : e.unit === 's' ? 5 : 1;
  el.value = nf(Math.max(id === 'rep' ? 1 : 0, (parse(el.value) || 0) + dir * step), 2); el.dispatchEvent(new Event('input', { bubbles: true }));
}

document.addEventListener('click', async e => {
  if (newDay()) { e.preventDefault(); return toast('Άλλαξε η μέρα. Τώρα βλέπεις τη σημερινή.'); }
  if (ticking) bell(); // after a reload the phone allows sound again only from a tap
  if (e.target.matches('.num input')) return e.target.select(); // type over the old number
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (b.classList.contains('close')) return closeSheet();
  // exercise
  if (d.bump) return bump(d.bump);
  if ('how' in d) return $('#how').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
  if (d.panel) { panel = panel === d.panel ? null : d.panel; renderLog(); if (panel === 'note') $('#note').focus(); return; }
  if ('setedit' in d) { edit = d.setedit === '' ? null : +d.setedit; held = nowSets($('#log').dataset.ex)[edit]?.[ID]; draft = null; return renderLog(); }
  if ('setdel' in d) return delSet();
  if ('extra' in d) { extra = true; return renderLog(); }
  if (d.alt) return setAlt(d.alt);
  if (d.rest) { if (!+d.rest) return endRest(); rest.end = Math.max(rest.end, Date.now()) + d.rest * 1000; return bar(); }
  if (d.ex) { if (b.classList.contains('cd')) { pickedDay = rest.day.id; renderTrain(); } return showSheet('ex', d.ex, d.info); }
  if (d.day) { pickedDay = d.day; return keep(renderTrain); }
  if (d.morning) { morning = d.morning; return keep(renderTrain); }
  if (d.train) { trainView = d.train; keep(renderTrain); return d.to ? $('#' + d.to).scrollIntoView() : undefined; }
  if ('finish' in d) return finish();
  // archive
  if ('amonth' in d) { progMonth = d.amonth || null; return keep(renderTrain); }
  if ('fmonth' in d) { foodMonth = d.fmonth || null; return keep(renderFood); }
  if (d.aday) return showSheet('aday', d.aday);
  if (d.fday) return showSheet('fday', d.fday);
  if (d.addact) return showSheet('add', d.addact, d.from);
  if (d.akind) return pickKind(b);
  if ('apick' in d) return pickName(b);
  if (d.where) return pickWhere(b);
  if (d.actdel) return delAct(d.actdel);
  if (d.daynote) { showSheet('aday', d.daynote, 'note'); return $('#dayNote').focus(); }
  if (d.hour) { const h = hoursOf(pots())[d.hour], a = Object.fromEntries(h.left.filter(q => q.key).map(q => [q.key, q.val])), s = h.left.find(q => 'sip' in q); if (Object.keys(a).length) save('state', 'ate-' + today(), { ...ateOn(today()), ...a }); if (s) save('state', 'water-' + today(), { s: [...sips(), s.sip].sort((x, y) => x - y) }); return renderAll(); }
  if (d.go === 'cardio') { showSheet('add', today()); return pickKind($('[data-akind=cardio]')); }
  if (d.go === 'train' || d.go === 'work') { trainView = d.go === 'work' ? 'work' : 'day'; if (d.go === 'train') pickedDay = unfinished() || pickedDay; renderTrain(); location.hash = 'programma'; return; }
  if (d.go) { foodView = d.go === 'shop' ? 'shop' : 'menu'; shopSel = null; day = ['next', 'eve', 'pans'].includes(d.go) ? todayIdx() + 1 : null; renderFood(); location.hash = 'diatrofi'; if (['cook', 'prep', 'pans'].includes(d.go)) setTimeout(() => $(d.go === 'prep' ? '.cooking .preps' : '.cooking')?.scrollIntoView(), 60); return; }
  if ('workdone' in d) return toggleWork();
  if (d.off) { save('state', 'off', { d: { ...S.state.off?.d, [dateOf(dayNow())]: +d.off } }); return keep(renderFood); }
  if (d.dietmark) return setMark(d.dietmark, followed(d.dietmark) ? 'n' : 'y');
  if (d.dietauto) return setMark(d.dietauto, null);
  // measurements
  if (d.measure) { measureView = d.measure; return keep(renderMeasure); }
  if (d.range) { range = d.range; return keep(renderMeasure); }
  if ('all' in d) { allRecs = true; return keep(renderMeasure); }
  if ('weigh' in d) return showSheet('weigh');
  if (d.metric) { const [l, k] = d.metric.split(':'); metric[l] = k; return keep(renderMeasure); }
  if (d.add) return showSheet('rec', d.add, '');
  if (d.edit) { const [l, id] = d.edit.split(':'); return showSheet('rec', l, id); }
  if (d.del) { const [l, id] = d.del.split(':'), m = S[l].find(q => q.id === id); if (!m) return closeSheet(); if (await save(l, id, null)) { closeSheet(); renderMeasure(); toast('Σβήστηκε η εγγραφή της ' + dmyy(m.date) + '.', () => save(l, id, m).then(renderAll)); } return; }
  if ('sleep' in d) return showSheet('sleep', d.sleep);
  if (d.sleepdel) { const k = 'sleep-' + d.sleepdel, r = S.state[k]; if (!r) return closeSheet(); if (await save('state', k, null)) { closeSheet(); renderMeasure(); toast('Σβήστηκε η νύχτα της ' + dmyy(d.sleepdel) + '.', () => save('state', k, { bed: r.bed, wake: r.wake }).then(renderAll)); } return; }
  // food
  if (d.food) { foodView = d.food; return keep(renderFood); }
  if (d.mday) { day = +d.mday; return keep(renderFood); }
  if (d.trip) { shopSel = +d.trip; return keep(renderFood); }
  if (d.kind) { kind = d.kind; find = ''; return keep(renderFood); }
  if (d.recipe) return showSheet('recipe', d.recipe, d.pot);
  if (d.swap) return showSheet('swap', d.swap);
  if ('setswap' in d) return setSwap(d.setswap);
  if (b.closest('[data-t=late]')) { const t = today(), w = +d.water; toast('Το σημείωσα.', () => { d.eat ? save('state', 'ate-' + t, { ...ateOn(t), [d.eat]: false }) : save('state', 'water-' + t, { s: (S.state['water-' + t]?.s || []).filter(x => x !== w) }); renderAll(); }); }
  if (d.eat) return setAte({ [d.eat]: !ateOn(dateOf(dayNow()))[d.eat] && (potOf(pots(), dayNow(), d.eat)?.id || true) });
  if ('water' in d) { const w = +d.water, s = sips(), saved = save('state', 'water-' + today(), { s: s.includes(w) ? s.filter(x => x !== w) : [...s, w].sort((x, y) => x - y) }); keep(renderFood); return saved; }
  if ('other' in d) return showSheet('other', dateOf(dayNow())); // the day that he has in front of him, also if he finishes after midnight
  if (d.otheradd) { const [t, v] = d.otheradd.split(':'); return addOther(t, +v); }
  if (d.otherdel) return setAte({ other: ateOn(dateOf(dayNow())).other.filter((_, k) => k !== +d.otherdel) });
  // cooking
  if (d.cookstart) return startCook(d.cookstart, d.pot);
  if (d.n) { const [what, dir] = d.n.split(':'); if (what === 'dish') return setServings(+dir); const { date, done, ppl } = shopOf(pots()), saved = save('state', 'shop-' + date, { done, n: Math.min(9, ppl + +dir) }); keep(renderFood); return saved; }
  if (d.dish) { setCook({ ...cook(), r: d.dish }); return showSheet('cook'); }
  if (d.step) {
    const c = cook(), o = c.d[c.r], n = +d.step, N = R[c.r].steps.length; setDish(c.r, { step: n, far: Math.max(farthest(o), n), key: o.key || potNow(c.r), ...(n > N / 2 && !o.on && { on: today() }) }); // the day it was cooked: when he first passes the middle
    if (n > N) markCooked(c.r); return showSheet('cook');
  }
  if (d.timer) { bell(); const c = cook(), s = c.d[c.r].step, t = timesIn(R[c.r].steps[s - 1])[d.timer]; setCook({ ...c, timers: [...c.timers, { r: c.r, s, j: +d.timer, text: t.text, end: Date.now() + t.min * 6e4 }] }); return sameCook(); }
  if (d.tmore) { const c = cook(); setCook({ ...c, timers: c.timers.map((t, j) => j === +d.tmore ? { ...t, end: Math.max(t.end, Date.now()) + 6e4 } : t) }); return sameCook(); }
  if (d.tstop) { const c = cook(); setCook({ ...c, timers: c.timers.filter((_, j) => j !== +d.tstop) }); return sameCook(); }
  if ('cookend' in d) return endCook(cook().r);
  // the automatic copy
  if (b.id === 'cloud') return showSheet('cloud');
  if (d.push) return doPush(d.push, b);
  if (d.cloud) return d.cloud === 'back' || d.cloud === 'code' ? showSheet('cloud', d.cloud) : doCloud(d.cloud, b);
  if (b.id === 'backup') {
    if (!phone.count()) return toast('Δεν υπάρχουν ακόμη στοιχεία.');
    const file = phone.file();
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch { return; /* closed without choosing */ } }
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); }
    phone.kept(); return keep(renderMeasure);
  }
  if (b.id === 'restore') return $('#restoreFile').click();
  if (d.photo) return showSheet('photo', d.photo);
  if (b.id === 'copyList') {
    try { await navigator.clipboard.writeText(shopOf(pots()).list.map(a => a.name + '\n' + a.items.map(q => `- ${q.n} ${q.q}: ${q.buy[0]}${q.buy[1] ? ` (αν λείπει: ${q.buy[1]})` : ''}`).join('\n')).join('\n\n') + `\n\nΑν δεν έχεις στο σπίτι: ${HOME}.`); toast('Αντιγράφηκε.'); } catch { toast('Ο browser δεν άφησε την αντιγραφή.'); }
  }
});
document.addEventListener('submit', e => { e.preventDefault(); ({ logForm: doSet, noteForm: setNote, weighForm: saveWeight, recForm: saveRec, otherForm: saveOther, actForm: saveAct, dayNoteForm: saveDayNote, sleepForm: saveSleep, codeForm: f => doCloud('type', $('button', f)) })[e.target.id]?.(e.target); });
document.addEventListener('change', async e => {
  if (e.target.id === 'restoreFile') { const f = e.target.files[0]; e.target.value = ''; try { const n = await phone.restore(f); toast(!n ? 'Τα είχες ήδη όλα.' : n === 1 ? 'Μπήκε 1 εγγραφή.' : `Μπήκαν ${n} εγγραφές.`); } catch { toast('Αυτό το αρχείο δεν είναι αντίγραφο της εφαρμογής.'); } return; }
  const d = e.target.dataset || {};
  if (d.have) { const c = cook(), have = { ...c.d[c.r].have, [d.have]: e.target.checked }; setDish(c.r, { have }); if ($('#got')) $('#got').textContent = Object.values(have).filter(Boolean).length; return; }
  if (!d.shop) return;
  const [date, id] = d.shop.split(':'), key = 'shop-' + date, done = { ...(S.state[key]?.done || {}) }; e.target.checked ? done[id] = true : delete done[id];
  const saved = save('state', key, { done, n: S.state[key]?.n || 1 }); keep(renderFood); await saved;
});
document.addEventListener('input', e => {
  if (e.target.closest('#log')) seen ||= { day: curDay().id, swaps: swapsNow() };
  if (e.target.id === 'kg' || e.target.id === 'rep') draft = edit === null ? { kg: $('#kg')?.value, reps: $('#rep').value } : { ...draft, [e.target.id === 'kg' ? 'kg' : 'reps']: e.target.value }; // of a set that is there already, only the number that he changed
  if (e.target.id === 'find') { find = e.target.value; $('#recList').innerHTML = recList(); for (const b of $$('[data-kind]')) b.setAttribute('aria-pressed', !find && b.dataset.kind === kind); }
});
const ro = new ResizeObserver(() => requestAnimationFrame(() => drawCharts())); ro.observe(document.body);

// ---------- Start ----------
async function start(back) {
  renderAll(); route(); connect(); if (cloud) { cloud.onchange = renderCloud; renderCloud(); } if (push) push.onchange = () => { if (F && document.activeElement?.id !== 'find') keep(renderFood); };
  try { F = await (await fetch('data/food.json')).json(); R = Object.fromEntries(F.recipes.map(r => [r.id, r])); keep(renderFood); bar(); }
  catch { for (const [q, t] of [['simera', 'Σήμερα'], ['diatrofi', 'Διατροφή']]) if ($('#' + q)) $('#' + q).innerHTML = `<header class="band"><div class="wrap"><h1>${t}</h1><p class="lead">Δεν φόρτωσε το μενού. Άνοιξε ξανά τη σελίδα.</p></div></header>`; }
  if (back?.open) { try { showSheet(...back.open); for (const [id, v] of back.vals || []) { const q = document.getElementById(id); if (q) { q.value = v; q.dispatchEvent(new Event('input', { bubbles: true })); } } } catch { /* the entry is gone */ } }
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ open, vals: $$('.sheet-in input').map(q => [q.id, q.value]) }));
hot?.ready ? hot.ready(start) : start(hot?.data);
}
