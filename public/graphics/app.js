{
const $ = i => document.getElementById(i), el = (t, a = {}, ...c) => { const e = document.createElement(t); for (const [k, v] of Object.entries(a)) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : v === true ? e.setAttribute(k, '') : v !== false && v != null && e.setAttribute(k, v); e.append(...c.flat().filter(x => x != null && x !== false && x !== '')); return e; };
// Inside the Generals app the page around this one supplies sign-in, storage, schedule, opponents and players.
const HOST = (() => { try { return window.parent !== window ? window.parent.generalsGraphics || null : null; } catch (e) { return null; } })(), OPP = {}, BUILT = {};
const uid = () => 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), ls = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
if (HOST) {
  document.documentElement.dataset.theme = 'light'; for (const k in VENUS) delete VENUS[k]; // finished words stay out of the app: it uses the font on this device
  for (const [id, d] of Object.entries(LIB)) if (d.k === 'photos' || d.k === 'opponents') { BUILT[id] = d; delete LIB[id]; }
  for (const o of HOST.opponents) { LIB['o' + o.id] = { k: 'opponents', n: o.name, clean: 1 }; for (const id of ['beaverton', 'barlow', 'westview']) if (o.name.toLowerCase() === id) OPP[id] = 'o' + o.id; }
  for (const id in TPL) if (OPP[TPL[id].d.opp]) TPL[id].d.opp = OPP[TPL[id].d.opp];
}
const first = id => { const s = fresh(id); if (OPP[s.opp]) s.opp = OPP[s.opp]; return s; };
let S = first('gd'), past = [], future = [], last = '', view = 'all', open = '', db = null, assets = null, dl = null, saved = {}, ups = {}, drafts = ls.get('gm-drafts') || {}, home = true, BX = {}, CR = {}, csz = 'ig';
const kind = () => KIND[TPL[S.tpl].kind];
// older graphics kept one photo and one layout per template
const tidy = s => { const f = fresh(s.tpl); if (s.photo && typeof s.photo === 'object') { s.photo = s.photo[s.tpl]; s.pos = (s.pos || {})[s.tpl] || {}; } return { ...f, ...s, tpl: f.tpl, pos: { ig: {}, st: {}, ls: {}, ...s.pos } }; };
const toast = m => { $('toast').textContent = m; $('toast').hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').hidden = true, 4500); };

/* fonts: use the real one when it is installed here or its file was added on this device */
const fkey = c => c.f + '|' + c.st;
async function useReal(key, src, w) { const id = 'Real' + key.replace(/[^A-Za-z]/g, ''); try { const f = new FontFace(id, src); await f.load(); document.fonts.add(f); REAL[key] = { f: id, w }; return true; } catch (e) { return false; } }
const idb = () => new Promise((ok, no) => { const r = indexedDB.open('gm-fonts', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => ok(r.result); r.onerror = no; });
async function realFonts() {
  try { const d = await idb(), t = d.transaction('f').objectStore('f'), q = t.openCursor(), all = []; await new Promise(ok => { q.onsuccess = () => { const c = q.result; if (!c) return ok(); all.push([c.key, c.value]); c.continue(); }; q.onerror = ok; }); for (const [k, v] of all) await useReal(k, v); } catch (e) {}
  for (const [n, F] of Object.entries(FONTS)) for (const [st, o] of Object.entries(F.st)) if (!REAL[n + '|' + st]) for (const nm of o.names) if (await useReal(n + '|' + st, `local("${nm}")`)) break;
  if (home) { if (Object.keys(REAL).length) browse(); } else { form(); paint(); }
}
function addFont(c) { ask('.otf,.ttf,.woff,.woff2', async f => { const b = await f.arrayBuffer(), keys = c.f === 'Futura' || c.f === 'Avenir Next Condensed' ? [fkey(c)] : Object.keys(FONTS[c.f].st).map(s => c.f + '|' + s); let ok = false; for (const k of keys) ok = await useReal(k, b.slice(0)); if (!ok) return toast('That file could not be read as a font. Use the .otf or .ttf file.'); try { const d = await idb(), t = d.transaction('f', 'readwrite').objectStore('f'); keys.forEach(k => t.put(b, k)); toast(c.f + ' added on this device.'); } catch (e) { toast(c.f + ' added until you close this page.'); } form(); paint(); }); }
let asked; function ask(accept, fn) { asked = fn; $('file').accept = accept; $('file').value = ''; $('file').click(); }
$('file').onchange = e => e.target.files[0] && asked(e.target.files[0]);

/* state and history: each change is one undo step, except typing and dragging, which share a key */
let hk = null, ht = 0;
function change(fn, quiet, key) { fn(S); commit(key); if (!quiet) form(); paint(); }
function commit(key) { const j = JSON.stringify(S); if (j === last) return; const now = Date.now(); if (!(key && key === hk && now - ht < 1500)) { past.push(last); if (past.length > 100) past.shift(); } hk = key || null; ht = now; future = []; last = j; bar(); keep(); }
function keep() { drafts[S.id] = { at: Date.now(), state: last }; const o = Object.entries(drafts).sort((a, b) => b[1].at - a[1].at).slice(0, 12); drafts = Object.fromEntries(o); ls.set('gm-drafts', drafts); }
function step(a, b) { if (!a.length) return; b.push(last); last = a.pop(); S = JSON.parse(last); hk = null; bar(); keep(); form(); need().then(() => { paint(); if ($('ed').open) { epaint(); tools(); } }); }
for (const [u, r] of [['undo', 'redo'], ['eu', 'er2']]) { $(u).onclick = () => step(past, future); $(r).onclick = () => step(future, past); }
function bar() { for (const i of ['undo', 'eu']) $(i).disabled = !past.length; for (const i of ['redo', 'er2']) $(i).disabled = !future.length; }
$('reset').onclick = () => { change(s => { const n = { ...first(s.tpl), id: s.id }; Object.keys(s).forEach(k => delete s[k]); Object.assign(s, n); }); need().then(paint); toast('Back to the original template. Tap Undo to get yours back.'); };
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !/INPUT/.test(e.target.tagName)) { e.preventDefault(); $(e.shiftKey ? 'redo' : 'undo').click(); } });

/* pictures */
// sharper copies than the ones saved on the opponent
const sharp = id => { const k = Object.keys(OPP).find(k => OPP[k] === id); return k ? `img/${k}.webp` : ''; };
const url = id => ups[id] ? ups[id].url : HOST && /^o\d+$/.test(id) ? sharp(id) || '/api/opponent-logo?id=' + id.slice(1) : id.startsWith('u_') || (HOST && (BUILT[id] || id === 'park')) ? '' : `img/${id}.webp`;
const need = (s = S) => Promise.all([s.own, s.opp, s.big, s.photo, s.back, s.p2, s.p3, TPL[s.tpl].kind === 'match' && s.own === 'grant' && 'grantw', ...s.logos.map(l => l.id), ...(TPL[s.tpl].kind === 'list' ? Object.keys(LIB).filter(i => LIB[i].k === 'opponents' && s.rows.toLowerCase().includes(LIB[i].n.toLowerCase())) : [])].filter(i => i && LIB[i]).map(id => url(id) && loadImg(id, url(id))));
const base = ['paper', 'bluegrain', 'tearpaper', 'tearblue', 'teardark', 'wearpaper', 'wearblue', 'park', 'general'];
async function shrink(f, max) { const im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(f); }); let W = im.naturalWidth || 800, H = im.naturalHeight || 800; const r = Math.min(1, max / Math.max(W, H)); W = Math.round(W * r); H = Math.round(H * r); const c = cv(W, H), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, W, H);
  const a = g.getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = 0, y1 = 0, clear = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (a[(y * W + x) * 4 + 3] > 12) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } else clear++; }
  const cut = clear > W * H * .04, o = cut && x1 > x0 ? cv(x1 - x0 + 1, y1 - y0 + 1) : c; if (o !== c) o.getContext('2d').drawImage(c, -x0, -y0); const b = await new Promise(ok => o.toBlob(ok, cut ? 'image/png' : 'image/jpeg', .9)); return { b, cut }; }
function reg(id, d) { ups[id] = { ...d, url: d.url || '/_blob/' + d.asset }; if (d.kind === 'texture') { loadImg(id, ups[id].url).then(() => home ? browse() : paint()); return; } LIB[id] = { ...(BUILT[id] || {}), k: d.kind, n: d.name, cut: d.cut ? 1 : 0, mine: 1 }; }
async function upload(kind, done) { ask('image/*', async f => { toast('Adding ' + f.name + '…'); try {
  const { b, cut } = await shrink(f, kind === 'photos' ? 2000 : 1000), id = 'u_' + Date.now().toString(36), d = { kind, name: f.name.replace(/\.\w+$/, '').slice(0, 60), cut, at: Date.now() }; let kept = false;
  if (assets && db) try { d.asset = (await assets.upload(b)).id; await db.doc('uploads/' + id).set(d); kept = true; } catch (e) {}
  reg(id, { ...d, url: URL.createObjectURL(b) }); await loadImg(id, url(id)); toast(kept ? 'Saved to your library.' : 'Added for now. It could not be saved to your library.'); done(id);
} catch (e) { toast('That picture could not be opened. Try a JPG or PNG.'); } }); }

/* library window */
const TITLES = { photos: 'Photos', opponents: 'Opponent logos', marks: 'Sponsor and conference logos', generals: 'Generals logos' };
function library(kinds, pick, none, nn = 'No logo') {
  const draw = () => { $('libh').textContent = kinds.length > 1 ? 'Logos' : TITLES[kinds[0]]; $('libg').replaceChildren(...[none && el('div', {}, el('button', { class: 't', onclick: () => { $('lib').close(); pick(''); } }, el('span', {}, nn))), ...Object.entries(LIB).filter(([, d]) => kinds.includes(d.k)).sort((a, b) => kinds.indexOf(a[1].k) - kinds.indexOf(b[1].k) || !!b[1].mine - !!a[1].mine).map(([id, d]) => el('div', { class: d.k === 'photos' ? 'ph' : '' }, el('button', { class: 't', onclick: async () => { $('lib').close(); await loadImg(id, url(id)); pick(id); } }, el('img', { src: url(id), alt: '', loading: 'lazy', class: d.cut ? 'c' : '' }), el('span', {}, d.n)), d.mine && el('button', { class: 'ln', onclick: async e => { if (e.target.dataset.s !== '1') { e.target.dataset.s = '1'; e.target.textContent = 'Tap again to remove'; return; } const u = ups[id]; delete LIB[id]; draw(); try { await db.doc('uploads/' + id).delete(); if (u.asset) await assets.delete(u.asset); } catch (x) {} } }, 'Remove')))].filter(Boolean)); };
  $('libup').onclick = () => upload(kinds[0], id => { $('lib').close(); pick(id); }); draw(); $('lib').showModal();
}
document.querySelectorAll('[data-x]').forEach(b => b.onclick = () => b.closest('dialog').close());

/* form */
const seg = (lab, val, opts, fn) => el('div', {}, lab && el('span', { class: 'lb' }, lab), el('div', { class: 'seg', role: 'group', 'aria-label': lab || 'Template' }, opts.map(([v, n]) => el('button', { 'aria-pressed': String(v === val), onclick: () => fn(v) }, n))));
const text = id => { const [lab, half, max, rows] = F[id]; return el('div', { class: half ? 'h' : '' }, el('label', { for: id }, lab), (() => { const i = el(rows ? 'textarea' : 'input', { class: 'f', id, rows, maxlength: max || null, inputmode: id === 'us' || id === 'them' ? 'numeric' : null, autocomplete: 'off', list: HOST && /^(name|nm\d)$/.test(id) ? 'pl' : null, oninput: e => { change(s => s[id] = e.target.value, true, id); if (id === 'rows') need().then(paint); } }); i.value = S[id]; return i; })(), id === 'rows' && el('p', { class: 'note' }, 'One row per line. Put | between the parts. Name a saved opponent and its logo shows up.')); };
const sel = (id, lab, val, opts, fn, wide) => el('div', { class: wide ? '' : 'h' }, el('label', { for: id }, lab), (() => { const s = el('select', { class: 'f', id, onchange: e => fn(e.target.value) }, opts.map(o => Array.isArray(o) ? el('option', { value: o[0] }, o[1]) : el('option', { value: o }, o))); s.value = val; return s; })());
const pickBtn = (lab, id, fn) => el('div', {}, el('span', { class: 'lb' }, lab), el('button', { class: 'pick', 'aria-label': lab + ', change', onclick: fn }, id && LIB[id] ? el('img', { class: 'th', src: url(id), alt: '' }) : el('span', { class: 'th' }), el('span', {}, id && LIB[id] ? LIB[id].n : 'None')));
const tick = (lab, on, fn) => el('label', { class: 'ck h' }, (() => { const i = el('input', { type: 'checkbox', onchange: e => fn(e.target.checked) }); i.checked = on; return i; })(), lab);
const SW = ['#1558a2', '#38bdf0', '#0b2c5f', '#fbf7ef', '#a6a8ab', '#111111'], SN = ['Varsity blue', 'Sky blue', 'Navy', 'Off-white', 'Grey', 'Black'];
const color = (id, lab, k) => el('div', {}, el('label', { for: id }, lab), el('div', { class: 'co' }, SW.map((c, i) => el('button', { style: 'background:' + c, 'aria-label': lab + ' ' + SN[i], title: SN[i], 'aria-pressed': String(S.col[k] === c), onclick: () => change(s => s.col[k] = c) })), (() => { const i = el('input', { type: 'color', id, oninput: e => change(s => s.col[k] = e.target.value, true, k) }); i.value = S.col[k]; return i; })()));
const sample = (f, st, n) => { const c = face({ f, st }), m = /^(.*?) (?:condensed )?[\d.]+px (.*)$/.exec(c.css(21)); return el('span', { style: `font-family:${m[2]};font-weight:${m[1]};font-stretch:${FONTS[f].st[c.st].c && !c.real ? '75%' : 'normal'};${c.t && !c.real ? `-webkit-text-stroke:${(c.t / 14).toFixed(1)}px currentColor;` : ''}` }, n); };
function font(k, lab) {
  const c = S[k], F = FONTS[c.f], isO = open === k, r = face(c);
  return [el('div', {}, el('span', { class: 'lb' }, lab), el('button', { class: 'drop', id: 'd' + k, 'aria-expanded': String(isO), onclick: () => { open = isO ? '' : k; form(); $('d' + k).focus(); } }, sample(c.f, r.st, c.f)),
    isO && el('ul', { class: 'fl', role: 'listbox', 'aria-label': lab }, Object.keys(FONTS).map(f => el('li', {}, el('button', { role: 'option', 'aria-selected': String(f === c.f), onclick: () => change(s => { const was = s[k].f; s[k].f = f; if (f === 'Futura' && was !== f) s[k].st = 'Condensed Extra Bold'; else if (!FONTS[f].st[s[k].st]) s[k].st = 'Bold'; }) }, sample(f, FONTS[f].st[c.st] ? c.st : Object.keys(FONTS[f].st)[0], f))))),
    el('p', { class: 'note' }, r.real ? 'Using the real font.' : c.f === 'Venus Rising' ? 'Game, Day and Final use the real font. Other words use a look-alike.' : c.f === 'College Block' ? '' : 'Showing a look-alike on this device.', c.f === 'Krinkes Decor' ? ' Your Krinkes file is for personal use, so get the license before posting.' : ''),
    !r.real && c.f !== 'College Block' && el('button', { class: 'ln', onclick: () => addFont(c) }, 'Add my ' + c.f + ' file')),
  sel('st' + k, 'Style', r.st, Object.keys(F.st), v => change(s => s[k].st = v)), el('div', { class: 'h' }, tick('Italic', c.i, v => change(s => s[k].i = v)), tick('Condensed', c.c, v => change(s => s[k].c = v)))];
}
const setBg = (s, b) => { if (s.bg !== b) { s.bg = b; [s.col.h, s.col.o] = [s.col.o, s.col.h]; } };
const sec = (t, ...c) => [t && el('h2', {}, t), el('div', { class: 'g' }, c.flat())];
const clearPos = (s, id) => Object.values(s.pos).forEach(p => delete p[id]);
const SLOT = { photo: 'Main photo', back: 'Background photo', p2: 'Photo 2', p3: 'Photo 3' };
function pickPhoto(slot) { library(['photos'], id => { change(s => { s[slot] = id; delete s.cut[slot]; clearPos(s, slot); if (id && !LIB[id].cut && TPL[s.tpl].kind !== 'multi') { if (slot === 'photo') s.back = ''; } if (slot === 'back' && id && s.photo && !LIB[s.photo].cut && TPL[s.tpl].kind !== 'multi') s.photo = ''; }); need().then(paint); }, true, 'No photo'); }
function form() {
  const K = kind(), y = $('form').scrollTop, a = document.activeElement, foc = a && a.id, cur = a && a.selectionStart, multi = K.main === 3; CR = {};
  const mainFull = S.photo && LIB[S.photo] && !LIB[S.photo].cut && !multi;
  $('tn').textContent = TPL[S.tpl].n;
  $('form').replaceChildren(...[
    sec('Content', K.opp && gamePick(), fillRows(), K.opp && pickBtn(K.opp === 2 ? 'Opponent (optional)' : 'Opponent', S.opp, () => library(['opponents'], id => change(s => s.opp = id), K.opp === 2)), K.big && pickBtn('Featured logo', S.big, () => library(['marks', 'opponents', 'generals'], id => change(s => s.big = id))), ...K.f.split(' ').map(text),
      K.site && seg('Where', S.site, [['Home', 'Home'], ['Away', 'Away']], v => change(s => { s.site = v; if (!s.back) setBg(s, v === 'Home' ? 'paper' : 'blue'); })), K.al && seg('Text position', S.al, [['Left', 'Left'], ['Center', 'Center']], v => change(s => s.al = v))),
    K.main && sec(multi ? 'Player photos' : 'Main photo', ...(multi ? ['photo', 'p2', 'p3'] : ['photo']).flatMap((s, i) => [pickBtn(multi ? 'Photo ' + (i + 1) : 'Photo', S[s], () => pickPhoto(s)), crop(s)]), seg('Photo style', S.bw ? 'b' : 'c', [['c', 'Color'], ['b', 'Black and white']], v => change(s => s.bw = v === 'b'))),
    sec('Background', mainFull ? el('p', { class: 'note' }, 'Your main photo fills the background. Pick a cutout as the main photo to set a separate background.') : null, seg('Background', S.back ? 'photo' : mainFull ? '' : S.bg, [['paper', 'Off-white'], ['blue', 'Blue'], ['photo', 'Photo']], v => { if (v === 'photo') return pickPhoto('back'); change(s => { s.back = ''; if (s.photo && !LIB[s.photo].cut && !multi) s.photo = ''; setBg(s, v); }); }),
      S.back && [pickBtn('Background photo', S.back, () => pickPhoto('back')), crop('back'), seg('Background style', S.bgbw ? 'b' : 'c', [['c', 'Color'], ['b', 'Black and white']], v => change(s => s.bgbw = v === 'b'))]),
    sec('Fonts', font('hl', 'Headline font'), font('dt', 'Details font')),
    ...S.logos.map((l, i) => sec('Logo ' + (i + 1), pickBtn('Logo', l.id, () => library(['marks', 'generals', 'opponents'], id => change(s => s.logos[i].id = id), true)), sel('sp' + i, 'Where', l.spot, ['Top right', 'Bottom left', 'Bottom center', 'Bottom right'], v => change(s => { s.logos[i].spot = v; clearPos(s, 'logo' + i); })), sel('sz' + i, 'Size', l.size, ['Small', 'Medium', 'Large'], v => change(s => s.logos[i].size = v)), sel('ti' + i, 'Color', l.tint, ['Auto', 'Original', 'White'], v => change(s => s.logos[i].tint = v)))),
    sec('Colors', color('ch', 'Headline color', 'h'), color('co', 'Headline outline', 'o'), color('cb', 'Banner color', 'b'), color('ca', 'Accent color', 'a'), tick('Worn texture', S.worn, v => change(s => s.worn = v)), pickBtn('Our logo', S.own, () => library(['generals'], id => change(s => s.own = id))))
  ].flat().filter(Boolean)); $('form').scrollTop = y; if (foc && $(foc) && document.activeElement !== $(foc)) { $(foc).focus({ preventScroll: true }); if (cur != null) try { $(foc).setSelectionRange(cur, cur); } catch (e) {} }
}

/* crop boxes, right under each photo picker */
let cropN = 0;
function crop(slot) {
  const id = S[slot]; if (!id || !LIB[id]) return null; const cutout = LIB[id].cut, key = () => 'c' + slot + cropN, c = el('canvas', { class: 'cr', role: 'img', 'aria-label': SLOT[slot] + ' crop' }), g = c.getContext('2d'); let fr, dn = null; const pt = new Map();
  const xy = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  const zoom = el('input', { type: 'range', id: 'z' + slot, min: cutout ? 40 : 100, max: cutout ? 200 : 300, 'aria-label': 'Zoom' }), done = () => { pt.clear(); dn = null; cropN++; };
  zoom.addEventListener('change', () => cropN++);
  const pos = k => S.pos[k][slot] || (S.pos[k][slot] = { x: 0, y: 0, s: 1 }), clamp = p => { const q = coverAt(fr.P.w, fr.P.h, fr.w, fr.h, fr.ax, fr.ay, p); p.x = q.px; p.y = q.py; };
  const size = (w, h) => { const r = Math.min(($('form').clientWidth - 38) / w, 300 / h), d = Math.min(2, devicePixelRatio || 1); c.style.width = w * r + 'px'; c.style.height = h * r + 'px'; const W = Math.round(w * r * d), H = Math.round(h * r * d); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } return W / w; };
  if (cutout) {
    CR[slot] = () => { const o = IMG[id]; if (!o || !o.im) return; const s = size(o.w, o.h), W = c.width, H = c.height, d = S.cut[slot] || [0, 0, 1, 1], q = [d[0] * W, d[1] * H, d[2] * W, d[3] * H], n = 12; g.clearRect(0, 0, W, H); g.fillStyle = '#c9d3e2'; g.fillRect(0, 0, W, H); g.globalAlpha = .28; g.drawImage(S.bw ? gray(id) : o.im, 0, 0, W, H); g.globalAlpha = 1; g.save(); g.beginPath(); g.rect(...q); g.clip(); g.fillStyle = '#eef2f8'; g.fillRect(0, 0, W, H); g.drawImage(S.bw ? gray(id) : o.im, 0, 0, W, H); g.restore(); g.strokeStyle = '#1558a2'; g.lineWidth = Math.max(2, W / 160); g.strokeRect(...q); g.fillStyle = '#1558a2'; const t = Math.max(12, W / 24); for (const [x, y] of [[0, 0], [.5, 0], [1, 0], [0, .5], [1, .5], [0, 1], [.5, 1], [1, 1]]) { const px = Math.min(W - t / 2, Math.max(t / 2, q[0] + q[2] * x)), py = Math.min(H - t / 2, Math.max(t / 2, q[1] + q[3] * y)); g.fillRect(px - t / 2, py - t / 2, t, t); } zoom.value = (S.pos.ig[slot] || {}).s * 100 || 100; };
    c.onpointerdown = e => { c.setPointerCapture(e.pointerId); const [x, y] = xy(e), d = S.cut[slot] || [0, 0, 1, 1], r = c.getBoundingClientRect(), nx = 30 / r.width, ny = 30 / r.height, L = Math.abs(x - d[0]), R = Math.abs(x - d[0] - d[2]), T = Math.abs(y - d[1]), B = Math.abs(y - d[1] - d[3]); dn = { x, y, d: [...d], l: L < nx && L <= R, r: R < nx && R < L, t: T < ny && T <= B, b: B < ny && B < T }; };
    c.onpointermove = e => { if (!dn) return; const [x, y] = xy(e), mx = x - dn.x, my = y - dn.y; let [a, b, w, h] = dn.d, r = a + w, t = b + h; const mv = !(dn.l || dn.r || dn.t || dn.b), k = (v, lo, hi) => Math.min(hi, Math.max(lo, v)); if (mv) { a = k(a + mx, 0, 1 - w); b = k(b + my, 0, 1 - h); } else { if (dn.l) a = k(a + mx, 0, r - .12); if (dn.r) r = k(r + mx, a + .12, 1); if (dn.t) b = k(b + my, 0, t - .12); if (dn.b) t = k(t + my, b + .12, 1); w = r - a; h = t - b; } change(s => s.cut[slot] = [a, b, w, h], true, key()); };
    zoom.oninput = e => change(() => ['ig', 'st', 'ls'].forEach(k => pos(k).s = e.target.value / 100), true, key());
  } else {
    CR[slot] = () => { const b = (BX[csz] || []).find(b => b.id === slot && b.bg), P = pic(S, slot); if (!b || !P) return; fr = { ...b, P }; const s = size(b.w, b.h); g.setTransform(s, 0, 0, s, 0, 0); const q = coverAt(P.w, P.h, b.w, b.h, b.ax, b.ay, S.pos[csz][slot]); g.drawImage(P.src, q.x, q.y, q.w, q.h); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.5 / s; for (const t of [1 / 3, 2 / 3]) { g.beginPath(); g.moveTo(b.w * t, 0); g.lineTo(b.w * t, b.h); g.moveTo(0, b.h * t); g.lineTo(b.w, b.h * t); g.stroke(); } zoom.value = ((S.pos[csz][slot] || {}).s || 1) * 100; };
    const hold = () => { const p = pos(csz), v = [...pt.values()]; dn = { x: p.x, y: p.y, s: p.s || 1, a: v[0], d: v[1] && Math.hypot(v[1][0] - v[0][0], v[1][1] - v[0][1]) }; };
    c.onpointerdown = e => { if (!fr) return; c.setPointerCapture(e.pointerId); pt.set(e.pointerId, xy(e)); hold(); };
    c.onpointermove = e => { if (!dn || !pt.has(e.pointerId)) return; pt.set(e.pointerId, xy(e)); const v = [...pt.values()]; change(() => { const p = pos(csz); if (v[1] && dn.d) p.s = Math.min(3, Math.max(1, dn.s * Math.hypot(v[1][0] - v[0][0], v[1][1] - v[0][1]) / dn.d)); else { p.x = dn.x + (v[0][0] - dn.a[0]) * fr.w; p.y = dn.y + (v[0][1] - dn.a[1]) * fr.h; } clamp(p); }, true, key()); };
    zoom.oninput = e => fr && change(() => { const p = pos(csz), z = e.target.value / 100, r = z / (p.s || 1), cx = (fr.w - coverAt(fr.P.w, fr.P.h, fr.w, fr.h, fr.ax, fr.ay, p).x * 2) / 2; const q = coverAt(fr.P.w, fr.P.h, fr.w, fr.h, fr.ax, fr.ay, p), fx = (fr.w / 2 - q.x) / q.w, fy = (fr.h / 2 - q.y) / q.h, nw = q.w * r, nh = q.h * r; p.s = z; p.x = fr.w / 2 - fx * nw - (fr.w - nw) * fr.ax; p.y = fr.h / 2 - fy * nh - (fr.h - nh) * fr.ay; clamp(p); }, true, key());
  }
  c.onpointerup = c.onpointercancel = e => { if (cutout || pt.size < 2) done(); else { pt.delete(e.pointerId); const p = pos(csz), v = [...pt.values()]; dn = { x: p.x, y: p.y, s: p.s, a: v[0] }; } };
  return el('div', { class: 'cb' }, !cutout && seg('', csz, Object.entries(SIZES).map(([k, z]) => [k, z.n]), v => { csz = v; form(); paint(); }), el('div', { class: 'cw' }, c), el('label', { class: 'zl' }, cutout ? 'Size' : 'Zoom', zoom),
    el('p', { class: 'note' }, cutout ? 'Drag an edge to crop. This trims the photo on every size.' : 'Drag the photo to move it.'),
    el('div', { class: 'rw' }, el('button', { class: 'b', onclick: () => change(s => { if (cutout) { delete s.cut[slot]; clearPos(s, slot); } else delete s.pos[csz][slot]; }) }, 'Reset crop'), !cutout && el('button', { class: 'b', onclick: () => { const p = S.pos[csz][slot]; if (!p || !fr) return toast('Crop this size first.'); change(s => { for (const k of ['ig', 'st', 'ls']) if (k !== csz) { const b = (BX2(k)).find(b => b.id === slot && b.bg); if (!b) continue; const f = coverAt(fr.P.w, fr.P.h, fr.w, fr.h, fr.ax, fr.ay, p), fx = (fr.w / 2 - f.x) / f.w, fy = (fr.h / 2 - f.y) / f.h, n = coverAt(fr.P.w, fr.P.h, b.w, b.h, b.ax, b.ay, { s: p.s }), q = { s: p.s, x: b.w / 2 - fx * n.w - (b.w - n.w) * b.ax, y: b.h / 2 - fy * n.h - (b.h - n.h) * b.ay }, m = coverAt(fr.P.w, fr.P.h, b.w, b.h, b.ax, b.ay, q); s.pos[k][slot] = { s: q.s, x: m.px, y: m.py }; } }); toast('Same crop on all three sizes.'); } }, 'Use on all sizes')));
}
const BX2 = k => { const b = [], z = SIZES[k]; draw(cv(z.w * .05, z.h * .05).getContext('2d'), S, k, .05, b); return b; };

/* previews */
const PV = {}; for (const [k, z] of Object.entries(SIZES)) { const c = el('canvas', { role: 'img', 'aria-label': z.n + ' preview' }); c.onclick = () => edit(k); PV[k] = { c, f: el('figure', {}, c, el('div', { class: 'r' }, el('button', { class: 'b', onclick: () => edit(k) }, 'Edit'), el('button', { class: 'b', onclick: () => save([k]) }, 'Download'))) }; $('pv').append(PV[k].f); }
const sizes = () => { $('sz').replaceChildren(...[['all', 'Show all', ''], ...Object.entries(SIZES).map(([k, z]) => [k, z.n, ` ${z.w} × ${z.h}`])].map(([k, n, d]) => el('button', { class: 'b', 'aria-pressed': String(view === k), onclick: () => { view = k; sizes(); fit(); paint(); } }, n, el('small', {}, d)))); };
function fit() { const small = innerWidth <= 860, r = $('pv').getBoundingClientRect(), on = Object.keys(SIZES).filter(k => view === 'all' || view === k), aw = r.width - 44 - 22 * (on.length - 1), ah = small ? Math.min(innerHeight * .36, 330) : r.height - 108; let h = ah; if (!small || on.length === 1) h = Math.min(ah, aw / on.reduce((t, k) => t + SIZES[k].w / SIZES[k].h, 0)); for (const k in SIZES) { const z = SIZES[k], f = PV[k].f; f.hidden = !on.includes(k); const w = Math.max(60, h * z.w / z.h); f.style.width = w + 'px'; PV[k].c.style.aspectRatio = z.w + '/' + z.h; PV[k].cw = Math.min(z.w, Math.round(w * Math.min(2, devicePixelRatio || 1))); } }
let q = 0, ready = false; function paint() { if (q || !ready || home) return; q = requestAnimationFrame(() => { q = 0; for (const k in SIZES) if (!PV[k].f.hidden) { const z = SIZES[k], c = PV[k].c, s = PV[k].cw / z.w; if (c.width !== PV[k].cw) { c.width = PV[k].cw; c.height = Math.round(z.h * s); } draw(c.getContext('2d'), S, k, s, BX[k] = []); } else if (k === csz && Object.keys(CR).length) BX[k] = BX2(k); Object.values(CR).forEach(f => f()); if ($('ed').open) epaint(); }); }
new ResizeObserver(() => { if (!home) { fit(); paint(); if ($('ed').open) esize(); } }).observe(document.body);

/* move and resize */
let ek, es, boxes = [], dragN = 0; const NAME = { headline: 'Headline', banner: 'Banner', photo: 'Main photo', back: 'Background', p2: 'Photo 2', p3: 'Photo 3', faceoff: 'Logos and score', opp: 'Opponent logo', ourlogo: 'Grant logo', vs: 'VS', name: 'Name', sub: 'Details', stats: 'Stats', number: 'Big number', quote: 'Quote', mark: 'Quote mark', list: 'Rows', card: 'Logo card', nm1: 'Name 1', nm2: 'Name 2', nm3: 'Name 3', logo0: 'Logo 1', logo1: 'Logo 2', logo2: 'Logo 3' };
const P = () => S.pos[ek][es] || (S.pos[ek][es] = { x: 0, y: 0, s: 1 });
function edit(k) { ek = k; es = 'headline'; $('et').textContent = SIZES[k].n; $('ed').showModal(); esize(); epaint(); tools(); }
function esize() { const z = SIZES[ek], r = $('eb').getBoundingClientRect(), s = Math.min((r.width - 24) / z.w, (r.height - 24) / z.h), c = $('ec'); c.style.width = z.w * s + 'px'; c.style.height = z.h * s + 'px'; const d = Math.min(1, s * Math.min(2, devicePixelRatio || 1)); c.width = Math.round(z.w * d); c.height = Math.round(z.h * d); epaint(); }
function epaint() { if (!ready) return; const c = $('ec'), g = c.getContext('2d'), s = c.width / SIZES[ek].w; boxes = []; draw(g, S, ek, s, boxes); const b = boxes.find(b => b.id === es); if (b) { g.setTransform(s, 0, 0, s, 0, 0); g.strokeStyle = '#38bdf0'; g.lineWidth = 3 / s; g.setLineDash([12 / s, 8 / s]); g.strokeRect(Math.max(b.x, 4), Math.max(b.y, 4), Math.min(b.w, SIZES[ek].w - Math.max(b.x, 4) - 4), b.h); g.setLineDash([]); } }
function tools() { const ids = boxes.map(b => b.id); if (!ids.includes(es)) es = ids[0]; const p = S.pos[ek][es] || {}; $('ep').replaceChildren(...ids.map(i => el('option', { value: i }, NAME[i]))); $('ep').value = es; const full = boxes.find(b => b.id === es && b.bg); $('es').min = full ? 100 : 30; $('es').value = (p.s || 1) * 100; $('eo').textContent = p.off ? 'Show' : 'Hide'; $('eo').disabled = !!full; }
$('ep').onchange = e => { es = e.target.value; tools(); epaint(); }; $('es').oninput = e => change(() => P().s = e.target.value / 100, true, 'es' + es);
$('eo').onclick = () => { change(() => { const p = P(); p.off = !p.off; }, true); tools(); }; $('e1').onclick = () => { change(s => { delete s.pos[ek][es]; }, true); tools(); }; $('er').onclick = () => { change(s => { s.pos[ek] = {}; }, true); tools(); };
const pts = new Map(); let grab; const at = e => { const r = $('ec').getBoundingClientRect(), s = SIZES[ek].w / r.width; return [(e.clientX - r.left) * s, (e.clientY - r.top) * s]; };
$('ec').onpointerdown = e => { $('ec').setPointerCapture(e.pointerId); pts.set(e.pointerId, at(e)); if (pts.size === 1) { const [x, y] = at(e), off = id => (S.pos[ek][id] || {}).off, h = [...boxes].filter(b => !off(b.id) && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h).sort((a, b) => !!a.bg - !!b.bg ||  a.w * a.h - b.w * b.h)[0]; const cur = boxes.find(b => b.id === es); if (h && !(cur && !cur.bg && !off(es) && x >= cur.x && x <= cur.x + cur.w && y >= cur.y && y <= cur.y + cur.h)) es = h.id; tools(); epaint(); } const p = P(), v = [...pts.values()]; dragN++; grab = { x: p.x, y: p.y, s: p.s, a: v[0], d: v[1] && Math.hypot(v[1][0] - v[0][0], v[1][1] - v[0][1]) }; };
$('ec').onpointermove = e => { if (!pts.has(e.pointerId) || !grab) return; pts.set(e.pointerId, at(e)); const v = [...pts.values()]; change(() => { const p = P(); if (v[1] && grab.d) p.s = Math.min(3, Math.max(.3, grab.s * Math.hypot(v[1][0] - v[0][0], v[1][1] - v[0][1]) / grab.d)); else { p.x = Math.round(grab.x + v[0][0] - grab.a[0]); p.y = Math.round(grab.y + v[0][1] - grab.a[1]); } }, true, 'drag' + dragN); if (v[1]) $('es').value = P().s * 100; };
$('ec').onpointerup = $('ec').onpointercancel = e => { pts.delete(e.pointerId); if (pts.size) { const p = P(); grab = { x: p.x, y: p.y, s: p.s, a: [...pts.values()][0] }; } else { grab = null; } };
$('ed').addEventListener('keydown', e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d || /INPUT|SELECT/.test(e.target.tagName)) return; e.preventDefault(); const m = e.shiftKey ? 20 : 4; change(() => { const p = P(); p.x += d[0] * m; p.y += d[1] * m; }, true, 'nudge'); });

/* save and download */
async function png(k) { await need(); await document.fonts.ready; const z = SIZES[k], c = cv(z.w, z.h); draw(c.getContext('2d'), S, k, 1); return new Promise(ok => c.toBlob(ok, 'image/png')); }
const fname = k => ['Generals', TPL[S.tpl].n, kind().opp && LIB[S.opp] && LIB[S.opp].n, SIZES[k].n].filter(Boolean).join(' ').replace(/[^\w -]/g, '') + '.png';
async function output(keys) {
  toast('Making your graphic…'); const files = []; for (const k of keys) { const b = await png(k); if (!b) return toast('That graphic could not be made. Try again.'); files.push(new File([b], fname(k), { type: 'image/png' })); } $('toast').hidden = true;
  const ch = el('select', { class: 'f', id: 'chat' }, HOST.channels.map(c => el('option', { value: c.id }, c.name))), act = (b, fn) => async () => { b.disabled = true; try { const m = await fn(); if (m) toast(m); } catch (e) { if (e && e.name !== 'AbortError') toast(e.message || 'That did not work. Try again.'); } b.disabled = false; };
  const sv = el('button', { class: 'b go' }, HOST.phone ? 'Save or share' : 'Download'), po = el('button', { class: 'b' }, 'Post to chat'); sv.onclick = act(sv, () => HOST.save(files)); po.onclick = act(po, () => HOST.post(ch.value, files));
  $('outi').replaceChildren(...files.map(f => el('img', { src: URL.createObjectURL(f), alt: f.name }))); $('outb').replaceChildren(sv, HOST.channels.length ? el('div', { class: 'pc' }, el('label', { for: 'chat' }, 'Team chat'), ch, po) : ''); $('out').showModal();
}
async function save(keys) { if (HOST) return output(keys); for (const k of keys) { const b = await png(k); if (!b) return toast('That graphic could not be made. Try again.'); if (dl) try { await dl.save({ filename: fname(k), data: b }); continue; } catch (e) { if (e && e.code === 'declined') return; if (e && e.code === 'rate_limited') return toast('One moment, then tap Download again.'); } $('bigi').src = URL.createObjectURL(b); $('big').showModal(); return; } toast(keys.length > 1 ? 'All three sizes are ready.' : 'Your graphic is ready.'); }
$('dlall').onclick = () => save(Object.keys(SIZES));
$('save').onclick = async () => { const d = { name: title(S), tpl: S.tpl, at: Date.now(), state: JSON.stringify(S) }; if (!db) return toast('Kept on this device only. Open this page in Claude while signed in to save it.'); try { await db.doc('graphics/' + S.id).set(d); saved[S.id] = d; delete drafts[S.id]; ls.set('gm-drafts', drafts); toast('Saved. Find it at the top of Templates.'); } catch (e) { toast('That did not save. Check your connection and try again.'); } };
const title = s => TPL[s.tpl].n + (KIND[TPL[s.tpl].kind].opp && LIB[s.opp] ? ', ' + LIB[s.opp].n : s.name && s.name !== 'Player Name' ? ', ' + s.name : '');
const parse = j => { try { return tidy(JSON.parse(j)); } catch (e) { return null; } };

/* home: browse templates and reopen graphics */
let loaded = false, cat = -1, find = '', small = [], drawing = false;
const seen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { seen.unobserve(e.target); small.push(e.target); pump(); } }), { rootMargin: '300px' });
async function pump() { if (drawing || !ready) return; drawing = true; while (small.length) { const c = small.shift(); if (!c.isConnected || !home) continue; await need(c.s); draw(c.getContext('2d'), c.s, 'ig', c.width / 1080); c.classList.add('on'); await new Promise(r => requestAnimationFrame(r)); } drawing = false; }
const thumb = s => { const c = el('canvas', { width: 432, height: 540, 'aria-hidden': 'true' }); c.s = s; seen.observe(c); return c; };
// a template opens the way it was last saved, so fonts, logos and photos carry over
const starter = id => { const l = Object.values(saved).filter(d => (d.tpl || '') === id).sort((a, b) => b.at - a.at)[0], s = l && parse(l.state); return s || first(id); };
function start(s) { S = s; if (!S.id) S.id = uid(); past = []; future = []; hk = null; last = JSON.stringify(S); open = ''; csz = 'ig'; ls.set('gm-open', S.id); bar(); go('make'); }
function go(v) { if (HOST) { home = v !== 'make'; HOST.view(home ? 'home' : 'make'); route(home); } else if (location.hash === '#' + v) route(); else location.hash = v; }
if (HOST) { HOST.back = () => go('home'); $('exit').hidden = false; $('exit').onclick = () => HOST.close(); }
// schedule: fill the opponent, date and home or away from a game
const place = g => g.away ? 'At ' + g.name : !g.location || g.location === 'Home' ? 'At Grant' : g.location.split('·')[0].trim();
function setGame(s, g) { const K = TPL[s.tpl].kind; s.game = g.id; s.opp = g.opp && LIB['o' + g.opp] ? 'o' + g.opp : ''; if (K === 'gd' || K === 'match') s.date = g.text + (g.time ? ' / ' + g.time : ''); if (K === 'gd') { s.site = g.away ? 'Away' : 'Home'; if (!s.back) setBg(s, g.away ? 'blue' : 'paper'); } if (s.tpl === 'match') s.sub = place(g); }
const row = (g, day) => (day ? g.text.split(',')[0] : g.short) + ' | ' + (g.away ? 'at ' : 'vs ') + g.name + ' | ' + (g.time || '');
function begin(id, s) { if (HOST) { const up = HOST.games.filter(g => g.date >= HOST.today), was = HOST.games.filter(g => g.date <= HOST.today); if (id === 'gd' || id === 'match') { if (up[0]) setGame(s, up[0]); } if ((id === 'fs' || id === 'fswin' || id === 'upd') && was.length) setGame(s, was[was.length - 1]); } start(s); }
const gamePick = () => HOST && HOST.games.length ? sel('game', 'Game from the schedule', String(S.game || ''), [['', 'Pick a game'], ...HOST.games.map(g => [String(g.id), g.short + ' ' + (g.away ? '@ ' : 'vs ') + g.name])], v => { const g = HOST.games.find(g => String(g.id) === v); if (g) { change(s => setGame(s, g)); need().then(paint); } }, 1) : null;
const fillRows = () => HOST && (S.tpl === 'week' || S.tpl === 'sched') ? el('button', { class: 'b', onclick: () => { const up = HOST.games.filter(g => g.date >= HOST.today && g.name !== 'TBD'); if (!up.length) return toast('No games coming up on the schedule.'); const end = new Date(new Date(up[0].date + 'T12:00').getTime() + 6.5 * 864e5).toISOString().slice(0, 10); change(s => { s.rows = (s.tpl === 'week' ? up.filter(g => g.date <= end) : up.slice(0, 14)).map(g => row(g, s.tpl === 'week')).join('\n'); }); need().then(paint); } }, 'Fill from the schedule') : null;
// first time in the app: bring in the photos the templates were designed with
const PACK = 17, lacks = () => HOST && Object.keys(BUILT).filter(i => BUILT[i].k === 'photos' && !ups[i]).length > PACK / 2;
function addPack() { ask('.json,application/json', async f => { try { const l = JSON.parse(await f.text()); if (!Array.isArray(l) || !l.length || !db || !assets) throw 0; let n = 0; for (const p of l) { toast(`Adding photos: ${++n} of ${l.length}. Keep this open.`); if (ups[p.id]) continue; const s = atob(p.b64), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); const { id } = await assets.upload(new Blob([b], { type: p.type })); await db.doc('uploads/' + p.id).set({ kind: p.kind, name: p.name, cut: !!p.cut, asset: id, at: Date.now() }); } await HOST.reload(); toast('Photos added. They are private to coaches.'); } catch (e) { toast('That file did not load. Check your connection and pick the starter photos file again.'); } }); }
function browse() {
  const all = {}; for (const [id, d] of Object.entries(saved)) all[id] = d; for (const [id, d] of Object.entries(drafts)) if (!all[id] || d.at > all[id].at) all[id] = { ...d, draft: 1 };
  const mine = Object.entries(all).map(([id, d]) => [id, d, parse(d.state)]).filter(x => x[2]).sort((a, b) => b[1].at - a[1].at), q = find.trim().toLowerCase(), hit = t => !q || t.toLowerCase().includes(q);
  $('cats').replaceChildren(...[[-1, 'All templates'], ...CATS.map((c, i) => [i, c]), [9, 'My graphics']].map(([i, n]) => el('button', { class: 'chip', 'aria-pressed': String(cat === i), onclick: () => { cat = i; browse(); } }, n)));
  const card = (s, n, sub, go, more) => el('div', { class: 'cd' }, el('button', { class: 'ct', onclick: go }, thumb(s), el('span', {}, n), sub && el('small', {}, sub)), more);
  const mcard = ([id, d, s]) => card(s, title(s), d.draft ? 'Not saved yet' : new Date(d.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), () => start({ ...s, id }), el('div', { class: 'mr' }, el('button', { class: 'ln', onclick: () => start({ ...s, id: null }) }, 'Copy'), el('button', { class: 'ln', onclick: async e => { if (e.target.dataset.s !== '1') { e.target.dataset.s = '1'; e.target.textContent = 'Tap again'; return; } try { if (saved[id]) await db.doc('graphics/' + id).delete(); delete saved[id]; delete drafts[id]; ls.set('gm-drafts', drafts); browse(); } catch (x) { toast('That did not delete.'); } } }, 'Delete')));
  const out = [], my = mine.filter(x => hit(title(x[2])));
  if (cat === 9) out.push(el('h2', {}, 'My graphics'), my.length ? el('div', { class: 'gd' }, my.map(mcard)) : el('p', {}, 'Nothing here yet. Pick a template to make your first one.'));
  else { if (cat === -1 && my.length && !q) out.push(el('h2', {}, 'Pick up where you left off'), el('div', { class: 'gd rowx' }, my.slice(0, 10).map(mcard)));
    CATS.forEach((c, i) => { if (cat !== -1 && cat !== i) return; const t = Object.entries(TPL).filter(([, t]) => t.cat === i && (hit(t.n) || hit(c))); if (t.length) out.push(el('h2', {}, c), el('div', { class: 'gd' }, t.map(([id, t]) => { const s = starter(id); return card(s, t.n, '', () => begin(id, { ...JSON.parse(JSON.stringify(s)), id: null })); }))); });
    if (!out.length) out.push(el('p', {}, 'No template matches "' + find + '". Try a word like score, player or schedule.')); }
  if (lacks() && loaded && cat !== 9) out.unshift(el('div', { class: 'pk' }, el('p', {}, 'The templates need photos. Add the starter photos file once and every coach has them.'), el('button', { class: 'b', onclick: addPack }, 'Add starter photos')));
  $('tg').replaceChildren(...out);
}
$('find').oninput = e => { find = e.target.value; if (cat === 9) cat = -1; browse(); };
$('back').onclick = () => go('templates');
function route(h) { home = HOST ? h !== false : location.hash !== '#make'; document.body.classList.toggle('home', home); document.querySelectorAll('dialog[open]').forEach(d => d.close()); if (home) { browse(); scrollTo(0, 0); $('home').scrollTop = 0; } else { form(); $('form').scrollTop = 0; scrollTo(0, 0); fit(); need().then(paint); } }
if (!HOST) addEventListener('hashchange', () => route());

/* start */
function boot(d) {
  const old = ls.get('gm-draft'); if (old && old.tpl) { const s = tidy(old); s.id = s.id || uid(); drafts[s.id] = { at: Date.now(), state: JSON.stringify(s) }; ls.set('gm-drafts', drafts); } try { localStorage.removeItem('gm-draft'); } catch (e) {}
  const cur = d && d.s ? parse(d.s) : !HOST && location.hash === '#make' && drafts[ls.get('gm-open')] ? parse(drafts[ls.get('gm-open')].state) : null; if (cur) S = cur; if (!S.id) S.id = uid(); last = JSON.stringify(S); if (!HOST && !cur && location.hash === '#make') location.hash = 'templates'; bar(); sizes(); route(!cur);
  Promise.all([...base.map(b => url(b) && loadImg(b, url(b))), ...Object.keys(VENUS).flatMap(w => ['a', 'b'].map(l => loadImg(`venus_${w}_${l}`, `img/venus_${w}_${l}.png`))), ...Object.values(FONTS).flatMap(F => Object.values(F.st)).map(o => document.fonts.load(`${o.w === 'normal' ? 400 : o.w} 40px ${o.f}`).catch(() => 0)), need()]).then(() => { ready = true; paint(); pump(); realFonts(); });
}
const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => ({ s: home ? '' : JSON.stringify(S) })); if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
if (HOST) document.body.append(el('datalist', { id: 'pl' }, HOST.players.map(p => el('option', { value: p }))));
const CL = HOST || window.claude; if (CL && CL.use) { const use = n => CL.use(n).catch(() => null);
  use('downloads').then(x => dl = x); use('assets').then(x => assets = x);
  use('db').then(x => { db = x; if (!x) return; x.collection('uploads').onSnapshot(s => { s.docs.forEach(d => { if (!ups[d.id]) reg(d.id, d.data()); }); loaded = true; if (home) browse(); else { form(); need().then(paint); } }, () => {}); x.collection('graphics').onSnapshot(s => { saved = {}; s.docs.forEach(d => saved[d.id] = d.data()); if (home) browse(); }, () => {}); }); }
}
