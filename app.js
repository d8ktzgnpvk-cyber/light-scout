'use strict';
/* Light Scout — pick, compare and package motion-picture lighting.
   No build step: data/*.js set window.LIGHTS, window.ACCESSORIES, window.IMAGES. */

const LIGHTS = window.LIGHTS || [];
const ACCS = window.ACCESSORIES || [];
const IMAGES = window.IMAGES || {};
const byId = Object.fromEntries(LIGHTS.map((l) => [l.id, l]));
const accById = Object.fromEntries(ACCS.map((a) => [a.id, a]));
const MAX_CMP = 6;
const CMP_SRC = {}; // detail page: which source's closest comparison is showing, per light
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
const F = load('ls.filters', { q: '', brand: [], tier: [], color: [], emit: [], cct: [], source: [], form: [], wt: [], pwr: [], feat: [], sort: 'bright', view: 'grid', open: false });
let CMP = loadArr('ls.cmp').filter((id) => byId[id]);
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

function compatAccs(l) {
  // An accessory fits if it names this light explicitly, or shares one of its mounts
  // (and the light is within the accessory's power rating, if it has one).
  return ACCS.filter((a) => (a.fits && a.fits.includes(l.id))
    || (a.mount && l.mount.includes(a.mount) && !(a.maxW && l.powerW > a.maxW)));
}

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

let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 1700);
}

/* ---------- compare & package state ---------- */
function toggleCmp(id) {
  const i = CMP.indexOf(id);
  if (i >= 0) CMP.splice(i, 1);
  else if (CMP.length >= MAX_CMP) { toast(`Compare holds ${MAX_CMP} lights`); return false; }
  else CMP.push(id);
  save('ls.cmp', CMP); syncChrome(); return true;
}
const savePkgs = (quiet = false) => { save('ls.pkgs', PKGS); syncChrome(); if (!quiet) syncSoon(); };
const touchPkg = (p) => { p.updated = Date.now(); savePkgs(); };
const pkgById = (id) => PKGS.list.find((p) => p.id === id);
const pkgsByRecent = () => [...PKGS.list].sort((a, b) => b.updated - a.updated);
const pkgTitle = (p) => (p.name || '').trim() || 'Untitled package';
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
const fullTitle = (p) => (projOf(p) ? `${projTitle(projById(projOf(p)))} · ${pkgTitle(p)}` : pkgTitle(p));
const lastProj = () => { const id = localStorage.getItem('ls.lastProj') || ''; return projById(id) ? id : ''; };
const setLastProj = (id) => { try { localStorage.setItem('ls.lastProj', id || ''); } catch { /* private mode */ } };
function createProject(name = '') {
  const now = Date.now();
  const j = { id: newProjId(), name, notes: '', created: now, updated: now };
  PKGS.projects.push(j); setLastProj(j.id); savePkgs(); return j;
}
function deleteProject(j, withPkgs) {
  pkgsIn(j.id).forEach((p) => { if (withPkgs) deletePkg(p); else { p.project = ''; p.updated = Date.now(); } });
  PKGS.projects.splice(PKGS.projects.indexOf(j), 1);
  PKGS.goneProj.push({ id: j.id, updated: Date.now() });
  savePkgs();
}

function createPkg(name = '', from = null, project = lastProj()) {
  const now = Date.now();
  const p = { id: newPkgId(), name, notes: from ? from.notes || '' : '', items: from ? clone(from.items) : [], project, versions: [], shares: [], created: now, updated: now };
  PKGS.list.push(p); if (project) setLastProj(project); savePkgs(); return p;
}

/* Versions: a snapshot of the list is saved each time it is shared (or by hand), so earlier versions can be
   viewed, compared and restored. "Current" is the list being edited. */
const snapOf = (p) => ({ items: clone(p.items), notes: p.notes || '' });
const sameSnap = (a, b) => JSON.stringify([a.items, a.notes || '']) === JSON.stringify([b.items, b.notes || '']);
const lastVer = (p) => p.versions[p.versions.length - 1] || null;
const isDirty = (p) => !lastVer(p) || !sameSnap(snapOf(p), lastVer(p));
const nextVerN = (p) => (isDirty(p) ? (lastVer(p)?.n || 0) + 1 : lastVer(p).n);
const verOf = (p, n) => (n === 'now' ? { n: 'now', at: p.updated, label: '', ...snapOf(p) } : p.versions.find((v) => v.n === +n) || null);
const sentOf = (p, n) => p.shares.filter((s) => s.v === n);
const fmtWhen = (t) => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
function saveVersion(p, label = '') {
  if (!isDirty(p)) { if (label && !lastVer(p).label) { lastVer(p).label = label; touchPkg(p); } return lastVer(p); }
  const v = { n: (lastVer(p)?.n || 0) + 1, at: Date.now(), label, ...snapOf(p) };
  p.versions.push(v); touchPkg(p); return v;
}
function logShare(p, how) {
  const v = saveVersion(p);
  p.shares.push({ at: Date.now(), how, v: v.n, to: '' }); touchPkg(p);
  toast(`Version ${v.n} logged as sent`);
  if (['pkgedit', 'version'].includes(currentRoute().name)) { const y = window.scrollY; render(); window.scrollTo(0, y); }
}

// Small bottom sheets: ask for one line of text, or choose one of a few options. Resolve null when dismissed.
function askText({ title, placeholder = '', value = '', ok = 'Save', hint = '' }) {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'sheetwrap';
    el.innerHTML = `<div class="sheet" role="dialog" aria-label="${esc(title)}">
      <div class="sheethead"><b>${esc(title)}</b><button class="xbtn" data-s="close" aria-label="Close">×</button></div>
      <form class="pknew"><input id="asktext" placeholder="${esc(placeholder)}" value="${esc(value)}" autocomplete="off" enterkeyhint="done"><button class="btn" type="submit">${esc(ok)}</button></form>
      ${hint ? `<p class="hint" style="margin:0 2px 8px">${esc(hint)}</p>` : ''}</div>`;
    document.body.appendChild(el);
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
    el.onkeydown = (e) => { if (e.key === 'Escape') close(false); };
  });
}
const confirmDelPkg = (p) => askConfirm({ title: `Delete "${pkgTitle(p)}"?`, body: "This deletes the package and its version history. It can't be undone.", ok: 'Delete', danger: true });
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
function wireProjSelect(sel, onPick) {
  let prev = sel.value;
  sel.onchange = async () => {
    if (sel.value === '__new') {
      const name = await askText({ title: 'New project', placeholder: 'e.g. Taco Bell commercial', ok: 'Create' });
      if (!name) { sel.value = prev; return; }
      const j = createProject(name);
      sel.innerHTML = projOptions(j.id);
    }
    prev = sel.value;
    if (sel.value !== '__mk') setLastProj(sel.value);
    onPick(sel.value);
  };
}
function deletePkg(p) {
  if (localStorage.getItem('ls.activePkg') === p.id) localStorage.removeItem('ls.activePkg');
  PKGS.list.splice(PKGS.list.indexOf(p), 1);
  PKGS.gone.push({ id: p.id, updated: Date.now() });
  savePkgs();
}
function mergeInto(p, items) {
  items.forEach((it) => { const ex = p.items.find((x) => x.id === it.id); if (ex) { ex.qty += it.qty; ex.acc = [...new Set([...(ex.acc || []), ...(it.acc || [])])]; } else p.items.push(JSON.parse(JSON.stringify(it))); });
  touchPkg(p);
}
function addToPkg(p, id, qty = 1) {
  mergeInto(p, [{ id, qty, batt: false, acc: [], note: '' }]);
  toast(`Added ${byId[id].model} to ${pkgTitle(p)}`);
}
// Bottom sheet: pick one of the saved packages (most recent first) or name a new one.
function openPkgPicker({ title, has = () => 0, onPick, cur = '' }) {
  const el = document.createElement('div');
  el.className = 'sheetwrap';
  const list = PKGS.list;
  // Packages grouped by project (most recently active first), unfiled ones last.
  const groups = [...projectsByRecent().map((j) => [projTitle(j), pkgsIn(j.id)]), ['No project', pkgsIn('')]].filter((g) => g[1].length);
  el.innerHTML = `<div class="sheet pkpick" role="dialog" aria-label="${esc(title)}">
    <div class="sheethead"><b>${esc(title)}</b><button class="xbtn" data-s="close" aria-label="Close">×</button></div>
    <form class="pknew pknew2"><select class="pkpsel" id="pknewproj" aria-label="Project">${projOptions(lastProj())}</select>
      <span class="pknewrow"><input id="pknewname" placeholder="New package (e.g. Main unit)" autocomplete="off" enterkeyhint="done"><button class="btn" type="submit">+ New</button></span></form>
    ${list.length ? `<div class="pklist">${groups.map(([gt, ps]) => `<div class="pklabel">${esc(gt)}</div>${ps.map((p) => { const n = has(p); return `<button class="sopt${p.id === cur ? ' on' : ''}" data-pid="${p.id}">
      <span class="sic">${p.id === cur ? '✓' : pkgFixtures(p)}</span><span><b>${esc(pkgTitle(p))}</b><small>${p.id === cur ? '<span class="pkhas">adding here · </span>' : ''}${pkgFixtures(p)} fixture${pkgFixtures(p) === 1 ? '' : 's'} · ${shortDate(p.updated)}${n ? ` · <span class="pkhas">already has ${n}</span>` : ''}</small></span></button>`; }).join('')}`).join('')}</div>` : '<p class="hint" style="margin:6px 2px 4px">No saved packages yet — name your first one above.</p>'}
  </div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('open'));
  const close = () => { el.classList.remove('open'); setTimeout(() => el.remove(), 200); };
  if (!list.length) setTimeout(() => el.querySelector('#pknewname').focus(), 250);
  wireProjSelect(el.querySelector('#pknewproj'), () => {});
  el.querySelector('.pknew').onsubmit = (e) => {
    e.preventDefault();
    const name = el.querySelector('#pknewname').value.trim() || `Package ${PKGS.list.length + 1}`;
    close(); onPick(createPkg(name, null, el.querySelector('#pknewproj').value), true);
  };
  el.onclick = (e) => {
    if (e.target === el || e.target.closest('[data-s="close"]')) return close();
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
function pkCellHtml(id) {
  const a = activePkg(), q = a ? (a.items.find((x) => x.id === id)?.qty || 0) : 0;
  if (!q) return `<button type="button" class="pkcell" data-act="pkg" data-id="${id}">+ Package</button>`;
  return `<span class="pkcell pkstep" title="${esc(`${q} in ${pkgTitle(a)}`)}">
    <button type="button" data-act="pkdec" data-id="${id}" aria-label="One less in ${esc(pkgTitle(a))}">−</button>
    <b class="num" aria-label="${q} in package">${q}</b>
    <button type="button" data-act="pkinc" data-id="${id}" aria-label="One more in ${esc(pkgTitle(a))}">+</button></span>`;
}
function stepPkg(id, d) {
  const a = activePkg(); if (!a) return;
  const i = a.items.findIndex((x) => x.id === id); if (i < 0) return;
  a.items[i].qty += d;
  if (a.items[i].qty <= 0) { a.items.splice(i, 1); toast(`Removed ${byId[id].model} from ${pkgTitle(a)}`); }
  touchPkg(a);
}
const chooseActivePkg = () => openPkgPicker({
  title: 'Add lights to…', cur: activePkg()?.id,
  onPick: (p) => { setActivePkg(p); toast(`Adding lights to ${fullTitle(p)}`); },
});

function syncChrome() {
  $('#cmpBadge').textContent = CMP.length || '';
  $('#pkgBadge').textContent = PKGS.list.length || '';
  const ap = activePkg(), chip = $('#actPkg');
  chip.innerHTML = ap ? `<span class="apl">Adding to</span>${projOf(ap) ? `<span class="apj">${esc(projTitle(projById(projOf(ap))))}</span><span class="aps">›</span>` : ''}<b>${esc(pkgTitle(ap))}</b><span class="apc">▾</span>`
    : `<span class="apl">${PKGS.list.length ? 'Choose a package' : 'No package yet'}</span><span class="apc">▾</span>`;
  chip.classList.toggle('none', !ap);
  $('#units').textContent = imp() ? 'ft · lb' : 'm · kg';
  const tray = $('#tray');
  const showTray = CMP.length > 0 && currentRoute().name === 'catalog';
  tray.hidden = !showTray;
  document.body.classList.toggle('has-tray', showTray);
  if (showTray) {
    tray.innerHTML = `<div class="thumbs">${CMP.map((id) => `<img src="${esc(imgOf(id))}" alt="${esc(nameTxt(byId[id]))}" title="${esc(nameTxt(byId[id]))}">`).join('')}</div>
      <button class="xbtn" data-act="cmp-clear" aria-label="Clear compare">×</button>
      <a class="btn" href="#/compare">Compare ${CMP.length}</a>`;
  }
  document.querySelectorAll('.card').forEach((c) => {
    const on = CMP.includes(c.dataset.id);
    c.classList.toggle('sel', on);
    const b = c.querySelector('[data-act="cmp"]');
    if (b) { b.classList.toggle('on', on); b.textContent = on ? '✓ Compare' : 'Compare'; }
    const pc = c.querySelector('.pkcell');
    if (pc) { const h = pkCellHtml(c.dataset.id); if (pc.outerHTML.replace(/\s+/g, ' ') !== h.replace(/\s+/g, ' ')) pc.outerHTML = h; }
  });
}

/* ---------- routing ---------- */
function currentRoute(hash = location.hash) {
  const parts = (hash.replace(/^#\/?/, '') || '').split('/');
  const [a, b] = parts;
  if (a === 'light' && byId[b] && parts[2] === 'photometrics') return { name: 'photo', id: b };
  if (a === 'light' && byId[b]) return { name: 'detail', id: b };
  if (a === 'compare') return { name: 'compare' };
  if (a === 'account') return { name: 'account' };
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
// In-app navigation trail, so Back can say where it goes.
const NAV = [];
function routeLabel(r) {
  return { catalog: 'Lights', detail: r.id && byId[r.id] ? byId[r.id].model : 'Light', photo: 'Photometrics', compare: 'Compare', package: 'Projects', pkgedit: r.id && pkgById(r.id) ? pkgTitle(pkgById(r.id)) : 'Package', shared: 'Shared package', account: 'Account',
    project: r.id && projById(r.id) ? projTitle(projById(r.id)) : 'Project', version: `Version ${r.n}`, vdiff: 'Compare versions' }[r.name];
}
function backTarget() {
  if (NAV.length > 1) return { hash: NAV[NAV.length - 2], hist: true };
  const r = currentRoute();
  const up = r.name === 'photo' ? `#/light/${r.id}`
    : r.name === 'version' || r.name === 'vdiff' ? `#/package/${r.id}`
    : r.name === 'pkgedit' ? (projOf(pkgById(r.id)) ? `#/project/${projOf(pkgById(r.id))}` : '#/package')
    : r.name === 'project' ? '#/package' : '#/';
  return { hash: up, hist: false };
}
const backBtn = () => `<button class="back" data-act="back">‹ ${esc(routeLabel(currentRoute(backTarget().hash)))}</button>`;
function render() {
  const r = currentRoute();
  const key = location.hash;
  if (NAV[NAV.length - 1] !== key) {
    if (NAV[NAV.length - 2] === key) NAV.pop(); else NAV.push(key);
  }
  const view = $('#view');
  if (lastRouteKey) scrollMem[lastRouteKey] = window.scrollY;
  ({ catalog: renderCatalog, detail: renderDetail, photo: renderPhoto, compare: renderCompare, package: renderPackages, pkgedit: renderPackage, shared: renderShared, account: renderAccount, project: renderProject, version: renderVersion, vdiff: renderVdiff })[r.name](view, r);
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('on',
    a.dataset.tab === ({ catalog: 'lights', detail: 'lights', photo: 'lights', compare: 'compare', package: 'package', pkgedit: 'package', shared: 'package', account: '', project: 'package', version: 'package', vdiff: 'package' })[r.name]));
  syncChrome();
  window.scrollTo(0, scrollMem[key] || 0);
  lastRouteKey = key;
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
  { k: 'feat', label: 'Must have', opts: [['wx', 'Weather-resistant', 'IP54 or better'], ['crmx', 'Wireless DMX', 'CRMX built in'], ['photo', 'Published photometrics'], ['moving', 'Moving head', 'motorized pan / tilt']] },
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

function matches(l) {
  const q = F.q.trim().toLowerCase();
  if (q) {
    const hay = `${l.brand} ${l.series || ''} ${l.model} ${l.subtitle || ''} ${l.source} ${colorName(l)} ${FORM[l.form]}`.toLowerCase();
    if (!q.split(/\s+/).every((w) => hay.includes(w))) return false;
  }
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
  }
  return true;
}
// Tier and source have their own buttons above the results, so they aren't counted in or listed under Filters.
const QUICK_GROUPS = ['tier', 'source'];
const activeFilterCount = () => GROUPS.reduce((n, g) => n + (QUICK_GROUPS.includes(g.k) ? 0 : F[g.k].length), 0);
const saveF = () => save('ls.filters', F);

function card(l) {
  const lx = lux3(l);
  const w = weightKg(l);
  const specs = [w != null ? fmtKg(w) : null, fmtW(l.powerW), l.battery ? 'Battery' : null].filter(Boolean).join(' · ');
  return `<article class="card" data-id="${l.id}">
    <span class="card-tick">✓</span>
    <a class="card-img" href="#/light/${l.id}"><img loading="lazy" src="${esc(imgOf(l.id))}" alt=""></a>
    <a class="card-body" href="#/light/${l.id}">
      <span class="brand">${esc(l.brand)}${l.series && l.series !== l.model ? ` · ${esc(l.series)}` : ''}</span>
      <span class="model">${esc(l.model)}${lenTag(l)}</span>
      ${tags(l)}
      ${FORM[l.form] ? `<span class="ctype">${esc(FORM[l.form])}</span>` : ''}
      <span class="tierrow">${bars(l.tier, false, true)}${outTag(l)}</span>
      <span class="specs">${esc(specs)}</span>
      ${F.view === 'list' && lx ? `<span class="out num">${fmtAt3(lx)} ${at3()} <span class="faint">(${esc(stdPhoto(l).c)})</span></span>` : ''}
    </a>
    <div class="card-actions">
      <button type="button" data-act="cmp" data-id="${l.id}">Compare</button>
      ${pkCellHtml(l.id)}
    </div>
  </article>`;
}

function renderCatalog(view) {
  view.innerHTML = `
    <div class="searchrow">
      <label class="search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
        <input id="q" type="search" placeholder="Search lights…" value="${esc(F.q)}" autocomplete="off" enterkeyhint="search"></label>
    </div>
    <section class="step1" aria-label="Brightness and source">
    <div class="quick" id="quick">${TIERS.slice(1).map((t) => `<button type="button" class="chip" data-g="tier" data-v="${t.n}">${esc(t.label)}<small>${esc(t.eq)}</small></button>`).join('')}</div>
    <div class="srcbar">${[['Tungsten', 'TUNG'], ['HMI', 'HMI'], ['LED', 'LED']].map(([v, lab]) => `<button type="button" class="chip tc ${CHIPCLS.source[v]}" data-g="source" data-v="${v}" aria-label="${v} only">${lab}</button>`).join('')}</div>
    </section>
    <div class="resultbar">
      <span class="fleft"><button class="fbtn${F.open ? ' on' : ''}" id="ftoggle" type="button" aria-expanded="${F.open}">
        <svg viewBox="0 0 24 24"><path d="M4 6h16M7 12h10M10 18h4"/></svg>More filters <span class="countpill" id="fcount"></span></button>
        <span class="active" id="active" hidden></span></span>
      <span style="display:flex;gap:6px;align-items:center">
        <select id="sort" aria-label="Sort">${Object.entries(SORTS).map(([k, [lab]]) => `<option value="${k}"${F.sort === k ? ' selected' : ''}>${lab}</option>`).join('')}</select>
        <button type="button" class="iconbtn" id="vtoggle" aria-label="Toggle grid or list">${F.view === 'grid'
          ? '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></svg>'
          : '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/></svg>'}</button>
      </span>
    </div>
    <div class="filters" id="filters" ${F.open ? '' : 'hidden'}>
      <button type="button" class="fclose" id="fclose" aria-label="Close filters">×</button>
      ${GROUPS.filter((g) => !QUICK_GROUPS.includes(g.k)).map((g) => `<div class="fgroup"><h4>${esc(g.label)}</h4><div class="opts">
        ${g.opts.map(([v, lab, hint]) => `<button type="button" class="chip${CHIPCLS[g.k]?.[v] ? ` tc ${CHIPCLS[g.k][v]}` : ''}" data-g="${g.k}" data-v="${esc(v)}">${esc(lab)}${hint ? `<small>${esc(hint)}</small>` : ''}</button>`).join('')}
      </div></div>`).join('')}
      <div class="foot"><button type="button" class="linkbtn" id="fclear">Clear all filters</button><button type="button" class="btn small" id="fdone">Done</button></div>
    </div>
    <div class="rcount muted" id="rcount"></div>
    <div id="results" class="grid${F.view === 'list' ? ' list' : ''}"></div>`;

  const refresh = () => {
    const list = LIGHTS.filter(matches).sort(SORTS[F.sort][1]);
    $('#results').innerHTML = list.length ? list.map(card).join('')
      : `<div class="empty" style="grid-column:1/-1">No lights match.<br><button class="linkbtn" data-act="fclear">Clear filters</button></div>`;
    $('#rcount').textContent = `${list.length} light${list.length === 1 ? '' : 's'}`;
    const n = activeFilterCount(); $('#fcount').textContent = n || ''; $('#fcount').hidden = !n;
    // Summary of every selection (brightness and source first), in accent color; tap one to remove it.
    const sel = [...QUICK_GROUPS.map((k) => GROUPS.find((g) => g.k === k)), ...GROUPS.filter((g) => !QUICK_GROUPS.includes(g.k))].flatMap((g) => F[g.k].map((v) => [g.k, v, (g.opts.find((o) => o[0] === v) || [v, v])[1]]));
    const q = F.q.trim();
    $('#active').hidden = !sel.length && !q;
    $('#active').innerHTML = (q ? `<button type="button" class="afilter" data-rm-q="1" aria-label="Clear search ${esc(q)}">“${esc(q)}”<span aria-hidden="true">×</span></button>` : '') + sel.map(([g, v, lab]) => `<button type="button" class="afilter" data-rm-g="${g}" data-rm-v="${esc(v)}" aria-label="Remove filter ${esc(lab)}">${esc(lab)}<span aria-hidden="true">×</span></button>`).join('')
      + (sel.length || q ? '<button type="button" class="afilter clear" data-act="fclear">Clear all</button>' : '');
    view.querySelectorAll('.chip[data-g]').forEach((c) => c.classList.toggle('on', F[c.dataset.g].includes(c.dataset.v)));
    syncChrome(); saveF();
  };
  const clearAll = () => { GROUPS.forEach((g) => { F[g.k] = []; }); F.q = ''; $('#q').value = ''; refresh(); };

  $('#q').addEventListener('input', (e) => { F.q = e.target.value; refresh(); });
  $('#q').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
  $('#ftoggle').onclick = () => {
    F.open = !F.open; $('#filters').hidden = !F.open; $('#ftoggle').classList.toggle('on', F.open); saveF();
    // When scrolled down, the panel opens above the pinned bars; bring it into view just below them.
    if (F.open) { const gap = $('#filters').getBoundingClientRect().top - $('.resultbar').getBoundingClientRect().bottom; if (gap < 0) window.scrollBy(0, gap); }
  };
  $('#fclose').onclick = () => $('#fdone').click();
  $('#fdone').onclick = () => { F.open = false; $('#filters').hidden = true; $('#ftoggle').classList.remove('on'); saveF(); };
  $('#fclear').onclick = clearAll;
  $('#sort').onchange = (e) => { F.sort = e.target.value; refresh(); };
  $('#vtoggle').onclick = () => { F.view = F.view === 'grid' ? 'list' : 'grid'; saveF(); renderCatalog(view); };
  view.onclick = (e) => {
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

// Search row and filter/sort row stay pinned under the top bar while scrolling.
// Their sticky offsets come from the live heights of the bars above them.
let pinRO = null;
function pinCatalogBars() {
  const root = document.documentElement.style;
  const hdr = $('.topbar'), srch = $('.searchrow'), rbar = $('.resultbar');
  if (!hdr || !srch || !rbar) return;
  const measure = () => {
    root.setProperty('--hdr-h', `${hdr.offsetHeight}px`);
    root.setProperty('--srch-h', `${srch.offsetHeight}px`);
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
function bindExpo(root, rerender) {
  root.querySelectorAll('select[data-set]').forEach((s) => {
    s.onchange = () => { SET[s.dataset.set] = +s.value; if (s.dataset.set === 'iso') SET.baseIso = +s.value; delete SET.need; save('ls.set', SET); rerender(); };
  });
  root.querySelectorAll('[data-lu]').forEach((b) => { b.onclick = () => { SET.lu = b.dataset.lu; save('ls.set', SET); rerender(); }; });
  const ni = root.querySelector('[data-need]');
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
      s.onload = () => { const slot = document.getElementById('moreslot'); if (slot && slot.dataset.id) slot.innerHTML = moreHtml(slot.dataset.id); };
      s.onerror = () => { moreLoading = false; };
      document.head.appendChild(s);
    }
    return '';
  }
  const secs = window.MORE[id] || [];
  if (!secs.length) return '';
  return `<details class="more"><summary>More</summary><div class="kv">${secs.map(([k, v]) => `<div class="k">${esc(k)}</div><div>${esc(v).replace(/\n/g, '<br>')}</div>`).join('')}</div></details>`;
}

function renderDetail(view, { id }) {
  const l = byId[id];
  const t = TIERS[l.tier];
  const accs = compatAccs(l);
  const ax = (f) => (isApprox(l, f) ? ' <span class="approx" title="Approximate">≈</span>' : '');
  const kv = [
    ['Source', `${l.source} · ${FORM[l.form]}`],
    ['Color', colorStr(l)],
    ['CRI / TLCI', [l.cri, l.tlci].map((v) => v ?? '—').join(' / ') + (l.tm30 ? ` · TM-30 Rf ${l.tm30}` : '')],
    l.gm ? ['Green / magenta', esc(l.gm)] : null,
    l.engine ? ['Light engine', esc(l.engine)] : null,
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
  ].filter(Boolean);

  const photoRows = l.photo.map((p) => {
    const lx = norm3(p);
    return `<tr class="${p.std ? 'std' : ''}"><td>${esc(p.c)}<span class="faint" style="display:block;font-size:11px">${p.src ? `${esc(p.via || 'Published')}: ${esc(p.src)}` : p.d !== 3 ? `≈ converted from ${p.lux.toLocaleString()} lux @ ${p.d} m` : `${p.lux.toLocaleString()} lux @ 3 m`}</span></td>
      <td class="n num">${fmtAt3(lx)}</td><td class="n num">${fmtDist(throwM(lx))}</td></tr>`;
  }).join('');

  const groups = {};
  accs.forEach((a) => { (groups[a.type] = groups[a.type] || []).push(a); });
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
    ${backBtn()}
    <div class="hero">
      <div class="hero-img"><img src="${esc(imgOf(l.id))}" alt="${esc(l.model)}"></div>
      <div>
        <div class="brand">${esc(l.brand)}${l.series && l.series !== l.model ? ` · ${esc(l.series)}` : ''}</div>
        <h1>${esc(l.model)}${lenTag(l)}</h1>
        ${l.subtitle ? `<div class="sub">${esc(l.subtitle)}</div>` : ''}
        <div class="herotags">${tags(l)}</div>
        <div class="ltype">${esc(FORM[l.form])}</div>
        <div class="tierbox"><div class="tierhd">Brightness</div>${bars(l.tier, true)}<p><b style="color:var(--text)">${esc(t.eq)}.</b></p>${l.use ? `<p class="use">${esc(l.use)}</p>` : `<p>${esc(t.use)}</p>`}</div>
        <div class="actions">
          <button class="btn" data-act="pkg" data-id="${l.id}">+ Add to package</button>
          <button class="btn ghost" data-act="cmp" data-id="${l.id}">${CMP.includes(l.id) ? '✓ In compare' : 'Add to compare'}</button>
        </div>
      </div>
    </div>

    <div class="section"><h2>Output & throw</h2><div class="box" id="expoBox">
      ${expoControls(l.photo.length
        ? `<a class="btn ghost photobtn" href="#/light/${l.id}/photometrics">${PHOTO_ICON}FULL PHOTOMETRICS</a>`
        : `<button class="btn ghost photobtn" disabled title="No published photometric data">${PHOTO_ICON}FULL PHOTOMETRICS</button>`)}
      ${l.photo.length ? `<table class="ptable"><thead><tr><th>Configuration</th><th class="n">${imp() ? '@ 10 ft' : '@ 3 m'}</th><th class="n">${fmtLux(luxNeeded())} at*</th></tr></thead><tbody>${photoRows}</tbody></table>
        <div class="note">* Farthest distance the center of the beam still gives ${fmtLux(luxNeeded())} — ${SET.need > 0 ? 'your typed-in target' : `enough for ${expoTxt()}`}. No diffusion. ★ = manufacturer's standard configuration.</div>`
        : `<div class="note">${esc(l.brand)} doesn't publish a single photometric figure for this fixture in our dataset. ${l.brand === 'ARRI' ? 'Use the ARRI Photometric app for exact numbers.' : 'Check the manufacturer photometric chart.'} Brightness tier is based on power and source type.</div>`}
    </div></div>

    <div class="section"><h2>Specs</h2><div class="box"><div class="kv">${kv.map(([k, v]) => `<div class="k">${k}</div><div>${v}</div>`).join('')}</div>
      ${l.notes ? `<div class="note">${esc(l.notes)}</div>` : ''}
      ${(l.approx || []).length ? `<div class="note"><span class="approx">≈</span> Approximate — not in the manufacturer's spec sheet.</div>` : ''}
      <div id="moreslot" data-id="${l.id}">${moreHtml(l.id)}</div>
      <div class="note"><a href="${esc(l.url)}" target="_blank" rel="noopener" style="color:var(--accent)">Manufacturer page ↗</a></div>
    </div></div>

    <div class="section"><h2>Accessories & modifiers (${accs.length})</h2>
      ${accs.length ? Object.entries(groups).map(([type, list]) => `<div class="accgroup"><h3>${esc(type)}</h3><div class="accgrid">
        ${list.map((a) => `<a class="acc" href="${esc(a.url)}" target="_blank" rel="noopener"><div class="ai"><img loading="lazy" src="${esc(imgOf(a.id))}" alt=""></div>
          <div class="at"><b>${esc(a.name)}</b><span>${esc(a.desc)}</span></div></a>`).join('')}
      </div></div>`).join('') : '<div class="box"><div class="note">No dedicated modifiers in our list yet.</div></div>'}
    </div>

    ${matchSets.length ? `<div class="section" id="cmpSec"><h2 class="cmph2">Closest
      <span class="cmpsw" role="tablist">${matchSets.map((g) => `<button type="button" role="tab" class="chip tc ${CHIPCLS.source[g.src]}${g.src === curSrc ? ' on' : ''}" data-src="${g.src}" aria-selected="${g.src === curSrc}">${g.src === 'Tungsten' ? 'TUNG' : g.src}</button>`).join('')}</span>
      comparison</h2>
      ${matchSets.map((g) => `<div class="cmpset" data-src="${g.src}"${g.src === curSrc ? '' : ' hidden'}>
        <div class="box"><div class="match me">${cctBar(l)}<span class="faint">${esc(nameTxt(l))} · ${esc(FORM[l.form])} · ${fidelity(l) != null ? `${l.tlci != null ? 'TLCI' : 'CRI'} ${fidelity(l)}` : 'fidelity n/a'} · ${esc(cctStr(l))}</span></div>${g.list.map(matchRow).join('')}</div>
        <button class="btn" style="width:100%;margin-top:10px" data-act="cmp-set" data-ids="${[l.id, ...g.list.map((m) => m.l.id)].join(',')}">Compare ${esc(l.model)} with these ${g.list.length}</button>
      </div>`).join('')}
    </div>` : ''}`;

  const sw = view.querySelector('.cmpsw');
  if (sw) sw.addEventListener('click', (e) => {
    const b = e.target.closest('[data-src]'); if (!b) return;
    CMP_SRC[l.id] = b.dataset.src;
    sw.querySelectorAll('[data-src]').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); });
    view.querySelectorAll('.cmpset').forEach((x) => { x.hidden = x.dataset.src !== b.dataset.src; });
  });
  bindExpo(view, () => { const y = window.scrollY; renderDetail(view, { id }); window.scrollTo(0, y); });
}

/* ---------- photometrics ---------- */
const PHOTO_ICON = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h3M4 6l2 2M4 18l2-2M10 5l10 3v8l-10 3z"/></svg>';
const DISTS_FT = [5, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 125, 150, 200];
const DISTS_M = [1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60];
const beamAngle = (p) => { const m = /(\d+(?:\.\d+)?)\s*°/.exec(p.c); return m ? +m[1] : null; };
const PH = { cfg: {}, open: false, sort: localStorage.getItem('ls.dsort') === 'stops' ? 'stops' : 'cat' };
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

function renderPhoto(view, { id }) {
  const l = byId[id];
  if (!l.photo.length) { location.replace(`#/light/${id}`); return; }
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
    ${backBtn()}
    <div class="phead"><img src="${esc(imgOf(l.id))}" alt=""><div><div class="brand">${esc(l.brand)}${l.series && l.series !== l.model ? ` · ${esc(l.series)}` : ''}</div><h1>${esc(l.model)}${lenTag(l)}</h1><div class="faint" style="font-size:13px">Photometrics</div></div></div>

    <div class="box" id="expoBox">${expoControls()}</div>

    <div class="section"><h2>Configuration</h2>
      <div class="opts cfgs">${l.photo.map((q, i) => `<button type="button" class="chip${i === ci ? ' on' : ''}" data-ci="${i}">${esc(q.c)}${q.std ? ' ★' : ''}</button>`).join('')}</div>
    </div>

    <div class="section"><h2>Modifiers${dStops ? ` <span class="dtot num">−${fmtStop(dStops)} stops</span>` : ''}</h2><div class="box diffbox">
      ${DSTACK.length ? `<div class="dstack">${DSTACK.map((k, i) => `<button type="button" class="dlayer" data-drm="${i}" aria-label="Remove ${esc(DIFF[k].n)}"><span>${esc(DIFF[k].n)}</span><span class="num faint">−${fmtStop(DIFF[k].s)}</span><b>×</b></button>`).join('')}<button type="button" class="dclear" data-act="dclear">Clear</button></div>`
        : ''}
      <button type="button" class="dtoggle" data-act="dtoggle">${PH.open ? 'Hide modifier list ▴' : 'Add diffusion / grid / silk ▾'}</button>
      ${PH.open ? `<div class="dsort"><span class="faint">Sort</span><span class="seg"><button type="button" data-dsort="cat" class="${PH.sort === 'cat' ? 'on' : ''}">By category</button><button type="button" data-dsort="stops" class="${PH.sort === 'stops' ? 'on' : ''}">By strength</button></span></div>` : ''}
      ${PH.open ? (PH.sort === 'stops' ? [['Lightest to heaviest', DIFF_GROUPS.flatMap(([, xs]) => xs).sort((a, b) => a[2] - b[2])]] : DIFF_GROUPS).map(([g, xs]) => `<div class="dgroup"><div class="dgh">${esc(g)}</div><div class="opts">${xs.map(([k, n, st]) => { const c = DSTACK.filter((x) => x === k).length; return c
        ? `<span class="chip on dsel"><button type="button" class="dstep" data-ddec="${k}" aria-label="One less ${esc(n)}">−</button><span class="dname">${esc(n)} <span class="num faint">−${fmtStop(st)}</span>${c > 1 ? ` <b>×${c}</b>` : ''}</span><button type="button" class="dstep" data-dadd="${k}" aria-label="One more ${esc(n)}">+</button><button type="button" class="dstep dx" data-dx="${k}" aria-label="Remove ${esc(n)}">×</button></span>`
        : `<button type="button" class="chip" data-dadd="${k}">${esc(n)} <span class="num faint">−${fmtStop(st)}</span></button>`; }).join('')}</div></div>`).join('') : ''}
    </div></div>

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
  bindExpo(view, rerender);
  view.querySelectorAll('[data-ci]').forEach((b) => { b.onclick = () => { PH.cfg[id] = +b.dataset.ci; rerender(); }; });
  view.querySelectorAll('[data-dadd]').forEach((b) => { b.onclick = () => { DSTACK.push(b.dataset.dadd); saveDiff(); rerender(); }; });
  view.querySelectorAll('[data-ddec]').forEach((b) => { b.onclick = () => { const i = DSTACK.lastIndexOf(b.dataset.ddec); if (i >= 0) DSTACK.splice(i, 1); saveDiff(); rerender(); }; });
  view.querySelectorAll('[data-dx]').forEach((b) => { b.onclick = () => { for (let i = DSTACK.length - 1; i >= 0; i--) if (DSTACK[i] === b.dataset.dx) DSTACK.splice(i, 1); saveDiff(); rerender(); }; });
  view.querySelectorAll('[data-drm]').forEach((b) => { b.onclick = () => { DSTACK.splice(+b.dataset.drm, 1); saveDiff(); rerender(); }; });
  view.querySelectorAll('[data-dsort]').forEach((b) => { b.onclick = () => { PH.sort = b.dataset.dsort; localStorage.setItem('ls.dsort', PH.sort); rerender(); }; });
  view.querySelector('[data-act="dtoggle"]').onclick = () => { PH.open = !PH.open; rerender(); };
  const dc = view.querySelector('[data-act="dclear"]'); if (dc) dc.onclick = () => { DSTACK.length = 0; saveDiff(); rerender(); };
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
  { k: 'acc', label: 'Modifiers in list', v: (l) => compatAccs(l).length, best: 'max' },
];
const rowLabel = (r) => (typeof r.label === 'function' ? r.label() : r.label);

function renderCompare(view) {
  if (!CMP.length) {
    view.innerHTML = `<div class="cmphead"><h1>Compare</h1></div><div class="empty">Tap <b>Compare</b> on up to ${MAX_CMP} lights to see them side by side.<br><br><a class="btn" href="#/">Browse lights</a></div>`;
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
    <div class="cmphead"><h1>Compare <span class="faint" style="font-size:15px">${cols.length}/${MAX_CMP}</span></h1>
      <span style="display:flex;gap:12px;align-items:center">
        <label class="toggle"><input type="checkbox" id="diff"${CMPSORT.diff ? ' checked' : ''}> Differences only</label>
        <button class="linkbtn" data-act="cmp-clear">Clear</button></span></div>
    <div class="cmpwrap"><table class="cmp">
      <thead><tr><th class="rl">${sortRow ? `Sorted by<br><span style="color:var(--accent)">${esc(rowLabel(sortRow))}</span>` : 'Tap a row name to sort'}</th>
        ${cols.map((l) => `<th class="colhead"><a href="#/light/${l.id}"><img src="${esc(imgOf(l.id))}" alt=""><span class="faint" style="font-size:11px;font-weight:400">${esc(l.brand)}</span>${esc(l.model)}${lenTag(l)}</a>
          <button class="xbtn" data-act="cmp-rm" data-id="${l.id}" aria-label="Remove ${esc(l.model)}">×</button>
          <button class="btn small ghost" data-act="pkg" data-id="${l.id}" style="margin-top:4px">+ Package</button></th>`).join('')}</tr></thead>
      <tbody>${body}</tbody></table></div>
    <p class="hint">▲ green = best in this row. Tap a row name to sort columns by it; tap again to flip. The distance row uses your exposure settings (change them on any light's page).</p>`;

  $('#diff').onchange = (e) => { CMPSORT.diff = e.target.checked; renderCompare(view); };
  view.querySelectorAll('[data-sort]').forEach((b) => {
    b.onclick = () => {
      const r = ROWS.find((x) => x.k === b.dataset.sort);
      if (CMPSORT.k === r.k) CMPSORT.dir *= -1; else { CMPSORT.k = r.k; CMPSORT.dir = r.best === 'min' ? 1 : -1; }
      renderCompare(view);
    };
  });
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

function pkgText(p, n) {
  const T = pkgTotals(p.items);
  const head = p.id ? fullTitle(p) : p.name;
  const lines = [`LIGHT PACKAGE${head ? ` — ${head}` : ''}${n ? ` (v${n})` : ''}`, ''];
  p.items.forEach((it) => {
    const l = byId[it.id]; if (!l) return;
    lines.push(`${it.qty}× ${l.brand} ${nameTxt(l)}${l.subtitle ? ` (${l.subtitle})` : ''} — ${it.batt && l.battery ? 'battery' : `AC ${fmtW(drawW(l))} ea`}`);
    const acc = (it.acc || []).map((id) => accById[id]?.name).filter(Boolean);
    if (acc.length) lines.push(`   + ${acc.join(', ')}`);
    if (it.note) lines.push(`   Note: ${it.note}`);
  });
  lines.push('', `${T.fixtures} fixtures · ${fmtW(T.acW)} on AC (${T.amps.toFixed(1)} A @ 120V)`);
  if (T.circuits || T.bigUnits) lines.push(`Circuits: ${T.circuits}× 20A household${T.bigUnits ? ` + ${T.bigUnits} feed(s) >20A (${T.big.join(', ')})` : ''}`);
  if (T.acW) lines.push(`Suggested generator: ≥ ${T.gennyKW.toFixed(1)} kW (25% headroom)`);
  if (T.batt) lines.push(`${T.batt} fixture(s) on battery`);
  lines.push(`Weight (heads + boxes): ${Math.round(T.kg * KG_LB)} lb / ${Math.round(T.kg)} kg${T.unknownKg ? ' + items without published weight' : ''}`);
  if (p.notes) lines.push('', p.notes);
  return lines.join('\n');
}

const b64u = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));
function encodePkg(p, n) {
  const j = projOf(p) ? projTitle(projById(projOf(p))) : '';
  return b64u(JSON.stringify({ n: p.name, o: p.notes, ...(j ? { j } : {}), ...(n ? { v: n } : {}), i: p.items.map((it) => [it.id, it.qty, it.batt ? 1 : 0, it.acc || [], it.note || '']) }));
}
function decodePkg(s) {
  const o = JSON.parse(unb64u(s));
  return { name: o.n || '', notes: o.o || '', project: o.j || '', v: o.v || 0, items: (o.i || []).filter((x) => byId[x[0]]).map(([id, qty, b, acc, note]) => ({ id, qty: Math.max(1, qty | 0), batt: !!b, acc: (acc || []).filter((a) => accById[a]), note: note || '' })) };
}
const shareUrl = (p, n) => `${location.origin}${location.pathname}#/pkg/${encodePkg(p, n)}`;

function totalsHtml(p) {
  const T = pkgTotals(p.items);
  const warns = [];
  if (T.bigUnits) warns.push(`<div class="warn">${T.big.map(esc).join(', ')} draw${T.big.length === 1 ? 's' : ''} more than a 20A house circuit can carry — plan 208/240V or a 30A+ feed from distro or a generator.</div>`);
  if (T.circuits > 2) warns.push(`<div class="info">${T.circuits} separate 20A circuits needed. Most houses have only 2–3 free circuits per room — map the panel on the scout or plan a tie-in / generator.</div>`);
  return `<div class="totals">
    <div class="stat"><b>${T.fixtures}</b><span>fixtures${T.batt ? ` · ${T.batt} on battery` : ''}</span></div>
    <div class="stat"><b>${fmtW(T.acW)}</b><span>${T.amps.toFixed(1)} A @ 120V</span></div>
    <div class="stat"><b>${T.circuits}${T.bigUnits ? `+${T.bigUnits}` : ''}</b><span>20A circuits${T.bigUnits ? ' + big feeds' : ''}</span></div>
    <div class="stat"><b>${fmtKg(T.kg, 0)}</b><span>heads + boxes${T.unknownKg ? ' (some unknown)' : ''}</span></div>
  </div>
  ${T.acW ? `<div class="info" style="margin-bottom:8px">Suggested generator: <b>≥ ${T.gennyKW.toFixed(1)} kW</b> (25% headroom).</div>` : ''}
  <div class="warns">${warns.join('')}</div>`;
}

function pkgItemHtml(it, idx, editable) {
  const l = byId[it.id];
  const accs = compatAccs(l);
  const chosen = (it.acc || []).map((a) => accById[a]).filter(Boolean);
  const powerStr = it.batt && l.battery ? 'Battery' : `${fmtW(drawW(l))} · ${ampsOf(l).toFixed(1)} A each`;
  if (!editable) {
    return `<div class="pitem"><a class="pi" href="#/light/${l.id}"><img src="${esc(imgOf(l.id))}" alt=""></a><div>
      <div class="nm">${it.qty}× ${esc(l.model)}${lenTag(l)}</div><div class="meta">${esc(l.brand)} · ${powerStr}</div>
      ${chosen.length ? `<div class="meta">+ ${chosen.map((a) => esc(a.name)).join(', ')}</div>` : ''}
      ${it.note ? `<div class="meta">Note: ${esc(it.note)}</div>` : ''}</div></div>`;
  }
  return `<div class="pitem" data-idx="${idx}">
    <a class="pi" href="#/light/${l.id}"><img src="${esc(imgOf(l.id))}" alt=""></a>
    <div>
      <div class="top"><div><a class="nm" href="#/light/${l.id}">${esc(l.model)}</a>${lenTag(l)}<div class="meta">${esc(l.brand)} · ${esc(TIERS[l.tier].label)} · ${powerStr}</div></div>
        <button class="xbtn" data-pact="rm" aria-label="Remove">×</button></div>
      <div class="row2">
        <span class="stepper"><button data-pact="dec" aria-label="Fewer">−</button><span>${it.qty}</span><button data-pact="inc" aria-label="More">+</button></span>
        ${l.battery ? `<span class="seg"><button data-pact="ac" class="${it.batt ? '' : 'on'}">AC</button><button data-pact="batt" class="${it.batt ? 'on' : ''}">Battery</button></span>` : ''}
      </div>
      <input class="pnote" data-pact="note" placeholder="Note (e.g. key through 8×8 at window)" value="${esc(it.note || '')}">
    </div>
    ${chosen.length ? `<div class="chosen">+ ${chosen.map((a) => esc(a.name)).join(', ')}</div>` : ''}
    ${accs.length ? `<details><summary>${chosen.length ? 'Change' : 'Add'} modifiers & accessories (${accs.length} fit)</summary><div class="accsel">
      ${accs.map((a) => `<label class="accopt"><input type="checkbox" data-pact="acc" value="${a.id}"${(it.acc || []).includes(a.id) ? ' checked' : ''}>
        <img loading="lazy" src="${esc(imgOf(a.id))}" alt=""><span>${esc(a.name)}<span class="ty">${esc(a.type)}</span></span></label>`).join('')}
    </div></details>` : ''}
  </div>`;
}

// Tap a package or project name on the Packages / project screens to rename it in place.
function startRename(el) {
  if (el.querySelector('input')) return;
  const obj = el.dataset.ren === 'pkg' ? pkgById(el.dataset.id) : projById(el.dataset.id); if (!obj) return;
  const label = el.querySelector('span');
  const inp = document.createElement('input');
  inp.className = 'reninput'; inp.value = obj.name || ''; inp.enterKeyHint = 'done';
  inp.placeholder = el.dataset.ren === 'pkg' ? 'Untitled package' : 'Untitled project';
  inp.setAttribute('aria-label', el.dataset.ren === 'pkg' ? 'Package name' : 'Project name');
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
  const T = pkgTotals(p.items), lv = lastVer(p), sent = p.shares[p.shares.length - 1];
  const verLine = lv ? `v${isDirty(p) ? `${lv.n} + edits` : lv.n}${sent ? ` · sent ${shortDate(sent.at)}` : ' · not sent'}` : 'v1 · not sent';
  return `<div class="pkcard" data-pid="${p.id}">
    <a class="pkmain" href="#/package/${p.id}">
      <span class="pkthumbs">${p.items.length ? p.items.slice(0, 4).map((it) => `<img loading="lazy" src="${esc(imgOf(it.id))}" alt="">`).join('') : '<i>empty</i>'}</span>
      <span class="pkinfo"><b class="rename" data-ren="pkg" data-id="${p.id}" title="Rename"><span>${esc(pkgTitle(p))}</span></b><small>${pkgFixtures(p)} fixture${pkgFixtures(p) === 1 ? '' : 's'}${T.acW ? ` · ${fmtW(T.acW)}` : ''}</small><small class="pkver">${esc(verLine)}</small><small class="faint">Edited ${shortDate(p.updated)}</small></span>
    </a>
    <div class="pkacts"><button type="button" data-pk="dup">Duplicate</button><button type="button" data-pk="del" class="danger">Delete</button></div>
  </div>`;
}
// Duplicate / Delete buttons on package cards (Packages and project screens).
function wirePkCards(view, redraw) {
  view.onclick = async (e) => {
    const ren = e.target.closest('.rename');
    if (ren) { e.preventDefault(); startRename(ren); return; }
    const b = e.target.closest('[data-pk]'); if (!b) return;
    const p = pkgById(b.closest('.pkcard').dataset.pid); if (!p) return;
    if (b.dataset.pk === 'dup') { const c = createPkg(`${pkgTitle(p)} (copy)`, p, projOf(p)); toast(`Duplicated as ${pkgTitle(c)}`); redraw(); }
    else if (b.dataset.pk === 'del' && await confirmDelPkg(p)) { deletePkg(p); redraw(); }
  };
}

function renderPackages(view) {
  const projs = projectsByRecent(), loose = pkgsIn('');
  const projHtml = (j) => {
    const ps = pkgsIn(j.id);
    return `<section class="projsec">
      <div class="projhd"><div class="projname"><a class="projlink" href="#/project/${j.id}"><b class="rename" data-ren="proj" data-id="${j.id}" title="Rename"><span>${esc(projTitle(j))}</span></b><i class="projgo" aria-label="Open project">›</i></a>
        <span class="projmeta"><button class="addpk" data-jadd="${j.id}">+ Package</button><a href="#/project/${j.id}"><small>${ps.length} package${ps.length === 1 ? '' : 's'} · edited ${shortDate(projActivity(j))}</small></a></span></div></div>
      ${ps.length ? `<div class="pkcards">${ps.map(pkCardHtml).join('')}</div>` : '<p class="hint" style="margin:0 2px">No packages yet — add Main unit, 2nd unit, a stage or a location.</p>'}
    </section>`;
  };
  view.innerHTML = `
    <div class="pkhead"><h1>Projects</h1><div class="pkheadbtns"><button class="btn small ghost" id="jnew">+ Project</button></div></div>
    ${projs.length || loose.length ? `${projs.map(projHtml).join('')}
      ${loose.length ? `<section class="projsec"><div class="projhd"><div class="projname"><b class="noproj">No project</b>
        <span class="projmeta"><button class="addpk" data-jadd="">+ Package</button><small>${loose.length} package${loose.length === 1 ? '' : 's'}</small></span></div></div>
        <div class="pkcards">${loose.map(pkCardHtml).join('')}</div></section>` : ''}`
    : `<div class="empty">No packages yet.<br>Start a project (e.g. a commercial), then add<br>a package for each unit, stage or location.<br><br><button class="btn" id="jnew2">+ New project</button><br><br><a class="linkbtn" href="#/">or browse lights first</a></div>`}`;
  const newProj = async () => {
    const name = await askText({ title: 'New project', placeholder: 'e.g. Taco Bell commercial', ok: 'Create' });
    if (name) { const j = createProject(name); location.hash = `#/project/${j.id}`; }
  };
  $('#jnew').onclick = newProj;
  const j2 = $('#jnew2'); if (j2) j2.onclick = newProj;
  const newPkgIn = async (pid) => {
    const name = await askText({ title: pid ? `New package in ${projTitle(projById(pid))}` : 'New package', placeholder: 'e.g. Main unit, 2nd unit, Stage 5', ok: 'Create' });
    if (name === null) return;
    const p = createPkg(name, null, pid); location.hash = `#/package/${p.id}`;
  };
  wirePkCards(view, () => renderPackages(view));
  const cards = view.onclick;
  view.onclick = (e) => { const a = e.target.closest('[data-jadd]'); if (a) { e.preventDefault(); newPkgIn(a.dataset.jadd); return; } cards(e); };
}

function renderProject(view, { id }) {
  const J = projById(id), ps = pkgsIn(id);
  view.innerHTML = `
    ${backBtn()}
    <div class="projtag">Project</div>
    <input class="pkgname" id="jname" placeholder="Project name (e.g. Taco Bell commercial)" value="${esc(J.name)}">
    <textarea class="pnote jnotes" id="jnotes" placeholder="Project notes: shoot dates, gaffer, rental house…">${esc(J.notes || '')}</textarea>
    <div class="pkhead sub"><h2>Packages</h2><button class="btn small" id="jpadd">+ Package</button></div>
    ${ps.length ? `<div class="pkcards">${ps.map(pkCardHtml).join('')}</div>` : '<div class="empty" style="padding:24px 16px">No packages in this project yet.<br>Add one for each unit, stage or location.</div>'}
    <div class="pkfoot"><button class="linkbtn" id="jdel" style="color:var(--warn)">Delete project…</button></div>`;
  const touch = () => { J.updated = Date.now(); savePkgs(); };
  $('#jname').oninput = (e) => { J.name = e.target.value; touch(); };
  $('#jnotes').oninput = (e) => { J.notes = e.target.value; touch(); };
  setLastProj(id);
  $('#jpadd').onclick = async () => {
    const name = await askText({ title: `New package in ${projTitle(J)}`, placeholder: 'e.g. Main unit, 2nd unit, Stage 5', ok: 'Create' });
    if (name === null) return;
    const p = createPkg(name, null, id); location.hash = `#/package/${p.id}`;
  };
  $('#jdel').onclick = async () => {
    const n = ps.length;
    const k = await chooseSheet(`Delete “${projTitle(J)}”?`, n ? [
      { k: 'keep', icon: '📦', label: 'Delete project, keep packages', sub: `Its ${n} package${n === 1 ? '' : 's'} move to “No project”.` },
      { k: 'all', icon: '🗑', label: `Delete project and its ${n} package${n === 1 ? '' : 's'}`, sub: 'Including their version history. Can’t be undone.', danger: true },
    ] : [{ k: 'keep', icon: '🗑', label: 'Delete project', sub: 'It has no packages.', danger: true }]);
    if (!k) return;
    deleteProject(J, k === 'all'); toast('Project deleted'); location.replace('#/package');
  };
  wirePkCards(view, () => renderProject(view, { id }));
}

function versionsHtml(P) {
  const vs = P.versions, lv = lastVer(P), dirty = isDirty(P);
  if (!vs.length && !P.items.length) return '';
  const cmp = dirty && lv ? `${lv.n}/now` : vs.length >= 2 ? `${vs[vs.length - 2].n}/${lv.n}` : '';
  const shares = P.shares.map((s, i) => ({ ...s, i })).reverse();
  return `<div class="section vsec">
    <div class="vhead"><h2>Versions</h2><span>
      <button class="btn small ghost" id="vsave">Save version</button>
      ${cmp ? `<a class="btn small ghost" href="#/package/${P.id}/compare/${cmp}">Compare</a>` : ''}</span></div>
    <div class="vstrip" id="vstrip">${vs.map((v) => { const sn = sentOf(P, v.n).length; return `<a class="vchip${sn ? ' sent' : ''}" href="#/package/${P.id}/v/${v.n}"><b>v${v.n}</b><small>${shortDate(v.at)}</small>${v.label ? `<small class="vl">${esc(v.label)}</small>` : ''}${sn ? `<i>sent${sn > 1 ? ` ×${sn}` : ''}</i>` : ''}</a>`; }).join('')}
      ${dirty ? `<span class="vchip cur"><b>Current</b><small>${lv ? `edited since v${lv.n}` : 'v1 draft'}</small></span>` : ''}</div>
    ${shares.length ? `<div class="sentlog"><h3>Sent</h3>${shares.map((s) => `<div class="sentrow"><span><a href="#/package/${P.id}/v/${s.v}"><b>v${s.v}</b></a> · ${esc(s.how)} · ${fmtWhen(s.at)}</span><button class="linkbtn" data-sto="${s.i}">${s.to ? `to ${esc(s.to)}` : '+ who'}</button></div>`).join('')}</div>`
      : '<p class="hint">Sharing saves the list as a version and logs when it was sent, so you can look back and compare.</p>'}
  </div>`;
}

function renderPackage(view, { id }) {
  const PKG = pkgById(id);
  if (activePkg() !== PKG) setActivePkg(PKG);
  const savePkg = () => touchPkg(PKG);
  view.onclick = null;
  view.innerHTML = `
    ${backBtn()}
    <label class="projpick"><span>Project</span><select id="pproj">${projOptions(projOf(PKG))}</select></label>
    <input class="pkgname" id="pname" placeholder="Package name (e.g. Main unit, 2nd unit, Stage 5)" value="${esc(PKG.name)}">
    ${PKG.items.length ? '' : `<div class="empty">Your package is empty.<br>Tap <b>+ Package</b> on any light while you scout.<br><br><a class="btn" href="#/">Browse lights</a></div>`}
    <div id="ptotals">${PKG.items.length ? totalsHtml(PKG) : ''}</div>
    <div id="pitems">${PKG.items.map((it, i) => pkgItemHtml(it, i, true)).join('')}</div>
    ${PKG.items.length ? `
      <div class="section"><h2>Notes for the gaffer</h2><textarea class="pnote" id="pnotes" placeholder="Location power, access, call times…">${esc(PKG.notes)}</textarea></div>
      <div class="sharebar">
        <button class="btn" id="pshare"><svg viewBox="0 0 24 24" aria-hidden="true" class="ico"><path d="M12 3v12M7 8l5-5 5 5M5 13v7h14v-7"/></svg>Share package</button>
      </div>
      <p class="hint">Send it as a PDF, a link that opens in Light Scout, or plain text.</p>
` : ''}
    <div id="pvers">${versionsHtml(PKG)}</div>
    <div class="pkfoot"><button class="linkbtn" id="pdup">Duplicate package</button><button class="linkbtn" id="pdel" style="color:var(--warn)">Delete package</button></div>`;

  const refreshTotals = () => { const t = $('#ptotals'); if (t) t.innerHTML = PKG.items.length ? totalsHtml(PKG) : ''; };
  // Typing doesn't redraw the page, but the "Current / edited since" chip should follow along.
  const refreshVers = () => { const v = $('#pvers'); if (v) { v.innerHTML = versionsHtml(PKG); wireVers(); } };
  $('#pname').oninput = (e) => { PKG.name = e.target.value; savePkg(); };
  const notes = $('#pnotes'); if (notes) notes.oninput = (e) => { PKG.notes = e.target.value; savePkg(); refreshVers(); };
  wireProjSelect($('#pproj'), (pid) => { PKG.project = pid; savePkg(); });

  $('#pitems').onclick = (e) => {
    const b = e.target.closest('[data-pact]'); if (!b) return;
    const idx = +b.closest('.pitem').dataset.idx; const it = PKG.items[idx];
    const act = b.dataset.pact;
    if (act === 'inc') it.qty++;
    else if (act === 'dec') { if (it.qty > 1) it.qty--; else { PKG.items.splice(idx, 1); } }
    else if (act === 'rm') PKG.items.splice(idx, 1);
    else if (act === 'ac') it.batt = false;
    else if (act === 'batt') it.batt = true;
    else return;
    savePkg(); renderPackage(view, { id });
  };
  $('#pitems').onchange = (e) => {
    const t = e.target; if (t.dataset.pact !== 'acc') return;
    const pi = t.closest('.pitem'); const it = PKG.items[+pi.dataset.idx];
    it.acc = [...pi.querySelectorAll('input[data-pact="acc"]:checked')].map((x) => x.value);
    savePkg(); refreshVers();
    const chosen = it.acc.map((a) => accById[a].name);
    let c = pi.querySelector('.chosen');
    if (chosen.length) { if (!c) { c = document.createElement('div'); c.className = 'chosen'; pi.insertBefore(c, pi.querySelector('details')); } c.textContent = '+ ' + chosen.join(', '); }
    else if (c) c.remove();
  };
  $('#pitems').oninput = (e) => {
    const t = e.target; if (t.dataset.pact !== 'note') return;
    PKG.items[+t.closest('.pitem').dataset.idx].note = t.value; savePkg(); refreshVers();
  };
  refreshTotals();

  function wireVers() {
    const strip = $('#vstrip'); if (strip) strip.scrollLeft = strip.scrollWidth; // newest in view
    const vs = $('#vsave');
    if (vs) vs.onclick = async () => {
      if (!isDirty(PKG)) { toast(`No changes since v${lastVer(PKG).n}`); return; }
      const label = await askText({ title: `Save as version ${nextVerN(PKG)}`, placeholder: 'Label (optional), e.g. after tech scout', ok: 'Save' });
      if (label === null) return;
      saveVersion(PKG, label); toast(`Saved version ${lastVer(PKG).n}`); refreshVers();
    };
    const log = $('#pvers .sentlog');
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
  $('#pdup').onclick = () => { const c = createPkg(`${pkgTitle(PKG)} (copy)`, PKG, projOf(PKG)); toast('Duplicated — now editing the copy'); location.hash = `#/package/${c.id}`; };
  $('#pdel').onclick = async () => { if (await confirmDelPkg(PKG)) { deletePkg(PKG); location.replace(projOf(PKG) ? `#/project/${projOf(PKG)}` : '#/package'); } };
}

// One saved version, read-only. Swipe or use ‹ › to thumb through versions.
function renderVersion(view, { id, n }) {
  const P = pkgById(id), vs = P.versions, i = vs.findIndex((v) => v.n === n), V = vs[i];
  const prev = vs[i - 1], next = vs[i + 1];
  const items = V.items.filter((it) => byId[it.id]);
  const sent = sentOf(P, n);
  const same = !isDirty(P) && lastVer(P).n === n;
  view.onclick = null;
  view.innerHTML = `
    ${backBtn()}
    <div class="vnav">
      <button data-vgo="${prev ? prev.n : ''}" aria-label="Previous version"${prev ? '' : ' disabled'}>‹</button>
      <div class="vtitle"><b>Version ${n} <span class="faint">of ${lastVer(P).n}</span></b><small>${fmtWhen(V.at)}${V.label ? ` · ${esc(V.label)}` : ''}</small></div>
      <button data-vgo="${next ? next.n : ''}" aria-label="Next version"${next ? '' : ' disabled'}>›</button>
    </div>
    <h1 class="vpk">${esc(fullTitle(P))}</h1>
    ${sent.length ? `<div class="vsent">${sent.map((s) => `✓ Sent · ${esc(s.how)} · ${fmtWhen(s.at)}${s.to ? ` · to ${esc(s.to)}` : ''}`).join('<br>')}</div>` : '<div class="vsent no">Not sent</div>'}
    ${same ? '<div class="info" style="margin-bottom:10px">Same as the current list.</div>' : ''}
    ${items.length ? totalsHtml({ items }) : ''}
    ${items.map((it, k) => pkgItemHtml(it, k, false)).join('') || '<div class="empty">This version was empty.</div>'}
    ${V.notes ? `<div class="section"><h2>Notes</h2><div class="box"><div class="note" style="white-space:pre-wrap">${esc(V.notes)}</div></div></div>` : ''}
    <div class="vacts">
      ${prev ? `<a class="btn ghost" href="#/package/${id}/compare/${prev.n}/${n}">Changes from v${prev.n}</a>` : ''}
      ${same ? '' : `<a class="btn ghost" href="#/package/${id}/compare/${n}/now">Compare with current</a>`}
      ${same ? '' : '<button class="btn ghost" id="vrestore">Make this the current list</button>'}
    </div>`;
  const go = (m) => { if (m) location.replace(`#/package/${id}/v/${m}`); };
  view.querySelectorAll('[data-vgo]').forEach((b) => { b.onclick = () => go(b.dataset.vgo); });
  let sx = null, sy = 0;
  view.ontouchstart = (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; };
  view.ontouchend = (e) => {
    if (sx === null) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
    if (Math.abs(dx) > 70 && Math.abs(dy) < 50) go(dx < 0 ? next?.n : prev?.n);
  };
  const r = $('#vrestore');
  if (r) r.onclick = async () => {
    if (!await askConfirm({ title: `Restore version ${n}?`, body: `This replaces the current list with version ${n}. ${isDirty(P) ? 'Your unsaved edits are kept as a new version first.' : 'Every version stays in the history.'}`, ok: 'Restore' })) return;
    if (isDirty(P)) saveVersion(P, `Before restoring v${n}`);
    P.items = clone(V.items).filter((it) => byId[it.id]); P.notes = V.notes || '';
    touchPkg(P); toast(`v${n} is now the current list`);
    NAV.pop(); location.replace(`#/package/${id}`);
  };
}
// Leaving the version screen: drop its swipe handlers.
window.addEventListener('hashchange', () => { const v = $('#view'); if (currentRoute().name !== 'version') { v.ontouchstart = null; v.ontouchend = null; } });

// What changed between two versions of a package ('now' = current list).
function diffItems(A, B) {
  const ma = new Map(A.filter((it) => byId[it.id]).map((it) => [it.id, it]));
  const mb = new Map(B.filter((it) => byId[it.id]).map((it) => [it.id, it]));
  return [...new Set([...ma.keys(), ...mb.keys()])].map((id) => {
    const a = ma.get(id), b = mb.get(id);
    if (!a) return { kind: 'add', id, b };
    if (!b) return { kind: 'rm', id, a };
    const ch = [];
    if (a.qty !== b.qty) ch.push(`Quantity ${a.qty} → ${b.qty}`);
    const aa = new Set(a.acc || []), bb = new Set(b.acc || []);
    const accAdd = [...bb].filter((x) => !aa.has(x)).map((x) => accById[x]?.name).filter(Boolean);
    const accRm = [...aa].filter((x) => !bb.has(x)).map((x) => accById[x]?.name).filter(Boolean);
    if (accAdd.length) ch.push(`Added ${accAdd.join(', ')}`);
    if (accRm.length) ch.push(`Dropped ${accRm.join(', ')}`);
    if (!!a.batt !== !!b.batt) ch.push(b.batt ? 'Now on battery' : 'Now on AC');
    if ((a.note || '') !== (b.note || '')) ch.push(b.note ? `Note: “${b.note}”` : 'Note removed');
    return { kind: ch.length ? 'chg' : 'same', id, a, b, ch };
  });
}
function renderVdiff(view, { id, a, b }) {
  const P = pkgById(id), vs = P.versions;
  const ok = (x) => x === 'now' || vs.some((v) => v.n === +x);
  if (!ok(a)) a = vs.length ? String(vs[Math.max(0, vs.length - (isDirty(P) ? 1 : 2))].n) : 'now';
  if (!ok(b)) b = 'now';
  const A = verOf(P, a === 'now' ? 'now' : +a), B = verOf(P, b === 'now' ? 'now' : +b);
  const name = (v) => (v.n === 'now' ? 'Current' : `v${v.n}`);
  const opts = (sel) => `${vs.map((v) => `<option value="${v.n}"${String(v.n) === sel ? ' selected' : ''}>v${v.n} · ${shortDate(v.at)}${sentOf(P, v.n).length ? ' · sent' : ''}${v.label ? ` · ${esc(v.label)}` : ''}</option>`).join('')}<option value="now"${sel === 'now' ? ' selected' : ''}>Current${isDirty(P) ? '' : ` (same as v${lastVer(P)?.n})`}</option>`;
  const D = diffItems(A.items, B.items);
  const cnt = (k) => D.filter((d) => d.kind === k).length;
  const TA = pkgTotals(A.items.filter((it) => byId[it.id])), TB = pkgTotals(B.items.filter((it) => byId[it.id]));
  const delta = (x, y, f) => (x === y ? `<b>${f(y)}</b>` : `<b><span class="faint">${f(x)} →</span> <span class="${y > x ? 'up' : 'down'}">${f(y)}</span></b>`);
  const row = (d) => {
    const l = byId[d.id], it = d.b || d.a;
    const tag = { add: 'Added', rm: 'Dropped', chg: 'Changed', same: '' }[d.kind];
    const qty = d.kind === 'chg' && d.a.qty !== d.b.qty ? `${d.a.qty}→${d.b.qty}` : it.qty;
    return `<a class="drow ${d.kind}" href="#/light/${l.id}"><img src="${esc(imgOf(l.id))}" alt=""><span>
      ${tag ? `<span class="tag">${tag}</span>` : ''}<span class="nm">${qty}× ${esc(l.model)}</span><span class="meta">${esc(l.brand)}</span>
      ${d.ch ? d.ch.map((c) => `<span class="meta chg">${esc(c)}</span>`).join('') : ''}</span></a>`;
  };
  const changed = D.filter((d) => d.kind !== 'same'), same = D.filter((d) => d.kind === 'same');
  const order = { rm: 0, add: 1, chg: 2 };
  const notesChanged = (A.notes || '') !== (B.notes || '');
  view.onclick = null;
  view.innerHTML = `
    ${backBtn()}
    <h1 class="vpk">Compare versions</h1>
    <div class="muted" style="margin-bottom:6px">${esc(fullTitle(P))}</div>
    <div class="vpick"><select id="va" aria-label="From">${opts(a)}</select><button class="btn small ghost" id="vswap" aria-label="Swap">⇄</button><select id="vb" aria-label="To">${opts(b)}</select></div>
    <div class="dsum">${changed.length || notesChanged ? `${cnt('rm') ? `<span class="rm">${cnt('rm')} dropped</span>` : ''}${cnt('add') ? `<span class="add">${cnt('add')} added</span>` : ''}${cnt('chg') ? `<span class="chg">${cnt('chg')} changed</span>` : ''}${notesChanged ? '<span class="chg">notes changed</span>' : ''}` : '<span>No differences</span>'}</div>
    <div class="dtot">
      <div>${delta(TA.fixtures, TB.fixtures, String)}<small>fixtures</small></div>
      <div>${delta(TA.acW, TB.acW, fmtW)}<small>on AC</small></div>
      <div>${delta(Math.round(TA.kg), Math.round(TB.kg), (k) => fmtKg(k, 0))}<small>weight</small></div>
    </div>
    <div class="faint dhint">From <b>${name(A)}</b> to <b>${name(B)}</b></div>
    ${changed.sort((x, y) => order[x.kind] - order[y.kind]).map(row).join('')}
    ${notesChanged ? `<div class="drow chg notes"><span><span class="tag">Notes changed</span>${A.notes ? `<span class="meta">Before: ${esc(A.notes)}</span>` : ''}<span class="meta chg">${B.notes ? `Now: ${esc(B.notes)}` : 'Notes removed'}</span></span></div>` : ''}
    ${same.length ? `<details class="dsame"><summary>${same.length} unchanged</summary>${same.map(row).join('')}</details>` : ''}`;
  const go = () => location.replace(`#/package/${id}/compare/${$('#va').value}/${$('#vb').value}`);
  $('#va').onchange = go; $('#vb').onchange = go;
  $('#vswap').onclick = () => location.replace(`#/package/${id}/compare/${b}/${a}`);
}

/* ---------- account + sync ---------- */
// Packages are saved on the device first (works offline on a scout); when signed in they also sync
// to the account. Each package carries an edit time; the newer copy wins.
// Projects and packages sync the same way: newest edit wins, deletions travel as "deleted" rows.
const SYNC_KINDS = [
  { table: 'projects', list: () => PKGS.projects, gone: 'goneProj',
    from: (r) => ({ id: r.id, name: r.name, notes: r.notes || '', created: r.created, updated: r.updated }),
    to: (l) => ({ id: l.id, name: l.name || '', notes: l.notes || '', created: l.created || l.updated, updated: l.updated }),
    blank: { name: '', notes: '' } },
  { table: 'packages', list: () => PKGS.list, gone: 'gone',
    from: (r) => ({ id: r.id, name: r.name, notes: r.notes || '', project: r.project || '', items: (r.items || []).filter((it) => byId[it.id]), versions: r.versions || [], shares: r.shares || [], created: r.created, updated: r.updated }),
    to: (l) => ({ id: l.id, name: l.name || '', notes: l.notes || '', project: l.project || '', items: l.items, versions: l.versions || [], shares: l.shares || [], created: l.created || l.updated, updated: l.updated }),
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
      for (const K of SYNC_KINDS) changed = (await syncKind(K)) || changed; // projects first, then their packages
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
  if (['pkgedit', 'version', 'vdiff'].includes(r.name) && !pkgById(r.id)) { location.replace('#/package'); return; }
  if (r.name === 'project' && !projById(r.id)) { location.replace('#/package'); return; }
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
function renderAccount(view) {
  const u = window.Cloud && Cloud.user();
  if (!window.Cloud || !Cloud.enabled) {
    view.innerHTML = `${backBtn()}<h1 class="acct-h">Account</h1>
      <div class="box"><div class="note">Accounts aren't switched on yet. Packages are saved on this device.</div></div>`;
    return;
  }
  if (u) {
    view.innerHTML = `${backBtn()}<h1 class="acct-h">Account</h1>
      <div class="box acctbox">
        <div class="acctrow"><span class="faint">Signed in as</span><b>${esc(u.email || 'your account')}</b></div>
        <div class="acctrow"><span class="faint">Packages</span><b>${PKGS.projects.length} project${PKGS.projects.length === 1 ? '' : 's'} · ${PKGS.list.length} package${PKGS.list.length === 1 ? '' : 's'} · backed up</b></div>
        <div class="acctrow"><span class="faint">Sync</span><span id="syncline" class="syncline ${SYNC.state}">${esc(syncLine())}</span></div>
      </div>
      <div class="acctbtns">
        <button class="btn ghost" id="async">Sync now</button>
        <button class="btn ghost" id="aout">Sign out</button>
      </div>
      <div class="pkfoot"><button class="linkbtn" id="adel" style="color:var(--warn)">Delete account…</button></div>`;
    $('#async').onclick = () => syncNow();
    $('#aout').onclick = async () => {
      if (!await askConfirm({ title: 'Sign out?', body: 'Your packages stay in your account and come back when you sign in again. They\'ll be removed from this device.', ok: 'Sign out' })) return;
      await syncNow();
      if (SYNC.state !== 'ok' && !await askConfirm({ title: 'Sign out anyway?', body: 'Some changes haven\'t synced yet (no connection). Signing out loses them on this device.', ok: 'Sign out', danger: true })) return;
      await Cloud.signOut();
      PKGS.list = []; PKGS.gone = []; PKGS.projects = []; PKGS.goneProj = []; savePkgs(true); localStorage.removeItem('ls.syncedAt'); SYNC.at = 0; SYNC.state = 'idle';
      toast('Signed out'); render();
    };
    $('#adel').onclick = async () => {
      if (!await askConfirm({ title: 'Delete your account?', body: 'This permanently deletes your account and every package saved to it, on all devices. It can\'t be undone.', ok: 'Continue', danger: true })) return;
      if (await askText({ title: 'Type DELETE to confirm', placeholder: 'DELETE', ok: 'Delete account' }) !== 'DELETE') return;
      try {
        await Cloud.deleteAccount();
        PKGS.list = []; PKGS.gone = []; PKGS.projects = []; PKGS.goneProj = []; savePkgs(true); localStorage.removeItem('ls.syncedAt'); SYNC.at = 0; SYNC.state = 'idle';
        toast('Account deleted'); render();
      } catch (e) { toast(`Couldn't delete the account: ${e.message}`); }
    };
    return;
  }
  const local = PKGS.list.length;
  view.innerHTML = `${backBtn()}<h1 class="acct-h">Sign in</h1>
    <p class="muted acct-p">Back up your packages and use them on all your devices. Optional — Light Scout works without an account.${local ? ` The ${local} package${local === 1 ? '' : 's'} on this device will be added to your account.` : ''}</p>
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
    ${AUTH.msg ? `<p class="acct-msg">${esc(AUTH.msg)}</p>` : ''}`;
  const redraw = () => renderAccount(view);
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
      try { await Cloud.verifyCode(AUTH.email, code); AUTH.step = 'email'; AUTH.msg = ''; toast('Signed in'); syncNow(); }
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
const pdfName = (p, n) => `${(fullTitle(p) || 'Light package').replace(/ · /g, ' - ').replace(/[\\/:*?"<>|]+/g, '-').trim()}${n ? ` v${n}` : ''}.pdf`;

function pkgPdfDoc(p, n) {
  const T = pkgTotals(p.items);
  const alerts = [];
  if (T.acW) alerts.push({ kind: 'info', text: `Suggested generator: ≥ ${T.gennyKW.toFixed(1)} kW (25% headroom).` });
  if (T.bigUnits) alerts.push({ kind: 'warn', text: `${T.big.join(', ')} draw${T.big.length === 1 ? 's' : ''} more than a 20A house circuit can carry — plan 208/240V or a 30A+ feed from distro or a generator.` });
  if (T.circuits > 2) alerts.push({ kind: 'info', text: `${T.circuits} separate 20A circuits needed. Most houses have only 2–3 free circuits per room — map the panel on the scout or plan a tie-in / generator.` });
  const date = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  return {
    title: fullTitle(p) || 'Light package',
    subtitle: `${n ? `Version ${n} · ` : ''}Prepared ${date}`,
    stats: [
      [String(T.fixtures), `fixtures${T.batt ? ` · ${T.batt} on battery` : ''}`],
      [fmtW(T.acW), `${T.amps.toFixed(1)} A @ 120V`],
      [`${T.circuits}${T.bigUnits ? `+${T.bigUnits}` : ''}`, `20A circuits${T.bigUnits ? ' + big feeds' : ''}`],
      [fmtKg(T.kg, 0), `heads + boxes${T.unknownKg ? ' (some unknown)' : ''}`],
    ],
    alerts,
    items: p.items.map((it) => {
      const l = byId[it.id];
      const acc = (it.acc || []).map((a) => accById[a]?.name).filter(Boolean);
      const power = it.batt && l.battery ? 'on battery' : `${fmtW(drawW(l))} · ${ampsOf(l).toFixed(1)} A each`;
      return {
        img: imgOf(l.id),
        title: `${it.qty}× ${l.brand} ${nameTxt(l)}${l.subtitle ? ` (${l.subtitle})` : ''}`,
        meta: [`${TIERS[l.tier].label} · ${colorName(l)} ${cctStr(l)} · ${power}`],
        lines: [...(acc.length ? [`+ ${acc.join(', ')}`] : []), ...(it.note ? [`Note: ${it.note}`] : [])],
      };
    }),
    notes: p.notes,
    link: shareUrl(p, n),
  };
}

function openShareSheet(p) {
  // What gets sent is the next version (or the latest one, if nothing changed since). It's saved and logged
  // once the share goes through; who it went to can't be read from the share sheet, so that's optional to add.
  const n = nextVerN(p), lv = lastVer(p), title = fullTitle(p);
  const url = shareUrl(p, n), text = pkgText(p, n), name = pdfName(p, n);
  // Build the PDF as soon as the sheet opens, so tapping "PDF" can hand it to the share sheet immediately
  // (iOS only allows sharing while the tap is still "fresh").
  let pdfFile = null;
  const pdfReady = PkgPDF.build(pkgPdfDoc(p, n)).then((blob) => (pdfFile = new File([blob], name, { type: 'application/pdf' })));
  const canShareFiles = (f) => !!(navigator.canShare && f && navigator.canShare({ files: [f] }));

  const el = document.createElement('div');
  el.className = 'sheetwrap';
  el.innerHTML = `<div class="sheet" role="dialog" aria-label="Share package">
    <div class="sheethead"><b>Share package</b><button class="xbtn" data-s="close" aria-label="Close">×</button></div>
    <p class="hint sharever">Sends <b>version ${n}</b>${lv && n !== lv.n ? ` (changed since v${lv.n})` : lv ? ' (no changes since it was saved)' : ''}. It's logged on the package when you send it.</p>
    <button class="sopt" data-s="pdf"><span class="sic">PDF</span><span><b>Send as PDF</b><small>Spec sheet with photos, power and notes. Messages, Mail, AirDrop or Files.</small></span></button>
    <button class="sopt" data-s="link"><span class="sic">🔗</span><span><b>Send as link</b><small>Opens this exact package in Light Scout on their phone.</small></span></button>
    <button class="sopt" data-s="text"><span class="sic">Aa</span><span><b>Send as text</b><small>Plain list that pastes into any message or email.</small></span></button>
    <div class="sminor">
      <button data-s="copytext">Copy text</button><button data-s="copylink">Copy link</button><button data-s="savepdf">Save PDF</button>
    </div>
  </div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('open'));
  const close = () => { el.classList.remove('open'); setTimeout(() => el.remove(), 200); };
  const share = async (data, how, fallback) => {
    if (navigator.share) { try { await navigator.share(data); close(); logShare(p, how); } catch (e) { if (e.name !== 'AbortError') fallback(); } }
    else fallback();
  };
  const savePdf = async () => {
    await pdfReady;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(pdfFile); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    close(); logShare(p, 'Saved PDF');
  };
  el.onclick = async (e) => {
    if (e.target === el) return close();
    const b = e.target.closest('[data-s]'); if (!b) return;
    const s = b.dataset.s;
    if (s === 'close') close();
    else if (s === 'pdf') {
      if (!pdfFile) { b.classList.add('busy'); await pdfReady; b.classList.remove('busy'); }
      if (canShareFiles(pdfFile)) share({ files: [pdfFile], title }, 'PDF', savePdf);
      else savePdf();
    } else if (s === 'link') share({ title, text: `Light package: ${title} (v${n}) — open in Light Scout`, url }, 'Link', () => { copyText(url, 'Link copied'); close(); logShare(p, 'Copied link'); });
    else if (s === 'text') share({ title, text }, 'Text', () => { copyText(text, 'Package text copied'); close(); logShare(p, 'Copied text'); });
    else if (s === 'copytext') { copyText(text, 'Package text copied'); close(); logShare(p, 'Copied text'); }
    else if (s === 'copylink') { copyText(url, 'Link copied'); close(); logShare(p, 'Copied link'); }
    else if (s === 'savepdf') savePdf();
  };
}

function renderShared(view, { data }) {
  let p;
  try { p = decodePkg(data); } catch { view.innerHTML = '<div class="empty">This package link is damaged or incomplete.<br><br><a class="btn" href="#/">Browse lights</a></div>'; return; }
  const match = p.project ? PKGS.projects.find((j) => projTitle(j).toLowerCase() === p.project.toLowerCase()) : null;
  view.innerHTML = `
    <div class="info" style="margin-bottom:12px">Shared package — not saved yet.</div>
    ${p.project ? `<div class="projtag">${esc(p.project)}</div>` : ''}
    <h1 style="font-size:22px;margin-bottom:4px">${esc(p.name || 'Light package')}${p.v ? ` <span class="faint">v${p.v}</span>` : ''}</h1>
    ${totalsHtml(p)}
    ${p.items.map((it, i) => pkgItemHtml(it, i, false)).join('')}
    ${p.notes ? `<div class="section"><h2>Notes</h2><div class="box"><div class="note" style="white-space:pre-wrap">${esc(p.notes)}</div></div></div>` : ''}
    <label class="projpick" style="margin-top:14px"><span>Save into</span><select id="sproj">${projOptions(match ? match.id : '', match ? '' : p.project)}</select></label>
    <div class="sharebar">
      <button class="btn" id="simport">Save as new package</button>
      ${PKGS.list.length ? '<button class="btn ghost" id="smerge">Add to a saved package…</button>' : ''}
    </div>`;
  wireProjSelect($('#sproj'), () => {});
  $('#simport').onclick = () => {
    let pid = $('#sproj').value;
    if (pid === '__mk') pid = createProject(p.project).id;
    const n = createPkg(p.name || '', p, pid); location.hash = `#/package/${n.id}`;
  };
  const m = $('#smerge');
  if (m) m.onclick = () => openPkgPicker({ title: 'Add these lights to…', onPick: (t) => { mergeInto(t, p.items); location.hash = `#/package/${t.id}`; } });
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
  } else if (act === 'pkg') {
    e.preventDefault(); pickPkgFor(id);
  } else if (act === 'pkinc' || act === 'pkdec') {
    e.preventDefault(); stepPkg(id, act === 'pkinc' ? 1 : -1);
  } else if (act === 'cmp-clear') {
    CMP = []; save('ls.cmp', CMP); if (currentRoute().name === 'compare') render(); else syncChrome();
  } else if (act === 'cmp-set') {
    CMP = b.dataset.ids.split(',').filter((x) => byId[x]).slice(0, MAX_CMP); save('ls.cmp', CMP); location.hash = '#/compare';
  } else if (act === 'cmp-rm') {
    toggleCmp(id); render();
  } else if (act === 'back') {
    const t = backTarget();
    if (t.hist) history.back(); else { NAV.length = 0; location.replace(t.hash); } // no trail: go up a level instead of looping
  }
});
$('#actPkg').onclick = () => chooseActivePkg();
$('#units').onclick = () => { SET.units = imp() ? 'met' : 'imp'; save('ls.set', SET); const y = window.scrollY; render(); window.scrollTo(0, y); };
window.addEventListener('hashchange', render);
(async () => {
  if (window.Cloud && Cloud.enabled) {
    const r = await Cloud.finishRedirect(); // back from Google sign-in
    if (r === 'signed-in') toast('Signed in');
    else if (r) AUTH.msg = r;
    Cloud.onChange(syncUi);
    window.addEventListener('online', () => syncSoon(200));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncSoon(200); });
  }
  render(); syncUi(); syncSoon(300);
})();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
