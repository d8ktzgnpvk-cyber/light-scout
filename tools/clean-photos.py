"""
Make product photos uniform: transparent background, trimmed to the product, even margin.

  python3 tools/clean-photos.py img/lights/*.webp      # specific files
  python3 tools/clean-photos.py --all                   # every light + accessory photo

Photos that already have a transparent background are only trimmed and padded.
Photos on white / grey / black backgrounds go through Apple's Vision subject mask
(tools/cutout.swift, compiled on first use; macOS 14+). Run this after
tools/fetch-images.mjs downloads new photos (--force re-downloads the originals,
so run it again afterwards).
"""
import glob, os, subprocess, sys, tempfile
from PIL import Image
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BIN = os.path.join(tempfile.gettempdir(), 'ls-cutout')
MAX = 900          # longest side, px
MARGIN = 0.04      # transparent margin around the product, fraction of its longest side


def cutout_bin():
    src = os.path.join(ROOT, 'tools', 'cutout.swift')
    if not os.path.exists(BIN) or os.path.getmtime(BIN) < os.path.getmtime(src):
        subprocess.run(['swiftc', '-O', src, '-o', BIN], check=True)
    return BIN


def is_transparent(im):
    a = np.asarray(im.convert('RGBA'))[..., 3]
    return (a < 20).mean() > 0.15


def finish(im, path):
    a = np.asarray(im)[..., 3]
    ys, xs = np.where(a > 12)
    if not len(xs):
        return 'empty'
    im = im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    m = int(round(max(im.size) * MARGIN))
    canvas = Image.new('RGBA', (im.width + 2 * m, im.height + 2 * m), (0, 0, 0, 0))
    canvas.alpha_composite(im, (m, m))
    canvas.thumbnail((MAX, MAX), Image.LANCZOS)
    canvas.save(path, 'WEBP', quality=86, method=6)
    return 'ok'


def flood_white(im, tol=18):
    """Fallback when Vision finds no subject (e.g. a white LED mat on white): clear the
    near-white background that touches the image edge, keep everything enclosed by the product."""
    from collections import deque
    a = np.asarray(im.convert('RGB')).astype(int)
    h, w = a.shape[:2]
    bg = (a.min(axis=2) >= 255 - tol)
    seen = np.zeros((h, w), bool)
    q = deque([(y, x) for x in range(w) for y in (0, h - 1)] + [(y, x) for y in range(h) for x in (0, w - 1)])
    while q:
        y, x = q.popleft()
        if seen[y, x] or not bg[y, x]:
            continue
        seen[y, x] = True
        if y > 0: q.append((y - 1, x))
        if y < h - 1: q.append((y + 1, x))
        if x > 0: q.append((y, x - 1))
        if x < w - 1: q.append((y, x + 1))
    alpha = np.where(seen, 0, 255).astype(np.uint8)
    out = im.convert('RGBA')
    out.putalpha(Image.fromarray(alpha))
    return out


def process(path):
    im = Image.open(path).convert('RGBA')
    if is_transparent(im):
        return 'trimmed ' + finish(im, path)
    with tempfile.TemporaryDirectory() as td:
        out = os.path.join(td, 'o.png')
        r = subprocess.run([cutout_bin(), path, out])
        if r.returncode == 2:
            cut = flood_white(im)
            cover = (np.asarray(cut)[..., 3] > 12).mean()
            if cover > 0.95:
                return 'skipped (no subject found, background not white)'
            return f'flood {cover:.0%} ' + finish(cut, path)
        if r.returncode != 0:
            return f'skipped (cutout failed, code {r.returncode})'
        cut = Image.open(out).convert('RGBA')
    cover = (np.asarray(cut)[..., 3] > 12).mean()
    if cover < 0.02:
        return f'skipped (mask too small: {cover:.1%})'
    return f'cut {cover:.0%} ' + finish(cut, path)


if __name__ == '__main__':
    files = sys.argv[1:]
    if files == ['--all']:
        files = sorted(glob.glob(os.path.join(ROOT, 'img/lights/*.webp')) + glob.glob(os.path.join(ROOT, 'img/acc/*.webp')))
    for f in files:
        print(os.path.basename(f), process(f), flush=True)
