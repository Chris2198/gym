// Animated exercise figures. A jointed mannequin with fixed bone lengths: each exercise gives two poses (A = start, B = end)
// and the page blends between them. Hands and feet are placed by inverse kinematics, so bones never stretch.
// Angles for limbs: 0 = down, 90 = right (the way the figure faces), 180 = up. Torso: 0 = upright, + = leaning right.
const FIG = (() => {
  const L = { torso: 60, neck: 9, head: 11, thigh: 46, shin: 46, foot: 17, ua: 32, fa: 31 };
  const rad = d => d * Math.PI / 180, mix = (a, b, t) => a + (b - a) * t;
  const blend = (a, b, t) => {
    if (typeof a === 'number') return mix(a, b, t);
    if (Array.isArray(a)) return a.map((v, i) => blend(v, b[i], t));
    if (a && typeof a === 'object') return Object.fromEntries(Object.keys({ ...a, ...b }).map(k => [k, blend(a[k] ?? b[k], b[k] ?? a[k], t)]));
    return a;
  };
  const down = (p, deg, l) => [p[0] + Math.sin(rad(deg)) * l, p[1] + Math.cos(rad(deg)) * l];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function ik(a, b, l1, l2, side) {
    const d0 = dist(a, b), d = Math.min(Math.max(d0, Math.abs(l1 - l2) + .01), l1 + l2 - .01);
    const ux = (b[0] - a[0]) / (d0 || 1), uy = (b[1] - a[1]) / (d0 || 1);
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    return { mid: [a[0] + ux * x - uy * h * side, a[1] + uy * x + ux * h * side], end: [a[0] + ux * d, a[1] + uy * d], miss: Math.abs(d0 - d) };
  }
  const limb = (from, spec, l1, l2, side) => {
    if (spec.a) { const mid = down(from, spec.a[0], l1); return { mid, end: down(mid, spec.a[1], l2), miss: 0 }; }
    return ik(from, spec, l1, l2, side);
  };
  // Side view
  function side(k, o) {
    const up = [Math.sin(rad(k.torso)), -Math.cos(rad(k.torso))];
    const hip = k.hip || [k.sh[0] - up[0] * L.torso, k.sh[1] - up[1] * L.torso];
    const sh = [hip[0] + up[0] * L.torso, hip[1] + up[1] * L.torso];
    const na = rad(k.head ?? k.torso), head = [sh[0] + Math.sin(na) * (L.neck + L.head), sh[1] - Math.cos(na) * (L.neck + L.head)];
    const J = { hip, sh, head, up, miss: 0 };
    for (const s of ['N', 'F']) {
      let f = k['f' + s] || k.fN, ang = k['ft' + s] ?? k.ftN ?? 0;
      if (f.toe) f = [f.toe[0] - Math.cos(rad(ang)) * L.foot, f.toe[1] - Math.sin(rad(ang)) * L.foot];
      const leg = limb(hip, f, L.thigh, L.shin, (o['kb' + s] ?? o.kb ?? -1));
      const arm = limb(sh, k['h' + s] || k.hN, L.ua, L.fa, (o['eb' + s] ?? o.eb ?? 1));
      J['knee' + s] = leg.mid; J['ank' + s] = leg.end; J['elb' + s] = arm.mid; J['hand' + s] = arm.end;
      J['toe' + s] = [leg.end[0] + Math.cos(rad(ang)) * L.foot, leg.end[1] + Math.sin(rad(ang)) * L.foot];
      J.miss = Math.max(J.miss, leg.miss, arm.miss);
    }
    return J;
  }
  // Front view: person looks at us. th: a shorter thigh in the picture, for a seated person whose thighs point at us
  function front(k, o) {
    const hip = k.hip, sh = [hip[0], hip[1] - L.torso], J = { hip, sh, head: [sh[0], sh[1] - L.neck - L.head], miss: 0 };
    for (const [s, d] of [['N', 1], ['F', -1]]) {
      const S = [sh[0] + d * 19, sh[1] + 5], H = [hip[0] + d * 9, hip[1]];
      const h = k['h' + s] || k.hN, f = k['f' + s] || k.fN, m = q => q.a ? { a: q.a.map(v => v * d) } : q;
      const arm = limb(S, m(h), L.ua, L.fa, d), leg = limb(H, m(f), o.th || L.thigh, L.shin, -d);
      Object.assign(J, { ['S' + s]: S, ['H' + s]: H, ['elb' + s]: arm.mid, ['hand' + s]: arm.end, ['knee' + s]: leg.mid, ['ank' + s]: leg.end });
      J.miss = Math.max(J.miss, arm.miss, leg.miss);
    }
    return J;
  }
  // Seen from above: the person faces the bottom of the picture
  function top(k, o) {
    const c = k.c || [160, 92], J = { c, head: [c[0], c[1] + 3], miss: 0 };
    for (const [s, d] of [['N', 1], ['F', -1]]) {
      const S = [c[0] + d * 27, c[1]], H = [c[0] + d * 11, c[1] + 6], m = q => q.a ? { a: q.a.map(v => v * d) } : q;
      const arm = limb(S, m(k['h' + s] || k.hN), L.ua, L.fa, d * (o.eb ?? -1));
      J['S' + s] = S; J['H' + s] = H; J['elb' + s] = arm.mid; J['hand' + s] = arm.end; J.miss = Math.max(J.miss, arm.miss);
      if (k.leg) { J['knee' + s] = down(H, k.leg[0] * d, L.thigh); J['toe' + s] = down(J['knee' + s], k.leg[1] * d, 12); }
    }
    return J;
  }
  const n = v => Math.round(v * 10) / 10;
  // A limb: two circles joined by their outer tangent lines
  const cap = (a, b, r1, r2, cls) => {
    const an = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2, x = Math.cos(an), y = Math.sin(an);
    return `<path class="${cls}" d="M${n(a[0] + x * r1)} ${n(a[1] + y * r1)}L${n(b[0] + x * r2)} ${n(b[1] + y * r2)}A${r2} ${r2} 0 0 0 ${n(b[0] - x * r2)} ${n(b[1] - y * r2)}L${n(a[0] - x * r1)} ${n(a[1] - y * r1)}A${r1} ${r1} 0 0 0 ${n(a[0] + x * r1)} ${n(a[1] + y * r1)}Z"/>`;
  };
  const at = (a, b, t, off = 0) => { const d = dist(a, b) || 1; return [mix(a[0], b[0], t) - (b[1] - a[1]) / d * off, mix(a[1], b[1], t) + (b[0] - a[0]) / d * off]; };
  const spot = (a, b, t0, t1, off, r) => cap(at(a, b, t0, off), at(a, b, t1, off), r, r * .8, 'hot');
  const line = (a, b, w, cls = 'eq') => `<path class="${cls}l" stroke-width="${w}" d="M${n(a[0])} ${n(a[1])}L${n(b[0])} ${n(b[1])}"/>`;
  const box = (x, y, w, h, r = 3, cls = 'eq') => `<rect class="${cls}" x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${r}"/>`;
  const disc = (p, r, cls = 'plate') => `<circle class="${cls}" cx="${n(p[0])}" cy="${n(p[1])}" r="${r}"/>`;
  const plate = (p, r = 20) => disc(p, r) + disc(p, r * .62, 'plate2') + disc(p, 3.2, 'steel');
  const db = p => box(p[0] - 11, p[1] - 4, 6, 9, 2, 'plate') + box(p[0] + 5, p[1] - 4, 6, 9, 2, 'plate') + line([p[0] - 6, p[1]], [p[0] + 6, p[1]], 3, 'steel');
  const dbEnd = p => disc(p, 9) + disc(p, 5.6, 'plate2') + disc(p, 2.6, 'steel');
  const dbUp = p => box(p[0] - 5, p[1] - 12, 10, 7, 2, 'plate') + box(p[0] - 5, p[1] + 5, 10, 7, 2, 'plate') + line([p[0], p[1] - 6], [p[0], p[1] + 6], 3, 'steel');
  const stack = (x, y0 = 40, y1 = 220) => box(x, y0, 24, y1 - y0, 4, 'eq') + box(x + 5, y1 - 66, 14, 54, 2, 'eq2');
  function drawSide(J, o, eq) {
    const leg = (s, c) => cap(J['ank' + s], J['toe' + s], 5, 4, 'shoe' + c) + cap(J['knee' + s], J['ank' + s], 7, 4.6, 'skin' + c) + cap(J.hip, J['knee' + s], 10.5, 7.4, 'short' + c);
    const arm = (s, c) => cap(J['elb' + s], J['hand' + s], 5, 3.8, 'skin' + c) + disc(J['hand' + s], 4.6, 'skin' + c) + cap(J.sh, J['elb' + s], 7, 5.2, 'shirt' + c);
    const m = o.hot || [], sN = 'N';
    // off > 0 is the back of the body for bones drawn hip->shoulder; for hip->knee and knee->ankle it is the front/back pair below
    const hot = z => m.filter(q => q[0] === z).map(q => q[1]).join('');
    const H = {
      chest: () => spot(J.hip, J.sh, .66, .84, 7, 5), back: () => spot(J.hip, J.sh, .52, .88, -7, 5), core: () => spot(J.hip, J.sh, .16, .5, 6, 4.6),
      low: () => spot(J.hip, J.sh, .1, .4, -6, 4), glute: () => disc(at(J.hip, J.sh, .02, -6), 7, 'hot'),
      quad: () => spot(J.hip, J.kneeN, .28, .8, -4.4, 4.2), ham: () => spot(J.hip, J.kneeN, .28, .8, 4.4, 4.2),
      calf: () => spot(J.kneeN, J.ankN, .16, .5, 3, 3.6), delt: () => disc(J.sh, 6.6, 'hot'),
      bi: () => spot(J.sh, J.elbN, .4, .82, -2, 3.6), tri: () => spot(J.sh, J.elbN, .32, .86, 2.4, 3.6)
    };
    const body = [ 'chest', 'back', 'core', 'low', 'glute' ].filter(x => m.includes(x)).map(x => H[x]()).join('');
    const legs = [ 'quad', 'ham', 'calf' ].filter(x => m.includes(x)).map(x => H[x]()).join('');
    const arms = [ 'delt', 'bi', 'tri' ].filter(x => m.includes(x)).map(x => H[x]()).join('');
    return (eq.back || '') + arm('F', '2') + leg('F', '2') + (eq.mid || '') +
      cap(J.sh, at(J.sh, J.head, .6), 5, 5, 'skin') + disc(J.head, L.head, 'skin') + `<path class="hair" d="${hair(J, o)}"/>` +
      cap(J.hip, J.sh, 11, 12.5, 'shirt') + body + leg('N', '') + legs + (eq.front || '') + arm('N', '') + arms + (eq.over || '');
  }
  // Hair cap on the side of the head away from the face
  const hair = (J, o) => {
    const h = J.head, a = Math.atan2(h[1] - J.sh[1], h[0] - J.sh[0]), f = o.flip ? -1 : 1, r = L.head + .6;
    const p = t => `${n(h[0] + Math.cos(a + t * f) * r)} ${n(h[1] + Math.sin(a + t * f) * r)}`;
    return `M${p(.75)}A${r} ${r} 0 0 ${o.flip ? 1 : 0} ${p(-2.1)}Q${n(h[0])} ${n(h[1])} ${p(.75)}Z`;
  };
  function drawFront(J, o, eq) {
    const m = o.hot || [], s2 = f => f('N') + f('F');
    const t = `<path class="shirt" d="M${J.SF[0] - 5} ${J.SF[1] - 5}Q${J.sh[0]} ${J.sh[1] - 8} ${J.SN[0] + 5} ${J.SN[1] - 5}L${J.hip[0] + 15} ${J.hip[1] + 2}L${J.hip[0] - 15} ${J.hip[1] + 2}Z"/>`;
    return (eq.back || '') + s2(s => cap(J['ank' + s], [J['ank' + s][0] + (s === 'N' ? 5 : -5), J['ank' + s][1] + 5], 5, 5, 'shoe') + cap(J['knee' + s], J['ank' + s], 7, 4.6, 'skin') + cap(J['H' + s], J['knee' + s], 10, 7.4, 'short')) +
      cap(J.sh, at(J.sh, J.head, .5), 5, 5, 'skin') + disc(J.head, L.head, 'skin') + `<path class="hair" d="M${J.head[0] - 11.6} ${J.head[1] - 1}A11.6 11.6 0 0 1 ${J.head[0] + 11.6} ${J.head[1] - 1}Q${J.head[0]} ${J.head[1] - 8} ${J.head[0] - 11.6} ${J.head[1] - 1}Z"/>` + t + (m.includes('lat') ? s2(s => { const d = s === 'N' ? 1 : -1; return cap([J.sh[0] + d * 14, J.sh[1] + 20], [J.hip[0] + d * 11, J.hip[1] - 22], 5.4, 3, 'hot'); }) : '') +
      s2(s => cap(J['elb' + s], J['hand' + s], 5, 3.8, 'skin') + disc(J['hand' + s], 4.6, 'skin') + cap(J['S' + s], J['elb' + s], 7.4, 5.2, 'shirt') + (m.includes('delt') && (!o.one || s === 'N') ? disc(J['S' + s], 6.8, 'hot') : '') + (m.includes('bi') ? spot(J['S' + s], J['elb' + s], .4, .82, 0, 3.6) : '')) + (m.includes('abd') ? spot(J.HN, J.kneeN, .02, .42, -7, 4.4) : '') + (eq.over || '');
  }
  function drawTop(J, o, eq) {
    const m = o.hot || [], s2 = f => f('N') + f('F'), c = J.c;
    const legs = J.kneeN ? s2(s => cap(J['knee' + s], J['toe' + s], 5.5, 5, 'shoe') + cap(J['H' + s], J['knee' + s], 11, 8, 'short') +
      (m.includes('add') ? spot(J['H' + s], J['knee' + s], .25, .8, s === 'N' ? 5 : -5, 4) : '') + (m.includes('abd') ? spot(J['H' + s], J['knee' + s], .05, .5, s === 'N' ? -7 : 7, 4.4) : '')) : '';
    return (eq.back || '') + legs + s2(s => cap(J['elb' + s], J['hand' + s], 5, 3.8, 'skin') + disc(J['hand' + s], 4.8, 'skin') + cap(J['S' + s], J['elb' + s], 7.4, 5.4, 'shirt')) +
      `<rect class="shirt" x="${c[0] - 34}" y="${c[1] - 13}" width="68" height="26" rx="13"/>` +
      (m.includes('chest') ? s2(s => cap([c[0] + (s === 'N' ? 8 : -8), c[1] + 8], [c[0] + (s === 'N' ? 22 : -22), c[1] + 7], 4.6, 3.6, 'hot')) : '') +
      (m.includes('rear') ? s2(s => cap([c[0] + (s === 'N' ? 12 : -12), c[1] - 8], [c[0] + (s === 'N' ? 28 : -28), c[1] - 6], 4, 5, 'hot')) : '') +
      (m.includes('core') ? cap([c[0] - 16, c[1] + 8], [c[0] + 16, c[1] + 8], 5, 5, 'hot') : '') +
      disc(J.head, 12, 'hair') + disc([J.head[0], J.head[1] + 10.5], 2.6, 'skin') + (eq.over || '');
  }
  const floor = line([14, 221], [306, 221], 2.4, 'floor');
  const cable = (a, b) => line(a, b, 1.6, 'cable');

  const X = {
    bench: { v: 'side', vb: '30 28 270 196', kb: -1, eb: 1, hot: ['chest', 'tri'], flip: 1,
      A: { sh: [118, 146], torso: -90, hN: [121, 86], fN: [218, 213] }, B: { sh: [118, 146], torso: -90, hN: [139, 129], fN: [218, 213] },
      eq: J => ({ back: box(84, 158, 112, 9, 4) + line([102, 166], [102, 220], 6) + line([180, 166], [180, 220], 6) + line([84, 90], [84, 220], 5), over: plate(J.handN, 21) }) },
    incline: { v: 'side', vb: '20 28 270 196', kb: -1, eb: 1, hot: ['chest', 'delt'], flip: 1,
      A: { hip: [132, 178], torso: -60, hN: [102, 126], fN: [196, 213] }, B: { hip: [132, 178], torso: -60, hN: [109, 94], fN: [196, 213] },
      eq: J => ({ back: line([119, 184], [54, 145], 9) + line([112, 192], [160, 190], 9) + line([134, 192], [134, 220], 6) + line([60, 220], [220, 220], 5) + stack(38, 60) + line([50, 74], [J.handN[0], J.handN[1]], 5), over: disc(J.handN, 4, 'steel') }) },
    row: { v: 'side', vb: '50 28 270 196', kb: -1, eb: 1, hot: ['back', 'bi'],
      A: { hip: [120, 142], torso: 48, hN: [178, 162], fN: [92, 210], ftN: 12 }, B: { hip: [120, 142], torso: 48, hN: [156, 129], fN: [92, 210], ftN: 12 },
      eq: J => ({ back: line([137, 154], [182, 112], 10, 'pad') + line([160, 134], [196, 220], 7) + line([196, 220], [120, 220], 6) + line([78, 216], [112, 222], 7) + line([96, 219], [J.handN[0] + 4, J.handN[1] + 2], 5) + line([J.handN[0], J.handN[1]], [J.handN[0] + 44, J.handN[1] - 9], 5) + plate([J.handN[0] + 42, J.handN[1] - 9], 19), over: disc(J.handN, 4, 'steel') }) },
    midrow: { v: 'side', kb: -1, eb: 1, hot: ['back', 'bi'],
      A: { hip: [112, 166], torso: 4, hN: [173, 116], fN: [181, 188], ftN: -28 }, B: { hip: [112, 166], torso: -4, hN: [135, 128], fN: [181, 188], ftN: -28 },
      eq: J => ({ back: box(84, 178, 58, 9, 4) + line([112, 186], [112, 220], 6) + line([96, 220], [262, 220], 5) + stack(252, 30) + line([200, 176], [186, 212], 6) + cable([252, 130], J.handN), over: line([J.handN[0], J.handN[1] - 7], [J.handN[0], J.handN[1] + 7], 4, 'steel') }) },
    pulldown: { v: 'front', th: 18, hot: ['lat', 'bi'],
      A: { hip: [160, 160], hN: [198, 46], hF: [122, 46], fN: [180, 212], fF: [140, 212] }, B: { hip: [160, 160], hN: [198, 107], hF: [122, 107], fN: [180, 212], fF: [140, 212] },
      eq: J => { const y = J.handN[1]; return { back: stack(148, 26) + box(130, 170, 60, 9, 4) + line([160, 178], [160, 220], 6) + cable([160, 26], [160, y]), over: box(122, 152, 76, 12, 6, 'pad') + line([112, y], [208, y], 5, 'steel') + line([208, y], [230, y + 9], 5, 'steel') + line([112, y], [90, y + 9], 5, 'steel') + disc(J.handN, 4.6, 'skin') + disc(J.handF, 4.6, 'skin') }; } },
    fly: { v: 'top', vb: '60 28 200 145', hot: ['chest'], A: { hN: { a: [92, 58] }, leg: [14, 0] }, B: { hN: { a: [-5, -40] }, leg: [14, 0] },
      eq: J => ({ back: box(132, 66, 56, 13, 5, 'pad') + box(138, 40, 44, 24, 4) + box(140, 96, 40, 40, 8, 'pad') + line([160, 52], [J.handN[0] + 6, J.handN[1] - 5], 4) + line([160, 52], [J.handF[0] - 6, J.handF[1] - 5], 4), over: disc(J.handN, 5, 'steel') + disc(J.handF, 5, 'steel') }) },
    rear: { v: 'top', vb: '55 60 210 153', hot: ['rear'], A: { hN: { a: [8, -8] }, leg: [30, 10] }, B: { hN: { a: [86, 74] }, leg: [30, 10] },
      eq: J => ({ back: box(140, 84, 40, 42, 8, 'pad') + box(138, 190, 44, 24, 4) + line([160, 200], [J.handN[0] + 3, J.handN[1] + 5], 4) + line([160, 200], [J.handF[0] - 3, J.handF[1] + 5], 4), over: box(134, 107, 52, 11, 5, 'pad') + disc(J.handN, 5, 'steel') + disc(J.handF, 5, 'steel') }) },
    lateral: { v: 'front', hot: ['delt'], A: { hip: [160, 122], hN: { a: [9, 3] }, fN: { a: [4, 1] } }, B: { hip: [160, 122], hN: { a: [86, 80] }, fN: { a: [4, 1] } },
      eq: J => ({ over: dbEnd(J.handN) + dbEnd(J.handF) }) },
    curl: { v: 'side', hot: ['bi'], A: { hip: [140, 121], torso: 0, hN: { a: [2, 14] }, fN: [140, 212] }, B: { hip: [140, 121], torso: 0, hN: { a: [8, 146] }, fN: [140, 212] },
      eq: J => ({ back: stack(246, 30) + cable([246, 210], J.handN), over: disc(J.handN, 5, 'steel') }) },
    pushdown: { v: 'side', hot: ['tri'], A: { hip: [140, 121], torso: 6, hN: { a: [-4, 112] }, fN: [140, 212] }, B: { hip: [140, 121], torso: 6, hN: { a: [-6, 10] }, fN: [140, 212] },
      eq: J => ({ back: stack(246, 24) + line([188, 30], [256, 30], 5) + cable([188, 32], J.handN), over: disc(J.handN, 5, 'steel') }) },
    squat: { v: 'side', kb: -1, eb: -1, hot: ['quad', 'glute'], A: { hip: [146, 122], torso: 6, head: 2, hN: [143, 58], fN: [150, 212] }, B: { hip: [115, 171], torso: 37, head: 16, hN: [142, 119], fN: [150, 212] },
      eq: J => ({ back: line([232, 30], [232, 220], 6) + line([210, 220], [254, 220], 6) + line([232, 180], [204, 180], 5) + plate([J.sh[0] - 13, J.sh[1] - 6], 24), over: disc([J.sh[0] - 13, J.sh[1] - 6], 4, 'steel') }) },
    thrust: { v: 'side', vb: '30 60 226 164', kb: -1, eb: 1, hot: ['glute', 'ham'], flip: 1, A: { sh: [98, 152], torso: -44, head: -30, hN: [138, 178], fN: [199, 212] }, B: { sh: [98, 152], torso: -82.3, head: -56, hN: [150, 141], fN: [199, 212] },
      eq: J => ({ back: box(62, 160, 48, 14, 6, 'pad') + line([72, 172], [72, 220], 6) + line([102, 172], [102, 220], 6), over: plate([J.hip[0] - 1, J.hip[1] - 15], 21) }) },
    ballcurl: { v: 'side', vb: '26 58 230 167', kb: -1, eb: 1, hot: ['ham', 'glute'], flip: 1, A: { sh: [74, 207], torso: -108, head: -90, hN: [135, 214], fN: [218, 176], ftN: -80 }, B: { sh: [74, 207], torso: -122, head: -90, hN: [135, 214], fN: [170, 172], ftN: -62 },
      eq: J => ({ back: disc([J.ankN[0] + 1, 199], 21, 'ball') }) },
    calf: { v: 'side', vb: '60 58 230 167', kb: -1, eb: 1, hot: ['calf'], A: { hip: [116, 158], torso: 4, hN: [150, 138], fN: { toe: [178, 211] }, ftN: -14 }, B: { hip: [116, 158], torso: 4, hN: [150, 132], fN: { toe: [178, 211] }, ftN: 40 },
      eq: J => ({ back: box(88, 170, 58, 9, 4) + line([114, 178], [114, 220], 6) + line([96, 220], [260, 220], 5) + box(168, 216, 26, 6, 2), over: box(J.kneeN[0] - 16, J.kneeN[1] - 21, 30, 12, 5, 'pad') + line([J.kneeN[0], J.kneeN[1] - 20], [232, J.kneeN[1] + 4], 5) + plate([232, J.kneeN[1] + 6], 19) }) },
    balance: { v: 'side', kb: -1, hot: ['glute', 'calf'], A: { hip: [156, 122], torso: 0, hN: { a: [14, 26] }, hF: { a: [-14, 0] }, fN: [156, 212], fF: [156, 212], ftF: 0 }, B: { hip: [156, 122], torso: 2, hN: { a: [40, 60] }, hF: { a: [-34, -20] }, fN: [158, 212], fF: [172, 196], ftF: 14 }, eq: () => ({ back: line([262, 30], [262, 220], 6) }) },
    pallof: { v: 'top', vb: '14 40 200 145', eb: -1, hot: ['core'], A: { hN: [163, 118], hF: [157, 118] }, B: { hN: [163, 149.5], hF: [157, 149.5] },
      eq: J => ({ back: box(20, 74, 26, 34, 4) + line([46, 118], [30, 118], 5) + cable([46, 118], J.handF), over: disc(at(J.handN, J.handF, .5), 6, 'steel') }) },
    bulgarian: { v: 'side', kbN: -1, kbF: -1, hot: ['quad', 'glute'], A: { hip: [142, 128], torso: 8, hN: { a: [2, 6] }, hF: { a: [0, 4] }, fN: [172, 212], fF: [78, 164], ftF: 148 }, B: { hip: [138, 163], torso: 17, hN: { a: [2, 6] }, hF: { a: [0, 4] }, fN: [172, 212], fF: [78, 164], ftF: 148 },
      eq: J => ({ back: box(44, 172, 48, 11, 5, 'pad') + line([54, 182], [54, 220], 6) + line([84, 182], [84, 220], 6) + db(J.handF), over: db(J.handN) }) },
    legpress: { v: 'side', vb: '30 44 250 181', kb: -1, eb: 1, hot: ['quad', 'glute'], flip: 1, A: { hip: [112, 192], torso: -52, head: -34, hN: [112, 180], fN: [174, 131], ftN: -135 }, B: { hip: [112, 192], torso: -52, head: -34, hN: [112, 180], fN: [152, 153], ftN: -135 },
      eq: J => { const a = J.ankN, p = [a[0] + 6, a[1] - 6]; return { back: line([104, 206], [48, 162], 10, 'pad') + line([100, 208], [134, 212], 10, 'pad') + line([120, 220], [262, 78], 6) + line([60, 220], [262, 220], 6) + line([262, 78], [262, 220], 6) + line([54, 170], [84, 220], 6), over: line([p[0] - 24, p[1] - 22], [p[0] + 16, p[1] + 18], 6) + line(p, [p[0] + 26, p[1] - 22], 5) + plate([p[0] + 26, p[1] - 22], 18) }; } },
    adduct: { v: 'top', vb: '66 14 188 136', hot: ['add'], A: { c: [160, 74], hN: { a: [30, -10] }, leg: [46, 20] }, B: { c: [160, 74], hN: { a: [30, -10] }, leg: [9, 0] },
      eq: J => ({ back: box(130, 48, 60, 13, 5, 'pad') + box(136, 78, 48, 34, 8, 'pad') + box(140, 20, 40, 24, 4), over: ['N', 'F'].map((s, i) => { const d = i ? 1 : -1, p = at(J['H' + s], J['knee' + s], .82, i ? -11 : 11); return disc(p, 7, 'pad'); }).join('') }) },
    abduct: { v: 'top', vb: '66 14 188 136', hot: ['abd'], A: { c: [160, 74], hN: { a: [30, -10] }, leg: [9, 0] }, B: { c: [160, 74], hN: { a: [30, -10] }, leg: [44, 20] },
      eq: J => ({ back: box(130, 48, 60, 13, 5, 'pad') + box(136, 78, 48, 34, 8, 'pad') + box(140, 20, 40, 24, 4), over: ['N', 'F'].map((s, i) => disc(at(J['H' + s], J['knee' + s], .82, i ? 14 : -14), 7, 'pad')).join('') }) },
    // the other choices, for when a machine is taken
    dbpress: { v: 'side', vb: '30 28 270 196', kb: -1, eb: 1, hot: ['chest', 'tri'], flip: 1,
      A: { sh: [118, 146], torso: -90, hN: [139, 131], fN: [218, 213] }, B: { sh: [118, 146], torso: -90, hN: [121, 87], fN: [218, 213] },
      eq: J => ({ back: box(84, 158, 112, 9, 4) + line([102, 166], [102, 220], 6) + line([180, 166], [180, 220], 6), over: dbEnd(J.handN) }) },
    dbrow: { v: 'side', vb: '30 28 240 196', kbN: -1, kbF: -1, eb: 1, hot: ['back', 'bi'],
      A: { hip: [112, 122], torso: 80, head: 70, hN: { a: [0, 0] }, hF: [178, 170], fN: [98, 212], fF: { a: [4, -92] }, ftF: 180 }, B: { hip: [112, 122], torso: 80, head: 70, hN: { a: [-72, 4] }, hF: [178, 170], fN: [98, 212], fF: { a: [4, -92] }, ftF: 180 },
      eq: J => ({ back: box(56, 175, 146, 10, 5, 'pad') + line([74, 184], [74, 220], 6) + line([184, 184], [184, 220], 6), over: db(J.handN) }) },
    cablefly: { v: 'top', vb: '54 34 212 146', hot: ['chest'], A: { hN: { a: [92, 58] } }, B: { hN: { a: [-5, -40] } },
      eq: J => ({ back: box(58, 54, 18, 34, 4) + box(244, 54, 18, 34, 4) + cable([76, 72], J.handF) + cable([244, 72], J.handN), over: disc(J.handN, 5, 'steel') + disc(J.handF, 5, 'steel') }) },
    facepull: { v: 'top', vb: '55 60 210 153', hot: ['rear'], A: { hN: { a: [6, -10] } }, B: { hN: { a: [98, -58] } },
      eq: J => { const y = Math.max(J.handN[1], J.handF[1]) + 16; return { back: box(138, 190, 44, 24, 4) + cable([160, 196], [160, y]) + line([160, y], J.handN, 3) + line([160, y], J.handF, 3), over: '' }; } },
    cablelat: { v: 'front', one: 1, hot: ['delt'], A: { hip: [170, 122], hN: { a: [9, 3] }, hF: { a: [9, 3] }, fN: { a: [4, 1] } }, B: { hip: [170, 122], hN: { a: [86, 80] }, hF: { a: [9, 3] }, fN: { a: [4, 1] } },
      eq: J => ({ back: stack(44, 30), over: cable([68, 208], J.handN) + disc(J.handN, 5, 'steel') }) },
    dbcurl: { v: 'side', hot: ['bi'], A: { hip: [156, 121], torso: 0, hN: { a: [2, 14] }, fN: [156, 212] }, B: { hip: [156, 121], torso: 0, hN: { a: [8, 146] }, fN: [156, 212] },
      eq: J => ({ over: dbEnd(J.handN) }) },
    overhead: { v: 'side', kb: -1, hot: ['tri'], A: { hip: [130, 170], torso: -4, hN: { a: [170, -38] }, fN: [172, 213] }, B: { hip: [130, 170], torso: -4, hN: { a: [174, -184] }, fN: [172, 213] },
      eq: J => ({ back: line([113, 178], [108, 112], 9, 'pad') + box(104, 182, 56, 8, 4, 'pad') + line([130, 190], [130, 220], 6) + line([106, 220], [154, 220], 6), over: dbUp([J.handN[0], J.handN[1]]) }) },
    bridge1: { v: 'side', vb: '30 58 250 167', kb: -1, eb: 1, hot: ['glute', 'ham'], flip: 1, A: { sh: [92, 205], torso: -91, hN: [154, 213], fN: [196, 212], fF: { a: [122, 116] }, ftF: -70 }, B: { sh: [92, 205], torso: -111.4, head: -92, hN: [154, 213], fN: [196, 212], fF: { a: [113, 109] }, ftF: -76 }, eq: () => ({ back: box(48, 216, 180, 6, 3, 'mat') }) },
    legcurl: { v: 'side', vb: '60 44 250 181', kb: -1, eb: 1, hot: ['ham'], A: { hip: [126, 150], torso: -14, head: -4, hN: [126, 152], fN: { a: [90, 66] }, ftN: -62 }, B: { hip: [126, 150], torso: -14, head: -4, hN: [126, 152], fN: { a: [90, -14] }, ftN: 14 },
      eq: J => ({ back: line([109, 146], [93, 82], 10, 'pad') + box(100, 162, 62, 9, 4) + line([122, 170], [122, 220], 6) + line([96, 220], [270, 220], 5) + stack(262, 60) + line([J.kneeN[0] - 19, J.kneeN[1] - 14], [J.kneeN[0] - 19, 166], 4) + line(J.kneeN, at(J.kneeN, J.ankN, .9, 11), 4), over: box(J.kneeN[0] - 32, J.kneeN[1] - 21, 26, 11, 5, 'pad') + disc(at(J.kneeN, J.ankN, .9, 11), 7, 'pad') + line([J.handN[0], J.handN[1] - 6], [J.handN[0], J.handN[1] + 11], 4, 'steel') }) },
    lyingcurl: { v: 'side', vb: '14 64 250 181', hot: ['ham'], A: { hip: [138, 152], torso: 88, head: 80, hN: [214, 184], fN: { a: [-88, -92] }, ftN: 92 }, B: { hip: [138, 152], torso: 88, head: 80, hN: [214, 184], fN: { a: [-88, -186] }, ftN: 186 },
      eq: J => ({ back: box(98, 163, 126, 10, 5, 'pad') + line([112, 172], [112, 220], 6) + line([208, 172], [208, 220], 6) + line([40, 220], [240, 220], 5) + line(J.kneeN, at(J.kneeN, J.ankN, .9, 11), 4), over: disc(at(J.kneeN, J.ankN, .9, 11), 7, 'pad') + line([J.handN[0], J.handN[1] - 8], [J.handN[0], J.handN[1] + 8], 4, 'steel') }) },
    stcalf: { v: 'side', kb: -1, eb: 1, hot: ['calf'], A: { hip: [142, 119], torso: 0, hN: { a: [-2, 2] }, hF: [194, 84], fN: { toe: [160, 206] }, ftN: -14 }, B: { hip: [146, 104.5], torso: 0, hN: { a: [-2, 2] }, hF: [194, 84], fN: { toe: [160, 206] }, ftN: 40 },
      eq: J => ({ back: line([200, 30], [200, 220], 6) + box(148, 211, 40, 10, 3), over: db(J.handN) }) },
    lunge: { v: 'side', kbN: -1, kbF: -1, hot: ['quad', 'glute'], A: { hip: [164, 122], torso: 2, hN: { a: [0, 4] }, hF: { a: [0, 4] }, fN: [166, 212], fF: [160, 212], ftF: 0 }, B: { hip: [129, 166], torso: 6, hN: { a: [0, 4] }, hF: { a: [0, 4] }, fN: [166, 212], fF: [63, 199], ftF: 62 },
      eq: J => ({ back: db(J.handF), over: db(J.handN) }) },
    ballsqueeze: { v: 'top', vb: '66 14 188 136', hot: ['add'], A: { c: [160, 74], hN: { a: [30, -10] }, leg: [25, 8] }, B: { c: [160, 74], hN: { a: [30, -10] }, leg: [20, 6] },
      eq: J => ({ back: box(116, 78, 88, 26, 6, 'pad'), over: disc([160, (J.kneeN[1] + J.kneeF[1]) / 2 - 2], (J.kneeN[0] - J.kneeF[0]) / 2 - 8, 'ball') }) },
    sideleg: { v: 'front', hot: ['abd'], A: { hip: [160, 122], hN: { a: [9, 3] }, hF: { a: [58, 78] }, fN: { a: [4, 1] }, fF: { a: [2, 0] } }, B: { hip: [158, 122], hN: { a: [14, 8] }, hF: { a: [58, 78] }, fN: { a: [36, 34] }, fF: { a: [1, 0] } },
      eq: () => ({ back: line([80, 30], [80, 220], 6) }) },
    birddog: { v: 'side', vb: '20 64 232 168', eb: 1, hot: ['core', 'low', 'glute'], A: { hip: [122, 161], torso: 86, head: 78, hN: { a: [-20, 20] }, hF: { a: [-20, 20] }, fN: { a: [0, -90] }, fF: { a: [0, -90] }, ftN: 178, ftF: 178 }, B: { hip: [122, 161], torso: 86, head: 78, hN: { a: [94, 98] }, hF: { a: [-20, 20] }, fN: { a: [0, -90] }, fF: { a: [-86, -88] }, ftN: 178, ftF: 100 }, eq: () => ({ back: box(60, 216, 190, 6, 3, 'mat') }) },
    bridge: { v: 'side', vb: '30 58 230 167', kb: -1, eb: 1, hot: ['glute', 'ham'], flip: 1, A: { sh: [92, 205], torso: -91, hN: [154, 213], fN: [196, 212] }, B: { sh: [92, 205], torso: -111.4, head: -92, hN: [154, 213], fN: [196, 212] }, eq: () => ({ back: box(48, 216, 180, 6, 3, 'mat') }) },
    heeltap: { v: 'side', vb: '30 58 230 167', kb: -1, eb: 1, hot: ['core'], flip: 1, A: { hip: [150, 204], torso: -90, hN: [152, 213], fN: [194, 160], fF: [190, 163], ftN: 10, ftF: 10 }, B: { hip: [150, 204], torso: -90, hN: [152, 213], fN: [214, 207], fF: [190, 163], ftN: -30, ftF: 10 }, eq: () => ({ back: box(44, 216, 200, 6, 3, 'mat') }) },
    handknee: { v: 'side', kb: -1, eb: 1, hot: ['core'], A: { hip: [120, 122], torso: 0, hN: { a: [4, 6] }, hF: { a: [2, 4] }, fN: [122, 212], fF: [122, 212], ftF: 0 }, B: { hip: [120, 122], torso: 0, hN: [157, 108], hF: { a: [2, 4] }, fN: [122, 212], fF: [160, 160], ftF: 6 }, eq: () => ({ back: box(88, 24, 18, 197, 2, 'eq') }) },
    wallsit: { v: 'side', kb: -1, hot: ['quad'], A: { hip: [120, 128], torso: 0, hN: { a: [6, 10] }, fN: [150, 212] }, B: { hip: [120, 166], torso: 0, hN: { a: [88, 90] }, fN: [164, 212] }, eq: () => ({ back: box(88, 24, 18, 197, 2, 'eq') }) },
    legback: { v: 'side', kb: -1, hot: ['glute', 'ham'], A: { hip: [156, 122], torso: 3, hN: [192, 114], fN: [156, 212], fF: [156, 212], ftN: 0, ftF: 0 }, B: { hip: [156, 122], torso: 7, hN: [192, 114], fN: { a: [-32, -36] }, fF: [158, 212], ftN: 36, ftF: 0 }, eq: () => ({ back: box(184, 118, 88, 8) + line([192, 126], [192, 220], 6) + line([264, 126], [264, 220], 6) }) },
    walk: { v: 'side', kb: -1, eb: -1, hot: ['calf', 'quad'], A: { hip: [156, 124], torso: 3, hN: { a: [-26, -8] }, hF: { a: [26, 46] }, fN: { a: [24, 10] }, fF: { a: [-14, -34] }, ftN: -8, ftF: 34 }, B: { hip: [156, 124], torso: 3, hN: { a: [26, 46] }, hF: { a: [-26, -8] }, fN: { a: [-14, -34] }, fF: { a: [24, 10] }, ftN: 34, ftF: -8 }, eq: () => ({}) }
  };
  const poseOf = (id, t) => { const e = X[id]; const k = blend(e.A, e.B, t); return e.v === 'side' ? side(k, e) : e.v === 'front' ? front(k, e) : top(k, e); };
  // A limb may be an [x,y] target in one pose and angles in the other: solve each pose and blend the angles
  for (const e of Object.values(X)) for (const [h, l1, l2] of [['hN', L.ua, L.fa], ['hF', L.ua, L.fa], ['fN', L.thigh, L.shin], ['fF', L.thigh, L.shin]]) {
    const a = e.A[h], b = e.B[h]; if (!a || !b || !!a.a === !!b.a || a.toe) continue;
    for (const k of [e.A, e.B]) if (!k[h].a) {
      const J = side(k, e), arm = h[0] === 'h', p0 = arm ? J.sh : J.hip, s = h[1], p1 = J[(arm ? 'elb' : 'knee') + s], p2 = J[(arm ? 'hand' : 'ank') + s];
      const g = (p, q) => Math.atan2(q[0] - p[0], q[1] - p[1]) * 180 / Math.PI; k[h] = { a: [g(p0, p1), g(p1, p2)] };
    }
  }
  const draw = (id, t) => { const e = X[id], J = poseOf(id, t), eq = e.eq(J); return (e.v === 'top' ? '' : floor) + (e.v === 'side' ? drawSide : e.v === 'front' ? drawFront : drawTop)(J, e, eq); };
  const svg = (id, t) => `<svg class="fig" viewBox="${X[id].vb || '0 0 320 232'}" aria-hidden="true">${draw(id, t)}</svg>`;
  return { svg, ids: Object.keys(X), X, L, poseOf, draw, dist };
})();
if (typeof module !== 'undefined') module.exports = FIG;
