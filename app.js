'use strict';
/* Light Scout — pick, compare and package motion-picture lighting.
   No build step: data/*.js set window.LIGHTS, window.ACCESSORIES, window.IMAGES. */

const LIGHTS = window.LIGHTS || [];
const ACCS = window.ACCESSORIES || [];
const IMAGES = window.IMAGES || {};
const byId = Object.fromEntries(LIGHTS.map((l) => [l.id, l]));
const accById = Object.fromEntries(ACCS.map((a) => [a.id, a]));
const MAX_CMP = 6;
// Accessories tab state (see the Accessories tab section): light, package, where to return, the draft of picks, filters.
const AX = { lid: '', pid: '', q: '', fit: [], brand: [], grp: [], kind: [], fav: false, famSel: {}, limit: 60, cur: '#/accessories' };
// After "Accessories" in a package row's panel, coming back to that package reopens the panel: { pid, lid }.
let ROW_REOPEN = null;
const CMP_SRC = {}; // detail page: which source's closest comparison is showing, per light
let CMP_OPEN = false; // detail page: closest comparison unfolded (folded by default, for this visit)
const CIRCUIT_A = 16; // usable continuous amps on a 20A, 120V circuit (80% rule)

/* ---------- vocab ---------- */
const TIERS = [null,
  { n: 1, label: 'Slightly Bright', eq: '≈ 150–300W tungsten', use: 'Practicals, eye lights, accents, car interiors, hiding in frame.' },
  { n: 2, label: 'Somewhat Bright', eq: '≈ 650W–1K tungsten', use: 'Close key or fill in small rooms, interviews, product tabletop.' },
  { n: 3, label: 'Bright', eq: '≈ 2K tungsten · 575–800W HMI', use: 'Key for most interiors, bouncing into a 4×4, through a medium softbox.' },
  { n: 4, label: 'Very Bright', eq: '≈ 5K tungsten · 1.2–1.8K HMI', use: 'Big soft sources through 8×8 / 12×12, window punch, small exteriors.' },
  { n: 5, label: 'Intense', eq: '≈ 2.5–4K HMI', use: 'Sun through windows, large bounces, night exterior backlight.' },
  { n: 6, label: 'Extreme', eq: '≈ 6K–18K HMI', use: 'Daylight exterior fill, moonlight over large areas, condor work.' },
];
const COLOR = { daylight: 'Daylight', bicolor: 'Bi-color', fullcolor: 'Full color', tungsten: 'Tungsten' };
const FORM = { point: 'Point source', fresnel: 'Fresnel', openface: 'Open face / PAR', panel: 'Panel / soft', tube: 'Tube', linear: 'Batten / bar', mat: 'Mat', pocket: 'Pocket / mini', profile: 'Ellipsoidal / profile', movespot: 'Moving head · spot / profile', movewash: 'Moving head · wash', movebeam: 'Moving head · beam / hybrid', strobe: 'Strobe / blinder FX', decor: 'Decorative / eye candy' };
const WCLS = [
  { k: 'pocket', label: 'Pocket', max: 1, hint: 'under 2 lb · clip / magnet' },
  { k: 'light', label: 'Light', max: 6, hint: 'under 13 lb · baby / C-stand' },
  { k: 'medium', label: 'Medium', max: 15, hint: 'under 33 lb · C-stand / combo' },
  { k: 'heavy', label: 'Heavy', max: 30, hint: 'under 66 lb · combo / roller' },
  { k: 'xheavy', label: 'Very heavy', max: Infinity, hint: '66 lb+ · crank stand, 2 people' },
];

/* ---------- storage ---------- */
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : { ...d, ...v }; } catch { return d; } };
const loadArr = (k) => { try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) ? v : []; } catch { return []; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

const SET = load('ls.set', { units: 'imp', iso: 800, t: 2.8, fps: 24, ang: 180 });
const F = load('ls.filters', { q: '', brand: [], tier: [], color: [], emit: [], cct: [], source: [], form: [], wt: [], pwr: [], feat: [], fav: [], sort: 'bright', view: 'grid', open: false });
let CMP = loadArr('ls.cmp').filter((id) => byId[id]);
// Coming back after 15+ minutes away starts clean: the Lights and Accessories filter tags and the
// Compare picks are cleared (sort, view, units, packages and everything else stay).
const IDLE_MS = 15 * 60 * 1000;
const markActive = () => { try { localStorage.setItem('ls.lastActive', String(Date.now())); } catch { /* private mode */ } };
function clearIfIdle() {
  const last = +localStorage.getItem('ls.lastActive') || 0;
  if (!last || Date.now() - last <= IDLE_MS) return false;
  F.q = ''; ['brand', 'tier', 'color', 'emit', 'cct', 'source', 'form', 'wt', 'pwr', 'feat', 'fav'].forEach((k) => { F[k] = []; });
  save('ls.filters', F);
  CMP = []; save('ls.cmp', CMP);
  AX.q = ''; AX.fit = []; AX.grp = []; AX.kind = []; AX.brand = [];
  return true;
}
clearIfIdle(); markActive();
const isFav = (id) => FAVS.has(id);
const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.3 4.6 13A4.9 4.9 0 0 1 11.5 6l.5.5.5-.5a4.9 4.9 0 0 1 6.9 6.9z"/></svg>';
const favBtn = (id, mini = false) => `<button type="button" class="favbtn${mini ? ' mini' : ''}${isFav(id) ? ' on' : ''}" data-act="fav" data-id="${id}" aria-pressed="${isFav(id)}" aria-label="${isFav(id) ? 'Remove from favorites' : 'Add to favorites'}">${HEART}</button>`;
/* Packages: every package the user makes, saved on this device ({ list: [{ id, name, notes, items, created, updated }] }). */
const newPkgId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const PKGS = (() => {
  const st = load('ls.pkgs', null);
  if (st && Array.isArray(st.list)) return st;
  const old = load('ls.pkg', null); // the single package from before multi-package support becomes the first saved one
  const now = Date.now();
  return { list: old && (old.items?.length || old.name || old.notes) ? [{ id: newPkgId(), name: old.name || '', notes: old.notes || '', items: old.items || [], created: now, updated: now }] : [] };
})();
// Each package can belong to a project (project id or ''), keeps saved versions ({ n, at, label, items, notes })
// and a log of when it was shared ({ at, how, v, to }).
PKGS.list.forEach((p) => {
  p.items = (p.items || []).filter((it) => byId[it.id]);
  p.project = p.project || ''; p.versions = p.versions || []; p.shares = p.shares || [];
});
PKGS.gone = PKGS.gone || []; // deleted package ids + when, so the deletion syncs to other devices
PKGS.projects = PKGS.projects || []; // { id, name, notes, created, updated }
PKGS.goneProj = PKGS.goneProj || [];
// Favorites: lights the user hearted ({ id, created, updated }); synced to the account like packages.
PKGS.favs = PKGS.favs || loadArr('ls.favs').filter((id) => byId[id]).map((id) => ({ id, created: Date.now(), updated: Date.now() }));
PKGS.goneFav = PKGS.goneFav || [];
let FAVS = new Set(PKGS.favs.map((f) => f.id));
function toggleFav(id) {
  tick();
  const now = Date.now(), i = PKGS.favs.findIndex((f) => f.id === id);
  if (i >= 0) { PKGS.favs.splice(i, 1); PKGS.goneFav.push({ id, updated: now }); FAVS.delete(id); }
  else { PKGS.favs.push({ id, created: now, updated: now }); PKGS.goneFav = PKGS.goneFav.filter((g) => g.id !== id); FAVS.add(id); }
  savePkgs();
}
// Account › Preferences: clear every favorite (lights and accessories); the deletions sync like single ones.
function clearFavs(ids = PKGS.favs.map((f) => f.id)) {
  const now = Date.now(), drop = new Set(ids);
  PKGS.favs.filter((f) => drop.has(f.id)).forEach((f) => PKGS.goneFav.push({ id: f.id, updated: now }));
  PKGS.favs = PKGS.favs.filter((f) => !drop.has(f.id)); FAVS = new Set(PKGS.favs.map((f) => f.id)); savePkgs();
}
// Favorites manager (Account › Preferences › Favorites): search, sort, filter and remove. Hearting happens elsewhere.
const FV = { q: '', sort: 'recent', kind: 'all' };
function renderFavs(view) {
  const info = (f) => { const l = byId[f.id], a = accById[f.id];
    return l ? { f, id: f.id, kind: 'light', name: l.model, brand: l.brand, type: FORM[l.form] || l.source, href: `#/light/${l.id}` }
      : a ? { f, id: f.id, kind: 'acc', name: a.name, brand: a.brand || '', type: accKind(a), href: `#/acc/${a.id}` } : null; };
  const all = PKGS.favs.map(info).filter(Boolean);
  const paint = () => {
    const ws = FV.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let list = all.filter((x) => FAVS.has(x.id) && (FV.kind === 'all' || x.kind === FV.kind) && ws.every((w) => `${x.name} ${x.brand} ${x.type}`.toLowerCase().includes(w)));
    const by = { recent: (x, y) => (y.f.created || 0) - (x.f.created || 0), name: (x, y) => x.name.localeCompare(y.name),
      brand: (x, y) => x.brand.localeCompare(y.brand) || x.name.localeCompare(y.name), type: (x, y) => x.type.localeCompare(y.type) || x.name.localeCompare(y.name) }[FV.sort];
    list = list.sort(by);
    const nL = all.filter((x) => FAVS.has(x.id) && x.kind === 'light').length, nA = all.filter((x) => FAVS.has(x.id) && x.kind === 'acc').length;
    $('#fvkind').innerHTML = [['all', `All ${nL + nA}`], ['light', `Lights ${nL}`], ['acc', `Accessories ${nA}`]].map(([k, t]) => `<button type="button" data-fvk="${k}" class="${FV.kind === k ? 'on' : ''}">${t}</button>`).join('');
    $('#fvlist').innerHTML = list.length ? list.map((x) => `<div class="fvrow" data-id="${x.id}"><a class="fvi" href="${x.href}"><img loading="lazy" src="${esc(imgOf(x.id))}" alt=""></a>
      <a class="fvn" href="${x.href}"><small>${x.kind === 'light' ? 'Light' : 'Accessory'} · ${esc(x.brand)} · ${esc(x.type)}</small><b>${esc(x.name)}</b></a>
      <button type="button" class="xbtn trashx" data-fvdel="${x.id}" aria-label="Remove ${esc(x.name)} from favorites">${TRASH_ICO}</button></div>`).join('')
      : `<div class="empty">${all.some((x) => FAVS.has(x.id)) ? 'No favorites match.' : 'No favorites yet. Tap a ♡ on any light or accessory to save it here.'}</div>`;
    const ra = $('#fvall'); ra.hidden = !list.length; ra.textContent = list.length === nL + nA ? `Remove all ${list.length}` : `Remove these ${list.length}`; ra.dataset.ids = list.map((x) => x.id).join(',');
  };
  view.innerHTML = `${backBtn()}<h1 class="fvh">Favorites</h1>
    <div class="search fvsearch"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="fvq" type="search" placeholder="Search favorites" autocomplete="off" value="${esc(FV.q)}"></div>
    <div class="fvbar"><span class="seg" id="fvkind"></span><label class="fvsort">Sort <select id="fvsort">${[['recent', 'Recently added'], ['name', 'Name'], ['brand', 'Brand'], ['type', 'Type']].map(([k, t]) => `<option value="${k}"${FV.sort === k ? ' selected' : ''}>${t}</option>`).join('')}</select></label></div>
    <div id="fvlist" class="fvlist"></div>
    <button type="button" class="linkbtn fvall" id="fvall" hidden></button>`;
  paint();
  $('#fvq').oninput = (e) => { FV.q = e.target.value; paint(); };
  $('#fvsort').onchange = (e) => { FV.sort = e.target.value; paint(); };
  view.onclick = async (e) => {
    const k = e.target.closest('[data-fvk]'); if (k) { FV.kind = k.dataset.fvk; paint(); return; }
    const d = e.target.closest('[data-fvdel]');
    if (d) { const x = all.find((y) => y.id === d.dataset.fvdel); clearFavs([x.id]); tick(); toast(`Removed ${x.name} from favorites`, true); paint(); return; }
    if (e.target.closest('#fvall')) {
      const ids = $('#fvall').dataset.ids.split(',').filter(Boolean);
      if (!await askConfirm({ title: `Remove ${ids.length} favorite${ids.length === 1 ? '' : 's'}?`, body: 'They come off every device you\'re signed in on. You can heart them again any time.', ok: 'Remove', danger: true })) return;
      clearFavs(ids); tick(); toast('Favorites removed'); paint();
    }
  };
}
const CMPSORT = { k: null, dir: -1, diff: false };

/* ---------- helpers ---------- */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (sel, el = document) => el.querySelector(sel);
const imgOf = (id) => IMAGES[id] || 'icons/placeholder.svg';
const imp = () => SET.units === 'imp';
// Light level unit is its own setting (fc or lux), separate from ft/lb vs metric.
if (SET.lu !== 'fc' && SET.lu !== 'lux') SET.lu = SET.units === 'imp' ? 'fc' : 'lux';
const fc = () => SET.lu === 'fc';
const KG_LB = 2.20462, M_FT = 3.28084, LUX_FC = 10.7639;

const weightKg = (l) => l.headKg ?? l.systemKg ?? null;
const totalKg = (l) => (weightKg(l) == null ? null : weightKg(l) + (l.boxKg ?? 0));
const drawW = (l) => l.powerW; // rated draw; HMI = lamp watts (PFC ballasts add only a few %)
const ampsOf = (l) => drawW(l) / 120;
const ipScore = (l) => { const m = /IP(\d)(\d)/.exec(l.ip || ''); return m ? +m[1] * 10 + +m[2] : null; };
const weatherOK = (l) => { const m = /IP(\d)(\d)/.exec(l.ip || ''); return !!m && +m[1] >= 5 && +m[2] >= 4; };
const wClass = (l) => { const w = weightKg(l); return w == null ? null : WCLS.find((c) => w <= c.max).k; };
const norm3 = (p) => p.lux * (p.d / 3) ** 2; // inverse square to 3 m
const stdPhoto = (l) => l.photo.find((p) => p.std) || l.photo[0] || null;
const lux3 = (l) => { const p = stdPhoto(l); return p ? norm3(p) : null; };
const peak3 = (l) => { const ps = l.photo.filter((p) => !p.multi); return ps.length ? Math.max(...ps.map(norm3)) : null; }; // multi: rows for several units together don't count as one light's peak
const isApprox = (l, f) => (l.approx || []).includes(f);

function fmtKg(kg, dec) {
  if (kg == null) return '—';
  if (imp()) { const lb = kg * KG_LB; return `${lb.toFixed(dec ?? (lb < 10 ? 1 : 0))} lb`; }
  return `${kg.toFixed(dec ?? (kg < 10 ? 1 : 0))} kg`;
}
const fmtDist = (m) => (imp() ? `${Math.round(m * M_FT)} ft` : `${m < 10 ? m.toFixed(1) : Math.round(m)} m`);
const fmtLux = (lux) => (lux == null ? '—' : fc() ? `${Math.round(lux / LUX_FC).toLocaleString()} fc` : `${Math.round(lux).toLocaleString()} lux`);
const fmtLuxBoth = (lux) => (fc() ? `${Math.round(lux / LUX_FC).toLocaleString()} fc · ${Math.round(lux).toLocaleString()} lux` : `${Math.round(lux).toLocaleString()} lux · ${Math.round(lux / LUX_FC).toLocaleString()} fc`);
const at3 = () => (imp() ? '@ 10 ft' : '@ 3 m');
// A 3 m reading shown at the label's distance: exactly 10 ft (3.048 m) in imperial, 3 m in metric.
const atRef = (lux3m) => (lux3m == null ? null : imp() ? lux3m * (3 / (10 / M_FT)) ** 2 : lux3m);
const fmtAt3 = (lux3m) => fmtLux(atRef(lux3m));
const fmtW = (w) => (w >= 1000 ? `${(w / 1000).toFixed(w % 1000 ? 1 : 0)} kW` : `${w} W`);
const cctStr = (l) => (l.cctOpts ? `${l.cctOpts.map((k) => k.toLocaleString()).join(' / ')}K (one, chosen when ordered)` : l.cct[0] === l.cct[1] ? `${l.cct[0]}K` : `${l.cct[0].toLocaleString()}–${l.cct[1].toLocaleString()}K`);
/* Tubes and bars: always show the physical length next to the name — photos don't show scale. */
function lenStr(l) {
  if (!l.lengthMm) return '';
  if (imp()) {
    const inch = l.lengthMm / 25.4; let ft = Math.floor(inch / 12), i = Math.round(inch - ft * 12);
    if (i === 12) { ft++; i = 0; }
    return ft ? `${ft}′${i ? ` ${i}″` : ''}` : `${i}″`;
  }
  return l.lengthMm >= 1000 ? `${(l.lengthMm / 1000).toFixed(2)} m` : `${Math.round(l.lengthMm / 10)} cm`;
}
const lenTxt = (l) => (l.lengthMm ? `${lenStr(l)} ${l.form === 'tube' ? 'tube' : 'bar'}` : '');
const lenTag = (l) => (l.lengthMm ? ` <span class="len">${esc(lenTxt(l))}</span>` : '');
// Package rows: a small colour-coded chip saying what an LED can do with colour. Nothing for HMI / tungsten.
const cTag = (l) => {
  if (l.source !== 'LED') return '';
  const [cls, txt] = l.color === 'fullcolor' ? ['rgb', 'RGB'] : l.color === 'bicolor' ? ['bi', 'Bi-color']
    : l.cctOpts && l.cctOpts.length > 1 ? ['fix', 'Single'] : (l.cct?.[1] ?? 5600) < 4500 ? ['warm', 'Warm'] : ['cool', 'Cool'];
  return `<span class="ctag ${cls}" title="${esc(colorStr(l))}">${txt}</span>`;
};
const nameTxt = (l) => `${l.model}${l.lengthMm ? ` (${lenTxt(l)})` : ''}`;
// Fixed-white fixtures sold in several CCTs (one per unit) carry cctOpts instead of being tunable.
const colorName = (l) => (l.cctOpts ? 'Fixed white' : COLOR[l.color]);
const colorStr = (l) => `${colorName(l)} ${cctStr(l)}`;

/* At-a-glance tags: light source + color type/range (with emitter mix where the maker publishes it). */
const kShort = (k) => `${+(k / 1000).toFixed(1)}`;
const cctShort = (l) => (l.cctOpts ? `${l.cctOpts.map(kShort).join('/')}K` : l.cct[0] === l.cct[1] ? `${kShort(l.cct[0])}K` : `${kShort(l.cct[0])}–${kShort(l.cct[1])}K`);
function emitter(l) {
  const e = l.engine || '';
  if (/RGBWW/.test(e)) return 'RGBWW';
  if (/\bRGBW\b/.test(e)) return 'RGBW';
  if (/RGB-?ACL|RGBACL|RGBLAC/.test(e)) return 'RGBACL';
  if (/6-color/.test(e)) return '6-CH';
  if (/Titan/.test(e)) return 'RGBMA';
  if (/BLAIR/.test(e)) return 'BLAIR';
  if (/Nebula C(\d)/.test(e)) return `${e.match(/Nebula C(\d)/)[1]}-CH`;
  if (/Lustr X8/.test(e)) return '8-CH';
  if (/x7 7-color/.test(e)) return '7-CH';
  if (/^RGBIL/.test(e)) return 'RGBIL';
  if (/^RGB-L|\bRGBL\b/.test(e)) return 'RGBL';
  if (/\+ CMY/.test(e)) return 'CMY';
  if (/^MSL/.test(e)) return 'MSL';
  if (/RGBMA/.test(e)) return 'RGBMA';
  if (/RGBWLC|6-in-1/.test(e)) return '6-CH';
  if (/RGBALC/.test(e)) return 'RGBACL';
  if (/RGBWL\b/.test(e)) return 'RGBWL';
  if (/RGBLA|RGBAL|RGBAWL/.test(e)) return 'RGBAL';
  if (/\bRGBA\b/.test(e)) return 'RGBA';
  return 'RGB+';
}
// Output chip: footcandles at 10 ft (lux at 3 m in metric) on a greyscale, log-scaled across the catalog.
let OUT_RANGE = null;
function outTag(l) {
  const lx = lux3(l);
  if (lx == null) return '<span class="tag out none" title="No published photometrics">— fc</span>';
  if (!OUT_RANGE) { const v = LIGHTS.map(lux3).filter((x) => x > 0); OUT_RANGE = [Math.log(Math.min(...v)), Math.log(Math.max(...v))]; }
  const t = Math.min(1, Math.max(0, (Math.log(lx) - OUT_RANGE[0]) / (OUT_RANGE[1] - OUT_RANGE[0])));
  const L = Math.round(14 + t * 86); // 14% (dimmest) → 100% white (brightest)
  const v = atRef(lx), n = fc() ? v / LUX_FC : v;
  const num = n < 10 ? n.toFixed(1) : n < 1000 ? String(Math.round(n)) : `${+(n / 1000).toFixed(n < 9950 ? 1 : 0)}k`; // compact for the small chip
  const txt = `${num} ${fc() ? 'fc' : 'lux'}`;
  return `<span class="tag out" style="background:hsl(0 0% ${L}%);color:${L > 55 ? '#111' : '#eee'}" title="${esc(`${txt} ${at3()} · ${stdPhoto(l).c}`)}">${txt}</span>`;
}
// How a full-colour light makes its colour (its LED engine), short enough for the Color tile.
function colorTech(l) {
  if (l.color !== 'fullcolor' || !l.engine) return '';
  // Drop colour lists in brackets or after a colon; add the channel count only to brand names that don't say it.
  const e = l.engine.replace(/\s*\([^)]*\)/g, '').replace(/:.*$/, '').trim(), code = emitter(l);
  return /RGB|color|CMY|white/i.test(e) || code === 'RGB+' || e.toUpperCase().includes(code) ? e : `${code} · ${e}`;
}
const colorTile = (l) => `<div class="qlstat ccol ${colCls(l)}"${l.engine ? ` title="${esc(l.engine)}"` : ''}><small>Color</small><b>${esc(cctShort(l))}</b><span class="faint">${esc(colorName(l))}</span>${colorTech(l) ? `<span class="ctech">${esc(colorTech(l))}</span>` : ''}</div>`;
// The colour-tag class for a light (daylight, tungsten, bi-colour, full colour, fixed white), for tiles too.
const colCls = (l) => ({ daylight: 'day', tungsten: 't32', bicolor: 'bi', fullcolor: 'full', fixedwhite: 'wht' }[l.cctOpts ? 'fixedwhite' : l.color] || '');
function tags(l) {
  const src = { LED: ['led', 'LED'], HMI: ['hmi', 'HMI'], Tungsten: ['tung', 'TUNG'] }[l.source] || ['led', l.source];
  const col = {
    daylight: ['day', `DAY ${cctShort(l)}`],
    tungsten: ['t32', cctShort(l)],
    bicolor: ['bi', `BI ${cctShort(l)}`],
    fullcolor: ['full', `${emitter(l)} ${cctShort(l)}`],
    fixedwhite: ['wht', `WHITE ${cctShort(l)}`],
  }[l.cctOpts ? 'fixedwhite' : l.color];
  return `<span class="tags"><span class="tag ${src[0]}">${src[1]}</span><span class="tag ${col[0]}" title="${esc(colorStr(l))}${l.engine ? ' · ' + esc(l.engine) : ''}">${esc(col[1])}</span></span>`;
}
const bars = (n, big, short) => `<span class="tier${big ? ' big' : ''}"><span class="bars">${[1, 2, 3, 4, 5, 6].map((i) => `<i class="${i <= n ? 'f' : ''}"></i>`).join('')}</span>${esc(short ? TIERS[n].label.split(' / ')[0] : TIERS[n].label)}</span>`;

/* Exposure: incident-meter equation E = C·N²/(t·ISO), C = 250 (lux). */
const shutterT = () => SET.ang / 360 / SET.fps;
const luxFromExpo = () => (250 * SET.t * SET.t) / (shutterT() * SET.iso);
// SET.need (lux) is a target the user typed in; it overrides the camera settings until they change one.
const luxNeeded = () => (SET.need > 0 ? SET.need : luxFromExpo());
const expoTxt = (sep = ', ') => (SET.need > 0 ? 'your typed-in target' : [`T${SET.t}`, `ISO ${SET.iso}`, `${SET.fps} fps`, `${SET.ang}°`].join(sep));
const throwM = (lux3m) => 3 * Math.sqrt(lux3m / luxNeeded());

// Accessory categories, in the order lists show them (see data/accessories.js).
const ACC_CATS = ['Softboxes & lanterns', 'Optics', 'Rings & adapters', 'Rigging', 'Power & cables', 'Control', 'Cases', 'Modifier parts', 'Spare parts'];
const accCat = (a) => a.cat || ({ Softbox: 'Softboxes & lanterns', Lantern: 'Softboxes & lanterns', Dome: 'Softboxes & lanterns', Rigging: 'Rigging', Power: 'Power & cables', 'Speed ring': 'Rings & adapters', Adapter: 'Rings & adapters' }[a.type] || 'Optics');

/* ---------- fit engine ----------
   An accessory reaches a light directly (named for it, shares a mount, or mounts on one of its fronts), or through
   parts in between: a Chimera bank needs a speed ring, a SNAPBAG needs RABBIT-EARS, which need a fixture adapter.
   Parts say what they `gives`; accessories say what they `needs` (see data/modifiers.js, data/fit.js). */
const FITDATA = window.FIT || { ports: {}, frontMm: {} };
const CONF_RANK = { maker: 0, faq: 1, ours: 2 };
const CONF_TXT = { maker: "From the maker's compatibility list", faq: "From the maker's FAQ and product pages", ours: 'Our match — check before ordering' };
const worse = (x, y) => ((CONF_RANK[x] ?? 0) >= (CONF_RANK[y] ?? 0) ? x : y);
const GIVERS = {};
ACCS.forEach((a) => (a.gives || []).forEach((g) => (GIVERS[g] ||= []).push(a)));
// An add-on (grid, fabric) that only rides on another accessory, with no fit of its own.
const isAddon = (a) => !!a.for && !a.fits && !a.mount && !a.needs && !a.designed && !a.via && !a.frontRange;
const portCache = {};
function lightPorts(l) { // interface → how sure: the light's own mounts, plus fronts from data/fit.js
  if (portCache[l.id]) return portCache[l.id];
  const m = new Map(l.mount.map((x) => [x, 'maker']));
  (FITDATA.ports[l.id] || []).forEach(([p, c]) => m.set(p, c));
  return (portCache[l.id] = m);
}
function frontMm(l) {
  if (FITDATA.frontMm[l.id]) return FITDATA.frontMm[l.id];
  for (const x of l.mount) { const r = /(\d{3}) mm/.exec(x); if (r) return +r[1]; }
  return null;
}
// How sure we are that `a` mounts straight onto the light, or null if it doesn't.
function directConf(a, l) {
  if (a.avoid?.includes(l.id)) return null;
  if (a.fits?.includes(l.id) || a.designed?.includes(l.id)) return a.conf || 'maker';
  if (a.mount && l.mount.includes(a.mount)) return a.conf || 'maker';
  if (a.needs && lightPorts(l).has(a.needs)) return worse(a.conf || 'maker', lightPorts(l).get(a.needs));
  if (a.frontRange) { const d = frontMm(l); if (d && d >= a.frontRange[0] && d <= a.frontRange[1]) return a.rangeConf || a.conf || 'maker'; }
  return null;
}
// Why an item can't go on this light (too much heat, wrong source), or ''.
const heatWhy = (a, l) => (a.maxW && l.powerW > a.maxW ? `${fmtW(a.maxW)} max — ${l.model} is ${fmtW(l.powerW)}`
  : a.okSrc && !a.okSrc.includes(l.source) ? `${a.okSrc.join(' / ')} only` : '');
// Every way to get `a` onto light l: { parts: [ids, light side first], conf, hot }, best first.
function mountWays(a, l, depth = 0) {
  const d = directConf(a, l);
  if (d) return [{ parts: [], conf: d, hot: heatWhy(a, l) }];
  // The maker's own per-fixture chain (DoPchoice): exactly these parts on exactly this light.
  if (a.via) return a.avoid?.includes(l.id) ? [] : (a.via[l.id] || []).map((ps) => ({ parts: ps, conf: a.conf || 'maker', hot: heatWhy(a, l) }));
  if (!a.needs || depth > 2) return [];
  const out = [];
  (GIVERS[a.needs] || []).forEach((p) => {
    if (p === a) return;
    mountWays(p, l, depth + 1).forEach((w) => out.push({ parts: [...w.parts, p.id], conf: worse(w.conf, p.conf || 'maker'), hot: w.hot || heatWhy(p, l) || heatWhy(a, l) }));
  });
  return out.sort((x, y) => (!!x.hot - !!y.hot) || x.parts.length - y.parts.length || CONF_RANK[x.conf] - CONF_RANK[y.conf]);
}
const fitCache = {};
// Everything that fits light l, ranked: { a, tier, ways, hot }. tier 0 made for it, 1 the maker lists it as compatible,
// 2 shares a mount, 3 fits with a ring or adapter in between. Add-ons come from their parent and aren't listed here.
function fitList(l) {
  if (fitCache[l.id]) return fitCache[l.id];
  const out = [];
  ACCS.forEach((a, i) => {
    if (isAddon(a)) return;
    const ways = mountWays(a, l); if (!ways.length) return;
    const tier = ways[0].parts.length ? 3 : accTier(a, l);
    out.push({ a, tier, ways, hot: ways.every((w) => w.hot) ? ways[0].hot : '', i });
  });
  // Within each fit level, the light maker's own accessories come first.
  const rank = (f) => f.tier * 1000 + (f.a.brand === l.brand ? 0 : 500) + (f.a.disc ? 100 : 0) + ACC_CATS.indexOf(accCat(f.a));
  return (fitCache[l.id] = out.sort((x, y) => rank(x) - rank(y) || x.i - y.i));
}
const fitOf = (a, l) => fitList(l).find((f) => f.a === a) || null;
// The parts the best cool-enough way needs (what gets added alongside the accessory).
const bestParts = (a, l) => { const w = mountWays(a, l).find((x) => !x.hot); return w ? w.parts : []; };
function compatAccs(l, withParts = false) {
  // An accessory fits if it names this light, shares one of its mounts, or reaches it through a ring or adapter —
  // unless the maker says not to use it with this light, or it can't take the heat. Replacement parts (lamp heads,
  // control boxes, knobs) only show when asked for. Made-for items first, then compatible, then mount-only, then
  // ring/adapter; discontinued last in each.
  return fitList(l).filter((f) => !f.hot && (withParts || accCat(f.a) !== 'Spare parts')).map((f) => f.a);
}
// How an accessory that mounts directly fits a light: 0 made for it (the maker's "Designed For", or a hand/name match),
// 1 the maker lists it as "Compatible With" (fits, but built for another light), 2 only shares a mount
// (another brand's modifier, or one of the maker's own that its wizard doesn't list for this light).
function accTier(a, l) {
  if (a.designed?.includes(l.id)) return 0;
  if (a.fits?.includes(l.id)) return a.src === 'wizard' ? 1 : 0;
  // Our own same-brand lists match by mount on purpose (e.g. ARRI SkyPanel S60 accessories).
  return a.brand === l.brand && !a.src ? 0 : 2;
}
const accFit = (a, l) => fitOf(a, l)?.tier ?? accTier(a, l);
// Small label under an accessory's name: type, plus "Designed for" / "Discontinued" where they apply.
// The fit sections every accessory list uses: made for this light, listed as compatible, mount-only, or through a part.
const accSecTitle = (k, l, a) => (k === 0 ? `Made for ${l.model}` : k === 1 ? `Compatible · ${l.brand} lists it as fitting` : k === 2 ? `Also fits${a.mount ? ` · ${a.mount} mount` : ''}` : 'Fits with a speed ring or adapter');
// Short names for the parts an accessory needs on a light: "9100OP ring", "RABBIT-EARS Rectangular 2x1 + adapter".
const partName = (id) => {
  const p = accById[id];
  if (p.type === 'Speed ring') return `${p.sku || p.name} ring`;
  if (p.brand === 'DoPchoice' && p.sku) return `${p.sku} ${/^RABBIT-EARS (Rect|Mini|Square|X)/.test(p.name) ? 'RABBIT-EARS' : /^SNAPBAG|^AIRGLOW/.test(p.name) ? '' : 'adapter'}`.trim();
  return p.name;
};
const partsTxt = (ids) => ids.map(partName).join(' + ');
function accSections(l, accs) {
  const out = [];
  accs.forEach((a) => { const k = accFit(a, l); if (!out.length || out[out.length - 1].k !== k) out.push({ k, title: accSecTitle(k, l, a), list: [] }); out[out.length - 1].list.push(a); });
  return out;
}
const accTag = (a, l) => [a.type, a.designed?.includes(l.id) && 'Designed for', a.disc && 'Discontinued'].filter(Boolean).join(' · ');

/* Closest comparison: rank by light output first, then color-temp range overlap.
   Output = total light, not center-beam lux (which depends on lens/reflector): rated watts,
   with tungsten at ~⅓ the efficiency of LED/HMI — the same basis as the brightness tiers. */
const outputOf = (l) => l.powerW * (l.source === 'Tungsten' ? 0.3 : 1);
function cctDist(a, b) { // 0 = identical range, 1 = no overlap (plus the gap)
  const ov = Math.min(a.cct[1], b.cct[1]) - Math.max(a.cct[0], b.cct[0]);
  const un = Math.max(a.cct[1], b.cct[1]) - Math.min(a.cct[0], b.cct[0]);
  if (un === 0) return 0;
  return ov > 0 ? 1 - ov / un : 1 + -ov / 10000;
}
// Fixture families: same type ranks first, then a related type (e.g. Fresnel ↔ point source), then the rest.
const FAMILY = { point: 'hard', fresnel: 'hard', openface: 'hard', profile: 'hard', panel: 'soft', mat: 'soft', tube: 'linear', linear: 'linear', pocket: 'mini', movespot: 'moving', movewash: 'moving', movebeam: 'moving', strobe: 'hard', decor: 'mini' };
// Beam type: the form, split further for open-face units so PARs match PARs, Molefays match multi-PAR arrays, etc.
function beamType(l) {
  if (l.bt) return l.bt; // explicit override in the data (e.g. a multi-PAR array or a narrow beam unit)
  if (l.form !== 'openface') return l.form;
  const t = `${l.series || ''} ${l.model}`;
  if (/Molefay|Moleeno|\d+-Light|Maxi/.test(t)) return 'multipar';
  if (/Molebeam/.test(t)) return 'beam';
  if (/Skypan/.test(t)) return 'skypan';
  if (/par|Desire/i.test(t)) return 'par';
  return 'reflector';
}
// Penalty, in stop-equivalents, added to the output difference: same beam type 0, same form 1.5, related family 2.5, else 5.
const typeRank = (a, b) => (beamType(a) === beamType(b) ? 0 : a.form === b.form ? 1 : FAMILY[a.form] === FAMILY[b.form] ? 2 : 3);
const TYPE_PENALTY = [0, 1.5, 2.5, 5];
// Open-face beam types that behave alike get a smaller penalty than 1.5 (e.g. an HMI PAR vs an M-series open-face head).
const NEAR_TYPES = { 'par|reflector': 0.5, 'beam|par': 1, 'beam|reflector': 1, 'multipar|par': 1 };
function typePenalty(a, b) {
  const r = typeRank(a, b);
  if (r !== 1) return TYPE_PENALTY[r];
  return NEAR_TYPES[[beamType(a), beamType(b)].sort().join('|')] ?? TYPE_PENALTY[1];
}
const fidelity = (l) => l.tlci ?? l.cri ?? null; // TLCI preferred (camera-based), CRI as fallback
function fidelityRank(a, b) { // buckets so small spec differences don't outrank color range
  const fa = fidelity(a), fb = fidelity(b);
  if (fa == null || fb == null) return fa == null && fb == null ? 0 : 2;
  const d = Math.abs(fa - fb);
  return d <= 2 ? 0 : d <= 5 ? 1 : 2;
}
function closestMatches(l, n = 8, source = null) {
  const me = outputOf(l);
  return LIGHTS.filter((x) => x.id !== l.id && (!source || x.source === source)).map((x) => {
    const stops = Math.log2(outputOf(x) / me);
    const type = typeRank(l, x);
    return { l: x, stops, type, score: typePenalty(l, x) + Math.round(Math.abs(stops) * 2) / 2, fid: fidelityRank(l, x), cd: cctDist(l, x) };
  }).sort((a, b) => a.score - b.score // 1. beam type + light output, in half-stop steps
    || a.fid - b.fid // 2. color fidelity
    || a.cd - b.cd // 3. color temperature range
    || Math.abs(a.stops) - Math.abs(b.stops)).slice(0, n);
}
function stopsStr(s) {
  if (Math.abs(s) < 0.25) return 'About the same output';
  const v = Math.abs(s).toFixed(1).replace(/\.0$/, '');
  return `≈ ${v} stop${v === '1' ? '' : 's'} ${s > 0 ? 'brighter' : 'dimmer'}`;
}
const CCT_MIN = 1000, CCT_MAX = 20000;
function cctBar(l, ref) { // log-scale range bar 1,000–20,000K; the reference light shown as an outline
  const pos = (k) => (Math.log(k / CCT_MIN) / Math.log(CCT_MAX / CCT_MIN)) * 100;
  const seg = (c, cls) => { const a = pos(c[0]); const w = Math.max(pos(c[1]) - a, 1.5); return `<i class="${cls}" style="left:${a.toFixed(1)}%;width:${w.toFixed(1)}%"></i>`; };
  return `<span class="cctbar">${ref ? seg(ref.cct, 'ref') : ''}${seg(l.cct, 'rng')}</span>`;
}

/* A light tap instead of a pop-up when something is added or removed: a short vibration where the
   browser allows it (Android), the iOS 18 switch-checkbox haptic on iPhone, and a very quiet click. */
let tickAudio;
// Account › Preferences: the haptic and the click on every add to or removal from a list.
// Haptics on unless switched off; sound off unless switched on.
const hapticsOn = () => SET.haptics !== false, soundOn = () => SET.sound === true;
function tick() {
  if (hapticsOn()) try { if (navigator.vibrate) navigator.vibrate(8); } catch {}
  // iPhone (Safari has no vibrate): toggling a native switch through its label plays the system haptic
  // (iOS 18+). A fresh, hidden switch each time, clicked inside the tap and removed straight away.
  if (hapticsOn()) try {
    const lab = document.createElement('label'); lab.setAttribute('aria-hidden', 'true'); lab.style.display = 'none';
    const inp = document.createElement('input'); inp.type = 'checkbox'; inp.setAttribute('switch', ''); lab.appendChild(inp);
    document.head.appendChild(lab); lab.click(); lab.remove();
  } catch {}
  if (soundOn()) try {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    tickAudio = tickAudio || new C(); if (tickAudio.state === 'suspended') tickAudio.resume();
    const t = tickAudio.currentTime, o = tickAudio.createOscillator(), g = tickAudio.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(1800, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.04, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    o.connect(g).connect(tickAudio.destination); o.start(t); o.stop(t + 0.035);
  } catch {}
}
let toastT;
function toast(msg, small = false) {
  const t = $('#toast'); t.textContent = msg; t.classList.toggle('sm', small); t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 1700);
}

/* ---------- compare & package state ---------- */
function toggleCmp(id) {
  const i = CMP.indexOf(id);
  if (i >= 0) CMP.splice(i, 1);
  else if (CMP.length >= MAX_CMP) { toast(`Compare holds ${MAX_CMP} lights`); return false; }
  else CMP.push(id);
  tick(); save('ls.cmp', CMP); syncChrome(); return true;
}
const savePkgs = (quiet = false) => { save('ls.pkgs', PKGS); syncChrome(); if (!quiet) syncSoon(); };
// Any change to an order brings its project back out of the archive, with a note saying so.
const touchPkg = (p) => {
  p.updated = Date.now();
  const j = p.project ? projById(p.project) : null;
  if (isArchived(j)) { setArchived(j, false); setTimeout(() => toast(`${projTitle(j)} moved out of the archive`), 900); }
  savePkgs();
};
const pkgById = (id) => PKGS.list.find((p) => p.id === id);
const pkgsByRecent = () => [...PKGS.list].sort((a, b) => b.updated - a.updated);
const pkgTitle = (p) => (p.name || '').trim() || 'Untitled order';
const pkgFixtures = (p) => p.items.reduce((n, it) => n + it.qty, 0);
const shortDate = (t) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
const clone = (x) => JSON.parse(JSON.stringify(x));

/* Projects: a job (e.g. a commercial) holding packages such as Main unit, 2nd unit, Stage 5 or a location. */
const newProjId = () => `j${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const projById = (id) => PKGS.projects.find((j) => j.id === id);
const projTitle = (j) => (j && (j.name || '').trim()) || 'Untitled project';
const projOf = (p) => (p.project && projById(p.project) ? p.project : ''); // a project deleted elsewhere leaves its packages unfiled
const pkgsIn = (pid) => PKGS.list.filter((p) => projOf(p) === pid).sort((a, b) => a.created - b.created);
const projActivity = (j) => Math.max(j.updated, ...pkgsIn(j.id).map((p) => p.updated));
const projectsByRecent = () => [...PKGS.projects].sort((a, b) => projActivity(b) - projActivity(a));
// Projects page sort: last edited (default), newest created, or A–Z. Remembered per device.
const PROJ_SORTS = { edited: 'Last edited', created: 'Date created', name: 'A–Z' };
const projSortKey = () => (PROJ_SORTS[localStorage.getItem('ls.projSort')] ? localStorage.getItem('ls.projSort') : 'edited');
function projectsSorted() {
  const k = projSortKey(), list = [...PKGS.projects];
  if (k === 'created') return list.sort((a, b) => (b.created || 0) - (a.created || 0));
  if (k === 'name') return list.sort((a, b) => projTitle(a).localeCompare(projTitle(b), undefined, { sensitivity: 'base', numeric: true }));
  return projectsByRecent();
}
const fullTitle = (p) => (projOf(p) ? `${projTitle(projById(projOf(p)))} · ${pkgTitle(p)}` : pkgTitle(p));
const lastProj = () => { const id = localStorage.getItem('ls.lastProj') || ''; return projById(id) ? id : ''; };
const setLastProj = (id) => { try { localStorage.setItem('ls.lastProj', id || ''); } catch { /* private mode */ } };
function createProject(name = '') {
  const now = Date.now();
  const j = { id: newProjId(), name, notes: '', created: now, updated: now };
  PKGS.projects.push(j); setLastProj(j.id); savePkgs(); return j;
}
// Archived projects (finished jobs) leave the main list for the collapsed Archive section.
// The flag lives in `info`, which already syncs to the cloud.
const isArchived = (j) => !!j?.info?.archived;
function setArchived(j, on) {
  j.info = { ...(j.info || {}) }; if (on) j.info.archived = Date.now(); else delete j.info.archived;
  j.updated = Date.now(); savePkgs();
  // Filing a job away also stops lights going into it: the next add asks which package.
  if (on && activePkg() && projOf(activePkg()) === j.id) setActivePkg(null);
}
// A copy of a project and all its packages (fresh version history), as a current project.
function dupProject(J) {
  const c = createProject(`${projTitle(J)} (copy)`);
  pkgsIn(J.id).forEach((p) => createPkg(p.name, p, c.id));
  c.notes = J.notes || ''; c.info = clone(J.info || {}); delete c.info.archived; savePkgs();
  return c;
}
function deleteProject(j, withPkgs) {
  pkgsIn(j.id).forEach((p) => { if (withPkgs) deletePkg(p); else { p.project = ''; p.updated = Date.now(); } });
  PKGS.projects.splice(PKGS.projects.indexOf(j), 1);
  PKGS.goneProj.push({ id: j.id, updated: Date.now() });
  savePkgs();
}

function createPkg(name = '', from = null, project = lastProj()) {
  const now = Date.now();
  const p = { id: newPkgId(), name, notes: from ? from.notes || '' : '', items: from ? clone(from.items) : [], acc: from?.acc ? [...from.acc] : [], project, versions: [], shares: [], created: now, updated: now };
  PKGS.list.push(p); if (project) setLastProj(project); savePkgs(); return p;
}

/* Versions: the package list is a draft, always kept (and synced) as you edit. A version is a frozen,
   numbered copy of it (v1, v2, …), made by "Save as vN" or when the order is sent. Versions are read-only:
   they can be viewed, compared and restored into the draft, and numbers only go up (no branches). */
// `acc` = accessories in the package that aren't on a particular light (its "Accessories" section).
const snapOf = (p) => ({ items: clone(p.items), notes: p.notes || '', acc: [...(p.acc || [])] });
const sameSnap = (a, b) => JSON.stringify([a.items, a.notes || '', a.acc || []]) === JSON.stringify([b.items, b.notes || '', b.acc || []]);
const lastVer = (p) => p.versions[p.versions.length - 1] || null;
// The draft is always measured against the newest version, the same on every device.
const baseVer = (p) => lastVer(p);
const isDirty = (p) => !baseVer(p) || !sameSnap(snapOf(p), baseVer(p));
// Highest version number used so far (a deleted version that was sent keeps its number taken).
const topVerN = (p) => Math.max(lastVer(p)?.n || 0, ...p.shares.map((x) => x.v || 0));
const nextVerN = (p) => (isDirty(p) ? topVerN(p) + 1 : baseVer(p).n);
const verOf = (p, n) => (n === 'now' ? { n: 'now', at: p.updated, label: '', ...snapOf(p) } : p.versions.find((v) => v.n === +n) || null);
const sentOf = (p, n) => p.shares.filter((s) => s.v === n);
const fmtWhen = (t) => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
function saveVersion(p, label = '') {
  if (!isDirty(p)) { const b = baseVer(p); if (label && !b.label) { b.label = label; touchPkg(p); } return b; }
  const v = { n: topVerN(p) + 1, at: Date.now(), label, ...snapOf(p) };
  p.versions.push(v); touchPkg(p); return v;
}
// Copy a version into the draft.
function loadVersion(p, n) {
  const V = p.versions.find((v) => v.n === n); if (!V) return;
  p.items = clone(V.items).filter((it) => byId[it.id]); p.notes = V.notes || ''; p.acc = (V.acc || []).filter((a) => accById[a]);
  touchPkg(p);
}
// Restore an older version into the draft. Draft changes not in any version are saved as one first,
// so nothing is lost. Returns the version saved on the way, if any.
function restoreVersion(p, n) {
  const kept = isDirty(p) ? saveVersion(p, `Draft before restoring v${n}`) : null;
  loadVersion(p, n); return kept;
}
// Confirm, then copy version n into the draft (saving unsaved changes first) and go back to the package.
async function askRestore(P, n) {
  const dirty = isDirty(P), lv = P.versions[P.versions.length - 1];
  if (!await askConfirm({ title: `Restore v${n} to the draft?`, body: `The draft becomes a copy of v${n}.${dirty ? ` Its current changes are saved first as v${topVerN(P) + 1}, so nothing is lost.` : ` v${lv.n} stays in the list of versions.`}`, ok: 'Restore' })) return;
  tick(); const kept = restoreVersion(P, n);
  toast(kept ? `Saved the draft as v${kept.n}, then restored v${n}` : `Restored v${n} to the draft`);
  location.hash = `#/package/${P.id}`;
}
function logShare(p, how) {
  const v = saveVersion(p);
  p.shares.push({ at: Date.now(), how, v: v.n, to: '' }); touchPkg(p);
  toast(`Version ${v.n} logged as sent`);
  if (currentRoute().name === 'pkgedit') { const y = window.scrollY; render(); window.scrollTo(0, y); }
}

// Mouse wheel / trackpad version of "swipe it down": scrolling up while already at the top pulls the
// panel down after your fingers, and past a threshold lets it go. The scroll must start at the top
// (a fling that only reaches the top on its way up never closes anything).
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Scroll distance that lets a panel go: a deliberate pull, not one reflex trackpad flick.
const WHEEL_CLOSE = 400;
function wheelPull(target, { atTop, pull, release }) {
  let acc = 0, live = false, last = 0, idle = 0, prev = 0, shrink = 0;
  target.addEventListener('wheel', (e) => {
    if (e.ctrlKey) return; // pinch-zoom, not a scroll
    const d = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1); // lines / pages → px
    const now = Date.now(), fresh = now - last > 250; last = now;
    if (fresh) { live = d < 0 && atTop(e); acc = 0; prev = 0; shrink = 0; }
    if (!live || d > 0) { if (acc) { acc = 0; pull(0, false); } live = live && d <= 0; return; }
    e.preventDefault();
    // Trackpad momentum: steps that keep getting smaller are the glide after the fingers lift; they don't count.
    const m = -d; shrink = prev && m < prev ? shrink + 1 : 0; prev = m;
    if (shrink < 3) acc += m;
    pull(Math.min(acc, 600) * 0.6, acc >= WHEEL_CLOSE);
    clearTimeout(idle);
    idle = setTimeout(() => { const a = acc; acc = 0; live = false; release(a, a >= WHEEL_CLOSE); }, 160);
  }, { passive: false });
}

// ── Shared sheet behaviour ────────────────────────────────────────────────────────────
// Every bottom sheet (.sheetwrap) gets the same handling the moment it's added to the page:
// drag it down by the handle (or from the top of its content) to close it, Escape closes it,
// and the phone's Back gesture / the browser's Back button close the top sheet instead of
// leaving the page. Closing always goes through the sheet's own backdrop tap, so each sheet's
// own close logic (and the promise it returns) runs exactly as before.
const Sheets = (() => {
  const stack = [];
  let seq = 0;
  const top = () => stack[stack.length - 1];
  // While a sheet is up, the page behind it is out of reach for the keyboard and screen readers.
  const setInert = (on) => ['#view', '.topbar', '.tabbar', '#tray'].forEach((q) => document.querySelectorAll(q).forEach((n) => { n.inert = on; }));
  const dismiss = (s) => { if (s && s.el.isConnected && s.el.classList.contains('open')) s.el.click(); };
  function closed(s) {
    const i = stack.indexOf(s); if (i < 0) return;
    stack.splice(i, 1);
    if (!stack.length) setInert(false);
    if (s.ret?.isConnected && !top()) s.ret.focus({ preventScroll: true });
    // Still on this sheet's own history entry (nothing navigated meanwhile): step back off it quietly.
    // Wait a tick first: a choice in the sheet may be about to move to another page, and then the
    // sheet's entry is simply left behind instead of being stepped back over (which would undo the move).
    // The address is checked too: Safari keeps the sheet's history state through a location.replace, so the
    // state alone can't tell that a pick (e.g. Pick a light on Accessories) already moved the page.
    setTimeout(() => { if (history.state && history.state.lsSheet === s.id && location.href === s.href) { s.popping = true; history.back(); } }, 0);
  }
  // Resting heights: a sheet marked .detents opens part way (about 60% of the screen) when it is
  // taller than that; drag up for all of it, down to step back to half, then off the screen.
  const HALF = 0.6;
  function setPos(s, y, animate = true) {
    const sheet = s.sheet;
    sheet.style.transition = animate ? '' : 'none';
    sheet.style.transform = y ? `translateY(${y}px)` : '';
    s.pos = y;
  }
  function halfOffset(s) {
    if (!s.el.classList.contains('detents') || innerWidth >= 760) return 0;
    const h = s.sheet.offsetHeight, rest = innerHeight * HALF;
    return h > rest + 60 ? Math.round(h - rest) : 0;
  }
  function drag(s) {
    const sheet = s.sheet = s.el.querySelector('.sheet'); if (!sheet) return;
    s.pos = 0;
    if (s.el.classList.contains('detents')) requestAnimationFrame(() => requestAnimationFrame(() => { s.half = halfOffset(s); if (s.half) setPos(s, s.half); }));
    let y0 = 0, x0 = 0, dy = 0, t0 = 0, base = 0, on = false, decided = false;
    const scroller = (t) => { for (let n = t; n && n !== s.el; n = n.parentElement) if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return n; return null; };
    const start = (y, x, target) => {
      if (target.closest('input, textarea, select, [contenteditable], .hscroll, .vstrip')) return;
      const sc = scroller(target), nearTop = y - sheet.getBoundingClientRect().top < 44;
      if (!s.pos && !nearTop && sc && sc.scrollTop > 0) return; // let the list scroll first
      y0 = y; x0 = x; dy = 0; t0 = Date.now(); base = s.pos || 0; on = true; decided = false;
    };
    const move = (y, x, e) => {
      if (!on) return;
      const d = y - y0;
      if (!decided) {
        if (Math.abs(d) < 6 && Math.abs(x - x0) < 6) return;
        decided = true;
        const upOk = base > 0; // only a part-way sheet can be pulled up
        if ((d <= 0 && !upOk) || Math.abs(x - x0) > Math.abs(d)) { on = false; return; }
        // Pulled up while full height: that is a scroll, not a drag.
      }
      dy = d;
      let p = base + d;
      if (p < 0) p = p / 4; // rubber band past full height
      if (e.cancelable) e.preventDefault();
      setPos(s, p, false);
      const shown = Math.max(0, p - (s.half || 0));
      s.el.style.background = `rgba(0,0,0,${Math.max(0, .6 - shown / 600)})`;
    };
    const end = () => {
      if (!on) return; on = false;
      s.el.style.background = '';
      if (!decided) return;
      const v = dy / Math.max(1, Date.now() - t0), p = base + dy, half = s.half || 0;
      const stops = half ? [0, half] : [0];
      let target;
      if (v > .6) target = stops.find((x) => x > base + 1) ?? 'close';
      else if (v < -.6) target = [...stops].reverse().find((x) => x < base - 1) ?? 0;
      else {
        const closeAt = half ? half + Math.min(140, (sheet.offsetHeight - half) * .35) : Math.min(140, sheet.offsetHeight * .35);
        target = p > closeAt ? 'close' : stops.reduce((a, b) => (Math.abs(b - p) < Math.abs(a - p) ? b : a));
      }
      if (target === 'close') { setPos(s, sheet.offsetHeight + 40); dismiss(s); } else setPos(s, target);
    };
    sheet.addEventListener('touchstart', (e) => start(e.touches[0].clientY, e.touches[0].clientX, e.target), { passive: true });
    sheet.addEventListener('touchmove', (e) => move(e.touches[0].clientY, e.touches[0].clientX, e), { passive: false });
    sheet.addEventListener('touchend', end); sheet.addEventListener('touchcancel', end);
    // Mouse: drag by the handle area only, so text in the sheet can still be selected.
    sheet.addEventListener('mousedown', (e) => {
      if (e.clientY - sheet.getBoundingClientRect().top > 28) return;
      start(e.clientY, e.clientX, e.target);
      const mm = (ev) => move(ev.clientY, ev.clientX, ev), mu = () => { end(); removeEventListener('mousemove', mm); removeEventListener('mouseup', mu); };
      addEventListener('mousemove', mm); addEventListener('mouseup', mu);
    });
    // Wheel or trackpad scrolling a part-way sheet opens it fully first (its lower part is off the
    // screen, so there is nothing to scroll to until it does); after that it scrolls as normal.
    sheet.addEventListener('wheel', (e) => { if (s.pos > 0 && e.deltaY > 0) { e.preventDefault(); setPos(s, 0); } }, { passive: false });
    // Scrolling up at the top: a full-height sheet with a half stop drops to it; otherwise the sheet
    // follows the scroll down and closes past about 120px.
    // Not on the centred desktop panel: there is nothing to pull down there.
    wheelPull(sheet, {
      atTop: (e) => innerWidth < 760 && !(scroller(e.target)?.scrollTop > 0) && !(sheet.scrollTop > 0),
      pull: (px) => {
        sheet.style.transition = 'none'; sheet.style.transform = `translateY(${(s.pos || 0) + px}px)`;
        s.el.style.background = px ? `rgba(0,0,0,${Math.max(.15, .6 - px / 600)})` : '';
      },
      release: (a, far) => {
        s.el.style.background = '';
        if (s.half && !s.pos && a > 60) setPos(s, s.half);
        else if (far) { setPos(s, sheet.offsetHeight + 40); dismiss(s); }
        else setPos(s, s.pos || 0);
      },
    });
    // Moving into a part-way sheet with the keyboard opens it fully, so the focused control is on screen.
    sheet.addEventListener('focusin', (e) => { if (s.pos > 0 && e.target !== sheet && e.target.matches(':focus-visible')) setPos(s, 0); });
    // A tap on the handle of a part-way sheet opens it fully.
    sheet.addEventListener('click', (e) => { if (s.pos > 0 && e.clientY - sheet.getBoundingClientRect().top < 28) setPos(s, 0); });
  }
  function adopt(el) {
    if (el._sheet) return;
    const s = el._sheet = { el, id: ++seq, popping: false, ret: document.activeElement, href: location.href };
    stack.push(s);
    setInert(true);
    const sh = el.querySelector('.sheet');
    if (sh) {
      sh.setAttribute('aria-modal', 'true'); sh.tabIndex = -1;
      requestAnimationFrame(() => { if (el.isConnected && !sh.contains(document.activeElement)) sh.focus({ preventScroll: true }); });
    }
    if (!el.classList.contains('pop')) drag(s);
    history.pushState({ ...(history.state || {}), lsSheet: s.id }, '', location.href);
    // Closed by its own buttons: its 'open' class goes first, then it is removed.
    new MutationObserver((_, mo) => { if (!el.classList.contains('open') || !el.isConnected) { mo.disconnect(); closed(s); } })
      .observe(el, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver((_, mo) => { if (!el.isConnected) { mo.disconnect(); closed(s); } }).observe(document.body, { childList: true });
  }
  new MutationObserver((muts) => muts.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1 && n.classList.contains('sheetwrap')) adopt(n); })))
    .observe(document.body, { childList: true });
  // Last page position seen (the app numbers its history entries in state.ls), to tell Back from Forward.
  let lastLs = history.state?.ls;
  // Only real page entries count: sheet entries share their page's number and would muddle the direction.
  const noteLs = () => { if (Number.isInteger(history.state?.ls) && !history.state.lsSheet) lastLs = history.state.ls; };
  addEventListener('hashchange', () => setTimeout(noteLs, 0));
  addEventListener('popstate', () => {
    const st = history.state || {}, s = top();
    if (s && st.lsSheet !== s.id) { s.popping = true; dismiss(s); noteLs(); return; }
    // Landed on an entry left by a sheet that has since closed: step over it in the same direction.
    if (st.lsSheet && !stack.some((x) => x.id === st.lsSheet)) {
      // Several in a row (stacked sheets) keep going the same way: lastLs stays the page we left.
      const back = Number.isInteger(lastLs) && st.ls < lastLs;
      if (back) history.back(); else history.forward();
      return;
    }
    noteLs();
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && top()) dismiss(top()); });
  return { top };
})();

// Small bottom sheets: ask for one line of text, or choose one of a few options. Resolve null when dismissed.
function askText({ title, placeholder = '', value = '', ok = 'Save', hint = '', anchor = null }) {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'sheetwrap';
    el.innerHTML = `<div class="sheet" role="dialog" aria-label="${esc(title)}">
      <div class="sheethead"><b>${esc(title)}</b><button class="xbtn" data-s="close" aria-label="Close">×</button></div>
      <form class="pknew"><input id="asktext" placeholder="${esc(placeholder)}" value="${esc(value)}" autocomplete="off" enterkeyhint="done"><button class="btn" type="submit">${esc(ok)}</button></form>
      ${hint ? `<p class="hint" style="margin:0 2px 8px">${esc(hint)}</p>` : ''}</div>`;
    document.body.appendChild(el);
    // Opened from a button: drop down right under it instead of rising from the bottom.
    if (anchor) { const r = anchor.getBoundingClientRect(), sh = el.querySelector('.sheet'), w = Math.min(420, innerWidth - 16);
      el.classList.add('pop'); sh.style.width = `${w}px`; sh.style.top = `${r.bottom + 8}px`; sh.style.left = `${Math.max(8, Math.min(r.right - w, innerWidth - w - 8))}px`; }
    requestAnimationFrame(() => el.classList.add('open'));
    const inp = el.querySelector('#asktext');
    setTimeout(() => inp.focus(), 250);
    let done = false;
    const close = (v) => { if (done) return; done = true; el.classList.remove('open'); setTimeout(() => el.remove(), 200); resolve(v); };
    el.querySelector('form').onsubmit = (e) => { e.preventDefault(); close(inp.value.trim()); };
    el.onclick = (e) => { if (e.target === el || e.target.closest('[data-s="close"]')) close(null); };
  });
}
// In-app replacement for confirm(): native dialogs get auto-cancelled in some embedded browsers.
function askConfirm({ title, body = '', ok = 'OK', danger = false }) {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'sheetwrap';
    el.innerHTML = `<div class="sheet" role="alertdialog" aria-label="${esc(title)}">
      <div class="sheethead"><b>${esc(title)}</b><button class="xbtn" data-s="close" aria-label="Close">×</button></div>
      ${body ? `<p class="confirmbody">${esc(body)}</p>` : ''}
      <div class="confirmrow"><button class="btn ghost" data-s="close">Cancel</button><button class="btn${danger ? ' danger' : ''}" data-s="ok">${esc(ok)}</button></div></div>`;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('open'));
    setTimeout(() => el.querySelector('[data-s="ok"]').focus(), 250);
    let done = false;
    const close = (v) => { if (done) return; done = true; el.classList.remove('open'); setTimeout(() => el.remove(), 200); resolve(v); };
    el.onclick = (e) => {
      if (e.target.closest('[data-s="ok"]')) return close(true);
      if (e.target === el || e.target.closest('[data-s="close"]')) close(false);
    };
  });
}
const confirmDelPkg = (p) => askConfirm({ title: `Delete "${pkgTitle(p)}"?`, body: "This deletes the order and its version history. It can't be undone.", ok: 'Delete', danger: true });
function chooseSheet(title, opts) {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'sheetwrap';
    el.innerHTML = `<div class="sheet" role="dialog" aria-label="${esc(title)}">
      <div class="sheethead"><b>${esc(title)}</b><button class="xbtn" data-s="close" aria-label="Close">×</button></div>
      ${opts.map((o) => `<button class="sopt" data-k="${esc(o.k)}"><span class="sic"${o.danger ? ' style="color:var(--warn)"' : ''}>${o.icon || '•'}</span><span><b${o.danger ? ' style="color:var(--warn)"' : ''}>${esc(o.label)}</b>${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</span></button>`).join('')}</div>`;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('open'));
    let done = false;
    const close = (v) => { if (done) return; done = true; el.classList.remove('open'); setTimeout(() => el.remove(), 200); resolve(v); };
    el.onclick = (e) => {
      if (e.target === el || e.target.closest('[data-s="close"]')) return close(null);
      const b = e.target.closest('[data-k]'); if (b) close(b.dataset.k);
    };
  });
}
// <select> of projects with "+ New project…" at the end. `extra` adds a "New project “name”" choice (for imports).
function projOptions(sel, extra = '') {
  return `<option value="">No project</option>${projectsByRecent().map((j) => `<option value="${j.id}"${j.id === sel ? ' selected' : ''}>${esc(projTitle(j))}</option>`).join('')}${extra ? `<option value="__mk" selected>New project “${esc(extra)}”</option>` : ''}<option value="__new">+ New project…</option>`;
}
function wireProjSelect(sel, onPick, remember = true) {
  let prev = sel.value;
  sel.onchange = async () => {
    if (sel.value === '__new') {
      const name = await askText({ title: 'New project', placeholder: 'e.g. Taco Bell commercial', ok: 'Create' });
      if (!name) { sel.value = prev; return; }
      const j = createProject(name);
      sel.innerHTML = projOptions(j.id);
    }
    prev = sel.value;
    if (remember && sel.value !== '__mk') setLastProj(sel.value);
    onPick(sel.value);
  };
}
function deletePkg(p) {
  if (localStorage.getItem('ls.activePkg') === p.id) localStorage.removeItem('ls.activePkg');
  PKGS.list.splice(PKGS.list.indexOf(p), 1);
  PKGS.gone.push({ id: p.id, updated: Date.now() });
  savePkgs();
}
/* Accessories on a package line: it.acc lists accessory ids, repeated once per unit (["sb90", "sb90"] = 2 softboxes). */
const accCount = (it, aid) => (it?.acc || []).filter((x) => x === aid).length;
function accTally(it) { const m = new Map(); (it?.acc || []).forEach((a) => { if (accById[a]) m.set(a, (m.get(a) || 0) + 1); }); return m; }
// Blocks of a line's accessories: each main piece together with the add-ons made for it (grids, cloths)
// and the ring / adapter it needs on this light. Worked out from what's there, so taking the main piece
// out lets its add-ons fall back to rows of their own. tally: [[aid, n]] in list order.
function accBlocks(tally, l) {
  const here = new Set(tally.map(([aid]) => aid)), kidOf = new Map();
  tally.forEach(([pid]) => {
    const p = accById[pid]; if (!p || isAddon(p) || kidOf.has(pid)) return;
    const parts = l && fitOf(p, l)?.tier === 3 ? bestParts(p, l) : [];
    tally.forEach(([kid]) => { const k = accById[kid]; if (kid === pid || !k || kidOf.has(kid) || [...kidOf.values()].includes(kid)) return;
      if ((isAddon(k) && k.for.includes(pid)) || parts.includes(kid)) kidOf.set(kid, pid); });
  });
  const n = new Map(tally), out = [];
  tally.forEach(([aid]) => { if (kidOf.has(aid)) return; const kids = [...kidOf].filter(([, pid]) => pid === aid).map(([k]) => [k, n.get(k)]); out.push({ main: [aid, n.get(aid)], kids }); });
  return out.filter(() => here.size);
}
function accRowsHtml(it, editable, brand = false, addons = null) {
  // addons(mainAid): optional html for the bottom of that accessory's box (the row panel's "Add-ons" link)
  // editable: true = package page (− n + ×), 'light' = a light's own page (− n +, reaching 0 removes it), false = read-only count
  // Hearts only on a light's own page: the package list stays a plain order.
  const t = [...accTally(it)]; if (!t.length) return '';
  const row = ([aid, n], kid = false, par = null) => { const a = accById[aid];
    // Package page and read-only views: quantity first, in the same left column as the lights.
    if (editable !== 'light') return `<div class="accrow pvrow${kid ? ' kid' : ''}"><span class="qcol">${editable
      ? `<span class="stepper sm"><button data-pact="accdec" data-acc="${aid}" aria-label="One less ${esc(a.name)}">−</button><span>${n}</span><button data-pact="accinc" data-acc="${aid}" aria-label="One more ${esc(a.name)}">+</button></span>`
      : `<b class="roq">${n}</b>`}</span><a class="acclink" href="#/acc/${aid}"><img loading="lazy" src="${esc(imgOf(aid))}" alt=""><span class="accnm">${esc(kid ? kidName(a, accById[par]) : accBrandName(a))}<span class="ty">${kid ? `${isAddon(a) ? 'Add-on' : 'Needed'} · ` : ''}${esc(a.type)}</span></span></a></div>`;
    return `<div class="accrow${kid ? ' kid' : ''}"><a class="acclink" href="#/acc/${aid}"><img loading="lazy" src="${esc(imgOf(aid))}" alt=""><span class="accnm">${esc(accBrandName(a))}<span class="ty">${kid ? `${isAddon(a) ? 'Add-on' : 'Needed'} · ` : ''}${esc(a.type)}</span></span></a>${editable === 'light' ? favBtn(aid, true) : ''}${editable === 'light' ? `<span class="stepper sm"><button data-act="accdec" data-id="${it.id}" data-acc="${aid}" aria-label="One less ${esc(a.name)}">−</button><span>${n}</span><button data-act="accinc" data-id="${it.id}" data-acc="${aid}" aria-label="One more ${esc(a.name)}">+</button></span>` : editable ? `<span class="stepper sm"><button data-pact="accdec" data-acc="${aid}" aria-label="One less ${esc(a.name)}">−</button><span>${n}</span><button data-pact="accinc" data-acc="${aid}" aria-label="One more ${esc(a.name)}">+</button></span><button class="xbtn trashx" data-pact="accrm" data-acc="${aid}" aria-label="Remove ${esc(a.name)}">${TRASH_ICO}</button>` : `<b class="accqty roq">${n}</b>`}</div>`; };
  return `<div class="accrows">${accBlocks(t, byId[it.id]).map((b) => { const ad = addons ? addons(b.main[0]) : '';
    return b.kids.length || ad ? `<div class="accblock">${row(b.main)}${b.kids.map((x) => row(x, true, b.main[0])).join('')}${ad}</div>` : row(b.main); }).join('')}</div>`;
}
// A loose accessory (not on a light) says whose it is, unless its name already starts with the brand.
// An add-on or ring listed under its accessory drops what the parent already says: the brand,
// the parent's name at the start, and "for <parent>" at the end. "Aputure Front Fabric Diffusion
// (1.5 Stop) For Light Dome 150" under "Aputure Light Dome 150" reads "Front Fabric Diffusion (1.5 Stop)".
const kidName = (a, parent) => {
  if (!parent) return accBrandName(a);
  const rx = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let t = a.name.trim();
  if (a.brand && t.toLowerCase().startsWith(`${a.brand.toLowerCase()} `)) t = t.slice(a.brand.length + 1);
  const pn = parent.name.replace(new RegExp(`^${rx(parent.brand || '')}\\s+`, 'i'), '').trim();
  // "… for <X>" goes when X is the parent or part of its name ("for SNAPBAG MEDIUM" under "SNAPBAG MEDIUM RABBIT-EARS").
  const m = t.match(/\s*[-–—,]?\s*\b(?:for|fits)\s+(?:the\s+)?(.+?)\s*$/i);
  let out = m && m[1].length >= 4 && pn.toLowerCase().includes(m[1].toLowerCase()) ? t.slice(0, m.index) : t;
  out = out.replace(new RegExp(`^${rx(pn)}\\s+`, 'i'), '').trim();
  const res = out.length > 2 ? out : t;
  return a.brand && parent.brand && a.brand.toLowerCase() !== parent.brand.toLowerCase() ? `${a.brand} ${res}` : res;
};
const accBrandName = (a) => (a.brand && !a.name.toLowerCase().startsWith(a.brand.toLowerCase()) ? `${a.brand} ${a.name}` : a.name);
const looseList = (p) => [...accTally({ acc: p.acc || [] })].map(([a, n]) => `${n > 1 ? `${n}× ` : ''}${accBrandName(accById[a])}`);
const accTy = (a, brand) => (brand && a.brand ? `${a.brand} · ${a.type}` : a.type);
const accList = (it) => [...accTally(it)].map(([a, n]) => `${n > 1 ? `${n}× ` : ''}${accBrandName(accById[a])}`); // brand first: "Chimera OctaPlus 6' Hi Heat"
function mergeInto(p, items) {
  if (items.acc?.length) p.acc = [...(p.acc || []), ...items.acc];
  items.forEach((it) => { const ex = p.items.find((x) => x.id === it.id); if (ex) { ex.qty += it.qty; ex.acc = [...(ex.acc || []), ...(it.acc || [])]; } else p.items.push(JSON.parse(JSON.stringify(it))); });
  touchPkg(p);
}
function addToPkg(p, id, qty = 1) {
  mergeInto(p, [{ id, qty, batt: false, acc: [], note: '' }]);
  tick(); toast(`${byId[id]?.model || 'Light'} added to ${pkgTitle(p)}`, true);
}
// Bottom sheet: pick one of the saved packages (most recent first) or name a new one.
function openPkgPicker({ title, has = () => 0, onPick, cur = '', proj = null }) {
  const el = document.createElement('div');
  el.className = 'sheetwrap';
  // A project dropdown at the top; below it only that project's packages, and "+ New package" asks for a name.
  // `proj` (an id, '' for unfiled) fixes the project: no dropdown.
  const curP = pkgById(cur);
  let pj = proj !== null ? proj : curP ? projOf(curP) || '' : lastProj();
  const rows = () => { const ps = pkgsIn(pj);
    return `${ps.map((p) => { const n = has(p); return `<button class="sopt${p.id === cur ? ' on' : ''}" data-pid="${p.id}">
      <span class="sic">${p.id === cur ? '✓' : pkgFixtures(p)}</span><span><b>${esc(pkgTitle(p))}</b><small>${p.id === cur ? '<span class="pkhas">adding here · </span>' : ''}${pkgFixtures(p)} fixture${pkgFixtures(p) === 1 ? '' : 's'} · ${shortDate(p.updated)}${n ? ` · <span class="pkhas">already has ${n}</span>` : ''}</small></span></button>`; }).join('')}
      ${ps.length ? '' : '<p class="hint pkempty">No orders in this project yet.</p>'}
      <button type="button" class="pkaddnew" data-s="new">+ New order</button>`; };
  el.innerHTML = `<div class="sheet pkpick" role="dialog" aria-label="${esc(title)}">
    <div class="sheethead"><b>${esc(title)}</b><button class="xbtn" data-s="close" aria-label="Close">×</button></div>
    ${proj !== null ? '' : `<label class="pkprojrow"><span class="pklabel">Project</span><select class="pkpsel" id="pkproj" aria-label="Project">${projOptions(pj)}</select></label><div class="pklabel">Orders</div>`}
    <div class="pklist">${rows()}</div>
  </div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('open'));
  const close = () => { el.classList.remove('open'); setTimeout(() => el.remove(), 200); };
  const sel = el.querySelector('#pkproj');
  if (sel) wireProjSelect(sel, (v) => { pj = v; el.querySelector('.pklist').innerHTML = rows(); }, false); // remembered only once a package is picked or made
  el.onclick = async (e) => {
    if (e.target === el || e.target.closest('[data-s="close"]')) return close();
    if (e.target.closest('[data-s="new"]')) {
      const name = await askText({ title: 'New order', placeholder: 'e.g. Main unit', ok: 'Create', hint: pj ? `In ${projTitle(projById(pj))}` : '' });
      if (!name) return;
      close(); onPick(createPkg(name, null, pj), true); return;
    }
    const b = e.target.closest('[data-pid]'); if (!b) return;
    close(); onPick(pkgById(b.dataset.pid), false);
  };
}
// The package that "+ Package" adds to. Shown under the account icon; tap it to switch.
const activePkg = () => pkgById(localStorage.getItem('ls.activePkg') || '') || null;
const setActivePkg = (p) => { try { localStorage.setItem('ls.activePkg', p ? p.id : ''); } catch { /* private mode */ } if (p && projOf(p)) setLastProj(projOf(p)); syncChrome(); };
const pickPkgFor = (id) => {
  const a = activePkg();
  if (a) { addToPkg(a, id); return; }
  openPkgPicker({
    title: `Add ${byId[id].model} to…`,
    has: (p) => p.items.find((x) => x.id === id)?.qty || 0,
    onPick: (p) => { setActivePkg(p); addToPkg(p, id); },
  });
};
// Light card's package cell: "+ Package", or a green − qty + stepper once the light is in the active package.
function pkCellHtml(id, label = 'Order') {
  const a = activePkg(), q = a ? (a.items.find((x) => x.id === id)?.qty || 0) : 0;
  if (!q) return `<button type="button" class="pkcell pkadd" data-act="pkg" data-id="${id}" aria-label="Add to order"><span class="pkl">${label}</span><i></i><span class="pkp">+</span></button>`;
  return `<span class="pkcell pkstep" title="${esc(`${q} in ${pkgTitle(a)}`)}">
    <button type="button" data-act="pkdec" data-id="${id}" aria-label="One less in ${esc(pkgTitle(a))}">−</button>
    <b class="num" aria-label="${q} in order">${q}</b>
    <button type="button" data-act="pkinc" data-id="${id}" aria-label="One more in ${esc(pkgTitle(a))}">+</button></span>`;
}
// Accessories under each light card: opens the Accessories tab for this light (count = how many are in the active package).
function accPanelHtml(l) {
  const accs = compatAccs(l);
  const a = activePkg(), it = a ? a.items.find((x) => x.id === l.id) : null;
  // No accessories on file for this light: offer a note instead (it travels with the light into every list).
  if (!accs.length) return `<div class="accpanel none" data-accfor="${l.id}"><button type="button" class="acctoggle" data-act="lnote" data-id="${l.id}">${it?.note ? `<span class="lnote">Note: ${esc(it.note)}</span>` : 'Add note'}</button></div>`;
  const inPkg = (it?.acc || []).filter((x) => accById[x]).length;
  return `<div class="accpanel" data-accfor="${l.id}">
    <button type="button" class="acctoggle" data-act="accgo" data-id="${l.id}"><span>Accessories</span><i aria-hidden="true">›</i>${inPkg ? `<b class="accin">${inPkg} in order</b>` : ''}</button>
  </div>`;
}
// The one way into Accessories for a light (light page, quick look, package row panel), worded the same everywhere.
function accEntryHtml(l, pid = '') {
  const P = pid ? pkgById(pid) : activePkg(), it = P?.items.find((x) => x.id === l.id), on = it ? accTotal(it) : 0, fit = compatAccs(l).length;
  return `<button type="button" class="sopt accentry" data-act="accgo" data-id="${l.id}"${pid ? ` data-pid="${pid}"` : ''}><span><b>${on ? 'Add more accessories' : 'Add accessories'}</b><small>${on ? `${on} on this light · ` : ''}${fit ? `${fit} fit` : 'Universal ones'}</small></span><i aria-hidden="true">›</i></button>`;
}
// A light's page: the accessories already on this light in the active package, each with − n +.
function inPkgAccHtml(lid) {
  const it = activePkg()?.items.find((x) => x.id === lid);
  return it && accTally(it).size ? `<div class="accinpkg"><div class="k">In ${esc(pkgTitle(activePkg()))}</div>${accRowsHtml(it, 'light')}</div>` : '';
}
function refreshAccPanel(id) {
  const ip = document.getElementById('inpkgacc'); if (ip && currentRoute().name === 'detail' && currentRoute().id === id) ip.innerHTML = inPkgAccHtml(id);
  document.querySelectorAll(`.accpanel[data-accfor="${id}"]`).forEach((el) => { el.outerHTML = accPanelHtml(byId[id]); });
  document.querySelectorAll(`.accentry[data-id="${id}"]`).forEach((el) => { el.outerHTML = accEntryHtml(byId[id], el.dataset.pid || ''); });
}
async function editLightNote(id) {
  const a = activePkg(); if (!a) { chooseActivePkg(); return; }
  let it = a.items.find((x) => x.id === id);
  const note = await askText({ title: `Note for ${byId[id].model}`, placeholder: 'e.g. bring spare bulb, needs 100A feed', value: it?.note || '', ok: 'Save', hint: it ? '' : `Adds 1× ${byId[id].model} to ${pkgTitle(a)}.` });
  if (note === null) return;
  if (!it) { if (!note) return; it = { id, qty: 1, batt: false, acc: [], note: '' }; a.items.push(it); tick(); }
  it.note = note; touchPkg(a); refreshAccPanel(id);
}
function stepAcc(id, aid, d, a = activePkg()) {
  if (!a) { chooseActivePkg(); return; }
  let it = a.items.find((x) => x.id === id);
  if (d > 0) {
    // An accessory rides on its light: adding one to a light that isn't in the package adds the light too.
    if (!it) { it = { id, qty: 1, batt: false, acc: [], note: '' }; a.items.push(it); }
    it.acc = [...(it.acc || []), aid];
    // Bring the speed ring / adapter it needs on this light, as saving from the Accessories tab does.
    const n = addNeededParts(it); if (n) toast(`Added ${partsTxt(bestParts(accById[aid], byId[id]))} for ${byId[id].model}`);
  } else if (it) {
    const i = (it.acc || []).lastIndexOf(aid); if (i >= 0) it.acc.splice(i, 1);
  }
  tick(); touchPkg(a); refreshAccPanel(id);
}
/* Accessory steppers outside the card dropdown (accessory pages, accessory tiles). Each adds to a target:
   the light it's shown for (light page tiles, or an accessory page opened from a light), else the
   order's own Accessories section. */
const accOn = (p, aid) => (p ? p.items.filter((it) => (it.acc || []).includes(aid)).map((it) => [it, accCount(it, aid)]) : []);
const looseCount = (p, aid) => (p?.acc || []).filter((x) => x === aid).length;
const accQty = (aid, lid, p = activePkg()) => { return lid ? accCount(p?.items.find((x) => x.id === lid), aid) : looseCount(p, aid); };
// The light an accessory page was reached from (through any chain of accessory pages), if any:
// a light's own page, or the Accessories tab with a light picked.
function accCtxLight() {
  for (let j = CUR - 1; j >= 0; j--) { const r = currentRoute(HIST[j] || ''); if (r.name === 'acc') continue; return r.name === 'detail' || r.name === 'photo' ? r.id : r.name === 'accs' ? r.lid : ''; }
  return '';
}
function stepAccTo(aid, lid, d, pid = '') {
  const p = pid ? pkgById(pid) : activePkg(); if (!p) { chooseActivePkg(); return; }
  if (lid) { stepAcc(lid, aid, d, p); return; }
  tick();
  if (d > 0) { p.acc = [...(p.acc || []), aid]; }
  else { const i = (p.acc || []).lastIndexOf(aid); if (i < 0) return; p.acc.splice(i, 1); }
  touchPkg(p);
}
// Small stepper on an accessory tile: + alone, or − n + once some are in.
// `pid` pins it to one package (its own Accessories section); otherwise it follows the active package.
function tileStepHtml(aid, lid, pid = '') {
  const n = accQty(aid, lid, pid ? pkgById(pid) : activePkg()), nm = esc(accById[aid].name);
  return `<span class="tstep" data-acc="${aid}" data-lid="${lid}" data-pid="${pid}">${n ? `<span class="pkstep accstep"><button type="button" data-act="tdec" aria-label="One less ${nm}">−</button><b class="num">${n}</b><button type="button" data-act="tinc" aria-label="One more ${nm}">+</button></span>`
    : `<span class="accstep add"><button type="button" data-act="tinc" aria-label="Add ${nm}">+</button></span>`}</span>`;
}
// Accessory tile (light page grid, accessory page parts) with its stepper under the text.
const accTileHtml = (a, lid, extra = '') => `<div class="acc">${favBtn(a.id)}<a class="accmain" href="#/acc/${a.id}"><div class="ai"><img loading="lazy" src="${esc(imgOf(a.id))}" alt=""></div>
  <div class="at"><b>${esc(a.name)}</b>${extra}</div></a><div class="accctl">${tileStepHtml(a.id, lid)}</div></div>`;
// The big stepper on an accessory page.
function accPkHtml(a) {
  const p = activePkg(), lid = accCtxLight(), n = accQty(a.id, lid);
  const on = accOn(p, a.id), loose = looseCount(p, a.id);
  const where = [...on.map(([it, c]) => `<a href="#/light/${it.id}">${esc(byId[it.id].model)}</a>${c > 1 ? ` ×${c}` : ''}`), ...(loose ? [`<a href="#/package/${p.id}">Accessories</a>${loose > 1 ? ` ×${loose}` : ''}`] : [])];
  const target = `<div class="pkwhere">${lid ? `Adds to ${esc(byId[lid].model)}` : `Adds to ${p ? esc(pkgTitle(p)) : 'the order'} · Accessories`}${where.length ? ` · in package: ${where.join(' · ')}` : ''}</div>`;
  if (!n) return `<button type="button" class="pkcell pkadd" data-act="apkinc" data-acc="${a.id}" aria-label="Add ${esc(a.name)} to order"><span class="pkl">Add to order</span><i></i><span class="pkp">+</span></button>${target}`;
  return `<span class="pkcell pkstep" title="${esc(`${n} in ${pkgTitle(p)}`)}">
    <button type="button" data-act="apkdec" data-acc="${a.id}" aria-label="One less ${esc(a.name)}">−</button>
    <b class="num" aria-label="${n} in order">${n}</b>
    <button type="button" data-act="apkinc" data-acc="${a.id}" aria-label="One more ${esc(a.name)}">+</button></span>${target}`;
}
// The package's Accessories section: chips (read-only) or rows with steppers (editable).
function looseHtml(p, editable) {
  const t = [...accTally({ acc: p.acc || [] })]; if (!t.length) return '';
  return `<div class="ptable"><section class="srcgrp loosegrp"><h3 class="srchd"><span class="tag accsrc">Accessories</span><small>Not assigned to a light</small></h3>
    ${editable ? `<div class="looserows">${t.map(([aid, n]) => { const a = accById[aid], nm = esc(a.name);
      // Same row as a light above it: photo, name and type, and the tall + n − stepper on the right.
      return `<div class="pitem pv slim looserow"><div class="rowfg"><a class="pi" href="#/acc/${aid}"><img loading="lazy" src="${esc(imgOf(aid))}" alt=""></a>
        <div class="pbody"><div class="nmrow"><span class="nmwrap"><a class="nm" href="#/acc/${aid}">${esc(a.name)}</a></span></div><div class="meta">${esc(a.brand)} · ${esc(a.type)}</div></div>
        <span class="qcol"><span class="tstep" data-acc="${aid}" data-lid="" data-pid="${p.id}"><span class="stepper sm lq"><button type="button" data-act="tdec" aria-label="One less ${nm}">−</button><span>${n}</span><button type="button" data-act="tinc" aria-label="One more ${nm}">+</button></span></span></span></div></div>`; }).join('')}</div>`
      : `<div class="pitem loose">${accRowsHtml({ acc: p.acc }, false, true)}</div>`}</section></div>`;
}
// End of the package page: every accessory once, with its total across the package and the lights it's on.
// Read-only (quantities change on each light's panel); grouped by type like the PDF's "Accessory totals".
function pkgAccSumHtml(p) {
  const m = new Map(), on = new Map();
  [...p.items.filter((it) => byId[it.id]), { acc: p.acc || [] }].forEach((it) => accTally(it).forEach((n, a) => {
    m.set(a, (m.get(a) || 0) + n); if (it.id) { if (!on.has(a)) on.set(a, []); on.get(a).push(byId[it.id].model); } }));
  if (!m.size) return '';
  const rows = [...m].map(([a, n]) => ({ a, n, x: accById[a] })).sort((u, v) => (u.x.type || '').localeCompare(v.x.type || '') || accBrandName(u.x).localeCompare(accBrandName(v.x)));
  const total = rows.reduce((t, r) => t + r.n, 0), types = new Map();
  rows.forEach((r) => { const k = r.x.type || 'Other'; if (!types.has(k)) types.set(k, []); types.get(k).push(r); });
  return `<div class="section paccsum"><h2>Accessory totals <small>${total} item${total === 1 ? '' : 's'} · ${rows.length} kind${rows.length === 1 ? '' : 's'}</small></h2>
    <div class="box">${[...types].map(([k, rs]) => `<div class="pasty">${esc(k)}</div>${rs.map((r) => { const ls = on.get(r.a) || [];
      return `<a class="pasrow" href="#/acc/${r.a}"><b class="pasq">${r.n}×</b>${IMAGES[r.a] ? `<img loading="lazy" src="${esc(imgOf(r.a))}" alt="">` : '<span class="pasimg"></span>'}<span class="pasn"><span>${esc(accBrandName(r.x))}</span><small>${ls.length ? `On ${esc([...new Set(ls)].join(', '))}` : 'Not on a light'}</small></span><i aria-hidden="true">›</i></a>`; }).join('')}`).join('')}</div></div>`;
}
const refreshAccSum = (p) => { const el = $('#paccsum'); if (!el || el.dataset.pid !== p.id) return; const h = pkgAccSumHtml(p); if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; } };
function stepPkg(id, d) {
  const a = activePkg(); if (!a) return;
  const i = a.items.findIndex((x) => x.id === id); if (i < 0) return;
  a.items[i].qty += d; tick();
  if (a.items[i].qty <= 0) { a.items.splice(i, 1); }
  touchPkg(a);
  if (currentRoute().name === 'accs') AX.refresh?.();
  toast(`${byId[id]?.model || 'Light'} ${d > 0 ? 'added to' : 'removed from'} ${pkgTitle(a)}`, true);
}
const chooseActivePkg = () => openPkgPicker({
  title: 'Add lights to…', cur: activePkg()?.id,
  onPick: (p) => { setActivePkg(p); toast(`Adding lights to ${fullTitle(p)}`); },
});
// Jump to another package (it becomes the one lights are added to).
// Only this project's packages: other projects are reached from the Projects tab.
const switchPkg = () => { const r = currentRoute(), P = (r.id && pkgById(r.id)) || activePkg(), j = P ? projOf(P) : ''; openPkgPicker({
  title: j ? `Orders in ${projTitle(projById(j))}` : 'Go to order', cur: P?.id, proj: j,
  onPick: (p) => { setActivePkg(p); location.hash = `#/package/${p.id}`; },
}); };

// Dropdown under the package name's arrow: the other packages in this project, tap one to go there.
// Set by the package page: what its ⌄ menu's Compare and Clear do.
let PKG_ACTS = null;
function pkgMenu(btn) {
  const old = document.querySelector('.pkmenu'); if (old) { old.remove(); return; }
  const P = pkgById(currentRoute().id); if (!P) return;
  const j = projOf(P), ps = pkgsIn(j);
  const m = document.createElement('div');
  m.className = 'pkmenu'; m.setAttribute('role', 'menu');
  m.innerHTML = `<div class="pkmhead">${j ? esc(projTitle(projById(j))) : 'Not in a project'}</div>
    ${ps.map((p) => `<button role="menuitem" class="pkmi${p === P ? ' on' : ''}" data-pid="${p.id}"><span class="pkmck">${p === P ? '✓' : ''}</span><span class="pkmnm">${esc(pkgTitle(p))}</span><small>${pkgFixtures(p)}</small></button>`).join('')}
    <button role="menuitem" class="pkmi pkmnew" data-new="1"><span class="pkmck">+</span><span class="pkmnm">New order</span></button>
    ${PKG_ACTS?.id === P.id ? `${P.versions.length ? `<button role="menuitem" class="pkmi pkmact" data-pa="cmp"><span class="pkmck">⇄</span><span class="pkmnm">Compare versions</span></button>` : ''}${P.items.length || P.acc?.length ? `<button role="menuitem" class="pkmi pkmact danger" data-pa="clear"><span class="pkmck">⌫</span><span class="pkmnm">Clear list</span></button>` : ''}` : ''}`;
  document.body.appendChild(m);
  const r = btn.getBoundingClientRect(), w = m.offsetWidth;
  m.style.top = `${r.bottom + 6}px`; m.style.left = `${Math.max(8, Math.min(r.left - 12, innerWidth - w - 8))}px`;
  btn.setAttribute('aria-expanded', 'true');
  const close = () => { m.remove(); btn.setAttribute('aria-expanded', 'false'); removeEventListener('pointerdown', out, true); removeEventListener('scroll', close, true); removeEventListener('keydown', esc_); };
  const out = (e) => { if (!m.contains(e.target) && !btn.contains(e.target)) close(); };
  const esc_ = (e) => { if (e.key === 'Escape') close(); };
  addEventListener('pointerdown', out, true); addEventListener('scroll', close, true); addEventListener('keydown', esc_);
  m.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    close();
    if (b.dataset.pa) { PKG_ACTS?.[b.dataset.pa]?.(); return; }
    if (b.dataset.new) {
      const name = await askText({ title: 'New order', placeholder: 'e.g. Main unit', ok: 'Create', hint: j ? `In ${projTitle(projById(j))}` : '' });
      if (!name) return; const np = createPkg(name, null, j); setActivePkg(np); location.hash = `#/package/${np.id}`; return;
    }
    const p = pkgById(b.dataset.pid); if (p && p !== P) { setActivePkg(p); location.hash = `#/package/${p.id}`; }
  };
}

function syncChrome() {
  $('#cmpBadge').textContent = CMP.length || '';
  const ap = activePkg(), chip = $('#actPkg');
  chip.innerHTML = ap ? `<span class="apl">Adding to</span>${projOf(ap) ? `<span class="apj">${esc(projTitle(projById(projOf(ap))))}</span><span class="aps">›</span>` : ''}<b>${esc(pkgTitle(ap))}</b><span class="apc">▾</span>`
    : `<span class="apl">${PKGS.list.length ? 'Choose an order' : 'No order yet'}</span><span class="apc">▾</span>`;
  chip.classList.toggle('none', !ap);
  // Bottom tab that jumps straight to the package being worked on.
  const ct = $('#curPkgTab');
  if (ct) { ct.href = ap ? `#/package/${ap.id}` : '#/package'; ct.title = ap ? `Orders · ${fullTitle(ap)}` : 'Choose an order'; $('#curPkgLab').textContent = 'Orders'; }

  const at = $('#accTab'); if (at) at.href = '#/accessories'; // the tab opens all accessories, no light picked
  const tray = $('#tray');
  const showTray = CMP.length > 0 && currentRoute().name === 'catalog';
  tray.hidden = !showTray;
  document.body.classList.toggle('has-tray', showTray);
  if (showTray) {
    tray.innerHTML = `<div class="thumbs">${CMP.map((id) => `<img src="${esc(imgOf(id))}" alt="${esc(nameTxt(byId[id]))}" title="${esc(nameTxt(byId[id]))}">`).join('')}</div>
      <button class="xbtn" data-act="cmp-clear" aria-label="Clear compare">×</button>
      <a class="btn" href="#/compare">Compare ${CMP.length}</a>`;
  }
  // Light page and accessory page steppers follow the active package too.
  document.querySelectorAll('.bigpk[data-pkl]').forEach((el) => { const h = pkCellHtml(el.dataset.pkl, 'Add to order'); if (el.innerHTML.replace(/\s+/g, ' ') !== h.replace(/\s+/g, ' ')) el.innerHTML = h; });
  document.querySelectorAll('.tstep[data-acc]').forEach((el) => { if (el.closest('.looserow')) return; const h = tileStepHtml(el.dataset.acc, el.dataset.lid, el.dataset.pid); if (el.outerHTML.replace(/\s+/g, ' ') !== h.replace(/\s+/g, ' ')) el.outerHTML = h; });
  // Accessories page: follow a package switched from the header, so counts and saves stay on one package.
  if (currentRoute().name === 'accs' && AX.refresh) {
    const ap2 = activePkg();
    if (AX.pid && ap2 && ap2.id !== AX.pid && AX.pidSet === AX.pid) setTimeout(() => replaceHash(axHash(AX.lid, ap2.id)), 0);
    else if ((ap2?.id || '') !== AX.pkSeen) setTimeout(() => AX.refresh?.(), 0);
  }
  const lo = $('#ploose'); if (lo) { const P = pkgById(lo.dataset.pid); if (P) refreshAccSum(P); if (P) { const h = looseHtml(P, true); if (lo.dataset.h !== h) { lo.innerHTML = h; lo.dataset.h = h; paintLooseDiff(P); } } }
  document.querySelectorAll('.bigpk[data-pka]').forEach((el) => { const h = accPkHtml(accById[el.dataset.pka]); if (el.innerHTML.replace(/\s+/g, ' ') !== h.replace(/\s+/g, ' ')) el.innerHTML = h; });
  document.querySelectorAll('.card').forEach((c) => {
    const on = CMP.includes(c.dataset.id);
    c.classList.toggle('sel', on);
    const b = c.querySelector('[data-act="cmp"]');
    if (b?.classList.contains('card-tick')) b.setAttribute('aria-pressed', on);
    else if (b) { b.classList.toggle('on', on); b.textContent = on ? '✓ Compare' : 'Compare'; }
    const pc = c.querySelector('.pkcell');
    if (pc) { const h = pkCellHtml(c.dataset.id); if (pc.outerHTML.replace(/\s+/g, ' ') !== h.replace(/\s+/g, ' ')) pc.outerHTML = h; }
    const ap = c.querySelector('.accpanel');
    if (ap) { const h = accPanelHtml(byId[c.dataset.id]); if (ap.outerHTML.replace(/\s+/g, ' ') !== h.replace(/\s+/g, ' ')) ap.outerHTML = h; }
  });
}

/* ---------- routing ---------- */
function currentRoute(hash = location.hash) {
  const parts = (hash.replace(/^#\/?/, '') || '').split('/');
  const [a, b] = parts;
  if (a === 'light' && byId[b] && parts[2] === 'photometrics') return { name: 'photo', id: b };
  if (a === 'light' && byId[b]) return { name: 'detail', id: b };
  if (a === 'acc' && accById[b]) return { name: 'acc', id: b };
  if (a === 'accessories') return { name: 'accs', lid: byId[b] ? b : '', pid: parts[2] && pkgById(parts[2]) ? parts[2] : '' };
  if (a === 'compare' && b === 'photometrics') return { name: 'cphoto' };
  if (a === 'compare') return { name: 'compare' };
  if (a === 'account') return { name: 'account' };
  if (a === 'favorites') return { name: 'favs' };
  if (a === 'home') return { name: 'home' };
  if (a === 'project' && b && projById(b)) return { name: 'project', id: b };
  if (a === 'package' && b && pkgById(b)) {
    if (parts[2] === 'v' && pkgById(b).versions.some((v) => v.n === +parts[3])) return { name: 'version', id: b, n: +parts[3] };
    if (parts[2] === 'compare') return { name: 'vdiff', id: b, a: parts[3] || '', b: parts[4] || '' };
    return { name: 'pkgedit', id: b };
  }
  if (a === 'package') return { name: 'package' };
  if (a === 'pkg' && b) return { name: 'shared', data: parts.slice(1).join('/') };
  return { name: 'catalog' };
}
const scrollMem = {};
let lastRouteKey = '';
/* Navigation model
   - Back means "up": every page has a fixed parent (order → its project, project → Projects,
     compare versions → order, photometrics → light), so the label always says where it lands.
   - The one exception is a light page, which goes back to wherever you opened it from.
   - HIST mirrors the browser's own history (each entry is stamped with its index in history.state),
     so when the target is the previous entry Back uses history.back() and the phone's back gesture agrees. */
const normHash = (h) => (h && h !== '#' ? h : '#/');
let HIST = []; try { HIST = JSON.parse(sessionStorage.getItem('ls.hist') || '[]'); } catch { /* private mode */ }
let CUR = -1, REPLACING = false;
// Use instead of location.replace so the history mirror overwrites the current entry rather than adding one.
function replaceHash(h) { if (normHash(h) === normHash(location.hash)) { render(); return; } REPLACING = true; location.replace(h); }
function trackHistory() {
  const key = normHash(location.hash), st = history.state;
  // A replace (replaceHash) always writes a fresh entry state: Safari keeps the old one through location.replace,
  // which could carry a closed sheet's marker onto the page.
  if (st && Number.isInteger(st.ls) && !REPLACING) CUR = st.ls; // moved through history (back / forward)
  else { CUR = REPLACING ? Math.max(CUR, 0) : CUR + 1; HIST.length = CUR; history.replaceState({ ls: CUR }, '', location.href); }
  REPLACING = false;
  HIST[CUR] = key;
  try { sessionStorage.setItem('ls.hist', JSON.stringify(HIST)); } catch { /* private mode */ }
}
function routeLabel(r) {
  return { home: 'Home', favs: 'Favorites', accs: 'Accessories', catalog: 'Lights', detail: r.id && byId[r.id] ? byId[r.id].model : 'Light', acc: r.id && accById[r.id] ? accById[r.id].name : 'Accessory', photo: 'Photometrics', compare: 'Compare', cphoto: 'Compare photometrics', package: 'Projects', pkgedit: r.id && pkgById(r.id) ? pkgTitle(pkgById(r.id)) : 'Order', shared: 'Shared order', account: 'Account',
    project: r.id && projById(r.id) ? projTitle(projById(r.id)) : 'Project', version: `Version ${r.n}`, vdiff: 'Compare versions' }[r.name];
}
const pkgParent = (p) => (p && projOf(p) ? `#/project/${projOf(p)}` : '#/package');
// Where you came from, skipping entries that belong to the same page (this light's photometrics, etc.).
function cameFrom(same) {
  for (let j = CUR - 1; j >= 0; j--) { const h = HIST[j]; if (h && !same(currentRoute(h))) return { hash: h, idx: j }; }
  return null;
}
function backTarget() {
  const r = currentRoute();
  if (r.name === 'compare') return cameFrom((x) => x.name === 'compare' || x.name === 'cphoto') || { hash: '#/' };
  // Accessories goes back to wherever it was opened from (usually the light), else that light, else Lights.
  if (r.name === 'accs') return cameFrom((x) => x.name === 'accs') || { hash: r.lid && byId[r.lid] ? `#/light/${r.lid}` : '#/' };
  if (r.name === 'detail' || r.name === 'acc' || r.name === 'account') {
    // Light and accessory pages go back to wherever they were opened from.
    const same = r.name === 'detail' ? (x) => ['detail', 'photo'].includes(x.name) && x.id === r.id : (x) => x.name === r.name && x.id === r.id;
    return cameFrom(same) || { hash: r.name === 'account' ? '#/package' : '#/' };
  }
  const up = r.name === 'photo' ? `#/light/${r.id}`
    : r.name === 'cphoto' ? '#/compare'
    : r.name === 'vdiff' || r.name === 'version' ? `#/package/${r.id}`
    : r.name === 'pkgedit' ? pkgParent(pkgById(r.id))
    : r.name === 'project' ? '#/package' : r.name === 'favs' ? '#/account' : '#/';
  return HIST[CUR - 1] === up ? { hash: up, idx: CUR - 1 } : { hash: up };
}
function goBack() {
  const t = backTarget();
  if (Number.isInteger(t.idx) && HIST[t.idx] === t.hash) history.go(t.idx - CUR); else location.hash = t.hash;
}
// Done goes the same place as Back: Compare → where you came from, Compare photometrics → Compare.
const DONE_BTN = '<button type="button" class="btn small donebtn" data-act="back">Done</button>';
const backBtn = () => `<button class="back" data-act="back">‹ ${esc(routeLabel(currentRoute(backTarget().hash)))}</button>`;
// The active package is the green tab's home page: show where it lives instead of a Back that seems to leave the tab.
function crumbsHtml(p) {
  const j = projOf(p) ? projById(projOf(p)) : null;
  return `<nav class="crumbs" aria-label="Location"><a href="#/package">Projects</a>${j ? `<span>›</span><a href="#/project/${j.id}">${esc(projTitle(j))}</a>` : ''}</nav>`;
}
// Path at the top of a project: Projects › Project name.
const projCrumbsHtml = (J) => `<nav class="crumbs" aria-label="Location"><a href="#/package">Projects</a><span>›</span><b aria-current="page">${esc(projTitle(J))}</b></nav>`;
function render() {
  const r = currentRoute();
  const key = location.hash || '#/';
  trackHistory();
  if (!['accs', 'acc', 'pkgedit'].includes(r.name)) ROW_REOPEN = null;
  const view = $('#view');
  if (lastRouteKey) scrollMem[lastRouteKey] = window.scrollY;
  view.onclick = null; view.onchange = null; document.body.classList.remove('has-axtray'); view.style.transform = ''; view.style.transition = ''; view.ontouchstart = view.ontouchmove = view.ontouchend = view.ontouchcancel = view.onmousedown = null; 
  // Signed out: everything except a shared package link shows the sign-in screen.
  const gated = needsLogin() && r.name !== 'shared';
  document.body.classList.toggle('gated', gated);
  if (gated) { renderAccount(view, r, true); syncChrome(); window.scrollTo(0, 0); lastRouteKey = key; return; }
  ({ home: renderHome, accs: renderAccs, catalog: renderCatalog, detail: renderDetail, acc: renderAcc, photo: renderPhoto, compare: renderCompare, cphoto: renderCphoto, package: renderPackages, pkgedit: renderPackage, shared: renderShared, account: renderAccount, favs: renderFavs, project: renderProject, version: renderVersion, vdiff: renderVdiff })[r.name](view, r);
  // Any package screen (opened from a project or from the tab) lights up the Packages tab.
  const inCur = ['pkgedit', 'version', 'vdiff'].includes(r.name);
  const tabOf = inCur ? 'pkgedit' : ({ accs: 'accs', catalog: 'lights', detail: 'lights', acc: 'lights', photo: 'lights', compare: 'compare', cphoto: 'compare', package: 'package', pkgedit: 'package', shared: 'package', account: '', favs: '', home: '', project: 'package', version: 'package', vdiff: 'package' })[r.name];
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('on', a.dataset.tab === tabOf));
  syncChrome();
  window.scrollTo(0, scrollMem[key] || 0);
  lastRouteKey = key;
}

/* ---------- home ---------- */
// The landing page: the workflow as nested boxes — a project holds packages, a package holds lights,
// a light carries accessories. Each level's header is a big tap target into that part of the app.
const HOME_ICO = {
  proj: '<path d="M4 8h16v12H4zM9 8V5h6v3M4 12h16"/>',
  pkg: '<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7"/>',
  light: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V17h5v-1.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z"/>',
  acc: '<path d="M7 10 16.5 3.5v17L7 14zM6.5 12H3"/><rect x="16.5" y="3.5" width="4" height="17" rx="1" fill="currentColor" fill-opacity=".35"/><path d="M11.75 17.5 10 21M11.75 17.5 13.5 21"/>',
};
// Home: the four levels nested like the real thing — a project holds orders, an order holds lights, a light
// holds accessories. Each level is its own tappable row.
const HOME_STEPS = [
  { k: 'proj', t: 'Projects', d: 'The job', ex: 'a commercial, a series' },
  { k: 'pkg', t: 'Orders', d: 'One per unit or location', ex: 'Main unit, 2nd unit, Stage' },
  { k: 'light', t: 'Lights', d: 'Fixtures in the order', ex: 'SkyPanel, ARRI M90, Aputure XT52' },
  { k: 'acc', t: 'Accessories', d: 'What goes on each light', ex: 'softboxes, grids, rings' },
];
function renderHome(view) {
  const P = activePkg();
  const href = { proj: '#/package', pkg: P ? `#/package/${P.id}` : '#/package', light: '#/', acc: '#/accessories' };
  const ico = (k) => `<span class="hmico"><svg viewBox="0 0 24 24" aria-hidden="true">${HOME_ICO[k]}</svg></span>`;
  const level = (i) => {
    const st = HOME_STEPS[i]; if (!st) return '';
    return `<div class="hlvl h-${st.k}" style="--i:${i}"><a class="hlhead" href="${href[st.k]}">${ico(st.k)}<span class="htx"><b>${st.t}</b><small>${st.d}</small></span><i aria-hidden="true">›</i></a>${level(i + 1)}</div>`;
  };
  view.innerHTML = `<div class="home v2">
    <div class="hhero"><span class="hbeam" aria-hidden="true"></span>
      <h1 class="htitle"><span>LIGHTING</span><span>ORDER</span></h1>
      <p class="hsub">Put your lighting in order.<br>And put your lighting order in.</p>
    </div>
    <div class="hnest">${level(0)}</div>
  </div>`;
}

/* ---------- catalog ---------- */
// Emitter mixes, best color rendition first: ranked by the average published TLCI (then CRI) of the
// lights in this catalog that use each mix. RGB+ (mix not published) goes last. The "Emitter type" sort
// follows the same order, then bi-color, daylight, tungsten.
const EMITTERS = [
  ['8-CH', 'NANLUX Nebula C8, ETC Lustr X8 · avg TLCI 98'], ['RGBWW', 'RGB + warm & cool white · avg TLCI 97'],
  ['BLAIR', 'Aputure: blue, lime, amber, indigo, red · avg TLCI 97'], ['RGBACL', 'RGB + amber, cyan, lime · avg TLCI 95'],
  ['6-CH', 'LiteGear Spectrum, ARRI Orbiter, Elation KL Panel · avg TLCI 94'], ['RGBMA', 'Astera Titan, Elation KL / FUZE: RGB + mint, amber · avg TLCI 94'],
  ['4-CH', 'NANLITE Nebula C4 · avg TLCI 94'], ['MSL', 'Robe multi-spectral LED · avg TLCI 93'],
  ['RGBWL', 'RGB + white, lime · avg TLCI 86'], ['RGBAL', 'RGB + amber, lime (some add white or UV) · avg TLCI 84'],
  ['RGBW', 'RGB + white · avg TLCI 83'], ['7-CH', 'ETC x7 (Lustr+ / Lustr) · CRI 90–93, no TLCI'],
  ['RGBL', 'RGB + lime: ETC ColorSource, LED wash movers · avg TLCI 70'], ['RGBIL', 'ETC ColorSource V: RGB + indigo, lime · TLCI 68'],
  ['CMY', 'White LED / lamp / laser + CMY flags (moving heads) · avg TLCI 62'], ['RGBA', 'RGB + amber · no TLCI published'],
  ['RGB+', 'RGB only, or mix not published'],
];
const EMIT_RANK = Object.fromEntries([...EMITTERS.map((e) => e[0]), 'bicolor', 'daylight', 'tungsten'].map((k, i) => [k, i]));
const emitRank = (l) => EMIT_RANK[l.color === 'fullcolor' ? emitter(l) : l.color] ?? 99;
// Filter chips that carry the same colors as the card tags.
const CHIPCLS = {
  source: { LED: 'led', HMI: 'hmi', Tungsten: 'tung' },
  color: { daylight: 'day', bicolor: 'bi', fullcolor: 'full', tungsten: 't32' },
  emit: Object.fromEntries(EMITTERS.map(([k]) => [k, 'full'])),
  cct: { hi10000: 'k10', hi15000: 'k15', hi20000: 'k20', lo2700: 'k27', lo2000: 'k20w' },
};
const GROUPS = [
  { k: 'fav', label: 'Favorites', opts: [['on', '♥ Favorites']] },
  { k: 'tier', label: 'Brightness', opts: TIERS.slice(1).map((t) => [String(t.n), t.label, t.eq]) },
  // Brands come from the data, A–Z (case-insensitive), so new brands appear in order automatically.
  { k: 'brand', label: 'Brand', opts: [...new Set(LIGHTS.map((l) => l.brand))].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })).map((b) => [b, b]) },
  { k: 'form', label: 'Type', opts: Object.entries(FORM) },
  { k: 'source', label: 'Source', opts: [['Tungsten', 'Tungsten', '3200K'], ['HMI', 'HMI', 'daylight'], ['LED', 'LED', 'varies by fixture']] },
  { k: 'color', label: 'Color', opts: [['tungsten', 'Tungsten', '3200K'], ['bicolor', 'Bi-color', 'tungsten ↔ daylight'], ['daylight', 'Daylight', '5600K fixed'], ['fullcolor', 'Full color', 'CCT + RGB / gels']] },
  { k: 'cct', label: 'Color temperature range', opts: [['lo2000', '2,000K or warmer', 'candle / sodium vapor'], ['lo2700', 'Down to 2,700K', 'household tungsten'], ['hi10000', 'Up to 10,000K+', 'overcast / blue hour'], ['hi15000', 'Up to 15,000K+', 'deep shade blue'], ['hi20000', 'Up to 20,000K+', 'extreme blue / moonlight']] },
  { k: 'emit', label: 'Emitter type (full color)', opts: EMITTERS.map(([k, hint]) => [k, k, hint]) },
  { k: 'wt', label: 'Size / weight (head)', opts: WCLS.map((w) => [w.k, w.label, w.hint]) },
  { k: 'pwr', label: 'Power', opts: [['batt', 'Runs on battery'], ['house', 'House circuit OK', '≤ 16A @ 120V'], ['distro', 'Needs distro', '> 16A @ 120V']] },
  { k: 'feat', label: 'Must have', opts: [['wx', 'Weather-resistant', 'IP54 or better'], ['crmx', 'Wireless DMX', 'CRMX built in'], ['photo', 'Published photometrics'], ['moving', 'Moving head', 'motorized pan / tilt'], ['pixels', 'Pixel control', '2+ addressable zones']] },
];
const SORTS = {
  bright: ['Brightest first', (a, b) => b.tier - a.tier || (lux3(b) ?? 0) - (lux3(a) ?? 0) || b.powerW - a.powerW],
  dim: ['Dimmest first', (a, b) => a.tier - b.tier || (lux3(a) ?? 0) - (lux3(b) ?? 0) || a.powerW - b.powerW],
  output: ['Measured output @ 3 m', (a, b) => (lux3(b) ?? -1) - (lux3(a) ?? -1)],
  light: ['Lightest first', (a, b) => (weightKg(a) ?? 1e9) - (weightKg(b) ?? 1e9)],
  power: ['Lowest power draw', (a, b) => a.powerW - b.powerW],
  emit: ['Emitter type', (a, b) => emitRank(a) - emitRank(b) || b.tier - a.tier || (lux3(b) ?? 0) - (lux3(a) ?? 0)],
  cri: ['Best color fidelity', (a, b) => ((b.tlci ?? b.cri ?? 0) - (a.tlci ?? a.cri ?? 0))],
  name: ['Brand & model', (a, b) => a.brand.localeCompare(b.brand) || a.model.localeCompare(b.model, undefined, { numeric: true })],
};

// Pixel control: a count of independently controllable pixels / zones, true when the maker states it without a count.
const pixStr = (l) => (l.pixels === true ? 'Yes' : l.pixels ? `${l.pixels.toLocaleString()} ${l.pixels === 1 ? 'zone' : 'zones'}` : 'No');

function matches(l) {
  const q = F.q.trim().toLowerCase();
  if (q) {
    const hay = `${l.brand} ${l.series || ''} ${l.model} ${l.subtitle || ''} ${l.source} ${colorName(l)} ${FORM[l.form]}`.toLowerCase();
    if (!q.split(/\s+/).every((w) => hay.includes(w))) return false;
  }
  if (F.fav.length && !FAVS.has(l.id)) return false;
  if (F.brand.length && !F.brand.includes(l.brand)) return false;
  if (F.tier.length && !F.tier.includes(String(l.tier))) return false;
  if (F.color.length && !F.color.includes(l.color)) return false;
  if (F.emit.length && !(l.color === 'fullcolor' && F.emit.includes(emitter(l)))) return false;
  if (F.source.length && !F.source.includes(l.source)) return false;
  if (F.form.length && !F.form.includes(l.form)) return false;
  if (F.wt.length && !F.wt.includes(wClass(l))) return false;
  if (F.pwr.length) {
    const ok = F.pwr.some((p) => (p === 'batt' && l.battery) || (p === 'house' && ampsOf(l) <= CIRCUIT_A) || (p === 'distro' && ampsOf(l) > CIRCUIT_A));
    if (!ok) return false;
  }
  for (const c of F.cct) { // every chosen range must be reachable
    const k = +c.slice(2);
    if (c.startsWith('hi') ? l.cct[1] < k : l.cct[0] > k) return false;
  }
  for (const f of F.feat) {
    if (f === 'wx' && !weatherOK(l)) return false;
    if (f === 'crmx' && !l.control.some((c) => /CRMX/.test(c))) return false;
    if (f === 'photo' && !l.photo.length) return false;
    if (f === 'moving' && !l.moving) return false;
    if (f === 'pixels' && !l.pixels) return false;
  }
  return true;
}
// Tier and source have their own buttons above the results, so they aren't counted in or listed under Filters.
const QUICK_GROUPS = []; // every filter lives in the Filters panel (source first, as the big TUNG / HMI / LED buttons)
const activeFilterCount = () => GROUPS.reduce((n, g) => n + (QUICK_GROUPS.includes(g.k) ? 0 : F[g.k].length), 0);
const saveF = () => save('ls.filters', F);

// Short output figure for cards: "432k fc" at the reference distance (same rounding as the output chip).
function outShort(l) {
  const lx = lux3(l); if (lx == null) return '';
  const v = atRef(lx), n = fc() ? v / LUX_FC : v;
  const num = n < 10 ? n.toFixed(1) : n < 1000 ? String(Math.round(n)) : `${+(n / 1000).toFixed(n < 9950 ? 1 : 0)}k`;
  return `${num} ${fc() ? 'fc' : 'lux'}`;
}
// A light in the catalog: photo, name, colour pills, one output figure and the package button.
// Everything else (compare, favourite, beam, weight, power, accessories) is one tap away in its quick look.
function card(l) {
  const o = outShort(l);
  return `<article class="card slim" data-id="${l.id}">
    <button type="button" class="card-tick" data-act="cmp" data-id="${l.id}" aria-label="Compare" aria-pressed="${CMP.includes(l.id)}"><span aria-hidden="true">✓</span></button>
    <a class="card-img" href="#/light/${l.id}" data-ql="${l.id}"><img loading="lazy" src="${esc(imgOf(l.id))}" alt="">${l.powerW ? `<span class="cwatt" aria-label="${esc(fmtW(l.powerW))} draw">${esc(fmtW(l.powerW))}</span>` : ''}</a>
    <a class="card-body" href="#/light/${l.id}" data-ql="${l.id}">
      <span class="brand">${esc(l.brand)}</span>
      <span class="model">${esc(l.model)}${lenTag(l)}</span>
      <span class="cline">${tags(l)}</span>
      ${o ? `<span class="cout num" aria-label="${esc(`Output ${o} ${at3()}`)}">${bigNum(o)} <small>${esc(at3())}</small></span>` : ''}
    </a>
    <div class="card-actions one">${pkCellHtml(l.id)}</div>
  </article>`;
}

// Quick look: a half-height sheet over the list with everything that used to crowd the card.
// Drag it up for the rest, down to close; "Full details" opens the light's page as before.
function quickLook(id) {
  const l = byId[id]; if (!l) return;
  const lx = lux3(l), w = weightKg(l);
  const el = document.createElement('div');
  el.className = 'sheetwrap detents';
  const cmpLabel = () => (CMP.includes(id) ? '✓ In compare' : 'Add to compare');
  el.innerHTML = `<div class="sheet ql" role="dialog" aria-label="${esc(nameTxt(l))}">
    <div class="qlhead"><span><span class="brand">${esc(l.brand)}${l.series && l.series !== l.model ? ` · ${esc(l.series)}` : ''}</span>
      <b class="qlname">${esc(l.model)}${lenTag(l)}</b></span>
      <span class="qlhbtns">${favBtn(id)}<button class="xbtn" data-s="close" aria-label="Close">×</button></span></div>
    <a class="qlimg" href="#/light/${id}"><img src="${esc(imgOf(id))}" alt=""></a>
    <div class="qltags">${tags(l)}${FORM[l.form] ? `<span class="ctype">${esc(FORM[l.form])}</span>` : ''}</div>
    <div class="actions qlacts"><div class="bigpk" data-pkl="${id}">${pkCellHtml(id, 'Add to order')}</div>
      <button class="btn ghost" data-act="cmp" data-id="${id}" data-ql-cmp>${cmpLabel()}</button></div>
    <div class="qlstats">
      <div class="qlstat wide"><small>Output ${esc(at3())}</small><b class="num">${lx != null ? bigNum(fmtAt3(lx)) : '—'}</b>${bars(l.tier, false, true)}</div>
      <div class="qlstat"><small>Power</small><b class="num">${esc(fmtW(l.powerW))}</b><span class="faint" title="${ampsOf(l).toFixed(1)} A @ 120V">${l.battery ? 'Battery or AC' : `${ampsOf(l).toFixed(1)} A`}</span></div>
      ${colorTile(l)}
      <div class="qlstat"><small>Weight</small><b class="num">${w != null ? esc(fmtKg(w)) : '—'}</b><span class="faint">${l.boxKg ? `+ ${esc(fmtKg(l.boxKg))} box` : 'head'}</span></div>
    </div>
    <div class="qllinks">${accEntryHtml(l)}${compatAccs(l).length ? '' : accPanelHtml(l)}
      <a class="sopt" href="#/light/${id}"><span><b>Full details</b><small>Photometrics, specs, closest matches</small></span><i>›</i></a></div>
  </div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('open'));
  let done = false;
  const close = () => { if (done) return; done = true; removeEventListener('hashchange', close); el.classList.remove('open'); setTimeout(() => el.remove(), 250); };
  addEventListener('hashchange', close); // Accessories / Full details move to another page: the sheet goes with it
  el.addEventListener('click', (e) => {
    if (e.target === el || e.target.closest('[data-s="close"]')) return close();
    // Compare is handled by the page-wide handler; refresh this sheet's label after it runs.
    if (e.target.closest('[data-ql-cmp]')) setTimeout(() => { const b = el.querySelector('[data-ql-cmp]'); if (b) b.textContent = cmpLabel(); });
  });
}

// "11,196 fc" → big figure with the unit set smaller and dimmer (Flighty-style headline number).
const bigNum = (txt) => esc(txt).replace(/\s+([^\s\d][^\s]*)$/, ' <span class="unit">$1</span>');

// Brightness in the Filters panel: an icon (beam strength, 1–6) plus the shortest tungsten / HMI equivalent.
const TIER_SHORT = { 1: '150–300W', 2: '650W–1K', 3: '2K · 575W HMI', 4: '5K · 1.2K HMI', 5: '2.5–4K HMI', 6: '6–18K HMI' };
const tierIco = (n) => `<svg class="tierico" viewBox="0 0 44 24" aria-hidden="true">${[0, 1, 2, 3, 4, 5].map((i) => { const h = 6 + i * 3.4; return `<rect x="${2 + i * 7}" y="${22 - h}" width="5" height="${h}" rx="1.6" class="${i < n ? 'f' : ''}"/>`; }).join('')}</svg>`;
function renderCatalog(view) {
  view.innerHTML = `
    <div class="searchrow">
      <label class="search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
        <input id="q" type="search" placeholder="Search lights…" value="${esc(F.q)}" autocomplete="off" enterkeyhint="search"></label>
    </div>
    <div class="resultbar">
      <span class="fleft"><button class="fbtn" id="ftoggle" type="button" aria-haspopup="dialog">
        <svg viewBox="0 0 24 24"><path d="M4 6h16M7 12h10M10 18h4"/></svg>Filters <span class="countpill" id="fcount"></span></button>
        <span class="active" id="active" hidden></span></span>
      <span style="display:flex;gap:6px;align-items:center">
        <select id="sort" aria-label="Sort">${Object.entries(SORTS).map(([k, [lab]]) => `<option value="${k}"${F.sort === k ? ' selected' : ''}>${lab}</option>`).join('')}</select>
        <button type="button" class="iconbtn" id="vtoggle" aria-label="Toggle grid or list">${F.view === 'grid'
          ? '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></svg>'
          : '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/></svg>'}</button>
      </span>
    </div>
    <div class="filters" id="filters" hidden>
      <div class="fgroup ffav"><div class="opts"><button type="button" class="chip" data-g="fav" data-v="on">♥ Favorites</button></div></div>
      <div class="fgroup fsrcg"><div class="srcbar">${[['Tungsten', 'TUNG'], ['HMI', 'HMI'], ['LED', 'LED']].map(([v, lab]) => `<button type="button" class="chip tc ${CHIPCLS.source[v]}" data-g="source" data-v="${v}" aria-label="${v} only">${lab}</button>`).join('')}</div></div>
      ${GROUPS.filter((g) => g.k !== 'source' && g.k !== 'fav').map((g) => `<div class="fgroup${g.k === 'tier' ? ' ftier' : ''}">${g.k === 'fav' ? '' : `<h4>${esc(g.label)}</h4>`}<div class="opts">
        ${g.k === 'tier' ? g.opts.map(([v, lab]) => `<button type="button" class="chip tierchip" data-g="tier" data-v="${esc(v)}" aria-label="${esc(lab)} (${esc(TIER_SHORT[v])})" title="${esc(lab)}">${tierIco(+v)}<small>${esc(TIER_SHORT[v])}</small></button>`).join('')
        : g.opts.map(([v, lab, hint]) => `<button type="button" class="chip${CHIPCLS[g.k]?.[v] ? ` tc ${CHIPCLS[g.k][v]}` : ''}" data-g="${g.k}" data-v="${esc(v)}">${esc(lab)}${hint ? `<small>${esc(hint)}</small>` : ''}</button>`).join('')}
      </div></div>`).join('')}
      <div class="foot"><button type="button" class="linkbtn" id="fclear">Clear all</button><button type="button" class="btn" id="fdone">Show lights</button></div>
    </div>
    <div class="rcount muted" id="rcount"></div>
    <div id="results" class="grid${F.view === 'list' ? ' list' : ''}"></div>`;

  const refresh = () => {
    const list = LIGHTS.filter(matches).sort(SORTS[F.sort][1]);
    $('#results').innerHTML = list.length ? list.map(card).join('')
      : `<div class="empty" style="grid-column:1/-1">No lights match.<br><button class="linkbtn" data-act="fclear">Clear filters</button></div>`;
    $('#rcount').textContent = `${list.length} light${list.length === 1 ? '' : 's'}`;
    $('#fdone').textContent = list.length ? `Show ${list.length} light${list.length === 1 ? '' : 's'}` : 'No lights match';
    const n = activeFilterCount(); $('#fcount').textContent = n || ''; $('#fcount').hidden = !n;
    // Summary of every selection (source first), in accent color; tap one to remove it.
    const sel = [GROUPS.find((g) => g.k === 'source'), ...GROUPS.filter((g) => g.k !== 'source')].flatMap((g) => F[g.k].map((v) => [g.k, v, (g.opts.find((o) => o[0] === v) || [v, v])[1]]));
    const q = F.q.trim();
    $('#active').hidden = !sel.length && !q;
    $('#active').innerHTML = (q ? `<button type="button" class="afilter" data-rm-q="1" aria-label="Clear search ${esc(q)}">“${esc(q)}”<span aria-hidden="true">×</span></button>` : '') + sel.map(([g, v, lab]) => `<button type="button" class="afilter" data-rm-g="${g}" data-rm-v="${esc(v)}" aria-label="Remove filter ${esc(lab)}">${esc(lab)}<span aria-hidden="true">×</span></button>`).join('')
      + (sel.length || q ? '<button type="button" class="afilter clear" data-act="fclear">Clear all</button>' : '');
    [...view.querySelectorAll('.chip[data-g]'), ...$('#filters').querySelectorAll('.chip[data-g]')].forEach((c) => c.classList.toggle('on', F[c.dataset.g].includes(c.dataset.v)));
    syncChrome(); saveF();
  };
  const clearAll = () => { GROUPS.forEach((g) => { F[g.k] = []; }); F.q = ''; $('#q').value = ''; refresh(); };

  $('#q').addEventListener('input', (e) => { F.q = e.target.value; refresh(); });
  $('#q').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
  // More filters: the same filter groups, in a sheet over the list; the button at the bottom shows
  // how many lights match as you tap, and closes the sheet.
  $('#ftoggle').onclick = () => {
    const panel = $('#filters'), home = panel.parentNode, next = panel.nextSibling;
    const el = document.createElement('div');
    el.className = 'sheetwrap';
    el.innerHTML = `<div class="sheet fsheet" role="dialog" aria-label="Filters"><div class="sheethead"><b>Filters</b><button class="xbtn" data-s="close" aria-label="Close">×</button></div></div>`;
    el.firstChild.appendChild(panel); panel.hidden = false;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('open'));
    $('#ftoggle').classList.add('on');
    let done = false;
    const close = () => {
      if (done) return; done = true; removeEventListener('hashchange', close);
      el.classList.remove('open'); $('#ftoggle')?.classList.remove('on');
      setTimeout(() => { panel.hidden = true; if (home.isConnected) home.insertBefore(panel, next); el.remove(); }, 250);
    };
    addEventListener('hashchange', close);
    el.onclick = (e) => {
      if (e.target === el || e.target.closest('[data-s="close"], #fdone')) return close();
      const c = e.target.closest('.chip[data-g]');
      if (c) { const arr = F[c.dataset.g]; const i = arr.indexOf(c.dataset.v); if (i >= 0) arr.splice(i, 1); else arr.push(c.dataset.v); refresh(); }
    };
  };
  $('#fclear').onclick = clearAll;
  $('#sort').onchange = (e) => { F.sort = e.target.value; refresh(); };
  $('#vtoggle').onclick = () => { F.view = F.view === 'grid' ? 'list' : 'grid'; saveF(); renderCatalog(view); };
  view.onclick = (e) => {
    const ql = e.target.closest('[data-ql]');
    if (ql && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) { e.preventDefault(); quickLook(ql.dataset.ql); return; }
    const c = e.target.closest('.chip[data-g]');
    if (c) { const arr = F[c.dataset.g]; const i = arr.indexOf(c.dataset.v); if (i >= 0) arr.splice(i, 1); else arr.push(c.dataset.v); refresh(); }
    if (e.target.closest('[data-rm-q]')) { F.q = ''; $('#q').value = ''; refresh(); return; }
    const rm = e.target.closest('[data-rm-g]');
    if (rm) { const arr = F[rm.dataset.rmG]; const i = arr.indexOf(rm.dataset.rmV); if (i >= 0) arr.splice(i, 1); refresh(); }
    if (e.target.closest('[data-act="fclear"]')) clearAll();
  };
  refresh();
  pinCatalogBars();
}

// Every pinned header sits right under the top bar, whose height changes (Adding-to pill, wrapping).
{ const tb = document.querySelector('.topbar');
  if (tb) new ResizeObserver(() => document.documentElement.style.setProperty('--hdr-h', `${Math.floor(tb.getBoundingClientRect().height)}px`)).observe(tb); }
// A page header is pinned only while it leaves most of the screen for the list (the accessories
// filters on a phone would cover half of it); taller ones scroll away as normal.
{ const fitPin = () => {
    let tot = 0;
    document.querySelectorAll('.pinhead').forEach((p, i) => {
      // Rounded down from the real height: a fraction rounded up left a 1px gap that showed the page through.
      const h = Math.floor(p.getBoundingClientRect().height); tot += h; p.classList.toggle('nopin', tot > innerHeight * 0.45);
      if (i === 0) document.documentElement.style.setProperty('--pin1-h', p.classList.contains('nopin') ? '0px' : `${h}px`);
      if (p.classList.contains('lhead') || p.classList.contains('phpin')) document.documentElement.style.setProperty('--lhead-h', p.classList.contains('nopin') ? '0px' : `${h}px`);
    });
  };
  const v = document.getElementById('view'); if (v) new ResizeObserver(fitPin).observe(v);
  addEventListener('resize', fitPin); }
// Search row and filter/sort row stay pinned under the top bar while scrolling.
// Their sticky offsets come from the live heights of the bars above them.
let pinRO = null;
function pinCatalogBars() {
  const root = document.documentElement.style;
  const hdr = $('.topbar'), srch = $('.searchrow'), rbar = $('.resultbar');
  if (!hdr || !srch || !rbar) return;
  const measure = () => {
    root.setProperty("--hdr-h", `${Math.floor(hdr.getBoundingClientRect().height)}px`);
    root.setProperty("--srch-h", `${Math.floor(srch.getBoundingClientRect().height)}px`);
    onPinScroll();
  };
  pinRO?.disconnect();
  pinRO = new ResizeObserver(measure);
  pinRO.observe(hdr); pinRO.observe(srch);
  measure();
}
function onPinScroll() {
  const rbar = $('.resultbar'), srch = $('.searchrow');
  if (!rbar || !srch) return;
  const stuckAt = srch.getBoundingClientRect().bottom;
  rbar.classList.toggle('stuck', rbar.getBoundingClientRect().top <= stuckAt + 1 && window.scrollY > 0);
}
window.addEventListener('scroll', onPinScroll, { passive: true });

/* ---------- detail ---------- */
const ISOS = [100, 200, 400, 640, 800, 1280, 1600, 2500, 3200, 6400];
const STOPS = [1.4, 1.6, 1.8, 2, 2.2, 2.5, 2.8, 3.2, 3.5, 4, 4.5, 5, 5.6, 6.3, 7.1, 8, 9, 10, 11, 13, 14, 16, 18, 20, 22]; // ⅓ stops
const FPSS = [24, 25, 30, 48, 60, 72, 96, 120, 140, 200, 240, 300, 400, 500, 600, 700, 800];
// Camera settings and the light level they need: one row on the page; tapping it opens the full set of
// controls in a pull-up panel. The settings are shared, so a change shows on every page.
function expoRowHtml() {
  const need = Math.round(fc() ? luxNeeded() / LUX_FC : luxNeeded());
  return `<button type="button" class="exporow" data-act="expoopen" aria-haspopup="dialog"><span class="exneed"><small>Need</small><b class="num">${need.toLocaleString()} <span class="unit">${fc() ? 'fc' : 'lux'}</span></b></span>
    <span class="exset">${SET.need > 0 ? '<b>Your typed-in level</b>' : `<b>T${SET.t} · ISO ${SET.iso}</b>`}<small>${SET.need > 0 ? `Camera at T${SET.t} · ISO ${SET.iso}` : `${SET.fps} fps · ${SET.ang}° shutter`}</small></span><i aria-hidden="true">›</i></button>`;
}
function openExpoSheet(rerender, live) {
  const el = document.createElement('div');
  el.className = 'sheetwrap';
  const body = () => { const lv = live?.();
    return `<div class="sheet exsheet" role="dialog" aria-label="Camera and light level"><div class="sheethead"><b>Camera and light level</b><button class="xbtn" data-s="close" aria-label="Close">×</button></div>
      ${lv ? `<div class="dslive"><span>${lv.label}</span><b class="num">${bigNum(lv.fig)}</b></div>${lv.sub ? `<p class="exsub">${lv.sub}</p>` : ''}` : ''}
      ${expoControls()}
      <p class="exnote">Change the camera and the level it needs is worked out, or type the level you want and the camera follows.</p>
      <div class="dsfoot"><button type="button" class="btn dsdone" data-s="close">Done</button></div></div>`; };
  el.innerHTML = body();
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('open'));
  let done = false;
  const close = () => { if (done) return; done = true; removeEventListener('hashchange', close); el.classList.remove('open'); setTimeout(() => el.remove(), 250); };
  addEventListener('hashchange', close);
  el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-s="close"]')) close(); });
  const redraw = () => { rerender(); const sh = el.firstElementChild, t = document.createElement('div'); t.innerHTML = body(); sh.replaceChildren(...t.firstElementChild.childNodes); bindExpo(sh, redraw); };
  bindExpo(el.firstElementChild, redraw);
}
function expoControls(extra = '') {
  const sel = (id, vals, cur, fmt) => `<select data-set="${id}">${vals.map((v) => `<option value="${v}"${v === cur ? ' selected' : ''}>${fmt(v)}</option>`).join('')}</select>`;
  return `<div class="expo">
    <label>ISO ${sel('iso', ISOS, SET.iso, (v) => v)}</label>
    <label>T-stop ${sel('t', STOPS, SET.t, (v) => `T${v}`)}</label>
    <label>fps ${sel('fps', FPSS, SET.fps, (v) => v)}</label>
    <label>Shutter ${sel('ang', [90, 144, 172.8, 180, 360], SET.ang, (v) => `${v}°`)}</label>
    <span class="lu"><span>Units</span><span class="seg"><button type="button" data-lu="fc" class="${fc() ? 'on' : ''}">fc</button><button type="button" data-lu="lux" class="${fc() ? '' : 'on'}">lux</button></span></span>
    ${extra}
    <label class="need"><span class="needh">${SET.need > 0 ? '<button type="button" class="needauto" data-act="needauto">↺ auto</button> ' : ''}Need</span>
      <span class="needin"><input class="num${SET.need > 0 ? ' ov' : ''}" type="number" inputmode="decimal" min="0" step="any" data-need value="${Math.round(fc() ? luxNeeded() / LUX_FC : luxNeeded())}" aria-label="Light level needed"><i>${fc() ? 'fc' : 'lux'}</i></span></label>
  </div>`;
}
// Match the camera to a typed-in light level: pick the T-stop that exposes it correctly at the
// current ISO; if that runs past the widest or tightest stop, move the ISO (nearest to the current one) until it fits.
function fitExpo(lux) {
  const tStop = (iso) => Math.sqrt((lux * shutterT() * iso) / 250);
  const fits = (n) => n >= STOPS[0] * 2 ** -(1 / 12) && n <= STOPS[STOPS.length - 1] * 2 ** (1 / 12);
  const base = SET.baseIso || SET.iso; // the ISO the user picked, so it comes back once the level allows
  let iso = base;
  if (!fits(tStop(iso))) {
    const ok = ISOS.filter((i) => fits(tStop(i)));
    if (ok.length) iso = ok.reduce((b, i) => (Math.abs(Math.log(i / base)) < Math.abs(Math.log(b / base)) ? i : b));
    else iso = tStop(base) > STOPS[STOPS.length - 1] ? ISOS[0] : ISOS[ISOS.length - 1];
  }
  const n = tStop(iso);
  SET.iso = iso;
  SET.t = STOPS.reduce((b, x) => (Math.abs(Math.log(x / n)) < Math.abs(Math.log(b / n)) ? x : b));
}
// On phones each exposure dropdown is only as wide as the value it shows (not its longest option),
// so all the settings fit on one line.
let fitCtx = null;
function fitExpoSelects(root) {
  if (!matchMedia('(max-width: 619px)').matches) { root.querySelectorAll('.expo select').forEach((s) => { s.style.width = ''; }); return; }
  fitCtx = fitCtx || document.createElement('canvas').getContext('2d');
  root.querySelectorAll('.expo select').forEach((s) => {
    const cs = getComputedStyle(s); fitCtx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth);
    s.style.width = `${Math.ceil(fitCtx.measureText(s.options[s.selectedIndex]?.text || '').width + pad + 2)}px`;
  });
  root.querySelectorAll('.expo [data-need]').forEach((i) => { i.style.width = `${Math.max(2, String(i.value).length) * 0.62 + 0.9}em`; });
}
addEventListener('resize', () => fitExpoSelects(document));
function bindExpo(root, rerender, live = null) {
  const eo = root.querySelector('[data-act="expoopen"]');
  if (eo) { eo.onclick = () => openExpoSheet(rerender, live); return; }
  fitExpoSelects(root);
  root.querySelectorAll('select[data-set]').forEach((s) => {
    s.onchange = () => { SET[s.dataset.set] = +s.value; if (s.dataset.set === 'iso') SET.baseIso = +s.value; delete SET.need; save('ls.set', SET); rerender(); };
  });
  root.querySelectorAll('[data-lu]').forEach((b) => { b.onclick = () => { SET.lu = b.dataset.lu; save('ls.set', SET); rerender(); }; });
  const ni = root.querySelector('[data-need]');
  if (ni) ni.addEventListener('input', () => fitExpoSelects(root));
  if (ni) {
    ni.onfocus = () => ni.select();
    ni.onkeydown = (e) => { if (e.key === 'Enter') ni.blur(); };
    ni.onchange = () => {
      const v = parseFloat(ni.value);
      if (v > 0) { SET.need = fc() ? v * LUX_FC : v; fitExpo(SET.need); } else delete SET.need;
      save('ls.set', SET); rerender();
    };
  }
  const na = root.querySelector('[data-act="needauto"]');
  if (na) na.onclick = (e) => { e.preventDefault(); delete SET.need; save('ls.set', SET); rerender(); };
}

// Extra manufacturer specs ("More" under Specs) live in data/more.js, loaded on first use.
let moreLoading = false;
function moreHtml(id) {
  if (!window.MORE) {
    if (!moreLoading) {
      moreLoading = true;
      const s = document.createElement('script');
      s.src = 'data/more.js';
      s.onload = () => { const slot = document.getElementById('moreslot'); if (slot && slot.dataset.id) { slot.innerHTML = moreHtml(slot.dataset.id); specTogFit(); } };
      s.onerror = () => { moreLoading = false; };
      document.head.appendChild(s);
    }
    return '';
  }
  const secs = window.MORE[id] || [];
  if (!secs.length) return '';
  return `<div class="kv">${secs.map(([k, v]) => `<div class="k">${esc(k)}</div><div>${esc(v).replace(/\n/g, '<br>')}</div>`).join('')}</div>`;
}
// Specs show the first rows; one "All specs" button opens the rest and the maker's extra specs together.
// Hidden when there turns out to be nothing more to show.
function specTogFit() {
  const t = document.querySelector('[data-kvtog]'), more = document.querySelector('.kvmore'); if (!t || !more) return;
  t.hidden = !more.querySelector('.kv > div') && !!window.MORE;
}

// Specs on a light's page: the first few rows, the rest behind "All N specs" (stays open between lights).
const SPEC_SHOWN = 5;
let SPECS_OPEN = false;
function renderDetail(view, { id }) {
  const l = byId[id];
  const t = TIERS[l.tier];
  const accs = compatAccs(l, true);
  const ax = (f) => (isApprox(l, f) ? ' <span class="approx" title="Approximate">≈</span>' : '');
  const kv = [
    ['Source', `${l.source} · ${FORM[l.form]}`],
    ['Color', colorStr(l)],
    ['CRI / TLCI', [l.cri, l.tlci].map((v) => v ?? '—').join(' / ') + (l.tm30 ? ` · TM-30 Rf ${l.tm30}` : '')],
    l.gm ? ['Green / magenta', esc(l.gm)] : null,
    l.engine ? ['Light engine', esc(l.engine) + ax('engine')] : null,
    ['Power draw', `${fmtW(l.powerW)}${l.source === 'HMI' ? ' lamp' : ''} · ${ampsOf(l).toFixed(1)} A @ 120V`],
    ['Battery', l.battery ? esc(l.battery) : 'No — AC only'],
    ['Head weight', `${fmtKg(weightKg(l))}${ax('headKg')}${l.headKg == null && l.systemKg ? ' (system)' : ''}`],
    ['Control box / ballast', `${l.boxKg ? fmtKg(l.boxKg) : '—'}${ax('boxKg')}`],
    ['Weather rating', esc(l.ip || '—')],
    ['Fan noise', l.noise != null ? `${l.noise} dBA` : '—'],
    l.lengthMm ? ['Length', `${esc(lenStr(l))} (${l.lengthMm.toLocaleString()} mm)`] : null,
    ['Beam / optics', esc(l.beam || '—')],
    ['Mount', esc(l.mount.join(', '))],
    ['Control', esc(l.control.join(', '))],
    ['Pixel control', pixStr(l)],
  ].filter(Boolean);

  const photoRows = l.photo.map((p) => {
    const lx = norm3(p);
    return `<tr class="${p.std ? 'std' : ''}"><td>${esc(p.c)}<span class="faint" style="display:block;font-size:11px">${p.src ? `${esc(p.via || 'Published')}: ${esc(p.src)}` : p.d !== 3 ? `≈ converted from ${p.lux.toLocaleString()} lux @ ${p.d} m` : `${p.lux.toLocaleString()} lux @ 3 m`}</span></td>
      <td class="n num">${fmtAt3(lx)}</td><td class="n num">${fmtDist(throwM(lx))}</td></tr>`;
  }).join('');

  const catGroups = (list) => { const g = {}; ACC_CATS.forEach((c) => { const x = list.filter((a) => accCat(a) === c); if (x.length) g[c] = x; }); return g; };
  // Closest matches of the same source first, then the other two sources (HMI → LED, Tungsten; Tungsten → LED, HMI; LED → HMI, Tungsten).
  const OTHER_SRC = { HMI: ['LED', 'Tungsten'], Tungsten: ['LED', 'HMI'], LED: ['HMI', 'Tungsten'] };
  const matchSets = [l.source, ...(OTHER_SRC[l.source] || [])].map((src) => ({ src, list: closestMatches(l, MAX_CMP - 1, src) })).filter((g) => g.list.length);
  const curSrc = matchSets.some((g) => g.src === CMP_SRC[l.id]) ? CMP_SRC[l.id] : matchSets[0]?.src;
  const matchRow = (m) => `<div class="match">
          <a class="mi" href="#/light/${m.l.id}"><img loading="lazy" src="${esc(imgOf(m.l.id))}" alt=""></a>
          <a class="mt" href="#/light/${m.l.id}"><span class="faint">${esc(m.l.brand)}</span> <b>${esc(m.l.model)}</b>${lenTag(m.l)}
            <span class="mo ${Math.abs(m.stops) < 0.25 ? 'same' : ''}">${stopsStr(m.stops)}</span>
            <span class="mc"><span class="${m.type === 0 ? 'same' : ''}">${esc(FORM[m.l.form])}</span> · ${fidelity(m.l) != null ? `${m.l.tlci != null ? 'TLCI' : 'CRI'} ${fidelity(m.l)}` : 'Fidelity n/a'}</span>
            <span class="mc">${esc(colorName(m.l))} ${esc(cctStr(m.l))}</span>${cctBar(m.l, l)}</a>
          <button class="btn small ghost" data-act="cmp" data-id="${m.l.id}">${CMP.includes(m.l.id) ? '✓' : '+'} Compare</button>
        </div>`;

  view.innerHTML = `
    <div class="pinhead lback">${backBtn()}</div>
    <div class="hero">
      <div class="hero-img"><img src="${esc(imgOf(l.id))}" alt="${esc(l.model)}"></div>
      <div class="hero-info">
        <div class="pinhead pin2 lhead">
        <div class="brand">${esc(l.brand)}${l.series && l.series !== l.model ? ` · ${esc(l.series)}` : ''}</div>
        <h1>${esc(l.model)}${lenTag(l)}</h1>
        ${l.subtitle ? `<div class="sub">${esc(l.subtitle)}</div>` : ''}
        <div class="herotags">${tags(l)}</div>
        <div class="ltype">${esc(FORM[l.form])}</div>
        </div>
        <div class="qlstats hstats">
          <div class="qlstat wide"><small>Output ${esc(at3())}</small><b class="num">${lux3(l) != null ? bigNum(fmtAt3(lux3(l))) : '—'}</b>${bars(l.tier, false, true)}</div>
          <div class="qlstat"><small>Power</small><b class="num">${esc(fmtW(l.powerW))}</b><span class="faint" title="${ampsOf(l).toFixed(1)} A @ 120V">${l.battery ? 'Battery or AC' : `${ampsOf(l).toFixed(1)} A`}</span></div>
          ${colorTile(l)}
          <div class="qlstat"><small>Weight</small><b class="num">${weightKg(l) != null ? esc(fmtKg(weightKg(l))) : '—'}</b><span class="faint">${l.boxKg ? `+ ${esc(fmtKg(l.boxKg))} box` : 'head'}</span></div>
        </div>
        <div class="tierbox"><div class="tierhd">Brightness</div>${bars(l.tier, true)}<p><b style="color:var(--text)">${esc(t.eq)}.</b></p>${l.use ? `<p class="use">${esc(l.use)}</p>` : `<p>${esc(t.use)}</p>`}</div>
        <div class="pinhead lacts">
        <div class="actions">
          <div class="bigpk" data-pkl="${l.id}">${pkCellHtml(l.id, 'Add to order')}</div>
          <button class="btn ghost" data-act="cmp" data-id="${l.id}">${CMP.includes(l.id) ? '✓ In compare' : 'Add to compare'}</button>
        </div>
        </div>
        ${l.photo.length ? `<a class="sopt phrow phtop" href="#/light/${l.id}/photometrics"><span><b>${PHOTO_ICON}Full photometrics</b><small>Every distance, modifiers, beam size</small></span><i aria-hidden="true">›</i></a>` : ''}
      </div>
    </div>

    <div class="section"><h2>Output & throw</h2>${expoRowHtml()}<div class="box" id="expoBox">
      ${l.photo.length ? `<table class="ptable"><thead><tr><th>Configuration</th><th class="n">${imp() ? '@ 10 ft' : '@ 3 m'}</th><th class="n">${fmtLux(luxNeeded())} at*</th></tr></thead><tbody>${photoRows}</tbody></table>
        <div class="note">* Farthest distance the center of the beam still gives ${fmtLux(luxNeeded())} — ${SET.need > 0 ? 'your typed-in target' : `enough for ${expoTxt()}`}. No diffusion. ★ = manufacturer's standard configuration.</div>`
        : `<div class="note">${esc(l.brand)} doesn't publish a single photometric figure for this fixture in our dataset. ${l.brand === 'ARRI' ? 'Use the ARRI Photometric app for exact numbers.' : 'Check the manufacturer photometric chart.'} Brightness tier is based on power and source type.</div>`}
    </div>
    </div>

    <div class="section"><h2>Specs</h2><div class="box"><div class="kv">${kv.slice(0, SPEC_SHOWN).map(([k, v]) => `<div class="k">${k}</div><div>${v}</div>`).join('')}</div>
      <div class="kvmore"${SPECS_OPEN ? '' : ' hidden'}>${kv.length > SPEC_SHOWN ? `<div class="kv">${kv.slice(SPEC_SHOWN).map(([k, v]) => `<div class="k">${k}</div><div>${v}</div>`).join('')}</div>` : ''}<div id="moreslot" data-id="${l.id}">${moreHtml(l.id)}</div></div>
      <button type="button" class="kvtog${SPECS_OPEN ? ' on' : ''}" data-kvtog aria-expanded="${SPECS_OPEN}"><span>${SPECS_OPEN ? 'Fewer specs' : 'All specs'}</span><i aria-hidden="true">›</i></button>
      ${l.notes ? `<div class="note">${esc(l.notes)}</div>` : ''}
      ${(l.approx || []).length ? `<div class="note"><span class="approx">≈</span> Approximate — not in the manufacturer's spec sheet.</div>` : ''}
      <div class="note"><a href="${esc(l.url)}" target="_blank" rel="noopener" style="color:var(--accent)">Manufacturer page ↗</a></div>
    </div></div>

    <div class="section"><h2>Accessories & modifiers (${accs.length})</h2><div class="box accsum">
      ${accs.length ? '' : '<div class="note">No dedicated modifiers in our list yet — universal ones are in the Accessories tab.</div>'}
      <div id="inpkgacc">${inPkgAccHtml(l.id)}</div>
      ${accEntryHtml(l)}
    </div></div>

    ${matchSets.length ? `<div class="section cmpfold${CMP_OPEN ? ' open' : ''}" id="cmpSec"><h2 class="cmph2"><button type="button" class="cmptog" aria-expanded="${CMP_OPEN}" aria-label="${CMP_OPEN ? 'Hide' : 'Show'} closest comparison"><i aria-hidden="true">▸</i></button>Closest
      <span class="cmpsw" role="tablist">${matchSets.map((g) => `<button type="button" role="tab" class="chip tc ${CHIPCLS.source[g.src]}${g.src === curSrc ? ' on' : ''}" data-src="${g.src}" aria-selected="${g.src === curSrc}">${g.src === 'Tungsten' ? 'TUNG' : g.src}</button>`).join('')}</span>
      comparison</h2>
      <div class="cmpbody"${CMP_OPEN ? '' : ' hidden'}>
      ${matchSets.map((g) => `<div class="cmpset" data-src="${g.src}"${g.src === curSrc ? '' : ' hidden'}>
        <div class="box"><div class="match me">${cctBar(l)}<span class="faint">${esc(nameTxt(l))} · ${esc(FORM[l.form])} · ${fidelity(l) != null ? `${l.tlci != null ? 'TLCI' : 'CRI'} ${fidelity(l)}` : 'fidelity n/a'} · ${esc(cctStr(l))}</span></div>${g.list.map(matchRow).join('')}</div>
        <button class="btn" style="width:100%;margin-top:10px" data-act="cmp-set" data-ids="${[l.id, ...g.list.map((m) => m.l.id)].join(',')}">Compare ${esc(l.model)} with these ${g.list.length}</button>
      </div>`).join('')}
    </div></div>` : ''}`;

  // Closest comparison starts folded; the arrow (or the heading, or picking a source) opens it.
  const cs = view.querySelector('#cmpSec');
  const setCmpOpen = (on) => { CMP_OPEN = on; cs.classList.toggle('open', on); cs.querySelector('.cmpbody').hidden = !on; const t = cs.querySelector('.cmptog'); t.setAttribute('aria-expanded', on); t.setAttribute('aria-label', `${on ? 'Hide' : 'Show'} closest comparison`); };
  if (cs) cs.querySelector('.cmph2').addEventListener('click', (e) => { if (e.target.closest('[data-src]')) { setCmpOpen(true); return; } setCmpOpen(!CMP_OPEN); });
  const sw = view.querySelector('.cmpsw');
  if (sw) sw.addEventListener('click', (e) => {
    const b = e.target.closest('[data-src]'); if (!b) return;
    CMP_SRC[l.id] = b.dataset.src;
    sw.querySelectorAll('[data-src]').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); });
    view.querySelectorAll('.cmpset').forEach((x) => { x.hidden = x.dataset.src !== b.dataset.src; });
  });
  specTogFit();
  const kt = view.querySelector('[data-kvtog]');
  if (kt) kt.onclick = () => {
    SPECS_OPEN = !SPECS_OPEN; view.querySelector('.kvmore').hidden = !SPECS_OPEN;
    kt.classList.toggle('on', SPECS_OPEN); kt.setAttribute('aria-expanded', SPECS_OPEN);
    kt.querySelector('span').textContent = SPECS_OPEN ? 'Fewer specs' : 'All specs';
  };
  // The panel shows the standard configuration's output and throw as the settings change.
  const stdP = l.photo.find((q) => q.std) || l.photo[0];
  bindExpo(view, () => { const y = window.scrollY; renderDetail(view, { id }); window.scrollTo(0, y); },
    stdP ? () => ({ label: `${esc(stdP.c)} reaches`, fig: fmtDist(throwM(norm3(stdP))), sub: `at ${esc(fmtLux(luxNeeded()))} · ${esc(fmtAt3(norm3(stdP)))} ${esc(at3())}` }) : null);
}

/* ---------- photometrics ---------- */
const PHOTO_ICON = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h3M4 6l2 2M4 18l2-2M10 5l10 3v8l-10 3z"/></svg>';
const DISTS_FT = [5, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 125, 150, 200];
const DISTS_M = [1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60];
const beamAngle = (p) => { const m = /(\d+(?:\.\d+)?)\s*°/.exec(p.c); return m ? +m[1] : null; };
const PH = { cfg: {}, sort: localStorage.getItem('ls.dsort') === 'stops' ? 'stops' : 'cat' };
// Approximate center-beam loss in stops for common diffusion, grid cloth, silks and ND.
// Real loss depends on distance to the source and how far the diffusion sits from it.
const DIFF_GROUPS = [
  ['Frost', [
    ['hamp', 'Hampshire Frost', 0.3], ['lopal', 'Light Opal', 0.3], ['opal', 'Opal Frost', 0.5],
    ['qsf', '¼ Soft Frost', 0.5], ['hsf', '½ Soft Frost', 0.75], ['fsf', 'Full Soft Frost', 1.5],
    ['hfrost', 'Hollywood Frost', 0.5], ['tfrost', 'Tough Frost', 1], ['216', 'Full White (216)', 1.5],
  ]],
  ['White diffusion', [
    ['qwd', '¼ White Diff (251)', 0.5], ['hwd', '½ White Diff (250)', 1], ['tspun', 'Tough Spun', 1],
    ['qspun', '¼ Tough Spun', 0.5], ['lwd', 'Light Tough Frost', 0.5],
  ]],
  ['Grid cloth', [
    ['qgrid', '¼ Grid', 0.75], ['lgrid', 'Light Grid', 1.25], ['hgrid', '½ Grid', 1.5], ['grid', 'Full Grid', 2],
    ['bgrid', 'Bleached Grid', 2.25],
  ]],
  ['Silks & cloth', [
    ['qsilk', '¼ Silk', 0.33], ['hsilk', '½ Silk', 0.67], ['csilk', 'Full Silk (China)', 1],
    ['silent', 'Silent Frost', 1], ['magic', 'Magic Cloth', 1.5],
    ['bmus', 'Bleached Muslin', 2], ['umus', 'Unbleached Muslin', 2.5],
  ]],
];
const DIFF = Object.fromEntries(DIFF_GROUPS.flatMap(([, xs]) => xs.map(([k, n, s]) => [k, { n, s }])));
const DSTACK = loadArr('ls.diff').filter((k) => DIFF[k]);
const saveDiff = () => save('ls.diff', DSTACK);
// Each app launch starts fresh: no modifiers, and the Need level back on auto (worked out from the camera settings).
DSTACK.length = 0; saveDiff();
if (SET.need) { delete SET.need; if (SET.baseIso) SET.iso = SET.baseIso; save('ls.set', SET); }
const fmtStop = (s) => (Math.round(s * 100) / 100).toString().replace(/^0\./, '.');

/* Accessory page: photo, what it fits (by how well), its parts, and the maker's specs.
   Works for any entry in data/accessories.js; specs, tables, features and manuals come from
   data/acc-specs.js (loaded on first open) when we have them. */
let accSpecsLoading = false;
function accSpecs(id) {
  if (window.ACCSPECS) return window.ACCSPECS[id] || {};
  if (!accSpecsLoading) {
    accSpecsLoading = true;
    const s = document.createElement('script');
    s.src = 'data/acc-specs.js';
    s.onload = () => { const r = currentRoute(); if (r.name === 'acc') { const y = window.scrollY; render(); window.scrollTo(0, y); } };
    s.onerror = () => { accSpecsLoading = false; };
    document.head.appendChild(s);
  }
  return null;
}
function renderAcc(view, { id }) {
  const a = accById[id], sp = accSpecs(id);
  // Every light it works with, split the same way as the card dropdown, plus the ones the maker warns off.
  const fitGroups = [[], [], [], []], avoid = (a.avoid || []).map((x) => byId[x]).filter(Boolean);
  LIGHTS.forEach((l) => { if (compatAccs(l, true).includes(a)) fitGroups[Math.min(3, accFit(a, l) ?? 2)].push(l); });
  // Lights it reaches through a ring or adapter name the part(s) it needs on that light.
  const lightRow = (l) => { const pp = fitGroups[3].includes(l) ? bestParts(a, l) : [];
    return `<a class="accfit" href="#/light/${l.id}"><img loading="lazy" src="${esc(imgOf(l.id))}" alt=""><span><small>${esc(l.brand)}</small><b>${esc(l.model)}</b>${pp.length ? `<small class="accvia">+ ${esc(partsTxt(pp))}</small>` : ''}</span></a>`; };
  const fitSec = (title, note, list) => (list.length ? `<div class="accgroup"><h3>${title} <span class="faint">(${list.length})</span></h3>${note ? `<p class="note accnote">${note}</p>` : ''}<div class="accfits">${list.map(lightRow).join('')}</div></div>` : '');
  const tile = (x) => accTileHtml(x, accCtxLight(), `<span>${esc(x.type)}</span>`);
  const parents = (a.for || []).map((x) => accById[x]).filter(Boolean);
  const parts = ACCS.filter((x) => x.for?.includes(a.id));
  const facts = [
    ['Brand', esc(a.brand)],
    ['Type', esc(a.type) + (a.cat ? ` · ${esc(a.cat)}` : '')],
    a.mount ? ['Mount', esc(a.mount) + (a.maxW ? ` · lights up to ${fmtW(a.maxW)}` : '')] : null,
    a.sku ? ['SKU', esc(a.sku)] : null,
    a.disc ? ['Status', 'Discontinued by the maker'] : null,
  ].filter(Boolean);
  const specGroups = {};
  (sp?.specs || []).forEach(([g, k, v]) => { (specGroups[g || 'Specifications'] = specGroups[g || 'Specifications'] || []).push([k, v]); });
  const nl = (v) => esc(v).replace(/\n/g, '<br>');
  const src = { wizard: `${esc(a.brand)}'s compatibility wizard`, name: 'the product name', manual: 'our own list', guide: `${esc(a.brand)}'s accessory guide and catalog` }[a.src];
  view.innerHTML = `
    <div class="pinhead lback solo">${backBtn()}</div>
    <div class="hero">
      <div class="hero-img"><img src="${esc(imgOf(a.id))}" alt="${esc(a.name)}"></div>
      <div>
        <div class="brand">${esc(a.brand)} · ${esc(a.cat || a.type)}</div>
        <div class="acch1"><h1>${esc(a.name)}</h1>${favBtn(a.id)}</div>
        ${a.desc ? `<div class="sub">${esc(a.desc)}</div>` : ''}
        <div class="acctags">${[a.type, a.mount && `${a.mount} mount`, a.disc && 'Discontinued'].filter(Boolean).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>
        <div class="actions">
          <div class="bigpk" data-pka="${a.id}">${accPkHtml(a)}</div>
        </div>
      </div>
    </div>

    ${sp?.full?.length ? `<div class="section"><h2>About</h2><div class="box"><div class="accabout">${sp.full.map((p) => `<p>${esc(p)}</p>`).join('')}</div></div></div>` : ''}

    <div class="section"><h2>Works with</h2>
      ${fitGroups.some((g) => g.length) || avoid.length ? `
        ${fitSec('Made for', '', fitGroups[0])}
        ${fitSec('Compatible', `${esc(a.brand)} lists it as fitting these, though it was built for another light.`, fitGroups[1])}
        ${fitSec(a.mount ? `Also fits by ${esc(a.mount)} mount` : 'Also fits', a.mount ? 'Same mount, not on the maker\'s list — check weight and heat.' : 'Matched by front size — check the fit before ordering.', fitGroups[2])}
        ${fitSec('With a speed ring or adapter', '(added for you when you pick it in the Accessories tab)', fitGroups[3])}
        ${fitSec('Don\'t use with', `${esc(a.brand)} says not to use it with these.`, avoid)}
        ${src ? `<p class="note accnote">Matches from ${src}.</p>` : ''}`
        : `<div class="box"><div class="note">${parents.length ? `Fits the ${parents.map((x) => esc(x.name)).join(', ')} — see below.` : 'Not matched to a light in our list.'}</div></div>`}
    </div>

    ${parents.length ? `<div class="section"><h2>Part of</h2><div class="accgrid">${parents.map(tile).join('')}</div></div>` : ''}
    ${parts.length ? `<div class="section"><h2>Parts & add-ons (${parts.length})</h2><div class="accgrid">${parts.map(tile).join('')}</div></div>` : ''}

    <div class="section"><h2>Specs</h2><div class="box"><div class="kv">
      ${facts.map(([k, v]) => `<div class="k">${k}</div><div>${v}</div>`).join('')}
      ${Object.entries(specGroups).map(([g, rows]) => `<div class="kvh">${esc(g)}</div>${rows.map(([k, v]) => `<div class="k">${esc(k || g)}</div><div>${nl(v)}</div>`).join('')}`).join('')}
    </div>${sp === null ? '<div class="note">Loading specs…</div>' : !Object.keys(specGroups).length ? `<div class="note">${esc(a.brand)} doesn't publish a spec table for this item.</div>` : ''}
      ${a.url ? `<div class="note"><a href="${esc(a.url)}" target="_blank" rel="noopener" style="color:var(--accent)">Manufacturer page ↗</a></div>` : ''}</div></div>

    ${(sp?.tables || []).map((t) => `<div class="section"><h2>${esc(t.t || 'Data')}</h2><div class="box accscroll"><table class="ptable acctable">
      <thead><tr>${t.h.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
      <tbody>${t.r.map((row) => `<tr>${row.map((c) => `<td>${nl(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`).join('')}

    ${sp?.feat?.length ? `<div class="section"><h2>Features</h2><div class="box"><div class="accabout">${sp.feat.map(([h, b]) => `<p>${h ? `<b>${esc(h)}</b><br>` : ''}${esc(b)}</p>`).join('')}</div></div></div>` : ''}

    ${sp?.docs?.length ? `<div class="section"><h2>Manuals & documents</h2><div class="box">${sp.docs.map(([t, u]) => `<a class="accdoc" href="${esc(u)}" target="_blank" rel="noopener">${esc(t)} ↗</a>`).join('')}</div></div>` : ''}`;
}

// Modifiers: one row on the page (what is in the stack, and the stops it costs); tapping it opens a pull-up
// panel with every diffusion / grid / silk, where the stack is built. The page underneath updates as you tap.
const diffChips = () => (PH.sort === 'stops' ? [['Lightest to heaviest', DIFF_GROUPS.flatMap(([, xs]) => xs).sort((a, b) => a[2] - b[2])]] : DIFF_GROUPS)
  .map(([g, xs]) => `<div class="dgroup"><div class="dgh">${esc(g)}</div><div class="opts">${xs.map(([k, n, st]) => { const c = DSTACK.filter((x) => x === k).length; return c
    ? `<span class="chip on dsel"><button type="button" class="dstep" data-ddec="${k}" aria-label="One less ${esc(n)}">−</button><span class="dname">${esc(n)} <span class="num faint">−${fmtStop(st)}</span>${c > 1 ? ` <b>×${c}</b>` : ''}</span><button type="button" class="dstep" data-dadd="${k}" aria-label="One more ${esc(n)}">+</button><button type="button" class="dstep dx" data-dx="${k}" aria-label="Remove ${esc(n)}">×</button></span>`
    : `<button type="button" class="chip" data-dadd="${k}">${esc(n)} <span class="num faint">−${fmtStop(st)}</span></button>`; }).join('')}</div></div>`).join('');
const diffNames = () => { const m = new Map(); DSTACK.forEach((k) => m.set(k, (m.get(k) || 0) + 1)); return [...m].map(([k, c]) => `${DIFF[k].n}${c > 1 ? ` ×${c}` : ''}`).join(', '); };
function diffBoxHtml(dStops) {
  return `<div class="section"><h2>Modifiers</h2>
    <button type="button" class="sopt dopen" data-act="dopen" aria-haspopup="dialog"><span class="dotxt"><b>${DSTACK.length ? esc(diffNames()) : 'None'}</b><small>${DSTACK.length ? 'Tap to change' : 'Add diffusion, grid or silk'}</small></span>${dStops ? `<span class="dtot num">−${fmtStop(dStops)} stops</span>` : ''}<i aria-hidden="true">›</i></button></div>`;
}
function bindDiff(view, rerender, live = null) {
  view.querySelector('[data-act="dopen"]').onclick = () => openDiffSheet(rerender, live);
}
function openDiffSheet(rerender, live) {
  const el = document.createElement('div');
  el.className = 'sheetwrap detents';
  const body = () => { const st = DSTACK.reduce((a, k) => a + DIFF[k].s, 0);
    return `<div class="sheet dsheet" role="dialog" aria-label="Modifiers">
      <div class="sheethead"><b>Modifiers</b><span class="dshb">${DSTACK.length ? '<button type="button" class="linkbtn" data-dclr>Clear</button>' : ''}<button class="xbtn" data-s="close" aria-label="Close">×</button></span></div>
      <div class="dslive"><span class="num">${st ? `−${fmtStop(st)} stops` : 'No modifiers'}</span>${live ? `<b class="num">${bigNum(live())} <small>${esc(at3())}</small></b>` : ''}</div>
      <div class="dsort"><span class="seg" aria-label="Sort"><button type="button" data-dsort="cat" class="${PH.sort === 'cat' ? 'on' : ''}">By type</button><button type="button" data-dsort="stops" class="${PH.sort === 'stops' ? 'on' : ''}">By strength</button></span></div>
      ${diffChips()}
      <div class="dsfoot"><button type="button" class="btn dsdone" data-s="close">Done${live ? ` · ${esc(live())}` : ''}</button></div>
    </div>`; };
  el.innerHTML = body();
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('open'));
  let done = false;
  const close = () => { if (done) return; done = true; removeEventListener('hashchange', close); el.classList.remove('open'); setTimeout(() => el.remove(), 250); };
  addEventListener('hashchange', close);
  const redraw = () => { const sh = el.firstElementChild, y = sh.scrollTop, t = document.createElement('div'); t.innerHTML = body(); sh.replaceChildren(...t.firstElementChild.childNodes); sh.scrollTop = y; };
  el.addEventListener('click', (e) => {
    if (e.target === el || e.target.closest('[data-s="close"]')) return close();
    const b = e.target.closest('[data-dadd], [data-ddec], [data-dx], [data-dsort], [data-dclr]'); if (!b) return;
    const d = b.dataset;
    if (d.dadd) DSTACK.push(d.dadd);
    else if (d.ddec) { const i = DSTACK.lastIndexOf(d.ddec); if (i >= 0) DSTACK.splice(i, 1); }
    else if (d.dx) { for (let i = DSTACK.length - 1; i >= 0; i--) if (DSTACK[i] === d.dx) DSTACK.splice(i, 1); }
    else if (d.dsort) { PH.sort = d.dsort; localStorage.setItem('ls.dsort', PH.sort); redraw(); return; }
    else if ('dclr' in d) DSTACK.length = 0;
    saveDiff(); rerender(); redraw();
  });
}

function renderPhoto(view, { id }) {
  const l = byId[id];
  if (!l.photo.length) { replaceHash(`#/light/${id}`); return; }
  const stdIdx = Math.max(0, l.photo.findIndex((p) => p.std));
  const ci = Math.min(PH.cfg[id] ?? stdIdx, l.photo.length - 1);
  const p = l.photo[ci];
  const dStops = DSTACK.reduce((a, k) => a + DIFF[k].s, 0);
  const dk = 2 ** -dStops; // light left after the diffusion stack
  const l3 = norm3(p) * dk, need = luxNeeded(), thr = throwM(l3);
  const ang = dStops ? null : beamAngle(p); // diffusion spreads the beam, so the angle no longer applies
  const dists = (imp() ? DISTS_FT.map((f) => f / M_FT) : DISTS_M);
  // Show distances from close-up to a little past the throw distance (at least 6 rows).
  let rows = dists.filter((d) => d <= Math.max(thr * 1.6, dists[5]));
  if (rows.length < 6) rows = dists.slice(0, 6);
  const maxLux = l3 * (3 / rows[0]) ** 2;
  const logPos = (x) => Math.max(0, Math.min(100, (Math.log(x) - Math.log(maxLux / 1000)) / (Math.log(maxLux) - Math.log(maxLux / 1000)) * 100));
  const needPos = logPos(need);
  const fmtD = (m) => (imp() ? `${Math.round(m * M_FT)} ft` : `${m} m`);

  const table = rows.map((d) => {
    const lx = l3 * (3 / d) ** 2, ok = lx >= need;
    const stopsOver = Math.log2(lx / need);
    const dia = ang ? 2 * d * Math.tan((ang * Math.PI) / 360) : null;
    return `<tr class="${ok ? 'ok' : 'low'}">
      <td class="num">${fmtD(d)}</td>
      <td class="n num">${fmtLux(lx)}</td>
      <td class="bar"><span style="width:${logPos(lx).toFixed(1)}%"></span><i style="left:${needPos.toFixed(1)}%"></i></td>
      <td class="n num sm">${ok ? (stopsOver >= 0.25 ? `+${stopsOver.toFixed(1)}` : '✓') : `−${(-stopsOver).toFixed(1)}`}</td>
      ${ang ? `<td class="n num sm">${imp() ? `${(dia * M_FT).toFixed(dia * M_FT < 10 ? 1 : 0)} ft` : `${dia.toFixed(dia < 10 ? 1 : 0)} m`}</td>` : ''}
    </tr>`;
  }).join('');

  const all = l.photo.map((q, i) => {
    const x = norm3(q) * dk, ref = imp() ? 10 / M_FT : 3; // exact 10 ft so it matches the chart above
    return `<tr class="${i === ci ? 'cur' : ''}${q.std ? ' std' : ''}" data-ci="${i}"><td>${esc(q.c)}</td><td class="n num">${fmtLux(x * (3 / ref) ** 2)}</td><td class="n num">${fmtDist(throwM(x))}</td></tr>`;
  }).join('');

  view.innerHTML = `
    <div class="pinhead lback">${backBtn()}</div>
    <div class="pinhead phpin"><div class="phead"><img src="${esc(imgOf(l.id))}" alt=""><div><div class="brand">${esc(l.brand)}${l.series && l.series !== l.model ? ` · ${esc(l.series)}` : ''}</div><h1>${esc(l.model)}${lenTag(l)}</h1><div class="faint" style="font-size:13px">Photometrics</div></div></div></div>

    ${expoRowHtml()}

    <div class="section pinhead phcfg"><h2>Configuration</h2>
      <div class="opts cfgs">${l.photo.map((q, i) => `<button type="button" class="chip${i === ci ? ' on' : ''}" data-ci="${i}">${esc(q.c)}${q.std ? ' ★' : ''}</button>`).join('')}</div>
    </div>

    ${diffBoxHtml(dStops)}

    <div class="section"><h2>Center of beam by distance${dStops ? ' <span class="dtot sm">with modifiers</span>' : ''}</h2><div class="box">
      <div class="throwline">Reaches <b class="num">${fmtLux(need)}</b> out to <b class="num">${fmtDist(thr)}</b> <span class="faint">(${expoTxt(' · ')})</span></div>
      <table class="ptable photo"><thead><tr><th>Distance</th><th class="n">Level</th><th></th><th class="n">Stops</th>${ang ? '<th class="n">Beam Ø</th>' : ''}</tr></thead><tbody>${table}</tbody></table>
      <div class="note">Green rows give at least the exposure you need; “Stops” is how far above (+) or below (−) it each distance is. The tick on each bar marks your target.
        ${ang ? `Beam Ø uses the ${ang}° angle in the configuration name.` : ''}
        Calculated by inverse-square law from the manufacturer's figure of <b>${p.lux.toLocaleString()} lux @ ${p.d} m</b>${dStops ? `, less ${fmtStop(dStops)} stops for the modifier stack (≈${Math.round(dk * 100)}% of the light)` : ''} — real beams can differ at very short distances and with diffusion.</div>
    </div></div>

    ${l.photo.length > 1 ? `<div class="section"><h2>All configurations</h2><div class="box">
      <table class="ptable cfgtable"><thead><tr><th>Configuration</th><th class="n">${at3()}</th><th class="n">${fmtLux(need)} at</th></tr></thead><tbody>${all}</tbody></table>
      <div class="note">Tap a row to chart it. ★ = manufacturer's standard configuration.</div>
    </div></div>` : ''}`;

  const rerender = () => { const y = window.scrollY; renderPhoto(view, { id }); window.scrollTo(0, y); };
  bindExpo(view, rerender, () => { const q = l.photo[Math.min(PH.cfg[id] ?? stdIdx, l.photo.length - 1)], x = norm3(q) * 2 ** -DSTACK.reduce((a, k) => a + DIFF[k].s, 0);
    return { label: `${esc(q.c)} reaches`, fig: fmtDist(throwM(x)), sub: `at ${esc(fmtLux(luxNeeded()))}${DSTACK.length ? ' with modifiers' : ''}` }; });
  view.querySelectorAll('[data-ci]').forEach((b) => { b.onclick = () => { PH.cfg[id] = +b.dataset.ci; rerender(); }; });
  // The panel shows the output at the reference distance with the current stack, as it changes.
  bindDiff(view, rerender, () => { const q = l.photo[Math.min(PH.cfg[id] ?? stdIdx, l.photo.length - 1)]; return fmtAt3(norm3(q) * 2 ** -DSTACK.reduce((a, k) => a + DIFF[k].s, 0)); });
}

/* ---------- compare ---------- */
const ROWS = [
  { k: 'tier', label: 'Brightness', v: (l) => l.tier, f: (l) => `${'▮'.repeat(l.tier)}<span class="sm">${esc(TIERS[l.tier].label)}</span>`, best: 'max' },
  { k: 'lux', label: () => `Output ${at3()} (standard)`, v: lux3, f: (l) => (lux3(l) == null ? '—' : `${fmtAt3(lux3(l))}<span class="sm">${esc(stdPhoto(l).c)}</span>`), best: 'max' },
  { k: 'peak', label: () => `Peak ${at3()} (any modifier)`, v: peak3, f: (l) => fmtAt3(peak3(l)), best: 'max' },
  { k: 'throw', label: () => `${fmtLux(luxNeeded())} at`, v: (l) => (lux3(l) ? throwM(lux3(l)) : null), f: (l) => (lux3(l) ? fmtDist(throwM(lux3(l))) : '—'), best: 'max' },
  { k: 'source', label: 'Source', v: (l) => l.source, f: (l) => `${esc(l.source)}<span class="sm">${esc(FORM[l.form])}</span>` },
  { k: 'color', label: 'Color', v: (l) => colorName(l) },
  { k: 'cct', label: 'CCT range', v: (l) => l.cct[1] - l.cct[0], f: cctStr, best: 'max' },
  { k: 'cri', label: 'CRI', v: (l) => l.cri, best: 'max' },
  { k: 'tlci', label: 'TLCI', v: (l) => l.tlci, best: 'max' },
  { k: 'tm30', label: 'TM-30 Rf', v: (l) => l.tm30, best: 'max' },
  { k: 'power', label: 'Power draw', v: (l) => l.powerW, f: (l) => fmtW(l.powerW), best: 'min' },
  { k: 'amps', label: 'Amps @ 120V', v: ampsOf, f: (l) => `${ampsOf(l).toFixed(1)} A${ampsOf(l) > CIRCUIT_A ? '<span class="sm">needs distro</span>' : ''}`, best: 'min' },
  { k: 'batt', label: 'Battery', v: (l) => (l.battery ? 1 : 0), f: (l) => esc(l.battery || 'No'), best: 'max' },
  { k: 'head', label: 'Head weight', v: weightKg, f: (l) => fmtKg(weightKg(l)) + (isApprox(l, 'headKg') ? ' ≈' : ''), best: 'min' },
  { k: 'box', label: 'Control box / ballast', v: (l) => l.boxKg || null, f: (l) => (l.boxKg ? fmtKg(l.boxKg) + (isApprox(l, 'boxKg') ? ' ≈' : '') : '—'), best: 'min' },
  { k: 'total', label: 'Total weight', v: totalKg, f: (l) => fmtKg(totalKg(l)), best: 'min' },
  { k: 'ip', label: 'Weather rating', v: ipScore, f: (l) => esc(l.ip || '—'), best: 'max' },
  { k: 'noise', label: 'Fan noise', v: (l) => l.noise, f: (l) => (l.noise != null ? `${l.noise} dBA` : '—'), best: 'min' },
  { k: 'beam', label: 'Beam / optics', v: (l) => l.beam },
  { k: 'mount', label: 'Mount', v: (l) => l.mount.join(', ') },
  { k: 'control', label: 'Control', v: (l) => l.control.join(', ') },
  { k: 'pixels', label: 'Pixel control', v: (l) => (l.pixels === true ? 1 : l.pixels || null), f: pixStr },
  { k: 'acc', label: 'Modifiers in list', v: (l) => compatAccs(l).length, best: 'max' },
];
const rowLabel = (r) => (typeof r.label === 'function' ? r.label() : r.label);

// Comparison tables come in two parts: the column heads (light names) in a pinned table at the top,
// and the rows below. Both use the same fixed column widths, and their sideways scroll moves together.
const cmpCols = (n) => `<colgroup><col class="c0">${'<col>'.repeat(n)}</colgroup>`;
const cmpHeadHtml = (cls, n, rows) => `<div class="cmpwrap cmphwrap"><table class="cmp ${cls} cmpfix" style="--n:${n}">${cmpCols(n)}<thead>${rows}</thead></table></div>`;
const cmpBodyHtml = (cls, n, rows) => `<div class="cmpwrap cmpbwrap"><table class="cmp ${cls} cmpfix" style="--n:${n}">${cmpCols(n)}<tbody>${rows}</tbody></table></div>`;
function syncCmpScroll(view) {
  const h = view.querySelector('.cmphwrap'), b = view.querySelector('.cmpbwrap'); if (!h || !b) return;
  let from = null;
  const link = (a, c) => a.addEventListener('scroll', () => { if (from && from !== a) return; from = a; c.scrollLeft = a.scrollLeft; clearTimeout(link.t); link.t = setTimeout(() => { from = null; }, 80); }, { passive: true });
  link(h, b); link(b, h);
}
function renderCompare(view) {
  if (!CMP.length) {
    view.innerHTML = `${backBtn()}<div class="cmphead"><h1>Compare</h1></div><div class="empty">Tap <b>Compare</b> on up to ${MAX_CMP} lights to see them side by side.<br><br><a class="btn" href="#/">Browse lights</a></div>`;
    return;
  }
  let cols = CMP.map((id) => byId[id]);
  const sortRow = ROWS.find((r) => r.k === CMPSORT.k);
  if (sortRow) {
    cols = [...cols].sort((a, b) => {
      const va = sortRow.v(a), vb = sortRow.v(b);
      if (va == null) return 1; if (vb == null) return -1;
      return (typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb))) * CMPSORT.dir;
    });
  }
  const body = ROWS.map((r) => {
    const vals = cols.map((l) => r.v(l));
    const shown = cols.map((l) => (r.f ? r.f(l) : esc(r.v(l) ?? '—')));
    if (CMPSORT.diff && new Set(shown).size <= 1) return '';
    let bestV = null;
    const nums = vals.filter((v) => typeof v === 'number');
    if (r.best && nums.length >= 2 && new Set(nums).size > 1) bestV = r.best === 'max' ? Math.max(...nums) : Math.min(...nums);
    const on = CMPSORT.k === r.k;
    return `<tr><th class="rl${on ? ' sorted' : ''}" scope="row"><button data-sort="${r.k}">${esc(rowLabel(r))}${on ? `<span class="arr">${CMPSORT.dir < 0 ? '▼' : '▲'}</span>` : ''}</button></th>
      ${shown.map((s, i) => `<td class="${bestV != null && vals[i] === bestV ? 'best' : ''}">${s}</td>`).join('')}</tr>`;
  }).join('');

  view.innerHTML = `
    <div class="pinhead cmppin">
    <div class="donerow">${backBtn()}${DONE_BTN}</div>
    <div class="cmphead"><h1>Compare <span class="faint" style="font-size:15px">${cols.length}/${MAX_CMP}</span></h1>
      <span style="display:flex;gap:12px;align-items:center">
        <a class="btn small ghost photobtn" href="#/compare/photometrics">${PHOTO_ICON}Full photometrics</a>
        <label class="toggle"><input type="checkbox" id="diff"${CMPSORT.diff ? ' checked' : ''}> Differences only</label>
        <button class="linkbtn" data-act="cmp-clear">Clear</button></span></div>
    ${cmpHeadHtml('', cols.length, `<tr><th class="rl">${sortRow ? `Sorted by<br><span style="color:var(--accent)">${esc(rowLabel(sortRow))}</span>` : 'Tap a row name to sort'}</th>
        ${cols.map((l) => `<th class="colhead"><a href="#/light/${l.id}"><img src="${esc(imgOf(l.id))}" alt=""><span class="faint" style="font-size:11px;font-weight:400">${esc(l.brand)}</span>${esc(l.model)}${lenTag(l)}</a>
          <button class="xbtn" data-act="cmp-rm" data-id="${l.id}" aria-label="Remove ${esc(l.model)}">×</button>
          <button class="btn small ghost" data-act="pkg" data-id="${l.id}" style="margin-top:4px">+ Order</button></th>`).join('')}</tr>`)}
    </div>
    ${cmpBodyHtml('', cols.length, body)}
    <p class="hint">▲ green = best in this row. Tap a row name to sort columns by it; tap again to flip. The distance row uses your exposure settings (change them on any light's page).</p>`;

  syncCmpScroll(view);
  $('#diff').onchange = (e) => { CMPSORT.diff = e.target.checked; renderCompare(view); };
  view.querySelectorAll('[data-sort]').forEach((b) => {
    b.onclick = () => {
      const r = ROWS.find((x) => x.k === b.dataset.sort);
      if (CMPSORT.k === r.k) CMPSORT.dir *= -1; else { CMPSORT.k = r.k; CMPSORT.dir = r.best === 'min' ? 1 : -1; }
      renderCompare(view);
    };
  });
}

/* Full photometrics side by side: one column per compared light, each with its own configuration
   (spot / flood / reflector…), sharing the exposure target and modifier stack. */
function renderCphoto(view) {
  const cols = CMP.map((id) => byId[id]).filter(Boolean);
  if (!cols.length) { replaceHash('#/compare'); return; }
  const dStops = DSTACK.reduce((a, k) => a + DIFF[k].s, 0), dk = 2 ** -dStops, need = luxNeeded();
  const C = cols.map((l) => {
    if (!l.photo.length) return { l };
    const stdIdx = Math.max(0, l.photo.findIndex((p) => p.std));
    const ci = Math.min(PH.cfg[l.id] ?? stdIdx, l.photo.length - 1), p = l.photo[ci];
    const l3 = norm3(p) * dk;
    return { l, ci, p, l3, thr: throwM(l3), ang: dStops ? null : beamAngle(p) };
  });
  const lit = C.filter((c) => c.p);
  const dists = imp() ? DISTS_FT.map((f) => f / M_FT) : DISTS_M;
  const far = lit.length ? Math.max(...lit.map((c) => c.thr)) : 0;
  let rows = dists.filter((d) => d <= Math.max(far * 1.3, dists[5]));
  if (rows.length < 6) rows = dists.slice(0, 6);
  const maxLux = lit.length ? Math.max(...lit.map((c) => c.l3)) * (3 / rows[0]) ** 2 : 1;
  const logPos = (x) => Math.max(0, Math.min(100, (Math.log(x) - Math.log(maxLux / 1000)) / (Math.log(maxLux) - Math.log(maxLux / 1000)) * 100));
  const needPos = logPos(need);
  const fmtD = (m) => (imp() ? `${Math.round(m * M_FT)} ft` : `${m} m`);
  const fmtLen = (m) => (imp() ? `${(m * M_FT).toFixed(m * M_FT < 10 ? 1 : 0)} ft` : `${m.toFixed(m < 10 ? 1 : 0)} m`);
  const none = '<span class="faint">No published photometrics</span>';
  // Highlight the best value in a row when at least two lights have one and they differ.
  const bestOf = (vals) => { const n = vals.filter((v) => v != null); return n.length >= 2 && new Set(n).size > 1 ? Math.max(...n) : null; };
  const row = (label, vals, show, cls = '') => {
    const b = bestOf(vals);
    return `<tr class="${cls}"><th class="rl" scope="row">${label}</th>${C.map((c, i) => `<td class="${b != null && vals[i] === b ? 'best' : ''}">${show(c, i)}</td>`).join('')}</tr>`;
  };

  const cfgRow = `<tr class="cfgrow"><th class="rl" scope="row"><span class="lw">Configuration</span><span class="ln">Setup</span></th>${C.map((c) => `<td>${c.p
    ? `<div class="cfgs">${c.l.photo.map((q, i) => `<button type="button" class="chip${i === c.ci ? ' on' : ''}" data-cid="${c.l.id}" data-ci="${i}">${esc(q.c)}${q.std ? ' ★' : ''}</button>`).join('')}</div>`
    : none}</td>`).join('')}</tr>`;
  const ref = imp() ? 10 / M_FT : 3;
  const head = [
    row(`Output ${at3()}`, C.map((c) => (c.p ? c.l3 : null)), (c) => (c.p ? fmtLux(c.l3 * (3 / ref) ** 2) : '—')),
    row(`${fmtLux(need)} at`, C.map((c) => (c.p ? c.thr : null)), (c) => (c.p ? `<b class="num">${fmtDist(c.thr)}</b>` : '—')),
    row('Beam angle', C.map(() => null), (c) => (c.ang ? `${c.ang}°` : '—')),
    row('Source data', C.map(() => null), (c) => (c.p ? `<span class="sm">${c.p.lux.toLocaleString()} lux @ ${c.p.d} m${c.p.src ? ` · ${esc(c.p.via || 'Published')}` : ''}</span>` : '—')),
  ].join('');
  const dist = rows.map((d) => {
    const lx = C.map((c) => (c.p ? c.l3 * (3 / d) ** 2 : null));
    const b = bestOf(lx);
    return `<tr><th class="rl num" scope="row">${fmtD(d)}</th>${C.map((c, i) => {
      if (!c.p) return '<td class="faint">—</td>';
      const x = lx[i], ok = x >= need, st = Math.log2(x / need);
      const dia = c.ang ? 2 * d * Math.tan((c.ang * Math.PI) / 360) : null;
      return `<td class="pcell ${ok ? 'ok' : 'low'}${b != null && x === b ? ' top' : ''}">
        <div class="pv"><span class="num">${fmtLux(x)}</span><span class="num sm">${ok ? (st >= 0.25 ? `+${st.toFixed(1)}` : '✓') : `−${(-st).toFixed(1)}`}</span></div>
        <div class="pbar"><span style="width:${logPos(x).toFixed(1)}%"></span><i style="left:${needPos.toFixed(1)}%"></i></div>
        ${dia ? `<div class="sm faint">Ø ${fmtLen(dia)}</div>` : ''}</td>`;
    }).join('')}</tr>`;
  }).join('');

  view.innerHTML = `
    <div class="pinhead">
    <div class="donerow"><nav class="crumbs" aria-label="Location"><a href="#/compare">Compare</a><span>›</span><b aria-current="page">Photometrics</b></nav>${DONE_BTN}</div>
    <div class="cmphead"><h1>${PHOTO_ICON.replace('class="ico"', 'class="ico h1ico"')}Compare photometrics</h1></div>
    </div>
    ${expoRowHtml()}
    ${diffBoxHtml(dStops)}
    <div class="section"><h2>Side by side${dStops ? ' <span class="dtot sm">with modifiers</span>' : ''}</h2>
    <div class="pinhead pin2">${cmpHeadHtml('cphoto', cols.length, `<tr><th class="rl"><span class="lw">Tap a configuration to change it</span><span class="ln">Tap a setup to change it</span></th>
        ${cols.map((l) => `<th class="colhead"><a href="#/light/${l.id}${l.photo.length ? '/photometrics' : ''}"><img src="${esc(imgOf(l.id))}" alt=""><span class="faint" style="font-size:11px;font-weight:400">${esc(l.brand)}</span>${esc(l.model)}${lenTag(l)}</a></th>`).join('')}</tr>${cfgRow}`)}</div>
    ${cmpBodyHtml('cphoto', cols.length, `${head}<tr class="sep"><th class="rl" scope="row"><span class="lw">Center beam by distance</span><span class="ln">By distance</span></th>${C.map(() => '<td></td>').join('')}</tr>${dist}`)}</div>
    <ul class="pkey">
      <li><span class="kok num">${fmtLux(need)}</span> <span><b class="kok">Green</b> = enough light — at least the ${fmtLux(need)} you need <span class="faint">(${expoTxt(' · ')})</span></span></li>
      <li><span class="klow num">${fmtLux(need / 2)}</span> <span><b class="klow">Grey</b> = not enough light at that distance</span></li>
      <li><span class="kstop num">+1.5 / −0.5</span> Stops above or below your target</li>
      <li><span class="kbar"><span></span><i></i></span> Bar = light level; the white tick marks your target</li>
      <li><span class="kok">▲</span> Brightest light at that distance</li>
      <li><span class="kdim">Ø</span> Beam diameter, from the angle in the configuration name</li>
      <li><span class="kstar">★</span> Manufacturer's standard configuration</li>
      <li class="faint">Worked out by inverse-square law from each maker's published figure${dStops ? `, less ${fmtStop(dStops)} stops for the modifier stack` : ''}.</li>
    </ul>`;

  const rerender = () => { const y = window.scrollY, sx = view.querySelector('.cmpbwrap')?.scrollLeft || 0; renderCphoto(view); window.scrollTo(0, y); view.querySelectorAll('.cmpwrap').forEach((w) => { w.scrollLeft = sx; }); };
  syncCmpScroll(view);
  bindExpo(view, rerender);
  bindDiff(view, rerender);
  view.querySelectorAll('[data-cid]').forEach((b) => { b.onclick = () => { PH.cfg[b.dataset.cid] = +b.dataset.ci; rerender(); }; });
}

/* ---------- package ---------- */
function pkgTotals(items) {
  let fixtures = 0, kg = 0, acW = 0, batt = 0, unknownKg = false;
  const units = [], big = new Set();
  items.forEach((it) => {
    const l = byId[it.id]; if (!l) return;
    fixtures += it.qty;
    const tk = totalKg(l); if (tk == null) unknownKg = true; else kg += tk * it.qty;
    if (it.batt && l.battery) { batt += it.qty; return; }
    const a = ampsOf(l);
    for (let i = 0; i < it.qty; i++) { units.push(a); acW += drawW(l); }
    if (a > CIRCUIT_A) big.add(l.model);
  });
  const bins = [];
  units.filter((a) => a <= CIRCUIT_A).sort((x, y) => y - x).forEach((a) => {
    const i = bins.findIndex((b) => b + a <= CIRCUIT_A + 1e-9);
    if (i >= 0) bins[i] += a; else bins.push(a);
  });
  const bigUnits = units.filter((a) => a > CIRCUIT_A).length;
  return { fixtures, kg, acW, amps: acW / 120, batt, circuits: bins.length, bigUnits, big: [...big], unknownKg, gennyKW: (acW * 1.25) / 1000 };
}

/* Production details on a project: company, PO / quote numbers, shoot dates, and pickup or delivery.
   They go out with every shared PDF, text and link for the project or its orders. */
const fmtDay = (iso, yr = true) => (iso ? new Date(`${iso}T12:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', ...(yr ? { year: 'numeric' } : {}) }) : '');
function dayRange(a, b) {
  if (!a && !b) return '';
  if (!a || !b || a === b) return fmtDay(a || b);
  return `${fmtDay(a, a.slice(0, 4) !== b.slice(0, 4))} – ${fmtDay(b)}`;
}
function projDetails(J) {
  const f = (J && J.info) || {}, out = [];
  if (f.company) out.push(['Production company', f.company]);
  if (f.po) out.push(['PO number', f.po]);
  if (f.quote) out.push(['Quote number', f.quote]);
  const shoot = dayRange(f.shootFrom, f.shootTo); if (shoot) out.push(['Shoot dates', shoot]);
  if (f.mode === 'delivery') {
    if (f.date) out.push(['Delivery date', fmtDay(f.date)]);
    if (f.address) out.push(['Delivery address', f.address]);
    if (f.logNote) out.push(['Delivery notes', f.logNote]);
  } else if (f.mode === 'pickup') {
    if (f.date) out.push(['Pickup date', fmtDay(f.date)]);
    if (f.logNote) out.push(['Pickup notes', f.logNote]);
  }
  return out;
}
// The project's production contact (UPM, coordinator…), offered as a tick box when sharing.
function prodRows(J) {
  const f = (J && J.info) || {}, t = (k) => (f[k] || '').trim(), out = [];
  if (t('pcName') || t('pcRole')) out.push(['Production contact', [t('pcName'), t('pcRole')].filter(Boolean).join(', ')]);
  if (t('pcEmail')) out.push(['Production email', t('pcEmail')]);
  if (t('pcPhone')) out.push(['Production phone', t('pcPhone')]);
  return out;
}
const prodCk = (J) => { const r = prodRows(J); return r.length
  ? `<label class="shck"><input type="checkbox" id="shprod" checked><span><b>Include production contact</b><small>${esc(r.map(([, v]) => v).join(' · '))}</small></span></label>`
  : `<label class="shck off"><input type="checkbox" disabled><span><b>Include production contact</b><small>Add one in the project's Production details</small></span></label>`; };
const detailsText = (d) => d.map(([k, v]) => `${k}: ${String(v).replace(/\n+/g, ', ')}`);

// Plain text can't carry formatting, so a heading is drawn in Unicode bold sans letters with a
// combining underline under each one. Mail and Messages show it bold and underlined.
const boldLine = (t) => [...t].map((ch) => {
  const c = ch.codePointAt(0);
  const b = c >= 65 && c <= 90 ? String.fromCodePoint(0x1D5D4 + c - 65) : c >= 97 && c <= 122 ? String.fromCodePoint(0x1D5EE + c - 97)
    : c >= 48 && c <= 57 ? String.fromCodePoint(0x1D7EC + c - 48) : ch;
  return ch === ' ' ? ch : `${b}\u0332`;
}).join('');
function pkgText(p, n, extra = []) {
  const head = p.id ? fullTitle(p) : p.name;
  const lines = [`LIGHT ORDER${head ? ` — ${head}` : ''}${n ? ` (v${n})` : ''}`];
  const det = p.details || (p.id ? projDetails(projById(projOf(p))) : []);
  const all = [...(p.noDetails ? [] : det), ...extra];
  if (all.length) lines.push(...detailsText(all));
  // Email / text body: a bullet per light, its accessories one level in, and each one's add-ons and
  // rings one level further. Indents are em spaces, which mail apps keep (plain spaces can collapse).
  const L0 = '\u2003', IN = L0 + '\u2003\u2003', IN2 = IN + '\u2003\u2003';
  const accName = ([aid, n]) => `${n > 1 ? `${n}× ` : ''}${accBrandName(accById[aid])}`;
  srcGroups(p.items).forEach(([lab, g]) => { lines.push('', boldLine(lab.toUpperCase()), ''); g.forEach(([it]) => {
    const l = byId[it.id];
    lines.push(`${L0}• ${it.qty}× ${l.brand} ${nameTxt(l)}${l.subtitle ? ` (${l.subtitle})` : ''} — ${it.batt && l.battery ? 'battery' : `AC ${fmtW(drawW(l))} each`}`);
    accBlocks([...accTally(it)], l).forEach((b) => { lines.push(`${IN}◦ ${accName(b.main)}`); b.kids.forEach(([kid, kn]) => lines.push(`${IN2}▪ ${kn > 1 ? `${kn}× ` : ''}${kidName(accById[kid], accById[b.main[0]])}`)); });
    if (it.note) lines.push(`${IN}Note: ${it.note}`);
  }); });
  const loose = [...accTally({ acc: p.acc || [] })];
  if (loose.length) lines.push('', boldLine('ACCESSORIES'), '', ...loose.map((x) => `${L0}• ${accName(x)}`));
  if (p.notes) lines.push('', boldLine('NOTES'), '', ...p.notes.split('\n').map((x) => (x.trim() ? `${L0}${x}` : x)));
  return lines.join('\n');
}

const b64u = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));
function encodePkg(p, n, extra = []) {
  const j = projOf(p) ? projTitle(projById(projOf(p))) : '';
  const d = [...projDetails(projById(projOf(p))), ...extra];
  return b64u(JSON.stringify({ n: p.name, o: p.notes, ...(j ? { j } : {}), ...(d.length ? { d } : {}), ...(n ? { v: n } : {}), i: p.items.map((it) => [it.id, it.qty, it.batt ? 1 : 0, it.acc || [], it.note || '']), ...(p.acc?.length ? { a: p.acc } : {}) }));
}
function decodePkg(s) {
  const o = JSON.parse(unb64u(s));
  return { name: o.n || '', notes: o.o || '', project: o.j || '', details: Array.isArray(o.d) ? o.d.filter((x) => Array.isArray(x) && x.length === 2).map(([k, v]) => [String(k), String(v)]) : [], v: o.v || 0, acc: (o.a || []).filter((a) => accById[a]), items: (o.i || []).filter((x) => byId[x[0]]).map(([id, qty, b, acc, note]) => ({ id, qty: Math.max(1, qty | 0), batt: !!b, acc: (acc || []).filter((a) => accById[a]), note: note || '' })) };
}
const shareUrl = (p, n, extra) => `${location.origin}${location.pathname}#/pkg/${encodePkg(p, n, extra)}`;

// Compact power / weight summary for the package screens (on-screen only: not in the PDF, link or text).
function totalsHtml(p) {
  const T = pkgTotals(p.items);
  const pill = (b, t) => `<span class="stat"><b>${b}</b> ${t}</span>`;
  return `<div class="totals ptot">
    ${pill(T.fixtures, `fixtures${T.batt ? ` · ${T.batt} on battery` : ''}`)}
    ${pill(fmtW(T.acW), `· ${T.amps.toFixed(1)} A @ 120V`)}
    ${pill(`${T.circuits}${T.bigUnits ? `+${T.bigUnits}` : ''}`, `20A circuits${T.bigUnits ? ' + big feeds' : ''}`)}
    ${pill(fmtKg(T.kg, 0), `heads + boxes${T.unknownKg ? ' (some unknown)' : ''}`)}
  </div>`;
}

// The violet summary card at the top of a package: fixture count big, then power, circuits and weight,
// and the LED / HMI / tungsten split. On-screen only, like totalsHtml.
function pkgSummaryHtml(p) {
  if (!p.items.length) return '';
  const T = pkgTotals(p.items);
  const split = SRC_ORDER.map(([k, lab]) => [lab, p.items.reduce((n, it) => n + (byId[it.id]?.source === k ? it.qty : 0), 0)]).filter(([, n]) => n);
  const cell = (lab, big, sub) => `<div class="psc"><small>${lab}</small><b>${bigNum(big)}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
  return `<div class="psum">
    <div class="pslab">Order summary</div>
    <div class="psbig">${T.fixtures} <span class="unit">fixture${T.fixtures === 1 ? '' : 's'}</span></div>
    <div class="pssplit">${split.map(([lab, n]) => `<span><b>${n}</b> ${esc(lab)}</span>`).join('')}${T.batt ? `<span><b>${T.batt}</b> on battery</span>` : ''}</div>
    <div class="psgrid">
      ${cell('Power', fmtW(T.acW), `${T.amps.toFixed(1)} A @ 120V`)}
      ${cell('Circuits', `${T.circuits}${T.bigUnits ? `+${T.bigUnits}` : ''}`, `20A${T.bigUnits ? ' + big feeds' : ''}`)}
      ${cell('Weight', fmtKg(T.kg, 0), `with boxes${T.unknownKg ? ' · some unknown' : ''}`)}
    </div>
  </div>`;
}

// Package lights grouped into labelled LED / HMI / Tungsten sections. Items keep their index into the package.
const SRC_ORDER = [['LED', 'LED'], ['HMI', 'HMI'], ['Tungsten', 'Tungsten']];
function srcGroups(items) {
  const idx = items.map((it, i) => [it, i]).filter(([it]) => byId[it.id]);
  const gs = SRC_ORDER.map(([k, lab]) => [lab, idx.filter(([it]) => byId[it.id].source === k)]);
  gs.push(['Other', idx.filter(([it]) => !SRC_ORDER.some(([k]) => byId[it.id].source === k))]);
  return gs.filter(([, g]) => g.length);
}
function groupedItemsHtml(items, editable, pid = '') {
  if (!items.length) return '';
  return `<div class="ptable${editable ? ' slimrows' : ''}">${editable ? '' : '<div class="pth pvth"><span class="qcol">Qty</span><span>Unit</span></div>'}${srcGroups(items).map(([lab, g]) => `<section class="srcgrp"><h3 class="srchd"><span class="tag ${CHIPCLS.source[lab] || ''}">${esc(lab)}</span></h3>
    ${g.map(([it, i]) => pkgItemHtml(it, i, editable, pid)).join('')}</section>`).join('')}</div>`;
}

// Package rows: one compact line per light. Its accessories, note and Remove live in a pull-up panel
// opened from the chip under the name, so the list stays short.
const accTotal = (it) => [...accTally(it).values()].reduce((a, b) => a + b, 0);
function rowChipHtml(it, probs) {
  const n = accTotal(it), bits = [];
  if (n) bits.push(`${n} accessor${n === 1 ? 'y' : 'ies'}`);
  if (it.note) bits.push('note');
  const label = bits.length ? bits.join(' · ') : '+ Accessories or note';
  return `<button type="button" class="rowchip${bits.length ? ' has' : ''}${probs.length ? ' warn' : ''}" data-pact="rowsheet" aria-haspopup="dialog">${probs.length ? '⚠ ' : ''}${esc(label)}<i aria-hidden="true">›</i></button>`;
}
function pkgItemHtml(it, idx, editable, pid = '') {
  const l = byId[it.id];
  const probs = editable ? lineProblems(it) : [];
  const chosen = accList(it);
  const powerStr = it.batt && l.battery ? 'Battery' : `${fmtW(drawW(l))} · ${ampsOf(l).toFixed(1)} A each`;
  const noteHtml = `<input class="pnote" data-pact="note" placeholder="Add note" value="${esc(it.note || '')}">`;
  // Every row is a grid: quantity column on the left (lined up down the whole list), photo, text, trash on the right.
  // Accessory rows span the full width with the same columns, so their quantities line up with the lights'.
  if (!editable) {
    return `<div class="pitem pv ro"><span class="qcol"><b class="roq">${it.qty}</b></span><a class="pi" href="#/light/${l.id}"><img src="${esc(imgOf(l.id))}" alt=""></a>
      <div class="pbody"><div class="nmrow"><span class="nm">${esc(l.model)}${lenTag(l)}</span></div><div class="meta">${cTag(l)}${esc(l.brand)} · ${powerStr}</div></div><span></span>
      ${chosen.length ? `<div class="chosen">${accRowsHtml(it, false)}</div>` : ''}
      ${it.note ? `<div class="meta pvnote">Note: ${esc(it.note)}</div>` : ''}</div>`;
  }
  return `<div class="pitem pv slim" data-idx="${idx}">
    <div class="swipebg" aria-hidden="true"></div><button type="button" class="swiperm" data-pact="rm" tabindex="-1">Remove</button>
    <div class="rowfg">
      <a class="pi" href="#/light/${l.id}"><img src="${esc(imgOf(l.id))}" alt=""></a>
      <div class="pbody">
        <div class="nmrow"><span class="nmwrap"><a class="nm" href="#/light/${l.id}">${esc(l.model)}</a>${lenTag(l)}</span></div>
        <div class="meta">${cTag(l)}${esc(l.brand)} · ${esc(TIERS[l.tier].label)} · ${powerStr}</div>
        ${l.battery ? `<div class="row2"><span class="seg mini" aria-label="Power"><button data-pact="ac" class="${it.batt ? '' : 'on'}">AC</button><button data-pact="batt" class="${it.batt ? 'on' : ''}">Battery</button></span></div>` : ''}
        ${rowChipHtml(it, probs)}
      </div>
      <span class="qcol"><span class="stepper sm lq"><button data-pact="dec" aria-label="Fewer ${esc(l.model)}">−</button><span>${it.qty}</span><button data-pact="inc" aria-label="More ${esc(l.model)}">+</button></span></span>
    </div>
  </div>`;
}

// Add-ons (grids, cloths, parts made for one accessory) in a pull-up panel, offered right after it's added.
// The accessory is already in; closing the panel any way (Done, swipe, Back, Escape) just skips the rest.
function openAddonsSheet({ a, list, count, step }) {
  if (!a || !list.length) return;
  const el = document.createElement('div');
  el.className = 'sheetwrap';
  const body = () => { const got = list.reduce((n, x) => n + count(x), 0);
    return `<div class="sheet addsheet" role="dialog" aria-label="Add-ons for ${esc(a.name)}">
      <div class="sheethead"><span class="rshd"><img src="${esc(imgOf(a.id))}" alt=""><span><small class="addok">✓ Added</small><b>${esc(accBrandName(a))}</b></span></span><button class="xbtn" data-s="close" aria-label="Close">×</button></div>
      <p class="addlead">${list.length} add-on${list.length === 1 ? '' : 's'} made for it. Pick what the job needs, or skip.</p>
      <div class="addlist">${list.map((x) => { const c = count(x); return `<div class="addrow${c ? ' on' : ''}"><a class="addimg" href="#/acc/${x.id}"><img loading="lazy" src="${esc(imgOf(x.id))}" alt=""></a>
        <span class="addnm"><b>${esc(x.name)}</b><small>${esc(accKind(x))}</small></span>
        ${c ? `<span class="stepper sm"><button type="button" data-ad="${x.id}" data-d="-1" aria-label="One less ${esc(x.name)}">−</button><span>${c}</span><button type="button" data-ad="${x.id}" data-d="1" aria-label="One more ${esc(x.name)}">+</button></span>`
          : `<button type="button" class="addplus" data-ad="${x.id}" data-d="1" aria-label="Add ${esc(x.name)}">+</button>`}</div>`; }).join('')}</div>
      <div class="dsfoot"><button type="button" class="btn${got ? '' : ' ghost'} dsdone" data-s="close">${got ? `Done · ${got} add-on${got === 1 ? '' : 's'}` : 'Skip add-ons'}</button></div>
    </div>`; };
  el.innerHTML = body();
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('open'));
  let done = false;
  const close = () => { if (done) return; done = true; removeEventListener('hashchange', close); el.classList.remove('open'); setTimeout(() => el.remove(), 250); };
  addEventListener('hashchange', close);
  el.addEventListener('click', (e) => {
    if (e.target === el || e.target.closest('[data-s="close"]')) return close();
    const b = e.target.closest('[data-ad]'); if (!b) return;
    e.preventDefault(); tick();
    step(accById[b.dataset.ad], +b.dataset.d);
    const sh = el.firstElementChild, y = sh.scrollTop, t = document.createElement('div'); t.innerHTML = body(); sh.replaceChildren(...t.firstElementChild.childNodes); sh.scrollTop = y;
  });
}

// The pull-up panel for one package row: its accessories (− n + ×), the missing-parts fix, Add accessories,
// the note, and Remove. Every change is saved at once and the list underneath redraws.
function openRowSheet(PKG, it, changed, opts = {}) {
  const l = byId[it.id]; if (!l) return;
  const el = document.createElement('div');
  el.className = 'sheetwrap';
  const body = () => {
    const addLink = (x) => { const a = accById[x]; if (!a || isAddon(a)) return ''; const ad = addonsFor(x, l); if (!ad.length) return '';
      const got = ad.reduce((n, y) => n + accCount(it, y.id), 0);
      return `<button type="button" class="rsaddon inbox" data-addgo="${x}"><b>+ Add-ons</b> <span>${got ? `${got} added · ` : ''}${ad.length} made for it</span><i aria-hidden="true">›</i></button>`; };
    const probs = lineProblems(it), rows = accRowsHtml(it, true, false, addLink);
    return `<div class="sheet rowsheet" role="dialog" aria-label="${esc(l.model)}">
      <div class="sheethead"><span class="rshd"><img src="${esc(imgOf(l.id))}" alt=""><span><b>${esc(l.model)}</b>${opts.qty
        ? `<small class="rsqty"><span class="stepper sm"><button type="button" data-rs="qdec" aria-label="Fewer ${esc(l.model)}">−</button><span>${it.qty}</span><button type="button" data-rs="qinc" aria-label="More ${esc(l.model)}">+</button></span> in ${esc(pkgTitle(PKG))}</small>`
        : `<small>${it.qty}× in ${esc(pkgTitle(PKG))}</small>`}</span></span><button class="xbtn" data-s="close" aria-label="Close">×</button></div>
      <h4 class="rslab">Accessories</h4>
      ${rows ? `<div class="chosen">${rows}</div>` : '<p class="muted rsnone">None on this light yet.</p>'}
      ${probs.length ? `<div class="accwarn">${probs.map((x) => `<div>⚠ ${esc(x)}</div>`).join('')}<button type="button" class="linkbtn" data-pact="addparts">Add the missing rings / adapters</button></div>` : ''}
      ${opts.noAdd ? '' : accEntryHtml(l, PKG.id)}
      <h4 class="rslab">Note</h4>
      <input class="pnote" data-rs="note" placeholder="e.g. bring spare bulb, needs 100A feed" value="${esc(it.note || '')}" aria-label="Note for ${esc(l.model)}">
      <button type="button" class="linkbtn danger rsrm" data-pact="rm">Remove ${esc(l.model)} from the order</button>
    </div>`;
  };
  el.innerHTML = body();
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('open'));
  let done = false, noted = false;
  const close = () => { if (done) return; done = true; removeEventListener('hashchange', close); el.classList.remove('open'); setTimeout(() => el.remove(), 250); if (noted) changed(true); };
  addEventListener('hashchange', close); // "+ Add accessories" moves to the Accessories page: the panel goes with it
  const redraw = () => { const t = document.createElement('div'); t.innerHTML = body(); el.firstElementChild.replaceChildren(...t.firstElementChild.childNodes); };
  el.addEventListener('click', (e) => {
    if (e.target === el || e.target.closest('[data-s="close"]')) return close();
    if (e.target.closest('[data-act="accgo"]')) { ROW_REOPEN = { pid: PKG.id, lid: l.id }; return; } // the panel comes back with you
    const q = e.target.closest('[data-rs="qinc"], [data-rs="qdec"]');
    if (q) {
      const d = q.dataset.rs === 'qinc' ? 1 : -1;
      if (d < 0 && it.qty <= 1) { // the last one: taking it out takes its accessories too, so ask first
        const n = accTotal(it);
        askConfirm({ title: `Remove ${l.model}?`, body: `Takes ${l.model}${n ? ` and its ${n} accessor${n === 1 ? 'y' : 'ies'}` : ''} out of ${pkgTitle(PKG)}.`, ok: 'Remove', danger: true })
          .then((ok) => { if (!ok) return; const i = PKG.items.indexOf(it); if (i >= 0) PKG.items.splice(i, 1); changed(true); toast(`Removed ${l.model}`); close(); });
        return;
      }
      tick(); it.qty += d; changed(true); redraw(); return;
    }
    const ag = e.target.closest('[data-addgo]');
    if (ag) { const x0 = ag.dataset.addgo; openAddonsSheet({ a: accById[x0], list: addonsFor(x0, l), count: (x) => accCount(it, x.id),
      step: (x, d) => { tick(); if (d > 0) it.acc = [...(it.acc || []), x.id]; else { const i = (it.acc || []).lastIndexOf(x.id); if (i >= 0) it.acc.splice(i, 1); } changed(true); redraw(); } }); return; }
    const b = e.target.closest('[data-pact]'); if (!b) return;
    const act = b.dataset.pact, aid = b.dataset.acc;
    tick();
    if (act === 'rm') { const i = PKG.items.indexOf(it); if (i >= 0) PKG.items.splice(i, 1); changed(true); toast(`Removed ${l.model}`); return close(); }
    if (act === 'accinc') it.acc = [...(it.acc || []), aid];
    else if (act === 'accrm') it.acc = (it.acc || []).filter((x) => x !== aid);
    else if (act === 'accdec') { const i = (it.acc || []).lastIndexOf(aid); if (i >= 0) it.acc.splice(i, 1); }
    else if (act === 'addparts') { const n = addNeededParts(it); toast(n ? `Added ${n} ring${n === 1 ? '' : 's'} / adapter${n === 1 ? '' : 's'}` : 'Nothing missing'); }
    else return;
    changed(true); redraw();
  });
  el.addEventListener('input', (e) => { if (e.target.dataset.rs !== 'note') return; it.note = e.target.value; noted = true; changed(false); });
}


// Tap a package or project name on the Packages / project screens to rename it in place.
function startRename(el) {
  if (el.querySelector('input')) return;
  const obj = el.dataset.ren === 'pkg' ? pkgById(el.dataset.id) : projById(el.dataset.id); if (!obj) return;
  const label = el.querySelector('span');
  const inp = document.createElement('input');
  inp.className = 'reninput'; inp.value = obj.name || ''; inp.enterKeyHint = 'done';
  inp.placeholder = el.dataset.ren === 'pkg' ? 'Untitled order' : 'Untitled project';
  inp.setAttribute('aria-label', el.dataset.ren === 'pkg' ? 'Order name' : 'Project name');
  el.classList.add('editing'); el.replaceChildren(inp); inp.focus(); inp.select();
  let done = false;
  const finish = (save) => {
    if (done) return; done = true;
    const v = inp.value.trim();
    if (save && v !== (obj.name || '').trim()) { obj.name = v; obj.updated = Date.now(); savePkgs(); }
    label.textContent = el.dataset.ren === 'pkg' ? pkgTitle(obj) : projTitle(obj);
    el.classList.remove('editing'); el.replaceChildren(label);
  };
  inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); finish(true); } else if (e.key === 'Escape') finish(false); };
  inp.onblur = () => finish(true);
}
function pkCardHtml(p) {
  const T = pkgTotals(p.items), lv = baseVer(p), sent = p.shares[p.shares.length - 1], fx = pkgFixtures(p);
  // At a glance: name, two big numbers, then the version and sent state as coloured pills.
  // Sent status is for the version shown (edits since it are never sent); an earlier send is mentioned instead.
  const dirty = isDirty(p), mine = lv && !dirty ? sentOf(p, lv.n).pop() : null;
  const ver = lv ? (dirty ? `v${lv.n} + edits` : `v${lv.n}`) : dirty ? 'Not saved' : 'v1';
  const sentPill = mine ? `<span class="pkpill ok">✓ Sent ${esc(shortDate(mine.at))}</span>`
    : sent ? `<span class="pkpill ok">✓ v${sent.v} sent ${esc(shortDate(sent.at))}</span>` : '<span class="pkpill">Not sent</span>';
  const kw = T.acW ? bigNum(fmtW(T.acW)) : '';
  return `<div class="pkcard v2" data-pid="${p.id}">
    <a class="pkmain" href="#/package/${p.id}">
      <span class="pkthumbs">${p.items.length ? p.items.slice(0, 4).map((it) => `<img loading="lazy" src="${esc(imgOf(it.id))}" alt="">`).join('') : '<i>empty</i>'}</span>
      <span class="pkinfo"><b class="pkname">${esc(pkgTitle(p))}</b>
        <span class="pkstats"><span><b>${fx}</b> fixture${fx === 1 ? '' : 's'}</span>${kw ? `<span><b>${kw}</b></span>` : ''}</span>
        <span class="pkpills"><span class="pkpill ${dirty ? 'warn' : 'ver'}">${esc(ver)}</span>${sentPill}</span></span>
      <i class="pkgo" aria-hidden="true">›</i>
    </a>
    <div class="pkfoot2"><small>Edited ${shortDate(p.updated)}</small><span class="pkacts"><button type="button" data-pk="dup" aria-label="Duplicate" title="Duplicate">${DUP_ICO}</button><button type="button" data-pk="move" aria-label="Move to another project" title="Move to another project">${MOVE_ICO}</button><button type="button" data-pk="del" class="danger" aria-label="Delete" title="Delete">${TRASH_ICO}</button></span></div>
  </div>`;
}
// Duplicate / Delete buttons on package cards (Packages and project screens).
function wirePkCards(view, redraw) {
  view.onclick = async (e) => {
    const ren = e.target.closest('.rename');
    if (ren) { e.preventDefault(); startRename(ren); return; }
    const b = e.target.closest('[data-pk]'); if (!b) return;
    const p = pkgById(b.closest('.pkcard').dataset.pid); if (!p) return;
    if (b.dataset.pk === 'dup') { const c = createPkg(`${pkgTitle(p)} (copy)`, p, projOf(p)); setActivePkg(c); toast(`Duplicated as ${pkgTitle(c)} · adding lights here`); redraw(); }
    else if (b.dataset.pk === 'move' && await movePkg(p)) redraw();
    else if (b.dataset.pk === 'del' && await confirmDelPkg(p)) { deletePkg(p); redraw(); }
  };
}
// "Move To" on a package card: pick another project (or make a new one) and refile the package there.
async function movePkg(p) {
  const cur = projOf(p);
  const opts = projectsByRecent().filter((j) => j.id !== cur).map((j) => ({ k: j.id, label: projTitle(j), icon: '▸', sub: `${pkgsIn(j.id).length} order${pkgsIn(j.id).length === 1 ? '' : 's'}` }));
  opts.push({ k: '__new', label: 'New project…', icon: '+' });
  const k = await chooseSheet(`Move “${pkgTitle(p)}” to…`, opts);
  if (!k) return false;
  let j = k === '__new' ? null : projById(k);
  if (k === '__new') {
    const name = await askText({ title: 'New project', placeholder: 'e.g. Taco Bell commercial', ok: 'Create' });
    if (!name) return false;
    j = createProject(name);
  }
  if (!j) return false;
  p.project = j.id; p.updated = Date.now(); j.updated = Date.now();
  savePkgs();
  toast(`Moved ${pkgTitle(p)} to ${projTitle(j)}`);
  return true;
}

// Share / Duplicate / Delete buttons for a package (prefix 'p') or project ('j').
const SHARE_ICO = '<svg viewBox="0 0 24 24" aria-hidden="true" class="ico"><path d="M12 3v12M7 8l5-5 5 5M5 13v7h14v-7"/></svg>';
const DUP_ICO = '<svg viewBox="0 0 24 24" aria-hidden="true" class="ico"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';
const MOVE_ICO = '<svg viewBox="0 0 24 24" aria-hidden="true" class="ico"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M10 13h6M13 10l3 3-3 3"/></svg>';
const TRASH_ICO = '<svg viewBox="0 0 24 24" aria-hidden="true" class="ico"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>';
const CHEV_ICO = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
const EYE_ICO = '<svg viewBox="0 0 24 24" aria-hidden="true" class="ico"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const CAL_ICO = '<svg viewBox="0 0 24 24" aria-hidden="true" class="calico"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';
const actRow = (k, canShare) => `<div class="actrow">
    ${canShare && k === 'p' ? `<button class="btn ghost" id="pview" aria-label="View PDF" title="View PDF">${EYE_ICO}</button>` : ''}
    ${canShare ? `<button class="btn" id="${k}share" aria-label="Share" title="Share">${SHARE_ICO}</button>` : ''}
    <button class="btn ghost" id="${k}dup" aria-label="Duplicate" title="Duplicate">${DUP_ICO}</button>
    <button class="btn ghost delbtn" id="${k}del" aria-label="Delete" title="Delete">${TRASH_ICO}</button></div>`;
// Ask how to delete a project (keep or delete its packages) and do it. Resolves true when deleted.
async function deleteProjectFlow(J) {
  const n = pkgsIn(J.id).length;
  const k = await chooseSheet(`Delete “${projTitle(J)}”?`, n ? [
    { k: 'keep', icon: '📦', label: 'Delete project, keep orders', sub: `Its ${n} order${n === 1 ? '' : 's'} move to “No project”.` },
    { k: 'all', icon: '🗑', label: `Delete project and its ${n} order${n === 1 ? '' : 's'}`, sub: 'Including their version history. Can’t be undone.', danger: true },
  ] : [{ k: 'keep', icon: '🗑', label: 'Delete project', sub: 'It has no orders.', danger: true }]);
  if (!k) return false;
  deleteProject(J, k === 'all'); toast('Project deleted'); return true;
}
const projLastSent = (j) => Math.max(0, ...pkgsIn(j.id).flatMap((p) => p.shares.map((x) => x.at)));

const ARCH_ICO = '<svg viewBox="0 0 24 24" aria-hidden="true" class="ico"><rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11h14V8M10 12h4"/></svg>';
const UNARCH_ICO = '<svg viewBox="0 0 24 24" aria-hidden="true" class="ico"><rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11h14V8M12 17v-5M9.5 14.5 12 12l2.5 2.5"/></svg>';
function renderPackages(view) {
  const all = projectsSorted(), projs = all.filter((j) => !isArchived(j)), arch = all.filter(isArchived), loose = pkgsIn('');
  // Projects start folded; the arrow opens one to show its packages. Opened ones stay open for the rest
  // of the day on this device, then everything starts folded again.
  const today = new Date().toDateString(), po = load('ls.projOpen2', {});
  const OPEN = new Set(po.day === today ? po.ids || [] : []);
  const trash = (id) => `<button type="button" class="trashbtn" data-jdel="${id}" aria-label="Delete project" title="Delete project">${TRASH_ICO}</button>`;
  const archBtn = (id) => `<button type="button" class="trashbtn archbtn" data-jarch="${id}" aria-label="Archive project" title="Archive project">${ARCH_ICO}</button>`;
  // Archive rows: open, unarchive, duplicate (copy goes to the top of current projects), delete.
  const archRow = (j) => { const n = pkgsIn(j.id).length;
    return `<div class="projrow arow"><a class="prtxt" href="#/project/${j.id}"><b>${esc(projTitle(j))}</b><small>${n} order${n === 1 ? '' : 's'} · archived ${shortDate(j.info.archived)}</small></a>
      <button type="button" class="trashbtn archbtn" data-junarch="${j.id}" aria-label="Move back to projects" title="Move back to projects">${UNARCH_ICO}</button>
      <button type="button" class="trashbtn archbtn" data-jdup="${j.id}" aria-label="Duplicate into projects" title="Duplicate into projects">${DUP_ICO}</button>${trash(j.id)}</div>`; };
  // A project card, in priority order: how many packages, when it was last edited, when it was sent.
  // The card itself opens the project (no separate arrow); the footer holds the package preview toggle,
  // Archive and Delete, laid out like the package cards.
  const projRow = (j) => {
    const ps = pkgsIn(j.id), n = ps.length, sent = projLastSent(j), open = OPEN.has(j.id), co = j.info?.company;
    const imgs = [...new Set(ps.flatMap((p) => p.items.map((it) => it.id)))].slice(0, 6);
    return `<div class="projitem jcard${open ? ' open' : ''}">
      <a class="jcmain" href="#/project/${j.id}" aria-label="Open ${esc(projTitle(j))}">
        <span class="jckick">Project${co ? ` · ${esc(co)}` : ''}</span>
        <b class="jcname">${esc(projTitle(j))}</b>
        <span class="jcfacts"><span class="jcn"><b>${n}</b> order${n === 1 ? '' : 's'}</span><span class="jced">Edited ${shortDate(projActivity(j))}</span><span class="pkpill ${sent ? 'ok' : ''}">${sent ? `✓ Sent ${shortDate(sent)}` : 'Not sent'}</span></span>
        ${imgs.length ? `<span class="jcimgs">${imgs.map((id) => `<img loading="lazy" src="${esc(imgOf(id))}" alt="">`).join('')}</span>` : ''}
      </a>
      <div class="jcfoot"><button type="button" class="jctog" data-jtog="${j.id}" aria-expanded="${open}">${open ? 'Hide orders' : 'Show orders'} <i aria-hidden="true">▾</i></button>
        <span class="pkacts">${archBtn(j.id)}${trash(j.id)}</span></div>
      ${open ? `<div class="projbody">${ps.length ? `<div class="pkcards">${ps.map(pkCardHtml).join('')}</div>` : '<p class="hint" style="margin:0 2px">No orders yet.</p>'}
        <button class="addpk" data-jadd="${j.id}">+ Order</button></div>` : ''}</div>`;
  };
  view.innerHTML = `
    <div class="pkhead jlhero"><div class="jlhtop"><h1>Projects</h1></div><div class="jlstats"><div class="jst"><b>${projs.length}</b><small>project${projs.length === 1 ? '' : 's'}</small></div><div class="jst"><b>${PKGS.list.length}</b><small>order${PKGS.list.length === 1 ? '' : 's'}</small></div></div><div class="pkheadbtns">${PKGS.projects.length > 1 ? `<select id="jsort" class="jsort" aria-label="Sort projects">${Object.entries(PROJ_SORTS).map(([k, lab]) => `<option value="${k}"${projSortKey() === k ? ' selected' : ''}>${lab}</option>`).join('')}</select>` : ''}<button class="btn jnewbtn" id="jnew"><span>+</span> New project</button></div></div>
    ${projs.length || loose.length || arch.length ? `<div class="projlist">${projs.map(projRow).join('')}</div>
      ${loose.length ? `<section class="projsec"><div class="projhd"><div class="projname"><b class="noproj">No project</b>
        <span class="projmeta"><button class="addpk" data-jadd="">+ Order</button><small>${loose.length} order${loose.length === 1 ? '' : 's'}</small></span></div></div>
        <div class="pkcards">${loose.map(pkCardHtml).join('')}</div></section>` : ''}
      ${arch.length ? `<details class="jarch"><summary><span class="jarchl">Archive</span><span class="faint">${arch.length} project${arch.length === 1 ? '' : 's'}</span></summary><div class="projlist">${arch.map(archRow).join('')}</div></details>` : ''}`
    : `<div class="empty">No orders yet.<br>Start a project (e.g. a commercial), then add<br>an order for each unit, stage or location.<br><br><button class="btn" id="jnew2">+ New project</button><br><br><a class="linkbtn" href="#/">or browse lights first</a></div>`}`;
  const newProj = async () => {
    const name = await askText({ title: 'New project', placeholder: 'e.g. Taco Bell commercial', ok: 'Create' });
    if (name) { const j = createProject(name); location.hash = `#/project/${j.id}`; }
  };
  $('#jnew').onclick = newProj;
  const js = $('#jsort'); if (js) js.onchange = () => { localStorage.setItem('ls.projSort', js.value); renderPackages(view); };
  const j2 = $('#jnew2'); if (j2) j2.onclick = newProj;
  const newPkgIn = async (pid) => {
    const name = await askText({ title: pid ? `New order in ${projTitle(projById(pid))}` : 'New order', placeholder: 'e.g. Main unit, 2nd unit, Stage 5', ok: 'Create' });
    if (name === null) return;
    const p = createPkg(name, null, pid); location.hash = `#/package/${p.id}`;
  };
  wirePkCards(view, () => renderPackages(view));
  const cards = view.onclick;
  view.onclick = async (e) => {
    const a = e.target.closest('[data-jadd]'); if (a) { e.preventDefault(); newPkgIn(a.dataset.jadd); return; }
    const tg = e.target.closest('[data-jtog]');
    if (tg) { e.preventDefault(); const id = tg.dataset.jtog; OPEN.has(id) ? OPEN.delete(id) : OPEN.add(id); save('ls.projOpen2', { day: today, ids: [...OPEN] }); const y = window.scrollY; renderPackages(view); window.scrollTo(0, y); return; }
    const ar = e.target.closest('[data-jarch]');
    if (ar) { e.preventDefault(); const J = projById(ar.dataset.jarch); setArchived(J, true); toast(`Archived ${projTitle(J)}`); renderPackages(view); return; }
    const ua = e.target.closest('[data-junarch]');
    if (ua) { e.preventDefault(); const J = projById(ua.dataset.junarch); setArchived(J, false); toast(`${projTitle(J)} is back in projects`); renderPackages(view); return; }
    const du = e.target.closest('[data-jdup]');
    if (du) { e.preventDefault(); const c = dupProject(projById(du.dataset.jdup)); toast(`Duplicated as ${projTitle(c)}`); renderPackages(view); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    const d = e.target.closest('[data-jdel]');
    if (d) { e.preventDefault(); const J = projById(d.dataset.jdel); if (J && await deleteProjectFlow(J)) renderPackages(view); return; }
    cards(e);
  };
}

function projInfoHtml(J) {
  const f = J.info || {};
  const inp = (k, label, type = 'text', ph = '') => `<label class="jf"><span>${label}</span><input data-jf="${k}" type="${type}" value="${esc(f[k] || '')}" placeholder="${esc(ph)}"${type === 'text' ? ' autocomplete="off"' : ''}></label>`;
  // Folded out of the way once filled in; the summary line shows the essentials.
  // Always starts folded; the summary line shows the essentials.
  // A row on the project page; the form itself opens in a pull-up panel (see renderProject).
  return `<button type="button" class="sopt jinforow" id="jinfoopen" aria-haspopup="dialog"><span><b>Production details</b><small id="jinfosum">${esc(projSummary(J) || 'Company, PO, shoot dates, pickup, notes')}</small></span><i aria-hidden="true">›</i></button>
  <div class="jinfo" hidden>
    <div class="jgrid">
      ${inp('company', 'Production company', 'text', 'Company name')}
      ${inp('po', 'Purchase order #')}
      ${inp('quote', 'Quote #')}
      <div class="jf jdates"><span>Shoot dates</span><div><input data-jf="shootFrom" type="date" value="${esc(f.shootFrom || '')}" aria-label="First shoot day"><i>to</i><input data-jf="shootTo" type="date" value="${esc(f.shootTo || '')}" aria-label="Last shoot day"></div></div>
    </div>
    <div class="jmode" role="radiogroup" aria-label="Pickup or delivery">
      <label><input type="radio" name="jmode" value="pickup"${f.mode === 'pickup' ? ' checked' : ''}><span>Pickup</span></label>
      <label><input type="radio" name="jmode" value="delivery"${f.mode === 'delivery' ? ' checked' : ''}><span>Delivery</span></label>
    </div>
    <div id="jlog">${projLogHtml(f)}</div>
    <h3 class="jsubh">Production contact</h3>
    <div class="jgrid">
      ${inp('pcName', 'Name', 'text', 'Full name')}
      ${inp('pcRole', 'Role', 'text', 'e.g. UPM, Line producer, Coordinator')}
      ${inp('pcEmail', 'Email', 'email', 'name@production.com')}
      ${inp('pcPhone', 'Phone', 'tel', '(555) 555-0123')}
    </div>
    <label class="jf wide jnotesf"><span>Project notes</span><textarea class="pnote jnotes${J.notes ? ' has' : ''}" id="jnotes" rows="2" placeholder="Anything else about this project (optional)">${esc(J.notes || '')}</textarea></label>
  </div>`;
}
function projSummary(J) {
  const f = J.info || {};
  const when = f.mode && f.date ? `${f.mode === 'delivery' ? 'Delivery' : 'Pickup'} ${fmtDay(f.date, false)}` : f.mode ? (f.mode === 'delivery' ? 'Delivery' : 'Pickup') : '';
  return [f.company, f.po && `PO ${f.po}`, dayRange(f.shootFrom, f.shootTo) && `Shoot ${dayRange(f.shootFrom, f.shootTo)}`, when].filter(Boolean).join(' · ');
}
function projLogHtml(f) {
  if (f.mode !== 'pickup' && f.mode !== 'delivery') return '';
  const del = f.mode === 'delivery';
  return `<div class="jgrid">
      <label class="jf"><span>${del ? 'Delivery date' : 'Pickup date'}</span><input data-jf="date" type="date" value="${esc(f.date || '')}"></label>
      ${del ? `<label class="jf wide"><span>Delivery address</span><textarea data-jf="address" rows="2" placeholder="Street, city, stage / gate…">${esc(f.address || '')}</textarea></label>` : ''}
      <label class="jf wide"><span>${del ? 'Delivery notes' : 'Pickup notes'}</span><textarea data-jf="logNote" rows="2" placeholder="${del ? 'Contact on site, loading dock, time window…' : 'Who is picking up, truck, time…'}">${esc(f.logNote || '')}</textarea></label>
    </div>`;
}
function wireProjInfo(J, touch) {
  const box = $('.jinfo'); if (!box) return;
  const sum = $('#jinfosum');
  const set = (k, v) => { J.info = { ...(J.info || {}), [k]: v }; touch(); if (sum) sum.textContent = projSummary(J); };
  box.addEventListener('input', (e) => { const k = e.target.dataset.jf; if (k) set(k, e.target.value); });
  box.addEventListener('change', (e) => {
    const t = e.target;
    if (t.name === 'jmode') { set('mode', t.value); $('#jlog').innerHTML = projLogHtml(J.info); return; }
    // Last shoot day can't be before the first.
    if (t.dataset.jf === 'shootFrom' && J.info.shootTo && J.info.shootTo < t.value) { set('shootTo', t.value); box.querySelector('[data-jf="shootTo"]').value = t.value; }
  });
  // Tap the chosen option again to clear it (neither pickup nor delivery).
  box.querySelectorAll('input[name="jmode"]').forEach((r) => { r.onclick = () => { if (r.dataset.was === '1') { r.checked = false; set('mode', ''); $('#jlog').innerHTML = ''; } box.querySelectorAll('input[name="jmode"]').forEach((x) => { x.dataset.was = x.checked ? '1' : ''; }); }; r.dataset.was = r.checked ? '1' : ''; });
}

function renderProject(view, { id }) {
  const J = projById(id), ps = pkgsIn(id);
  // The start of a job: a hero card with the name, shoot dates and what the whole project adds up to.
  const f = J.info || {}, fx = ps.reduce((n, p) => n + pkgFixtures(p), 0);
  const kw = ps.reduce((n, p) => n + pkgTotals(p.items).acW, 0), acc = ps.reduce((n, p) => n + accTotals(p).reduce((t, x) => t + x.q, 0), 0);
  const dd = (v) => (v ? new Date(`${v}T12:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '');
  const when = f.shootFrom ? `${dd(f.shootFrom)}${f.shootTo && f.shootTo !== f.shootFrom ? ` – ${dd(f.shootTo)}` : ''}` : '';
  const meta = [when && `<span class="jchip">${CAL_ICO}${esc(when)}</span>`, f.mode && `<span class="jchip">${f.mode === 'pickup' ? 'Pickup' : 'Delivery'}</span>`, f.po && `<span class="jchip">PO ${esc(f.po)}</span>`].filter(Boolean).join('');
  const stat = (n, lab) => `<div class="jst"><b>${bigNum(String(n))}</b><small>${lab}</small></div>`;
  const canShare = ps.some((p) => p.items.length);
  view.innerHTML = `<div class="jpage">
    ${projCrumbsHtml(J)}
    <div class="jhero">
      <div class="jkick">Project${f.company ? ` · ${esc(f.company)}` : ''}</div>
      <input class="pkgname jname" id="jname" placeholder="Project name (e.g. Taco Bell commercial)" value="${esc(J.name)}" aria-label="Project name">
      <button type="button" class="jmeta" id="jmetago" aria-label="Edit production details">${meta || '<span class="jhint">+ Add shoot dates, company and PO</span>'}</button>
      <div class="jstats">${stat(ps.length, `order${ps.length === 1 ? '' : 's'}`)}${stat(fx, `fixture${fx === 1 ? '' : 's'}`)}${stat(kw ? fmtW(kw) : '—', kw ? '' : 'draw')}${stat(acc, `accessor${acc === 1 ? 'y' : 'ies'}`)}</div>
    </div>
    ${projInfoHtml(J)}
    <div class="pkhead sub jpkhead"><h2>Orders</h2><button class="jnewpk" id="jpadd"><span>+</span> New order</button></div>
    ${ps.length ? `<div class="pkcards">${ps.map(pkCardHtml).join('')}</div>` : '<div class="jempty"><b>No orders yet</b><span>Add one for each unit, stage or location.</span></div>'}
    <div class="actrow jacts">
      ${canShare ? `<button class="btn" id="jshare">${SHARE_ICO}<span>Share</span></button>` : ''}
      <button class="btn ghost" id="jdup">${DUP_ICO}<span>Duplicate</span></button>
      <button class="btn ghost delbtn" id="jdel">${TRASH_ICO}<span>Delete</span></button></div>
  </div>`;
  const touch = () => { J.updated = Date.now(); savePkgs(); };
  $('#jname').oninput = (e) => { J.name = e.target.value; touch(); const c = view.querySelector('.crumbs b'); if (c) c.textContent = projTitle(J); };
  $('#jnotes').oninput = (e) => { J.notes = e.target.value; touch(); };
  wireProjInfo(J, touch);
  // Production details: the form moves into a pull-up panel and back; closing redraws the page so the hero's chips follow.
  $('#jmetago').onclick = () => $('#jinfoopen').click(); // the date / pickup / PO chips open the same panel
  $('#jinfoopen').onclick = () => {
    const form = $('.jinfo'), home = form.parentNode, next = form.nextSibling, el = document.createElement('div');
    el.className = 'sheetwrap';
    el.innerHTML = `<div class="sheet jsheet" role="dialog" aria-label="Production details"><div class="sheethead"><b>Production details</b><button class="xbtn" data-s="close" aria-label="Close">×</button></div></div>`;
    el.firstChild.appendChild(form); form.hidden = false;
    const foot = document.createElement('div'); foot.className = 'jfoot'; foot.innerHTML = '<button type="button" class="btn" data-s="close">Done</button>'; el.firstChild.appendChild(foot);
    document.body.appendChild(el); requestAnimationFrame(() => el.classList.add('open'));
    let done = false;
    const close = () => { if (done) return; done = true; removeEventListener('hashchange', close); el.classList.remove('open');
      setTimeout(() => { el.remove(); if (currentRoute().name === 'project' && currentRoute().id === id) { const y = window.scrollY; renderProject(view, { id }); window.scrollTo(0, y); } else if (home.isConnected) { form.hidden = true; home.insertBefore(form, next); } }, 250); };
    addEventListener('hashchange', close);
    el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-s="close"]')) close(); });
  };
  setLastProj(id);
  $('#jpadd').onclick = async () => {
    const name = await askText({ title: `New order in ${projTitle(J)}`, placeholder: 'e.g. Main unit, 2nd unit, Stage 5', ok: 'Create' });
    if (name === null) return;
    const p = createPkg(name, null, id); location.hash = `#/package/${p.id}`;
  };
  $('#jdel').onclick = async () => { if (await deleteProjectFlow(J)) replaceHash('#/package'); };
  $('#jdup').onclick = () => { const c = dupProject(J); toast('Duplicated — now viewing the copy'); location.hash = `#/project/${c.id}`; };
  const sh = $('#jshare'); if (sh) sh.onclick = () => openProjShareSheet(J);
  wirePkCards(view, () => renderProject(view, { id }));
}

// Versions section on the package screen: the draft's state, then the versions as a stack of small cards
// (newest on top; spread out oldest to newest, left to right). Tap the stack to fan it out; tap a card to open that version (read-only).
let VFAN = false;
// Package header (pinned): just the name, the ⌄ menu (switch package, compare, clear) and, with unsaved
// changes, a Save pill that stays in reach while scrolling. The draft's state and Discard sit on the summary card.
const hdrSaveHtml = (P) => (isDirty(P) ? `<button class="btn small savebtn hsave" data-vsave>Save v${nextVerN(P)}</button>` : '');
function draftBarHtml(P) {
  if (!isDirty(P)) return '';
  const lv = lastVer(P);
  return `<div class="vrow draft dbar dirty"><span class="dbt"><b>Unsaved changes</b><small>${lv ? `Since v${lv.n}` : 'Not saved yet'}</small></span>
    <span class="vdbtns">${lv ? '<button class="btn small ghost" data-vrevert>Discard</button>' : ''}<button class="btn small savebtn" data-vsave>Save as v${nextVerN(P)}</button></span></div>`;
}
// Saved versions, below the pinned header: the card deck.
function versionsHtml(P) {
  const vs = P.versions, n = vs.length;
  if (!n) return '';
  const lv = vs[n - 1], sent = vs.filter((v) => sentOf(P, v.n).length).length;
  return `<button type="button" class="vopen" data-vsheet><span class="vbadge">v${lv.n}</span><span class="vot"><b>${n} saved version${n === 1 ? '' : 's'}</b><small>Latest ${esc(shortDate(lv.at))}${sent ? ` · ${sent} sent` : ''}</small></span><i aria-hidden="true">›</i></button>`;
}
// Saved versions in a sheet: newest first, each opens its page; trash deletes one, and the footer
// compares two or clears out everything but the newest.
function openVersions(P, rerender) {
  const el = document.createElement('div');
  el.className = 'sheetwrap';
  const body = () => {
    const vs = [...P.versions].reverse();
    return `<div class="sheet vsheet" role="dialog" aria-label="Versions"><div class="sheethead"><b>Versions</b><button class="xbtn" data-s="close" aria-label="Close">×</button></div>
      ${vs.length ? `<div class="vlistl">${vs.map((v) => { const sn = sentOf(P, v.n).length;
        return `<div class="vli"><a class="sopt" href="#/package/${P.id}/v/${v.n}"><span class="vbadge${sn ? ' sent' : ''}">v${v.n}</span><span class="vot"><b>${v.label ? esc(v.label) : `Version ${v.n}`}</b><small>${esc(fmtWhen(v.at))}${sn ? ' · sent' : ''}</small></span></a>
          <button type="button" class="xbtn trashx" data-vdel="${v.n}" aria-label="Delete version ${v.n}">${TRASH_ICO}</button></div>`; }).join('')}</div>` : '<p class="muted">No saved versions.</p>'}
      <div class="vfoot">${vs.length > 1 || (vs.length && isDirty(P)) ? `<button type="button" class="btn ghost" data-vcmpx>Compare versions</button>` : ''}
        ${vs.length > 1 ? `<button type="button" class="linkbtn danger" data-vdelold>Delete all previous versions</button>` : ''}</div></div>`;
  };
  el.innerHTML = body();
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('open'));
  let done = false;
  const close = () => { if (done) return; done = true; removeEventListener('hashchange', close); el.classList.remove('open'); setTimeout(() => el.remove(), 250); };
  addEventListener('hashchange', close);
  const redraw = () => { const y = window.scrollY; rerender(); window.scrollTo(0, y); if (!P.versions.length) return close();
    // Swap the contents only: the .sheet itself carries the drag and scroll handling.
    const t = document.createElement('div'); t.innerHTML = body(); el.firstElementChild.replaceChildren(...t.firstElementChild.childNodes); el.classList.add('open'); };
  el.onclick = async (e) => {
    if (e.target === el || e.target.closest('[data-s="close"]')) return close();
    if (e.target.closest('[data-vcmpx]')) { pickCompare(P, P.versions[P.versions.length - 1].n); return; }
    if (e.target.closest('[data-vdelold]')) {
      const lv = P.versions[P.versions.length - 1], gone = P.versions.filter((v) => v !== lv), sent = gone.filter((v) => sentOf(P, v.n).length).length;
      const list = gone.length === 1 ? `v${gone[0].n}` : `${gone.length} versions (v${gone[0].n}–v${gone[gone.length - 1].n})`;
      if (!await askConfirm({ title: `Delete ${list}?`, body: `Keeps v${lv.n}, the newest, and the draft.${sent ? ' Sent ones stay listed in the Sent log, marked deleted.' : ''} This can't be undone.`, ok: 'Delete', danger: true })) return;
      tick(); P.versions = [lv]; touchPkg(P); toast(`Deleted ${gone.length} version${gone.length === 1 ? '' : 's'}`); redraw(); return;
    }
    const del = e.target.closest('[data-vdel]');
    if (del) {
      const n = +del.dataset.vdel, sent = sentOf(P, n).length;
      if (!await askConfirm({ title: `Delete version ${n}?`, body: `${sent ? 'It stays listed in the Sent log, marked deleted. ' : ''}The draft and other versions aren't changed. This can't be undone.`, ok: 'Delete', danger: true })) return;
      P.versions = P.versions.filter((v) => v.n !== n); touchPkg(P); toast(`Deleted v${n}`); redraw();
    }
  };
}
function setFan(on) {
  VFAN = on; const strip = $('#vstrip'); if (!strip) return;
  strip.classList.toggle('fanned', on); strip.querySelector('.vhint')?.toggleAttribute('hidden', on);
  $('[data-vdelold]')?.toggleAttribute('hidden', !on);
  strip.scrollTo({ left: on ? strip.scrollWidth : 0, behavior: 'smooth' }); // spread: oldest on the left, newest in view
}
// A tap anywhere outside the fanned cards (including the empty strip beside them) stacks them again.
document.addEventListener('click', (e) => { const s = $('#vstrip'); if (VFAN && s && !s.contains(e.target) && !e.target.closest('[data-vdelold]')) setFan(false); }, true);
function sentHtml(P) {
  const shares = P.shares.map((s, i) => ({ ...s, i })).reverse();
  return shares.length ? `<div class="section sentlog"><h3>Sent</h3>${shares.map((s) => `<div class="sentrow"><span>${P.versions.some((v) => v.n === s.v) ? `<a href="#/package/${P.id}/v/${s.v}"><b>v${s.v}</b></a>` : `<b class="faint">v${s.v}</b> <span class="faint">(deleted)</span>`} · ${esc(s.how)} · ${fmtWhen(s.at)}</span>${s.to ? `<span class="faint">to ${esc(s.to)}</span>` : ''}</div>`).join('')}</div>` : '';
}
// Compare: pick another version (or the draft) to compare `base` against, then open the comparison.
async function pickCompare(P, base) {
  const dirty = isDirty(P), lv = baseVer(P);
  const opts = [...P.versions].reverse().filter((v) => String(v.n) !== String(base))
    .map((v) => ({ k: String(v.n), icon: `v${v.n}`, label: `Version ${v.n}`, sub: `${fmtWhen(v.at)}${sentOf(P, v.n).length ? ' · sent' : ''}` }));
  if (base !== 'now' && dirty) opts.unshift({ k: 'now', icon: '●', label: 'Draft', sub: `Changes since v${lv.n}` });
  if (!opts.length) { toast('Nothing else to compare with yet'); return; }
  const k = await chooseSheet(`Compare ${base === 'now' ? 'the draft' : `v${base}`} with…`, opts);
  if (!k) return;
  const ord = (x) => (x === 'now' ? Infinity : +x);
  const [a, b] = [String(base), k].sort((x, y) => ord(x) - ord(y));
  location.hash = `#/package/${P.id}/compare/${a}/${b}`;
}
function wireStrip(root, P, rerender) {
  root.querySelectorAll('[data-vcmp]').forEach((b) => { b.onclick = () => pickCompare(P, b.dataset.vcmp); });
  const pv = root.querySelector('#pvers'); if (pv) pv.onclick = (e) => { if (e.target.closest('[data-vsheet]')) openVersions(P, rerender); }; // survives the strip being redrawn
  const strip = root.querySelector('#vstrip'); if (!strip) return;
  // Spread: one button clears out every version but the newest.
  const old = root.querySelector('[data-vdelold]');
  if (old) old.onclick = async () => {
    const lv = P.versions[P.versions.length - 1], gone = P.versions.filter((v) => v !== lv), sent = gone.filter((v) => sentOf(P, v.n).length).length;
    const list = gone.length === 1 ? `v${gone[0].n}` : `${gone.length} versions (v${gone[0].n}–v${gone[gone.length - 1].n})`;
    if (!await askConfirm({ title: `Delete ${list}?`, body: `Keeps v${lv.n}, the newest, and the draft.${sent ? ' Sent ones stay listed in the Sent log, marked deleted.' : ''} This can't be undone.`, ok: 'Delete', danger: true })) return;
    tick(); P.versions = [lv]; touchPkg(P); toast(`Deleted ${gone.length} version${gone.length === 1 ? '' : 's'}`);
    VFAN = false; const y = window.scrollY; rerender(); window.scrollTo(0, y);
  };
  // Stacked: a tap spreads the cards. Spread: a tap on a card opens it, its trash can deletes it.
  strip.onclick = async (e) => {
    if (!VFAN) { e.preventDefault(); setFan(true); return; }
    if (!e.target.closest('[data-vcard]')) { e.preventDefault(); setFan(false); return; } // empty space beside the cards stacks them again
    const del = e.target.closest('[data-vdel]'); if (!del) return;
    e.preventDefault(); e.stopPropagation();
    const n = +del.dataset.vdel, sent = sentOf(P, n).length;
    if (!await askConfirm({ title: `Delete version ${n}?`, body: `${sent ? 'It stays listed in the Sent log, marked deleted. ' : ''}The draft and other versions aren't changed. This can't be undone.`, ok: 'Delete', danger: true })) return;
    P.versions = P.versions.filter((v) => v.n !== n); touchPkg(P); toast(`Deleted v${n}`);
    const y = window.scrollY; rerender(); window.scrollTo(0, y); if (P.versions.length) setFan(true);
  };
}

// Unsaved edits on the package screen, against the version the list was loaded from: the stepper of
// anything changed gets a green (more / new) or red (fewer) outline, and a small tag under the name says
// by how much. Painted onto the rendered rows after each change; saving a version clears it.
const xTag = (up, txt) => `<span class="xtag ${up ? 'dg' : 'dr'}">${esc(txt)}</span>`;
const xDelta = (d, had) => (had ? `${d > 0 ? '+' : '−'}${Math.abs(d)}` : 'New');
// Packages emptied with "Clear list": no "removed" list for them until the next save / revert.
// Kept per device (package id → the version it was cleared from), so a reload doesn't bring the list back.
const CLR = load('ls.cleared', {});
const CLEARED = {
  has: (id) => { const p = pkgById(id); return !!p && CLR[id] === baseVer(p)?.n; },
  add: (id) => { CLR[id] = baseVer(pkgById(id))?.n; save('ls.cleared', CLR); },
  delete: (id) => { delete CLR[id]; save('ls.cleared', CLR); },
};
function paintPkgDiff(PKG) {
  if (PKG.id in CLR && (!CLEARED.has(PKG.id) || !isDirty(PKG))) CLEARED.delete(PKG.id);
  const box = $('#pitems'); if (!box) return;
  box.querySelectorAll('.xmark').forEach((x) => x.remove());
  box.querySelectorAll('.xup, .xdown, .xchg').forEach((x) => x.classList.remove('xup', 'xdown', 'xchg'));
  paintLooseDiff(PKG);
  const bv = baseVer(PKG); if (!bv) return;
  const base = new Map(bv.items.filter((it) => byId[it.id]).map((it) => [it.id, it]));
  box.querySelectorAll('.pitem[data-idx]').forEach((row) => {
    const it = PKG.items[+row.dataset.idx], a = it && base.get(it.id); if (!it) return;
    const tags = [], st = row.querySelector('.qcol > .stepper');
    const dq = it.qty - (a?.qty || 0);
    if (dq) { st?.classList.add(dq > 0 ? 'xup' : 'xdown'); tags.push(xTag(dq > 0, xDelta(dq, a))); }
    if (a && !!a.batt !== !!it.batt) tags.push(xTag(true, it.batt ? 'Now on battery' : 'Now on AC'));
    if (a && (a.note || '') !== (it.note || '')) row.querySelector('.rowchip')?.classList.add('xchg');
    if (tags.length) row.querySelector('.meta')?.insertAdjacentHTML('afterend', `<div class="xmark xline">${tags.join('')}</div>`);
    // Accessories on this light: same outline + tag; ones taken off stay listed, struck through in red.
    const was = a ? accTally(a) : new Map(), now = accTally(it);
    row.querySelectorAll('.accrow').forEach((ar) => {
      const aid = ar.querySelector('[data-acc]')?.dataset.acc; if (!aid) return;
      const d = (now.get(aid) || 0) - (was.get(aid) || 0); if (!d) return;
      ar.querySelector('.stepper')?.classList.add(d > 0 ? 'xup' : 'xdown');
      ar.querySelector('.accnm')?.insertAdjacentHTML('beforeend', `<span class="xmark xline">${xTag(d > 0, xDelta(d, was.get(aid)))}</span>`);
    });
    // Accessories taken off aren't listed struck through: the draft bar already says something changed.
  });
  // Lights taken off aren't listed either: Discard on the draft bar brings everything back.
}
// The package's own accessories (not on a light), same marks.
function paintLooseDiff(PKG) {
  const lo = $('#ploose'); if (!lo) return;
  lo.querySelectorAll('.xmark').forEach((x) => x.remove());
  lo.querySelectorAll('.xup, .xdown').forEach((x) => x.classList.remove('xup', 'xdown'));
  const bv = baseVer(PKG); if (!bv) return;
  const was = accTally({ acc: bv.acc || [] }), now = accTally({ acc: PKG.acc || [] });
  lo.querySelectorAll('.looserow').forEach((o) => {
    const aid = o.querySelector('.tstep[data-acc]')?.dataset.acc; if (!aid) return;
    const d = (now.get(aid) || 0) - (was.get(aid) || 0); if (!d) return;
    o.querySelector('.stepper')?.classList.add(d > 0 ? 'xup' : 'xdown');
    o.querySelector('.nmrow')?.insertAdjacentHTML('beforeend', `<span class="xmark xline">${xTag(d > 0, xDelta(d, was.get(aid)))}</span>`);
  });

}
// Swipe a package row left to show its red Remove button (tap it to remove); swipe back or tap elsewhere to hide it.
function swipeRows(box) {
  let row = null, x0 = 0, y0 = 0, dx = 0, base = 0, decided = false, on = false;
  const shut = (except) => box.querySelectorAll('.pitem.slim.open').forEach((r) => { if (r !== except) { r.classList.remove('open'); r.querySelector('.rowfg').style.transform = ''; } });
  box.addEventListener('touchstart', (e) => {
    const r = e.target.closest('.pitem.slim');
    if (!r || e.target.closest('.swiperm') || e.target.closest('input, .seg')) { if (!r) shut(); return; }
    shut(r);
    row = r; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; base = r.classList.contains('open') ? -96 : 0; decided = false; on = true;
  }, { passive: true });
  box.addEventListener('touchmove', (e) => {
    if (!on) return;
    const mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
    if (!decided) { if (Math.abs(mx) < 8 && Math.abs(my) < 8) return; decided = true; if (Math.abs(my) > Math.abs(mx)) { on = false; return; } }
    dx = mx; if (e.cancelable) e.preventDefault();
    const fg = row.querySelector('.rowfg'); fg.style.transition = 'none';
    fg.style.transform = `translateX(${Math.min(0, Math.max(-140, base + dx))}px)`;
  }, { passive: false });
  const end = () => {
    if (!on) return; on = false;
    const fg = row.querySelector('.rowfg'); fg.style.transition = '';
    if (!decided) return;
    const open = base + dx < -48;
    row.classList.toggle('open', open); fg.style.transform = open ? 'translateX(-96px)' : '';
    row.querySelector('.swiperm').tabIndex = open ? 0 : -1;
  };
  box.addEventListener('touchend', end); box.addEventListener('touchcancel', end);
}
function renderPackage(view, { id }) {
  const PKG = pkgById(id);
  const savePkg = () => touchPkg(PKG);
  view.onclick = null; VFAN = false;
  // The package on screen is always the one lights and accessories are added to.
  if (PKG && activePkg() !== PKG) { setActivePkg(PKG); toast(`Adding lights to ${fullTitle(PKG)}`); }
  view.innerHTML = `
    <div class="pinhead pkcrumb">${crumbsHtml(PKG)}</div>
    <div class="pinhead pin2 pkhdr">
      <div class="pkghero">
        <div class="pkgnamerow"><span class="pknamewrap"><input class="pkgname big" id="pname" aria-label="Order name" placeholder="Order name (e.g. Main unit, 2nd unit, Stage 5)" value="${esc(PKG.name)}"><button type="button" class="pkswico" data-act="pkswitch" aria-label="Switch order, compare or clear" title="Switch order, compare or clear" aria-haspopup="menu">${CHEV_ICO}</button></span>
        <span id="psave">${hdrSaveHtml(PKG)}</span></div></div>
    </div>
    <div class="pcard"><div id="psum">${pkgSummaryHtml(PKG)}</div><div id="ptop">${draftBarHtml(PKG)}</div><div id="pvers">${versionsHtml(PKG)}</div></div>
    ${PKG.items.length ? '' : `<div class="empty">This order is empty.<br>Tap <b>+ Lights</b>, then <b>+ Order</b> on any light.</div>`}
    <div class="plisthead" id="plisthead"${PKG.items.length || (PKG.acc || []).length ? '' : ' hidden'}><button type="button" class="pclear" id="pclear">Clear list</button></div>
    <div id="pitems">${groupedItemsHtml(PKG.items, true, PKG.id)}</div>
    <div id="ploose" data-pid="${PKG.id}">${looseHtml(PKG, true)}</div>
    <div id="paccsum" data-pid="${PKG.id}">${pkgAccSumHtml(PKG)}</div>
    ${PKG.items.length ? `<div class="section"><h2>Notes</h2><textarea class="pnote" id="pnotes" placeholder="Location power, access, call times…">${esc(PKG.notes)}</textarea></div>` : ''}
    <div class="addrow"><button class="btn ghost addto${activePkg() === PKG ? ' on' : ''}" id="paddto">+ Lights</button>
      <span id="vsave2w">${isDirty(PKG) ? `<button class="btn savebtn" data-vsave>Save as v${nextVerN(PKG)}</button>` : ''}</span></div>
    ${actRow('p', PKG.items.length)}`;

  const refreshTotals = () => { const s = $('#psum'); if (s) s.innerHTML = pkgSummaryHtml(PKG); };
  // Typing doesn't redraw the page, but the "Current / edited since" chip should follow along.
  const refreshVers = () => { const v = $('#pvers'); if (v) { v.innerHTML = versionsHtml(PKG); $('#ptop').innerHTML = draftBarHtml(PKG); $('#psave').innerHTML = hdrSaveHtml(PKG); $('#vsave2w').innerHTML = isDirty(PKG) ? `<button class="btn savebtn" data-vsave>Save as v${nextVerN(PKG)}</button>` : ''; wireVers(); } refreshAccSum(PKG); paintPkgDiff(PKG); const lh = $('#plisthead'); if (lh) lh.hidden = !(PKG.items.length || (PKG.acc || []).length); };
  // The name box is as wide as its text, so the switch arrow sits right after the name.
  const fitName = () => { const i = $('#pname'); if (!i) return; const cs = getComputedStyle(i), c = fitName.c || (fitName.c = document.createElement('canvas').getContext('2d'));
    c.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; c.letterSpacing = cs.letterSpacing;
    // A little slack: canvas and the input can round a heavy font differently, which clipped the last letter.
    i.style.width = `${Math.ceil(c.measureText(i.value || i.placeholder).width * 1.04) + 14}px`; };
  $('#pname').oninput = (e) => { PKG.name = e.target.value; savePkg(); fitName(); };
  fitName(); requestAnimationFrame(fitName); document.fonts?.ready.then(fitName);
  if (!renderPackage.fitRO) { renderPackage.fitRO = true; addEventListener('resize', () => { if ($('#pname')) fitName(); }); }
  const notes = $('#pnotes'); if (notes) notes.oninput = (e) => { PKG.notes = e.target.value; savePkg(); refreshVers(); };
  $('#paddto').onclick = () => { setActivePkg(PKG); toast(`Adding lights to ${fullTitle(PKG)}`); LEAVE_OK = true; location.hash = '#/'; };

  $('#pitems').onclick = (e) => {
    const rb = e.target.closest('[data-xres]');
    if (rb) { const a = baseVer(PKG)?.items.find((x) => x.id === rb.dataset.xres); if (a) { PKG.items.push(clone(a)); tick(); savePkg(); renderPackage(view, { id }); toast(`Put back ${byId[a.id].model}`); } return; }
    const b = e.target.closest('[data-pact]'); if (!b) return;
    const idx = +b.closest('.pitem').dataset.idx; const it = PKG.items[idx];
    const act = b.dataset.pact;
    if (act === 'rowsheet') {
      openRowSheet(PKG, it, (full) => { savePkg(); if (full) { const y = window.scrollY; renderPackage(view, { id }); window.scrollTo(0, y); } else refreshVers(); });
      return;
    }
    // Keep the tapped button under the finger: the redraw can add the "unsaved" bar or change marks above it.
    const sel = `.pitem[data-idx="${idx}"] [data-pact="${act}"]${b.dataset.acc ? `[data-acc="${b.dataset.acc}"]` : ''}`;
    const y0 = b.getBoundingClientRect().top;
    const hold = () => { const n = view.querySelector(sel) || view.querySelector(`.pitem[data-idx="${idx}"]`); if (n) { const d = n.getBoundingClientRect().top - y0; if (Math.abs(d) > 0.5) window.scrollBy(0, d); } };
    if (/^(inc|dec|rm|accinc|accdec|accrm|addparts)$/.test(act)) tick();
    if (act === 'inc') it.qty++;
    else if (act === 'dec') { if (it.qty > 1) it.qty--; else { PKG.items.splice(idx, 1); } }
    else if (act === 'rm') PKG.items.splice(idx, 1);
    else if (act === 'ac') it.batt = false;
    else if (act === 'batt') it.batt = true;
    else if (act === 'addparts') { const n = addNeededParts(it); toast(n ? `Added ${n} ring${n === 1 ? '' : 's'} / adapter${n === 1 ? '' : 's'}` : 'Nothing missing'); }
    else return;
    savePkg(); renderPackage(view, { id }); hold();
  };
  // Same for the package's own accessories (their steppers are handled by the shared tile code).
  $('#ploose').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act="tinc"], [data-act="tdec"]'); if (!b) return;
    setTimeout(refreshVers, 0); // the step itself runs in the app-wide handler; then the draft bar and Save button catch up
    const aid = b.closest('.tstep')?.dataset.acc, act = b.dataset.act, y0 = b.getBoundingClientRect().top;
    requestAnimationFrame(() => { const n = view.querySelector(`#ploose .tstep[data-acc="${aid}"] [data-act="${act}"]`); if (n) { const d = n.getBoundingClientRect().top - y0; if (Math.abs(d) > 0.5) window.scrollBy(0, d); } });
  }, true);
  swipeRows($('#pitems'));
  refreshTotals();
  paintPkgDiff(PKG);

  async function saveVer(e) {
    if (!isDirty(PKG)) { toast(`No changes since v${baseVer(PKG).n}`); return; }
    tick(); const v = saveVersion(PKG); toast(`Saved version ${v.n}`); refreshVers();
  }
  // Empty the list being edited (lights and their accessories, plus the package's own accessories).
  // Saved versions and the notes stay, so a saved version can be loaded back.
  $('#pclear')?.addEventListener('click', clearList);
  async function clearList() {
    const n = pkgFixtures(PKG), saved = PKG.versions.length;
    if (!await askConfirm({ title: `Clear ${pkgTitle(PKG)}?`, body: `Removes ${n === 1 ? 'the 1 fixture and its' : `all ${n} fixtures and their`} accessories from the list. ${saved ? 'Saved versions stay, so you can load one back.' : "There's no saved version, so this can't be undone."}`, ok: 'Clear list', danger: true })) return;
    tick(); PKG.items = []; PKG.acc = []; CLEARED.add(PKG.id);
    savePkg(); renderPackage(view, { id }); toast(`Cleared ${pkgTitle(PKG)}`);
  }
  // Throw away the draft's changes since the newest version.
  async function revertList() {
    const bv = baseVer(PKG); if (!bv || !isDirty(PKG)) return;
    if (!await askConfirm({ title: `Discard changes since v${bv.n}?`, body: `The draft goes back to v${bv.n} as it was saved. This can't be undone.`, ok: 'Discard changes', danger: true })) return;
    loadVersion(PKG, bv.n); renderPackage(view, { id }); toast(`Draft is back to v${bv.n}`);
  }
  PKG_ACTS = { id: PKG.id, clear: clearList, cmp: () => pickCompare(PKG, isDirty(PKG) ? 'now' : lastVer(PKG).n) };
  function wireVers() {
    wireStrip(view, PKG, () => renderPackage(view, { id }));
    view.querySelectorAll('[data-vsave]').forEach((b) => { b.onclick = saveVer; });
    view.querySelectorAll('[data-vrevert]').forEach((b) => { b.onclick = revertList; });
    const log = $('#psent .sentlog');
    if (log) log.onclick = async (e) => {
      const b = e.target.closest('[data-sto]'); if (!b) return;
      const s = PKG.shares[+b.dataset.sto];
      const to = await askText({ title: `Who got v${s.v}?`, placeholder: 'e.g. Gaffer — Mike, production office', value: s.to || '', hint: 'Optional. Shown in the Sent list.' });
      if (to === null) return;
      s.to = to; savePkg(); refreshVers();
    };
  }
  wireVers();

  if ($('#pshare')) {
    $('#pshare').onclick = () => openShareSheet(PKG);
  }
  if ($('#pview')) $('#pview').onclick = () => viewPdf(PKG);
  $('#pdup').onclick = async () => { const c = createPkg(`${pkgTitle(PKG)} (copy)`, PKG, projOf(PKG)); toast('Duplicated — now editing the copy'); location.hash = `#/package/${c.id}`; };
  $('#pdel').onclick = async () => { if (await confirmDelPkg(PKG)) { deletePkg(PKG); replaceHash(projOf(PKG) ? `#/project/${projOf(PKG)}` : '#/package'); } };
  if (ROW_REOPEN && ROW_REOPEN.pid === id && PKG) { const ri = PKG.items.findIndex((x) => x.id === ROW_REOPEN.lid); ROW_REOPEN = null;
    // after the Back navigation has fully settled (a sheet open during it would be closed by it)
    if (ri >= 0) setTimeout(() => { if (currentRoute().name === "pkgedit" && currentRoute().id === id) view.querySelector(`.pitem[data-idx="${ri}"] [data-pact="rowsheet"]`)?.click(); }, 450); }
}

// One version, read-only: what was in it, with compare / restore / delete.
function renderVersion(view, { id, n }) {
  const P = pkgById(id), V = P.versions.find((v) => v.n === n), lv = lastVer(P), sent = sentOf(P, n);
  if (!V) { replaceHash(`#/package/${id}`); return; }
  const same = !isDirty(P) && V === lv;
  view.onclick = null;
  view.innerHTML = `
    ${backBtn()}
    <h1 class="vpk">Version ${V.n}${V === lv ? ' <span class="tag">Newest</span>' : ''}</h1>
    <div class="muted">${fmtWhen(V.at)}${V.label ? ` · ${esc(V.label)}` : ''}</div>
    <p class="vsent${sent.length ? '' : ' no'}">${sent.length ? sent.map((x) => `Sent ${esc(x.how)} · ${fmtWhen(x.at)}${x.to ? ` to ${esc(x.to)}` : ''}`).join('<br>') : 'Not sent'}</p>
    <div class="info vro">Read-only. ${same ? 'The draft is the same as this version.' : 'Restore it to make it the draft again.'}</div>
    <div class="vacts">
      ${same ? '' : `<a class="btn ghost" href="#/package/${id}/compare/${n}/now">Compare with draft</a><button class="btn ghost vrestore" data-vrestore>Restore to draft</button>`}
      <a class="btn" href="#/package/${id}">Back to draft</a>
    </div>
    ${groupedItemsHtml(V.items.filter((it) => byId[it.id]), false)}
    ${looseHtml({ acc: (V.acc || []).filter((a) => accById[a]) }, false)}
    ${V.notes ? `<div class="section"><h2>Notes</h2><div class="box"><div class="note" style="white-space:pre-wrap">${esc(V.notes)}</div></div></div>` : ''}
    <button type="button" class="linkbtn vdelbtn" data-vdel>Delete version ${V.n}</button>`;
  const rs = $('[data-vrestore]');
  if (rs) rs.onclick = () => askRestore(P, n);
  $('[data-vdel]').onclick = async () => {
    if (!await askConfirm({ title: `Delete version ${n}?`, body: `${sent.length ? 'It stays listed in the Sent log, marked deleted. ' : ''}The draft and other versions aren't changed. This can't be undone.`, ok: 'Delete', danger: true })) return;
    P.versions = P.versions.filter((v) => v.n !== n); touchPkg(P); toast(`Deleted v${n}`); replaceHash(`#/package/${id}`);
  };
}

// What changed between two versions of a package ('now' = current list).
function diffItems(A, B) {
  const ma = new Map(A.filter((it) => byId[it.id]).map((it) => [it.id, it]));
  const mb = new Map(B.filter((it) => byId[it.id]).map((it) => [it.id, it]));
  return [...new Set([...ma.keys(), ...mb.keys()])].map((id) => {
    const a = ma.get(id), b = mb.get(id);
    if (!a) return { kind: 'add', id, b };
    if (!b) return { kind: 'rm', id, a };
    const ch = [], dq = b.qty - a.qty; // a quantity change reads as "Added 2× …" / "Dropped 2× …" with the new total
    const aa = accTally(a), bb = accTally(b), nm = (x, n) => `${n > 1 ? `${n}× ` : ''}${accBrandName(accById[x])}`;
    const accAdd = [...bb].filter(([x, n]) => n > (aa.get(x) || 0)).map(([x, n]) => nm(x, n - (aa.get(x) || 0)));
    const accRm = [...aa].filter(([x, n]) => n > (bb.get(x) || 0)).map(([x, n]) => nm(x, n - (bb.get(x) || 0)));
    const accCh = accAdd.length + accRm.length; // shown as their own rows on the compare sheet
    if (!!a.batt !== !!b.batt) ch.push(b.batt ? 'Now on battery' : 'Now on AC');
    if ((a.note || '') !== (b.note || '')) ch.push(b.note ? `Note: “${b.note}”` : 'Note removed');
    return { kind: dq > 0 ? 'add' : dq < 0 ? 'rm' : ch.length || accCh ? 'chg' : 'same', id, a, b, ch, dq };
  });
}
function renderVdiff(view, { id, a, b }) {
  const P = pkgById(id), vs = P.versions;
  const ok = (x) => x === 'now' || vs.some((v) => v.n === +x);
  if (!ok(a)) a = vs.length ? String(vs[Math.max(0, vs.length - (isDirty(P) ? 1 : 2))].n) : 'now';
  if (!ok(b)) b = 'now';
  const A = verOf(P, a === 'now' ? 'now' : +a), B = verOf(P, b === 'now' ? 'now' : +b);
  const name = (v) => (v.n === 'now' ? 'Draft' : `v${v.n}`);
  const opts = (sel) => `${vs.map((v) => `<option value="${v.n}"${String(v.n) === sel ? ' selected' : ''}>v${v.n} · ${shortDate(v.at)}${sentOf(P, v.n).length ? ' · sent' : ''}${v.label ? ` · ${esc(v.label)}` : ''}</option>`).join('')}<option value="now"${sel === 'now' ? ' selected' : ''}>${isDirty(P) || !baseVer(P) ? 'Draft' : `Draft (same as v${baseVer(P).n})`}</option>`;
  // The right-hand column can be edited when it is the draft.
  const EDIT = b === 'now';
  const D = diffItems(A.items, B.items);
  const cnt = (k) => D.filter((d) => d.kind === k).length;
  const changed = D.filter((d) => d.kind !== 'same');
  const notesChanged = (A.notes || '') !== (B.notes || '');
  const la = accTally({ acc: A.acc }), lb = accTally({ acc: B.acc });
  const looseIds = [...new Set([...la.keys(), ...lb.keys()])];
  const looseDiff = looseIds.some((x) => (la.get(x) || 0) !== (lb.get(x) || 0));
  // Side-by-side table of every unit in either version, grouped by source: old qty | change | new qty.
  const qa = (d) => (d.a ? d.a.qty : 0), qb = (d) => (d.b ? d.b.qty : 0);
  const delta = (n) => (n > 0 ? `<b class="up">+${n}</b>` : n < 0 ? `<b class="dn">−${-n}</b>` : '');
  const cell = (n) => (n ? `<b>${n}</b>` : '<span class="faint">—</span>');
  const SRC = Object.fromEntries(SRC_ORDER.map(([k, lab]) => [k, lab]));
  const groups = [...SRC_ORDER.map(([, lab]) => lab), 'Other'].map((lab) => [lab, D.filter((d) => (SRC[byId[d.id].source] || 'Other') === lab)]).filter(([, g]) => g.length);
  // One indented row per accessory on a light (or on the package itself when lid is '').
  const accRow = (aid, na, nb, lid, editable) => {
    const x = accById[aid], dq = nb - na, kind = !na ? 'add' : !nb ? 'rm' : dq > 0 ? 'up' : dq < 0 ? 'down' : 'same';
    return `<div class="dtr dacc ${kind}">
      <a class="dnm" href="#/acc/${aid}"><img loading="lazy" src="${esc(imgOf(aid))}" alt=""><span><b>${esc(accBrandName(x))}</b><small>${esc(x.type)}</small></span></a>
      <span class="dq">${cell(na)}</span>
      <span class="dq dd">${dq ? delta(dq) : '<span class="faint">·</span>'}</span>
      ${EDIT && editable ? `<span class="dq dnewq"><span class="stepper sm"><button data-daq="-1" data-acc="${aid}" data-id="${lid}" aria-label="One less ${esc(x.name)}">−</button><span>${nb}</span><button data-daq="1" data-acc="${aid}" data-id="${lid}" aria-label="One more ${esc(x.name)}">+</button></span></span>`
        : `<span class="dq dnewq">${cell(nb)}</span>`}</div>`;
  };
  const accRowsOf = (d) => {
    const ta = accTally(d.a), tb = accTally(d.b);
    return [...new Set([...ta.keys(), ...tb.keys()])].map((aid) => accRow(aid, ta.get(aid) || 0, tb.get(aid) || 0, d.id, !!d.b)).join('');
  };
  const row = (d) => {
    const l = byId[d.id], dq = qb(d) - qa(d);
    const kind = !d.a ? 'add' : !d.b ? 'rm' : dq > 0 ? 'up' : dq < 0 ? 'down' : d.kind;
    return `<div class="dtr ${kind}">
      <a class="dnm" href="#/light/${l.id}"><img src="${esc(imgOf(l.id))}" alt=""><span><b>${esc(l.model)}</b><small>${esc(l.brand)}</small>${(d.ch || []).map((c) => `<small class="chg">${esc(c)}</small>`).join('')}</span></a>
      <span class="dq">${cell(qa(d))}</span>
      <span class="dq dd">${dq ? delta(dq) : d.kind === 'chg' ? '<b class="ed">edited</b>' : '<span class="faint">·</span>'}</span>
      ${EDIT ? `<span class="dq dnewq"><span class="stepper sm"><button data-dq="-1" data-id="${l.id}" aria-label="One less ${esc(l.model)}">−</button><span>${qb(d)}</span><button data-dq="1" data-id="${l.id}" aria-label="One more ${esc(l.model)}">+</button></span></span>`
        : `<span class="dq dnewq">${cell(qb(d))}</span>`}</div>${accRowsOf(d)}`;
  };
  const sum = (g, f) => g.reduce((n, d) => n + f(d), 0);
  const ta = sum(D, qa), tb = sum(D, qb);
  view.onclick = null;
  // Save sits in the pinned header, next to the title, while the draft has changes.
  // Each side's picker carries a small button: an older version can be restored to the draft; the draft, or the
  // version the draft is the same as, says "Use this version" and goes back to the package as it is.
  const latest = vs[vs.length - 1]?.n, isDraftNow = (x) => !isDirty(P) && +x === latest;
  const vsel = (sid, lab, x) => `<span class="vsel"><select id="${sid}" aria-label="${lab}">${opts(x)}</select>${x === 'now' || isDraftNow(x)
    ? '<button type="button" class="vselbtn" data-vuse>Use this version</button>'
    : `<button type="button" class="vselbtn" data-vrest="${x}">Restore to draft</button>`}</span>`;
  const saveBtn = isDirty(P) ? `<button class="btn small savebtn" data-dsave>Save draft as v${nextVerN(P)}</button>` : '';
  view.innerHTML = `
    <div class="pinhead">
      ${backBtn()}
      <div class="vtitle"><div><h1 class="vpk">Compare versions</h1><div class="muted">${esc(fullTitle(P))}</div></div>${saveBtn}</div>
      <div class="vpick">${vsel('va', 'From', a)}<button class="btn small ghost" id="vswap" aria-label="Swap">⇄</button>${vsel('vb', 'To', b)}</div>
    </div>
    ${changed.length || notesChanged || looseDiff ? '' : '<div class="dsum"><span>No differences</span></div>'}
    <div class="dtable${EDIT ? ' edit' : ''}">
      <div class="dth"><span>Unit</span><span>${esc(name(A))}</span><span>Change</span><span>${esc(name(B))}</span></div>
      ${groups.map(([lab, g]) => `<div class="dtg"><span><span class="tag ${CHIPCLS.source[lab] || ''}">${esc(lab)}</span></span><span class="dq">${sum(g, qa)}</span><span class="dq dd">${delta(sum(g, qb) - sum(g, qa))}</span><span class="dq dnewq">${sum(g, qb)}</span></div>
        ${g.map(row).join('')}`).join('')}
      ${looseIds.length ? `<div class="dtg"><span><span class="tag accsrc">Accessories</span></span><span class="dq"></span><span class="dq dd"></span><span class="dq dnewq"></span></div>
        ${looseIds.map((aid) => accRow(aid, la.get(aid) || 0, lb.get(aid) || 0, '', true)).join('')}` : ''}
      <div class="dtg dtot"><span>Total units</span><span class="dq">${ta}</span><span class="dq dd">${delta(tb - ta)}</span><span class="dq dnewq">${tb}</span></div>
    </div>
    ${notesChanged ? `<div class="drow chg notes"><span><span class="tag">Notes changed</span>${A.notes ? `<span class="meta">Before: ${esc(A.notes)}</span>` : ''}<span class="meta chg">${B.notes ? `Now: ${esc(B.notes)}` : 'Notes removed'}</span></span></div>` : ''}`;
  const go = () => replaceHash(`#/package/${id}/compare/${$('#va').value}/${$('#vb').value}`);
  $('#va').onchange = go; $('#vb').onchange = go;
  // +/− on the right column edits the draft itself.
  view.querySelector('.dtable').onclick = (e) => {
    const ab = e.target.closest('[data-daq]');
    if (ab) {
      const aid = ab.dataset.acc, lid = ab.dataset.id, d = +ab.dataset.daq;
      const it = lid ? P.items.find((x) => x.id === lid) : P;
      if (!it) return;
      if (d > 0) it.acc = [...(it.acc || []), aid];
      else { const k = (it.acc || []).lastIndexOf(aid); if (k >= 0) it.acc.splice(k, 1); }
    }
    const btn = e.target.closest('[data-dq]'); if (!btn && !ab) return;
    tick();
    const lid = btn?.dataset.id, d = btn ? +btn.dataset.dq : 0;
    const i = btn ? P.items.findIndex((x) => x.id === lid) : -2;
    if (!btn) {}
    else if (i >= 0) { P.items[i].qty += d; if (P.items[i].qty <= 0) P.items.splice(i, 1); }
    else if (d > 0) { const src = A.items.find((x) => x.id === lid); P.items.push(src ? { ...clone(src), qty: 1 } : { id: lid, qty: 1 }); }
    touchPkg(P);
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
  };
  $('#vswap').onclick = () => replaceHash(`#/package/${id}/compare/${b}/${a}`);
  view.querySelectorAll('[data-vrest]').forEach((x) => { x.onclick = () => askRestore(P, +x.dataset.vrest); });
  view.querySelectorAll('[data-vuse]').forEach((x) => { x.onclick = () => { location.hash = `#/package/${id}`; }; });
  view.querySelectorAll('[data-dsave]').forEach((ds) => { ds.onclick = async () => {
    tick(); const v = saveVersion(P); toast(`Saved version ${v.n}`);
    location.hash = `#/package/${id}`; // saved: back to the package
  }; });
}

/* ---------- account + sync ---------- */
// Packages are saved on the device first (works offline on a scout); when signed in they also sync
// to the account. Each package carries an edit time; the newer copy wins.
const LOOSE = '_acc'; // marker row in a synced package's items holding its loose accessories (older apps skip it)
// Projects and packages sync the same way: newest edit wins, deletions travel as "deleted" rows.
const SYNC_KINDS = [
  { table: 'favorites', list: () => PKGS.favs, gone: 'goneFav', optional: true,
    from: (r) => ({ id: r.id, created: r.created, updated: r.updated }),
    to: (l) => ({ id: l.id, created: l.created || l.updated, updated: l.updated }),
    blank: {} },
  { table: 'projects', list: () => PKGS.projects, gone: 'goneProj',
    from: (r) => ({ id: r.id, name: r.name, notes: r.notes || '', ...(r.info !== undefined ? { info: r.info || {} } : {}), created: r.created, updated: r.updated }),
    to: (l) => ({ id: l.id, name: l.name || '', notes: l.notes || '', info: l.info || {}, created: l.created || l.updated, updated: l.updated }),
    blank: { name: '', notes: '', info: {} } },
  { table: 'packages', list: () => PKGS.list, gone: 'gone',
    from: (r) => ({ id: r.id, name: r.name, notes: r.notes || '', project: r.project || '', items: (r.items || []).filter((it) => byId[it.id]), acc: ((r.items || []).find((it) => it.id === LOOSE)?.acc || []).filter((a) => accById[a]), versions: r.versions || [], shares: r.shares || [], created: r.created, updated: r.updated }),
    to: (l) => ({ id: l.id, name: l.name || '', notes: l.notes || '', project: l.project || '', items: l.acc?.length ? [...l.items, { id: LOOSE, acc: l.acc }] : l.items, versions: l.versions || [], shares: l.shares || [], created: l.created || l.updated, updated: l.updated }),
    blank: { name: '', notes: '', project: '', items: [], versions: [], shares: [] } },
];
async function syncKind(K) {
  const list = K.list(), remote = await Cloud.pull(K.table);
  const rById = Object.fromEntries(remote.map((r) => [r.id, r]));
  let changed = false;
  for (const r of remote) {
    const l = list.find((x) => x.id === r.id), gone = PKGS[K.gone].find((g) => g.id === r.id);
    if (r.deleted) {
      if (l && l.updated <= r.updated) { list.splice(list.indexOf(l), 1); changed = true; }
    } else if (!l) {
      if (!(gone && gone.updated >= r.updated)) { list.push(K.from(r)); changed = true; }
    } else if (r.updated > l.updated) { Object.assign(l, K.from(r)); changed = true; }
  }
  const rows = [
    ...list.filter((l) => !rById[l.id] || l.updated > rById[l.id].updated).map((l) => ({ ...K.to(l), deleted: false })),
    ...PKGS[K.gone].filter((g) => rById[g.id] && !rById[g.id].deleted && g.updated >= rById[g.id].updated) // only ones the account has
      .map((g) => ({ id: g.id, ...K.blank, created: rById[g.id].created || g.updated, updated: g.updated, deleted: true })),
  ];
  await Cloud.push(K.table, rows);
  PKGS[K.gone] = [];
  return changed;
}
const SYNC = { state: 'idle', at: +localStorage.getItem('ls.syncedAt') || 0, err: '' };
let syncTimer = null, syncing = null, syncAgain = false;
function syncSoon(ms = 1500) {
  if (!window.Cloud || !Cloud.user()) return;
  clearTimeout(syncTimer); syncTimer = setTimeout(syncNow, ms);
}
async function syncNow() {
  if (!window.Cloud || !Cloud.user()) return;
  if (syncing) { syncAgain = true; return syncing; }
  syncing = (async () => {
    SYNC.state = 'syncing'; SYNC.err = ''; syncUi();
    try {
      let changed = false;
      for (const K of SYNC_KINDS) {
        // Favorites need their own table (supabase/schema.sql); until it exists, everything else still syncs.
        try { changed = (await syncKind(K)) || changed; } catch (e) { if (!K.optional || !/favorites|relation|schema cache|PGRST20/i.test(`${e.message} ${e.code}`)) throw e; }
      }
      FAVS = new Set(PKGS.favs.map((f) => f.id));
      if (changed && currentRoute().name === 'catalog') document.querySelectorAll('.favbtn').forEach((b) => { if (b.classList.contains('on') !== FAVS.has(b.dataset.id)) b.outerHTML = favBtn(b.dataset.id); });
      savePkgs(true);
      SYNC.state = 'ok'; SYNC.at = Date.now(); localStorage.setItem('ls.syncedAt', String(SYNC.at));
      if (changed) refreshPkgViews();
    } catch (e) {
      SYNC.state = navigator.onLine === false || e instanceof TypeError ? 'offline' : 'error';
      SYNC.err = e.message || String(e);
    } finally {
      syncing = null; syncUi();
      if (syncAgain) { syncAgain = false; syncSoon(300); }
    }
  })();
  return syncing;
}
// Re-draw package screens after a sync brought changes, unless the user is typing in one.
function refreshPkgViews() {
  const r = currentRoute(), a = document.activeElement;
  if (!['package', 'pkgedit', 'account', 'project', 'version', 'vdiff'].includes(r.name)) return;
  if (a && /INPUT|TEXTAREA/.test(a.tagName) && $('#view').contains(a)) return;
  if (['pkgedit', 'version', 'vdiff'].includes(r.name) && !pkgById(r.id)) { replaceHash('#/package'); return; }
  if (r.name === 'project' && !projById(r.id)) { replaceHash('#/package'); return; }
  const y = window.scrollY; render(); window.scrollTo(0, y);
}
const ago = (t) => { const s = (Date.now() - t) / 1000; return s < 50 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} hr ago` : shortDate(t); };
function syncLine() {
  if (SYNC.state === 'syncing') return 'Syncing…';
  if (SYNC.state === 'offline') return 'Offline — changes are saved on this phone and will sync when you\'re back online.';
  if (SYNC.state === 'error') return `Sync problem: ${SYNC.err}`;
  return SYNC.at ? `Synced ${ago(SYNC.at)}` : 'Not synced yet';
}
function syncUi() {
  const el = $('#syncline'); if (el) { el.textContent = syncLine(); el.className = `syncline ${SYNC.state}`; }
  const dot = $('#acctBtn'); if (dot) dot.classList.toggle('in', !!(window.Cloud && Cloud.user()));
}

const AUTH = { step: 'email', email: '', busy: false, msg: '' };
/* Contact details (Account page). Kept on this device; offered as an option when sending a PDF or text. */
let PROFILE = load('ls.profile', { name: '', email: '', phone: '', title: '' });
const PROFILE_FIELDS = [['name', 'Name', 'text', 'name', 'Your name'], ['title', 'Job title', 'text', 'organization-title', 'e.g. Gaffer, Lighting designer'],
  ['email', 'Email', 'email', 'email', 'you@example.com'], ['phone', 'Phone', 'tel', 'tel', '(555) 555-0123']];
const hasContact = () => PROFILE_FIELDS.some(([k]) => (PROFILE[k] || '').trim());
const contactRows = () => [
  ['Prepared by', [PROFILE.name, PROFILE.title].map((x) => (x || '').trim()).filter(Boolean).join(', ')],
  ['Email', (PROFILE.email || '').trim()], ['Phone', (PROFILE.phone || '').trim()]].filter(([, v]) => v);
const profileHtml = () => `<h2 class="acct-sub">Contact details</h2>
  <p class="muted acct-p">Optional. When you send an order as a PDF or text you can choose to include these.</p>
  <div class="box acctbox profbox">${PROFILE_FIELDS.map(([k, lab, type, ac, ph]) => `<label class="acctrow"><span class="faint">${lab}</span><input data-prof="${k}" type="${type}" autocomplete="${ac}" placeholder="${esc(ph)}" value="${esc(PROFILE[k] || '')}"></label>`).join('')}</div>`;
// Preferences on the Account page (units used to sit in the top bar).
const prefsHtml = () => `<h2 class="acct-sub">Preferences</h2>
  <div class="box acctbox"><div class="acctrow prefrow"><span class="faint">Units</span><span class="seg"><button type="button" data-units="imp" class="${imp() ? 'on' : ''}">ft · lb</button><button type="button" data-units="met" class="${imp() ? '' : 'on'}">m · kg</button></span></div>
    ${[['sound', 'Sound', soundOn()], ['haptics', 'Haptics', hapticsOn()]].map(([k, lab, on]) => `<div class="acctrow prefrow"><span class="faint">${lab}</span><span class="seg"><button type="button" data-pref="${k}" data-v="1" class="${on ? 'on' : ''}">On</button><button type="button" data-pref="${k}" data-v="0" class="${on ? '' : 'on'}">Off</button></span></div>`).join('')}
    <div class="acctrow prefrow"><span class="faint">Favorites</span><span class="prefsw"><span class="faint" id="favn">${PKGS.favs.length ? `${PKGS.favs.length} saved` : 'None'}</span><a class="btn small ghost" href="#/favorites">Manage ›</a></span></div>
    <div class="acctrow prefrow"><span class="faint">Version</span><span class="faint" id="appver">…</span></div></div>`;
const wirePrefs = (view) => {
  view.querySelectorAll('[data-units]').forEach((b) => { b.onclick = () => { SET.units = b.dataset.units; save('ls.set', SET); view.querySelectorAll('[data-units]').forEach((x) => x.classList.toggle('on', x === b)); }; });
  view.querySelectorAll('[data-pref]').forEach((b) => { b.onclick = () => {
    const k = b.dataset.pref; SET[k] = b.dataset.v === '1'; save('ls.set', SET);
    view.querySelectorAll(`[data-pref="${k}"]`).forEach((x) => x.classList.toggle('on', x === b));
    if (SET[k]) tick(); // a sample of what was just switched on
  }; });
  const av = view.querySelector('#appver');
  if (av) (window.caches ? caches.keys() : Promise.resolve([])).then((ks) => { const v = ks.map((k) => (k.match(/^ls-v(\d+)/) || [])[1]).filter(Boolean).sort((a, b) => b - a)[0]; av.textContent = v ? `v${v}` : 'not installed'; }).catch(() => { av.textContent = '—'; });
};
const wireProfile = (view) => view.querySelectorAll('[data-prof]').forEach((i) => { i.oninput = () => { PROFILE[i.dataset.prof] = i.value; save('ls.profile', PROFILE); }; });
// Share-sheet checkbox: ticked when there are details to include.
const contactCk = () => hasContact()
  ? `<label class="shck"><input type="checkbox" id="shcontact" checked><span><b>Include my contact details</b><small>${esc(contactRows().map(([, v]) => v).join(' · '))}</small></span></label>`
  : `<label class="shck off"><input type="checkbox" disabled><span><b>Include my contact details</b><small>Add them on the Account page first</small></span></label>`;

// Contact us (Account page): a short form that's emailed to us behind the scenes.
const CONTACT_TOPICS = ['Add a light', 'Need help', 'Feature idea', 'Something else'];
const contactUsHtml = () => `<div class="box contactbox">
  <h2 class="acct-sub">Want a light added? Need help? Have a feature idea?</h2>
  <p class="muted acct-p">We read every message and reply by email.</p>
  <button type="button" class="btn" id="acontact">Contact us</button></div>`;
function openContactSheet() {
  const u = window.Cloud && Cloud.user();
  const el = document.createElement('div');
  el.className = 'sheetwrap';
  el.innerHTML = `<div class="sheet contactsheet" role="dialog" aria-label="Contact us">
    <div class="sheethead"><b>Contact us</b><button class="xbtn" data-s="close" aria-label="Close">×</button></div>
    <form class="cform" novalidate>
      <div class="ctopics" role="radiogroup" aria-label="Topic">${CONTACT_TOPICS.map((t, i) => `<button type="button" class="chip${i ? '' : ' on'}" role="radio" aria-checked="${i ? 'false' : 'true'}" data-topic="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      <label><span>Name</span><input id="cname" autocomplete="name" maxlength="120" placeholder="Your name" value="${esc(PROFILE.name || '')}"></label>
      <label><span>Email <i>required</i></span><input id="cemail" type="email" autocomplete="email" maxlength="200" required placeholder="you@example.com" value="${esc(PROFILE.email || u?.email || '')}"></label>
      <label><span>Message <i>required</i></span><textarea id="cmsg" rows="5" maxlength="5000" required placeholder="Which light, what you need help with, or your idea…"></textarea></label>
      <p class="cerr" id="cerr" hidden></p>
      <button class="btn" type="submit" id="csend">Send</button>
    </form></div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('open'));
  const close = () => { el.classList.remove('open'); setTimeout(() => el.remove(), 200); };
  let topic = CONTACT_TOPICS[0];
  const err = (t) => { const p = el.querySelector('#cerr'); p.textContent = t; p.hidden = !t; };
  el.onclick = (e) => {
    if (e.target === el || e.target.closest('[data-s="close"]')) return close();
    const c = e.target.closest('[data-topic]'); if (!c) return;
    topic = c.dataset.topic;
    el.querySelectorAll('[data-topic]').forEach((b) => { const on = b === c; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
  };
  el.querySelector('form').onsubmit = async (e) => {
    e.preventDefault();
    const name = el.querySelector('#cname').value.trim(), email = el.querySelector('#cemail').value.trim(), message = el.querySelector('#cmsg').value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { err('Please enter your email address so we can reply.'); el.querySelector('#cemail').focus(); return; }
    if (!message) { err('Please write a message.'); el.querySelector('#cmsg').focus(); return; }
    err('');
    const b = el.querySelector('#csend'); b.disabled = true; b.textContent = 'Sending…';
    try {
      await Cloud.contact({ name, email, topic, message });
      close(); toast('Thanks! Your message was sent.');
    } catch (x) {
      b.disabled = false; b.textContent = 'Send';
      err(/too many/i.test(x.message) ? 'Too many messages in the last hour. Please try again later.' : navigator.onLine ? "Couldn't send right now. Please try again in a moment." : "You're offline. Connect and try again.");
    }
  };
  setTimeout(() => el.querySelector(el.querySelector('#cemail').value ? '#cmsg' : '#cemail').focus(), 250);
}

// The app needs an account (when accounts are switched on). Shared package links stay open to anyone.
const needsLogin = () => !!(window.Cloud && Cloud.enabled && !Cloud.user());
function renderAccount(view, r, gate = false) {
  const u = window.Cloud && Cloud.user();
  if (!window.Cloud || !Cloud.enabled) {
    view.innerHTML = `<div class="modalhead"><h1 class="acct-h">Account</h1>${DONE_BTN}</div>
      <div class="box"><div class="note">Accounts aren't switched on yet. Orders are saved on this device.</div></div>${profileHtml()}${prefsHtml()}`;
    wireProfile(view); wirePrefs(view); return;
  }
  if (u) {
    view.innerHTML = `<div class="modalhead"><h1 class="acct-h">Account</h1>${DONE_BTN}</div>
      <div class="box acctbox">
        <div class="acctrow"><span class="faint">Signed in as</span><b>${esc(u.email || 'your account')}</b></div>
        <div class="acctrow"><span class="faint">Orders</span><b>${PKGS.projects.length} project${PKGS.projects.length === 1 ? '' : 's'} · ${PKGS.list.length} order${PKGS.list.length === 1 ? '' : 's'} · backed up</b></div>
        <div class="acctrow"><span class="faint">Sync</span><span id="syncline" class="syncline ${SYNC.state}">${esc(syncLine())}</span></div>
      </div>
      <div class="acctbtns">
        <button class="btn ghost" id="async">Sync now</button>
        <button class="btn ghost" id="aout">Sign out</button>
      </div>
      ${profileHtml()}${prefsHtml()}
      ${contactUsHtml()}
      <div class="pkfoot"><button class="linkbtn" id="adel" style="color:var(--warn)">Delete account…</button></div>`;
    wireProfile(view); wirePrefs(view);
    $('#acontact').onclick = () => openContactSheet();
    $('#async').onclick = () => syncNow();
    $('#aout').onclick = async () => {
      if (!await askConfirm({ title: 'Sign out?', body: 'Your orders stay in your account and come back when you sign in again. They\'ll be removed from this device.', ok: 'Sign out' })) return;
      await syncNow();
      if (SYNC.state !== 'ok' && !await askConfirm({ title: 'Sign out anyway?', body: 'Some changes haven\'t synced yet (no connection). Signing out loses them on this device.', ok: 'Sign out', danger: true })) return;
      await Cloud.signOut();
      PKGS.list = []; PKGS.gone = []; PKGS.projects = []; PKGS.goneProj = []; PKGS.favs = []; PKGS.goneFav = []; FAVS = new Set(); savePkgs(true); localStorage.removeItem('ls.syncedAt'); SYNC.at = 0; SYNC.state = 'idle';
      toast('Signed out'); render();
    };
    $('#adel').onclick = async () => {
      if (!await askConfirm({ title: 'Delete your account?', body: 'This permanently deletes your account and every order saved to it, on all devices. It can\'t be undone.', ok: 'Continue', danger: true })) return;
      if (await askText({ title: 'Type DELETE to confirm', placeholder: 'DELETE', ok: 'Delete account' }) !== 'DELETE') return;
      try {
        await Cloud.deleteAccount();
        PKGS.list = []; PKGS.gone = []; PKGS.projects = []; PKGS.goneProj = []; PKGS.favs = []; PKGS.goneFav = []; FAVS = new Set(); savePkgs(true); localStorage.removeItem('ls.syncedAt'); SYNC.at = 0; SYNC.state = 'idle';
        toast('Account deleted'); render();
      } catch (e) { toast(`Couldn't delete the account: ${e.message}`); }
    };
    return;
  }
  const local = PKGS.list.length;
  view.innerHTML = `${gate ? `<div class="gatehead"><span class="gatedot" aria-hidden="true"></span><h1 class="htitle">LIGHTING ORDER</h1><p class="hsub">Put your lighting in order.</p></div>
    <h2 class="gate-h">Sign in to get started</h2>
    <p class="muted acct-p">Your projects and orders are saved to your account and on all your devices.${local ? ` The ${local} order${local === 1 ? '' : 's'} on this device will be added to your account.` : ''}</p>`
    : `<div class="modalhead"><h1 class="acct-h">Sign in</h1>${DONE_BTN}</div>
    <p class="muted acct-p">Back up your orders and use them on all your devices.${local ? ` The ${local} order${local === 1 ? '' : 's'} on this device will be added to your account.` : ''}</p>`}
    ${Cloud.google ? `<button class="btn ghost acct-g" id="agoogle"><svg viewBox="0 0 24 24" aria-hidden="true" class="gic"><path fill="#4285F4" d="M23 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.2a5.3 5.3 0 0 1-2.3 3.5v2.9h3.7c2.2-2 3.4-5 3.4-8.5z"/><path fill="#34A853" d="M12 23.5c3.1 0 5.7-1 7.6-2.8l-3.7-2.9c-1 .7-2.4 1.1-3.9 1.1-3 0-5.5-2-6.4-4.7H1.8v3A11.5 11.5 0 0 0 12 23.5z"/><path fill="#FBBC05" d="M5.6 14.2a6.9 6.9 0 0 1 0-4.4v-3H1.8a11.5 11.5 0 0 0 0 10.4z"/><path fill="#EA4335" d="M12 5.1c1.7 0 3.2.6 4.4 1.7l3.3-3.3A11.5 11.5 0 0 0 1.8 6.8l3.8 3C6.5 7.1 9 5.1 12 5.1z"/></svg>Continue with Google</button>
      <div class="acct-or"><span>or use your email</span></div>` : ''}
    ${AUTH.step === 'email' ? `<form id="aemail" class="acctform">
        <input id="aemailin" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com" value="${esc(AUTH.email)}" required>
        <button class="btn" type="submit"${AUTH.busy ? ' disabled' : ''}>${AUTH.busy ? 'Sending…' : 'Email me a code'}</button>
      </form>`
    : `<form id="acode" class="acctform">
        <p class="muted acct-p" style="margin:0 0 6px">Enter the code we emailed to <b style="color:var(--text)">${esc(AUTH.email)}</b>.</p>
        <input id="acodein" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="10" placeholder="••••••" class="codein" required>
        <button class="btn" type="submit"${AUTH.busy ? ' disabled' : ''}>${AUTH.busy ? 'Checking…' : 'Sign in'}</button>
        <div class="acct-links"><button type="button" class="linkbtn" id="aresend">Send a new code</button><button type="button" class="linkbtn" id="aback">Use a different email</button></div>
      </form>`}
    ${AUTH.msg ? `<p class="acct-msg">${esc(AUTH.msg)}</p>` : ''}
    ${gate ? '' : profileHtml()}`;
  if (!gate) wireProfile(view);
  const redraw = () => renderAccount(view, r, gate);
  const send = async () => {
    AUTH.busy = true; AUTH.msg = ''; redraw();
    try { await Cloud.sendCode(AUTH.email); AUTH.step = 'code'; }
    catch (e) { AUTH.msg = e.status === 429 ? 'Too many codes requested — wait a minute and try again.' : e.message; }
    AUTH.busy = false; redraw();
    setTimeout(() => $('#acodein')?.focus(), 50);
  };
  const g = $('#agoogle'); if (g) g.onclick = () => Cloud.signInWithGoogle();
  const fe = $('#aemail'); if (fe) fe.onsubmit = (e) => { e.preventDefault(); AUTH.email = $('#aemailin').value.trim(); send(); };
  const fc = $('#acode');
  if (fc) {
    fc.onsubmit = async (e) => {
      e.preventDefault();
      const code = $('#acodein').value.replace(/\D/g, '');
      AUTH.busy = true; AUTH.msg = ''; redraw();
      try { await Cloud.verifyCode(AUTH.email, code); AUTH.step = 'email'; AUTH.msg = ''; AUTH.busy = false; toast('Signed in'); syncNow(); if (location.hash === '#/home') render(); else location.hash = '#/home'; return; }
      catch (e2) { AUTH.msg = /expired|invalid/i.test(e2.message) ? 'That code is wrong or has expired. Check the latest email or send a new code.' : e2.message; }
      AUTH.busy = false; render();
    };
    $('#aresend').onclick = send;
    $('#aback').onclick = () => { AUTH.step = 'email'; AUTH.msg = ''; redraw(); };
  }
}

/* ---------- sharing ---------- */
const copyText = async (txt, msg) => {
  try { await navigator.clipboard.writeText(txt); toast(msg); }
  catch { askText({ title: 'Copy this', value: txt, ok: 'Done' }); }
};
const pdfName = (p, n) => `${(fullTitle(p) || 'Light order').replace(/ · /g, ' - ').replace(/[\\/:*?"<>|]+/g, '-').trim()}${n ? ` v${n}` : ''}.pdf`;

// PDF accessory lines, grouped like the package list: each main piece, then its add-ons / ring under it.
// Full brand + name on every line: the rental house looks each one up in its own inventory.
const accPdf = (it, l) => accBlocks([...accTally(it)], l).flatMap((b) => [b.main, ...b.kids].map(([aid, n], k) => {
  const a = accById[aid]; return { q: n, t: accBrandName(a), kid: k > 0, ty: k > 0 ? (isAddon(a) ? 'Add-on' : 'Needed') : '' }; }));
// Every accessory in the package once, with its total across all lights (and loose ones).
const accTotals = (p) => { const m = new Map(); [...p.items.filter((it) => byId[it.id]), { acc: p.acc || [] }].forEach((it) => accTally(it).forEach((n, a) => m.set(a, (m.get(a) || 0) + n)));
  return [...m].map(([a, n]) => ({ q: n, t: accBrandName(accById[a]) })); };
function pkgPdfDoc(p, n) {
  const date = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const lights = p.items.filter((it) => byId[it.id]);
  const fx = lights.reduce((t, it) => t + it.qty, 0), tot = accTotals(p), nAcc = tot.reduce((t, x) => t + x.q, 0);
  const watts = lights.reduce((t, it) => t + (it.batt && byId[it.id].battery ? 0 : drawW(byId[it.id]) * it.qty), 0);
  const amps = lights.reduce((t, it) => t + (it.batt && byId[it.id].battery ? 0 : ampsOf(byId[it.id]) * it.qty), 0);
  const loose = accPdf({ acc: p.acc || [] }, null);
  return {
    kicker: 'LIGHTING ORDER · REQUEST FOR QUOTE',
    title: fullTitle(p) || 'Light order',
    subtitle: `${n ? `Version ${n} · ` : ''}Prepared ${date}`,
    runhead: `${fullTitle(p) || 'Light order'}${n ? ` · v${n}` : ''}`,
    summary: [[String(fx), `fixture${fx === 1 ? '' : 's'}`], [String(nAcc), `accessor${nAcc === 1 ? 'y' : 'ies'}`], ...(watts ? [[fmtW(watts), `total draw · ${Math.round(amps)} A`]] : [])],
    stats: [],
    alerts: [],
    // Same groups as the package list: LED, HMI, Tungsten, then accessories not on a light.
    items: srcGroups(p.items).flatMap(([lab, g]) => { const u = g.reduce((s, [it]) => s + it.qty, 0); return [{ group: lab, count: `${u} unit${u === 1 ? '' : 's'}` }, ...g.map(([it]) => {
      const l = byId[it.id];
      const power = it.batt && l.battery ? 'on battery' : `${fmtW(drawW(l))} each`;
      return {
        img: imgOf(l.id),
        qty: it.qty,
        title: `${l.brand} ${nameTxt(l)}${l.subtitle ? ` (${l.subtitle})` : ''}`,
        meta: [`${colorName(l)} ${cctStr(l)} · ${power}`],
        acc: accPdf(it, l),
        lines: it.note ? [`Note: ${it.note}`] : [],
      };
    })]; }).concat(loose.length ? [{ group: 'Accessories', count: 'not assigned to a light' }, { loose: true, acc: loose, lines: [] }] : [])
      .concat(tot.length ? [{ group: 'Accessory totals', count: 'each item once, all lights combined' }, ...tot.map((x) => ({ tot: true, qty: x.q, title: x.t }))] : []),
    details: projDetails(projById(projOf(p))),
    notes: p.notes,
    link: shareUrl(p, n),
  };
}

// Sharing a whole project: one PDF / text with every package that has lights, each as its own section.
// Each package gets its version saved and the send logged, the same as sharing it on its own.
const projShareable = (J) => pkgsIn(J.id).filter((p) => p.items.some((it) => byId[it.id]));
// `sel` (from the share sheet) limits which packages and which production details go out; default is everything.
const selPkgs = (J, sel) => projShareable(J).filter((p) => !sel || sel.pkgs.has(p.id));
const selDetails = (J, sel) => projDetails(J).filter(([k]) => !sel || sel.det.has(k));
function projText(J, sel, extra = []) {
  return [`LIGHTING — ${projTitle(J)}`, ...detailsText([...selDetails(J, sel), ...extra]), ...selPkgs(J, sel).map((p) => pkgText({ ...p, noDetails: true, id: p.id }, nextVerN(p)).replace(/^LIGHT ORDER — .*?(\(v\d+\))?$/m, (_, v) => `\n=== ${pkgTitle(p)}${v ? ` ${v}` : ''} ===`))].join('\n');
}
function projPdfDoc(J, sel) {
  const date = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const items = [];
  selPkgs(J, sel).forEach((p) => {
    const d = pkgPdfDoc(p, nextVerN(p));
    items.push({ heading: `${pkgTitle(p)} · v${nextVerN(p)}`, lines: p.notes ? [`Notes: ${p.notes}`] : [] }, ...d.items);
  });
  return { kicker: 'LIGHTING ORDER · REQUEST FOR QUOTE', title: projTitle(J), runhead: projTitle(J), subtitle: `Prepared ${date}`, details: selDetails(J, sel), stats: [], alerts: [], items, notes: J.notes || '' };
}
function openProjShareSheet(J) {
  const title = projTitle(J);
  const name = `${title.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'Project'}.pdf`;
  const PS = projShareable(J), DET = projDetails(J);
  // Everything is ticked to start with; the PDF and text follow the ticks.
  const sel = { pkgs: new Set(PS.map((p) => p.id)), det: new Set(DET.map(([k]) => k)), photos: false, contact: hasContact(), prod: prodRows(J).length > 0 };
  let text = '', pdfFile = null, pdfReady = null, gen = 0;
  const rebuild = () => {
    const extra = [...(sel.prod ? prodRows(J) : []), ...(sel.contact ? contactRows() : [])];
    text = projText(J, sel, extra);
    const d = projPdfDoc(J, sel); d.details = [...(d.details || []), ...extra];
    pdfFile = null; const g = ++gen;
    pdfReady = PkgPDF.build({ ...d, noPhotos: !sel.photos }).then((blob) => { const f = new File([blob], name, { type: 'application/pdf' }); if (g === gen) pdfFile = f; return f; });
  };
  rebuild();
  const tick = (kind, key, label, sub) => `<label class="shck"><input type="checkbox" data-ck="${kind}" value="${esc(key)}" checked><span><b>${esc(label)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span></label>`;
  const canShareFiles = (f) => !!(navigator.canShare && f && navigator.canShare({ files: [f] }));
  const el = document.createElement('div');
  el.className = 'sheetwrap';
  el.innerHTML = `<div class="sheet" role="dialog" aria-label="Share project">
    <div class="sheethead"><b>Share ${esc(title)}</b><button class="xbtn" data-s="close" aria-label="Close">×</button></div>
    <div class="shpick">
      ${PS.length ? `<div class="shgrp"><h4>Orders</h4>${PS.map((p) => tick('pkg', p.id, pkgTitle(p), `v${nextVerN(p)} · ${pkgFixtures(p)} fixture${pkgFixtures(p) === 1 ? '' : 's'}`)).join('')}</div>` : ''}
      ${DET.length ? `<div class="shgrp"><h4>Production details</h4>${DET.map(([k, v]) => tick('det', k, k, String(v).replace(/\n+/g, ', '))).join('')}</div>` : ''}
      <div class="shgrp shsw"><h4>PDF</h4><label class="shck"><input type="checkbox" data-ck="photos" value="1"><span><b>Photo thumbnails</b><small>A small picture of each light</small></span></label></div>
      <div class="shgrp shsw"><h4>Contact</h4>${prodCk(J)}${contactCk()}</div>
    </div>
    <h4 class="shsendlab">Send</h4>
    <button class="sopt shmain" data-s="pdf"><span class="sic">PDF</span><span><b>Send as PDF</b><small>The ticked orders and notes. Messages, Mail, AirDrop or Files.</small></span></button>
    <button class="sopt" data-s="text"><span class="sic">Aa</span><span><b>Send as text</b><small>Plain lists that paste into any message or email.</small></span></button>
    <div class="sminor"><button data-s="copytext">Copy text</button><button data-s="savepdf">Save PDF</button></div>
  </div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('open'));
  const close = () => { el.classList.remove('open'); setTimeout(() => el.remove(), 200); };
  el.addEventListener('change', (e) => {
    if (e.target.id === 'shcontact') { sel.contact = e.target.checked; rebuild(); return; }
    if (e.target.id === 'shprod') { sel.prod = e.target.checked; rebuild(); return; }
    const c = e.target.closest('[data-ck]'); if (!c) return;
    if (c.dataset.ck === 'photos') sel.photos = c.checked;
    else { const set = c.dataset.ck === 'pkg' ? sel.pkgs : sel.det; if (c.checked) set.add(c.value); else set.delete(c.value); }
    el.querySelectorAll('.sopt, .sminor button').forEach((b) => { b.disabled = !sel.pkgs.size; });
    rebuild();
  });
  const logAll = (how) => {
    const ps = selPkgs(J, sel);
    ps.forEach((p) => { const v = saveVersion(p); p.shares.push({ at: Date.now(), how: `${how} (project)`, v: v.n, to: '' }); p.updated = Date.now(); });
    savePkgs(); toast(`Logged as sent: ${ps.length} order${ps.length === 1 ? '' : 's'}`);
    if (currentRoute().name === 'project') { const y = window.scrollY; render(); window.scrollTo(0, y); }
  };
  const share = async (data, how, fallback) => {
    if (navigator.share) { try { await navigator.share(data); close(); logAll(how); } catch (e) { if (e.name !== 'AbortError') fallback(); } }
    else fallback();
  };
  const savePdf = async () => {
    await pdfReady;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(pdfFile); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    close(); logAll('Saved PDF');
  };
  el.onclick = async (e) => {
    if (e.target === el) return close();
    const b = e.target.closest('[data-s]'); if (!b) return;
    const s = b.dataset.s;
    if (s === 'close') close();
    else if (s === 'pdf') {
      if (!pdfFile) { b.classList.add('busy'); await pdfReady; b.classList.remove('busy'); }
      if (canShareFiles(pdfFile)) share({ files: [pdfFile], title }, 'PDF', savePdf); else savePdf();
    } else if (s === 'text') share({ title, text }, 'Text', () => { copyText(text, 'Project text copied'); close(); logAll('Copied text'); });
    else if (s === 'copytext') { copyText(text, 'Project text copied'); close(); logAll('Copied text'); }
    else if (s === 'savepdf') savePdf();
  };
}

// Eye button on a package: build the PDF exactly as Share would send it (same defaults) and show it.
// Viewing saves no version and logs nothing. Browsers that can't show a PDF inline get it to open or save instead.
async function viewPdf(p) {
  const n = nextVerN(p), J = projById(projOf(p));
  const extra = [...prodRows(J), ...(hasContact() ? contactRows() : [])];
  const d = pkgPdfDoc(p, n); d.details = [...(d.details || []), ...extra]; d.link = shareUrl(p, n, extra);
  const el = document.createElement('div');
  el.className = 'pdfview';
  el.innerHTML = `<div class="pdfbar"><b>${esc(fullTitle(p) || 'Light order')}</b><span class="pdfacts"><a class="btn small ghost" id="pvsave" hidden>Save</a><button class="xbtn" id="pvclose" aria-label="Close">×</button></span></div>
    <div class="pdfbody"><div class="muted pdfwait">Making the PDF…</div></div>`;
  document.body.appendChild(el);
  let url = null;
  const close = () => { el.remove(); if (url) URL.revokeObjectURL(url); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  el.querySelector('#pvclose').onclick = close;
  try {
    const blob = await PkgPDF.build({ ...d, noPhotos: true }); // same default as the share sheet
    if (!el.isConnected) return;
    url = URL.createObjectURL(blob);
    const save = el.querySelector('#pvsave'); save.href = url; save.download = pdfName(p, n); save.hidden = false;
    el.querySelector('.pdfbody').innerHTML = navigator.pdfViewerEnabled === false
      ? `<div class="pdfwait"><p class="muted">This browser can't show PDFs inside the app.</p><a class="btn" href="${url}" target="_blank" rel="noopener">Open PDF</a></div>`
      : `<iframe title="Order PDF" src="${url}"></iframe>`;
  } catch {
    el.querySelector('.pdfbody').innerHTML = '<div class="muted pdfwait">Couldn’t make the PDF.</div>';
  }
}

function openShareSheet(p) {
  // What gets sent is the next version (or the latest one, if nothing changed since). It's saved and logged
  // once the share goes through; who it went to can't be read from the share sheet, so that's optional to add.
  const n = nextVerN(p), lv = baseVer(p), title = fullTitle(p);
  const name = pdfName(p, n), J = projById(projOf(p));
  let withContact = hasContact(), withProd = prodRows(J).length > 0, photos = false, text = '', url = '';
  // Other packages in the same project can go out together: this one is ticked, the rest start unticked.
  // Just this one ticked = the single-package send (with a link); anything else = a project-style send.
  const PS = J ? [p, ...projShareable(J).filter((x) => x !== p)] : [p];
  const pick = new Set([p.id]);
  const solo = () => pick.size === 1 && pick.has(p.id);
  const multiSel = () => ({ pkgs: pick, det: new Set(projDetails(J).map(([k]) => k)) });
  const projName = () => `${projTitle(J).replace(/[\\/:*?"<>|]+/g, '-').trim() || 'Project'}.pdf`;
  const shTitle = () => (solo() ? title : projTitle(J));
  // Build the PDF as soon as the sheet opens, so tapping "PDF" can hand it to the share sheet immediately
  // (iOS only allows sharing while the tap is still "fresh").
  let pdfFile = null, pdfReady = null, gen = 0;
  const buildPdf = () => {
    const extra = [...(withProd ? prodRows(J) : []), ...(withContact ? contactRows() : [])];
    let d, fname;
    if (solo()) {
      text = pkgText(p, n, extra); url = shareUrl(p, n, extra);
      d = pkgPdfDoc(p, n); d.details = [...(d.details || []), ...extra]; d.link = url; fname = name;
    } else {
      const sel = multiSel(); text = projText(J, sel, extra); url = '';
      d = projPdfDoc(J, sel); d.details = [...(d.details || []), ...extra]; fname = projName();
    }
    pdfFile = null; const g = ++gen; pdfReady = PkgPDF.build({ ...d, noPhotos: !photos }).then((blob) => { const f = new File([blob], fname, { type: 'application/pdf' }); if (g === gen) pdfFile = f; return f; }); };
  buildPdf();
  const canShareFiles = (f) => !!(navigator.canShare && f && navigator.canShare({ files: [f] }));

  const el = document.createElement('div');
  el.className = 'sheetwrap';
  el.innerHTML = `<div class="sheet" role="dialog" aria-label="Share order">
    <div class="sheethead"><b>Share order</b><button class="xbtn" data-s="close" aria-label="Close">×</button></div>
    <p class="hint sharever" id="shver"></p>
    ${PS.length > 1 ? `<div class="shpick"><div class="shgrp"><h4>Orders in ${esc(projTitle(J))}</h4>${PS.map((x) => `<label class="shck"><input type="checkbox" data-pk="${x.id}"${x === p ? ' checked' : ''}><span><b>${esc(pkgTitle(x))}${x === p ? ' <span class="faint">· this one</span>' : ''}</b><small>v${nextVerN(x)} · ${pkgFixtures(x)} fixture${pkgFixtures(x) === 1 ? '' : 's'}</small></span></label>`).join('')}</div></div>` : ''}
    <div class="shopts shsw"><h4>Include</h4>
      <label class="shck"><input type="checkbox" id="shphotos"><span><b>Photo thumbnails in the PDF</b></span></label>
      ${prodCk(J)}
      ${contactCk()}
    </div>
    <h4 class="shsendlab">Send</h4>
    <button class="sopt shmain" data-s="pdf"><span class="sic">PDF</span><span><b>Send as PDF</b><small>Spec sheet with power and notes. Messages, Mail, AirDrop or Files.</small></span></button>
    <button class="sopt" data-s="link"><span class="sic">🔗</span><span><b>Send as link</b><small>Opens this exact order in Lighting Order on their phone.</small></span></button>
    <button class="sopt" data-s="text"><span class="sic">Aa</span><span><b>Send as text</b><small>Plain list that pastes into any message or email.</small></span></button>
    <div class="sminor">
      <button data-s="copytext">Copy text</button><button data-s="copylink">Copy link</button><button data-s="savepdf">Save PDF</button>
    </div>
  </div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('open'));
  el.querySelector('#shphotos').onchange = (e) => { photos = e.target.checked; buildPdf(); };
  const verHint = () => {
    el.querySelector('#shver').innerHTML = solo()
      ? `Sends <b>version ${n}</b>${lv && n !== lv.n ? ` (changed since v${lv.n})` : lv ? ' (no changes since it was saved)' : ''}. It's logged on the order when you send it.`
      : pick.size ? `Sends <b>${pick.size} order${pick.size === 1 ? '' : 's'}</b> in one PDF or text. Each is logged as sent. Links go one order at a time.` : 'Tick at least one order.';
    el.querySelectorAll('[data-s="link"], [data-s="copylink"]').forEach((b) => { b.disabled = !solo(); });
    el.querySelectorAll('[data-s="pdf"], [data-s="text"], [data-s="copytext"], [data-s="savepdf"]').forEach((b) => { b.disabled = !pick.size; });
  };
  verHint();
  el.querySelectorAll('[data-pk]').forEach((c) => { c.onchange = () => { if (c.checked) pick.add(c.dataset.pk); else pick.delete(c.dataset.pk); verHint(); buildPdf(); }; });
  const cc = el.querySelector('#shcontact'); if (cc) cc.onchange = (e) => { withContact = e.target.checked; buildPdf(); };
  const pc = el.querySelector('#shprod'); if (pc) pc.onchange = (e) => { withProd = e.target.checked; buildPdf(); };
  const close = () => { el.classList.remove('open'); setTimeout(() => el.remove(), 200); };
  const logIt = (how) => {
    if (solo()) return logShare(p, how);
    const ps = PS.filter((x) => pick.has(x.id));
    ps.forEach((x) => { const v = saveVersion(x); x.shares.push({ at: Date.now(), how, v: v.n, to: '' }); x.updated = Date.now(); });
    savePkgs(); toast(`Logged as sent: ${ps.length} order${ps.length === 1 ? '' : 's'}`);
    if (currentRoute().name === 'pkgedit') { const y = window.scrollY; render(); window.scrollTo(0, y); }
  };
  const share = async (data, how, fallback) => {
    if (navigator.share) { try { await navigator.share(data); close(); logIt(how); } catch (e) { if (e.name !== 'AbortError') fallback(); } }
    else fallback();
  };
  const savePdf = async () => {
    await pdfReady;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(pdfFile); a.download = solo() ? name : projName();
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    close(); logIt('Saved PDF');
  };
  el.onclick = async (e) => {
    if (e.target === el) return close();
    const b = e.target.closest('[data-s]'); if (!b) return;
    const s = b.dataset.s;
    if (s === 'close') close();
    else if (s === 'pdf') {
      if (!pdfFile) { b.classList.add('busy'); await pdfReady; b.classList.remove('busy'); }
      if (canShareFiles(pdfFile)) share({ files: [pdfFile], title: shTitle() }, 'PDF', savePdf);
      else savePdf();
    } else if (s === 'link') share({ title, text: `Lighting order: ${title} (v${n}) — open in Lighting Order`, url }, 'Link', () => { copyText(url, 'Link copied'); close(); logIt('Copied link'); });
    else if (s === 'text') share({ title: shTitle(), text }, 'Text', () => { copyText(text, 'Order text copied'); close(); logIt('Copied text'); });
    else if (s === 'copytext') { copyText(text, 'Order text copied'); close(); logIt('Copied text'); }
    else if (s === 'copylink') { copyText(url, 'Link copied'); close(); logIt('Copied link'); }
    else if (s === 'savepdf') savePdf();
  };
}

const detailsHtml = (d) => (d && d.length ? `<dl class="pdet">${d.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : '');
function renderShared(view, { data }) {
  let p;
  try { p = decodePkg(data); } catch { view.innerHTML = '<div class="empty">This order link is damaged or incomplete.<br><br><a class="btn" href="#/">Browse lights</a></div>'; return; }
  const match = p.project ? PKGS.projects.find((j) => projTitle(j).toLowerCase() === p.project.toLowerCase()) : null;
  view.innerHTML = `
    <div class="info" style="margin-bottom:12px">Shared order — not saved yet.</div>
    ${p.project ? `<div class="projtag">${esc(p.project)}</div>` : ''}
    <h1 style="font-size:22px;margin-bottom:4px">${esc(p.name || 'Light order')}${p.v ? ` <span class="faint">v${p.v}</span>` : ''}</h1>
    ${detailsHtml(p.details)}
    ${groupedItemsHtml(p.items, false)}
    ${looseHtml(p, false)}
    ${p.notes ? `<div class="section"><h2>Notes</h2><div class="box"><div class="note" style="white-space:pre-wrap">${esc(p.notes)}</div></div></div>` : ''}
    <label class="projpick" style="margin-top:14px"><span>Save into</span><select id="sproj">${projOptions(match ? match.id : '', match ? '' : p.project)}</select></label>
    <div class="sharebar">
      <button class="btn" id="simport">Save as new order</button>
      ${PKGS.list.length ? '<button class="btn ghost" id="smerge">Add to a saved order…</button>' : ''}
    </div>`;
  wireProjSelect($('#sproj'), () => {});
  $('#simport').onclick = () => {
    let pid = $('#sproj').value;
    if (pid === '__mk') pid = createProject(p.project).id;
    const n = createPkg(p.name || '', p, pid); location.hash = `#/package/${n.id}`;
  };
  const m = $('#smerge');
  if (m) m.onclick = () => openPkgPicker({ title: 'Add these lights to…', onPick: (t) => { mergeInto(t, Object.assign([...p.items], { acc: p.acc })); location.hash = `#/package/${t.id}`; } });
}

/* Phones: all text a little bigger. Scales every px font size in the loaded stylesheets (originals kept in
   a --fs0 custom property), so styles added later are covered without a separate mobile list. */
const MOBILE_TEXT = 1.1;
(function mobileText() {
  const mq = matchMedia('(max-width: 700px)');
  const walk = (rules, k) => { for (const r of rules) {
    if (r.cssRules && !r.style) { walk(r.cssRules, k); continue; }
    const st = r.style; if (!st) continue;
    let base = parseFloat(st.getPropertyValue('--fs0'));
    if (!base) { if (!/px$/.test(st.fontSize)) continue; base = parseFloat(st.fontSize); st.setProperty('--fs0', base); }
    st.fontSize = `${+(base * k).toFixed(2)}px`;
  } };
  const apply = () => { const k = mq.matches ? MOBILE_TEXT : 1; for (const sh of document.styleSheets) { let rules; try { rules = sh.cssRules; } catch { continue; } if (rules) walk(rules, k); } };
  apply(); window.addEventListener('load', apply); mq.addEventListener('change', apply);
})();

/* ---------- Accessories tab ----------
   Opened for a light (light card, light page, order line) or on its own from the tab bar. Picks go into a draft;
   Save puts them in the order — on the light's line, with any speed ring or adapter they need — and goes back to
   exactly where you came from. Cancel drops the draft. */
const KIND_ORDER = ['Softbox', 'Octa', 'Strip', 'Lantern', 'Dome', 'Grid', 'Diffusion', 'Rings & adapters', 'Barn doors', 'Fresnel', 'Projection', 'Reflector', 'Rigging', 'Power', 'Cable', 'Control', 'Case', 'Part'];
// The four type groups the filter row offers; each opens a row of its kinds.
const KIND_GROUPS = [
  ['Modifiers', ['Softbox', 'Octa', 'Strip', 'Lantern', 'Dome', 'Diffusion', 'Grid', 'Reflector', 'Barn doors']],
  ['Adapters', ['Rings & adapters']],
  ['Projectors', ['Projection', 'Fresnel']],
  ['Other', ['Rigging', 'Power', 'Cable', 'Control', 'Case', 'Part']],
];
const kindGroup = (k) => (KIND_GROUPS.find(([, ks]) => ks.includes(k)) || KIND_GROUPS[3])[0];
function accKind(a) {
  if (a.type === 'Speed ring' || a.type === 'Adapter') return 'Rings & adapters';
  if (a.type === 'Softbox') return /octa/i.test(a.name) ? 'Octa' : /strip/i.test(a.name) ? 'Strip' : 'Softbox';
  return a.type || 'Part';
}
const FIT_CHIPS = [['made', 'Made for this light'], ['own', 'Same brand'], ['fits', 'Fits'], ['chain', 'Fits with a ring (added for you)']];
const fitWord = (v, l) => (v === 'own' ? `Same brand (${l?.brand || '—'})` : (FIT_CHIPS.find((c) => c[0] === v) || [v, v])[1]);
const axHash = (lid, pid) => `#/accessories${lid || pid ? `/${lid || '-'}` : ''}${pid ? `/${pid}` : ''}`;
const axPkg = () => (AX.pid ? pkgById(AX.pid) : activePkg());
const axItem = () => { const p = axPkg(); return p && AX.lid ? p.items.find((x) => x.id === AX.lid) : null; };
// With a light picked that isn't in the order yet, accessories go to the order's own extras unless you choose
// "With the light" (which adds the light too). Once the light is in the order they go on it as usual.
const axTo = () => (AX.lid && !axItem() && AX.extras !== false ? '' : AX.lid);
// One + / − from the Accessories page. While a light isn't in the order and "Accessories only" is on, what you add
// is remembered (AX.xtra), so switching to "Include light" can carry those picks onto the light.
function axStep(aid, d, pid) {
  const to = axTo(); stepAccTo(aid, to, d, pid);
  if (AX.lid && !to) { AX.xtra = AX.xtra || []; if (d > 0) AX.xtra.push(aid); else { const i = AX.xtra.lastIndexOf(aid); if (i >= 0) AX.xtra.splice(i, 1); } }
}
// "Include light": add the light, and move the accessories picked for it from the order's extras onto it.
function axIncludeLight() {
  const P = axPkg(), l = byId[AX.lid], picks = (AX.xtra || []).filter((aid) => (P?.acc || []).includes(aid));
  AX.extras = false; AX.xtra = [];
  if (!P || !l || !picks.length) return;
  picks.forEach((aid) => { const i = P.acc.lastIndexOf(aid); if (i >= 0) P.acc.splice(i, 1); stepAcc(l.id, aid, 1, P); });
  toast(`Added ${l.model} with ${picks.length} accessor${picks.length === 1 ? 'y' : 'ies'}`);
}
const axCount = (aid) => (axTo() ? accCount(axItem(), aid) : looseCount(axPkg(), aid));
// Ways an item can go on the light that aren't too hot, one per distinct set of parts.
const coolWays = (a, l) => { const seen = new Set(); return mountWays(a, l).filter((w) => !w.hot && !seen.has(w.parts.join()) && seen.add(w.parts.join())); };
function openAccTab(lid, pid = '') {
  AX.q = ''; AX.limit = 60; AX.fit = []; AX.pidSet = ''; AX.extras = true; AX.xtra = []; // a fresh way in: the package it's opened for becomes the active one
  location.hash = axHash(lid, pid);
}
// Rows for the current light and filters: { a, tier, hot, ways }. Also returns what the chip rows should offer.
function axRows() {
  const l = byId[AX.lid];
  let rows = l ? fitList(l) : ACCS.filter((a) => !isAddon(a)).map((a) => ({ a, tier: null, hot: '', ways: [] }));
  if (l) rows = rows.filter((r) => !r.hot); // never offer what can't take the light's heat
  if (l && AX.fit.length) rows = rows.filter((r) => AX.fit.some((k) => (k === 'made' ? r.tier === 0 : k === 'own' ? r.a.brand === l.brand : k === 'fits' ? r.tier === 1 || r.tier === 2 : r.tier === 3)));
  const ws = AX.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (ws.length) rows = rows.filter(({ a }) => { const t = `${a.brand} ${a.name} ${a.type} ${accKind(a)} ${a.sku || ''} ${a.desc || ''}`.toLowerCase(); return ws.every((w) => t.includes(w)); });
  // Chip rows keep the same chips in the same order while you pick: an option with nothing to show is
  // dimmed, not removed, so nothing slides around under your finger.
  const grps = KIND_GROUPS.map(([g]) => g);
  const grpOff = grps.filter((g) => !rows.some((r) => kindGroup(accKind(r.a)) === g));
  // Kinds row: only the kinds of the picked group(s), and only when a group has more than one.
  const kinds = AX.grp.length ? KIND_ORDER.filter((k) => AX.grp.includes(kindGroup(k)) && (rows.some((r) => accKind(r.a) === k) || AX.kind.includes(k))) : [];
  const kindOn = AX.kind.filter((k) => kinds.includes(k));
  const byKind = kindOn.length ? rows.filter((r) => kindOn.includes(accKind(r.a)))
    : AX.grp.length ? rows.filter((r) => AX.grp.includes(kindGroup(accKind(r.a))))
    : rows.filter((r) => accCat(r.a) !== 'Spare parts');
  // Brands: every brand that fits (the Type picks don't add or remove any), in a fixed order —
  // the light's own brand, then DoPchoice and Chimera, then A–Z. Ones with nothing of the picked type are dimmed.
  const lead = [l?.brand, 'DoPchoice', 'Chimera'].filter(Boolean);
  const brands = [...new Set([...rows.map((r) => r.a.brand), ...AX.brand])].sort((x, y) => ((lead.indexOf(x) + 1 || 99) - (lead.indexOf(y) + 1 || 99)) || x.localeCompare(y));
  const brandOff = brands.filter((b) => !byKind.some((r) => r.a.brand === b));
  let out = AX.brand.length ? byKind.filter((r) => AX.brand.includes(r.a.brand)) : byKind;
  if (AX.fav) out = out.filter((r) => FAVS.has(r.a.id) || (r.a.fam && ACCS.some((x) => x.fam === r.a.fam && FAVS.has(x.id))));
  return { rows: out, kinds: kinds.length > 1 ? kinds : [], grps, grpOff, brands, brandOff };
}
// One tile per product; sizes of one family (Octa 3' / 5' / 7') share a tile with size buttons.
function axGroups(rows) {
  const fams = {}, out = [];
  rows.forEach((r) => {
    if (!r.a.fam) { out.push({ r, members: [r] }); return; }
    if (fams[r.a.fam]) { fams[r.a.fam].members.push(r); return; }
    out.push(fams[r.a.fam] = { r, members: [r] });
  });
  out.forEach((g) => { const sel = g.members.find((m) => m.a.id === AX.famSel[g.r.a.fam]) || g.members.find((m) => axCount(m.a.id)); if (sel) g.r = sel; });
  return out;
}
function axTileHtml({ r, members }) {
  const a = r.a, l = byId[AX.lid], n = axCount(a.id); // + / − change the package straight away
  const tags = [];
  if (l && r.tier === 3) { const pp = bestParts(a, l); if (pp.length) tags.push(`<span class="axtag need">Needs ${esc(partsTxt(pp))} · added for you</span>`); }
  if (!l && a.needs) tags.push('<span class="axtag need">Needs a ring or adapter for the light</span>');
  if (l && r.ways[0]?.conf === 'ours') tags.push(`<span class="axtag verify" title="${esc(CONF_TXT.ours)}">Check fit</span>`);
  if (a.incl) tags.push(`<span class="axtag incl">Comes with ${esc(a.incl.join(', ').toLowerCase())}</span>`);
  if (a.disc) tags.push('<span class="axtag">Discontinued</span>');
  // Add-ons (grids, cloths, parts made for it): a link once it's in, opening the add-ons panel.
  const ad = n && !isAddon(a) ? addonsFor(a.id, l) : [];
  const adGot = ad.reduce((k, x) => k + axCount(x.id), 0);
  const addons = ad.length ? `<button type="button" class="axaddh" data-ax="addtog" aria-haspopup="dialog">Add-ons · ${adGot ? `${adGot} added · ` : ''}${ad.length} made for it<i aria-hidden="true">›</i></button>` : '';
  const sizes = members.length > 1 ? `<span class="axsizes" role="group" aria-label="Size">${members.map((m) => `<button type="button" data-ax="size" data-fam="${esc(a.fam)}" data-aid="${m.a.id}" class="${m.a.id === a.id ? 'on' : ''}${axCount(m.a.id) ? ' got' : ''}">${esc(m.a.size)}</button>`).join('')}</span>` : '';
  const name = a.fam && members.length > 1 ? a.fam.replace(new RegExp(`^${a.brand} `), '') : a.name;
  const pic = IMAGES[a.id] ? `<a class="axi" href="#/acc/${a.id}"><img loading="lazy" src="${esc(imgOf(a.id))}" alt=""></a>` : '';
  return `<div class="axt slim${n ? ' on' : ''}${pic ? '' : ' noimg'}" data-aid="${a.id}">${pic}
    <div class="axb"><small>${esc(a.brand)} · ${esc(accKind(a))}</small><a class="axn" href="#/acc/${a.id}">${esc(name)}</a>${sizes}${tags.length ? `<div class="axtags">${tags.join('')}</div>` : ''}${addons}</div>
    <div class="axq">${n ? `<span class="pkstep accstep"><button type="button" data-ax="dec" aria-label="One less ${esc(a.name)}">−</button><b class="num">${n}</b><button type="button" data-ax="inc" aria-label="One more ${esc(a.name)}">+</button></span>`
      : `<span class="accstep add"><button type="button" data-ax="inc" aria-label="Add ${esc(a.name)}">+</button></span>`}</div>
  </div>`;
}
const axChips = (g, opts, on, lab = '', off = [], more = '') => (opts.length ? `<div class="axrow${g === 'kind' ? ' sub' : ''} ax-${g}">${lab ? `<span class="axlab">${lab}</span>` : ''}<div class="axchips" data-g="${g}">${opts.map(([v, t, short]) => { const dim = off.includes(v) && !on.includes(v);
  return `<button type="button" class="chip${on.includes(v) ? ' on' : ''}${dim ? ' dim' : ''}" data-ax="chip" data-v="${esc(v)}"${dim ? ' disabled' : ''}>${short && short !== t ? `<span class="wl">${esc(t)}</span><span class="wn">${esc(short)}</span>` : esc(t)}</button>`; }).join('')}${more}</div></div>` : '');
// Grids, cloths and parts made for one item (what the add-ons sheet offers after it's picked).
const addonsFor = (aid, l) => ACCS.filter((x) => isAddon(x) && x.for.includes(aid) && (!l || !heatWhy(x, l)));
// What's filtered, in accent text, each with × to drop it, plus Clear all (as on the Lights page).
function axActiveHtml(l) {
  const sel = [...AX.fit.map((v) => ['fit', v, fitWord(v, l)]), ...(AX.fav ? [['fav', '1', '♥ Favorites']] : []),
    ...AX.grp.map((v) => ['grp', v, v]), ...AX.kind.map((v) => ['kind', v, v]), ...AX.brand.map((v) => ['brand', v, v])];
  const q = AX.q.trim();
  if (!sel.length && !q) return '';
  // (pills shown under the count; the panel has the full list)
  return `<span class="active">${q ? `<button type="button" class="afilter" data-ax="rmq" aria-label="Clear search ${esc(q)}">“${esc(q)}”<span aria-hidden="true">×</span></button>` : ''}${sel.map(([g, v, lab]) => `<button type="button" class="afilter" data-ax="rm" data-g="${g}" data-v="${esc(v)}" aria-label="Remove filter ${esc(lab)}">${esc(lab)}<span aria-hidden="true">×</span></button>`).join('')}<button type="button" class="afilter clear" data-ax="clear">Clear all</button></span>`;
}
function axListHtml() {
  const l = byId[AX.lid], { rows, kinds, grps, grpOff, brands, brandOff } = axRows();
  const groups = axGroups(rows);
  let left = AX.limit;
  const secs = [];
  groups.forEach((g) => {
    const k = l ? g.r.tier : KIND_ORDER.indexOf(accKind(g.r.a));
    if (!secs.length || secs[secs.length - 1].k !== k) secs.push({ k, title: l ? accSecTitle(k, l, g.r.a) : accKind(g.r.a), list: [] });
    secs[secs.length - 1].list.push(g);
  });
  // Without a light, sections follow the kind order rather than the catalog order.
  if (!l) { const m = {}; secs.forEach((s) => { if (m[s.k]) m[s.k].list.push(...s.list); else m[s.k] = s; }); secs.length = 0; secs.push(...Object.values(m).sort((x, y) => x.k - y.k)); }
  const body = secs.map((s) => { if (left <= 0) return ''; const list = s.list.slice(0, left); left -= list.length;
    return `<section class="axsec" data-sec="m${s.k}"><h3>${esc(s.title)} <span class="faint">(${s.list.length})</span></h3><div class="axgrid">${list.map((g) => axTileHtml(g)).join('')}</div></section>`; }).join('');
  const any = AX.q || AX.fit.length || AX.grp.length || AX.kind.length || AX.brand.length || AX.fav;
  const favAny = ACCS.some((x) => FAVS.has(x.id));
  return {
    n: groups.length,
    // On the page: the four types (as the Lights page keeps its three sources), plus Favorites once there are some.
    quick: `<div class="axchips" data-g="grp">${grps.map((g) => { const on = AX.grp.includes(g), dim = grpOff.includes(g) && !on;
      return `<button type="button" class="chip${on ? ' on' : ''}${dim ? ' dim' : ''}" data-ax="chip" data-v="${esc(g)}"${dim ? ' disabled' : ''}>${esc(g)}</button>`; }).join('')}${favAny ? `<button type="button" class="chip fav${AX.fav ? ' on' : ''}" data-ax="favf">♥ Favorites</button>` : ''}</div>`,
    count: `<span>${groups.length} item${groups.length === 1 ? '' : 's'}${l ? ` fit ${esc(l.model)}` : ''}</span>`,
    // Picked filters sit in the pinned bar under the search, so they stay in view while you scroll.
    tags: axActiveHtml(l),
    // Everything else lives in the Filters panel: every option, in full words.
    filt: `${l ? axChips('fit', FIT_CHIPS.map(([v]) => [v, fitWord(v, l)]), AX.fit, 'Fit') : ''}
      ${axChips('grp', grps.map((g) => [g, g]), AX.grp, 'Type', grpOff)}
      ${axChips('kind', kinds.map((k) => [k, k]), AX.kind)}
      ${axChips('brand', brands.map((b) => [b, b]), AX.brand, 'Brand', brandOff)}
      ${favAny ? `<div class="axrow ax-fav"><span class="axlab">Saved</span><div class="axchips"><button type="button" class="chip${AX.fav ? ' on' : ''}" data-ax="favf">♥ Favorites only</button></div></div>` : ''}
      <div class="foot"><button type="button" class="linkbtn" data-ax="clear">Clear all</button><button type="button" class="btn" data-ax="fdone">${groups.length ? `Show ${groups.length} accessor${groups.length === 1 ? 'y' : 'ies'}` : 'Nothing matches'}</button></div>`,
    body: `${body || `<div class="empty">Nothing matches.${any ? '<br><button class="linkbtn" data-ax="clear">Clear filters</button>' : ''}</div>`}
      ${groups.length > AX.limit ? `<button class="btn ghost axmore" data-ax="more">Show more (${groups.length - AX.limit})</button>` : ''}`,
  };
}
// Filters set in the panel (Type counts once, with its kinds).
const axFilterCount = () => AX.fit.length + AX.grp.length + AX.kind.length + AX.brand.length + (AX.fav ? 1 : 0);
// Pinned to the bottom: where these accessories go. Tapping it opens the light's panel (the one the Package page uses).
// A line's accessories split into the main pieces and what hangs off them (add-ons, needed rings / adapters).
function accSplit(it) { let main = 0, add = 0; accBlocks([...accTally(it)], byId[it.id]).forEach((b) => { main += b.main[1]; b.kids.forEach(([, n]) => { add += n; }); }); return { main, add }; }
function axBarHtml() {
  const l = byId[AX.lid], P = axPkg();
  if (!P) return '<button type="button" class="axsumbar" data-ax="pkpick"><span><b>Pick an order</b><small>Accessories are added to an order</small></span><i aria-hidden="true">›</i></button>';
  if (!l) { const n = (P.acc || []).length; return `<div class="axsumbar static"><span><b>Order extras · ${n} accessor${n === 1 ? 'y' : 'ies'}</b><small>In ${esc(fullTitle(P))} · not on a light</small></span></div>`; }
  const it = axItem();
  if (!it) {
    const x = AX.extras !== false, n = (P.acc || []).length;
    return `<div class="axchoice"><div class="axsumbar static"><span><b>${esc(l.model)} isn't in ${esc(pkgTitle(P))}</b><small>${x ? `Accessories go in Order extras · ${n} there` : `Adding an accessory adds the ${esc(l.model)} too`}</small></span></div>
      <div class="axseg" role="group" aria-label="Where accessories go"><button type="button" data-ax="tgt" data-v="x" aria-pressed="${x}">Accessories only</button><button type="button" data-ax="tgt" data-v="l" aria-pressed="${!x}">Include light</button></div></div>`;
  }
  const { main, add } = accSplit(it), probs = lineProblems(it);
  // Left: the light's summary (tap for its panel). Right: Done, back to where you came from.
  return `<div class="axbarrow"><button type="button" class="axsumbar${probs.length ? ' warn' : ''}" data-ax="onlight" aria-haspopup="dialog"><img src="${esc(imgOf(l.id))}" alt=""><span><b>${probs.length ? '⚠ ' : ''}${esc(l.model)}</b><small>${main} accessor${main === 1 ? 'y' : 'ies'}${add ? ` · ${add} add-on${add === 1 ? '' : 's'}` : ''}</small></span><i aria-hidden="true">›</i></button><button type="button" class="axdone" data-act="back">Done</button></div>`;
}
// Make sure a package line has the rings and adapters its accessories need: one per accessory that uses it,
// but never more than the number of lights (banks on the same light swap onto the same ring).
function addNeededParts(it, draft = []) {
  const l = byId[it.id]; if (!l) return 0;
  const viaOf = (aid) => draft.find((d) => d.aid === aid)?.via ?? (fitOf(accById[aid], l)?.tier === 3 ? bestParts(accById[aid], l) : []);
  const uses = new Map(); let added = 0;
  (it.acc || []).forEach((aid) => { if (accById[aid]) viaOf(aid).forEach((x) => uses.set(x, (uses.get(x) || 0) + 1)); });
  uses.forEach((u, x) => { const need = Math.max(1, Math.min(u, it.qty)); while (accCount(it, x) < need) { it.acc.push(x); added++; } });
  return added;
}
// Accessories on a package line that are missing the ring or adapter they need, or that the light is too hot for.
function lineProblems(it) {
  const l = byId[it.id]; if (!l) return [];
  const out = [];
  [...new Set(it.acc || [])].forEach((aid) => {
    const a = accById[aid]; if (!a) return;
    const f = fitOf(a, l);
    if (f?.hot) { out.push(`${a.name}: too hot · ${f.hot}`); return; }
    if (f?.tier !== 3) return;
    const ways = coolWays(a, l);
    if (!ways.some((w) => w.parts.every((x) => accCount(it, x) > 0))) out.push(`${a.name} needs ${partsTxt(ways[0]?.parts || [])}`);
  });
  return out;
}
function pickLightSheet(onPick) {
  const el = document.createElement('div');
  el.className = 'sheetwrap';
  const P = axPkg(), inPkg = P ? P.items.map((it) => byId[it.id]).filter(Boolean) : [];
  // A switch picks the list: just the lights in this order (the default), or every light. Search works in either.
  let only = inPkg.length > 0;
  el.innerHTML = `<div class="sheet lpick" role="dialog" aria-label="Pick a light"><div class="sheethead"><b>Pick a light</b><button class="xbtn" data-s="close" aria-label="Close">×</button></div>
    <div class="search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="lpq" type="search" placeholder="Search lights" autocomplete="off" enterkeyhint="search"></div>
    ${inPkg.length ? `<div class="shsw lpscope"><label class="shck"><span><b>Only lights in ${esc(pkgTitle(P))}</b><small>Turn off to pick from all lights</small></span><input type="checkbox" id="lponly" role="switch" checked></label></div>` : ''}
    <div class="lplist"></div></div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('open'));
  const close = () => { el.classList.remove('open'); setTimeout(() => el.remove(), 200); };
  const row = (l) => `<button type="button" class="lprow" data-lid="${l.id}"><img src="${esc(imgOf(l.id))}" alt=""><span><small>${esc(l.brand)}</small><b>${esc(nameTxt(l))}</b></span></button>`;
  const ALL = [...LIGHTS].sort((x, y) => x.brand.localeCompare(y.brand, undefined, { sensitivity: 'base' }) || x.model.localeCompare(y.model, undefined, { numeric: true }));
  const draw = (q) => {
    const ws = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const from = only ? inPkg : ALL;
    const hit = (l) => ws.every((w) => `${l.brand} ${l.model} ${l.series || ''}`.toLowerCase().includes(w));
    const list = (ws.length ? from.filter(hit) : from).slice(0, only ? 999 : 80);
    const more = !only && (ws.length ? from.filter(hit).length : from.length) > list.length;
    const head = only ? `<div class="pklabel">In ${esc(pkgTitle(P))}</div>` : `<div class="pklabel">All lights${ws.length ? '' : ` · ${ALL.length}`}</div>`;
    el.querySelector('.lplist').innerHTML = list.length
      ? `${head}${list.map(row).join('')}${more ? '<p class="hint">Type a brand or model to find more.</p>' : ''}`
      : `<p class="hint">${ws.length ? (only ? `No lights in ${esc(pkgTitle(P))} match. Turn the switch off to search all lights.` : 'No lights match.') : 'Type a brand or model.'}</p>`;
  };
  draw('');
  const q = el.querySelector('#lpq'); q.oninput = () => draw(q.value);
  const sw = el.querySelector('#lponly'); if (sw) sw.onchange = () => { only = sw.checked; draw(q.value); };
  setTimeout(() => q.focus(), 250);
  el.onclick = (e) => {
    if (e.target === el || e.target.closest('[data-s="close"]')) return close();
    const b = e.target.closest('[data-lid]'); if (b) { close(); onPick(b.dataset.lid); }
  };
}
const axSetLight = (lid) => replaceHash(axHash(lid, AX.pid));
function renderAccs(view, r) {
  if ('flid' in AX && AX.flid !== r.lid) { AX.q = ''; AX.fit = []; AX.grp = []; AX.kind = []; AX.brand = []; AX.fav = false; AX.limit = 60; AX.xtra = []; } // another light: filters start fresh
  AX.flid = r.lid;
  AX.lid = r.lid; AX.pid = r.pid; AX.cur = location.hash;
  // Only on the way in: switching package from the header afterwards moves the page to that package (syncChrome).
  if (AX.pid && pkgById(AX.pid) && AX.pidSet !== AX.pid) { AX.pidSet = AX.pid; if (activePkg() !== pkgById(AX.pid)) setActivePkg(pkgById(AX.pid)); }
  const l = byId[AX.lid], P = axPkg(), it = axItem();
  const AL = axListHtml();
  const scope = l
    ? `<div class="axscopew"><button type="button" class="axscope" data-ax="pick" aria-haspopup="dialog" aria-label="Change light"><img src="${esc(imgOf(l.id))}" alt=""><span><small>For</small><b>${esc(l.model)}</b><small>${it ? `${it.qty}× in ${esc(pkgTitle(P))}` : P ? `Not in ${esc(pkgTitle(P))} yet` : 'No order picked'}</small></span><i aria-hidden="true">▾</i></button><button type="button" class="axscopex" data-ax="nolight" aria-label="Accessories not for a particular light">×</button></div>`
    : `<div class="axscopew"><button type="button" class="axscope none" data-ax="pick" aria-haspopup="dialog"><span><small>For</small><b>Order extras</b><small>Not on a light · tap to pick a light</small></span><i aria-hidden="true">▾</i></button></div>`;
  view.innerHTML = `
    ${l ? `<div class="pinhead axbackpin">${backBtn()}</div>` : ''}
    <h1 class="axh1">Accessories</h1>
    ${scope}
    <p class="axhelp">Quantities are totals for the order. Changes save as you tap.</p>
    <div class="pinhead axpin${l ? ' under' : ''}"><div class="axsrow"><div class="search axsearch"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="axq" type="search" placeholder="Search softboxes, grids, brands, SKUs" autocomplete="off" enterkeyhint="search" value="${esc(AX.q)}"></div>
      <button type="button" class="fbtn axfbtn" data-ax="filters" aria-haspopup="dialog"><svg viewBox="0 0 24 24"><path d="M4 6h16M7 12h10M10 18h4"/></svg>Filters <span class="countpill" id="axfcount"${axFilterCount() ? '' : ' hidden'}>${axFilterCount() || ''}</span></button></div><div class="axtags" id="axtags">${AL.tags}</div></div>
    <div class="axcount" id="axcount">${AL.count}</div>
    <div class="filters axfilters" id="axfilt" hidden>${AL.filt}</div>
    <div id="axlist">${AL.body}</div>
    <div id="axbarw">${axBarHtml()}</div>`;
  document.body.classList.add('has-axtray');
  const refresh = (keepY = true) => { AX.pkSeen = activePkg()?.id || ''; const y = window.scrollY; const AL = axListHtml();
    $('#axcount').innerHTML = AL.count; $('#axtags').innerHTML = AL.tags; $('#axfilt').innerHTML = AL.filt; $('#axlist').innerHTML = AL.body; $('#axbarw').innerHTML = axBarHtml();
    const fc2 = $('#axfcount'); if (fc2) { fc2.textContent = axFilterCount() || ''; fc2.hidden = !axFilterCount(); }
    const sc = $('.axscope small:last-of-type'); if (sc && l) { const it2 = axItem(), P2 = axPkg(); sc.textContent = it2 ? `${it2.qty}× in ${pkgTitle(P2)}` : P2 ? `Not in ${pkgTitle(P2)} yet` : 'No order picked'; }
    if (keepY) window.scrollTo(0, y); };
  AX.pkSeen = activePkg()?.id || '';
  const q = $('#axq');
  q.oninput = () => { AX.q = q.value; AX.limit = 60; refresh(false); };
  q.onkeydown = (e) => { if (e.key === 'Enter') q.blur(); };
  AX.refresh = () => refresh();
  // Add-ons for an accessory just added here: same stepping as the rows (the light's own list, or the package's).
  const axAddons = (aid) => openAddonsSheet({ a: accById[aid], list: addonsFor(aid, l), count: (x) => axCount(x.id),
    step: (x, d) => { axStep(x.id, d, axPkg()?.id); refresh(); } });
  // Filters: the panel over the list, as on the Lights page; the button at the bottom shows how many match.
  const openFilters = () => {
    const panel = $('#axfilt'), home = panel.parentNode, next = panel.nextSibling;
    const el = document.createElement('div');
    el.className = 'sheetwrap';
    el.innerHTML = '<div class="sheet fsheet axfsheet" role="dialog" aria-label="Accessory filters"><div class="sheethead"><b>Filters</b><button class="xbtn" data-s="close" aria-label="Close">×</button></div></div>';
    el.firstChild.appendChild(panel); panel.hidden = false;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('open'));
    let done = false;
    const close = () => { if (done) return; done = true; removeEventListener('hashchange', close); el.classList.remove('open');
      setTimeout(() => { panel.hidden = true; if (home.isConnected) home.insertBefore(panel, next); el.remove(); }, 250); };
    addEventListener('hashchange', close);
    el.onclick = (e) => { if (e.target === el || e.target.closest('[data-s="close"], [data-ax="fdone"]')) { close(); return; } onAx(e); };
  };
  // Keep the row you tapped at the same spot on screen while rows appear or go above it.
  const anchor = (b) => { const row = b.closest('[data-aid]'), sec = b.closest('[data-sec]'); if (!row || !sec) return null;
    return { sel: `[data-sec="${sec.dataset.sec}"] [data-aid="${row.dataset.aid}"]`, top: row.getBoundingClientRect().top }; };
  const hold = (A) => { if (!A) return; const n = $(A.sel); if (n) { const d = n.getBoundingClientRect().top - A.top; if (Math.abs(d) > 0.5) window.scrollBy(0, d); } };
  const onAx = (e) => {
    const b = e.target.closest('[data-ax]'); if (!b || b.tagName === 'INPUT') return;
    const A = anchor(b); requestAnimationFrame(() => hold(A));
    const k = b.dataset.ax, aid = b.dataset.aid || b.closest('[data-aid]')?.dataset.aid;
    if (k === 'inc' || k === 'dec') {
      e.preventDefault();
      const P2 = axPkg(); if (!P2) { chooseActivePkg(); return; }
      const was = axCount(aid);
      axStep(aid, k === 'inc' ? 1 : -1, P2.id); // adds the ring / adapter it needs too
      refresh();
      if (k === 'inc' && !was && !isAddon(accById[aid]) && addonsFor(aid, l).length) axAddons(aid); // first one: offer its add-ons
    } else if (k === 'size') { AX.famSel[b.dataset.fam] = aid; refresh(); }
    else if (k === 'tgt') { if (b.dataset.v === 'x') AX.extras = true; else axIncludeLight(); refresh(); }
    else if (k === 'chip') {
      const g = b.closest('[data-g]').dataset.g, arr = AX[g], v = b.dataset.v, i = arr.indexOf(v);
      if (i >= 0) arr.splice(i, 1); else arr.push(v);
      if (g === 'grp') AX.kind = AX.kind.filter((x) => AX.grp.includes(kindGroup(x))); // closing a group drops its kinds
      AX.limit = 60; refresh();
    } else if (k === 'favf') { AX.fav = !AX.fav; AX.limit = 60; refresh(); }
    else if (k === 'rm') {
      const g = b.dataset.g; if (g === 'fav') AX.fav = false; else AX[g] = AX[g].filter((x) => x !== b.dataset.v);
      if (g === 'grp') AX.kind = AX.kind.filter((x) => AX.grp.includes(kindGroup(x)));
      AX.limit = 60; refresh();
    } else if (k === 'rmq') { AX.q = ''; q.value = ''; AX.limit = 60; refresh(false);
    } else if (k === 'clear') { AX.q = ''; q.value = ''; AX.fit = []; AX.grp = []; AX.kind = []; AX.brand = []; AX.fav = false; refresh(false); }
    else if (k === 'more') { AX.limit += 120; refresh(); }
    else if (k === 'filters') openFilters();
    else if (k === 'pick') pickLightSheet((lid) => axSetLight(lid)); // pick or change the light here, same package
    else if (k === 'nolight') replaceHash(axHash('', AX.pid));
    else if (k === 'addtog') axAddons(aid);
    else if (k === 'pkpick') chooseActivePkg();
    else if (k === 'onlight') { const P2 = axPkg(), it2 = axItem(); if (P2 && it2) openRowSheet(P2, it2, () => { touchPkg(P2); refresh(); }, { qty: true, noAdd: true }); }
  };
  view.onclick = onAx;
}

/* ---------- global events ---------- */
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act, id = b.dataset.id;
  if (act === 'cmp') {
    e.preventDefault();
    if (toggleCmp(id) && currentRoute().name === 'detail') {
      const inc = CMP.includes(id);
      b.textContent = b.closest('.match') ? `${inc ? '✓' : '+'} Compare` : inc ? '✓ In compare' : 'Add to compare';
    }
  } else if (act === 'pkswitch') { e.preventDefault(); pkgMenu(b);
  } else if (act === 'accgo') {
    e.preventDefault(); openAccTab(id, b.dataset.pid || '');
  } else if (act === 'lnote') {
    e.preventDefault(); editLightNote(id);
  } else if (act === 'accinc' || act === 'accdec') {
    e.preventDefault(); stepAcc(id, b.dataset.acc, act === 'accinc' ? 1 : -1);
  } else if (act === 'fav') {
    e.preventDefault();
    toggleFav(id);
    if (F.fav.length && currentRoute().name === 'catalog') { const y = window.scrollY; render(); window.scrollTo(0, y); }
    else if (currentRoute().name === 'accs' && AX.refresh) AX.refresh(); // favorites list at the top changes
    else document.querySelectorAll(`.favbtn[data-id="${id}"]`).forEach((b) => { b.outerHTML = favBtn(id, b.classList.contains('mini')); });
    const fn = byId[id]?.model || accById[id]?.name; // lights and accessories share one favorites list
    toast(FAVS.has(id) ? `♥ ${fn} added to favorites` : `Removed ${fn} from favorites`);
  } else if (act === 'apkinc' || act === 'apkdec') {
    e.preventDefault(); stepAccTo(b.dataset.acc, accCtxLight(), act === 'apkinc' ? 1 : -1);
  } else if (act === 'tinc' || act === 'tdec') {
    e.preventDefault(); const t = b.closest('.tstep'); stepAccTo(t.dataset.acc, t.dataset.lid, act === 'tinc' ? 1 : -1, t.dataset.pid);
  } else if (act === 'pkg') {
    e.preventDefault(); pickPkgFor(id);
  } else if (act === 'pkinc' || act === 'pkdec') {
    e.preventDefault(); stepPkg(id, act === 'pkinc' ? 1 : -1);
  } else if (act === 'cmp-clear') {
    tick(); CMP = []; save('ls.cmp', CMP); if (currentRoute().name === 'compare') render(); else syncChrome();
  } else if (act === 'cmp-set') {
    CMP = b.dataset.ids.split(',').filter((x) => byId[x]).slice(0, MAX_CMP); save('ls.cmp', CMP); location.hash = '#/compare';
  } else if (act === 'cmp-rm') {
    toggleCmp(id); render();
  } else if (act === 'back') {
    goBack();
  }
});
$('#actPkg').onclick = () => chooseActivePkg();
// Tapping the tab you're already on scrolls to the top (deeper pages follow the tab's link back to its home).
document.querySelector('.tabbar').addEventListener('click', (e) => {
  const a = e.target.closest('a'); if (!a || e.defaultPrevented) return;
  if (normHash(a.getAttribute('href')) === normHash(location.hash)) { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
});
// Packages tab: tap opens the active package; tap again there (or long-press) to pick another one.
{
  const tab = $('#curPkgTab');
  let timer = 0, longFired = false, sx = 0, sy = 0;
  const cancel = () => { clearTimeout(timer); timer = 0; };
  tab.addEventListener('pointerdown', (e) => {
    longFired = false; sx = e.clientX; sy = e.clientY; cancel();
    timer = setTimeout(() => { timer = 0; longFired = true; if (hapticsOn() && navigator.vibrate) navigator.vibrate(10); chooseActivePkg(); }, 450);
  });
  tab.addEventListener('pointermove', (e) => { if (timer && Math.hypot(e.clientX - sx, e.clientY - sy) > 10) cancel(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => tab.addEventListener(ev, cancel));
  tab.addEventListener('contextmenu', (e) => e.preventDefault());
  tab.onclick = (e) => {
    if (longFired) { e.preventDefault(); longFired = false; return; }
    if (!activePkg()) { e.preventDefault(); chooseActivePkg(); return; }
    // Already looking at a package: a second tap opens the same picker as the top bar's "Adding to"
    // (project dropdown + that project's packages), and the package picked opens.
    if (['pkgedit', 'version', 'vdiff'].includes(currentRoute().name)) {
      e.preventDefault(); e.stopPropagation();
      const r = currentRoute(), P = (r.id && pkgById(r.id)) || activePkg();
      openPkgPicker({ title: 'Add lights to…', cur: P?.id, onPick: (p) => { setActivePkg(p); location.hash = `#/package/${p.id}`; } });
    }
  };
}

// The draft is always kept, so leaving a package never asks.
let LAST_HASH = location.hash, LEAVE_OK = false;
window.addEventListener('hashchange', () => { if (location.hash === LAST_HASH) return; LAST_HASH = location.hash; LEAVE_OK = false; render(); });
(async () => {
  if (window.Cloud && Cloud.enabled) {
    const r = await Cloud.finishRedirect(); // back from Google sign-in
    // Just signed in: land on Projects (the Account page stays one tap away on the account icon).
    if (r === 'signed-in') { history.replaceState(null, '', `${location.pathname}#/home`); toast('Signed in'); }
    else if (r) AUTH.msg = r;
    // Signed in or out (here or in another tab): update the account dot, and swap the sign-in screen in or out.
    Cloud.onChange(() => { syncUi(); if (document.body.classList.contains('gated') !== (needsLogin() && currentRoute().name !== 'shared')) render(); });
    window.addEventListener('online', () => syncSoon(200));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncSoon(200); });
  }
  if (!location.hash || location.hash === '#') history.replaceState(null, '', `${location.pathname}#/home`); // opening the app lands on the home screen
  LAST_HASH = location.hash; render(); syncUi(); syncSoon(300);
})();

// Activity stamp for the 15-minute idle reset: touches, typing, and leaving the app all count.
{ let t = 0; const bump = () => { const n = Date.now(); if (n - t > 30000) { t = n; markActive(); } };
  ['pointerdown', 'keydown', 'scroll'].forEach((ev) => addEventListener(ev, bump, { passive: true, capture: true }));
  // A phone usually resumes the app from the background instead of relaunching it: check again on return.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { markActive(); return; }
    if (clearIfIdle()) { const y = window.scrollY; render(); syncChrome(); if (currentRoute().name !== 'catalog') window.scrollTo(0, y); }
    markActive(); t = Date.now();
  });
  addEventListener('pageshow', (e) => { if (e.persisted && clearIfIdle()) { render(); syncChrome(); } markActive(); }); }

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
