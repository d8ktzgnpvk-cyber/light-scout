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
    const photos = await Promise.all(doc.items.map((it) => (it.heading || it.group || it.loose || it.tot || doc.noPhotos ? null : photoJpeg(it.img))));
    const pages = []; let ops, y, annots;
    const newPage = () => { ops = []; annots = []; pages.push({ ops, annots }); y = H - M; };
    const text = (str, x, yy, size, { bold = false, color = '1b1c1f' } = {}) =>
      ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${rgb(color)} rg ${n(x)} ${n(yy)} Td ${pdfStr(str, bold)} Tj ET`);
    const rect = (x, yy, w, h, fill, stroke) => ops.push(`${fill ? rgb(fill) + ' rg ' : ''}${stroke ? rgb(stroke) + ' RG 0.6 w ' : ''}${n(x)} ${n(yy)} ${n(w)} ${n(h)} re ${fill && stroke ? 'B' : fill ? 'f' : 'S'}`);
    const ensure = (h) => { if (y - h < M + 24) newPage(); };
    newPage();

    // ── Layout: a request-for-quote order sheet. Quantities in one right-aligned column, full item names,
    //    black text on white with thin rules (it gets printed, faxed and copied into quoting systems).
    const INK = '17181b', SOFT = '55585f', FAINT = '8a8d94', RULE = 'd9dadf', HAIR = 'ececf0';
    const QX = M + 26;           // right edge of the quantity column
    const IX = M + 38;           // where item names start
    const pic = doc.noPhotos ? 0 : 30, NX = IX + (pic ? pic + 10 : 0);
    const GROUP_INK = { LED: '2f9a58', HMI: '2d8ac0', Tungsten: 'b8651f', Accessories: 'd08a10', 'Accessory totals': '6b6e76' };
    const hline = (x1, x2, yy, color = RULE, w = 0.6) => ops.push(`${rgb(color)} RG ${w} w ${n(x1)} ${n(yy)} m ${n(x2)} ${n(yy)} l S`);
    const qtyText = (q, yy, size, bold) => { const s = String(q); text(s, QX - widthOf(s, size, bold), yy, size, { bold, color: INK }); };
    const colHead = () => {
      text('QTY', QX - widthOf('QTY', 7.5, true), y, 7.5, { bold: true, color: FAINT });
      text('ITEM', IX, y, 7.5, { bold: true, color: FAINT });
      y -= 6; hline(M, W - M, y, INK, 0.8); y -= 2;
    };
    // Room left on this page; a new page repeats the running header and the column labels.
    const ensure2 = (h, withCols = true) => { if (y - h < M + 28) { newPage(); runHead(); if (withCols) { colHead(); y -= 14; } } };
    function runHead() {
      if (pages.length < 2) return;
      text(doc.runhead || doc.title, M, y - 2, 8.5, { bold: true, color: SOFT });
      y -= 10; hline(M, W - M, y, RULE); y -= 18;
    }

    // Header
    rect(0, H - 5, W, 5, 'ffb43c');
    text(doc.kicker || 'LIGHTING ORDER', M, y - 8, 8.5, { bold: true, color: 'a86a00' });
    y -= 32;
    for (const line of wrap(doc.title, 21, true, W - 2 * M)) { text(line, M, y, 21, { bold: true, color: INK }); y -= 25; }
    if (doc.subtitle) { text(doc.subtitle, M, y + 5, 10, { color: SOFT }); y -= 12; }
    y -= 10;

    // Quote details, compact: three short columns (the job, the production's contact, who prepared it).
    if (doc.details?.length) {
      const phone = (v) => { const d = String(v).replace(/\D/g, ''); const u = d.length === 11 && d[0] === '1' ? d.slice(1) : d;
        return u.length === 10 ? `(${u.slice(0, 3)}) ${u.slice(3, 6)}-${u.slice(6)}` : String(v); };
      const JOB = { 'Production company': '', 'PO number': 'PO #', 'Quote number': 'Quote #', 'Shoot dates': 'Shoot', 'Pickup date': 'Pickup', 'Pickup notes': 'Pickup notes',
        'Delivery date': 'Delivery', 'Delivery address': 'Deliver to', 'Delivery notes': 'Delivery notes' };
      const cols = [['JOB', []], ['PRODUCTION CONTACT', []], ['PREPARED BY', []]];
      doc.details.forEach(([k, v]) => {
        if (!v) return;
        if (k === 'Production contact') cols[1][1].push(['', v]);
        else if (k === 'Production email') cols[1][1].push(['', v]);
        else if (k === 'Production phone') cols[1][1].push(['', phone(v)]);
        else if (k === 'Prepared by') cols[2][1].push(['', v]);
        else if (k === 'Email') cols[2][1].push(['', v]);
        else if (k === 'Phone') cols[2][1].push(['', phone(v)]);
        else cols[0][1].push([k in JOB ? JOB[k] : k, v]);
      });
      const used = cols.filter(([, r]) => r.length), gap = 18, avail = W - 2 * M - gap * (used.length - 1);
      // The job column holds dates, so it gets more room when the contact columns are there too.
      const share = used.map(([h]) => (h === 'JOB' && used.length > 1 ? 1.45 : 1)), tot = share.reduce((a, b) => a + b, 0);
      const cw = share.map((f) => avail * f / tot), cx = cw.map((_, c) => M + cw.slice(0, c).reduce((a, b) => a + b + gap, 0));
      const laid = used.map(([h, rows], c) => [h, rows.flatMap(([lab, v]) => {
        const lw = lab ? widthOf(lab.toUpperCase(), 7, true) + 5 : 0;
        return wrap(String(v), 9.5, false, cw[c] - lw).map((l, j) => [j ? '' : lab, l, lw]);
      })]);
      const tallest = Math.max(...laid.map(([, ls]) => ls.length));
      hline(M, W - M, y, RULE); y -= 15;
      laid.forEach(([h, ls], c) => {
        const x = cx[c];
        text(h, x, y, 7, { bold: true, color: FAINT });
        ls.forEach(([lab, l, lw], j) => {
          const yy = y - 13 - j * 12.5;
          if (lab) text(lab.toUpperCase(), x, yy + 0.5, 7, { bold: true, color: SOFT });
          text(l, x + lw, yy, 9.5, { color: INK });
        });
      });
      y -= 13 + tallest * 12.5 + 4;
    }

    // Summary line: what the house sizes the quote from
    if (doc.summary?.length) {
      hline(M, W - M, y, RULE); y -= 20;
      let x = M;
      doc.summary.forEach(([big, small], i) => {
        if (i) { text('·', x, y, 12, { color: FAINT }); x += 12; }
        text(big, x, y, 13, { bold: true, color: INK }); x += widthOf(big, 13, true) + 4;
        text(small, x, y, 10, { color: SOFT }); x += widthOf(small, 10, false) + 10;
      });
      y -= 12; hline(M, W - M, y, RULE); y -= 22;
    } else y -= 6;

    // Alerts
    for (const a of doc.alerts || []) {
      const lines = wrap(a.text, 9.5, false, W - 2 * M - 20), h = lines.length * 12 + 12;
      ensure(h + 6);
      rect(M, y - h, W - 2 * M, h, a.kind === 'warn' ? 'fdecea' : 'fff4e0', a.kind === 'warn' ? 'f0b8b0' : 'f3d49b');
      lines.forEach((l, i) => text(l, M + 10, y - 16 - i * 12, 9.5, { color: a.kind === 'warn' ? '8a2a1c' : '6b4a00' }));
      y -= h + 6;
    }

    // Items
    const xobjs = [];
    const accRows = (acc) => (acc || []).map((m) => (typeof m === 'string' ? { t: m, q: '' } : m)).map((e) => {
      const ind = e.kid ? 30 : 14, w = W - M - (NX + ind);
      return { e, ind, lines: wrap(e.kid && e.ty ? `${e.t}` : e.t, e.kid ? 10 : 10.5, false, w) };
    });
    const accH = (rows) => rows.reduce((t, r) => t + r.lines.length * 13 + 2, 0);
    if (!doc.items[0]?.heading) colHead(); // a project PDF draws them under each package heading
    doc.items.forEach((it, i) => {
      if (it.heading) { // one package within a project
        const hl = wrap(it.heading, 14, true, W - 2 * M), nl = (it.lines || []).flatMap((m) => wrap(m, 9.5, false, W - 2 * M));
        ensure2(40 + hl.length * 17 + nl.length * 12.5 + 70, false);
        y -= i ? 16 : 6;
        hl.forEach((l) => { text(l, M, y - 4, 14, { bold: true, color: INK }); y -= 17; });
        nl.forEach((l) => { text(l, M, y - 4, 9.5, { color: SOFT }); y -= 12.5; });
        y -= 10; colHead(); return;
      }
      if (it.group) { // LED / HMI / Tungsten / Accessories: a bold label with a short coloured tick, count on the right
        ensure2(22 + 40);
        y -= i && !doc.items[i - 1].heading ? 14 : 12;
        rect(M, y - 4, 3, 13, GROUP_INK[it.group] || '6b6e76');
        text(it.group.toUpperCase(), M + 10, y, 9.5, { bold: true, color: INK });
        if (it.count) text(it.count, W - M - widthOf(it.count, 9, false), y, 9, { color: SOFT });
        y -= 7; hline(M, W - M, y, RULE); y -= 15;
        return;
      }
      if (it.tot) { // accessory totals: qty + full name, one line each
        const tl = wrap(it.title, 10.5, false, W - M - IX);
        ensure2(tl.length * 13 + 4);
        qtyText(it.qty, y, 10.5, true);
        tl.forEach((l) => { text(l, IX, y, 10.5, { color: INK }); y -= 13; });
        y -= 3; hline(IX, W - M, y + 9, HAIR, 0.5);
        return;
      }
      const rows = accRows(it.acc);
      if (it.loose) { // accessories not on a light: just the accessory rows
        rows.forEach((r) => {
          ensure2(r.lines.length * 13 + 2);
          if (r.e.q !== '') qtyText(r.e.q, y, 10.5, false);
          r.lines.forEach((l) => { text(l, IX, y, 10.5, { color: INK }); y -= 13; });
          y -= 2;
        });
        y -= 6; return;
      }
      const titleL = wrap(it.title, 12, true, W - M - NX);
      const metaL = (it.meta || []).flatMap((m) => wrap(m, 9.5, false, W - M - NX));
      const lineL = (it.lines || []).flatMap((m) => wrap(m, 9.5, false, W - M - NX));
      const headH = Math.max(pic, titleL.length * 14.5 + metaL.length * 12);
      const h = headH + 6 + accH(rows) + lineL.length * 12 + 10;
      // Keep a light with its accessories when it fits on one page; long ones may run on.
      ensure2(Math.min(h - 10, H - 2 * M - 120)); // the last 10pt is spacing after the block
      const top = y;
      qtyText(it.qty, y, 13, true);
      if (pic && photos[i]) {
        const name = 'Im' + i; xobjs.push({ name, ...photos[i] });
        ops.push(`q ${pic} 0 0 ${pic} ${IX} ${n(top + 10 - pic)} cm /${name} Do Q`);
      }
      let yy = y;
      titleL.forEach((l) => { text(l, NX, yy, 12, { bold: true, color: INK }); yy -= 14.5; });
      metaL.forEach((l) => { text(l, NX, yy + 1, 9.5, { color: SOFT }); yy -= 12; });
      y = Math.min(yy, top - pic + 4) - 4;
      rows.forEach((r, k) => {
        ensure2(r.lines.length * 13 + 2);
        const x = NX + r.ind;
        if (r.e.q !== '') qtyText(r.e.q, y, 10.5, false);
        if (r.e.kid) { // connector from the accessory above
          const cx = NX + 20, prevKid = k > 0 && rows[k - 1].e.kid;
          ops.push(`${rgb('b9bcc4')} RG 0.8 w ${n(cx)} ${n(y + (prevKid ? 12 : 9))} m ${n(cx)} ${n(y + 3)} l ${n(cx + 6)} ${n(y + 3)} l S`);
        } else text('+', NX + 3, y, 10.5, { bold: true, color: FAINT });
        r.lines.forEach((l, j) => {
          text(l, x, y, r.e.kid ? 10 : 10.5, { color: INK });
          if (j === r.lines.length - 1 && r.e.kid && r.e.ty) text(`  ${r.e.ty}`, x + widthOf(l, 10, false), y, 8.5, { color: FAINT });
          y -= 13;
        });
        y -= 2;
      });
      lineL.forEach((l) => { text(l, NX, y, 9.5, { color: SOFT }); y -= 12; });
      y -= 6; hline(IX, W - M, y + 8, HAIR, 0.5); y -= 4;
    });
    y -= 10;

    // Notes
    if (doc.notes) {
      const lines = wrap(doc.notes, 10.5, false, W - 2 * M);
      ensure2(30 + Math.min(lines.length, 6) * 14, false);
      text('NOTES', M, y, 8.5, { bold: true, color: SOFT }); y -= 6; hline(M, W - M, y, RULE); y -= 14;
      lines.forEach((l) => { ensure2(14, false); text(l, M, y, 10.5, { color: INK }); y -= 14; });
      y -= 10;
    }

    // Footers: source note on the left, page x of y on the right
    pages.forEach((p, i) => {
      const pg = `Page ${i + 1} of ${pages.length}`;
      p.ops.push(`${rgb(RULE)} RG 0.5 w ${M} 34 m ${W - M} 34 l S`);
      p.ops.push(`BT /F1 7.5 Tf ${rgb(FAINT)} rg ${M} 22 Td ${pdfStr('Lighting Order · specs from manufacturer data', false)} Tj ET`);
      p.ops.push(`BT /F2 8 Tf ${rgb(SOFT)} rg ${n(W - M - widthOf(pg, 8, true))} 22 Td ${pdfStr(pg, true)} Tj ET`);
      // The link back into the app sits in the last page's footer, so it never gets a page of its own.
      if (doc.link && i === pages.length - 1) {
        const label = doc.linkText || 'Open this order in Lighting Order', lx = M + widthOf('Lighting Order · specs from manufacturer data', 7.5, false) + 14;
        p.ops.push(`BT /F1 7.5 Tf ${rgb('1a5fd0')} rg ${n(lx)} 22 Td ${pdfStr(label, false)} Tj ET`);
        const lw = widthOf(label, 7.5, false);
        p.ops.push(`${rgb('1a5fd0')} RG 0.4 w ${n(lx)} 20.5 m ${n(lx + lw)} 20.5 l S`);
        p.annots.push({ rect: [lx, 18, lx + lw, 30], uri: doc.link });
      }
    });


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
    const info = add(`<< /Title ${pdfStr(doc.title)} /Producer (Lighting Order) >>`);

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
