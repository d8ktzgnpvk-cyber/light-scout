#!/usr/bin/env python3
"""Builds data/modifiers.js — the DoPchoice and Chimera catalogs and the parts that mount them.

Sources (read from the makers' own sites, 2026-12-09):
  tools/mod/dopchoice.json  DoPchoice SNAP-2-FIT: for every fixture, each mount method's products and the
                            exact adapters each product needs on that fixture.
  tools/mod/chimera.json    Chimera's current store catalog (SKUs, tags, images). Every Chimera SKU used
                            below must exist there, so nothing from an old catalog slips in.

How an item reaches a light (see the fit engine in app.js):
  fits   mounts straight on these lights
  via    { lightId: [[part ids, light side first], …] } — DoPchoice's per-fixture chain, e.g. a SNAPBAG Octa
         on a Gemini 1x1 = [SREM-LPG11 adapter, RABBIT-EARS Mini]. Each list is one way to do it.
  needs / gives   Chimera: a bank needs a ring style ('chimera:4pole' …), a ring gives it and needs a front.
  for    an add-on (grid, cloth, inlay) that rides on another item

Usage: python3 tools/build-modifiers.py
"""
import json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'tools', 'mod')

# DoPchoice fixture slug → our light ids. Multi-light rigs (2x, arrays, brackets) and fixtures we don't list are left out.
DOP_FIXTURES = {
    'fiilex': {'q5-series': ['fx-q5-color'], 'q8-travel': ['fx-q8-color'], 'matrix-2': ['fx-matrix-color']},
    'nanlux': {'evoke-500b': ['nl-evoke-5000b'], 'evoke-2400': ['nl-evoke-2400b'], 'evoke-1200': ['nl-evoke-1200', 'nl-evoke-1200b'],
               'evoke-900': ['nl-evoke-900c'], 'evoke-600c': ['nl-evoke-600c'], 'dyno-1200c': ['nl-dyno-1200c'], 'dyno-650c': ['nl-dyno-650c'],
               'tk-450': ['nl-tk-450'], 'tk-200': ['nl-tk-200'],
               'forza-series': ['nt-fc-1200b', 'nt-fc-1200c', 'nt-fc-720b', 'nt-fc-720c', 'nt-fc-500c', 'nt-fc-500b', 'nt-fc-300b',
                                'nt-forza-720', 'nt-forza-720b', 'nt-forza-500-ii', 'nt-forza-500b-ii', 'nt-forza-300-ii', 'nt-forza-300b-ii',
                                'nt-forza-200', 'nt-forza-150', 'nt-forza-150b', 'nt-fs-300c', 'nt-fs-300b'],
               'pavotube-ii-15c': ['nt-pavotube-ii-15c'], 'pavotube-ii-30c': ['nt-pavotube-ii-30c'],
               'pavotube-ii-30x-xr': ['nt-pavotube-ii-30x'], 'pavotube-ii-15x-xr': ['nt-pavotube-ii-15x']},
    'kino-flo': {'celeb-ikon-12': ['kf-celeb-ikon-12'], 'celeb-ikon-6': ['kf-celeb-ikon-6'], 'diva-lux-4': ['kf-diva-lux-4'],
                 'freestyle-air-mini': ['kf-freestyle-air-mini'], 'freestyle-air': ['kf-freestyle-air'], 'freestyle-air-max': ['kf-freestyle-air-max'],
                 'kino-flo-mimik-120': ['kf-mimik-120'], 'kinoflodivaled20': ['kf-diva-lite-20', 'kf-select-20'],
                 'kinoflodivaled30': ['kf-diva-lite-30', 'kf-select-30'], 'freestyle-t24-led': ['kf-freestyle-t24'],
                 'freestyle-t44-led': ['kf-freestyle-t44'], 'kinofloceleb200': ['kf-celeb-201', 'kf-celeb-250'],
                 'kinofloceleb400': ['kf-celeb-401', 'kf-celeb-450'], 'kinofloceleb400q': ['kf-celeb-401q', 'kf-celeb-450q'],
                 'celeb-800': ['kf-celeb-850']},
    'quasar-science': {'rainbow-2-25': ['qs-rainbow-2-2ft'], 'rainbow-2-50': ['qs-rainbow-2-4ft'], 'rainbow-2-100': ['qs-rainbow-2-8ft'],
                       'double-rainbow-rr-50': ['qs-double-rainbow-2ft'], 'double-rainbow-rr-100': ['qs-double-rainbow-4ft']},
    'elation': {'kl-xl-ip-panel': ['el-kl-panel-xl-ip'], 'kl-xl-panel': ['el-kl-panel-xl'], 'kl-panel': ['el-kl-panel'],
                'kl-fresnel-8': ['el-kl-fresnel-8-cw', 'el-kl-fresnel-8-fc', 'el-kl-fresnel-8-ip'],
                'kl-fresnel-6': ['el-kl-fresnel-6', 'el-kl-fresnel-6-cw', 'el-kl-fresnel-6-fc', 'el-kl-fresnel-6-ip'],
                'core-ip': ['el-kl-core-ip']},
    'litegear': {'lite-tile-2x4': ['lg-lt-spectrum-4', 'lg-lt-plus-4'], 'litetile-plus-8': ['lg-lt-spectrum-8', 'lg-lt-plus-8'],
                 'litemat1': ['lg-lm-spectrum-1', 'lg-lm-plus-1'], 'litemat2': ['lg-lm-spectrum-2', 'lg-lm-plus-2'],
                 'litemat2l': ['lg-lm-spectrum-2l', 'lg-lm-plus-2l'], 'litemat3': ['lg-lm-spectrum-3', 'lg-lm-plus-3'],
                 'litemat4': ['lg-lm-spectrum-4', 'lg-lm-plus-4'], 'litemat-8': ['lg-lm-spectrum-8', 'lg-lm-plus-8'],
                 'auroris-v': ['lg-auroris-v'], 'auroris-x': ['lg-auroris-x']},
    'creamsource': {'vortex2-vortex2s': ['cs-vortex2', 'cs-vortex2-soft'], 'vortex24-soft': ['cs-vortex24-soft'], 'vortex24': ['cs-vortex24'],
                    'vortex-8-soft': ['cs-vortex8-soft'], 'vortex-8': ['cs-vortex8'], 'vortex-4-soft': ['cs-vortex4-soft'], 'vortex-4': ['cs-vortex4'],
                    'creamsource-mirco': ['cs-micro-colour'], 'spacex': ['cs-spacex'], 'sky': ['cs-sky'],
                    'creamsourcemini': ['cs-mini-plus-daylight', 'cs-mini-plus-bender']},
    'k5600': {'joker200': ['k5-joker-bug-200'], 'alpha200': ['k5-alpha-200']},
    'litepanels': {'astra-ip-1x1': ['lp-astra-ip-1x1'], 'astra-ip-2x1': ['lp-astra-ip-2x1'], 'astra-ip-half': ['lp-astra-ip-half'],
                   'astra1x1': ['lp-astra-6x'], 'gemini-1x1': ['lp-gemini-1x1-soft'], 'gemini-1x1-hard': ['lp-gemini-1x1-hard'],
                   'gemini': ['lp-gemini-2x1-soft', 'lp-gemini-2x1-hard']},
    'astera': {'quikbeam': ['as-quikbeam'], 'quikspot': ['as-quikspot'], 'quikpunch': ['as-quikpunch'], 'astera-titan': ['as-titan-tube'],
               'helios': ['as-helios-tube'], 'hyperion-tube': ['as-hyperion-tube'], 'hydra': ['as-hydrapanel'], 'leofresnel': ['as-leofresnel'],
               'nyx-bulb': ['as-nyx-bulb']},
    'arri': {'skypanel-x': ['ar-skypanel-x21'], 'skypanel-x23': ['ar-skypanel-x23'], 'skypanel-pro': ['ar-skypanel-s60-pro'],
             's360': ['ar-skypanel-s360-c'], 'skypanel-s120': ['ar-skypanel-s120-c'], 'skypanel_s60': ['ar-skypanel-s60-c'],
             'skypanel_s30': ['ar-skypanel-s30-c'], 'orbiter': ['ar-orbiter'], 'l5': ['ar-l5-c-plus'], 'l7': ['ar-l7-c-plus']},
    'aputure': {'storm-xt52': ['ap-storm-xt52'], 'electro-storm-cs15-xt26': ['ap-electro-storm-cs15', 'ap-electro-storm-xt26'],
                'ls-1200-pro': ['ap-storm-400x', 'ap-storm-700x', 'ap-storm-1000c', 'ap-storm-1200x'],
                'ls-600d-pro': ['ap-ls-300x', 'ap-ls-600x-pro', 'ap-ls-600d-pro', 'ap-ls-600c-pro-ii', 'ap-ls-1200d-pro'],
                'nova-ii-2x1': ['ap-nova-ii-2x1']},
    'etc': {'fos-4-small': ['etc-fos4-panel-8-lustr', 'etc-fos4-panel-8-daylight'],
            'fos-4-medium': ['etc-fos4-panel-16-lustr', 'etc-fos4-panel-16-daylight'],
            'fos-4-large': ['etc-fos4-panel-24-lustr', 'etc-fos4-panel-24-daylight']},
}
# The fixture adapters DoPchoice lists only as "needs" (no tile of their own): readable names.
DOP_PARTS = {
    'SREA': 'RABBIT-EARS Multi-Connector Set', 'SRECM1': 'RABBIT-EARS Multi-Connector 1', 'SRECM3': 'RABBIT-EARS Multi-Connector 3',
    'SRECM4': 'RABBIT-EARS Multi-Connector 4', 'SRECM5': 'RABBIT-EARS Multi-Connector 5',
    'SRECM2-MK2': 'RABBIT-EARS Adapter — Vortex4 / Vortex8', 'SRECM9': 'RABBIT-EARS Adapter — NOVA 2x1 (with diffusion plate)',
    'SRECMX21': 'RABBIT-EARS Adapter — SkyPanel X21', 'SRECSKY': 'RABBIT-EARS Adapter — Creamsource Sky / Space X',
    'SREG': 'RABBIT-EARS Gobo-Head Holder', 'SREKC2': 'RABBIT-EARS Adapter — Celeb 201', 'SREKC4': 'RABBIT-EARS Adapter — Celeb 400Q',
    'SREM-LPG11': 'RABBIT-EARS Adapter — Gemini 1x1 Soft', 'SREV22A': 'RABBIT-EARS Adapter — Gemini 2x1',
    'SRADA': 'RABBIT-EARS Adapter — 2x Bowens Mount',
    'SRRU-BM': 'RABBIT-ROUNDER Adapter — Bowens Mount', 'SRRU-NL': 'RABBIT-ROUNDER Adapter — NANLUX NL', 'SRRU-NLC': 'RABBIT-ROUNDER Adapter — NANLUX',
    'SRRU-Q5Q8': 'RABBIT-ROUNDER Adapter — Fiilex Q5 / Q8',
    'SRRX-AM': 'SNAP RABBIT Adapter — Aputure Mount', 'SRRX-BM': 'SNAP RABBIT Adapter — Bowens Mount', 'SRRX-NLC': 'SNAP RABBIT Adapter — NANLUX',
    'SRXL-B': 'FAT-RABBIT Blockset — 4x Vortex8', 'SRXL-CS4V8': 'FAT-RABBIT Short Poles — 4x Vortex8',
    'SXF42-AA4': "SNAPBOX 4' x 2' Adapter — Astera tubes", 'SXF44-AA8': "SNAPBOX 4' x 4' Adapter — Astera tubes",
    'SXF42-KF4': "SNAPBOX 4' x 2' Adapter — Kino Flo tubes", 'SXF44-KF8': "SNAPBOX 4' x 4' Adapter — Kino Flo tubes",
    'SBAG21-CCSX': 'AIRGLOW 2x1 Adapter — Space X',
}
MAIN = {'is-SNAPBAG', 'is-AIRGLOW', 'is-SNAPBOX'}
ADDON = {'is-DIFFUSION', 'is-SNAPGRID', 'is-SNAPGRID-CORE', 'is-ROUND-GRID', 'is-AG-ACCESSORY', 'is-SB-ACCESSORY'}
ALT_CATS = {'RABBIT-ROUNDER', 'SNAP RABBIT'}  # several adapters listed = pick one; other parts are all needed


def clean(s):
    return re.sub(r'\s+', ' ', re.sub(r'[®™]', '', s or '')).strip()


def dop_items():
    src = json.load(open(os.path.join(SRC, 'dopchoice.json')))
    P, imgs = {}, src['img']
    for o in src['brands'].values():
        P.update(o['prod'])
    fits, via, forr, notes, used = {}, {}, {}, {}, {}
    def add_way(sku, lid, parts):
        if not parts:
            fits.setdefault(sku, set()).add(lid)
        else:
            via.setdefault(sku, {}).setdefault(lid, [])
            if parts not in via[sku][lid]:
                via[sku][lid].append(list(parts))
    for brand, o in src['brands'].items():
        fmap = DOP_FIXTURES.get(brand, {})
        for slug, name, img, rows in o['fx']:
            lids = fmap.get(slug, [])
            parent, hws = None, []  # hws: RABBIT-EARS hardware seen in this method list, with its adapters
            last_m = None
            for m, sku, needs in rows:
                if m != last_m:
                    parent, hws, last_m = None, [], m
                cls = P[sku][4]
                ext = [clean(n[1]) for n in needs if n[2] == 'ext']
                if ext:
                    notes.setdefault(sku, set()).update(ext)
                codes = [n[0] for n in needs if n[0] and n[2] not in ('DIFFUSION', 'ext')]
                alt = [c for n, c in zip(needs, [n[0] for n in needs]) if c and n[2] in ALT_CATS]
                fixed = [c for c in codes if c not in alt]
                if m == 'SNAP RABBIT' and not codes and brand == 'nanlux' and slug == 'forza-series':
                    alt = ['SRRX-BM']  # DoPchoice's Forza tile omits it; every other Bowens light lists the SNAP RABBIT Bowens adapter
                    codes = alt
                for c in codes:
                    used.setdefault(c, set()).update(lids)
                if cls in ADDON and parent:
                    forr.setdefault(sku, set()).add(parent)
                    continue
                ways = [fixed + [a] for a in alt] if alt else [fixed]
                if cls == 'is-RABBIT-EARS' and m == 'RABBIT-EARS':
                    hws.append((sku, fixed))  # the bags listed next hang on this hardware
                elif m == 'RABBIT-EARS' and hws and cls in MAIN:
                    ways = [hws[-1][1] + [hws[-1][0]]]
                for lid in lids:
                    for w in ways:
                        add_way(sku, lid, w)
                if cls in MAIN:
                    parent = sku
    # Where a current route exists, drop routes through discontinued hardware (rental houses still have it, but don't suggest it).
    for sku, per in via.items():
        for lid, ways in per.items():
            cur = [w for w in ways if not any(P.get(x, [0, 0, 0])[2] for x in w)]
            if cur and len(cur) < len(ways):
                per[lid] = cur
    items = []
    def base(sku, name, typ, cat):
        it = {'id': 'dc-' + sku.lower(), 'brand': 'DoPchoice', 'name': name, 'sku': sku, 'type': typ, 'cat': cat}
        return it
    ids = lambda s: sorted('dc-' + x.lower() for x in s)
    for sku, (title, tile, disc, href, cls) in P.items():
        name = clean(title) or clean(tile)
        t = name.lower()
        if cls in ('is-SNAPBAG', 'is-AIRGLOW', 'is-SNAPBOX'):
            typ = 'Lantern' if 'lantern' in t else 'Dome' if 'dome' in t else 'Softbox'
        elif cls in ('is-SNAPGRID', 'is-SNAPGRID-CORE', 'is-ROUND-GRID'):
            typ = 'Grid'
        elif cls == 'is-DIFFUSION':
            typ = 'Diffusion'
        elif cls in ('is-AG-ACCESSORY', 'is-SB-ACCESSORY'):
            typ = 'Part'
        else:
            typ = 'Adapter'
        is_addon = sku in forr and sku not in fits and sku not in via
        cat = ('Rings & adapters' if typ == 'Adapter' else 'Softboxes & lanterns' if typ in ('Softbox', 'Lantern', 'Dome')
               else 'Modifier parts' if (is_addon or typ in ('Diffusion', 'Part')) else 'Optics')
        it = base(sku, name, typ, cat)
        if sku in fits: it['fits'] = sorted(fits[sku])
        if sku in via: it['via'] = {k: v for k, v in sorted(via[sku].items()) if not (k in fits.get(sku, ()))}
        if not it.get('via'): it.pop('via', None)
        if sku in forr: it['for'] = ids(forr[sku])
        if disc: it['disc'] = True
        it['img'] = imgs.get(sku) or f'https://sirv.dopchoice.com/product/{sku}/{sku}_1.jpg?w=400'
        it['url'] = f'https://www.dopchoice.com/product/{href}/'
        if sku in notes:
            it['desc'] = 'Also needs, on some fixtures: ' + '; '.join(sorted(n.replace('Creamsource', ' (Creamsource)').replace('ARRI', ' (ARRI)')
                                                                              .replace('Elation', ' (Elation)').replace('Litegear', ' (LiteGear)')
                                                                              .replace('Astera', ' (Astera)').replace('Quasar Science', ' (Quasar Science)')
                                                                              for n in notes[sku])) + '.'
        items.append(it)
    have = {it['sku'] for it in items}
    for code, lids in sorted(used.items()):
        if code in have:
            it = next(i for i in items if i['sku'] == code)
            if lids: it['fits'] = sorted(set(it.get('fits', [])) | lids)
            continue
        items.append({'id': 'dc-' + code.lower(), 'brand': 'DoPchoice', 'name': DOP_PARTS[code], 'sku': code, 'type': 'Adapter',
                      'cat': 'Rings & adapters', 'fits': sorted(lids), 'img': f'https://sirv.dopchoice.com/product/{code}/{code}_1.jpg?w=400',
                      'desc': 'Fixture adapter. The app adds it when the modifier that needs it goes on this light.'})
    # every part a way names must exist
    allids = {i['id'] for i in items}
    for it in items:
        for ways in it.get('via', {}).values():
            for w in ways:
                for i, p in enumerate(w):
                    w[i] = 'dc-' + p.lower()
                    assert w[i] in allids, (it['id'], p)
        for p in it.get('for', []):
            assert p in allids, (it['id'], p)
    return items


# ───────────── Chimera ─────────────
def chimera_items():
    cat = json.load(open(os.path.join(SRC, 'chimera.json')))['products']
    by_sku = {}
    for p in cat:
        for s in p['skus']:
            if s: by_sku[s] = p
    def prod(sku):
        assert sku in by_sku, f'{sku} is not in the current Chimera catalog'
        return by_sku[sku]
    def mk(id_, sku, name, typ, cat_, **kw):
        p = prod(sku)
        it = {'id': id_, 'brand': 'Chimera', 'name': name, 'sku': sku, 'type': typ, 'cat': cat_}
        it.update({k: v for k, v in kw.items() if v is not None})
        it['img'] = p['img']
        it['url'] = f"https://chimeralighting.com/products/{p['handle']}"
        others = [s for s in p['skus'] if s and s != sku]
        if others and typ == 'Speed ring':
            it['desc'] = (it.get('desc', '') + f" Also sold as {', '.join(others)} (aluminum / quick-release, 4 pole blocks).").strip()
        return it
    OP, VP, QD, QDOP = ['chimera:8pole', 'chimera:4pole'], ['chimera:4pole'], ['chimera:qd'], ['chimera:qd', 'chimera:8pole', 'chimera:4pole']
    R = lambda sku, name, gives, **kw: mk('ch-' + sku.lower(), sku, name, 'Speed ring', 'Rings & adapters', gives=gives, conf='maker', **kw)
    mm = lambda d: [d - 2, d + 2]
    items = [
        # Video Pro circular rings — 4 pole blocks (OctaPlus "OP" versions add 8 for Octas)
        R('9610OP', '3" Video Pro OctaPlus Speed Ring', OP, needs='front:3"', desc='For 3" (75 mm) fronts — Chimera lists Mole Inbetweenie, Tiny 200, Pepper 100.'),
        R('9640OP', '5" Video Pro OctaPlus Speed Ring', OP, needs='front:5"', frontRange=mm(127), rangeConf='ours', desc='For 5" (127 mm) fronts.'),
        R('9670OP', '6-1/2" Video Pro OctaPlus Speed Ring', OP, needs='front:6-1/2"', frontRange=mm(165), rangeConf='ours', desc='For 6-1/2" (165 mm) fronts.'),
        R('9100OP', '6-5/8" Video Pro OctaPlus Speed Ring', OP, needs='front:6-5/8"', frontRange=mm(168), rangeConf='ours',
          desc='For 6-5/8" (168 mm) fronts — Chimera lists Mole Baby 1K, Cinepar SE 575, DigiMole 400, Luxarc 200.'),
        R('9120', '7-1/4" Video Pro Speed Ring', VP, needs='front:7-1/4"', frontRange=mm(184), rangeConf='ours',
          desc='For 7-1/4" (184 mm) fronts — Chimera lists Mole Baby-Baby, Mickey 1K, Pepper 500/1000.'),
        R('9130', '7-3/8" Video Pro Speed Ring', VP, needs='front:7-3/8"', frontRange=mm(187), rangeConf='ours', desc='For 7-3/8" (187 mm) fronts.'),
        R('9190', '7-3/4" Video Pro Speed Ring', VP, needs='front:7-3/4"', frontRange=mm(197), rangeConf='ours', desc='For 7-3/4" (197 mm) fronts.'),
        R('9180', '9" Video Pro Speed Ring', VP, needs='front:9"', frontRange=mm(230), rangeConf='ours',
          desc='For 9" (230 mm) fronts — Chimera lists Mole Baby Junior 2K, Cinepar 1200, Luxarc 575.'),
        R('9203OP', '9-1/2" Modular Video Pro OctaPlus Speed Ring', OP, needs='front:9-1/2"', frontRange=mm(241), rangeConf='ours', desc='For 9-1/2" (241 mm) fronts.'),
        R('9213OP', '9-5/8" Modular Video Pro OctaPlus Speed Ring', OP, needs='front:9-5/8"', frontRange=mm(245), rangeConf='ours', desc='For 9-5/8" (245 mm) fronts.'),
        # Quartz / Daylite rings — dual pole blocks for Quartz and Daylite banks (2K–12K class)
        R('9205', '9-5/8" Quartz/Daylite Speed Ring', QD, needs='front:9-5/8"', frontRange=mm(245), rangeConf='ours', desc='For 9-5/8" (245 mm) fronts.'),
        R('9225', '10" Quartz/Daylite Speed Ring', QD, needs='front:10"', frontRange=mm(254), rangeConf='ours',
          desc='For 10" (254 mm) fronts — Chimera lists Mole Mighty 2K and Mole PAR.'),
        R('9245', '12" Quartz/Daylite Speed Ring', QD, needs='front:12"', frontRange=mm(305), rangeConf='ours',
          desc='For 12" (305 mm) fronts — Chimera lists Mole 2K Junior and 2500 HMI PAR.'),
        R('9305OP', '13-1/2" Quartz/Daylite OctaPlus Speed Ring', QDOP, needs='front:13-1/2"', frontRange=mm(343), rangeConf='ours', desc='For 13-1/2" (343 mm) fronts.'),
        R('9365OP', '16-1/8" Quartz/Daylite OctaPlus Speed Ring', QDOP, needs='front:16-1/8"', frontRange=mm(410), rangeConf='ours', desc='For 16-1/8" (410 mm) fronts.'),
        R('9435', '20" Quartz/Daylite Speed Ring', QD, needs='front:20"', frontRange=mm(508), rangeConf='ours', desc='For 20" (508 mm) fronts.'),
        R('9465', '23" Quartz/Daylite Speed Ring', QD, needs='front:23"', frontRange=mm(584), rangeConf='ours', desc='For 23" (584 mm) fronts.'),
        R('9905', 'Adjustable Quartz/Daylite Speed Ring 9"–16-1/8"', QD, frontRange=[229, 410], rangeConf='ours',
          desc='Four adjustable ears clamp any front from 9" to 16-1/8" (229–410 mm). Quartz and Daylite banks only — not Video Pro.'),
        # Daylite Junior / Senior rings — angled pole blocks, only for those banks
        R('9642', '5" Daylite Junior Speed Ring', ['chimera:dj'], needs='front:5"', frontRange=mm(127), rangeConf='ours', desc='For 5" (127 mm) fronts. Daylite Junior banks only.'),
        R('9192', '7-3/4" Daylite Junior Speed Ring', ['chimera:dj'], needs='front:7-3/4"', frontRange=mm(197), rangeConf='ours', desc='For 7-3/4" (197 mm) fronts. Daylite Junior banks only.'),
        R('9464', '29" Daylite Senior Speed Ring', ['chimera:ds'], needs='front:29"', desc='For 29" (735 mm) fronts — Chimera lists Mole Big Eye Tener and Big Mo. Daylite Senior bank only.'),
        # Dedicated rings
        R('2466OP', 'NANLUX Electronic Speed Ring', OP, fits=['nl-evoke-2400b', 'nl-evoke-5000b'], desc='Made for the NANLUX Evoke 2400B and 5000B.'),
        R('9918', 'Creamsource Space X Speed Ring', VP, fits=['cs-spacex'], desc='Made for the Creamsource Space X.'),
        R('9780OP', 'Bug Lite OctaPlus Speed Ring', OP, fits=['k5-joker-bug-200', 'k5-joker2-400', 'k5-joker2-800', 'k5-joker2-1600'],
          desc='For K5600 Joker-Bug 200 through 1600.'),
        R('2490OP', 'Bowens Mount OctaPlus Speed Ring', OP, mount='Bowens', desc='Bowens mount: Aputure, NANLITE and other COB LEDs, and strobes.'),
    ]
    SB, LN = ('Softbox', 'Softboxes & lanterns'), ('Lantern', 'Softboxes & lanterns')
    def fam(prefix, fam_, skus, typ_cat, **kw):
        return [mk(f'ch-{s.lower()}', s, f'{fam_} — {z}', *typ_cat, fam=f'Chimera {fam_}', size=z, conf='maker', **kw) for s, z in skus]
    ONE, THREE = ['One front screen'], ['Full, ½ and ¼ front screens']
    LED = ['LED']
    items += fam('vp', 'Video Pro Plus One', [('8104', 'XXS'), ('8114', 'XS'), ('8124', 'S'), ('8134', 'M'), ('8144', 'L')], SB, needs='chimera:4pole', maxW=2000, incl=ONE,
                 desc='Rectangular bank for continuous lights under 2,000 W. Needs a Video Pro or OctaPlus speed ring.')
    items += fam('vp3', 'Video Pro Plus w/ 3 Screens', [('8105', 'XXS'), ('8115', 'XS'), ('8125', 'S'), ('8135', 'M'), ('8145', 'L')], SB, needs='chimera:4pole', maxW=2000, incl=THREE,
                 desc='Rectangular bank for continuous lights under 2,000 W. Needs a Video Pro or OctaPlus speed ring.')
    items += fam('vps', 'Video Pro Plus One Strip', [('8154', 'S'), ('8164', 'M'), ('8174', 'L')], SB, needs='chimera:4pole', maxW=2000, incl=ONE,
                 desc='Strip bank for continuous lights under 2,000 W.')
    items += fam('vplh', 'Low Heat Video Pro', [('8104LH', 'XXS'), ('8114LH', 'XS'), ('8124LH', 'S'), ('8134LH', 'M'), ('8144LH', 'L')], SB, needs='chimera:4pole', okSrc=LED,
                 desc='Lighter fabric for LED and other low-heat fixtures.')
    items += fam('dj', 'Daylite Junior Plus One', [('8204', 'XXS'), ('8214', 'XS'), ('8224', 'S'), ('8234', 'M')], SB, needs='chimera:dj', maxW=2000, incl=ONE,
                 desc='Deeper bank for fresnels and narrow beams under 2,000 W. Takes a Daylite Junior ring — never a Video Pro ring.')
    items += fam('djlh', 'Low Heat Daylite Junior', [('8204LH', 'XXS'), ('8214LH', 'XS'), ('8224LH', 'S'), ('8234LH', 'M')], SB, needs='chimera:dj', okSrc=LED,
                 desc='Daylite Junior shape for LED fresnels. Takes a Daylite Junior ring.')
    items += fam('qz', 'Quartz Plus One', [('8424', 'S'), ('8434', 'M'), ('8444', 'L')], SB, needs='chimera:qd', incl=ONE,
                 desc='For 2K–12K fixtures on a Quartz/Daylite ring; check the bank size against the light’s heat.')
    items += fam('qzlh', 'Low Heat Quartz', [('8424LH', 'S'), ('8434LH', 'M'), ('8444LH', 'L')], SB, needs='chimera:qd', okSrc=LED,
                 desc='Quartz shape for big LEDs on a Quartz/Daylite ring.')
    items += fam('dl', 'Daylite Plus One', [('8624', 'S'), ('8634', 'M'), ('8644', 'L')], SB, needs='chimera:qd', incl=ONE,
                 desc='Deep bank for big fresnels on a Quartz/Daylite ring.')
    items += [mk('ch-8744', '8744', 'Daylite Senior Plus One — L', *SB, needs='chimera:ds', conf='maker', incl=ONE, desc='For the largest fresnels on the 29" Daylite Senior ring.'),
              mk('ch-8744lh', '8744LH', 'Low Heat Daylite Senior — L', *SB, needs='chimera:ds', okSrc=LED, conf='maker', desc='Daylite Senior shape for big LED fresnels.')]
    O = lambda sku, name, size, **kw: mk('ch-' + sku.lower(), sku, name, *SB, fam='Chimera OctaPlus', size=size, needs='chimera:8pole', conf='maker', **kw)
    items += [O('6030', "OctaPlus 3'", "3'", maxW=1200, desc='Standard heat — strobes and LEDs; for hot lights use the Hi Heat 3\'.'),
              O('6060', "OctaPlus 3' Hi Heat", "3' Hi Heat", desc='High-heat fabric for continuous lights.'),
              O('6040', "OctaPlus 4'", "4'", maxW=1200, desc='Standard heat.'),
              O('6085', "OctaPlus 4' Video Hi Heat", "4' Hi Heat", desc='High-heat fabric for continuous lights.'),
              O('6080', "OctaPlus 4' Video Low Heat", "4' Low Heat", okSrc=LED, desc='For LED.'),
              O('6050', "OctaPlus 5' Expandable", "5'", maxW=1200, desc='Converts to 7\' with the 6051 expansion kit. Up to 1,200 W (2,000 W as a 7\').'),
              O('6070', "OctaPlus 5' Hi Heat Expandable", "5' Hi Heat", desc='High-heat fabric; converts to 7\' with the 6051 kit.'),
              O('6066', "OctaPlus 6' Low Heat", "6' Low Heat", maxW=1200, desc='Up to 1,200 W.'),
              O('6076', "OctaPlus 6' Hi Heat", "6' Hi Heat", maxW=3200, desc='Up to 3,200 W.')]
    items += [mk('ch-6051', '6051', "OctaPlus 5' → 7' Expansion Kit", 'Part', 'Modifier parts', for_=None, conf='maker', desc='Turns an OctaPlus 5\' into a 7\'.')]
    items[-1]['for'] = ['ch-6050', 'ch-6070']; items[-1].pop('for_', None)
    items += [mk('ch-1880', '1880', 'Lantern 20" with Skirt', *LN, fam='Chimera Lantern', size='20"', needs='chimera:4pole', maxW=650, conf='maker', desc='Round lantern, 650 W max.'),
              mk('ch-1885', '1885', 'Lantern 30" with Skirt', *LN, fam='Chimera Lantern', size='30"', needs='chimera:4pole', maxW=1000, conf='maker', desc='Round lantern, 1,000 W max.')]
    items += [mk(f'ch-{s}', s, f'Pancake Lantern with Skirt — {z}', *LN, fam='Chimera Pancake Lantern', size=z, needs='chimera:4pole', maxW=w, conf='maker',
                 desc='Flat-top lantern that sits close to the ceiling.') for s, z, w in [('1860', 'S', 400), ('1865', 'M', 1500), ('1870', 'L', 2000)]]
    # Made for one light
    D = lambda sku, name, lids, typ=SB, **kw: mk('ch-' + sku.lower(), sku, name, *typ, fits=lids, conf='maker', **kw)
    items += [D('1627', 'POP Bank for SkyPanel S60', ['ar-skypanel-s60-c', 'ar-skypanel-s60-pro']),
              D('1637', 'POP Bank for SkyPanel S120', ['ar-skypanel-s120-c']),
              D('1647', 'POP Bank for SkyPanel S360', ['ar-skypanel-s360-c']),
              D('1617', 'POP Bank for SkyPanel S30', ['ar-skypanel-s30-c']),
              D('1636B', 'Lightbank for SkyPanel S30', ['ar-skypanel-s30-c']),
              D('1849', 'SkyPanel S360 Lantern', ['ar-skypanel-s360-c'], LN),
              D('1612', 'POP Bank for Vortex2', ['cs-vortex2', 'cs-vortex2-soft']),
              D('1619', 'POP Bank for Creamsource Micro', ['cs-micro-colour']),
              D('1734', 'POP Bank for Vortex24', ['cs-vortex24', 'cs-vortex24-soft']),
              D('1824', 'Lantern Kit for Vortex4', ['cs-vortex4', 'cs-vortex4-soft'], LN),
              D('1687', 'POP Bank for ETC fos/4 Panel Small', ['etc-fos4-panel-8-lustr', 'etc-fos4-panel-8-daylight']),
              D('1688', 'POP Bank for ETC fos/4 Panel Medium', ['etc-fos4-panel-16-lustr', 'etc-fos4-panel-16-daylight']),
              D('1689', 'POP Bank for ETC fos/4 Panel Large', ['etc-fos4-panel-24-lustr', 'etc-fos4-panel-24-daylight']),
              D('1656', 'POP Bank 1x1 for Litepanels Astra', ['lp-astra-6x']),
              D('1629L', 'POP Bank for Litepanels Gemini 2x1', ['lp-gemini-2x1-soft', 'lp-gemini-2x1-hard']),
              D('1842L', 'Lantern Kit for Litepanels Gemini 2x1', ['lp-gemini-2x1-soft', 'lp-gemini-2x1-hard'], LN)]
    # Grids: Chimera fabric grids are sized by bank face, shared by Video Pro, Daylite Junior and Quartz banks of that size.
    by_size = {}
    for it in items:
        if it.get('size') and it.get('needs') in ('chimera:4pole', 'chimera:dj', 'chimera:qd') and 'Strip' not in it['name'] and it['type'] == 'Softbox':
            by_size.setdefault(it['size'], []).append(it['id'])
    strips = {it['size']: it['id'] for it in items if 'Strip' in it['name']}
    G = lambda sku, name, for_: mk('ch-' + sku.lower(), sku, name, 'Grid', 'Modifier parts', conf='maker', **{'for': for_})
    items += [G('3500', 'Fabric Grid XXS (30/40/50/60°)', by_size['XXS']), G('3510', 'Fabric Grid XS (30/40/50/60°)', by_size['XS']),
              G('3520', 'Fabric Grid S — 40°', by_size['S']), G('3523', 'Fabric Grid S — 30°', by_size['S']), G('3525', 'Fabric Grid S — 50°', by_size['S']),
              G('3526', 'Fabric Grid S — 60°', by_size['S']), G('3522', 'Fabric Grid S — 20°', by_size['S']),
              G('3530', 'Fabric Grid M (20–60°)', by_size['M']), G('3540EZ', 'Fabric Grid L — 40°', by_size['L']),
              G('3550', 'Fabric Grid S Strip — 40°', [strips['S']]), G('3560', 'Fabric Grid M Strip — 40°', [strips['M']]),
              G('3570EZ', 'Fabric Grid L Strip — 40°', [strips['L']]),
              G('3473', "Fabric Grid OctaPlus 4' (30/40/50°)", ['ch-6040', 'ch-6085', 'ch-6080']),
              G('3590EZ', "Fabric Grid OctaPlus 5' — 40°", ['ch-6050', 'ch-6070']), G('3595EZ', "Fabric Grid OctaPlus 5' — 50°", ['ch-6050', 'ch-6070']),
              G('3485EZ', "Fabric Grid OctaPlus 6' — 50°", ['ch-6066', 'ch-6076']),
              G('3549EZ-40-40', 'Fabric Grid for S120 POP Bank — 40°', ['ch-1637'])]
    items += [mk(s, sku, n, 'Grid', 'Optics', fits=f, conf='maker', desc='Mounts straight on the fixture.') for s, sku, n, f in [
        ('ch-3314ez', '3314EZ', 'Direct Mount Grid for SkyPanel S30', ['ar-skypanel-s30-c']),
        ('ch-3324ez', '3324EZ', 'Direct Mount Grid for SkyPanel S60', ['ar-skypanel-s60-c', 'ar-skypanel-s60-pro']),
        ('ch-3334ez', '3334EZ', 'Direct Mount Grid for SkyPanel S120', ['ar-skypanel-s120-c']),
        ('ch-3364ez', '3364EZ', 'Direct Mount Grid for SkyPanel S360', ['ar-skypanel-s360-c']),
        ('ch-5104ez', '5104EZ', 'Direct Mount Grid for Vortex4', ['cs-vortex4', 'cs-vortex4-soft']),
        ('ch-5114ez', '5114EZ', 'Direct Mount Grid for Vortex8', ['cs-vortex8', 'cs-vortex8-soft']),
        ('ch-5124ez', '5124EZ', 'Direct Mount Grid for Vortex24', ['cs-vortex24', 'cs-vortex24-soft']),
        ('ch-3614ez', '3614EZ', 'Direct Mount Grid for LiteMat 1 — 40°', ['lg-lm-spectrum-1', 'lg-lm-plus-1']),
        ('ch-3624ez', '3624EZ', 'Direct Mount Grid for LiteMat 2 — 40°', ['lg-lm-spectrum-2', 'lg-lm-plus-2']),
        ('ch-3654ez', '3654EZ', 'Direct Mount Grid for LiteMat 2L — 40°', ['lg-lm-spectrum-2l', 'lg-lm-plus-2l']),
        ('ch-3634ez', '3634EZ', 'Direct Mount Grid for LiteMat 3 — 40°', ['lg-lm-spectrum-3', 'lg-lm-plus-3']),
        ('ch-3644ez', '3644EZ', 'Direct Mount Grid for LiteMat 4 — 40°', ['lg-lm-spectrum-4', 'lg-lm-plus-4']),
        ('ch-3684ez', '3684EZ', 'Direct Mount Grid for LiteMat 8 — 40°', ['lg-lm-spectrum-8', 'lg-lm-plus-8'])]]
    return items


def main():
    lights = set(re.findall(r"\bid: '([^']+)'", open(os.path.join(ROOT, 'data', 'lights.js'), encoding='utf-8').read()))
    dop, ch = dop_items(), chimera_items()
    for it in dop + ch:  # every light id named must be a real light
        for k in ('fits',):
            bad = [x for x in it.get(k, []) if x not in lights]
            assert not bad, (it['id'], bad)
        bad = [x for x in it.get('via', {}) if x not in lights]
        assert not bad, (it['id'], bad)
    ids = [i['id'] for i in dop + ch]
    assert len(ids) == len(set(ids)), 'duplicate ids'
    order = ['id', 'brand', 'name', 'sku', 'type', 'cat', 'fam', 'size', 'mount', 'needs', 'gives', 'frontRange', 'rangeConf', 'fits', 'via', 'for',
             'maxW', 'okSrc', 'conf', 'disc', 'incl', 'desc', 'img', 'url']
    def line(it):
        return '  ' + json.dumps({k: it[k] for k in order if k in it}, ensure_ascii=False, separators=(', ', ': ')) + ','
    out = ['/*',
           '  Light Scout — third-party modifier makers (DoPchoice, Chimera) and the parts that mount them.',
           '  GENERATED by tools/build-modifiers.py from tools/mod/*.json (read from dopchoice.com and chimeralighting.com',
           '  on 2026-12-09). Edit the script, not this file.',
           '',
           '  Beyond data/accessories.js fields: via (DoPchoice per-fixture part chains), needs/gives (Chimera ring styles),',
           '  frontRange/rangeConf (rings matched by front diameter), fam/size, incl, conf. See the script header.',
           '*/',
           'window.ACCESSORIES = (window.ACCESSORIES || []).concat([',
           '  // ───────────── DoPchoice ─────────────']
    out += [line(i) for i in sorted(dop, key=lambda i: (i['cat'], i['name']))]
    out += ['  // ───────────── Chimera ─────────────']
    out += [line(i) for i in ch]
    out += [']);', '']
    open(os.path.join(ROOT, 'data', 'modifiers.js'), 'w', encoding='utf-8').write('\n'.join(out))
    n_via = sum(1 for i in dop if i.get('via'))
    print(f'DoPchoice {len(dop)} items ({n_via} with per-fixture parts), Chimera {len(ch)} items')


if __name__ == '__main__':
    main()
