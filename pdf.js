/* Draws the customer PDF and reads artwork files.
   Nothing here ever receives cost, markup or profit. */
(function () {
  const W = 792, H = 612, M = 40;
  const NAVY = '#14304F', GRAY = '#6B7280', LIGHT = '#8D959F', INK = '#1F2937', RULE = '#DADDE1', PANEL = '#EEF1F4';
  const BAR = ['#6CC24A', '#CB333B', '#FDDA24', '#00629B'];
  const NOTE = 'Mockups are for visual reference. Printed colors may vary slightly.';
  const money = n => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

  function newDoc() {
    const d = new window.jspdf.jsPDF({ unit: 'pt', format: [W, H], orientation: 'landscape', compress: true });
    for (const [k, v] of Object.entries(window.POPPINS)) {
      d.addFileToVFS(k + '.ttf', v);
      d.addFont(k + '.ttf', 'Poppins', k);
    }
    return d;
  }

  function build(q) {
    const d = newDoc();
    const font = (w, z, c) => { d.setFont('Poppins', w); d.setFontSize(z); d.setTextColor(c); };
    const text = (s, x, y, w, z, c, o) => { font(w, z, c); d.text(String(s), x, y, o || {}); };
    const wrap = (s, w, z, width) => { font(w, z, INK); return d.splitTextToSize(String(s), width); };
    const box = (x, y, w, h, r, fill, stroke) => {
      if (fill) d.setFillColor(fill);
      if (stroke) { d.setDrawColor(stroke); d.setLineWidth(1); }
      d.roundedRect(x, y, w, h, r, r, fill && stroke ? 'FD' : fill ? 'F' : 'S');
    };
    const rule = (x1, y, x2) => { d.setDrawColor(RULE); d.setLineWidth(.7); d.line(x1, y, x2, y); };
    const right = { align: 'right' }, TOP = 58, BOTTOM = 566, PER_PAGE = 8;
    const clipped = [];
    // wraps text into the lines that fit, and records anything that had to be cut
    const lines = (s, w, z, width, max, name) => {
      const l = wrap(s, w, z, width);
      if (l.length > max) { clipped.push(name); return l.slice(0, Math.max(0, max)); }
      return l;
    };

    // the artwork for one item, as large as it fits in a panel
    function mockup(it, px, py, pw, ph, small) {
      const pad = small ? 9 : 22, gap = small ? 9 : 16, lab = small ? 14 : 27, z = small ? 6.5 : 8.5, pill = small ? 11 : 18;
      box(px, py, pw, ph, small ? 8 : 14, PANEL);
      const arts = it.sides.map(s => ({ label: s.label, img: s.img, r: s.img ? s.img.w / s.img.h : (it.w && it.h ? it.w / it.h : 1.4) }));
      const n = arts.length, iw = pw - pad * 2, ih = ph - pad * 2;
      const plan = across => {
        const cw = across ? (iw - gap * (n - 1)) / n : iw, ch = (across ? ih : (ih - gap * (n - 1)) / n) - lab;
        const sizes = arts.map(a => { const w = Math.min(cw, ch * a.r); return [w, w / a.r]; });
        return { across, cw, sizes, area: sizes.reduce((t, s) => t + s[0] * s[1], 0) };
      };
      let p = plan(false);
      if (n > 1) { const p2 = plan(true); if (p2.area > p.area) p = p2; }
      const blockH = p.across ? Math.max(...p.sizes.map(s => s[1])) + lab : p.sizes.reduce((t, s) => t + s[1] + lab, 0) + gap * (n - 1);
      let y = py + (ph - blockH) / 2;
      arts.forEach((a, k) => {
        const [w, h] = p.sizes[k];
        const x = p.across ? px + pad + k * (p.cw + gap) + (p.cw - w) / 2 : px + (pw - w) / 2;
        font('medium', z, NAVY);
        const lw = d.getTextWidth(a.label) + (small ? 12 : 22);
        box(x, y, lw, pill, pill / 2, '#FFFFFF');
        text(a.label, x + lw / 2, y + pill / 2 + z * .36, 'medium', z, NAVY, { align: 'center' });
        const iy = y + lab, sh = small ? 1.2 : 2.2;
        d.setFillColor('#D3D9DF'); d.rect(x + sh, iy + sh, w, h, 'F');
        d.setFillColor('#FFFFFF'); d.rect(x, iy, w, h, 'F');
        if (a.img) d.addImage(a.img.src, 'JPEG', x, iy, w, h, undefined, 'FAST');
        else if (w > 40) text('Artwork to come', x + w / 2, iy + h / 2 + 3, 'regular', Math.min(11, w / 9), LIGHT, { align: 'center' });
        if (!p.across) y += h + lab + gap;
      });
    }

    const terms = `A digital proof is provided for approval before printing. Quote valid for ${q.validDays} days.`;
    const sums = [['Subtotal', money(q.subtotal)]];
    if (q.discount) sums.push([`${q.discountLabel} (${q.discountPct}% off)`, '-' + money(q.discount), '#2E7D32']);
    sums.push(['Tax', 'TBD'], ['Shipping (if applicable)', 'TBD']);
    // subtotal, tax, shipping and the total bar; returns its height. Set draw to false to measure.
    function totals(x, y, w, draw) {
      const y0 = y;
      y += 10;
      sums.forEach(([label, amount, color]) => {
        const l = wrap(label, 'regular', 9.5, w - 85);
        if (draw) { l.forEach((t, i) => text(t, x + 2, y + i * 12, color ? 'medium' : 'regular', 9.5, color || INK)); text(amount, x + w - 2, y, 'medium', 9.5, color || INK, right); }
        y += 17 + (l.length - 1) * 12;
      });
      y -= 7;
      if (draw) {
        box(x, y, w, 46, 10, NAVY);
        text('Total', x + 14, y + 27.5, 'semibold', 12, '#FFFFFF');
        text(money(q.total), x + w - 14, y + 23, 'semibold', 16, '#FFFFFF', right);
        text('+ tax + shipping', x + w - 14, y + 36, 'regular', 8, '#FFFFFF', right);
      }
      return y + 46 - y0;
    }

    if (q.items.length === 1) {
      const it = q.items[0], pw = 478, x = M + pw + 24, cw = W - M - x;
      mockup(it, M, TOP + 2, pw, BOTTOM - TOP - 2, false);
      const tl = wrap(terms, 'regular', 8, cw), th = totals(0, 0, cw, false), endY = BOTTOM - tl.length * 11 - th - 6;
      totals(x, endY, cw, true);
      tl.forEach((l, i) => text(l, x, BOTTOM - (tl.length - 1 - i) * 11 - 1, 'regular', 8, GRAY));
      // tighten the details until they fit above the totals
      let k = 1, cut;
      const details = draw => {
        let y = TOP + 22, z = (it.name.length > 26 ? 16 : 20) * k;
        const put = (s, w, z, c, lead, max, o) => { const l = wrap(s, w, z, cw); if (l.length > max) cut = true; l.slice(0, max).forEach(t => { if (draw) text(t, x, y, w, z, c, o); y += lead; }); };
        put(it.name, 'semibold', z, NAVY, z * 1.2, 4);
        if (it.subtitle) put(it.subtitle, 'regular', 10 * k, GRAY, 14 * k, 3);
        y += 14 * k;
        it.specs.forEach(([label, v]) => {
          if (draw) text(label.toUpperCase(), x, y, 'medium', 6.8, GRAY, { charSpace: 1.2 });
          y += 14 * k; put(v, 'medium', 10.5 * k, INK, 13.5 * k, 3);
          if (draw) rule(x, y - 5 * k, W - M); y += 11.5 * k;
        });
        if (it.sample) put('Layout shown is a sample', 'regular', 8.5 * k, LIGHT, 13 * k, 1);
        if (it.note) put(it.note, 'regular', 8.8 * k, GRAY, 12 * k, Math.floor((endY - 6 - y) / (12 * k)) + 1);
        return y;
      };
      while (cut = false, (details(false) > endY || cut) && k > .8) k -= .04;
      cut = false; details(true);
      if (cut) clipped.push(it.name);
    } else {
      const pagesN = Math.ceil(q.items.length / PER_PAGE);
      for (let pg = 0; pg < pagesN; pg++) {
        if (pg) d.addPage([W, H], 'landscape');
        const set = q.items.slice(pg * PER_PAGE, (pg + 1) * PER_PAGE), last = pg === pagesN - 1;
        const tw = 300, th = last ? totals(0, 0, tw, false) : 0, end = BOTTOM - (last ? th + 10 : 0);
        const cols = set.length > 3 ? 2 : 1, rows = Math.ceil(set.length / cols), g = 10;
        const cw = (W - M * 2 - g * (cols - 1)) / cols, ch = Math.min(230, (end - TOP - g * (rows - 1)) / rows);
        const big = cols === 1, tight = ch < 110;
        set.forEach((it, i) => {
          const x = M + (i % cols) * (cw + g), y = TOP + Math.floor(i / cols) * (ch + g), mw = big ? 380 : 162;
          box(x, y, cw, ch, 9, '#FFFFFF', RULE);
          mockup(it, x + 6, y + 6, mw, ch - 12, true);
          const tx = x + mw + 18, w = x + cw - 12 - tx, nz = big ? 14 : tight ? 9.5 : ch > 150 ? 12 : 10.5, sz = big ? 9 : tight ? 7 : ch > 150 ? 8.5 : 7.5, lead = sz * 1.35, pz = big ? 18 : tight ? 12 : 14;
          let ty = y + (tight ? 16 : 22);
          const floor = y + ch - (tight ? 9 : 14); // price baseline
          const room = () => Math.floor((floor - pz - 1 - ty) / lead) + 1;
          lines(it.name, 'semibold', nz, w, 2, it.name).forEach(l => { text(l, tx, ty, 'semibold', nz, NAVY); ty += nz * 1.2; });
          text('Quantity: ' + it.qty, tx, ty, 'medium', sz, INK); ty += lead;
          [it.subtitle, it.line, it.note, it.sample && 'Layout shown is a sample'].filter(Boolean).forEach((s, j) =>
            lines(s, 'regular', sz, w, room(), it.name).forEach(l => { text(l, tx, ty, 'regular', sz, GRAY); ty += lead; }));
          text(money(it.price), x + cw - 14, floor, 'semibold', pz, NAVY, right);
        });
        if (last) {
          const ty = BOTTOM - th;
          totals(W - M - tw, ty, tw, true);
          wrap(terms, 'regular', 8.5, 392).forEach((l, i, all) => text(l, M, BOTTOM - (all.length - 1 - i) * 12 - 1, 'regular', 8.5, GRAY));
        }
      }
    }
    d.clipped = [...new Set(clipped)];

    // header and footer on every page
    const N = d.getNumberOfPages(), who = [q.customer && 'Prepared for ' + q.customer, q.date].filter(Boolean).join('  ·  ');
    for (let i = 1; i <= N; i++) {
      d.setPage(i);
      text('PRINT QUOTE · MOCKUPS & PRICING', M, 36, 'medium', 7.5, GRAY, { charSpace: 1.5 });
      text(who + (N > 1 ? `  ·  ${i} / ${N}` : ''), W - M, 36, 'medium', 9, INK, right);
      rule(M, 46, W - M);
      BAR.forEach((c, k) => { d.setFillColor(c); d.rect(k * W / 4, H - 8, W / 4 + .4, 8, 'F'); });
      text('Accent Printing & Design', M, 589, 'medium', 8.5, NAVY);
      text(NOTE, W - M, 589, 'regular', 7.5, LIGHT, right);
    }
    d.setProperties({ title: q.fileTitle, author: 'Accent Printing & Design' });
    return d;
  }

  /* ---- artwork ---- */
  const MAX = 1800;
  function toImage(source, w, h) {
    const k = Math.min(1, MAX / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.imageSmoothingQuality = 'high';
    g.drawImage(source, 0, 0, c.width, c.height);
    return { src: c.toDataURL('image/jpeg', .92), w: c.width, h: c.height };
  }

  const openPdf = data => pdfjsLib.getDocument({ data, isEvalSupported: false }).promise;

  // Returns {images:[front, back?], size:[w,h] in inches or null, pages}
  async function readArt(file) {
    const buf = new Uint8Array(await file.arrayBuffer());
    const isPdf = String.fromCharCode(...buf.slice(0, 1024)).includes('%PDF');
    if (!isPdf) {
      let bmp;
      try { bmp = await createImageBitmap(file); }
      catch (e) { throw new Error(`${file.name} can't be opened. Use a PDF, JPG or PNG.`); }
      return { images: [toImage(bmp, bmp.width, bmp.height)], size: null, pages: 1 };
    }
    let trims = [];
    try {
      const doc = await PDFLib.PDFDocument.load(buf.slice(), { updateMetadata: false });
      trims = doc.getPages().slice(0, 2).map(p => p.getTrimBox());
    } catch (e) { /* fall back to the full page */ }
    let pdf;
    try { pdf = await openPdf(buf.slice()); }
    catch (e) { throw new Error(`${file.name} can't be opened. It may be damaged or password protected.`); }
    const images = []; let size = null;
    for (let n = 1; n <= Math.min(2, pdf.numPages); n++) {
      const page = await pdf.getPage(n);
      const t = trims[n - 1];
      const one = page.getViewport({ scale: 1 });
      let r = [0, 0, one.width, one.height];
      if (t) {
        const v = one.convertToViewportRectangle([t.x, t.y, t.x + t.width, t.y + t.height]);
        r = [Math.min(v[0], v[2]), Math.min(v[1], v[3]), Math.max(v[0], v[2]), Math.max(v[1], v[3])];
      }
      const w = r[2] - r[0], h = r[3] - r[1], scale = MAX / Math.max(w, h);
      const c = document.createElement('canvas');
      c.width = Math.round(w * scale); c.height = Math.round(h * scale);
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: g, viewport: page.getViewport({ scale, offsetX: -r[0] * scale, offsetY: -r[1] * scale }) }).promise;
      images.push(toImage(c, c.width, c.height));
      if (n === 1) size = [w / 72, h / 72].map(v => Math.round(v * 1000) / 1000);
    }
    const pages = pdf.numPages;
    pdf.destroy();
    return { images, size, pages };
  }

  // Draws the finished PDF on screen, so the preview is the real thing.
  async function preview(doc, holder, stillWanted) {
    const pdf = await openPdf(new Uint8Array(doc.output('arraybuffer')));
    const width = Math.min(1800, Math.max(500, holder.clientWidth) * (window.devicePixelRatio || 1));
    const out = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const vp = page.getViewport({ scale: width / W });
      const c = document.createElement('canvas');
      c.width = vp.width; c.height = vp.height;
      c.setAttribute('role', 'img'); c.setAttribute('aria-label', `Quote page ${n} of ${pdf.numPages}`);
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      if (!stillWanted()) { pdf.destroy(); return; }
      out.push(c);
    }
    holder.replaceChildren(...out);
    pdf.destroy();
  }

  window.QuotePDF = { build, readArt, preview, money };
})();
