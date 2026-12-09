// Downloads every product/accessory photo referenced in data/*.js into img/,
// resized for phones, and writes data/images.js (id -> local path).
// Usage:  node tools/fetch-images.mjs            (skips files already downloaded)
//         node tools/fetch-images.mjs --force    (re-download everything)
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const force = process.argv.includes('--force');
const WIDTH = 900;

function loadData(...files) { // later files may extend what earlier ones set (modifiers.js appends to ACCESSORIES)
  const ctx = { window: {} };
  files.forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(root, 'data', file), 'utf8'), ctx));
  return ctx.window;
}
const { LIGHTS } = loadData('lights.js');
const { ACCESSORIES } = loadData('accessories.js', 'modifiers.js');
const arriMap = JSON.parse(fs.readFileSync(path.join(root, 'tools', 'arri-images.json'), 'utf8'));

function resolveUrl(src) {
  if (src.startsWith('arri:')) {
    const u = arriMap[src.slice(5)];
    if (!u) throw new Error('No ARRI image mapped for ' + src);
    return u;
  }
  if (src.includes('cdn.shopify.com')) {
    const u = new URL(src); u.searchParams.set('width', String(WIDTH)); return u.toString();
  }
  if (src.includes('nanlux.com/release/') || src.includes('nanlite.com/release/')) {
    return src.split('?')[0] + `?x-oss-process=image/resize,w_${WIDTH}`;
  }
  if (src.includes('static.wixstatic.com/media/') && !src.includes('/v1/')) { // Mole-Richardson (Wix): ask for a phone-sized copy
    const file = src.split('/media/')[1];
    return `${src}/v1/fit/w_${WIDTH},h_${WIDTH},q_85/${file.replace(/~/g, '_')}`;
  }
  return src;
}

function extFor(contentType, url) {
  if (/webp/.test(contentType)) return 'webp';
  if (/png/.test(contentType)) return 'png';
  if (/jpe?g/.test(contentType)) return 'jpg';
  const m = url.split('?')[0].match(/\.(png|jpe?g|webp)$/i);
  return m ? m[1].toLowerCase().replace('jpeg', 'jpg') : 'jpg';
}

const jobs = [
  ...LIGHTS.map((l) => ({ id: l.id, src: l.img, dir: 'img/lights' })),
  ...ACCESSORIES.map((a) => ({ id: a.id, src: a.img, dir: 'img/acc' })),
].filter((j) => j.src); // an entry with no photo uses the placeholder

// Several lights share one product photo (e.g. TK series); download each URL once.
const byUrl = new Map();
const images = {};
let ok = 0, skipped = 0, failed = [];

async function fetchOne(job) {
  const existing = fs.readdirSync(path.join(root, job.dir)).find((f) => f.startsWith(job.id + '.'));
  if (existing && (!force || job.src === 'local')) { // 'local' = photo cut from a spec sheet PDF, kept in img/ by hand
    images[job.id] = `${job.dir}/${existing}`; skipped++; return; }
  if (job.src === 'local') throw new Error('local photo missing from ' + job.dir);
  const url = resolveUrl(job.src);
  if (byUrl.has(url)) {
    const shared = byUrl.get(url);
    const ext = path.extname(shared);
    const dest = `${job.dir}/${job.id}${ext}`;
    fs.copyFileSync(path.join(root, shared), path.join(root, dest));
    images[job.id] = dest; ok++; return;
  }
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh) LightScout image fetch' } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const ext = extFor(res.headers.get('content-type') || '', url);
  const dest = `${job.dir}/${job.id}.${ext}`;
  fs.writeFileSync(path.join(root, dest), buf);
  byUrl.set(url, dest);
  images[job.id] = dest; ok++;
}

for (let i = 0; i < jobs.length; i += 6) {
  await Promise.all(jobs.slice(i, i + 6).map((j) => fetchOne(j).catch((e) => failed.push(`${j.id}: ${e.message}`))));
}

// Shrink everything to WebP (keeps transparency) so the offline cache stays small.
// Needs `cwebp` (brew install webp); skipped if it isn't installed.
import { execFileSync } from 'node:child_process';
let haveCwebp = true;
try { execFileSync('cwebp', ['-version'], { stdio: 'ignore' }); } catch { haveCwebp = false; }
if (haveCwebp) {
  for (const [id, rel] of Object.entries(images)) {
    if (rel.endsWith('.webp')) continue;
    const src = path.join(root, rel);
    const outRel = rel.replace(/\.[a-z]+$/, '.webp');
    const webp = (inp) => execFileSync('cwebp', ['-quiet', '-q', '78', '-alpha_q', '85', '-resize', '640', '0', inp, '-o', path.join(root, outRel)], { stdio: 'pipe' });
    try { webp(src); } catch {
      // cwebp can't read CMYK JPEGs: re-encode as sRGB PNG with macOS sips, then retry.
      const tmp = src + '.png';
      try { execFileSync('sips', ['-s', 'format', 'png', '-m', '/System/Library/ColorSync/Profiles/sRGB Profile.icc', src, '--out', tmp], { stdio: 'pipe' }); webp(tmp); }
      catch (e) { failed.push(`${id}: convert failed`); continue; }
      finally { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); }
    }
    fs.unlinkSync(src);
    images[id] = outRel;
  }
}

const sorted = Object.fromEntries(Object.entries(images).sort());
fs.writeFileSync(path.join(root, 'data', 'images.js'),
  '// Generated by tools/fetch-images.mjs — local photo paths by item id.\nwindow.IMAGES = ' + JSON.stringify(sorted, null, 1) + ';\n');
console.log(`downloaded ${ok}, already had ${skipped}, failed ${failed.length}`);
if (failed.length) { console.log(failed.join('\n')); process.exitCode = 1; }
