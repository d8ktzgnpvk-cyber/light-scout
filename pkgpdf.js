/*
  Light Scout — tiny PDF writer for package sheets. No dependencies, works offline.
  window.PkgPDF.build(doc) -> Promise<Blob>
  doc = { title, subtitle, details: [[label, value]], noPhotos, stats: [[big, small]], alerts: [{ text, kind: 'info'|'warn' }],
          items: [{ img, title, lines: [text], meta: [text] }], notes, link, linkText }
  Uses the built-in Helvetica fonts (WinAnsi), so text is limited to Latin-1 plus a few typographic marks.
*/
(() => {
  const W = 612, H = 792, M = 40; // US Letter, points
  // Source band colours: [background, left bar, text]
  const GROUP_COLORS = { LED: ['e3f4e9', '2f9a58', '1d6b3b'], HMI: ['e2eff8', '2d8ac0', '1c5f87'], Tungsten: ['f8ebdd', 'b8651f', '8a4a14'], Accessories: ['fff3d6', 'f0a020', '7a4a00'], Other: ['eeeff2', '8a8d95', '45474d'] };

  // Helvetica / Helvetica-Bold advance widths for ASCII 32–126 (per 1000 em).
  const HV = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
  const HB = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
  const SPECIAL = { 0x2013: [0x96, 556], 0x2014: [0x97, 1000], 0x2022: [0x95, 350], 0x2019: [0x92, 222], 0x2018: [0x91, 222],
    0x201C: [0x93, 333], 0x201D: [0x94, 333], 0x2026: [0x85, 1000], 0xB7: [0xB7, 278], 0xD7: [0xD7, 584], 0xB0: [0xB0, 400], 0xB1: [0xB1, 584] };
  const SWAP = { '≥': '>=', '≤': '<=', '≈': '~', '→': '->', '←': '<-', '′': "'", '″': '"', '★': '*', '✓': '+', '−': '-', '↔': '<->', ' ': ' ' };

  // Text -> array of [byte, width] in WinAnsi.
  function glyphs(str, bold) {
    const out = [], tbl = bold ? HB : HV;
    for (const ch of String(str)) {
      if (SWAP[ch]) { for (const c of SWAP[ch]) out.push([c.charCodeAt(0), tbl[c.charCodeAt(0) - 32]]); continue; }
      const cp = ch.codePointAt(0);
      if (cp >= 32 && cp <= 126) out.push([cp, tbl[cp - 32]]);
      else if (SPECIAL[cp]) out.push(SPECIAL[cp]);
      else if (cp >= 0xA0 && cp <= 0xFF) out.push([cp, 556]);
      else if (cp === 10 || cp === 9) out.push([32, 278]);
      else out.push([63, 556]);
    }
    return out;
  }
  const widthOf = (str, size, bold) => glyphs(str, bold).reduce((s, g) => s + g[1], 0) * size / 1000;
  const pdfStr = (str, bold) => '(' + glyphs(str, bold).map(([b]) =>
    b === 40 || b === 41 || b === 92 ? '\\' + String.fromCharCode(b) : b > 126 ? '\\' + b.toString(8).padStart(3, '0') : String.fromCharCode(b)).join('') + ')';

  function wrap(str, size, bold, maxW) {
    const lines = [];
    for (const para of String(str).split('\n')) {
      let line = '';
      for (const word of para.split(/\s+/)) {
        if (!word) continue;
        const t = line ? line + ' ' + word : word;
        if (widthOf(t, size, bold) <= maxW || !line) line = t; else { lines.push(line); line = word; }
      }
      lines.push(line);
    }
    return lines;
  }

  // Product photo -> small JPEG on a light tile (photos are cut-outs meant for a dark UI).
  function photoJpeg(src, px = 180) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      const im = new Image();
      im.onload = () => {
        const c = document.createElement('canvas'); c.width = c.height = px;
        const g = c.getContext('2d');
        g.fillStyle = '#f1f1f3'; g.fillRect(0, 0, px, px);
        const s = Math.min((px * 0.9) / im.naturalWidth, (px * 0.9) / im.naturalHeight);
        const w = im.naturalWidth * s, h = im.naturalHeight * s;
        g.drawImage(im, (px - w) / 2, (px - h) / 2, w, h);
        const b64 = c.toDataURL('image/jpeg', 0.82).split(',')[1];
        const bin = atob(b64), bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        resolve({ bytes, w: px, h: px });
      };
      im.onerror = () => resolve(null);
      im.src = src;
    });
  }

  const rgb = (hex) => hex.match(/\w\w/g).map((h) => (parseInt(h, 16) / 255).toFixed(3)).join(' ');
  const n = (v) => +v.toFixed(2);

  async function build(doc) {
    const photos = await Promise.all(doc.items.map((it) => (it.heading || it.group || it.loose || doc.noPhotos ? null : photoJpeg(it.img))));
    const pages = []; let ops, y, annots;
    const newPage = () => { ops = []; annots = []; pages.push({ ops, annots }); y = H - M; };
    const text = (str, x, yy, size, { bold = false, color = '1b1c1f' } = {}) =>
      ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${rgb(color)} rg ${n(x)} ${n(yy)} Td ${pdfStr(str, bold)} Tj ET`);
    const rect = (x, yy, w, h, fill, stroke) => ops.push(`${fill ? rgb(fill) + ' rg ' : ''}${stroke ? rgb(stroke) + ' RG 0.6 w ' : ''}${n(x)} ${n(yy)} ${n(w)} ${n(h)} re ${fill && stroke ? 'B' : fill ? 'f' : 'S'}`);
    const ensure = (h) => { if (y - h < M + 24) newPage(); };
    newPage();

    // Header
    rect(0, H - 6, W, 6, 'ffb43c');
    text(doc.kicker || 'LIGHT PACKAGE', M, y - 10, 9, { bold: true, color: 'b87400' });
    y -= 36;
    for (const line of wrap(doc.title, 22, true, W - 2 * M)) { text(line, M, y, 22, { bold: true }); y -= 26; }
    if (doc.subtitle) { text(doc.subtitle, M, y + 4, 10, { color: '6b6e76' }); y -= 14; }
    y -= 10;

    // Production details: label / value rows in a light box
    if (doc.details?.length) {
      const lw = 118, vw = W - 2 * M - lw - 24;
      const rows = doc.details.map(([k, v]) => [k, wrap(String(v), 10, false, vw)]);
      const h = rows.reduce((t, [, vl]) => t + vl.length * 13 + 3, 0) + 14;
      ensure(h + 10);
      rect(M, y - h, W - 2 * M, h, 'f6f6f8', 'e2e3e8');
      let yy = y - 17;
      rows.forEach(([k, vl]) => {
        text(k.toUpperCase(), M + 12, yy, 8, { bold: true, color: '6b6e76' });
        vl.forEach((l, j) => text(l, M + 12 + lw, yy - j * 13, 10, { bold: j === 0 && /date|company/i.test(k) }));
        yy -= vl.length * 13 + 3;
      });
      y -= h + 14;
    }

    // Stat boxes
    if (doc.stats?.length) {
      const gap = 8, bw = (W - 2 * M - gap * (doc.stats.length - 1)) / doc.stats.length, bh = 50;
      doc.stats.forEach(([big, small], i) => {
        const x = M + i * (bw + gap);
        rect(x, y - bh, bw, bh, 'f6f6f8', 'e2e3e8');
        text(big, x + 10, y - 22, 16, { bold: true });
        wrap(small, 8.5, false, bw - 20).slice(0, 2).forEach((l, j) => text(l, x + 10, y - 35 - j * 10, 8.5, { color: '6b6e76' }));
      });
      y -= bh + 12;
    }

    // Alerts
    for (const a of doc.alerts || []) {
      const lines = wrap(a.text, 9.5, false, W - 2 * M - 20), h = lines.length * 12 + 12;
      ensure(h + 6);
      rect(M, y - h, W - 2 * M, h, a.kind === 'warn' ? 'fdecea' : 'fff4e0', a.kind === 'warn' ? 'f0b8b0' : 'f3d49b');
      lines.forEach((l, i) => text(l, M + 10, y - 16 - i * 12, 9.5, { color: a.kind === 'warn' ? '8a2a1c' : '6b4a00' }));
      y -= h + 6;
    }
    y -= 8;

    // Items
    const img = doc.noPhotos ? 0 : 58, tx = doc.noPhotos ? M : M + img + 14, tw = W - M - tx;
    const xobjs = [];
    if (!doc.items[0]?.heading && !doc.items[0]?.group) { text('FIXTURES', M, y, 9, { bold: true, color: '6b6e76' }); y -= 10; }
    doc.items.forEach((it, i) => {
      if (it.heading) { // section heading (e.g. one package within a project)
        const hl = wrap(it.heading, 14, true, W - 2 * M), nl = (it.lines || []).flatMap((m) => wrap(m, 9.5, false, W - 2 * M));
        ensure(40 + hl.length * 17 + nl.length * 12.5 + 70);
        if (i) y -= 14;
        hl.forEach((l) => { text(l, M, y - 4, 14, { bold: true, color: 'b87400' }); y -= 17; });
        nl.forEach((l) => { text(l, M, y - 4, 9.5, { color: '5c5f66' }); y -= 12.5; });
        y -= 8; return;
      }
      if (it.group) { // source band (LED / HMI / Tungsten / Accessories), tinted like the package list
        const c = GROUP_COLORS[it.group] || GROUP_COLORS.Other, bh = 22;
        ensure(bh + 80);
        if (i && !doc.items[i - 1].heading) y -= 6;
        rect(M, y - bh, W - 2 * M, bh, c[0]);
        ops.push(`${rgb(c[1])} rg ${n(M)} ${n(y - bh)} 3.5 ${bh} re f`);
        text(it.group.toUpperCase(), M + 12, y - 15, 9.5, { bold: true, color: c[2] });
        if (it.count) text(it.count, W - M - 10 - it.count.length * 5.4, y - 15, 9.5, { bold: true, color: c[2] });
        y -= bh; return;
      }
      const titleL = wrap(it.title, 12.5, true, tw);
      const metaL = (it.meta || []).flatMap((m) => wrap(m, 9.5, false, tw));
      const lineL = (it.lines || []).flatMap((m) => wrap(m, 9.5, false, tw));
      // Accessories added to this light: one per line, bold on a tinted band so they stand out.
      // Each entry is a string (older callers) or { t, kid, ty }: add-ons and rings sit indented under their
      // accessory with a connector, like the package list. Lines keep which entry they came from.
      const KID = 20;
      const accE = (it.acc || []).map((m) => (typeof m === 'string' ? { t: m } : m));
      const accL = accE.flatMap((e, ei) => wrap(e.kid ? `${e.t}${e.ty ? ` · ${e.ty}` : ''}` : `+ ${e.t}`, 9.5, !e.kid, tw - 12 - (e.kid ? KID : 0))
        .map((s, li) => ({ s, e, ei, first: li === 0 })));
      const accH = accL.length ? accL.length * 12.5 + 8 : 0;
      const h = Math.max(img, titleL.length * 15 + (metaL.length + lineL.length) * 12.5 + accH) + (doc.noPhotos ? 10 : 16);
      ensure(h);
      ops.push(`${rgb('e2e3e8')} RG 0.6 w ${M} ${n(y)} m ${W - M} ${n(y)} l S`);
      const top = y - 8;
      if (photos[i]) {
        const name = 'Im' + i; xobjs.push({ name, ...photos[i] });
        ops.push(`q ${img} 0 0 ${img} ${M} ${n(top - img)} cm /${name} Do Q`);
      } else if (img && !it.loose) rect(M, top - img, img, img, 'f1f1f3');
      let yy = top - 12;
      titleL.forEach((l) => { text(l, tx, yy, 12.5, { bold: true }); yy -= 15; });
      metaL.forEach((l) => { text(l, tx, yy, 9.5, { color: '5c5f66' }); yy -= 12.5; });
      if (accL.length) {
        rect(tx, yy - accH + 12.5 - 2, W - M - tx, accH - 2, 'fff3d6');
        ops.push(`${rgb('f0a020')} rg ${n(tx)} ${n(yy - accH + 12.5 - 2)} 2 ${n(accH - 2)} re f`);
        yy -= 2;
        accL.forEach(({ s, e, ei, first }, k) => {
          if (e.kid && first) { // connector: down from the line above, then across to this add-on
            const x = tx + 14, top = yy + 12.5 - 3, mid = yy + 3, prevKid = k > 0 && accL[k - 1].e.kid;
            ops.push(`${rgb('e0a040')} RG 0.9 w ${n(x)} ${n(prevKid ? top + 5 : top)} m ${n(x)} ${n(mid)} l ${n(x + 8)} ${n(mid)} l S`);
          }
          text(s, tx + 8 + (e.kid ? KID : 0), yy, 9.5, e.kid ? { color: '7a4a00' } : { bold: true, color: '7a4a00' }); yy -= 12.5;
        });
        yy -= 6;
      }
      lineL.forEach((l) => { text(l, tx, yy, 9.5, { color: '1b1c1f' }); yy -= 12.5; });
      y -= h;
    });
    ops.push(`${rgb('e2e3e8')} RG 0.6 w ${M} ${n(y)} m ${W - M} ${n(y)} l S`);
    y -= 18;

    // Notes
    if (doc.notes) {
      const lines = wrap(doc.notes, 10.5, false, W - 2 * M);
      ensure(30 + Math.min(lines.length, 6) * 14);
      text('NOTES', M, y, 9, { bold: true, color: '6b6e76' }); y -= 16;
      lines.forEach((l) => { ensure(14); text(l, M, y, 10.5); y -= 14; });
      y -= 10;
    }

    // Link back into the app
    if (doc.link) {
      ensure(30);
      const label = doc.linkText || 'Open this package in Light Scout';
      text(label, M, y, 10.5, { bold: true, color: '1a5fd0' });
      const lw = widthOf(label, 10.5, true);
      ops.push(`${rgb('1a5fd0')} RG 0.6 w ${M} ${n(y - 2)} m ${n(M + lw)} ${n(y - 2)} l S`);
      annots.push({ rect: [M, y - 4, M + lw, y + 11], uri: doc.link });
      y -= 20;
    }

    // Footers
    pages.forEach((p, i) => p.ops.push(`BT /F1 8 Tf ${rgb('9a9ca3')} rg ${M} 24 Td ${pdfStr(`Light Scout · page ${i + 1} of ${pages.length} · specs from manufacturer data, verify with your rental house`, false)} Tj ET`));

    // ---- serialise ----
    const enc = new TextEncoder();
    const chunks = []; const offsets = []; let len = 0;
    const push = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; chunks.push(b); len += b.length; };
    const objs = []; // index = obj number - 1
    const add = (body) => { objs.push(body); return objs.length; };
    const fontReg = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const fontBold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const imgRefs = xobjs.map((x) => add({ stream: x.bytes, dict: `/Type /XObject /Subtype /Image /Width ${x.w} /Height ${x.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode` }));
    const xobjDict = xobjs.length ? `/XObject << ${xobjs.map((x, i) => `/${x.name} ${imgRefs[i]} 0 R`).join(' ')} >>` : '';
    const pagesNum = objs.length + pages.length * 2 + pages.reduce((s, p) => s + p.annots.length, 0) + 1;
    const pageRefs = pages.map((p) => {
      const content = add({ stream: enc.encode(p.ops.join('\n')), dict: '' });
      const annRefs = p.annots.map((a) => add(`<< /Type /Annot /Subtype /Link /Rect [${a.rect.map(n).join(' ')}] /Border [0 0 0] /A << /S /URI /URI ${pdfStr(a.uri)} >> >>`));
      return add(`<< /Type /Page /Parent ${pagesNum} 0 R /MediaBox [0 0 ${W} ${H}] /Contents ${content} 0 R /Resources << /Font << /F1 ${fontReg} 0 R /F2 ${fontBold} 0 R >> ${xobjDict} >>${annRefs.length ? ` /Annots [${annRefs.map((r) => r + ' 0 R').join(' ')}]` : ''} >>`);
    });
    const pagesObj = add(`<< /Type /Pages /Kids [${pageRefs.map((r) => r + ' 0 R').join(' ')}] /Count ${pageRefs.length} >>`);
    if (pagesObj !== pagesNum) throw new Error('pdf object numbering');
    const catalog = add(`<< /Type /Catalog /Pages ${pagesObj} 0 R >>`);
    const info = add(`<< /Title ${pdfStr(doc.title)} /Producer (Light Scout) >>`);

    push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    objs.forEach((o, i) => {
      offsets[i] = len;
      if (typeof o === 'string') push(`${i + 1} 0 obj\n${o}\nendobj\n`);
      else { push(`${i + 1} 0 obj\n<< ${o.dict} /Length ${o.stream.length} >>\nstream\n`); push(o.stream); push('\nendstream\nendobj\n'); }
    });
    const xref = len;
    push(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}`);
    push(`trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(chunks, { type: 'application/pdf' });
  }

  window.PkgPDF = { build };
})();
