{
// ---------- Helpers ----------
const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (v, d = 0) => Number(v).toLocaleString('el-GR', { maximumFractionDigits: d });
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
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

let toastTimer;
function toast(text, undo) {
  const t = $('#toast'); t.innerHTML = `<span>${esc(text)}</span>${undo ? '<button type="button">Αναίρεση</button>' : ''}`; t.hidden = false;
  if (undo) $('button', t).onclick = () => { t.hidden = true; undo(); };
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, undo ? 8000 : 3500);
}

// ---------- Saved data: the viewer's own private part of the page's database ----------
const S = { ready: false, logs: [], measures: [], labs: [], state: {} };
let col = null;
const offline = t => { const o = $('#offline'); o.textContent = t; o.hidden = !t; };
async function connect() {
  const slow = setTimeout(() => offline('Τα αποθηκευμένα στοιχεία αργούν να έρθουν. Μπορείς να διαβάζεις κανονικά.'), 10000);
  const db = await window.claude?.use?.('db'), user = await window.claude?.use?.('user'), id = await user?.id?.();
  if (!db || !id) { clearTimeout(slow); offline('Δεν γίνεται αποθήκευση εδώ. Άνοιξε τη σελίδα στο claude.ai με τον λογαριασμό σου.'); return; }
  col = name => db.collection(`data/users/${id}/lists/${name}`);
  let left = 4;
  const sub = (name, q, put) => {
    let first = true;
    q.onSnapshot(s => {
      put(s.docs.map(d => ({ id: d.id, ...d.data() })));
      if (first && !s.metadata.fromCache) { first = false; if (!--left) { clearTimeout(slow); offline(''); S.ready = true; } }
      renderAll();
    }, () => { clearTimeout(slow); offline('Χάθηκε η σύνδεση με τα αποθηκευμένα στοιχεία. Κλείσε και άνοιξε ξανά τη σελίδα.'); S.ready = false; });
  };
  sub('logs', col('logs').where('date', '>=', addDays(today(), -400)).orderBy('date', 'desc').limit(1000), v => S.logs = v);
  const byDate = v => v.filter(m => isDate(m.date)).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  sub('measures', col('measures'), v => S.measures = byDate(v));
  sub('labs', col('labs'), v => S.labs = byDate(v));
  sub('state', col('state'), v => S.state = Object.fromEntries(v.map(d => [d.id, d])));
}
async function save(name, id, data) {
  if (!col || !S.ready) { toast('Δεν αποθηκεύτηκε: δεν υπάρχει σύνδεση ακόμη.'); return false; }
  const { id: _, ...body } = data || {};
  try { data ? await col(name).doc(id).set(body) : await col(name).doc(id).delete(); return true; }
  catch (e) { toast(e?.code === 'quota_exceeded' ? 'Δεν αποθηκεύτηκε: γέμισε ο χώρος.' : 'Δεν αποθηκεύτηκε. Δοκίμασε ξανά.'); return false; }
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

// ---------- Tab 1: programme ----------
let pickedDay = null, morning = 'floor';
const training = () => S.state.training || {};
const curDay = () => DAYS.find(d => d.id === (pickedDay || training().next)) || DAYS[0];
const logsOf = ex => S.logs.filter(l => l.ex === ex && isDate(l.date) && Array.isArray(l.sets)).sort((a, b) => a.date < b.date ? 1 : -1);
const lastBefore = (ex, date) => logsOf(ex).find(l => l.date < date);
const setsText = (l, ex) => {
  const u = EX[ex].unit === 's' ? '″' : '', kg = [...new Set(l.sets.map(s => s.kg ?? null))];
  return kg.length === 1 ? `${kg[0] == null ? '' : nf(kg[0], 2) + ' kg × '}${l.sets.map(s => nf(s.reps) + u).join(', ')}` : l.sets.map(s => `${s.kg == null ? '' : nf(s.kg, 2) + ' × '}${nf(s.reps)}${u}`).join(', ');
};
const planOf = ex => { for (const d of [curDay(), ...DAYS]) { const x = d.list.find(q => q[0] === ex); if (x) return x; } };
const planText = ([ex, sets, lo, hi, o = {}]) => `${sets} × ${lo === hi ? lo : lo + '–' + hi}${EX[ex].unit === 's' ? '″' : ''}${o.side ? ' ' + o.side : ''}`;
const barbell = ['bench', 'squat', 'thrust'];
function nextStep(ex) {
  const p = planOf(ex), l = logsOf(ex)[0]; if (!p || !l || EX[ex].body || p[4]?.body) return null;
  const top = l.sets.length >= p[1] && l.sets.every(s => s.reps >= p[3]);
  if (!top) return null;
  const kg = Math.max(...l.sets.map(s => s.kg || 0));
  return barbell.includes(ex) && kg ? `Επόμενη φορά: ${nf(kg + 2.5, 2)} kg` : 'Επόμενη φορά: ανέβα ένα βήμα στα κιλά';
}
function exRow(x) {
  const [ex, , , , o = {}] = x, e = EX[ex], done = S.logs.some(l => l.ex === ex && l.date === today()), last = logsOf(ex)[0], up = nextStep(ex);
  return `<li><button type="button" class="ex" data-ex="${ex}"><span class="thumb">${still(ex, .85)}</span><span class="t"><b>${esc(e.name)}</b><span class="plan">${planText(x)}${o.kg && !last ? ` · ξεκίνα με ${nf(o.kg, 1)} kg${e.hand ? ' σε κάθε χέρι' : ''}` : ''}</span>${last ? `<span class="last">${last.date === today() ? 'Σήμερα' : 'Τελευταία φορά ' + dmy(last.date)}: ${esc(setsText(last, ex))}</span>` : ''}${up ? `<span class="up">${esc(up)}</span>` : ''}</span><span class="mark" aria-hidden="true">${done ? '<svg viewBox="0 0 24 24"><path d="M5 13l4 4L19 7"/></svg>' : '<svg viewBox="0 0 24 24" class="go"><path d="M9 5l7 7-7 7"/></svg>'}</span></button></li>`;
}
function renderTrain() {
  const d = curDay(), next = training().next || DAYS[0].id, m = MORNING[morning];
  $('#programma').innerHTML = `
<header class="band"><div class="wrap hero">
  <div><h1>${esc(d.name)}</h1><p class="lead">${esc(d.focus)}. ${d.id === next ? 'Είναι η επόμενη προπόνησή σου.' : 'Επόμενη στη σειρά είναι η ' + esc(DAYS.find(q => q.id === next).name) + '.'}</p>
  <div class="plates" role="group" aria-label="Διάλεξε προπόνηση">${DAYS.map(q => `<button type="button" class="pl ${q.id}" data-day="${q.id}" aria-pressed="${q.id === d.id}"><i></i><span>${esc(q.name)}</span></button>`).join('')}</div></div>
  <div class="pic">${live(d.list[0][0])}</div></div></header>
<section class="wrap"><p class="hint">Πάτησε μια άσκηση για να δεις πώς γίνεται και να γράψεις τα κιλά σου.</p>
  <ul class="exs">${d.list.map(exRow).join('')}</ul>
  <button type="button" class="main" id="finish">Τελείωσα την ${esc(d.name)}</button>
  ${training().last && isDate(training().last.date) ? `<p class="small">Τελευταία προπόνηση: ${esc(DAYS.find(q => q.id === training().last.day)?.name)}, ${dmyy(training().last.date)}.</p>` : ''}</section>
<section class="wrap cols"><div><h2>Η εβδομάδα</h2><ol class="week"><li>Πάνω 1</li><li>Κάτω 1</li><li class="rest">Ξεκούραση</li><li>Πάνω 2</li><li>Κάτω 2</li></ol><p>Αν προλάβεις μόνο 3 μέρες, την επόμενη εβδομάδα συνεχίζεις από εκεί που έμεινες.</p>
  <h3>Αερόβιο</h3><p>3 φορές την εβδομάδα 30–35 λεπτά και 1 φορά 45 λεπτά περπάτημα, σε ρυθμό όπου μπορείς να μιλάς αλλά όχι να τραγουδάς.</p><button type="button" class="text" data-ex="walk">Πώς γίνεται το γρήγορο περπάτημα</button></div>
  <div><h2>Κανόνες</h2><ul class="rules"><li><b>Ζέσταμα:</b> 5 λεπτά και 2 ελαφριά σετ στην πρώτη άσκηση.</li><li><b>Πόσο βαριά:</b> σταματάς όταν νιώθεις ότι βγαίνουν άλλες 2 επαναλήψεις.</li><li><b>Διάλειμμα:</b> 2 λεπτά στις μεγάλες ασκήσεις, 1 στις μικρές. Μπορείς να κάνεις και δύο ασκήσεις κολλητά (super set).</li><li><b>Πρόοδος:</b> όταν βγάλεις το πάνω όριο σε όλα τα σετ, +2,5 kg ή το επόμενο βήμα.</li><li><b>Μέση:</b> την κρατάς ίσια. Όχι plank (να κρατιέσαι σαν σανίδα στους αγκώνες) και όχι διάταση προς τις μύτες των ποδιών.</li><li><b>Αναπνοή:</b> βγάζεις αέρα στη δύσκολη φάση, δεν την κρατάς. Μια ${link('μικρή μελέτη σε πάγκο', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12801646/')} δεν βρήκε διαφορά στην πίεση, αλλά οι ερευνητές προτείνουν την εκπνοή.</li><li><b>Όριο:</b> όχι δοκιμή στο μέγιστο βάρος.</li></ul><p class="small">Οι κανόνες για τη μέση και το όριο είναι δική μου προφύλαξη.</p></div></section>
<section class="tint"><div class="wrap"><h2>Το πρωί στη δουλειά</h2><div class="seg" role="group" aria-label="Εκδοχή">${Object.entries(MORNING).map(([k, v]) => `<button type="button" data-morning="${k}" aria-pressed="${k === morning}">${esc(v.name)}</button>`).join('')}</div>
  <p>${esc(m.rounds)}. 3 πρωινά την εβδομάδα τις πρώτες 2 εβδομάδες, μετά 4 με 5. Όταν γίνει εύκολο, κράτημα 8″ και μετά τρίτος γύρος.</p>
  <ul class="tiles">${m.list.map(([ex, t]) => `<li><button type="button" class="tile" data-ex="${ex}">${still(ex, .9)}<b>${esc(EX[ex].name)}</b><span>${esc(t)}</span></button></li>`).join('')}</ul></div></section>
<section class="wrap cols"><div class="stop"><h2>Πότε σταματάς</h2><p>Σταμάτα την άσκηση αν <b>μουδιάσει ή πονέσει το πόδι</b>, και συνέχισε με τις υπόλοιπες μόνο αν περάσει αμέσως.</p><p><b>Κάλεσε αμέσως 112 ή 199</b> αν έχεις μούδιασμα γύρω από τα γεννητικά όργανα ή τον πρωκτό, δυσκολία να ελέγξεις ούρα ή κόπρανα, μούδιασμα ή αδυναμία που χειροτερεύει και στα δύο πόδια, πόνο στο στήθος ή λιποθυμία στην άσκηση.</p><p class="small">Πηγές: ${link('NHS, μέση', 'https://www.nhs.uk/conditions/sciatica/')}, ${link('NHS, πόνος στο στήθος', 'https://www.nhs.uk/conditions/heart-attack/')}, ${link('NHS, λιποθυμία', 'https://www.nhs.uk/conditions/fainting/')}</p></div>
  <div><h2>Γιατί έτσι</h2><ul class="why">${TRAIN_WHY.map(([t, s, u]) => `<li>${esc(t)} ${link(s, u)}</li>`).join('')}</ul></div></section>`;
}
function exSheet(ex) {
  const e = EX[ex], p = ex === 'walk' ? null : planOf(ex), mine = !!p, now = logsOf(ex).find(l => l.date === today()), prev = lastBefore(ex, today()), n = mine ? p[1] : 0, up = nextStep(ex);
  const val = (i, k) => now?.sets[i]?.[k], hint = (i, k) => prev?.sets[Math.min(i, prev.sets.length - 1)]?.[k] ?? (k === 'kg' ? p[4]?.kg : p[2]);
  const hist = logsOf(ex).slice(0, 6);
  return `<h2 id="sheetTitle">${esc(e.name)}</h2><p class="sub">${esc(e.en)}${mine ? ' · ' + planText(p) : ''}</p>
<div class="stage">${live(ex)}</div><p class="mus"><i></i>${esc(e.muscles)}</p>${mine ? '<button type="button" class="text" id="toLog">Γράψε τα σημερινά σου σετ</button>' : ''}
<div class="pair"><figure>${still(ex, 0)}<figcaption>Αρχή</figcaption></figure><figure>${still(ex, 1)}<figcaption>Τέλος</figcaption></figure></div>
<h3>Πώς γίνεται</h3><ol class="steps">${e.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
<h3>Συχνά λάθη</h3><ul class="bad">${e.wrong.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
<p><a class="btn" href="${e.video}" target="_blank" rel="noopener">Δες βίντεο στο YouTube</a></p>${e.videoNote ? `<p class="small">${esc(e.videoNote)}</p>` : ''}
${e.photo ? `<figure class="photo"><img src="photos/${e.photo}.jpg" alt="Το μηχάνημα στο γυμναστήριό σου" loading="lazy"><figcaption>Στο γυμναστήριό σου</figcaption></figure>` : ''}
${mine ? `<form id="logForm" data-ex="${ex}" novalidate><h3>Σήμερα</h3>${prev ? `<p class="small">Τελευταία φορά ${dmy(prev.date)}: ${esc(setsText(prev, ex))}</p>` : ''}${up && !now ? `<p class="up">${esc(up)}</p>` : ''}
<div class="sets">${Array.from({ length: Math.max(n, now?.sets.length || 0) }, (_, i) => `<div class="set"><span>Σετ ${i + 1}</span>${e.body || (p[4]?.body) ? '' : `<label>Κιλά${e.hand ? ' σε κάθε χέρι' : ''}<input id="kg${i}" inputmode="decimal" autocomplete="off" placeholder="${hint(i, 'kg') == null ? '' : nf(hint(i, 'kg'), 2)}" value="${val(i, 'kg') == null ? '' : nf(val(i, 'kg'), 2)}"></label>`}<label>${e.unit === 's' ? 'Δευτερόλεπτα' : 'Επαναλήψεις'}<input id="rep${i}" inputmode="numeric" autocomplete="off" placeholder="${esc(hint(i, 'reps'))}" value="${esc(val(i, 'reps'))}"></label></div>`).join('')}</div>
<p class="err" id="logErr" role="alert"></p><div class="acts"><button class="main">Αποθήκευση</button>${now ? '<button type="button" class="text" id="logDel">Σβήσε τη σημερινή καταγραφή</button>' : ''}</div></form>` : ''}
${hist.length ? `<h3>Ιστορικό</h3><ul class="hist">${hist.map(l => `<li><span>${dmyy(l.date)}</span><span>${esc(setsText(l, ex))}</span></li>`).join('')}</ul>` : ''}`;
}
async function saveLog(f) {
  const ex = f.dataset.ex, sets = [], err = $('#logErr');
  err.textContent = '';
  for (let i = 0; $('#rep' + i); i++) {
    const r = parse($('#rep' + i).value), kgEl = $('#kg' + i), kg = kgEl ? parse(kgEl.value) : null;
    if (r === null && kg === null) continue;
    if (r === null) return err.textContent = `Σετ ${i + 1}: γράψε και ${EX[ex].unit === 's' ? 'τα δευτερόλεπτα' : 'τις επαναλήψεις'}.`;
    if (!(r >= 1 && r <= 600 && Number.isInteger(r))) return err.textContent = `Σετ ${i + 1}: ${EX[ex].unit === 's' ? 'τα δευτερόλεπτα' : 'οι επαναλήψεις'} θέλουν ακέραιο αριθμό, π.χ. ${EX[ex].unit === 's' ? 30 : 10}.`;
    if (kgEl && !kgEl.value.trim()) return err.textContent = `Σετ ${i + 1}: γράψε και τα κιλά. Αν δεν είχες βάρος, γράψε 0.`;
    if (kg !== null && !(kg >= 0 && kg <= 400)) return err.textContent = `Σετ ${i + 1}: τα κιλά θέλουν αριθμό από 0 ως 400, π.χ. 62,5.`;
    sets.push(kg === null ? { reps: r } : { kg, reps: r });
  }
  if (!sets.length) return err.textContent = 'Γράψε τουλάχιστον ένα σετ.';
  if (await save('logs', today() + '_' + ex, { date: today(), ex, day: curDay().id, sets })) { closeSheet(); toast('Αποθηκεύτηκε: ' + EX[ex].name); }
}

// ---------- Tab 2: measurements ----------
const T = {
  measures: { title: 'μέτρηση', fields: [
    { k: 'weight', name: 'Βάρος', unit: 'kg', min: 30, max: 250, d: 1 }, { k: 'fat', name: 'Λίπος', unit: '%', min: 3, max: 60, d: 1 }, { k: 'muscle', name: 'Μυϊκή μάζα', unit: 'kg', min: 10, max: 120, d: 1 },
    { k: 'visceral', name: 'Σπλαχνικό λίπος', unit: '', min: 1, max: 60, d: 1, help: 'Το λίπος γύρω από τα όργανα, ο δείκτης που δείχνει η ζυγαριά' }, { k: 'water', name: 'Νερό', unit: '%', min: 20, max: 80, d: 1 }, { k: 'waist', name: 'Μέση', unit: 'cm', min: 40, max: 200, d: 1, help: 'Με μεζούρα, στο ύψος του αφαλού' }] },
  labs: { title: 'ανάλυση', fields: [
    { k: 'ldl', name: 'LDL', unit: 'mg/dL', min: 10, max: 600, d: 0, help: 'Η «κακή» χοληστερίνη' }, { k: 'total', name: 'Ολική χοληστερίνη', unit: 'mg/dL', min: 50, max: 900, d: 0 }, { k: 'hdl', name: 'HDL', unit: 'mg/dL', min: 5, max: 200, d: 0, help: 'Η «καλή» χοληστερίνη' }, { k: 'tg', name: 'Τριγλυκερίδια', unit: 'mg/dL', min: 10, max: 5000, d: 0, help: 'Λίπος που κυκλοφορεί στο αίμα' }] }
};
const metric = { measures: 'weight', labs: 'ldl' };
const series = (list, k) => S[list].filter(m => typeof m[k] === 'number').map(m => ({ date: m.date, v: m[k] }));
function tracker(list) {
  const t = T[list], F = t.fields.find(f => f.k === metric[list]), all = S[list];
  if (!all.length) return `<div class="empty"><p>${S.ready ? 'Δεν υπάρχει ακόμη ' + t.title + '. Βάλε την πρώτη και από τη δεύτερη θα βλέπεις τη διαφορά.' : 'Φορτώνω τα στοιχεία σου…'}</p></div>`;
  const s = series(list, F.k), last = s.at(-1), first = s[0];
  return `<div class="chips" role="group" aria-label="Τι δείχνει το γράφημα">${t.fields.map(f => { const q = series(list, f.k), l = q.at(-1); return `<button type="button" data-metric="${list}:${f.k}" aria-pressed="${f.k === F.k}"><span>${esc(f.name)}</span><b>${l ? nf(l.v, f.d) + (f.unit && f.unit !== 'mg/dL' ? ' ' + f.unit : '') : '–'}</b><small>${q.length > 1 ? signed(l.v - q[0].v, f.d) + ' από την αρχή' : q.length ? 'πρώτη τιμή' : 'καμία τιμή'}</small></button>`; }).join('')}</div>
${s.length ? `<div class="chart" data-chart="${list}" tabindex="0" role="img" aria-label="${esc(F.name)}: από ${nf(first.v, F.d)} στις ${dmyy(first.date)} σε ${nf(last.v, F.d)} στις ${dmyy(last.date)}"><svg></svg><div class="tip" hidden></div></div>` : `<p class="empty">Δεν έχεις βάλει τιμή για «${esc(F.name)}».</p>`}`;
}
function table(list) {
  const t = T[list], used = t.fields.filter(f => S[list].some(m => typeof m[f.k] === 'number'));
  if (!S[list].length) return '';
  return `<ul class="recs">${[...S[list]].reverse().map(m => `<li><div><b>${dmyy(m.date)}</b><p>${used.filter(f => typeof m[f.k] === 'number').map(f => `<span>${esc(f.name)} <b>${nf(m[f.k], f.d)}</b>${f.unit ? ' ' + f.unit : ''}</span>`).join('')}</p></div><div class="acts"><button type="button" class="text" data-edit="${list}:${esc(m.id)}">Διόρθωση</button><button type="button" class="text" data-del="${list}:${esc(m.id)}">Διαγραφή</button></div></li>`).join('')}</ul>`;
}
function summary() {
  const w = S.measures.filter(m => typeof m.weight === 'number' && typeof m.fat === 'number');
  if (w.length < 2) return '';
  const fatKg = m => m.weight * m.fat / 100, a = w[0], b = w.at(-1), df = fatKg(b) - fatKg(a), dl = (b.weight - fatKg(b)) - (a.weight - fatKg(a));
  return `<p class="lead">Από ${dmyy(a.date)}: <b>${signed(df)} kg λίπος</b> και <b>${signed(dl)} kg όλα τα υπόλοιπα</b> (μύες, νερό, οστά).</p>`;
}
const phone = window.claude?.backup; // only in the phone version (phone/store.js)
function renderMeasure() {
  $('#metriseis').innerHTML = `
<header class="band"><div class="wrap"><div class="row"><h1>Μετρήσεις</h1><button type="button" class="main light" data-add="measures">Νέα μέτρηση</button></div>${summary()}${tracker('measures')}</div></header>
<section class="wrap cols"><div><h2>Όλες οι μετρήσεις</h2>${table('measures') || '<p>Εδώ θα μαζεύονται, με κουμπί για διόρθωση ή διαγραφή.</p>'}</div>
<div><h2>Για να συγκρίνονται σωστά</h2><ul class="rules"><li><b>Ίδια ζυγαριά</b> κάθε φορά. Δύο μηχανήματα δίνουν διαφορετικά νούμερα.</li><li><b>Ίδια ώρα:</b> πρωί, μετά την τουαλέτα, πριν φας και πιεις.</li><li><b>Όχι μετά από προπόνηση.</b></li><li><b>Μία φορά τον μήνα</b> για το λίπος. Μετράει η πορεία, όχι μία τιμή.</li></ul><p class="small">Το νερό, το φαγητό και η πρόσφατη άσκηση μπορεί να αλλάξουν λίγο την ένδειξη: ${link('Potter 2025', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12678178')}. Το «μία φορά τον μήνα» είναι δική μου εκτίμηση.</p></div></section>
<section class="tint"><div class="wrap"><div class="row"><h2>Αναλύσεις αίματος</h2><button type="button" class="main" data-add="labs">Νέα ανάλυση</button></div>${tracker('labs')}${table('labs')}<p class="small">Η σελίδα κρατά μόνο τις τιμές. Τους στόχους και τη θεραπεία τα αποφασίζει ο γιατρός σου.</p></div></section>${phone ? `<section class="wrap"><h2>Αντίγραφο ασφαλείας</h2><p>Τα στοιχεία σου υπάρχουν μόνο σε αυτό το κινητό. Άνοιγε την εφαρμογή πάντα από το εικονίδιο στην οθόνη, γιατί το Safari κρατά χωριστές εγγραφές. Κράτα ένα αντίγραφο μία φορά τον μήνα, π.χ. στα Αρχεία του iCloud.</p><p class="acts"><button type="button" class="main" id="backup">Κράτα αντίγραφο</button><button type="button" class="text" id="restore">Φέρε στοιχεία από αντίγραφο</button></p><input type="file" id="restoreFile" accept=".json,application/json" hidden></section>` : ''}`;
  drawCharts();
}
function drawCharts() {
  for (const box of $$('[data-chart]')) {
    const list = box.dataset.chart, F = T[list].fields.find(f => f.k === metric[list]), s = series(list, F.k), svg = $('svg', box), W = box.clientWidth, H = 210;
    if (!W || !s.length) continue;
    const vs = s.map(p => p.v), span = Math.max(Math.max(...vs) - Math.min(...vs), F.d ? 2 : 20), lo = Math.min(...vs) - span * .25, hi = Math.max(...vs) + span * .3;
    const t0 = day0(s[0].date), t1 = day0(s.at(-1).date), L = 46, R = 26, X = p => t1 > t0 ? L + (day0(p.date) - t0) / (t1 - t0) * (W - L - R) : (L + W - R) / 2, Y = v => 14 + (hi - v) / (hi - lo) * (H - 44);
    const step = [.5, 1, 2, 5, 10, 20, 50, 100, 200, 500].find(q => (hi - lo) / q <= 4) || 1000, ticks = []; for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v);
    const P = s.map(p => [X(p), Y(p.v)]), e = P.at(-1), anchor = s.length > 1 ? 'end' : 'middle';
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.style.height = H + 'px';
    svg.innerHTML = ticks.map(v => `<path class="grid" d="M${L} ${Y(v)}H${W - R}"/><text class="ax" x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${nf(v, 1)}</text>`).join('') +
      (P.length > 1 ? `<path class="ln" d="M${P.map(p => p.join(' ')).join('L')}"/>` : '') + P.map(p => `<circle class="pt" cx="${p[0]}" cy="${p[1]}" r="5"/>`).join('') +
      `<text class="val" x="${e[0] + (anchor === 'end' ? 6 : 0)}" y="${e[1] - 13}" text-anchor="${anchor}">${nf(s.at(-1).v, F.d)}</text>` +
      `<text class="ax" x="${P[0][0]}" y="${H - 6}" text-anchor="${s.length > 1 ? 'start' : 'middle'}">${dmyy(s[0].date)}</text>${s.length > 1 ? `<text class="ax" x="${W - R}" y="${H - 6}" text-anchor="end">${dmyy(s.at(-1).date)}</text>` : ''}<path class="cur" d=""/>`;
    let at = s.length - 1; const tip = $('.tip', box);
    const show = i => { at = i; tip.hidden = false; tip.textContent = `${dmyy(s[i].date)}: ${nf(s[i].v, F.d)}${F.unit ? ' ' + F.unit : ''}`; $('.cur', svg).setAttribute('d', `M${P[i][0]} 8V${H - 26}`); tip.style.left = Math.min(Math.max(P[i][0], 80), W - 80) + 'px'; };
    const hide = () => { tip.hidden = true; $('.cur', svg).setAttribute('d', ''); };
    box.onpointermove = box.onpointerdown = ev => { const x = ev.clientX - box.getBoundingClientRect().left; show(P.reduce((b, p, i) => Math.abs(p[0] - x) < Math.abs(P[b][0] - x) ? i : b, 0)); };
    box.onpointerleave = hide; box.onblur = hide; box.onfocus = () => show(at);
    box.onkeydown = ev => { const k = { ArrowLeft: -1, ArrowRight: 1 }[ev.key]; if (k) { ev.preventDefault(); show(Math.min(Math.max(at + k, 0), s.length - 1)); } };
  }
}
function recSheet(list, id) {
  const m = S[list].find(q => q.id === id), t = T[list];
  return `<h2 id="sheetTitle">${m ? 'Διόρθωση' : 'Νέα ' + t.title}</h2><form id="recForm" data-list="${list}" data-id="${esc(id || '')}" novalidate>
<label class="f">Ημερομηνία<input id="r_date" type="date" max="${today()}" value="${esc(m?.date || today())}"></label><div class="grid2">${t.fields.map(f => `<label class="f">${esc(f.name)}${f.unit ? ` (${f.unit})` : ''}<input id="r_${f.k}" inputmode="decimal" autocomplete="off" value="${typeof m?.[f.k] === 'number' ? nf(m[f.k], 2).replace(/\./g, '') : ''}">${f.help ? `<small>${esc(f.help)}</small>` : ''}</label>`).join('')}</div>
<p class="small">${list === 'labs' ? 'Συμπλήρωσε όσα γράφει το χαρτί της ανάλυσης.' : 'Συμπλήρωσε όσα δείχνει η ζυγαριά.'} Τα υπόλοιπα άφησέ τα κενά.</p><p class="err" id="recErr" role="alert"></p><button class="main">Αποθήκευση</button></form>`;
}
async function saveRec(f) {
  const list = f.dataset.list, err = $('#recErr'), date = $('#r_date').value, out = { date }; let any = 0;
  err.textContent = '';
  if (!isDate(date) || date > today() || date < '1990-01-01') return err.textContent = 'Διάλεξε μια ημερομηνία ως σήμερα.';
  for (const q of T[list].fields) {
    const v = parse($('#r_' + q.k).value); if (v === null) continue;
    if (!(v >= q.min && v <= q.max)) { $('#r_' + q.k).focus(); return err.textContent = `${q.name}: γράψε αριθμό από ${nf(q.min)} ως ${nf(q.max)}${q.unit ? ' ' + q.unit : ''}.`; }
    out[q.k] = v; any++;
  }
  if (!any) return err.textContent = 'Γράψε τουλάχιστον μία τιμή.';
  if (out.muscle && out.weight && out.muscle >= out.weight) return err.textContent = 'Η μυϊκή μάζα δεν μπορεί να είναι ίση με το βάρος ή μεγαλύτερη. Μήπως η ζυγαριά τη δίνει σε ποσοστό;';
  const id = f.dataset.id || 'm' + Date.now().toString(36);
  if (await save(list, id, out)) { closeSheet(); toast('Αποθηκεύτηκε.'); }
}

// ---------- Tab 3: food ----------
const eggs = v => { const q = Math.max(.5, Math.round(v * 2) / 2); return q === .5 ? 'μισό αυγό' : q === 1 ? '1 αυγό' : nf(q, 1) + ' αυγά'; };
const PEOPLE = 2, START = '2026-12-28'; // Monday of week 1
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
const fits = (r, p, P) => {
  const main = 'ld'.includes(p.uses[0].slot), kinds = !main ? [R[p.orig].type] : p.cook % 7 === 2 || p.cook % 7 === 6 ? ['batch', 'quick'] : ['quick']; // cooking stays on Sunday and Wednesday
  return kinds.includes(r.type) && p.uses.every(u => (u.age <= r.keeps_days || r.freezes) && !(u.slot === 'l' && u.i % 7 < 5 && !r.microwave_ok)) &&
    !Object.values(P).some(q => q !== p && q.id === r.id && q.uses.some(a => p.uses.some(b => a.i === b.i)));
};
function dayTotal(P, i) {
  const t = { kcal: 0, p: 0, sat: 0, fib: 0 };
  for (const k in t) { for (const slot of 'blds') { const q = potOf(P, i, slot); if (q) t[k] += R[q.id].n[k]; } for (const x of F.menu[i].x) t[k] += F.extras[x].n[k]; }
  return { ...t, satp: t.sat * 900 / t.kcal };
}
const portions = p => p.uses.length * PEOPLE;
const g = v => v >= 1000 ? nf(v / 1000, 2) + (Math.round(v / 10) === 100 ? ' κιλό' : ' κιλά') : nf(v < 20 ? Math.round(v) || 1 : Math.round(v / 5) * 5) + ' γρ.';
// Shopping goes with the cooking day: Sunday covers Sunday to Tuesday, Wednesday covers Wednesday to Saturday.
// A breakfast made and eaten the same morning is bought on the trip before.
const buyDay = p => p.uses.every(u => u.slot === 'b' && !u.age) ? mod(p.cook - 1, 14) : p.cook;
const TRIPS = [{ cook: 13, days: [13, 0, 1] }, { cook: 2, days: [2, 3, 4, 5] }, { cook: 6, days: [6, 7, 8] }, { cook: 9, days: [9, 10, 11, 12] }];
const tripDate = t => addDays(refDay(), mod(t.cook - between(START, refDay()), 14));
function shopping(P, t) {
  const sum = {}, put = (id, w) => { const r = RAW[id]; if (r) { id = r[0]; w *= r[1]; } sum[id] = (sum[id] || 0) + w; };
  for (const p of Object.values(P)) if (t.days.includes(buyDay(p))) for (const q of R[p.id].ingredients) put(q.id, q.g * portions(p) / R[p.id].portions);
  for (const i of t.days) for (const x of F.menu[i].x) for (const q of F.extras[x].ingredients) put(q.id, q.g * PEOPLE);
  return AISLES.map((name, a) => ({ name, items: Object.entries(sum).filter(([id]) => SHOP[id][1] === a).map(([id, w]) => { const [n, , pc, pn, dry] = SHOP[id]; const c = pc && Math.ceil(w / pc - .15); return { id, n, q: ['167747', '168156'].includes(id) ? `περίπου ${c}, για ${g(w)} χυμό` : a === 7 ? g(w) : g(w) + (dry ? ' στραγγισμένα' : '') + (id === '172183' ? `, από ${c} αυγά` : pc ? c > 1 ? `, περίπου ${c} ${pn}` : `, περίπου 1${pn.startsWith('κουτιά') ? pn.replace('κουτιά', ' κουτί') : pn === 'πίτες' ? ' πίτα' : ''}` : '') }; }).sort((x, y) => x.n.localeCompare(y.n, 'el')) })).filter(q => q.items.length);
}
const inGoals = t => ({ kcal: Math.abs(t.kcal / GOAL.kcal - 1) <= .07, p: t.p >= GOAL.pmin && t.p <= GOAL.pmax, sat: t.satp < GOAL.sat, fib: t.fib >= GOAL.fib });
const bar = (name, v, txt, ok, max) => `<div class="goal ${ok ? 'ok' : 'off'}"><span>${name}</span><b>${txt}</b><i><u style="width:${Math.min(100, v / max * 100)}%"></u></i><small>${ok ? 'μέσα στον στόχο' : 'έξω από τον στόχο'}</small></div>`;
function goals(t) {
  const ok = inGoals(t);
  return `<div class="goals">${bar('Θερμίδες', t.kcal, nf(t.kcal), ok.kcal, GOAL.kcal * 1.15)}${bar('Πρωτεΐνη', t.p, nf(t.p) + ' γρ.', ok.p, 190)}${bar('Κορεσμένα λιπαρά', t.satp, nf(t.satp, 1) + '%', ok.sat, 10)}${bar('Φυτικές ίνες', t.fib, nf(t.fib) + ' γρ.', ok.fib, 60)}</div>`;
}
function mealRow(P, i, slot) {
  const p = potOf(P, i, slot); if (!p) return '';
  const r = R[p.id], u = p.uses.find(q => q.i === i && q.slot === slot), main = 'ld'.includes(slot);
  const note = !main ? (u.age > r.keeps_days || (u.age && r.keeps_days > 5) ? 'από την κατάψυξη' : u.age ? 'έτοιμο από ' + WDacc[p.cook % 7] : `${r.minutes} λεπτά`) : u.age > r.keeps_days ? 'από την κατάψυξη' : u.age ? `έτοιμο από ${WDacc[p.cook % 7]}${r.rice && u.age > 1 ? ', το ρύζι από την κατάψυξη' : ''}` : r.type === 'quick' ? `${r.minutes} λεπτά` : 'μαγειρεύεται την ίδια μέρα';
  return `<li class="meal"><button type="button" class="open" data-recipe="${p.id}" data-pot="${esc(p.key)}"><small>${SLOT[slot]}${slot === 'l' && i % 7 < 5 ? ' στη δουλειά' : ''}</small><b>${esc(r.name)}</b><span>${nf(r.n.kcal)} θερμίδες · ${nf(r.n.p)} γρ. πρωτεΐνη · ${note}</span></button><button type="button" class="text" data-swap="${esc(p.key)}" aria-label="Άλλαξε: ${esc(r.name)}">Άλλαξε</button></li>`;
}
const cooksOf = (P, i) => Object.values(P).filter(p => p.cook === i && 'ld'.includes(p.uses[0].slot) && (i % 7 === 2 || i % 7 === 6));
const prepsOf = (P, i) => Object.values(P).filter(p => p.cook === i && 'bs'.includes(p.uses[0].slot) && p.uses.some(u => u.age)); // breakfasts and snacks made ahead
const WHEN = { b: ' πρωί', l: ' μεσημέρι', d: ' βράδυ', s: ' σνακ' };
const potCard = (p, on) => { const r = R[p.id]; return `<button type="button" class="open pot" data-recipe="${p.id}" data-pot="${esc(p.key)}"><b>${esc(r.name)}</b><span>${portions(p)} μερίδες · ${r.active_minutes ? `${r.active_minutes} λεπτά στην κουζίνα από ${r.minutes} συνολικά` : r.minutes + ' λεπτά'}</span><span>Για: ${[...p.uses].sort((a, b) => a.age - b.age).map(u => WD[u.i % 7] + ' ' + dmy(addDays(on, u.age)) + WHEN[u.slot]).join(', ')}</span>${'ld'.includes(p.uses[0].slot) && p.uses.some(u => u.age > r.keeps_days) ? '<span class="up">2 μερίδες πάνε στην κατάψυξη</span>' : r.keeps_days > 5 ? '<span class="up">Μπαίνει στην κατάψυξη</span>' : ''}</button>`; };
const cookView = (cooks, preps, title, on) => `<section class="tint"><div class="wrap"><h2>${title}</h2>${cooks.length ? `<div class="cook">${cooks.map(p => potCard(p, on)).join('')}</div>` : ''}${preps.length ? `<h3>${cooks.length ? 'Ετοίμασε και για' : 'Για'} πρωινό και σνακ</h3><div class="cook preps">${preps.map(p => potCard(p, on)).join('')}</div>` : ''}</div></section>`;
function menuView(P) {
  const i = day ?? Math.max(0, todayIdx()), t = dayTotal(P, i), m = F.menu[i], thaw = [...'ld'].map(q => potOf(P, (i + 1) % 14, q)).filter((p, k) => p.uses.find(u => u.i === (i + 1) % 14 && u.slot === 'ld'[k]).age > R[p.id].keeps_days), cooks = cooksOf(P, i), preps = prepsOf(P, i), from = TRIPS.find(q => q.days.includes(i)).cook, verb = cooks.length ? ['Μαγειρεύεις', 'μαγειρεύεις'] : ['Ετοιμάζεις', 'ετοιμάζεις'], date = q => addDays(early() ? START : addDays(today(), -todayIdx()), q);
  const cooked = addDays(date(i), -mod(i - from, 14)); // the Sunday or Wednesday that feeds the chosen day
  const xs = Object.entries(m.x.reduce((a, x) => (a[x] = (a[x] || 0) + 1, a), {}));
  const week = w => `<div class="wk"><span>Εβδομάδα ${w + 1}</span>${WD.map((n, k) => { const q = w * 7 + k; return `<button type="button" data-mday="${q}" aria-pressed="${q === i}" class="${q === todayIdx() ? 'now' : ''}${k === 2 || k === 6 ? ' ck' : ''}" aria-label="${n}, εβδομάδα ${w + 1}${q === todayIdx() ? ', σήμερα' : ''}">${n.slice(0, 2)}</button>`; }).join('')}</div>`;
  return `<section class="wrap"><div class="weeks">${week(0)}${week(1)}</div><p class="small">Οι μέρες με την κατσαρόλα από κάτω είναι οι μέρες που μαγειρεύεις.</p>
${early() ? `<p class="note">Το μενού ξεκινά <b>Δευτέρα ${dmy(START)}</b>. Ψωνίζεις και μαγειρεύεις πρώτη φορά την <b>Κυριακή ${dmy(addDays(START, -1))}</b>, και τρως από αυτά ήδη το ίδιο βράδυ.</p>` : ''}</section>
<section class="wrap cols wide"><div><h2>${WD[i % 7]} ${dmy(date(i))}${i === todayIdx() ? ', σήμερα' : ''}</h2><ul class="meals">${[...'blsd'].map(q => mealRow(P, i, q)).join('')}</ul>${thaw.length ? `<p class="note"><b>Για αύριο:</b> βάλε απόψε από την κατάψυξη στο ψυγείο ${thaw.map(p => esc(R[p.id].name)).join(' και ')}.</p>` : ''}<h3>Μαζί με αυτά</h3><ul class="xs">${xs.map(([x, n]) => `<li>${esc(F.extras[x].name)}${n > 1 ? `, ${n} φορές` : ''}</li>`).join('')}</ul></div>
<div><h2>Η μέρα σε νούμερα</h2>${goals(t)}<p class="small">Ανά άτομο, χωρίς το αλάτι που προσθέτεις εσύ.</p></div></section>
${cooks.length || preps.length ? cookView(cooks, preps, i === todayIdx() ? `Σήμερα ${verb[1]}` : `${verb[0]} ${WDacc[i % 7]} ${dmy(date(i))}`, date(i)) : ''}${from === i ? '' : cookView(cooksOf(P, from), prepsOf(P, from), `${cooked < START ? 'Πρώτο μαγείρεμα' : 'Μαγείρεμα'}: ${WD[from % 7]} ${dmy(cooked)}`, cooked)}`;
}
function shopView(P) {
  const order = [...TRIPS].sort((a, b) => tripDate(a) < tripDate(b) ? -1 : 1), t = order.find(q => q.cook === shopSel) || order[0], date = tripDate(t), done = S.state['shop-' + date]?.done || {}, list = shopping(P, t), all = list.flatMap(q => q.items), n = all.filter(q => done[q.id]).length;
  return `<section class="wrap"><div class="seg trips" role="group" aria-label="Ποια αγορά">${order.map(q => `<button type="button" data-trip="${q.cook}" aria-pressed="${q === t}">${WD[q.cook % 7]} ${dmy(tripDate(q))}</button>`).join('')}</div>
<h2>Λίστα αγορών</h2><p>Για το μαγείρεμα της ${t.cook % 7 === 6 ? 'Κυριακής' : 'Τετάρτης'} ${dmy(date)} και όσα τρώτε από ${WD[t.days[0] % 7]} ως ${WD[t.days.at(-1) % 7]}, μαζί με το πρωινό της ${t.cook % 7 === 6 ? 'Τετάρτης' : 'Κυριακής'}, για ${PEOPLE} άτομα. <b>${n} από ${all.length}</b> στο καλάθι.</p>
<div class="aisles">${list.map(a => `<div><h3>${esc(a.name)}</h3><ul class="shop">${a.items.map(q => `<li><label><input type="checkbox" id="c_${q.id}" data-shop="${date}:${q.id}" ${done[q.id] ? 'checked' : ''}><span><b>${esc(q.n)}</b> ${esc(q.q)}</span></label></li>`).join('')}</ul></div>`).join('')}</div>
<button type="button" class="text" id="copyList">Αντιγραφή της λίστας</button></section>`;
}
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const recCard = r => `<li><button type="button" class="open" data-recipe="${r.id}"><b>${esc(r.name)}</b><span>${nf(r.n.kcal)} θερμίδες · ${nf(r.n.p)} γρ. πρωτεΐνη · ${nf(r.n.sat, 1)} γρ. κορεσμένα</span><span>${r.active_minutes && r.active_minutes < r.minutes ? `${r.active_minutes} λεπτά στην κουζίνα, ${r.minutes} συνολικά` : r.minutes + ' λεπτά'}</span></button></li>`;
const recList = () => { const q = plain(find.trim()), l = F.recipes.filter(r => q ? plain(r.name + ' ' + r.ingredients.map(i => i.gr).join(' ')).includes(q) : r.type === kind); return l.length ? l.map(recCard).join('') : '<li class="empty">Καμία συνταγή με αυτό. Δοκίμασε ένα υλικό, π.χ. «ρεβίθια».</li>'; };
const recView = () => `<section class="wrap"><h2>${F.recipes.length} συνταγές</h2><label class="f">Ψάξε με όνομα ή υλικό<input id="find" type="search" value="${esc(find)}" autocomplete="off"></label><div class="seg" role="group" aria-label="Είδος">${Object.entries(TYPE).map(([k, v]) => `<button type="button" data-kind="${k}" aria-pressed="${!find && k === kind}">${v}</button>`).join('')}</div><ul class="recipes" id="recList">${recList()}</ul></section>`;
const pmid = (t, id) => link(t, 'https://pubmed.ncbi.nlm.nih.gov/' + id + '/');
const whyView = () => `<section class="wrap cols"><div><h2>Οι στόχοι της ημέρας</h2><ul class="rules"><li><b>Περίπου ${nf(GOAL.kcal)} θερμίδες.</b> Λίγο κάτω από όσες υπολογίζω ότι καις, ώστε να φεύγει λίπος χωρίς να πέφτει πολύ το βάρος. Βγήκε από την εξίσωση ${pmid('Mifflin 1990', 2305711)}, και η προσαρμογή για την άσκηση είναι δική μου εκτίμηση.</li><li><b>130–175 γρ. πρωτεΐνη.</b> Για μυϊκή μάζα προτείνονται 1,4 ως 2 γρ. ανά κιλό βάρους (${pmid('Jäger 2017', 28642676)}). Πάνω από περίπου 1,6 δεν φάνηκε επιπλέον κέρδος (${pmid('Morton 2018', 28698222)}).</li><li><b>Κορεσμένα λιπαρά κάτω από 7%</b> των θερμίδων. Είναι το λίπος που έχουν το βούτυρο, το τυρί και το λιπαρό κρέας. Το 7% είναι το αυστηρό όριο των ευρωπαϊκών οδηγιών, για όσους έχουν υψηλή χοληστερίνη (${link('ESC/EAS 2019', 'https://academic.oup.com/eurheartj/article/41/1/111/5556353')}).</li><li><b>Τουλάχιστον 30 γρ. φυτικές ίνες.</b> Οι ίδιες οδηγίες λένε 25 ως 40 γρ. τη μέρα.</li></ul>
<h3>Διόρθωσέ το με τη ζυγαριά</h3><p>Αν μετά από 3 εβδομάδες έχεις χάσει πάνω από 1 κιλό, πρόσθεσε μια φέτα ψωμί και ένα φρούτο τη μέρα. Αν έχεις πάρει πάνω από 1 κιλό, βγάλε το ψωμί με ταχίνι ή τη σοκολάτα. Είναι δικός μου πρακτικός κανόνας, όχι από μελέτη.</p>
<h3>Ξεκίνα σιγά με τα όσπρια</h3><p>Το μενού έχει περίπου 50 γρ. ίνες τη μέρα. Αν τρως λίγα όσπρια τώρα, βάλε τη μισή ποσότητα την πρώτη εβδομάδα και πίνε νερό, αλλιώς μπορεί να φουσκώνεις. ${link('MedlinePlus, ίνες', 'https://medlineplus.gov/ency/article/002470.htm')}</p></div>
<div><h2>Τι κατεβάζει την LDL με φαγητό</h2><p>Η LDL είναι η «κακή» χοληστερίνη: όταν είναι πολλή, μαζεύεται στις αρτηρίες (${link('MedlinePlus', 'https://medlineplus.gov/ldlthebadcholesterol.html')}). Αυτά είναι μέσα στο μενού. Το mg/dL είναι η μονάδα που γράφει το χαρτί της ανάλυσης.</p><ul class="why"><li><b>Βρώμη:</b> περίπου 7 mg/dL λιγότερο με 3,5 γρ. τη μέρα από β-γλυκάνη, την ίνα της βρώμης. ${pmid('Ho 2016', 27724985)}. Μια μερίδα του μενού έχει περίπου τη μισή (δική μου εκτίμηση), άρα περίμενε λιγότερο.</li><li><b>Όσπρια, μία μερίδα τη μέρα:</b> περίπου 6,5 mg/dL λιγότερο. ${pmid('Ha 2014', 24710915)}</li><li><b>Μια χούφτα ανάλατοι ξηροί καρποί:</b> περίπου 5 mg/dL λιγότερο. ${pmid('Del Gobbo 2015', 26561616)}</li><li><b>Ελαιόλαδο αντί για βούτυρο.</b> ${pmid('Schwingshackl 2018', 30006369)}</li></ul><p>Τα νούμερα είναι μέσοι όροι και δεν προστίθενται το ένα πάνω στο άλλο.</p>
<h3>Τι την ανεβάζει και τι όχι</h3><ul class="why"><li><b>Βούτυρο, λιπαρά τυριά, αλλαντικά, λιπαρό κρέας.</b> Στο μενού το κρέας είναι άπαχο. ${link('ESC/EAS 2019', 'https://academic.oup.com/eurheartj/article/41/1/111/5556353')}</li><li><b>Λάδι καρύδας:</b> περίπου 10 mg/dL παραπάνω από άλλα φυτικά λάδια. ${pmid('Neelakantan 2020', 31928080)}</li><li><b>Αυγά:</b> οι μελέτες διαφωνούν. Όταν μαζεύτηκαν πολλές δοκιμές μαζί, τα αυγά ανέβασαν την LDL (${pmid('Li 2020', 32635569)}), ενώ με λίγα κορεσμένα 2 τη μέρα δεν την ανέβασαν (${pmid('Carter 2025', 40339906)}, με χρηματοδότηση από τον κλάδο των αυγών). Γι’ αυτό οι συνταγές έχουν λίγους κρόκους και περισσότερα ασπράδια.</li><li><b>Η πρωτεΐνη σε σκόνη (whey)</b> δεν άλλαξε σημαντικά την LDL. ${pmid('Zhang 2016', 27026427)}</li></ul></div></section>
<section class="tint"><div class="wrap cols"><div><h2>Στο ψυγείο και στην κατάψυξη</h2><ul class="rules"><li><b>Μαγειρεμένο φαγητό:</b> 3 μέρες στο ψυγείο. Ό,τι είναι για αργότερα πάει στην κατάψυξη. ${link('Cleveland Clinic', 'https://health.clevelandclinic.org/how-long-are-leftovers-good-for')}</li><li><b>Ρύζι:</b> κρύωσέ το μέσα σε 1 ώρα και φάε το ως την επόμενη μέρα. Τις άλλες μερίδες βάλ’ τες στην κατάψυξη. ${link('gov.uk', 'https://www.gov.uk/government/publications/home-food-fact-checker/home-food-fact-checker')}</li><li><b>Ζέσταμα:</b> μία φορά, μέχρι να αχνίζει παντού. ${link('gov.uk', 'https://www.gov.uk/government/publications/home-food-fact-checker/home-food-fact-checker')}</li></ul></div>
<div><h2>Πώς βγήκαν τα νούμερα</h2><p>Κάθε υλικό έχει τα θρεπτικά του από τη βάση του αμερικανικού υπουργείου γεωργίας (${link('USDA FoodData Central', 'https://fdc.nal.usda.gov/')}). Όπου η βάση δεν έχει το ίδιο προϊόν, πήρα το πιο κοντινό: η light φέτα μετριέται σαν κανονική και τα ανάμεικτα μούρα σαν φράουλες. Τα προϊόντα που αγοράζεις διαφέρουν λίγο. Τα λεπτά στην κουζίνα είναι δική μου εκτίμηση για 4 μερίδες: για 6 ή 8 υπολόγισε λίγο παραπάνω. Διάλεξε κονσέρβες χωρίς αλάτι και ανάλατους ξηρούς καρπούς.</p><p>Η σελίδα δεν αντικαθιστά τον γιατρό σου. Ρώτησέ τον πριν πάρεις οποιοδήποτε συμπλήρωμα για τη χοληστερίνη.</p></div></div></section>`;
function renderFood() {
  const el = $('#diatrofi');
  if (!F) { el.innerHTML = '<header class="band"><div class="wrap"><h1>Διατροφή</h1><p class="lead">Φορτώνω το μενού…</p></div></header>'; return; }
  const P = pots(), i = Math.max(0, todayIdx()), lunch = R[potOf(P, i, 'l').id], dinner = R[potOf(P, i, 'd').id];
  el.innerHTML = `<header class="band food"><div class="wrap"><h1>Διατροφή</h1><p class="lead">${early() ? `Δύο εβδομάδες φαγητό με μαγείρεμα Κυριακή και Τετάρτη. Ξεκινά ${dmy(START)}.` : `Σήμερα: <b>${esc(lunch.name)}</b> το μεσημέρι και <b>${esc(dinner.name)}</b> το βράδυ.`}</p>
<div class="seg on" role="group" aria-label="Μέρος της διατροφής">${[['menu', 'Μενού'], ['shop', 'Αγορές'], ['recipes', 'Συνταγές'], ['why', 'Γιατί έτσι']].map(([k, v]) => `<button type="button" data-food="${k}" aria-pressed="${foodView === k}">${v}</button>`).join('')}</div></div></header>${{ menu: menuView, shop: shopView, recipes: recView, why: whyView }[foodView](P)}`;
}
function recipeSheet(id, key) {
  const r = R[id], p = key && pots()[key], n = p ? portions(p) : r.portions, k = n / r.portions;
  return `<h2 id="sheetTitle">${esc(r.name)}</h2><p class="sub">${r.active_minutes && r.active_minutes < r.minutes ? `${r.active_minutes} λεπτά στην κουζίνα, ${r.minutes} συνολικά` : r.minutes + ' λεπτά'} · ${n} μερίδες${p ? ' για το μενού' : ''}</p>
<dl class="nut"><div><dt>Θερμίδες</dt><dd>${nf(r.n.kcal)}</dd></div><div><dt>Πρωτεΐνη</dt><dd>${nf(r.n.p)} γρ.</dd></div><div><dt>Κορεσμένα</dt><dd>${nf(r.n.sat, 1)} γρ.</dd></div><div><dt>Ίνες</dt><dd>${nf(r.n.fib)} γρ.</dd></div></dl><p class="small">Ανά μερίδα.</p>
<h3>Υλικά για ${n} μερίδες</h3><ul class="ing">${r.ingredients.map(i => `<li><span>${esc(i.gr)}${i.note && !/\d/.test(i.note) ? ', ' + esc(i.note) : ''}${/^egg, whole/.test(i.en) ? ` (${eggs(i.g * k / 50)})` : ''}</span><b>${g(i.g * k)}</b></li>`).join('')}</ul>
${k !== 1 ? `<p class="small">Τα υλικά είναι για ${n} μερίδες. Όσα νούμερα γράφουν τα βήματα (νερό, αυγά, βάζα, τάπερ) είναι για ${r.portions} μερίδες: βάλε αναλογικά.</p>` : ''}
<h3>Εκτέλεση</h3><ol class="steps">${r.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
<p><a class="btn" href="https://www.youtube.com/watch?v=${r.video}" target="_blank" rel="noopener">Δες βίντεο στο YouTube</a></p><p class="small">${r.videoNote ? esc(r.videoNote) + ' ' : ''}Ποσότητες, βήματα και χρόνους κράτα από τη συνταγή.</p>
<p><b>Για αλλαγή:</b> ${esc(r.tip)}</p><p><b>Γιατί είναι εδώ:</b> ${esc(r.why)}</p>
<p class="small">Κρατά ${r.keeps_days > 5 ? 'έναν μήνα στην κατάψυξη' : r.keeps_days === 1 ? 'ως την επόμενη μέρα στο ψυγείο' : r.keeps_days + ' μέρες στο ψυγείο'}${r.freezes && r.keeps_days <= 5 ? ' και μπαίνει στην κατάψυξη' : ''}. Αρχική συνταγή: ${link(r.source_name, r.source_url)}. Τι άλλαξε: ${esc(r.adapted)}</p>`;
}
function swapSheet(key) {
  const P = pots(), p = P[key], now = R[p.id], list = F.recipes.filter(r => r.id !== p.id && fits(r, p, P)).map(r => { const Q = pots({ ...(S.state.menu?.swaps || {}), [key]: r.id }); return { ...r, good: p.uses.every(u => Object.values(inGoals(dayTotal(Q, u.i))).every(Boolean)) }; }).sort((a, b) => b.good - a.good || Math.abs(a.n.kcal - now.n.kcal) - Math.abs(b.n.kcal - now.n.kcal));
  return `<h2 id="sheetTitle">Τι θες αντί για αυτό;</h2><p class="sub">${esc(now.name)}, ${nf(now.n.kcal)} θερμίδες</p><p>${p.uses.length > 1 ? `Το τρώτε σε ${p.uses.length} γεύματα (${p.uses.map(u => WD[u.i % 7] + (new Set(p.uses.map(q => q.i > 6)).size > 1 ? ' της εβδομάδας ' + (u.i > 6 ? 2 : 1) : '')).join(', ')}) και αλλάζει σε όλα. ` : ''}Αλλάζει μαζί και η λίστα αγορών.</p>${p.id !== p.orig ? `<button type="button" class="main" data-setswap="${esc(key)}:">Γύρνα στο αρχικό: ${esc(R[p.orig].name)}</button>` : ''}
<ul class="recipes one">${list.map(r => `<li><button type="button" class="open" data-setswap="${esc(key)}:${r.id}"><b>${esc(r.name)}</b><span>${nf(r.n.kcal)} θερμίδες · ${nf(r.n.p)} γρ. πρωτεΐνη · ${r.active_minutes || r.minutes} λεπτά στην κουζίνα</span>${r.good ? '' : '<span class="off">Βγάζει τη μέρα έξω από τους στόχους</span>'}</button></li>`).join('')}</ul>`;
}
async function setSwap(v) {
  const at = v.lastIndexOf(':'), key = v.slice(0, at), id = v.slice(at + 1), old = S.state.menu || {}, swaps = { ...(old.swaps || {}) };
  id ? swaps[key] = id : delete swaps[key];
  if (await save('state', 'menu', { swaps })) { closeSheet(); toast(id ? 'Άλλαξε το μενού και η λίστα αγορών.' : 'Γύρισε στο αρχικό.', () => save('state', 'menu', { swaps: old.swaps || {} })); }
}

// ---------- Sheet ----------
const sheet = $('#sheet'); let open = null;
function showSheet(type, a, b) {
  const html = { ex: exSheet, rec: recSheet, recipe: recipeSheet, swap: swapSheet }[type](a, b); open = [type, a, b];
  $('.sheet-in').innerHTML = `<button type="button" class="close" aria-label="Κλείσε"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>${html}`;
  if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0;
}
function closeSheet() { sheet.close(); }
sheet.addEventListener('close', () => { open = null; $('.sheet-in').innerHTML = ''; });
sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });

// ---------- Events ----------
const tabs = ['programma', 'metriseis', 'diatrofi'];
const tab = () => tabs.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'programma';
function route() { for (const t of tabs) $('#' + t).hidden = t !== tab(); for (const a of $$('.tabs a')) a.dataset.tab === tab() ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); drawCharts(); scrollTo(0, 0); }
addEventListener('hashchange', route);
const keep = fn => { const a = document.activeElement, id = a?.id, sel = a && [...(a.attributes || [])].find(q => q.name.startsWith('data-')); const y = scrollY; fn(); const q = id ? document.getElementById(id) : sel && document.querySelector(`[${sel.name}="${CSS.escape(sel.value)}"]`); if (q && q !== document.activeElement && !sheet.open) q.focus({ preventScroll: true }); scrollTo(0, y); };
function renderAll() { keep(() => { renderTrain(); renderMeasure(); if (document.activeElement?.id !== 'find') renderFood(); }); }

document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (b.classList.contains('close')) return closeSheet();
  if (b.id === 'toLog') { $('#logForm').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); return; }
  if (d.ex) return showSheet('ex', d.ex);
  if (d.day) { pickedDay = d.day; return keep(renderTrain); }
  if (d.morning) { morning = d.morning; return keep(renderTrain); }
  if (b.id === 'finish') {
    const c = curDay(), old = S.state.training || null, next = DAYS[(DAYS.indexOf(c) + 1) % 4].id;
    if (await save('state', 'training', { next, last: { day: c.id, date: today() } })) { pickedDay = null; renderAll(); toast(`Μπράβο. Επόμενη: ${DAYS.find(q => q.id === next).name}.`, () => save('state', 'training', old)); }
    return;
  }
  if (b.id === 'logDel') { const l = S.logs.find(q => q.id === today() + '_' + $('#logForm').dataset.ex); if (l && await save('logs', l.id, null)) { closeSheet(); toast('Σβήστηκε.', () => save('logs', l.id, l)); } return; }
  if (d.metric) { const [l, k] = d.metric.split(':'); metric[l] = k; return keep(renderMeasure); }
  if (d.add) return showSheet('rec', d.add, '');
  if (d.edit) { const [l, id] = d.edit.split(':'); return showSheet('rec', l, id); }
  if (d.del) { const [l, id] = d.del.split(':'), m = S[l].find(q => q.id === id); if (m && await save(l, id, null)) toast('Σβήστηκε η εγγραφή της ' + dmyy(m.date) + '.', () => save(l, id, m)); return; }
  if (d.food) { foodView = d.food; return keep(renderFood); }
  if (d.mday) { day = +d.mday; return keep(renderFood); }
  if (d.trip) { shopSel = +d.trip; return keep(renderFood); }
  if (d.kind) { kind = d.kind; find = ''; return keep(renderFood); }
  if (d.recipe) return showSheet('recipe', d.recipe, d.pot);
  if (d.swap) return showSheet('swap', d.swap);
  if (d.setswap !== undefined) return setSwap(d.setswap);
  if (b.id === 'backup') {
    if (!phone.count()) return toast('Δεν υπάρχουν ακόμη στοιχεία.');
    const file = phone.file();
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch { /* closed without choosing */ } return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); return;
  }
  if (b.id === 'restore') return $('#restoreFile').click();
  if (b.id === 'copyList') {
    const t = TRIPS.find(q => q.cook === shopSel) || [...TRIPS].sort((x, y) => tripDate(x) < tripDate(y) ? -1 : 1)[0];
    try { await navigator.clipboard.writeText(shopping(pots(), t).map(a => a.name + '\n' + a.items.map(q => '- ' + q.n + ' ' + q.q).join('\n')).join('\n\n')); toast('Αντιγράφηκε.'); } catch { toast('Ο browser δεν άφησε την αντιγραφή.'); }
  }
});
document.addEventListener('submit', e => { e.preventDefault(); if (e.target.id === 'logForm') saveLog(e.target); if (e.target.id === 'recForm') saveRec(e.target); });
document.addEventListener('change', async e => {
  if (e.target.id === 'restoreFile') { const f = e.target.files[0]; e.target.value = ''; try { const n = await phone.restore(f); toast(n === 1 ? 'Μπήκε 1 εγγραφή.' : `Μπήκαν ${n} εγγραφές.`); } catch { toast('Αυτό το αρχείο δεν είναι αντίγραφο της εφαρμογής.'); } return; }
  const v = e.target.dataset?.shop; if (!v) return;
  const [date, id] = v.split(':'), key = 'shop-' + date, done = { ...(S.state[key]?.done || {}) }; e.target.checked ? done[id] = true : delete done[id];
  const old = S.state[key]; S.state[key] = { id: key, done }; // two quick taps must not overwrite each other
  if (!await save('state', key, { done })) { S.state[key] = old; e.target.checked = !e.target.checked; }
});
document.addEventListener('input', e => { if (e.target.id === 'find') { find = e.target.value; $('#recList').innerHTML = recList(); for (const b of $$('[data-kind]')) b.setAttribute('aria-pressed', !find && b.dataset.kind === kind); } });
const ro = new ResizeObserver(() => drawCharts()); ro.observe(document.body);

// ---------- Start ----------
async function start(back) {
  renderAll(); route(); connect();
  try { F = await (await fetch('data/food.json')).json(); R = Object.fromEntries(F.recipes.map(r => [r.id, r])); renderFood(); }
  catch { $('#diatrofi').innerHTML = '<header class="band"><div class="wrap"><h1>Διατροφή</h1><p class="lead">Δεν φόρτωσε το μενού. Άνοιξε ξανά τη σελίδα.</p></div></header>'; }
  if (back?.open) { try { showSheet(...back.open); for (const [id, v] of back.vals || []) { const q = document.getElementById(id); if (q) q.value = v; } } catch { /* the entry is gone */ } }
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ open, vals: $$('.sheet-in input').map(q => [q.id, q.value]) }));
hot?.ready ? hot.ready(start) : start(hot?.data);
}
