// Draws every graphic on a canvas. Ten layouts, three sizes; templates.js says which layout a template uses.
const SIZES = { ig: { n: 'Instagram', w: 1080, h: 1350 }, st: { n: 'Story', w: 1080, h: 1920 }, ls: { n: 'Landscape', w: 1920, h: 1080 } };
const FONTS = {"Futura": {"script": 0, "st": {"Condensed Extra Bold": {"f": "GFutX", "w": "normal", "c": 0, "x": 1, "t": 0, "rt": 0, "names": ["Futura Condensed ExtraBold", "Futura-CondensedExtraBold", "FuturaPTCond-ExtraBold", "Futura PT Cond Extra Bold", "Futura Condensed Extra Bold", "Futura Extra Bold Condensed", "Futura-ExtraBoldCondensed", "Futura Std Extra Bold Condensed", "FuturaStd-ExtraBoldCondensed", "Futura Std Condensed Extra Bold", "FuturaStd-CondensedExtraBd", "Futura LT Condensed Extra Bold", "FuturaLT-CondensedExtraBold", "Futura PT Cond Extra Bold", "FuturaPT-CondExtraBold", "Futura Extra Black Condensed BT", "FuturaBT-ExtraBlackCondensed", "Futura XBlkCn BT", "Futura Condensed Bold", "Futura-CondensedBold", "Futura Bold Condensed", "Futura-BoldCondensed"]}, "Light": {"f": "GFutP", "w": 300, "c": 0, "x": 1, "t": 0, "rt": 0, "names": ["FuturaPT-Light", "Futura PT Light"]}, "Book": {"f": "GFutP", "w": 400, "c": 0, "x": 1, "t": 0, "rt": 0, "names": ["FuturaPT-Book", "Futura PT Book"]}, "Medium": {"f": "GFutP", "w": 500, "c": 0, "x": 1, "t": 0, "rt": 0, "names": ["FuturaPT-Medium", "Futura PT Medium"]}, "Demi": {"f": "GFutP", "w": 600, "c": 0, "x": 1, "t": 0, "rt": 0, "names": ["FuturaPT-Demi", "Futura PT Demi"]}, "Heavy": {"f": "GFutP", "w": 700, "c": 0, "x": 1, "t": 0, "rt": 0, "names": ["FuturaPT-Heavy", "Futura PT Heavy"]}, "Bold": {"f": "GFutP", "w": 800, "c": 0, "x": 1, "t": 0, "rt": 0, "names": ["FuturaPT-Bold", "Futura PT Bold"]}, "Extra Bold": {"f": "GFutP", "w": 900, "c": 0, "x": 1, "t": 0, "rt": 0, "names": ["FuturaPT-ExtraBold", "Futura PT Extra Bold"]}}}, "Avenir Next Condensed": {"script": 0, "st": {"Bold": {"f": "GAve", "w": 800, "c": 1, "x": 1, "t": 0, "rt": 0, "names": ["AvenirNextCondensed-Bold", "AvenirNextLTPro-BoldCn", "Avenir Next LT Pro Bold Condensed", "Avenir Next Condensed Bold"]}, "Extra Bold": {"f": "GAve", "w": 1000, "c": 1, "x": 1, "t": 0, "rt": 0, "names": ["AvenirNextCondensed-Heavy", "AvenirNextLTPro-HeavyCn", "Avenir Next LT Pro Heavy Condensed", "Avenir Next Condensed Heavy"]}}}, "Code Next": {"script": 0, "st": {"Bold": {"f": "GCd8", "w": "normal", "c": 0, "x": 0.93, "t": 0, "rt": 0, "names": ["Code Next ExtraBold", "CodeNext-ExtraBold"]}, "Extra Bold": {"f": "GCd9", "w": "normal", "c": 0, "x": 0.93, "t": 0, "rt": 4, "names": ["Code Next ExtraBold", "CodeNext-ExtraBold"]}}}, "Gloss and Bloom": {"script": 1, "st": {"Bold": {"f": "GBru", "w": "normal", "c": 0, "x": 1, "t": 5, "rt": 3, "names": ["Gloss And Bloom", "GlossAndBloom", "Gloss_And_Bloom", "HighestPraise-Regular", "Highest Praise Regular", "Highest Praise"]}, "Extra Bold": {"f": "GBru", "w": "normal", "c": 0, "x": 1, "t": 15, "rt": 12, "names": ["Gloss And Bloom", "GlossAndBloom", "Gloss_And_Bloom", "HighestPraise-Regular", "Highest Praise Regular", "Highest Praise"]}}}, "Venus Rising": {"script": 0, "st": {"Bold": {"f": "GVen", "w": "normal", "c": 0, "x": 1, "t": 0, "rt": 0, "names": ["Venus Rising Regular", "Venus Rising Rg", "VenusRising-Regular", "Venus Rising"]}, "Extra Bold": {"f": "GVen", "w": "normal", "c": 0, "x": 1, "t": 13, "rt": 13, "names": ["Venus Rising Regular", "Venus Rising Rg", "VenusRising-Regular", "Venus Rising"]}}}, "College Block": {"script": 0, "st": {"Bold": {"f": "GCol", "w": "normal", "c": 0, "x": 1, "t": 9, "rt": 0, "names": []}, "Extra Bold": {"f": "GCol", "w": "normal", "c": 0, "x": 1, "t": 21, "rt": 10, "names": []}}}, "Blockletter": {"script": 0, "st": {"Bold": {"f": "GBlk", "w": "normal", "c": 0, "x": 0.84, "t": 9, "rt": 0, "names": ["OctinCollegeHv-Regular", "Octin College Heavy", "Octin College Hv Regular", "Blockletter"]}, "Extra Bold": {"f": "GBlk", "w": "normal", "c": 0, "x": 0.84, "t": 19, "rt": 9, "names": ["OctinCollegeHv-Regular", "Octin College Heavy", "Octin College Hv Regular", "Blockletter"]}}}, "Krinkes Decor": {"script": 1, "st": {"Bold": {"f": "GKri", "w": "normal", "c": 0, "x": 1, "t": 0, "rt": 0, "names": ["Krinkes Decor PERSONAL USE", "KrinkesDecorPERSONALUSE", "Krinkes Decor"]}, "Extra Bold": {"f": "GKri", "w": "normal", "c": 0, "x": 1, "t": 12, "rt": 12, "names": ["Krinkes Decor PERSONAL USE", "KrinkesDecorPERSONALUSE", "Krinkes Decor"]}}}};
const VENUS = { GAME: [1739, 292, 40], DAY: [1241, 292, 40], FINAL: [1711, 292, 40] };
const STAR = new Path2D('M50 3 L63 37 L98 39 L70 61 L80 96 L50 76 L20 96 L30 61 L2 39 L37 37 Z');
// Built-in library. h = optical height next to other marks, mono = may turn white on dark art.
const LIB = {
  grant: { k: 'generals', n: 'G with stars' }, general: { k: 'generals', n: 'The General' }, mgrant: { k: 'generals', n: 'Grant wordmark', h: .66, mono: 1 }, mgens: { k: 'generals', n: 'Generals wordmark', h: .66, mono: 1 },
  grantw: { k: 'generals', n: 'White G with stars' },
  beaverton: { k: 'opponents', n: 'Beaverton' }, barlow: { k: 'opponents', n: 'Barlow' }, westview: { k: 'opponents', n: 'Westview' },
  mpil: { k: 'marks', n: 'PIL', h: 1.3, mono: 1 }, mosaa: { k: 'marks', n: 'OSAA', h: 1.7 }, mnike: { k: 'marks', n: 'Nike', h: .8, mono: 1 }, mrapsodo: { k: 'marks', n: 'Rapsodo', h: .62, mono: 1 },
  p17: { k: 'photos', n: 'Pitcher 17 cutout', cut: 1, f: 1 }, swing21: { k: 'photos', n: 'Hitter 21 cutout', cut: 1, f: .79, dx: 30, up: .97 }, p11: { k: 'photos', n: 'Pitcher 11 cutout', cut: 1, f: 1.02, dx: 10 }, run: { k: 'photos', n: 'Runner cutout', cut: 1, f: 1.08, dx: 20 },
  bat8: { k: 'photos', n: 'Hitter 8 cutout', cut: 1 }, bat11: { k: 'photos', n: 'Hitter 11 cutout', cut: 1 }, slide: { k: 'photos', n: 'Slide cutout', cut: 1 }, yell1: { k: 'photos', n: 'Fired up cutout', cut: 1 }, yell2: { k: 'photos', n: 'Big yell cutout', cut: 1 }, pMound: { k: 'photos', n: 'Mound cutout', cut: 1 },
  team: { k: 'photos', n: 'Team celebration', at: [.6, .6, .5], ay: .5 },
  ph_9796: { k: 'photos', n: 'Swing', at: [.24, .25, .3], ay: .5 }, ph_9802: { k: 'photos', n: 'Bat flip', at: [.2, .21, .3], ay: [.5, .5, .22] }, ph_Layer17: { k: 'photos', n: 'Dugout', at: [.5, .5, .5], ay: [.7, .7, .52] }, ph_vb5_19_2530: { k: 'photos', n: 'Leg kick', at: [.5, .6, .5], ay: .04 }, ph_1462: { k: 'photos', n: 'Mound', at: [.68, .68, .5], ay: [.6, .6, .22] }, ph_Layer18: { k: 'photos', n: 'Follow through', at: [.5, .5, .5], ay: [.62, .62, .42] }
};
const IMG = {}, REAL = {};
function loadImg(id, url) {
  if (IMG[id]) return IMG[id].p;
  const o = IMG[id] = { id };
  return o.p = new Promise(async ok => {
    const im = new Image(); im.onload = () => { const c = LIB[id] && LIB[id].clean ? unbox(im) : null; o.im = c || im; o.w = c ? c.width : im.naturalWidth || 500; o.h = c ? c.height : im.naturalHeight || 500; ok(o); }; im.onerror = () => { delete IMG[id]; ok(null); };
    try { const r = await fetch(url); if (!r.ok) throw 0; im.src = URL.createObjectURL(await r.blob()); } catch (e) { im.src = url; }
  });
}
// Logos from other sites: drop a plain white box around the art, and any empty margin.
function unbox(im) {
  const w = im.naturalWidth, h = im.naturalHeight; if (!w || !h) return null; const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  try {
    const d = g.getImageData(0, 0, w, h), a = d.data, white = i => a[i + 3] > 245 && Math.min(a[i], a[i + 1], a[i + 2]) > 236;
    if ([0, w - 1, (h - 1) * w, h * w - 1].every(p => white(p * 4))) { const seen = new Uint8Array(w * h), st = []; for (let x = 0; x < w; x++) st.push(x, (h - 1) * w + x); for (let y = 0; y < h; y++) st.push(y * w, y * w + w - 1); while (st.length) { const p = st.pop(); if (seen[p]) continue; seen[p] = 1; if (!white(p * 4)) { const m = Math.min(a[p * 4], a[p * 4 + 1], a[p * 4 + 2]); if (m > 200) a[p * 4 + 3] = Math.round((255 - m) * 4.6); continue; } a[p * 4 + 3] = 0; const x = p % w; if (x) st.push(p - 1); if (x < w - 1) st.push(p + 1); if (p >= w) st.push(p - w); if (p < w * (h - 1)) st.push(p + w); } g.putImageData(d, 0, 0); }
    let x0 = w, y0 = h, x1 = 0, y1 = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[(y * w + x) * 4 + 3] > 12) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 <= x0) return c; const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; o.getContext('2d').drawImage(c, -x0, -y0); return o;
  } catch (e) { return null; }
}
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const memo = new Map();
function cached(key, make) { if (!memo.has(key)) { if (memo.size > 60) memo.delete(memo.keys().next().value); memo.set(key, make()); } return memo.get(key); }
function tint(id, col) { return cached('t' + id + col, () => { const o = IMG[id], c = cv(o.w, o.h), g = c.getContext('2d'); g.drawImage(o.im, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, c.width, c.height); return c; }); }
function gray(id) {
  return cached('g' + id, () => {
    const o = IMG[id], s = Math.min(1, 1800 / Math.max(o.w, o.h)), c = cv(o.w * s, o.h * s), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(o.im, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height), a = d.data; for (let i = 0; i < a.length; i += 4) { const v = a[i] * .3 + a[i + 1] * .59 + a[i + 2] * .11; a[i] = a[i + 1] = a[i + 2] = Math.max(0, Math.min(255, (v - 128) * 1.12 + 128)); } g.putImageData(d, 0, 0); return c;
  });
}
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join()})`; };
const lum = h => { const [r, g, b] = rgb(h); return (r * .3 + g * .59 + b * .11) / 255; };
// The font to draw with: the real one when this device has it, else the look-alike.
function face(ch, digits) {
  const F = FONTS[ch.f] || FONTS.Futura, st = F.st[ch.st] ? ch.st : Object.keys(F.st)[0], o = F.st[st], r = !(digits && ch.f === 'Krinkes Decor') && REAL[ch.f + '|' + st];
  return { script: F.script, real: !!r, st, css: s => r ? `${r.w || 400} ${s}px ${r.f}` : `${o.w === 'normal' ? 400 : o.w} ${o.c ? 'condensed ' : ''}${s}px ${o.f}`, x: r ? 1 : o.x, t: r ? o.rt : o.t };
}
const mcx = cv(4, 4).getContext('2d');
function met(f, t, s = 200) { mcx.font = f.css(s); return mcx.measureText(t); }


// A photo slot ready to draw: black and white and trimmed when asked.
function pic(S, slot) {
  const id = S[slot], o = IMG[id]; if (!id || !o || !o.im) return null; const L = LIB[id] || {}, bw = slot === 'back' ? S.bgbw : S.bw, c = L.cut && (S.cut || {})[slot]; let src = bw ? gray(id) : o.im, w = bw ? src.width : o.w, h = bw ? src.height : o.h;
  if (c) { const s0 = src, x = c[0] * w, y = c[1] * h, cw = c[2] * w, ch = c[3] * h; src = cached('c' + id + (bw ? 1 : 0) + c.map(v => v.toFixed(3)).join(), () => { const q = cv(cw, ch); q.getContext('2d').drawImage(s0, x, y, cw, ch, 0, 0, q.width, q.height); return q; }); w = src.width; h = src.height; }
  return { id, L, src, w, h, cut: !!L.cut };
}
// Where a full photo lands in its frame. Used by the drawing and by the crop box, so both always agree.
function coverAt(sw, sh, w, h, ax, ay, p = {}) { const z = Math.max(1, p.s || 1), r = Math.max(w / sw, h / sh) * z, iw = sw * r, ih = sh * r, bx = (w - iw) * ax, by = (h - ih) * ay, cl = (v, a) => Math.min(0, Math.max(a, v)); const x = cl(bx + (p.x || 0), w - iw), y = cl(by + (p.y || 0), h - ih); return { x, y, w: iw, h: ih, px: x - bx, py: y - by }; }

function draw(ctx, S, key, scale, boxes) {
  const { w: W, h: H } = SIZES[key], k = { ig: 0, st: 1, ls: 2 }[key], T0 = TPL[S.tpl] || TPL.gd, K = T0.kind, gd = K === 'gd', fs = K === 'fs', blue = S.bg === 'blue', g = ctx;
  const pos = S.pos[key] || {}, C = S.col, top = [0, 230, 0][k], NAVY = '#0b2c5f', PAPER = '#fbf7ef', VB = '#1558a2';
  const TT = { gd: [1092, 1440, 826], fs: [1072, 1418, 810], stat: [930, 1290, 700], card: [800, 1130, 610] }[K], T = TT ? TT[k] : 0, GH = T ? T + 40 : H;
  const im = (id, x, y, w, h) => { const o = IMG[id]; if (o && o.im) g.drawImage(o.im, x, y, w, h); };
  const clip = (x, y, w, h, fn) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); fn(); g.restore(); };
  const cover = (P, x, y, w, h, ax = .5, ay = .5, p) => clip(x, y, w, h, () => { const q = coverAt(P.w, P.h, w, h, ax, ay, p); g.drawImage(P.src || P.im, x + q.x, y + q.y, q.w, q.h); });
  const tex = (id, x, y, w, h) => { const o = IMG[id]; if (o && o.im) cover(o, x, y, w, h); };
  const shadow = (dx, dy, b, c) => { g.shadowOffsetX = dx * scale; g.shadowOffsetY = dy * scale; g.shadowBlur = b * scale * 1.6; g.shadowColor = c; };
  const contain = (src, sw, sh, cx, cy, w, h) => { const r = Math.min(w / sw, h / sh); g.drawImage(src, cx - sw * r / 2, cy - sh * r / 2, sw * r, sh * r); };
  const grad = (x0, y0, x1, y1, st) => { const q = g.createLinearGradient(x0, y0, x1, y1); st.forEach(([o, c]) => q.addColorStop(o, c)); return q; };
  const fade = (y, h, st) => { g.fillStyle = grad(0, y, 0, y + h, st); g.fillRect(0, y, W, h); };
  // every movable part goes through here, so its place and size can be changed per size
  const part = (id, x, y, w, h, fn) => { const p = pos[id] || {}, s = p.s || 1, dx = p.x || 0, dy = p.y || 0, cx = x + w / 2, cy = y + h / 2; if (boxes) boxes.push({ id, x: cx + dx - w * s / 2, y: cy + dy - h * s / 2, w: w * s, h: h * s }); if (p.off) return; g.save(); g.translate(cx + dx, cy + dy); g.scale(s, s); g.translate(-cx, -cy); fn(); g.restore(); };
  const frame = (slot, P, x, y, w, h, ax, ay) => { cover(P, x, y, w, h, ax, ay, pos[slot]); if (boxes) boxes.push({ id: slot, x, y, w, h, bg: 1, ax, ay }); };
  g.setTransform(scale, 0, 0, scale, 0, 0); g.clearRect(0, 0, W, H); g.imageSmoothingQuality = 'high'; g.textBaseline = 'alphabetic';

  /* ground: off-white, blue, or a photo */
  const M = K === 'multi' ? null : pic(S, 'photo'), cut = M && M.cut ? M : null, B = pic(S, 'back'), full = B ? 'back' : M && !cut ? 'photo' : '', F = B || (full && M), at = P => P.L.at ? P.L.at[k] : .5, ay = P => Array.isArray(P.L.ay) ? P.L.ay[k] : P.L.ay ?? (k === 2 ? .3 : .5);
  if (F) {
    frame(full, F, 0, 0, W, GH, at(F), ay(F)); fade(0, [260, 480, 220][k], [[0, 'rgba(5,14,44,.62)'], [1, 'rgba(5,14,44,0)']]);
    const a = { gd: .38, stat: .3, list: .66, num: .5, quote: .62, match: .3, logo: .5, multi: .6 }[K] || 0; if (a) { g.fillStyle = `rgba(6,20,60,${a})`; g.fillRect(0, 0, W, GH); }
    if (T) fade(T - 260, 290, [[0, 'rgba(6,20,60,0)'], [1, 'rgba(6,20,60,.6)']]);
    g.save(); g.globalCompositeOperation = 'soft-light'; g.globalAlpha = .45; tex('bluegrain', 0, 0, W, GH); g.restore();
  } else {
    tex(blue ? 'bluegrain' : 'paper', 0, 0, W, H);
    const kf = face({ f: 'Krinkes Decor', st: 'Bold' }); g.save(); g.globalCompositeOperation = 'multiply'; g.translate([-60, -60, -40][k], [1010, 1330, 760][k]); g.rotate(-Math.PI / 20); g.globalAlpha = blue ? .75 : .1; g.fillStyle = VB; g.font = kf.css([420, 420, 560][k]); g.fillText('Generals', 0, 0); g.restore();
    const pw = [1180, 1320, 1920][k], pb = T || [1200, 1640, 960][k]; g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = (blue ? .6 : .34) * (K === 'list' ? .6 : 1); im('park', W / 2 - pw / 2, pb - pw * .8357 + [90, 90, 330][k], pw, pw * .8357); g.restore();
    const cx = [790, 780, 1400][k], cy = [172, 430, 84][k] + 625; g.save(); g.translate(cx, cy); g.scale(1, 1.09); const q = g.createRadialGradient(0, 0, 0, 0, 0, 520); q.addColorStop(0, blue ? 'rgba(80,190,245,.5)' : 'rgba(60,185,240,.4)'); q.addColorStop(1, 'rgba(60,185,240,0)'); g.fillStyle = q; g.fillRect(-520, -520, 1040, 1040); g.restore();
    g.save(); g.translate(W / 2, H * .42); g.scale(W * .71, H * .82); const v = g.createRadialGradient(0, 0, .5, 0, 0, 1); v.addColorStop(0, 'rgba(8,26,64,0)'); v.addColorStop(1, blue ? 'rgba(4,16,44,.55)' : 'rgba(20,44,90,.2)'); g.fillStyle = v; g.fillRect(-1, -1, 2, 2); g.restore();
  }
  const dark = !!F || blue, ink = dark ? '#ffffff' : VB;

  /* type */
  const upper = (f, t) => f.script ? t.toLowerCase().replace(/(^|[\s\-])\S/g, q => q.toUpperCase()) : t.toUpperCase();
  // big block letters with depth
  const block = (f, text, X, y, size, ax, sk, fill, line, depth, n, st, lw, align, c = g) => {
    const up = text.toUpperCase(), vm = !f.real && f.name === 'Venus Rising' && VENUS[up], q = (dx, dy, col, layer) => {
      c.save(); c.translate(X + dx, y + dy); c.transform(1, 0, Math.tan(sk * Math.PI / 180), 1, 0, 0); c.scale(ax, 1);
      if (vm) { const r = size / vm[1]; c.scale(r, r); const o = tint('venus_' + up + '_' + layer, col); c.drawImage(o, -vm[2] - (align === 'center' ? vm[0] / 2 : 0), vm[2] - o.height); }
      else { const z = Math.min(1, size / 300); c.font = f.css(size); c.textAlign = align; c.lineJoin = 'round'; const wd = f.t * z + (layer === 'b' ? lw * 2 : 0); c.fillStyle = c.strokeStyle = col; if (wd) { c.lineWidth = wd; c.strokeText(text, 0, 0); } c.fillText(text, 0, 0); }
      c.restore();
    };
    for (let i = n; i > 0; i--) q(-i * st, i * st, depth, 'b'); q(0, 0, line, 'b'); q(0, 0, fill, 'a');
  };
  const worn = (x, y, w, h, wear, a, paint) => { const c = cv(w * scale, h * scale), q = c.getContext('2d'); q.setTransform(scale, 0, 0, scale, -x * scale, -y * scale); paint(q); const o = IMG[wear]; if (o && o.im && S.worn) { q.globalCompositeOperation = 'source-atop'; q.globalAlpha = a; const r = Math.max(w / o.w, h / o.h); q.drawImage(o.im, x + (w - o.w * r) / 2, y + (h - o.h * r) / 2, o.w * r, o.h * r); } g.drawImage(c, x, y, w, h); };
  // lines of headline type. y is the last baseline; returns the top of the letters
  const heads = (id, lines, { x, y, cap, w, pitch, al = 'left', fill = C.h, line = C.o, wear, max = 1.16 }) => {
    const all = lines.map(t => (t || '').trim()).filter(Boolean); if (!all.length) return y; const f = face(S.hl, all.some(t => /\d/.test(t))); f.name = S.hl.f; const L = all.map(t => upper(f, t)), vm = t => !f.real && S.hl.f === 'Venus Rising' && VENUS[t.toUpperCase()];
    let size = cap / (met(f, /^\W*\d/.test(L[0]) ? '7' : 'E').actualBoundingBoxAscent / 200) * (f.script ? 1.1 : 1), Hd = cap, z = 1; const wd = Math.max(...L.map(t => vm(t) ? vm(t)[0] * cap / vm(t)[1] : met(f, t).width / 200 * size), L.length > 1 || !gd ? 1 : w * .7);
    let ax = Math.min(w / wd, max * f.x); if (ax < .62) { z = ax / .62; ax = .62; } size *= z; Hd *= z; ax *= S.hl.c ? .78 : 1; const P = (pitch || cap * 1.17) * (z < 1 ? z * .98 : 1), Y = L.map((_, i) => y - (L.length - 1 - i) * P), X = al === 'center' ? x : x + (S.hl.i ? cap * .17 : 0), q = cap * z / 268;
    const bx = al === 'center' ? Math.max(0, x - w / 2 - 60) : Math.max(0, x - 56), by = Y[0] - Hd * 1.32, bw = Math.min(W - bx, w + 130), bh = y - by + Hd * .45;
    part(id, bx, by, bw, bh, () => { shadow(-10 * Math.max(q, .4), 14 * Math.max(q, .4), 12 * Math.max(q, .4), 'rgba(6,20,54,.4)'); worn(bx, by, bw, bh, wear || (dark ? 'wearblue' : 'wearpaper'), .82, c => L.forEach((t, i) => block(f, t, X, Y[i], vm(t) ? Hd : size, ax, S.hl.i ? -10 : 0, fill, line, '#0a2a5c', Math.max(3, Math.round(9 * q)), 2.6 * Math.max(q, .55), 5.5 * Math.max(q, .5), al, c))); }); return Y[0] - Hd;
  };
  // one line of details type, squeezed to fit. y is the baseline
  const line = (t, x, y, cap, mw, col, al = 'left', keep) => {
    if (!t) return 0; const f = face(S.dt); t = keep || f.script ? t : t.toUpperCase(); const vm = !f.real && S.dt.f === 'Venus Rising' && VENUS[t]; const sz = cap / (met(f, 'E').actualBoundingBoxAscent / 200) * (f.script ? 1.12 : 1); let sx = f.x * (S.dt.c ? .8 : 1), w = vm ? vm[0] * cap / vm[1] : met(f, t).width / 200 * sz * sx; const q = Math.min(1, mw / w); w *= q; const z = q < .7 ? q / .7 : 1; sx *= q / z;
    g.save(); g.translate(x - (al === 'right' ? w : al === 'center' ? w / 2 : 0), y - cap * (1 - z) / 2); g.transform(1, 0, S.dt.i ? -.176 : 0, 1, 0, 0); g.fillStyle = g.strokeStyle = col;
    if (vm) { const r = cap / vm[1] * q, o = tint('venus_' + t + '_a', col); g.scale(r, r); g.drawImage(o, -vm[2], vm[2] - o.height); } else { g.scale(sx, 1); g.font = f.css(sz * z); if (f.t) { g.lineWidth = f.t / 6 * Math.min(1, cap / 29); g.strokeText(t, 0, 0); } g.fillText(t, 0, 0); } g.restore(); return w;
  };
  const lw = (t, cap) => { const f = face(S.dt); t = f.script ? t : t.toUpperCase(); return met(f, t).width / 200 * cap / (met(f, 'E').actualBoundingBoxAscent / 200) * f.x * (S.dt.c ? .8 : 1); };
  const stars = (x, y, s) => { for (const [dx, dy, z, r] of [[0, 0, 56, -14], [52, -16, 40, 8], [88, 12, 30, 20]]) { g.save(); g.translate(x + (dx + z / 2) * s, y + (dy + z / 2) * s); g.rotate(r * Math.PI / 180); g.scale(z * s / 100, z * s / 100); g.translate(-50, -50); g.globalAlpha = .95; g.fillStyle = C.a; g.fill(STAR); g.restore(); } };
  const onB = lum(C.b) > .62 ? NAVY : '#ffffff';
  const slab = (x, y, w, h) => { g.save(); shadow(0, 10, 18, 'rgba(6,20,54,.4)'); g.fillStyle = grad(x, 0, x + w, 0, [[0, C.b], [1, mix(C.b, C.a, .32)]]); g.fillRect(x, y, w, h); g.restore(); g.fillStyle = C.a; g.fillRect(x, y + h, w, 6); };
  // banner flush to the left edge, with stars
  const banner = (t, y, h, cap, minW, maxT) => { if (!t) return; const tx = [44, 44, 60][k], w = Math.min(maxT, lw(t, cap)), bw = Math.max(minW, tx + w + 130); part('banner', 0, y - 54, bw + 10, h + 60, () => { slab(0, y, bw, h); line(t, tx, y + h / 2 + cap / 2, cap, maxT, onB); stars(bw - (h > 66 ? 108 : 100), y - (h > 66 ? 38 : 34), h > 66 ? 1 : .9); }); };
  // free-standing tag
  const tag = (t, x, y, cap, mw, al = 'left', id = 'banner') => { if (!t) return; const w = Math.min(mw, lw(t, cap)), p = cap * .95, h = cap * 2.3, bw = w + p * 2, x0 = al === 'center' ? x - bw / 2 : x; part(id, x0, y, bw, h + 6, () => { slab(x0, y, bw, h); line(t, x0 + p, y + h / 2 + cap / 2, cap, mw, onB); }); };
  const shot = (P, id, x, y, w, h) => part(id, x, y, w, h, () => { shadow(-12, 12, 14, 'rgba(6,20,54,.45)'); g.drawImage(P.src, x, y, w, h); });
  // a cutout standing with its feet on (or behind) a floor line
  const stand = (cx, pt, ph, mw, floor) => { if (!cut) return; let h = ph, w = h * cut.w / cut.h; if (w > mw) { h *= mw / w; w = mw; } shot(cut, 'photo', cx - w / 2, Math.max(pt, floor - h), w, h); };
  const tz = T ? Math.max(1, (H - T + 40) / 476) : 1, tear = (id, x, y, a) => { g.save(); shadow(0, -8, 10, `rgba(5,18,50,${a})`); im(id, x, y, 1920 * tz, 480 * tz); g.restore(); };
  const torn = () => { tear(!F && blue ? 'teardark' : 'tearblue', W - 1920 * tz, T - 62, .45); tear('tearpaper', 0, T - 30, .4); };
  const O = IMG[S.opp], G = IMG[S.own], logo = (o, cx, cy, w, h) => { if (o && o.im) contain(o.im, o.w, o.h, cx, cy, w, h); };

  /* corner logos: sizes come first, because the header line stops short of a top logo */
  const m = [44, 44, 60][k], by0 = [1306, 1803.6, 1040][k], SP = { 'Top right': [W - m, [57, 287, 57][k], 'r'], 'Bottom left': [k === 1 ? 26 : m, by0, 'l'], 'Bottom center': [W / 2, by0, 'c'], 'Bottom right': [k === 1 ? 1035.7 : W - m, by0, 'r'] };
  let tr = 0; const LG = S.logos.map((l, i) => {
    const o = IMG[l.id]; if (!l.id || !o || !o.im) return null; const d = LIB[l.id] || {}, ar = o.w / o.h, h = ({ Small: 34, Medium: 44, Large: 60 }[l.size] || 44) * (d.h || (ar > 2 ? .75 : ar > 1.2 ? 1.05 : 1.4)), w = h * ar, s = SP[l.spot] || SP['Bottom left'], up = l.spot === 'Top right'; if (up && !(pos['logo' + i] || {}).off) tr = Math.max(tr, w);
    const x = s[2] === 'r' ? s[0] - w : s[2] === 'c' ? s[0] - w / 2 : s[0], on = K === 'match' ? x < W / 2 : up || !T ? dark : false, white = l.tint === 'White' || (l.tint !== 'Original' && on && d.mono); return { i, w, h, x, y: s[1] - h / 2, src: white ? tint(l.id, '#ffffff') : o.im };
  });
  const header = (split) => { const col = dark ? PAPER : VB; im('general', 26, 13 + top, 98, 85.5); g.fillStyle = col; g.fillRect(132, 18 + top, 3, 80); const w = W - 172 - (tr ? tr + 24 : 0); if (split) { g.fillStyle = grad(W / 2 - 1, 0, W / 2 + 1, 0, [[0, PAPER], [1, VB]]); } g.fillRect(132, 56 + top, w, 3); };

  /* the layouts */
  if (gd) {
    header(); heads('headline', [S.l1, S.l2], { x: [66, 66, 84][k], y: [752, 990, 634][k], cap: [268, 268, 232][k], w: [930, 930, 1180][k], pitch: [314, 314, 278][k] });
    banner([S.date, S.site].filter(Boolean).join(' / '), [812, 1052, 688][k], 70, [29, 29, 30][k], [560, 560, 720][k], [600, 600, 760][k]);
    if (cut) { const L = cut.L, ph = [1130, 1220, 1060][k], pt = [172, 430, 84][k], cx = [790, 780, 1400][k] + (L.dx || 0); let h = ph * (L.f || 1), w = h * cut.w / cut.h; const mw = [810, 840, 1000][k]; if (w > mw) { h *= mw / w; w = mw; } shot(cut, 'photo', L.f ? Math.min(cx - w / 2, W - w + [26, 26, -40][k]) : cx - w / 2, Math.max(T + 40 - h * (L.up || .93), pt + (ph - h) * .35), w, h); }
    torn(); const cy = [1194, 1540, 936][k], [x1, x2] = [[330, 750], [330, 750], [300, 790]][k], [fw, fh] = [[236, 158], [236, 158], [220, 150]][k], vx = [540, 540, 545][k];
    part('faceoff', x1 - fw / 2, cy - fh / 2, x2 - x1 + fw, fh, () => { logo(G, x1, cy, fw * 1.04, fh * 1.04); logo(O, x2, cy, fw, fh); g.fillStyle = VB; for (const [x, y] of [[vx + 13, cy - fh / 2], [vx - 13, cy + fh / 2 - 46]]) { g.save(); g.translate(x, y + 23); g.transform(1, 0, -.287, 1, 0, 0); g.fillRect(-2, -23, 4, 46); g.restore(); } line('vs', vx, cy + 15, 30, 90, VB, 'center'); });
  } else if (fs) {
    header(); stand([540, 540, 960][k], [120, 380, 70][k], [1080, 1180, 900][k], [900, 940, 1100][k], T + 60); torn(); banner(S.label, T - 104, 64, 27, [300, 300, 340][k], [600, 600, 760][k]);
    const X = W / 2, cy = [1182, 1530, 926][k], d = [372, 372, 430][k], [fw, fh] = [236, 160], f = face(S.hl, 1); f.name = S.hl.f;
    part('faceoff', X - d - fw / 2, cy - 100, d * 2 + fw, 200, () => {
      logo(G, X - d, cy, fw * 1.04, fh * 1.04); logo(O, X + d, cy, fw, fh);
      const n = met(f, '7'), size = 150 / (n.actualBoundingBoxAscent / 200), u = String(S.us || '0'), t = String(S.them || '0'), dg = Math.max(u.length, t.length), ax = Math.min((dg > 1 ? 196 : 165) / (n.width / 200 * size * dg), 1.2 * f.x) * (S.hl.c ? .78 : 1), xs = S.hl.i ? [X - 138, X + 112] : [X - 122, X + 124], b = cy + 76, sk = S.hl.i ? -10 : 0;
      worn(X - 260, cy - 110, 520, 230, 'wearpaper', .8, c => { block(f, u, xs[0], b, size, ax, sk, VB, PAPER, NAVY, 5, 2.2, 5, 'center', c); block(f, t, xs[1], b, size, ax, sk, PAPER, VB, NAVY, 5, 2.2, 5, 'center', c); });
      g.strokeStyle = C.a; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(X + 17, cy - 80); g.lineTo(X - 23, cy + 80); g.stroke();
    });
  } else if (K === 'stat') {
    header(); const hx = [66, 66, 84][k], hy = [440, 740, 420][k], cap = [140, 146, 150][k];
    heads('headline', [S.l1, S.l2], { x: hx, y: hy, cap, w: [600, 640, 900][k] });
    if (O && O.im) { const s = [120, 130, 130][k], cy = hy + s * .5 + 50; part('opp', hx, cy - s / 2, s * 2.1, s, () => { line('vs', hx, cy + 13, 26, 80, ink); logo(O, hx + s * 1.3, cy, s * 1.3, s); }); }
    stand([760, 740, 1330][k], [128, 380, 66][k], [1040, 1180, 960][k], [820, 900, 940][k], T + 34); torn();
    const nx = [54, 54, 84][k], nw = [972, 972, 720][k]; heads('name', [S.name], { x: nx + 12, y: T + [142, 160, 160][k], cap: [80, 92, 88][k], w: nw - 30, fill: VB, line: PAPER, wear: 'wearpaper', max: 1 });
    part('sub', nx, T + [160, 184, 186][k], nw, 34, () => line(S.sub, nx + 10, T + [186, 214, 214][k], [24, 27, 26][k], nw - 20, NAVY));
    const st = [1, 2, 3].map(i => [S['n' + i], S['v' + i]]).filter(q => q[0] || q[1]), sx = [54, 54, 880][k], sw = [972, 972, 960][k], vy = T + [286, 366, 170][k], vc = [72, 100, 104][k], lc = [21, 25, 24][k];
    if (st.length) part('stats', sx, vy - vc - 14, sw, vc + lc + 46, () => { const cw = sw / st.length; st.forEach(([n, v], i) => { const cx = sx + cw * (i + .5), f = face(S.hl, 1); f.name = ''; const t = upper(f, String(v || '')), size = vc / (met(f, '7').actualBoundingBoxAscent / 200), ax = Math.min((cw - 44) / (met(f, t).width / 200 * size), f.x); g.save(); block(f, t, cx, vy, size, ax, 0, VB, PAPER, NAVY, 3, 1.6, 3, 'center'); g.restore(); line(n, cx, vy + lc + 22, lc, cw - 30, NAVY, 'center'); if (i) { g.save(); g.translate(sx + cw * i, vy - vc / 2 + 14); g.transform(1, 0, -.25, 1, 0, 0); g.fillStyle = C.a; g.fillRect(-2.5, -vc / 2 - 6, 5, vc + 28); g.restore(); } }); });
  } else if (K === 'head') {
    const ctr = S.al === 'Center', X = ctr ? W / 2 : [66, 66, 84][k], al = ctr ? 'center' : 'left', two = !!(S.l1 && S.l2), sub2 = !!S.sub2, y = [1140, 1600, 890][k] - (sub2 ? 44 : 0), cap = (two ? [196, 206, 168] : [236, 236, 210])[k], w = [930, 930, ctr ? 1500 : 1150][k];
    stand(ctr ? W / 2 : [600, 560, 1420][k], [120, 370, 60][k], [1130, 1330, 1000][k], [980, 1000, 1000][k], H - [60, 160, 20][k]); header();
    if (dark || cut) { const c = dark ? '5,20,60' : '246,241,232'; fade(H * .42, H * .58, [[0, `rgba(${c},0)`], [.55, `rgba(${c},.8)`], [1, `rgba(${c},.96)`]]); }
    const t = heads('headline', [S.l1, S.l2], { x: X, y, cap, w, al, pitch: cap * 1.18 }); tag(S.pre, X, t - [92, 96, 88][k], 26, 700, al);
    part('sub', ctr ? X - w / 2 : X, y + 34, w, sub2 ? 92 : 46, () => { line(S.sub, X, y + 72, [33, 36, 34][k], w, ink, al); line(S.sub2, X, y + 122, [25, 28, 26][k], w, C.a === '#38bdf0' && !dark ? NAVY : C.a, al); });
  } else if (K === 'card') {
    header(); stand([540, 540, 1300][k], [120, 380, 66][k], [860, 900, 760][k], [900, 940, 1000][k], T + 50); torn(); banner(S.pre, T - 100, 64, 27, [300, 300, 340][k], 620);
    const x = [60, 60, 84][k], two = !!(S.l1 && S.l2); if (k < 2) { heads('headline', [S.l1, S.l2], { x: x + 10, y: T + (two ? [318, 366] : [250, 290])[k], cap: (two ? [128, 146] : [170, 190])[k], w: 930, fill: VB, line: PAPER, wear: 'wearpaper' }); const sy = T + (two ? [374, 430] : [312, 360])[k]; part('sub', x, sy - 10, 960, 92, () => { line(S.sub, x + 6, sy + 22, 30, 940, NAVY); line(S.sub2, x + 6, sy + 70, 24, 940, VB); }); }
    else { heads('headline', [S.l1, S.l2], { x: x + 10, y: T + (two ? 320 : 250), cap: two ? 122 : 150, w: 900, fill: VB, line: PAPER, wear: 'wearpaper' }); part('sub', 1090, T + 130, 740, 110, () => { line(S.sub, 1096, T + 180, 34, 730, NAVY); line(S.sub2, 1096, T + 232, 26, 730, VB); }); }
  } else if (K === 'list' || K === 'multi') {
    if (K === 'list' && cut) { g.save(); g.globalAlpha = dark ? .3 : .22; stand([820, 800, 420][k], [200, 500, 120][k], [1100, 1300, 960][k], 1000, H - 20); g.restore(); }
    header(); const two = !!(S.l1 && S.l2), hx = [66, 66, 84][k], hy = k === 2 ? (two ? 560 : 500) : [two ? 372 : 270, two ? 640 : 520][k], cap = k === 2 ? 130 : two ? 118 : 136; heads('headline', [S.l1, S.l2], { x: hx, y: hy, cap, w: [900, 900, 560][k] });
    tag(S.sub, hx - 6, hy + 36, 24, [900, 900, 540][k]);
    const x = [54, 54, 760][k], w = [972, 972, 1100][k], y0 = k === 2 ? 150 : hy + (S.sub ? 134 : 60), y1 = [1240, 1700, 975][k];
    if (K === 'list') {
      const R = (S.rows || '').split('\n').map(r => r.split('|').map(c => c.trim())).filter(r => r.join('')), n = Math.max(1, R.length), gap = n > 9 ? 6 : 10, rh = Math.min([140, 160, 140][k], (y1 - y0 - gap * (n - 1)) / n), cp = Math.min(38, rh * (n > 6 ? .42 : .3)), oy = k === 2 ? y0 + Math.max(0, (y1 - y0 - (rh + gap) * n) / 2) : y0, c0 = Math.min(w * .34, Math.max(rh * 1.1, ...R.map(r => lw(r[0] || '', cp))) + cp * 1.6);
      part('list', x, oy, w, n * (rh + gap) - gap, () => R.forEach((r, i) => {
        const y = oy + i * (rh + gap), b = y + rh / 2 + cp / 2; g.save(); shadow(0, 5, 9, 'rgba(6,20,54,.25)'); g.fillStyle = dark ? 'rgba(251,247,239,.95)' : '#ffffff'; g.fillRect(x, y, w, rh); g.restore(); g.fillStyle = grad(x, 0, x + c0, 0, [[0, C.b], [1, mix(C.b, C.a, .25)]]); g.fillRect(x, y, c0, rh); g.fillStyle = C.a; g.fillRect(x + c0, y, 6, rh);
        line(r[0], x + c0 / 2, b, cp, c0 - cp, onB, 'center'); let tx = x + c0 + cp * .9 + 6, rw = 0; if (r[2]) rw = line(r[2], x + w - cp * .9, b, cp * .92, w * .3, VB, 'right') + cp;
        const key = (r[1] || '').toLowerCase(), op = Object.entries(LIB).find(([, d]) => d.k === 'opponents' && d.n.length > 2 && key.includes(d.n.toLowerCase())); if (op && IMG[op[0]] && IMG[op[0]].im) { logo(IMG[op[0]], tx + rh * .5, y + rh / 2, rh * 1.05, rh * .82); tx += rh * 1.15 + 8; }
        line(r[1], tx, b, cp * 1.06, x + w - cp - rw - tx, NAVY);
      }));
    } else {
      const sl = ['photo', 'p2', 'p3'].map((s, i) => [s, pic(S, s), i]).filter(q => S[q[0]]), n = Math.max(1, sl.length), gp = 16, pw = (w - gp * (n - 1)) / n, h = y1 - y0, sk = Math.min(46, pw * .12);
      sl.forEach(([s, P, i], j) => { const px = x + j * (pw + gp), path = () => { g.beginPath(); g.moveTo(px + sk, y0); g.lineTo(px + pw + (j < n - 1 ? sk * .5 : 0), y0); g.lineTo(px + pw - (j < n - 1 ? sk * .5 : 0), y1); g.lineTo(px - (j ? sk * .5 : 0), y1); g.closePath(); if (!j) { g.beginPath(); g.moveTo(px, y0); g.lineTo(px + pw + (n > 1 ? sk * .5 : 0), y0); g.lineTo(px + pw - (n > 1 ? sk * .5 : 0), y1); g.lineTo(px, y1); g.closePath(); } else { g.beginPath(); g.moveTo(px + sk * .5, y0); g.lineTo(px + pw + (j < n - 1 ? sk * .5 : 0), y0); g.lineTo(px + pw - (j < n - 1 ? sk * .5 : 0), y1); g.lineTo(px - sk * .5, y1); g.closePath(); } };
        g.save(); shadow(0, 12, 18, 'rgba(6,20,54,.45)'); path(); g.fillStyle = C.b; g.fill(); g.restore(); g.save(); path(); g.clip(); const fx = px - sk, fw = pw + sk * 2;
        tex('bluegrain', fx, y0, fw, h); if (P && P.cut) { let hh = h * .94, ww = hh * P.w / P.h; if (ww > pw * 1.5) { hh *= pw * 1.5 / ww; ww = pw * 1.5; } shot(P, s, px + pw / 2 - ww / 2, y1 - hh, ww, hh); } else if (P) frame(s, P, fx, y0, fw, h, P.L.at ? P.L.at[1] : .5, ay(P));
        g.fillStyle = grad(0, y1 - h * .42, 0, y1, [[0, 'rgba(5,20,60,0)'], [1, 'rgba(5,20,60,.95)']]); g.fillRect(fx, y1 - h * .42, fw, h * .42); g.fillStyle = C.a; g.fillRect(fx, y1 - 8, fw, 8); g.restore();
        part('nm' + (i + 1), px + 8, y1 - 104, pw - 24, 82, () => { const cx = px + pw / 2 - (n > 1 ? sk * .3 : 0); line(S['nm' + (i + 1)], cx, y1 - 66, n > 1 ? 30 : 44, pw - 50, '#ffffff', 'center'); line(S['ns' + (i + 1)], cx, y1 - 28, n > 1 ? 20 : 28, pw - 50, C.a, 'center'); }); });
    }
  } else if (K === 'quote') {
    stand([800, 780, 1470][k], [420, 760, 90][k], [960, 1120, 980][k], [760, 800, 860][k], H - [20, 130, 0][k]); header(); if (cut) { const c = dark ? '5,20,60' : '246,241,232'; g.fillStyle = grad(0, 0, W, 0, [[0, `rgba(${c},.72)`], [.5, `rgba(${c},.35)`], [.8, `rgba(${c},0)`]]); g.fillRect(0, 100 + top, W, H - 100 - top); header(); }
    const x = [66, 66, 84][k], y0 = [190, 440, 170][k], w = cut ? [700, 740, 960][k] : [930, 930, 1600][k], h = [700, 830, 560][k];
    part('mark', x, y0, 190, 130, () => { g.fillStyle = C.a; for (const dx of [0, 96]) { g.save(); g.translate(x + dx, y0); g.beginPath(); g.moveTo(26, 0); g.lineTo(78, 0); g.lineTo(58, 56); g.lineTo(76, 56); g.lineTo(76, 128); g.lineTo(0, 128); g.lineTo(0, 62); g.closePath(); g.fill(); g.restore(); } });
    part('quote', x, y0 + 160, w, h - 160, () => { const wd = (S.quote || '').trim().split(/\s+/); let cap = [62, 68, 66][k], L; for (; cap > 16; cap -= 2) { L = []; let cur = ''; for (const q of wd) { const t = cur ? cur + ' ' + q : q; if (cur && lw(t, cap) > w) { L.push(cur); cur = q; } else cur = t; } L.push(cur); if (L.length * cap * 1.62 <= h - 160 && L.every(t => lw(t, cap) <= w)) break; } L.forEach((t, i) => line(t, x, y0 + 160 + cap + i * cap * 1.62, cap, w, ink)); });
    const y = y0 + h + 40; tag(S.name, x, y, [30, 32, 32][k], 560, 'left', 'name'); part('sub', x, y + 88, 600, 40, () => line(S.sub, x + 4, y + 116, 24, 560, ink));
  } else if (K === 'num') {
    header(); const y = [790, 1090, 640][k], cap = [430, 480, 400][k], X = [540, 540, cut ? 700 : 960][k];
    const t = heads('number', [S.num], { x: X, y, cap, w: [900, 900, 1100][k], al: 'center', max: 1.2 }); tag(S.pre, X, t - 104, 28, 800, 'center');
    stand([800, 780, 1500][k], [300, 560, 90][k], [900, 1100, 960][k], [620, 680, 760][k], H - [100, 200, 20][k]);
    const two = !!(S.l1 && S.l2), hc = two ? [110, 120, 90][k] : [140, 150, 120][k], hy = y + hc + [70, 80, 60][k] + (two ? hc * 1.17 : 0); heads('headline', [S.l1, S.l2], { x: X, y: hy, cap: hc, w: [900, 900, 1100][k], al: 'center' }); part('sub', X - 450, hy + 30, 900, 50, () => line(S.sub, X, hy + 68, [30, 33, 30][k], 900, ink, 'center'));
  } else if (K === 'match') {
    const z = Math.max(1.25, (W / 2 + 60) / 470), Lh = 1920 * z; g.save(); g.translate(W / 2 + 26, H / 2); g.rotate(-Math.PI / 2 + .05); for (const [id, d] of [['tearblue', -34], ['tearpaper', 0]]) { g.save(); shadow(-8, 0, 10, 'rgba(5,18,50,.45)'); im(id, -Lh / 2, d, Lh, 480 * z); g.restore(); } g.restore();
    header(1); const X = W / 2, cy = [800, 1080, 640][k], d = [W * .255, W * .255, W * .26][k], s = [370, 380, 460][k], own = S.own === 'grant' ? IMG.grantw || G : G;
    heads('headline', [S.l1, S.l2], { x: X, y: [S.l2 ? 480 : 390, S.l2 ? 740 : 660, S.l2 ? 350 : 300][k], cap: S.l2 ? [160, 170, 128][k] : [200, 200, 180][k], w: [900, 900, 1300][k], al: 'center', wear: 'wearblue' });
    part('ourlogo', X - d - s / 2, cy - s * .42, s, s * .84, () => { shadow(0, 10, 16, 'rgba(4,14,40,.5)'); logo(own, X - d, cy, s, s * .84); }); part('opp', X + d - s / 2 + 14, cy - s * .42, s, s * .84, () => { shadow(0, 10, 16, 'rgba(20,44,90,.3)'); logo(O, X + d + 14, cy, s, s * .84); });
    const v = 54; part('vs', X - v, cy - v, v * 2, v * 2, () => { g.save(); shadow(0, 6, 12, 'rgba(4,14,40,.5)'); g.fillStyle = C.b; g.beginPath(); g.arc(X, cy, v, 0, 7); g.fill(); g.restore(); g.strokeStyle = C.a; g.lineWidth = 6; g.beginPath(); g.arc(X, cy, v, 0, 7); g.stroke(); line('vs', X, cy + 15, 30, 80, onB, 'center'); });
    tag(S.date, X, [1050, 1390, 860][k], 32, 800, 'center'); part('sub', X - 330, [1142, 1488, 952][k], 660, 44, () => { const t = S.sub; if (!t) return; const w = Math.min(620, lw(t, 25)); g.fillStyle = PAPER; g.fillRect(X - w / 2 - 20, [1142, 1488, 952][k], w + 40, 46); line(t, X, [1177, 1523, 987][k], 25, 620, VB, 'center'); });
  } else if (K === 'logo') {
    header(); const X = W / 2, two = !!(S.l1 && S.l2), y = [two ? 410 : 340, two ? 700 : 620, two ? 350 : 290][k]; heads('headline', [S.l1, S.l2], { x: X, y, cap: two ? [136, 146, 110][k] : [170, 180, 150][k], w: [920, 920, 1400][k], al: 'center' });
    const w = [860, 880, 900][k], h = [500, 600, 420][k], cy = y + 80 + h / 2; part('card', X - w / 2, cy - h / 2, w, h, () => { g.save(); g.translate(X, cy); g.rotate(-.02); g.save(); shadow(0, 16, 26, 'rgba(4,14,40,.5)'); g.fillStyle = PAPER; g.fillRect(-w / 2, -h / 2, w, h); g.restore(); tex('paper', -w / 2, -h / 2, w, h); g.strokeStyle = VB; g.lineWidth = 3; g.strokeRect(-w / 2 + 18, -h / 2 + 18, w - 36, h - 36); logo(IMG[S.big], 0, 0, w * .74, h * .66); g.restore(); });
    part('sub', X - 460, cy + h / 2 + 30, 920, 110, () => { line(S.sub, X, cy + h / 2 + 78, [34, 38, 32][k], 900, ink, 'center'); line(S.sub2, X, cy + h / 2 + 126, 25, 900, ink, 'center'); });
  }
  LG.forEach(l => l && part('logo' + l.i, l.x, l.y, l.w, l.h, () => g.drawImage(l.src, l.x, l.y, l.w, l.h)));
}
