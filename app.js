/* Accent quotes. Prices and quotes are kept in this browser only. */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const view = $('#view');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const money = QuotePDF.money;
  const cents = n => Math.round((n + 1e-9) * 100) / 100;
  const has = v => v !== '' && v !== null && v !== undefined && isFinite(v);
  const count = n => Number(n).toLocaleString('en-US');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const niceDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }); };

  const style = document.createElement('style');
  style.textContent = [['regular', 400], ['medium', 500], ['semibold', 600]].map(([k, w]) =>
    `@font-face{font-family:Poppins;font-weight:${w};src:url(data:font/ttf;base64,${POPPINS[k]})}`).join('');
  document.head.append(style);

  /* ---------- storage ---------- */
  let dbp;
  const db = () => dbp ||= new Promise((ok, no) => {
    const r = indexedDB.open('accent-quotes', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('quotes', { keyPath: 'id' }); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  const tx = async (store, mode, fn) => {
    const t = (await db()).transaction(store, mode), r = fn(t.objectStore(store));
    return new Promise((ok, no) => { t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); });
  };
  let P = blankPrices(), quotes = [], cur = null, saveFailed = false;
  const saved = p => p.catch(() => {
    if (!saveFailed) toast("This browser isn't saving your work. Private windows and full storage can cause this. Download a backup from Prices.");
    saveFailed = true;
  });
  const savePrices = () => saved(tx('kv', 'readwrite', s => s.put(P, 'prices')));
  const saveQuote = q => { q.changed = Date.now(); return saved(tx('quotes', 'readwrite', s => s.put(q))); };

  function blankPrices() {
    return { papers: [], presses: [], finishing: [], settings: { labor: null, markup: null, discount: null, spoilPct: 5, spoilMin: 10, prepSimple: 5, prepComplex: 10, colorPress: '', bwPress: '', validDays: 30, box: null, boxL: null, boxW: null, boxH: null } };
  }
  const ready = () => P.papers.length && P.presses.length && has(P.settings.labor) && has(P.settings.markup);

  let toastT;
  function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 6000); }

  /* ---------- pricing ---------- */
  const dims = s => { const m = /([\d.]+)\s*["”]?\s*[x×]\s*([\d.]+)/i.exec(s || ''); return m && +m[1] && +m[2] ? [+m[1], +m[2]] : null; };
  const isParent = d => d && Math.min(...d) > 13.1;
  const E = 1e-6;
  function grid(sw, sh, w, h, gap, edge) { // best layout of w x h pieces on a sheet
    const one = (a, b, turned) => ({ c: Math.max(0, Math.floor((sw - 2 * edge + gap) / (a + gap) + E)), r: Math.max(0, Math.floor((sh - 2 * edge + gap) / (b + gap) + E)), a, b, turned });
    const x = one(w, h), y = one(h, w, true);
    return y.c * y.r > x.c * x.r ? y : x;
  }
  function layout(it) {
    const paper = P.papers.find(p => p.id === it.paper), pd = dims(paper && paper.size);
    const sheet = dims(it.sheet) || (pd ? (isParent(pd) ? [13, 19] : pd) : null);
    let perParent = 1;
    if (pd && sheet && isParent(pd)) { const g = grid(pd[0], pd[1], sheet[0], sheet[1], 0, 0); perParent = g.c * g.r; }
    const w = +it.w, h = +it.h;
    let g = null, auto = 1;
    if (sheet && w && h) {
      g = grid(sheet[0], sheet[1], w, h, it.bleed ? .25 : 0, .25);
      if (!(g.c * g.r)) { g = grid(sheet[0], sheet[1], w, h, 0, 0); if (g.c * g.r) g = { ...g, c: 1, r: 1 }; }
      auto = g.c * g.r;
    }
    return { paper, sheet, perParent, g, auto, up: has(it.up) && +it.up > 0 ? +it.up : auto };
  }
  const sidesOf = it => [it.front, it.back].filter(s => s && s !== 'none');

  function calc(it, many) {
    const S = P.settings, bad = [], note = [], L = layout(it), rows = [];
    const qty = +it.qty || 0, name = it.name || 'This item';
    if (!qty) bad.push('Enter a quantity.');
    if (!(+it.w && +it.h)) bad.push('Enter the finished size.');
    if (!it.paper) bad.push('Choose a paper.');
    else if (!L.paper) bad.push('The paper on this item was removed from Prices. Choose another.');
    else if (!has(L.paper.costM)) bad.push(`${L.paper.stock} has no price. Add it in Prices.`);
    if (L.sheet && +it.w && +it.h && !L.up) bad.push(`${it.w} x ${it.h} doesn't fit on a ${L.sheet.join(' x ')} sheet.`);
    if (L.paper && !L.perParent) bad.push(`A ${L.sheet.join(' x ')} press sheet can't be cut from ${L.paper.size}.`);
    const need = L.up ? Math.ceil(qty / L.up) : 0;
    const extra = has(it.spoil) ? +it.spoil : (need ? Math.max(+S.spoilMin || 0, Math.round(need * (+S.spoilPct || 0) / 100)) : 0);
    const sheets = need + extra;

    const each = L.paper && has(L.paper.costM) && L.perParent ? L.paper.costM / 1000 / L.perParent : 0;
    rows.push(['Paper', `${count(need)} + ${count(extra)} spoilage = ${count(sheets)} sheets x $${each.toFixed(4)}`, cents(sheets * each)]);
    if (L.paper && /estimate|confirm/i.test(L.paper.stock + ' ' + L.paper.notes)) note.push(`${L.paper.stock}: ${L.paper.notes || 'price is an estimate.'}`);

    const sides = sidesOf(it), color = sides.includes('color');
    const press = P.presses.find(p => p.id === (it.press || (color ? S.colorPress : S.bwPress)));
    if (!sides.length) bad.push('Choose what prints on the front or back.');
    else if (!press) bad.push('Choose a press.');
    else {
      const long = L.sheet && Math.max(...L.sheet) > 19.3;
      const rate = s => long && has(press.long) ? +press.long : has(press[s]) ? +press[s] : null;
      const rates = sides.map(rate);
      if (rates.includes(null)) bad.push(`${press.name} has no ${sides[rates.indexOf(null)] === 'color' ? 'color' : 'black'} click price. Choose another press or add it in Prices.`);
      if (long && !has(press.long)) note.push(`${press.name} has no long-sheet click price, so the regular one is used.`);
      const cost = cents(sheets * rates.reduce((a, b) => a + (b || 0), 0));
      rows.push(['Clicks', `${press.name}, ${count(sheets * sides.length)} at ${[...new Set(rates.map(r => '$' + (r || 0)))].join(' and ')}`, cost]);
    }

    const rate = +S.labor || 0;
    const autoPrep = many || it.finishing.length > 1 || sheets > 20 ? +S.prepComplex : +S.prepSimple;
    const prep = has(it.prep) ? +it.prep : autoPrep || 0;
    rows.push(['Prepress', `${prep} min`, cents(prep / 60 * rate)]);
    it.finishing.forEach(f => {
      if (!has(f.minutes)) bad.push(`Enter the minutes for ${f.name || 'the finishing step'}.`);
      rows.push([f.name || 'Finishing', `${+f.minutes || 0} min`, cents((+f.minutes || 0) / 60 * rate)]);
    });
    if (has(it.other) && +it.other) rows.push([it.otherName || 'Other cost', '', cents(+it.other)]);

    const cost = cents(rows.reduce((t, r) => t + r[2], 0));
    return { L, need, extra, sheets, rows, cost, autoPrep, press, bad: bad.map(b => [name, b]), note };
  }
  /* Boxes: pieces in a layer x (box height / paper thickness). Items share boxes, stacked in layers.
     Folded pieces use the folded size and the number of layers in the fold. */
  function pack(it, L) {
    const S = P.settings, B = [+S.boxL, +S.boxW, +S.boxH], qty = +it.qty || 0, flat = [+it.w, +it.h];
    if (!qty || !flat[0] || !flat[1] || !L.paper) return null;
    if (!B.every(Boolean)) return { why: 'Add the box size in Prices.' };
    if (!has(L.paper.thick) || !+L.paper.thick) return { why: `Add a thickness for ${L.paper.stock} in Prices, or type the number of boxes.` };
    const d = it.folded ? dims(it.folded) : flat;
    if (!d) return { why: 'Write the folded size like 3.67 x 8.5, or type the number of boxes.' };
    const plies = it.folded ? Math.max(1, Math.round(flat[0] * flat[1] / (d[0] * d[1]))) : 1;
    const g = grid(B[0] + .03, B[1] + .03, d[0], d[1], 0, 0), stacks = g.c * g.r;
    if (!stacks) return { why: `${d.join(' x ')} doesn't fit flat in a ${B.join(' x ')} box. Type the number of boxes.` };
    const thick = +L.paper.thick * plies, perStack = Math.floor(B[2] / thick + E);
    if (!perStack) return { why: 'This is thicker than the box. Type the number of boxes.' };
    return { stacks, perStack, perBox: stacks * perStack, fill: Math.ceil(qty / stacks) / perStack };
  }
  function total(q) {
    const items = q.items.map(it => calc(it, q.items.length > 1));
    const markup = has(q.markup) ? +q.markup : +P.settings.markup || 0;
    items.forEach((c, i) => c.price = has(q.items[i].price) ? cents(+q.items[i].price) : cents(c.cost * (1 + markup / 100)));
    const cost = cents(items.reduce((t, c) => t + c.cost, 0)), pct = has(q.discount) ? +q.discount : 0;
    // Packaging is charged per box after markup, and folded into the item prices the customer sees.
    const packs = q.items.map((it, i) => pack(it, items[i].L)), bad = [];
    const fill = packs.every(p => p && p.fill) ? packs.reduce((t, p) => t + p.fill, 0) : 0, autoBoxes = Math.ceil(fill - E);
    const boxes = has(q.boxes) ? +q.boxes : autoBoxes;
    if (has(q.boxes) ? boxes < 1 || boxes % 1 : !boxes) {
      const why = [...new Set(packs.map(p => p && p.why).filter(Boolean))];
      if (has(q.boxes)) bad.push(['Packaging', 'Enter a whole number of boxes, 1 or more.']);
      else why.forEach(w => bad.push(['Packaging', w]));
    }
    if (!has(P.settings.box)) bad.push(['Packaging', 'Add the price per box in Prices.']);
    const packaging = cents(boxes * (+P.settings.box || 0));
    const weights = fill ? packs.map(p => p.fill) : items.map(c => c.price || 1), all = weights.reduce((a, b) => a + b, 0);
    let left = packaging;
    items.forEach((c, i) => { const part = i === items.length - 1 ? left : Math.min(left, cents(packaging * weights[i] / all)); left = cents(left - part); c.shown = cents(c.price + part); });
    const subtotal = cents(items.reduce((t, c) => t + c.shown, 0)), off = cents(subtotal * pct / 100), pays = cents(subtotal - off);
    return { items, markup, cost: cents(cost + packaging), subtotal, pct, off, boxes, packs, fill, autoBoxes, packaging, bad, total: pays, profit: cents(pays - cost - packaging) };
  }

  /* ---------- quotes ---------- */
  const newItem = () => {
    const cut = P.finishing.find(f => /guillotine/i.test(f.name));
    return { id: uid(), name: '', subtitle: '', qty: '', w: '', h: '', folded: '', paper: '', paperName: '', front: 'color', back: 'color', press: '', bleed: true, up: '', sheet: '', spoil: '', prep: '', finishing: cut ? [{ name: cut.name, minutes: cut.minutes }] : [], other: '', otherName: '', price: '', note: '', sample: false, labels: 'fb', art: [null, null] };
  };
  const newQuote = () => ({ id: uid(), customer: '', date: today(), markup: '', discount: '', discountLabel: 'Friends & Family discount', boxes: '', items: [newItem()], changed: Date.now(), sent: null });
  const title = q => q.items.map(i => i.name).filter(Boolean).join(', ') || 'Untitled quote';

  const inkWords = { color: 'Full color', bw: 'Black ink' }, inkNum = { color: 4, bw: 1, none: 0 };
  function printing(it) {
    const f = it.front, b = it.back, n = ` (${inkNum[f]}/${inkNum[b]})`;
    if (f === 'none' && b === 'none') return 'Not printed';
    if (f === b) return inkWords[f] + ', both sides' + n;
    if (b === 'none') return inkWords[f] + ', front only' + n;
    if (f === 'none') return inkWords[b] + ', back only' + n;
    return `${inkWords[f]} front, ${inkWords[b].toLowerCase()} back${n}`;
  }
  const plainFinish = n => /cut/i.test(n) ? 'Cut to size' : n.replace(/\s*\(.*\)/, '');
  function forCustomer(q, T) { // only what the customer may see
    return {
      customer: q.customer, date: niceDate(q.date || today()), fileTitle: fileName(q), validDays: +P.settings.validDays || 30,
      subtotal: T.subtotal, discount: T.off, discountPct: T.pct, discountLabel: q.discountLabel || 'Discount', total: T.total,
      items: q.items.map((it, i) => {
        const size = +it.w && +it.h ? `${+it.w}" x ${+it.h}"` : '', paper = it.paperName || (T.items[i].L.paper || {}).customer || (T.items[i].L.paper || {}).stock || '';
        const fin = [...new Set(it.finishing.map(f => plainFinish(f.name)).filter(Boolean))].map((x, j) => j ? x[0].toLowerCase() + x.slice(1) : x).join(', ');
        const labels = it.labels === 'oi' ? ['Outside', 'Inside'] : ['Front', 'Back'];
        const sides = [];
        if (it.front !== 'none' || it.back === 'none') sides.push({ label: labels[0], img: it.art[0] });
        if (it.back !== 'none') sides.push({ label: labels[1], img: it.art[1] });
        const specs = [['Quantity', it.qty ? count(it.qty) : ''], [it.folded ? 'Flat size' : 'Finished size', size], ['Folded size', it.folded], ['Printing', printing(it)], ['Paper', paper], ['Finishing', fin]].filter(s => s[1]);
        return {
          name: it.name || 'Untitled item', subtitle: it.subtitle, qty: it.qty ? count(it.qty) : '0', w: +it.w, h: +it.h, sides, specs, note: it.note, sample: it.sample, price: T.items[i].shown,
          line: [size && (it.folded ? `${size} flat, folds to ${it.folded}` : size), printing(it), paper, fin].filter(Boolean).join(' · ')
        };
      })
    };
  }
  const fileName = q => [q.customer, title(q), 'Quote'].filter(Boolean).join(' ').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 90);

  /* ---------- screens ---------- */
  function nav(where) {
    flush();
    document.querySelectorAll('.top nav button').forEach(b => b.classList.toggle('on', b.dataset.go === where));
    if (where !== 'editor') cur = null;
    window.scrollTo(0, 0);
    ({ quotes: listView, prices: pricesView, editor: editorView })[where]();
  }
  const startBox = () => ready() ? '' : `<div class="start"><p><b>Load your price file to start.</b> Paper, click and labor prices aren't stored on this website, so each browser needs the file once. You can also type them in under Prices.</p><button class="btn main" data-act="load">Load price file</button></div>`;

  function listView() {
    const qs = [...quotes].sort((a, b) => b.changed - a.changed);
    view.innerHTML = `<div class="page">${startBox()}<div class="head"><h1>Quotes</h1><button class="btn main" data-act="new">New quote</button></div>
    ${qs.length ? `<table class="list"><thead><tr><th>Job</th><th>Customer</th><th class="opt">Date</th><th class="num">Total</th><th></th></tr></thead><tbody>${qs.map(q => {
      const T = total(q), ok = !T.bad.length && !T.items.some(c => c.bad.length);
      return `<tr><td><button class="open" data-act="open" data-id="${q.id}">${esc(title(q))}</button></td><td>${esc(q.customer)}</td><td class="opt">${esc(niceDate(q.date || today()))}</td><td class="num">${q.sent ? money(q.sent.total) : ok ? money(T.total) : '<span class="muted">Not finished</span>'}</td><td><div class="acts"><button class="link" data-act="copy" data-id="${q.id}">Copy</button><button class="link del" data-act="delquote" data-id="${q.id}">Delete</button></div></td></tr>`;
    }).join('')}</tbody></table>` : `<p class="muted">No quotes yet. Start one and drop in the customer's artwork to see the mockup.</p>`}</div>`;
  }

  const val = (k, v, extra = '') => `data-k="${k}" value="${esc(v)}" ${extra}`;
  const num = 'type="number" min="0" step="any" inputmode="decimal"';
  const opts = (list, v) => list.map(([k, t]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(t)}</option>`).join('');
  const f = (cls, label, body, small = '') => `<label class="f ${cls}"><span>${label}</span>${body}${small && `<small>${small}</small>`}</label>`;

  let openMore = new Set(), costsOpen = false;
  function itemForm(it, i, n) {
    const k = s => `items.${i}.${s}`, ink = [['color', 'Full color'], ['bw', 'Black only'], ['none', 'Blank']];
    const cats = [...new Set(P.papers.map(p => p.category || 'Other'))];
    const lab = it.labels === 'oi' ? ['Outside', 'Inside'] : ['Front', 'Back'];
    return `<section class="item" data-i="${i}">
      <div class="head"><h2>${n > 1 ? `Item ${i + 1}` : 'Item'}</h2><button class="link" data-act="copyitem">Copy item</button>${n > 1 ? '<button class="link del" data-act="delitem">Remove item</button>' : ''}</div>
      <div class="arts">${[0, 1].map(s => `<div class="art" data-side="${s}">${it.art[s] ? `<img alt="${lab[s]} artwork" src="${it.art[s].src}"><div><button class="link" data-act="art">Replace ${lab[s].toLowerCase()}</button> &nbsp; <button class="link del" data-act="delart">Remove</button></div>` : `<button class="btn" data-act="art">Add ${lab[s].toLowerCase()} artwork</button><span class="hint">${s ? 'PDF, JPG or PNG' : 'A 2-page PDF fills both sides'}</span>`}</div>`).join('')}</div>
      <p class="sec">What it is</p>
      <div class="grid">
        ${f('f4', 'Product name', `<input ${val(k('name'), it.name)} placeholder="Postcards">`)}
        ${f('f2', 'Quantity', `<input ${num} ${val(k('qty'), it.qty)}>`)}
        ${f('', 'Short description, optional', `<input ${val(k('subtitle'), it.subtitle)}>`)}
        ${f('f2', it.folded ? 'Flat width, in' : 'Width, in', `<input ${num} ${val(k('w'), it.w)}>`)}
        ${f('f2', it.folded ? 'Flat height, in' : 'Height, in', `<input ${num} ${val(k('h'), it.h)}>`)}
        ${f('f2', 'Folds to', `<input ${val(k('folded'), it.folded)} placeholder="Doesn't fold">`)}
      </div>
      <p class="sec">Paper and printing</p>
      <div class="grid">
        ${f('', 'Paper', `<select data-k="${k('paper')}" data-re><option value="">Choose a paper</option>${cats.map(c => `<optgroup label="${esc(c)}">${P.papers.filter(p => (p.category || 'Other') === c).map(p => `<option value="${p.id}" ${p.id === it.paper ? 'selected' : ''}>${esc(p.stock)}${has(p.costM) ? '' : ' (no price)'}</option>`).join('')}</optgroup>`).join('')}</select>`)}
        ${f('', 'Paper name the customer sees', `<input ${val(k('paperName'), it.paperName)} data-ph="paperName">`)}
        ${f('f3', lab[0], `<select data-k="${k('front')}">${opts(ink, it.front)}</select>`)}
        ${f('f3', lab[1], `<select data-k="${k('back')}">${opts(ink, it.back)}</select>`)}
        ${f('', 'Press', `<select data-k="${k('press')}">${opts([['', 'Usual press for this job'], ...P.presses.map(p => [p.id, p.name])], it.press)}</select>`)}
      </div>
      <div class="sheet"><svg viewBox="0 0 150 110" data-sheet aria-hidden="true"></svg><div><p data-sheettext></p>
        <label class="check"><input type="checkbox" data-k="${k('bleed')}" ${it.bleed ? 'checked' : ''}> Artwork bleeds</label></div></div>
      <div class="grid" style="margin-top:14px">
        ${f('f2', 'Number up', `<input ${num} ${val(k('up'), it.up)} data-ph="up">`)}
        ${f('f2', 'Press sheet', `<input ${val(k('sheet'), it.sheet)} data-ph="sheet">`)}
        ${f('f2', 'Extra sheets', `<input ${num} ${val(k('spoil'), it.spoil)} data-ph="spoil">`)}
      </div>
      <p class="hint">Leave these blank to use the gray numbers.</p>
      <p class="sec">Finishing</p>
      ${it.finishing.map((x, j) => `<div class="fin" data-j="${j}"><input aria-label="Finishing step" list="fins" ${val(k(`finishing.${j}.name`), x.name, 'data-fin')}><div class="withunit"><input aria-label="Minutes" ${num} ${val(k(`finishing.${j}.minutes`), x.minutes)}><em>min</em></div><button class="link del" data-act="delfin" aria-label="Remove ${esc(x.name)}">Remove</button></div>`).join('')}
      <button class="link" data-act="addfin">Add finishing step</button>
      <details class="more" data-more="${it.id}" ${openMore.has(it.id) ? 'open' : ''}><summary>Notes, other costs and price override</summary><div class="grid">
        ${f('', 'Note to customer, shown beside the mockup', `<textarea data-k="${k('note')}">${esc(it.note)}</textarea>`)}
        ${f('f3', 'Side labels', `<select data-k="${k('labels')}" data-re>${opts([['fb', 'Front and back'], ['oi', 'Outside and inside']], it.labels)}</select>`)}
        ${f('f3', 'Prepress minutes', `<input ${num} ${val(k('prep'), it.prep)} data-ph="prep">`)}
        ${f('f4', 'Other cost, such as outside work', `<input ${val(k('otherName'), it.otherName)}>`)}
        ${f('f2', 'Cost, $', `<input ${num} ${val(k('other'), it.other)}>`)}
        ${f('', 'Price override, $', `<input ${num} ${val(k('price'), it.price)} data-ph="price">`, 'Replaces the marked-up price for this item. Packaging is added to it.')}
        <label class="f check"><input type="checkbox" data-k="${k('sample')}" ${it.sample ? 'checked' : ''}> Say “Layout shown is a sample”</label>
      </div></details></section>`;
  }

  function editorView() {
    const q = cur;
    view.innerHTML = `<div class="editor"><div class="form">${startBox()}
      <div class="head"><h1>${q.sent ? 'Edit quote' : 'Quote'}</h1><button class="link" data-go="quotes">All quotes</button></div>
      <div class="grid">
        ${f('f4', 'Customer', `<input ${val('customer', q.customer)}>`)}
        ${f('f2', 'Boxes', `<input type="number" min="1" step="1" inputmode="numeric" ${val('boxes', q.boxes ?? '')} data-boxes>`)}
        ${f('f3', 'Date', `<input type="date" ${val('date', q.date)}>`)}
        ${f('f3', 'Markup, %', `<input ${num} ${val('markup', q.markup)} placeholder="${esc(P.settings.markup ?? '')}">`)}
        ${f('f3', 'Discount, %', `<input ${num} ${val('discount', q.discount)} placeholder="None">`)}
        ${f('f3', 'Discount name', `<input ${val('discountLabel', q.discountLabel)}>`)}
      </div>
      ${q.items.map((it, i) => itemForm(it, i, q.items.length)).join('')}
      <p style="margin-top:28px"><button class="btn" data-act="additem">Add another item</button></p>
      <datalist id="fins">${P.finishing.map(x => `<option value="${esc(x.name)}">`).join('')}</datalist>
    </div><aside class="side"><div id="sum"></div><div id="clip"></div><div id="pages"></div></aside></div>`;
    refresh(true);
  }

  function drawSheet(svg, c) {
    const { sheet, g, up, auto } = c.L;
    if (!sheet || !g || !g.a) { svg.innerHTML = ''; return; }
    // landscape sheet on screen
    const flip = sheet[1] > sheet[0], SW = flip ? sheet[1] : sheet[0], SH = flip ? sheet[0] : sheet[1];
    const k = Math.min(146 / SW, 106 / SH), ox = (150 - SW * k) / 2, oy = (110 - SH * k) / 2;
    const C = flip ? g.r : g.c, R = flip ? g.c : g.r, a = (flip ? g.b : g.a), b = (flip ? g.a : g.b);
    const gx = C > 1 ? Math.min(.25, (SW - C * a) / (C - 1)) : 0, gy = R > 1 ? Math.min(.25, (SH - R * b) / (R - 1)) : 0;
    const x0 = (SW - C * a - (C - 1) * gx) / 2, y0 = (SH - R * b - (R - 1) * gy) / 2;
    let s = `<rect x="${ox}" y="${oy}" width="${SW * k}" height="${SH * k}" fill="#fff" stroke="#14304f"/>`, n = 0;
    if (C * R <= 400) for (let r = 0; r < R; r++) for (let q = 0; q < C; q++) {
      const on = n++ < up;
      s += `<rect x="${ox + (x0 + q * (a + gx)) * k}" y="${oy + (y0 + r * (b + gy)) * k}" width="${Math.max(1, a * k - 1)}" height="${Math.max(1, b * k - 1)}" fill="${on ? '#00629b' : '#fff'}" stroke="${on ? 'none' : '#98a5b2'}"/>`;
    }
    svg.innerHTML = s;
  }

  let previewT, seq = 0, T;
  function refresh(now) {
    const q = cur; if (!q) return;
    T = total(q);
    const bad = [...T.items.flatMap(c => c.bad), ...T.bad], notes = T.items.flatMap(c => c.note);
    document.querySelectorAll('.item').forEach((el, i) => {
      const c = T.items[i], it = q.items[i], L = c.L;
      const ph = { up: L.auto || '', sheet: L.sheet ? L.sheet.join(' x ') : '', spoil: c.extra, prep: c.autoPrep, price: has(it.price) ? '' : c.price.toFixed(2), paperName: (L.paper || {}).customer || 'Same as the paper' };
      el.querySelectorAll('[data-ph]').forEach(x => x.placeholder = ph[x.dataset.ph]);
      drawSheet($('[data-sheet]', el), c);
      $('[data-sheettext]', el).textContent = L.sheet && +it.w && +it.h ? (L.up ? `${L.up} up on ${L.sheet.join(' x ')}. ${count(c.sheets)} press sheets${L.perParent > 1 ? `, cut ${L.perParent} per ${L.paper.size}` : ''}.` + (has(it.up) && +it.up > L.auto ? ` Only ${L.auto} up fits by the numbers, so check this.` : '') : "Doesn't fit on this sheet.") : L.paper && !L.sheet ? 'Runs one at a time.' : 'Choose a paper and size to see the press sheet.';
    });
    $('[data-boxes]').placeholder = T.autoBoxes || '';
    if (!T.bad.length && !has(q.boxes) && T.fill / T.boxes > .9) notes.push(`Boxes are ${Math.round(T.fill / T.boxes * 100)}% full by the numbers, so check whether you need one more.`);
    const changed = q.sent && !bad.length && Math.abs(q.sent.total - T.total) > .004;
    const who = q.items.length > 1;
    costsOpen = $('.costs')?.open ?? costsOpen;
    $('#sum').innerHTML = `<div class="money"><div class="total"><span>Customer pays, + tax + shipping</span><b>${bad.length ? '–' : money(T.total)}</b></div><div><span>Our cost</span><b>${bad.length ? '–' : money(T.cost)}</b></div><div><span>Profit</span><b>${bad.length ? '–' : money(T.profit)}</b></div><button class="btn main" data-act="download" ${bad.length ? 'disabled' : ''}>Download quote PDF</button></div>
      ${bad.length ? `<ul class="fix">${bad.map(([n, b]) => `<li>${who ? `<b>${esc(n)}:</b> ` : ''}${esc(b)}</li>`).join('')}</ul>` : ''}
      ${notes.length || changed ? `<ul class="fix note">${changed ? `<li>Last downloaded at ${money(q.sent.total)} on ${esc(niceDate(q.sent.date))}. It now comes to ${money(T.total)}.</li>` : ''}${notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
      <details class="costs" ${costsOpen ? 'open' : ''}><summary>Cost breakdown, not on the customer PDF</summary>${T.items.map((c, i) => `<table><caption>${esc(q.items[i].name || 'Item ' + (i + 1))}</caption>${c.rows.map(r => `<tr><td>${esc(r[0])}</td><td class="muted">${esc(r[1])}</td><td>${money(r[2])}</td></tr>`).join('')}<tr class="sum"><td>Cost</td><td></td><td>${money(c.cost)}</td></tr><tr class="sum"><td>Price</td><td class="muted">${has(q.items[i].price) ? 'Set by hand' : T.markup + '% markup'}${+q.items[i].qty ? `, $${(c.price / q.items[i].qty).toFixed(4)} each` : ''}</td><td>${money(c.price)}</td></tr></table>`).join('')}<table><caption>Packaging</caption>${T.packs.map((p, i) => p && p.fill ? `<tr><td>${esc(q.items[i].name || 'Item ' + (i + 1))}</td><td class="muted">${p.stacks} ${p.stacks === 1 ? 'stack' : 'stacks'} x ${count(p.perStack)} high = ${count(p.perBox)} per box</td><td></td></tr>` : '').join('')}<tr><td>${count(T.boxes)} ${T.boxes === 1 ? 'box' : 'boxes'}</td><td class="muted">$${esc(P.settings.box ?? 0)} each, not marked up, included in the item prices${T.fill && !has(q.boxes) ? `, ${Math.round(T.fill / T.boxes * 100)}% full` : ''}</td><td>${money(T.packaging)}</td></tr></table></details>`;
    clearTimeout(previewT);
    const id = ++seq;
    previewT = setTimeout(async () => {
      const holder = $('#pages'); if (!holder || !cur) return;
      try {
        const doc = QuotePDF.build(forCustomer(cur, T));
        $('#clip').innerHTML = doc.clipped.length ? `<ul class="fix"><li>Some text doesn't fit on the page for ${esc(doc.clipped.join(', '))}. Shorten the note or description.</li></ul>` : '';
        await QuotePDF.preview(doc, holder, () => id === seq);
      }
      catch (e) { console.error(e); if (id === seq) holder.innerHTML = '<p>The preview couldn\'t be drawn. Try replacing the artwork.</p>'; }
    }, now ? 0 : 350);
  }

  /* prices screen */
  const showM = v => has(v) ? String(Math.round(v * 1e5) / 1e5) : '';
  const each = p => has(p.costM) ? '$' + (p.costM / 1000).toFixed(4) : 'Needs price';
  const table = (key, cols, w, x = () => '') => `<div class="scroll"><table class="tbl" style="--w:${w}px"><thead><tr>${cols.map(c => `<th class="${c[2] ? 'n' : ''}" ${c[3] ? `style="width:${c[3]}px"` : ''}>${c[1]}</th>`).join('')}<th></th></tr></thead><tbody data-table="${key}">${P[key].map((r, i) => `<tr data-id="${r.id}" class="${key === 'papers' && !has(r.costM) ? 'blank' : ''}">${cols.map(c => c[0] === 'each' ? `<td class="ro" data-each>${each(r)}</td>` : `<td class="${c[2] ? 'n' : ''} ${c[0] === 'costM' ? 'cost' : ''}"><input aria-label="${c[1]}" ${c[2] ? num : ''} ${c[0] === 'updated' ? 'type="date"' : ''} data-p="${key}.${i}.${c[0]}" value="${esc(c[2] ? showM(r[c[0]]) : r[c[0]])}"></td>`).join('')}<td class="x"><button class="link del" data-act="delrow" data-key="${key}" data-i="${i}">Remove</button></td></tr>`).join('')}</tbody></table></div>`;

  function pricesView() {
    const S = P.settings, s = (k, label) => f('f2', label, `<input ${num} data-p="settings.${k}" value="${esc(S[k])}">`), ps = [['', 'Choose a press'], ...P.presses.map(p => [p.id, p.name])];
    view.innerHTML = `<div class="page">${startBox()}<div class="head"><h1>Prices</h1><button class="btn" data-act="load">Load price file or backup</button><button class="btn" data-act="saveprices">Download price file</button><button class="btn" data-act="backup">Back up everything</button></div>
      <p class="muted">Changes save as you type, in this browser only. Download the price file to use the same prices on another computer. Keep it off GitHub.</p>
      <section class="block narrow"><div class="head"><h2>Click charges, per side</h2><button class="btn" style="margin-left:auto" data-act="addrow" data-key="presses">Add press</button></div>
        <div class="narrow">${table('presses', [['name', 'Press', 0, 280], ['color', 'Color, $', 1], ['bw', 'Black, $', 1], ['long', 'Long sheet, $', 1]], 640)}<p class="hint">Long sheet applies when the press sheet is longer than 19 inches. Leave a price blank if the press can't do it.</p></div></section>
      <section class="block"><div class="head"><h2>Paper</h2><input id="find" type="search" aria-label="Find a paper" placeholder="Find a paper" style="max-width:240px;margin-left:auto"><button class="btn" data-act="paste">Paste from a spreadsheet</button><button class="btn" data-act="addrow" data-key="papers">Add paper</button></div>
        <div id="pastebox"></div>
        ${table('papers', [['stock', 'Stock', 0, 330], ['size', 'Sheet size', 0, 120], ['costM', 'Cost per 1,000, $', 1, 140], ['each', 'Per sheet', 0, 100], ['thick', 'Thickness, in', 1, 120], ['updated', 'Price date', 0, 150], ['customer', 'Name customers see', 0, 260], ['category', 'Type', 0, 160], ['vendor', 'Vendor', 0, 130], ['pkg', 'Pack', 0, 110], ['notes', 'Notes', 0, 300]], 2020)}<p class="hint">Thickness works out how many boxes a job needs. To measure it, stack 100 sheets and divide the height by 100.</p></section>
      <section class="block narrow"><h2 style="margin-bottom:12px">Labor and usual settings</h2><div class="grid">
        ${s('labor', 'Labor, $ per hour')}${s('markup', 'Markup, %')}${s('validDays', 'Quote good for, days')}
        ${s('spoilPct', 'Spoilage, %')}${s('spoilMin', 'Fewest extra sheets')}${s('box', 'Packaging, $ per box')}
        ${s('boxL', 'Box length inside, in')}${s('boxW', 'Box width inside, in')}${s('boxH', 'Box height inside, in')}
        ${s('prepSimple', 'Prepress, simple job, min')}${s('prepComplex', 'Prepress, complex job, min')}<span class="f f2"></span>
        ${f('f3', 'Usual press for color', `<select data-p="settings.colorPress">${opts(ps, S.colorPress)}</select>`)}${f('f3', 'Usual press for black', `<select data-p="settings.bwPress">${opts(ps, S.bwPress)}</select>`)}
      </div><p class="hint">A job counts as complex with more than one item, more than one finishing step or more than 20 sheets.</p></section>
      <section class="block narrow"><div class="head"><h2>Finishing times</h2><button class="btn" style="margin-left:auto" data-act="addrow" data-key="finishing">Add step</button></div>
        ${table('finishing', [['name', 'Step', 0, 360], ['minutes', 'Usual minutes', 1]], 500)}<p class="hint">These fill in when you add a step to a quote. You can change the minutes on each job.</p></section></div>`;
  }

  /* copy rows from the Accent Paper Prices sheet, or any sheet with these headings */
  function readPaste(text) {
    const rows = []; let row = [], cell = '', q = false; // tab separated, quotes allowed
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"' && !cell) q = true;
      else if (c === '\t') { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (c !== '\r') cell += c;
    }
    row.push(cell); rows.push(row);
    let cols = ['stock', 'category', 'weight', 'size', 'costM', '', 'vendor', 'updated', 'pkg', 'notes'];
    const known = { 'stock': 'stock', 'category': 'category', 'weight': 'weight', 'sheet size': 'size', 'cost per m': 'costM', 'cost per 1,000': 'costM', 'vendor': 'vendor', 'last ordered': 'updated', 'pkg qty': 'pkg', 'notes': 'notes' };
    if (/^stock$/i.test((rows[0][0] || '').trim())) cols = rows.shift().map(h => known[h.trim().toLowerCase()] || '');
    let changed = 0, added = 0, skipped = 0;
    const norm = s => (s || '').toLowerCase().replace(/\s+/g, '');
    rows.forEach(r => {
      if (!r.some(c => c.trim())) return;
      const o = {}; cols.forEach((k, i) => { if (k && r[i] !== undefined) o[k] = r[i].trim(); });
      if (!o.stock || r.length < 2) { skipped++; return; }
      if ('costM' in o) { const n = o.costM.replace(/[$,\s]/g, ''); if (n === '') delete o.costM; else if (isFinite(n)) o.costM = +n; else { skipped++; return; } }
      if (o.updated) { const d = new Date(/^\d{4}-\d\d-\d\d$/.test(o.updated) ? o.updated + 'T12:00' : o.updated); if (isNaN(d)) delete o.updated; else o.updated = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
      Object.keys(o).forEach(k => o[k] === '' && delete o[k]);
      const p = P.papers.find(p => norm(p.stock) === norm(o.stock) && (!o.size || norm(p.size) === norm(o.size)));
      if (p) { if (Object.keys(o).some(k => k === 'costM' ? Math.abs((p.costM ?? -1) - o.costM) > .006 : (p[k] ?? '') !== o[k])) changed++; if (has(p.costM) && has(o.costM) && Math.abs(p.costM - o.costM) <= .006) delete o.costM; Object.assign(p, o); }
      else { P.papers.push({ id: uid(), stock: '', category: '', weight: '', size: '', costM: null, thick: null, vendor: '', updated: '', pkg: '', notes: '', customer: '', ...o }); added++; }
    });
    return { changed, added, skipped };
  }

  /* ---------- files ---------- */
  const save = (name, obj) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  function pick(accept, cb) { const p = $('#pick'); p.accept = accept; p.value = ''; p.onchange = () => p.files[0] && cb(p.files[0]); p.click(); }
  async function load(file) {
    let d; try { d = JSON.parse(await file.text()); } catch (e) { }
    const p = d && d.prices, list = x => Array.isArray(x);
    if (!p || !list(p.papers) || !list(p.presses) || !list(p.finishing) || !p.settings) return toast(`${file.name} isn't a price file from this app.`);
    if (ready() && !confirm('Replace the prices in this browser with the ones in this file?')) return;
    P = { ...blankPrices(), ...p, settings: { ...blankPrices().settings, ...p.settings } };
    await savePrices();
    let n = 0;
    if (list(d.quotes)) for (const q of d.quotes) {
      if (!q || !q.id || !list(q.items)) continue;
      const old = quotes.findIndex(x => x.id === q.id);
      if (old >= 0) { if (quotes[old].changed >= q.changed) continue; quotes[old] = q; } else quotes.push(q);
      await saved(tx('quotes', 'readwrite', s => s.put(q))); n++;
    }
    toast(`Loaded ${P.papers.length} papers and ${P.presses.length} presses${n ? `, plus ${n} quote${n > 1 ? 's' : ''}` : ''}.`);
    cur ? editorView() : $('.top nav .on').dataset.go === 'prices' ? pricesView() : listView();
  }
  async function addArt(file, i, side) {
    const q = cur, it = q.items[i];
    toast('Reading ' + file.name + '…');
    try {
      const a = await QuotePDF.readArt(file);
      let msg = 'Artwork added.';
      it.art[side] = a.images[0];
      if (a.images[1] && side === 0) { it.art[1] = a.images[1]; if (it.back === 'none') it.back = it.front; msg = 'Front and back added.'; }
      if (a.pages > 2) msg += ` The file has ${a.pages} pages and only the first two are shown.`;
      if (side === 1 && it.back === 'none') it.back = it.front;
      if (a.size) {
        if (!it.w && !it.h) { it.w = a.size[0]; it.h = a.size[1]; msg += ` Size set to ${it.w} x ${it.h}.`; }
        else if (Math.abs(it.w - a.size[0]) > .03 || Math.abs(it.h - a.size[1]) > .03) msg += ` The file is ${a.size.join(' x ')}, but this item is ${it.w} x ${it.h}.`;
      } else if (+it.w && +it.h && Math.abs(a.images[0].w / a.images[0].h / (it.w / it.h) - 1) > .04) msg += ' Its shape doesn\'t match the finished size.';
      if (!it.name && !it.subtitle) msg += ' Give the item a name.';
      saveQuote(q); toast(msg);
      if (cur === q) redraw();
    } catch (e) { console.error(e); toast(e.message); }
  }

  /* ---------- events ---------- */
  let dirty, saveT;
  function flush() { clearTimeout(saveT); if (dirty) { dirty(); dirty = null; } }
  const later = fn => { dirty = fn; clearTimeout(saveT); saveT = setTimeout(flush, 400); };
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => document.hidden && flush());

  function redraw() { const y = scrollY; view.querySelectorAll('details.more').forEach(d => openMore[d.open ? 'add' : 'delete'](d.dataset.more)); editorView(); scrollTo(0, y); }
  const touch = () => { const q = cur; later(() => saveQuote(q)); };
  const put = (o, path, v) => { const k = path.split('.'); const last = k.pop(); k.reduce((a, b) => a[b], o)[last] = v; };

  view.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'find') { const s = t.value.toLowerCase(); P.papers.forEach((p, i) => { const tr = view.querySelector(`[data-table=papers] tr:nth-child(${i + 1})`); tr.hidden = !(p.stock + p.customer + p.category + p.size + p.vendor).toLowerCase().includes(s); }); return; }
    const v = t.type === 'checkbox' ? t.checked : t.type === 'number' ? (t.value === '' ? '' : Math.max(0, +t.value)) : t.value;
    if (t.dataset.p) {
      put(P, t.dataset.p, t.type === 'number' && v === '' ? null : v);
      const m = /^papers\.(\d+)\.costM$/.exec(t.dataset.p);
      if (m) {
        const p = P.papers[m[1]], tr = t.closest('tr');
        p.updated = today(); tr.querySelector('[data-p$=updated]').value = p.updated;
        tr.querySelector('[data-each]').textContent = each(p); tr.classList.toggle('blank', !has(p.costM));
      }
      return later(savePrices);
    }
    if (!t.dataset.k || !cur) return;
    put(cur, t.dataset.k, v);
    if (t.dataset.fin !== undefined) {
      const x = P.finishing.find(x => x.name === t.value), row = t.closest('.fin'), box = row.querySelector('[type=number]');
      if (x) { box.value = x.minutes ?? ''; put(cur, box.dataset.k, x.minutes ?? ''); }
    }
    touch(); refresh();
  });
  view.addEventListener('change', e => {
    if (e.target.dataset.re === undefined) return;
    const i = e.target.closest('.item').dataset.i, it = cur.items[i], p = P.papers.find(p => p.id === it.paper);
    if (p && /envelope/i.test(p.category) && it.finishing.length === 1 && /guillotine/i.test(it.finishing[0].name)) it.finishing = [];
    const k = e.target.dataset.k; redraw(); view.querySelector(`[data-k="${k}"]`)?.focus();
  });
  view.addEventListener('toggle', e => {
    if (e.target.dataset?.more) openMore[e.target.open ? 'add' : 'delete'](e.target.dataset.more);
    if (e.target.classList?.contains('costs')) costsOpen = e.target.open;
  }, true);

  document.addEventListener('click', e => {
    const go = e.target.closest('[data-go]'); if (go) return nav(go.dataset.go);
    const b = e.target.closest('[data-act]'); if (!b) return;
    const el = b.closest('.item'), i = el ? +el.dataset.i : -1, it = cur && cur.items[i], id = b.dataset.id, find = () => quotes.find(q => q.id === id);
    const change = () => { saveQuote(cur); redraw(); };
    ({
      load: () => pick('.json,application/json', load),
      new: () => { cur = newQuote(); quotes.push(cur); saveQuote(cur); nav('editor'); },
      open: () => { cur = find(); nav('editor'); },
      copy: () => { const q = structuredClone(find()); q.id = uid(); q.sent = null; q.date = today(); q.items.forEach(x => x.id = uid()); quotes.push(q); saveQuote(q); cur = q; nav('editor'); toast('Copied. You are editing the new quote.'); },
      delquote: () => { const q = find(); if (!confirm(`Delete the quote for ${title(q)}? This can't be undone.`)) return; quotes = quotes.filter(x => x !== q); saved(tx('quotes', 'readwrite', s => s.delete(q.id))); listView(); },
      additem: () => { cur.items.push(newItem()); change(); [...document.querySelectorAll('.item')].pop().scrollIntoView(); },
      copyitem: () => { const c = structuredClone(it); c.id = uid(); cur.items.splice(i + 1, 0, c); change(); toast('Item copied below.'); },
      delitem: () => { if (confirm(`Remove ${it.name || 'this item'}?`)) { cur.items.splice(i, 1); change(); } },
      addfin: () => { it.finishing.push({ name: '', minutes: '' }); change(); [...document.querySelectorAll(`.item[data-i="${i}"] [data-fin]`)].pop().focus(); },
      delfin: () => { it.finishing.splice(+b.closest('.fin').dataset.j, 1); change(); },
      art: () => { const s = +b.closest('.art').dataset.side; pick('.pdf,.ai,image/*', file => addArt(file, i, s)); },
      delart: () => { it.art[+b.closest('.art').dataset.side] = null; change(); },
      download: () => { QuotePDF.build(forCustomer(cur, T)).save(fileName(cur) + '.pdf'); cur.sent = { total: T.total, date: today() }; saveQuote(cur); refresh(); toast('Quote downloaded.'); },
      addrow: () => {
        const k = b.dataset.key;
        P[k].push({ papers: { id: uid(), stock: '', category: '', weight: '', size: '13 x 19', costM: null, thick: null, vendor: '', updated: '', pkg: '', notes: '', customer: '' }, presses: { id: uid(), name: '', color: null, bw: null, long: null }, finishing: { id: uid(), name: '', minutes: null } }[k]);
        savePrices(); const y = scrollY; pricesView(); scrollTo(0, y); view.querySelector(`[data-table=${k}] tr:last-child input`).focus();
      },
      delrow: () => { const k = b.dataset.key, r = P[k][+b.dataset.i]; if (!confirm(`Remove ${r.stock || r.name || 'this row'}?`)) return; P[k].splice(+b.dataset.i, 1); savePrices(); const y = scrollY; pricesView(); scrollTo(0, y); },
      paste: () => { $('#pastebox').innerHTML = `<div class="start"><label class="f" style="flex:1 1 100%"><span>Copy rows from your paper price sheet, headings included, and paste them here</span><textarea id="pastein" rows="5"></textarea><small>Papers with the same name and sheet size are updated. New ones are added. Nothing is removed.</small></label><button class="btn main" data-act="dopaste">Update papers</button><button class="btn" data-act="nopaste">Cancel</button></div>`; $('#pastein').focus(); },
      nopaste: () => { $('#pastebox').innerHTML = ''; },
      dopaste: () => { const r = readPaste($('#pastein').value); if (!r.changed && !r.added && r.skipped) return toast("Those rows couldn't be read. Copy them straight from the spreadsheet, starting with the Stock column."); savePrices(); pricesView(); toast(`${r.changed} updated, ${r.added} added${r.skipped ? `, ${r.skipped} skipped` : ''}.`); },
      saveprices: () => save('accent-prices.json', { kind: 'accent-prices', version: 1, prices: P }),
      backup: () => { flush(); save(`accent-quotes-backup-${today()}.json`, { kind: 'accent-prices', version: 1, prices: P, quotes }); }
    })[b.dataset.act]?.();
  });

  ['dragover', 'dragleave', 'drop'].forEach(n => document.addEventListener(n, e => {
    if (![...(e.dataTransfer?.types || [])].includes('Files')) return;
    e.preventDefault();
    const a = e.target.closest?.('.art'); document.querySelectorAll('.art.over').forEach(x => x.classList.remove('over'));
    if (a && n === 'dragover') a.classList.add('over');
    if (n !== 'drop') return;
    const file = e.dataTransfer.files[0]; if (!file) return;
    if (/\.json$/i.test(file.name)) return load(file);
    if (a) addArt(file, +a.closest('.item').dataset.i, +a.dataset.side);
  }));

  (async () => {
    try { const p = await tx('kv', 'readonly', s => s.get('prices')); if (p) P = p; quotes = await tx('quotes', 'readonly', s => s.getAll()) || []; }
    catch (e) { console.error(e); toast("This browser is blocking storage, so quotes won't be saved after you close the page."); }
    nav('quotes');
  })();
})();
