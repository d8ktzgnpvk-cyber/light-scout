// Light Scout — maker website watch. Finds products on each maker's site that the app doesn't have yet,
// and app items whose maker page has gone. It only READS: it never edits the app data.
//
// Brands come from the app itself (every `brand` in data/lights.js, accessories.js, modifiers.js), so a brand
// added to the app is watched on the next run with no change here. Each brand's site and product pages are
// learned from the `url` fields of its items:
//   site      the host most of its items link to
//   sitemaps  robots.txt → /sitemap.xml → /sitemap_index.xml → /wp-sitemap.xml, plus a Shopify /products.json feed
//   product pages  sitemap URLs in the same folders as the app's own links for that brand, taken only from the
//             sitemap files that hold those links (so blog, news and support pages are left out)
// tools/watch/sources.json overrides any of this for a brand that needs it (see the notes in that file).
//
// tools/watch/baseline.json lists product pages already looked at (approved, dismissed or present at setup);
// they are not reported again. It changes only when the owner approves a report (--mark).
//
// Usage:
//   node tools/watch/watch.mjs                     check every brand, write tools/watch/out/report.{json,md}
//   node tools/watch/watch.mjs --brand "Aputure"   check one brand (repeatable)
//   node tools/watch/watch.mjs --init-baseline     record every product page found now as already seen
//   node tools/watch/watch.mjs --mark <url> …      add URLs to the baseline (after the owner decides on them)
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const OUT = path.join(here, 'out');
const BASELINE = path.join(here, 'baseline.json');
const SOURCES = path.join(here, 'sources.json');
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
const MAX_SITEMAP_FILES = 400;   // per brand
const MAX_TITLE_FETCH = 60;      // new pages per brand whose title is read for the report
const MAX_GONE_CHECK = 120;      // app links per brand re-checked when missing from the sitemap

const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const many = (f) => args.flatMap((a, i) => (a === f ? [args[i + 1]] : []));

// ── app data ───────────────────────────────────────────────────────────────
function loadApp() {
  const ctx = { window: {} };
  for (const f of ['lights.js', 'accessories.js', 'modifiers.js']) vm.runInNewContext(fs.readFileSync(path.join(root, 'data', f), 'utf8'), ctx);
  const items = [...ctx.window.LIGHTS.map((x) => ({ ...x, kind: 'light', label: x.model })), ...ctx.window.ACCESSORIES.map((x) => ({ ...x, kind: 'accessory', label: x.name }))];
  const brands = {};
  for (const x of items) (brands[x.brand] ||= []).push(x);
  return brands;
}

// ── url helpers ────────────────────────────────────────────────────────────
function norm(u) { // compare form: no scheme, no www, no query/hash, no trailing slash, lower case
  try {
    const x = new URL(u);
    let p = decodeURI(x.pathname).replace(/\/+$/, '');
    p = p.replace(/^\/(en|en-us|en-gb|us|intl)(?=\/)/i, ''); // the same page with or without an English locale prefix
    return (x.host.replace(/^www\./, '') + p).toLowerCase();
  } catch { return String(u).toLowerCase(); }
}
const folder = (n) => n.replace(/\/[^/]*$/, '/');
const hostOf = (u) => { try { return new URL(u).host; } catch { return ''; } };

const cache = new Map();   // sitemaps and feeds are read once per run, even when two brands share a site
const lastHit = new Map(); // host -> time of last request, to keep a polite pace
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, opts = {}) {
  if (opts.cache && cache.has(url)) return cache.get(url);
  const r = await getRaw(url, opts);
  if (opts.cache && r.status === 200) cache.set(url, r);
  return r;
}
async function getRaw(url, { tries = 2, timeout = 25000 } = {}) {
  let last;
  const host = hostOf(url);
  for (let i = 0; i < tries + 2; i++) {
    const wait = (lastHit.get(host) || 0) + 400 - Date.now();
    if (wait > 0) await sleep(wait);
    lastHit.set(host, Date.now());
    try {
      const r = await fetch(url, { headers: { 'user-agent': UA, accept: '*/*' }, redirect: 'follow', signal: AbortSignal.timeout(timeout) });
      if ((r.status === 429 || r.status === 503) && i < tries + 1) { await sleep(Math.min(60, Number(r.headers.get('retry-after')) || 15 * (i + 1)) * 1000); continue; }
      let buf = Buffer.from(await r.arrayBuffer());
      if (/\.gz($|\?)/.test(url) && buf[0] === 0x1f && buf[1] === 0x8b) buf = zlib.gunzipSync(buf);
      return { status: r.status, url: r.url, text: buf.toString('utf8'), type: r.headers.get('content-type') || '' };
    } catch (e) { last = e; if (i >= tries - 1) break; }
  }
  return { status: 0, url, text: '', error: String(last?.cause?.code || last?.message || last) };
}

// ── sitemaps ───────────────────────────────────────────────────────────────
const locs = (xml, tag) => [...xml.matchAll(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<loc>\\s*(?:<!\\[CDATA\\[)?([^<\\]]+?)(?:\\]\\]>)?\\s*</loc>`, 'gi'))].map((m) => m[1].trim().replace(/&amp;/g, '&'));
const SKIP_SITEMAP = /(blog|news|article|[-_/]tags?[-_./]|categor|author|attachment|event|press|career|job|video|image|faq|support|download|testimonial|portfolio|taxonom|users|post-sitemap|posts-post-|posts-page-|page-sitemap|pages?\.xml|collections)/i;

async function readSitemaps(starts, cfg, notes) {
  const files = {}; // sitemap file -> [urls]
  const queue = [...starts];
  const seen = new Set();
  while (queue.length && seen.size < (cfg.maxSitemapFiles || MAX_SITEMAP_FILES)) {
    const sm = queue.shift();
    if (seen.has(sm)) continue;
    seen.add(sm);
    const r = await get(sm, { cache: true });
    if (r.status !== 200 || !/<(urlset|sitemapindex)\b/i.test(r.text)) { if (starts.includes(sm)) notes.push(`sitemap ${sm}: ${r.status || r.error}`); continue; }
    for (const child of locs(r.text, 'sitemap')) {
      const name = child.split('?')[0];
      if (cfg.sitemapInclude ? new RegExp(cfg.sitemapInclude, 'i').test(name) : !SKIP_SITEMAP.test(name.replace(/^https?:\/\/[^/]+/, ''))) queue.push(child);
    }
    const urls = locs(r.text, 'url');
    if (urls.length) files[sm] = urls;
  }
  return files;
}

async function findSitemaps(origin, cfg, notes) {
  if (cfg.sitemaps) return cfg.sitemaps;
  const r = await get(origin + '/robots.txt', { cache: true });
  const listed = r.status === 200 && !/<html/i.test(r.text) ? [...r.text.matchAll(/^\s*sitemap:\s*(\S+)/gim)].map((m) => new URL(m[1], origin).href) : [];
  if (listed.length) return listed;
  for (const p of ['/sitemap.xml', '/sitemap_index.xml', '/wp-sitemap.xml']) {
    const t = await get(origin + p, { cache: true });
    if (t.status === 200 && /<(urlset|sitemapindex)\b/i.test(t.text)) return [origin + p];
  }
  notes.push('no sitemap found');
  return [];
}

async function shopify(origin) { // Shopify stores list every product, with SKUs, at /products.json
  const out = [];
  for (let page = 1; page <= 40; page++) {
    const r = await get(`${origin}/products.json?limit=250&page=${page}`, { tries: 1, cache: true });
    if (r.status !== 200 || !r.type.includes('json')) break;
    let j; try { j = JSON.parse(r.text); } catch { break; }
    if (!Array.isArray(j.products) || !j.products.length) break;
    for (const p of j.products) out.push({ url: `${origin}/products/${p.handle}`, title: p.title, sku: (p.variants || []).map((v) => v.sku).filter(Boolean).join(', '), type: p.product_type, date: p.published_at || p.created_at });
  }
  return out;
}

const titleOf = (html) => {
  const m = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/i) || html.match(/<title[^>]*>([^<]+)/i);
  return m ? m[1].replace(/&amp;/g, '&').replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim() : '';
};

// ── one brand ──────────────────────────────────────────────────────────────
async function checkBrand(brand, items, cfg, baseline) {
  const notes = [];
  if (cfg.skip) return { brand, status: 'skipped', notes: [cfg.skip], newItems: [], gone: [] };
  if (cfg.search) return { brand, site: cfg.site, status: 'search', notes: [cfg.search], newItems: [], gone: [] };
  const links = items.filter((x) => x.url && !/web\.archive\.org/.test(x.url));
  const hosts = {};
  for (const x of links) hosts[hostOf(x.url)] = (hosts[hostOf(x.url)] || 0) + 1;
  const site = cfg.site || (Object.entries(hosts).sort((a, b) => b[1] - a[1])[0] || [])[0];
  if (!site) return { brand, status: 'unchecked', notes: ['no maker website known: set "site" in tools/watch/sources.json'], newItems: [], gone: [] };
  const origin = site.startsWith('http') ? site.replace(/\/$/, '') : 'https://' + site;
  const siteKey = norm(origin).split('/')[0];

  const known = new Map(); // norm url -> app items
  for (const x of links) { const n = norm(x.url); if (!known.has(n)) known.set(n, []); known.get(n).push(x); }
  const knownHere = [...known.keys()].filter((n) => n.startsWith(siteKey + '/'));
  // a page that moved folder keeps its last path segment (creamsource.com/c3 → /product/c3), so match on that too
  const slug = (n) => n.split('/')[0] + '|' + n.split('/').pop();
  const knownSlugs = new Set([...known.keys()].map(slug));
  const isKnown = (n) => known.has(n) || knownSlugs.has(slug(n));

  // folders the app's links sit in (a folder needs a few links, so one stray link doesn't open a whole site)
  const fcount = {};
  for (const n of knownHere) fcount[folder(n)] = (fcount[folder(n)] || 0) + 1;
  const minF = Math.max(1, Math.floor(knownHere.length * 0.03));
  const folders = Object.keys(fcount).filter((f) => fcount[f] >= minF);
  const include = cfg.include ? new RegExp(cfg.include, 'i') : null;
  const exclude = new RegExp(cfg.exclude || '(/blog/|/news/|/tag/|/category/|/author/|/page/\\d|/feed/?$|/cart|/account|/search|/collections?/|/support/|/contact|/about|/careers?|/privacy|/terms|/downloads?/)', 'i');
  const isProductUrl = (n) => !exclude.test(n) && (include ? include.test(n) : folders.includes(folder(n)));

  const found = new Map(); // norm -> {url, title, sku, date}
  const files = await readSitemaps(await findSitemaps(origin, cfg, notes), cfg, notes);
  // only sitemap files that already hold app links count as product sitemaps
  const productFiles = Object.entries(files).filter(([, urls]) => urls.some((u) => isKnown(norm(u))));
  const useFiles = include || !productFiles.length ? Object.entries(files) : productFiles;
  for (const [, urls] of useFiles) for (const u of urls) { const n = norm(u); if (isProductUrl(n)) found.set(n, { url: u }); }
  let shop = [];
  if (cfg.shopify !== false) shop = await shopify(origin);
  for (const p of shop) { const n = norm(p.url); if (isProductUrl(n) || cfg.shopify === true) found.set(n, { ...found.get(n), ...p }); }
  for (const extra of cfg.listing || []) { // listing pages: every product link on them
    const r = await get(new URL(extra, origin).href);
    if (r.status !== 200) { notes.push(`listing ${extra}: ${r.status || r.error}`); continue; }
    for (const m of r.text.matchAll(/href=["']([^"'#]+)["']/gi)) {
      let u; try { u = new URL(m[1], r.url).href; } catch { continue; }
      const n = norm(u);
      if (n.startsWith(siteKey + '/') && isProductUrl(n) && !found.has(n)) found.set(n, { url: u });
    }
  }

  const sources = [Object.keys(files).length && `${Object.keys(files).length} sitemap file(s)`, shop.length && `Shopify feed (${shop.length})`, cfg.listing && 'listing pages'].filter(Boolean).join(', ');
  if (!found.size) {
    return { brand, site: origin, status: 'unchecked', notes: [...notes, 'no product pages could be read from the site: check it by hand or by web search, and set sitemaps/listing/include in sources.json'], newItems: [], gone: [] };
  }

  // new: on the site, not in the app, not decided before
  const seen = new Set(baseline[brand] || []);
  const fresh = [...found.entries()].filter(([n]) => !isKnown(n) && !seen.has(n)).map(([n, v]) => ({ key: n, ...v }));
  for (const it of fresh.slice(0, MAX_TITLE_FETCH)) if (!it.title) {
    const r = await get(it.url, { tries: 1, timeout: 15000 });
    it.status = r.status;
    it.title = titleOf(r.text);
  }

  // gone: app links missing from the site's own lists, and the page no longer answers
  const gone = [];
  const foundSlugs = new Set([...found.keys()].map(slug));
  const onSite = (n) => found.has(n) || foundSlugs.has(slug(n));
  const coverage = knownHere.filter(onSite).length / Math.max(1, knownHere.length);
  if (coverage < 0.5) notes.push(`only ${Math.round(coverage * 100)}% of the app's links for this brand are in the site's lists, so "gone" was not checked`);
  else {
    const missing = knownHere.filter((n) => !onSite(n) && (cfg.include ? new RegExp(cfg.include, 'i').test(n) : folders.includes(folder(n))));
    for (const n of missing.slice(0, MAX_GONE_CHECK)) {
      const x = known.get(n)[0];
      const r = await get(x.url, { tries: 1, timeout: 15000 });
      const landed = norm(r.url || x.url);
      const redirectedAway = r.status === 200 && landed !== n && (landed === siteKey || landed.split('/').length <= 2);
      if (r.status === 404 || r.status === 410 || redirectedAway) gone.push({ url: x.url, status: redirectedAway ? `redirects to ${r.url}` : r.status, items: known.get(n).map((i) => ({ id: i.id, kind: i.kind, label: i.label, disc: !!i.disc })) });
    }
    if (missing.length > MAX_GONE_CHECK) notes.push(`${missing.length - MAX_GONE_CHECK} more missing links not re-checked`);
  }

  return {
    brand, site: origin, status: 'checked', sources, productPagesOnSite: found.size, appLinks: knownHere.length, notes,
    newItems: fresh.map(({ key, ...v }) => v),
    gone: gone.filter((g) => !g.items.every((i) => i.disc)),
    _found: [...found.keys()],
  };
}

// ── report ─────────────────────────────────────────────────────────────────
function toMarkdown(rep) {
  const L = [`# Light Scout maker watch — ${rep.date}`, ''];
  const checked = rep.brands.filter((b) => b.status === 'checked');
  const nNew = rep.brands.reduce((s, b) => s + b.newItems.length, 0);
  const nGone = rep.brands.reduce((s, b) => s + b.gone.length, 0);
  L.push(`${checked.length} of ${rep.brands.length} brands checked. **${nNew} new product page(s)**, **${nGone} app item page(s) gone.**`, '');
  for (const b of rep.brands) {
    if (!b.newItems.length && !b.gone.length && b.status === 'checked') continue;
    L.push(`## ${b.brand}${b.status !== 'checked' ? ` — ${b.status.toUpperCase()}` : ''}`);
    if (b.site) L.push(`Site: ${b.site}${b.sources ? ` · read from ${b.sources}` : ''}`);
    for (const n of b.notes) L.push(`- note: ${n}`);
    if (b.newItems.length) { L.push('', 'New on the maker site:'); for (const i of b.newItems) L.push(`- ${i.title || '(no title read)'}${i.sku ? ` · SKU ${i.sku}` : ''}${i.date ? ` · ${String(i.date).slice(0, 10)}` : ''} — ${i.url}`); }
    if (b.gone.length) { L.push('', 'Page gone (likely discontinued):'); for (const g of b.gone) L.push(`- ${g.items.map((i) => `${i.label} (${i.kind}, ${i.id})`).join('; ')} — ${g.status} — ${g.url}`); }
    L.push('');
  }
  const quiet = checked.filter((b) => !b.newItems.length && !b.gone.length).map((b) => b.brand);
  if (quiet.length) L.push(`No changes: ${quiet.join(', ')}.`);
  return L.join('\n');
}

// ── main ───────────────────────────────────────────────────────────────────
const readJson = (f, d) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : d);
const writeJson = (f, v) => fs.writeFileSync(f, JSON.stringify(v, null, 1) + '\n');
const baseline = readJson(BASELINE, {});

if (flag('--mark')) {
  const urls = args.filter((a) => /^https?:\/\//.test(a)); // every address given, after one --mark or several
  const brands = loadApp();
  const cfgs = readJson(SOURCES, {}).brands || {};
  for (const u of urls) {
    const h = norm(u).split('/')[0];
    const brand = Object.keys(brands).find((b) => (cfgs[b]?.site && norm(cfgs[b].site).split('/')[0] === h) || brands[b].some((x) => x.url && norm(x.url).split('/')[0] === h));
    if (!brand) { console.error('No brand for', u); continue; }
    baseline[brand] = [...new Set([...(baseline[brand] || []), norm(u)])].sort();
  }
  writeJson(BASELINE, baseline);
  console.log(`Marked ${urls.length} URL(s) as seen.`);
  process.exit(0);
}

const brands = loadApp();
const cfgs = readJson(SOURCES, {}).brands || {};
const only = many('--brand');
const list = Object.keys(brands).filter((b) => !only.length || only.includes(b)).sort();
const results = [];
for (const b of list) {
  process.stderr.write(`${b} … `);
  let r;
  try { r = await checkBrand(b, brands[b], cfgs[b] || {}, flag('--init-baseline') ? {} : baseline); }
  catch (e) { r = { brand: b, status: 'error', notes: [String(e.stack || e)], newItems: [], gone: [] }; }
  process.stderr.write(`${r.status}${r.status === 'checked' ? `: ${r.productPagesOnSite} product pages, ${r.newItems.length} new, ${r.gone.length} gone` : ''}\n`);
  results.push(r);
}
for (const c of Object.keys(cfgs)) if (!brands[c]) process.stderr.write(`note: sources.json has "${c}", which is not a brand in the app\n`);

fs.mkdirSync(OUT, { recursive: true });
const rep = { date: new Date().toISOString().slice(0, 10), brands: results.map(({ _found, ...r }) => r) };
writeJson(path.join(OUT, 'report.json'), rep);
fs.writeFileSync(path.join(OUT, 'report.md'), toMarkdown(rep));
console.log(toMarkdown(rep));

if (flag('--init-baseline')) { // the report above lists everything on the sites now; record it all as seen
  for (const r of results) if (r._found) baseline[r.brand] = [...new Set([...(baseline[r.brand] || []), ...r._found])].sort();
  writeJson(BASELINE, baseline);
  console.error('Baseline written:', Object.entries(baseline).map(([b, v]) => `${b} ${v.length}`).join(', '));
}
