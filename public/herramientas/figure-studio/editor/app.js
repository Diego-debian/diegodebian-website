/* DiegoDebian Figure Studio · experiencia comercial (FIGURE_COMMERCIAL_UX_01).
 * Aquí solo se presenta y se recogen decisiones: la geometría, la selección, los filamentos y la exportación
 * viven en FIGURE_PRODUCT_CORE_01/nucleo (ver su CONTRATOS.md). S.project es la única fuente de verdad. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const M = window.Modular, PF2 = M.PF2, H = window.Hybrid, P = window.HybridProject, SS = window.SmartSelect,
    F = window.Filaments, Product = window.Product;
  const FF = window.FlashforgeExport;
  const Security = window.FigureSecurity;
  const el = (tag, props = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) if (k.includes('-')) e.setAttribute(k, v); else e[k] = v;
    e.append(...kids.filter(k => k != null && k !== false)); return e;
  };
  const btn = (cls, text, onclick, props = {}) => el('button', { type: 'button', className: cls, textContent: text, onclick, ...props });
  const DEFAULTS = M.FILAMENTS.map(f => ({ ...f }));
  const PRESETS = [['Negro', '#000000'], ['Blanco', '#FFFFFF'], ['Amarillo', '#FFD700'], ['Rojo', '#E60000'], ['Azul', '#0455BC'],
    ['Verde', '#159447'], ['Naranja', '#F28C28'], ['Morado', '#8A45A6'], ['Rosa', '#E86A9A'], ['Gris', '#858B91'], ['Café', '#795548'], ['Cian', '#20B8C5'], ['Beige', '#D7C3A1']];
  const TINTS = ['#788290', '#00C8E0', '#E90045', '#F09600', '#A020C0', '#149650'];
  const ENGINE_COLOR_LIMIT = 12;
  const S = {
    step: 1, reach: 1, E: null, img: null, name: 'figura', fileName: '', sample: false, source: null, raw: null, bgMask: null,
    removeBg: true, tolerance: 28, detail: 12,
    avail: new Set(DEFAULTS.map(f => f.id)), slots: ['black', 'white', 'yellow', 'red'],
    project: P.create(), owner: null, printer: 'own', printerChosen: false, plan: null, colorStrategy: null, moreColors: false,
    significant: [], originalNaturals: [],
    sel: null, doubt: null, undo: [], redo: [], fragments: null, motes: null, fix: null, refusal: null, askDoubt: false, justSeparated: false, residuals: null,
    mode: 'add', hole: false, editing: null, active: 0, colorPiece: 0,
    preview: null, colorUndo: [],
    compare: 'prepared', fitPreview: '2d', k: { x: 0, y: 0, s: 1 },
    result: null, files: null, check: null, checking: false, version: 0, building: false, view: 'assembled', dirty: false
  };
  let ffReview = null;

  // ------------------------------------------------------------ mensajes y diálogos
  let toastTimer;
  function toast(text) { const t = $('toast'); t.textContent = text; t.classList.add('visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('visible'), 3500); }
  const note = text => { if (text) toast(text); };
  function ask(title, body, actions) { // actions: [texto, clase, valor]; resuelve con el valor o null
    const d = $('modal');
    $('modalTitle').textContent = title; $('modalBody').replaceChildren(...body);
    return new Promise(done => {
      let value = null;
      $('modalActions').replaceChildren(...actions.map(([text, cls, v]) => btn(cls, text, () => { value = typeof v === 'function' ? v() : v; if (value !== undefined) d.close(); })));
      d.onclose = () => done(value ?? null);
      d.showModal();
    });
  }
  const confirmAsk = (title, text, yes) => ask(title, [el('p', { textContent: text })], [['Volver', 'btn quiet', null], [yes, 'btn primary', true]]);

  // ------------------------------------------------------------ operaciones largas: en segundo plano y cancelables
  let worker = null, inline = null, job = null, seq = 0;
  const canThread = typeof Worker === 'function' && typeof OffscreenCanvas === 'function';
  function cancel() {
    if (!job || !worker) return;
    const j = job; job = null; worker.terminate(); worker = null;
    j.fail(Object.assign(new Error('Operación cancelada. No se ha cambiado nada.'), { cancelled: true }));
  }
  function core(op, args) {
    cancel(); // solo una operación a la vez: la comprobación en segundo plano deja paso a lo que pide la persona
    args = { ...args, filaments: M.FILAMENTS.map(f => ({ ...f })) };
    if (!canThread) return window.Tasks.run(inline, op, structuredClone(args));
    if (!worker) {
      worker = new Worker('app/worker.js');
      worker.onmessage = ({ data }) => { if (!job || data.id !== job.id) return; const j = job; job = null; data.error ? j.fail(new Error(data.error)) : j.ok(data.value); };
      worker.onerror = e => { const j = job; job = null; worker = null; j?.fail(new Error(e.message || 'No se pudo completar la operación.')); };
    }
    return new Promise((ok, fail) => { job = { id: ++seq, ok, fail }; worker.postMessage({ id: job.id, op, args }); });
  }
  function busy(text, task) {
    const t0 = Date.now(), tick = () => { $('busyTime').textContent = `${Math.round((Date.now() - t0) / 1000)} s`; };
    $('busyText').textContent = text;
    S.building = true; closeSheet(); tick(); $('app').inert = true; $('busy').hidden = false; $('cancelJob').hidden = true;
    const timer = setInterval(tick, 500), offer = setTimeout(() => { $('cancelJob').hidden = !job; }, 300);
    return new Promise(done => setTimeout(async () => {
      let failure = null;
      try { await task(); }
      catch (e) { failure = e; if (!e.cancelled) console.error(e); }
      clearInterval(timer); clearTimeout(offer); $('busy').hidden = true; $('app').inert = false; refreshSheet(); S.building = false;
      render();
      if (failure) toast(failure.message);
      done(!failure);
    }, 40));
  }
  $('cancelJob').onclick = cancel;
  // ------------------------------------------------------------ estado derivado
  const pieces = () => [S.project.base, ...S.project.inserts];
  const fil = id => M.FILAMENTS.find(f => f.id === id) || (S.project.retired || []).find(f => f.id === id);
  const hexOf = id => (fil(id) || { hex: '#888888' }).hex;
  const nameOf = id => (fil(id) || { name: 'por elegir' }).name;
  const swatch = (hex, extra = '') => el('span', { className: 'color-swatch ' + extra, style: `--swatch:${Security.validHex(hex) ? hex.toUpperCase() : '#888888'}`, 'aria-hidden': 'true' });
  const isSolid = i => S.source.map[i] >= 0 && !S.project.holes[i];
  const count = a => { let n = 0; for (let i = 0; i < a.length; i++) n += a[i] ? 1 : 0; return n; };
  const mmFmt = v => String(+(+v).toFixed(1)).replace('.', ',');
  const total = () => H.derive(S.project.z).total;
  function refreshOwner() {
    S.owner = new Uint8Array(S.img.w * S.img.h);
    S.project.inserts.forEach((m, n) => { for (let i = 0; i < S.owner.length; i++) if (m.mask[i]) S.owner[i] = n + 1; });
  }
  const usage = () => F.usage(S.project, S.source);
  const wanted = (p, k) => p.assign[k] || S.source.clusters[k].natural;
  function byFilament(index, rows = usage()) {
    const p = pieces()[index], sum = new Map();
    rows[index].forEach((n, k) => { if (n) sum.set(wanted(p, k), (sum.get(wanted(p, k)) || 0) + n); });
    return [...sum].sort((a, b) => b[1] - a[1]);
  }
  function updateResiduals(rows = usage()) {
    if (!S.img || !S.source || !S.project.inserts.length) { S.residuals = null; return; }
    const baseList = byFilament(0, rows), totalBase = baseList.reduce((s, [, n]) => s + n, 0);
    const insTotals = new Map();
    for (let i = 1; i < pieces().length; i++) for (const [id, n] of byFilament(i, rows)) insTotals.set(id, (insTotals.get(id) || 0) + n);
    const residualIds = new Set();
    for (const [id, n] of baseList) {
      const insN = insTotals.get(id) || 0;
      if (insN > 0 && n > 0 && (n <= Math.max(150, Math.round(totalBase * 0.025)) || n < insN * 0.25)) residualIds.add(id);
    }
    if (!residualIds.size) { S.residuals = null; return; }
    const { w, h } = S.img, pixels = new Uint8Array(w * h), base = S.project.base;
    for (let i = 0; i < w * h; i++) {
      if (S.owner[i] === 0 && isSolid(i) && residualIds.has(wanted(base, S.source.map[i]))) pixels[i] = 1;
    }
    const seen = new Uint8Array(w * h), boxes = [];
    for (let s = 0; s < w * h; s++) {
      if (!pixels[s] || seen[s]) continue;
      const q = [s]; seen[s] = 1;
      let x0 = w, x1 = -1, y0 = h, y1 = -1;
      for (let k = 0; k < q.length; k++) {
        const i = q[k], x = i % w, y = (i - x) / w;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (const n of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (n >= 0 && n < w * h && pixels[n] && !seen[n]) { seen[n] = 1; q.push(n); }
      }
      boxes.push({ box: { x0, y0, x1, y1 }, count: q.length });
    }
    S.residuals = { colors: [...residualIds], pixels, boxes };
  }
  function autoPalettes() {
    const rows = usage(), hybrid = S.project.inserts.length > 0;
    pieces().forEach((p, i) => {
      const real = byFilament(i, rows).map(x => x[0]);
      if (p.user) {
        const keep = real.slice();
        if (hybrid && p.base && !keep.includes(p.base)) keep.unshift(p.base);
        p.palette = keep.length ? keep : [[...S.avail][0]];
        if (!p.palette.includes(p.base)) p.base = p.palette[0];
        return;
      }
      const dark = S.project.substitutions?.black || 'black';
      p.palette = real.slice();
      if (!p.palette.length) p.palette = [[...S.avail][0]];
      p.base = p.palette.includes(dark) ? dark : p.palette[0];
      if (hybrid && !p.palette.includes(p.base)) p.palette.unshift(p.base);
    });
    updateResiduals(rows);
  }
  function filamentsUsed() { // Map id → píxeles; incluye el material estructural de cada trabajo
    const out = new Map(), rows = usage();
    pieces().forEach((p, i) => byFilament(i, rows).forEach(([id, n]) => out.set(id, (out.get(id) || 0) + n)));
    if (S.project.inserts.length) for (const p of pieces()) if (!out.has(p.base)) out.set(p.base, 0);
    return new Map([...out].sort((a, b) => b[1] - a[1]));
  }
  const capacity = () => F.capacity(S.project, S.source);
  function overflow(index) {
    const list = byFilament(index), limit = S.project.maxMaterials;
    if (list.length <= limit) return null;
    const keep = list.slice(0, limit).map(x => x[0]);
    const lab = id => S.E.rgbToLab(...S.E.hexToRgb(hexOf(id)));
    const near = id => keep.reduce((a, b) => (S.E.deltaE(lab(id), lab(b)) < S.E.deltaE(lab(id), lab(a)) ? b : a));
    return { keep, drop: list.slice(limit).map(([id, n]) => ({ id, n, to: near(id) })) };
  }
  function blocked() { // motivo por el que aún no se puede fabricar
    const rows = usage(), virtualOk = !S.project.inserts.length && S.colorStrategy === 'virtual';
    for (let i = 0; i < pieces().length; i++) {
      const p = pieces()[i];
      if (virtualOk) {
        if (byFilament(i, rows).length > ENGINE_COLOR_LIMIT) return `El diseño usa más de ${ENGINE_COLOR_LIMIT} colores (límite técnico del motor).`;
      } else if (overflow(i)) return `«${p.name}» usa más colores de los que admite una sola impresión.`;
      if (rows[i].some((n, k) => n && !M.filamentFor(p, S.source, k))) return `En «${p.name}» hay colores sin filamento. Revísalos en «Tus colores».`;
    }
    return null;
  }
  // ------------------------------------------------------------ imagen
  function analyzeImage(image, options, filaments) {
    const previous = filaments ? M.FILAMENTS.slice() : null;
    if (filaments) M.FILAMENTS.splice(0, M.FILAMENTS.length, ...filaments);
    let r;
    try { r = Product.analyze(S.E, image, options); }
    finally { if (previous) M.FILAMENTS.splice(0, M.FILAMENTS.length, ...previous); }
    return { bgMask: r.bgMask, raw: r.raw, source: r.source, significant: computeSignificant(r.raw) };
  }
  async function prepareImage(blob, fileName, options, info) {
    info = info || await Security.inspectBlob(blob);
    const scale = Math.min(1, 4096 / Math.max(info.width, info.height));
    let bitmap = null, img = null, url = null, width, height;
    try {
      if (scale < 1) {
        if (typeof createImageBitmap !== 'function') {
          if (info.width * info.height > Security.MAX_RENDER_PIXELS) throw new Error('Este navegador no puede preparar imágenes grandes de forma segura. Usa una imagen de hasta 16 megapíxeles.');
        } else {
          width = Math.max(1, Math.round(info.width * scale)); height = Math.max(1, Math.round(info.height * scale));
          bitmap = await createImageBitmap(blob, { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' });
        }
      }
      if (!bitmap) {
        url = URL.createObjectURL(blob); img = new Image();
        await new Promise((ok, fail) => { img.onload = ok; img.onerror = () => fail(new Error('No se pudo leer la imagen.')); img.src = url; });
        width = Math.round(img.naturalWidth * scale); height = Math.round(img.naturalHeight * scale);
      } else { width = bitmap.width; height = bitmap.height; }
      if (!width || !height || width > 4096 || height > 4096 || width * height > Security.MAX_RENDER_PIXELS) throw new Error('La imagen supera la capacidad de procesamiento del editor.');
      const canvas = el('canvas', { width, height }), ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('El navegador no pudo preparar la imagen.');
      ctx.drawImage(bitmap || img, 0, 0, width, height);
      const image = { canvas, rgba: ctx.getImageData(0, 0, width, height).data, w: width, h: height };
      return { img: image, name: M.slug(fileName.replace(/\.[^.]+$/, '')) || 'figura', fileName, sample: !!options.sample,
        analysis: analyzeImage(image, { removeBg: options.removeBg, tolerance: options.tolerance, detail: options.detail }, options.filaments) };
    } catch (error) {
      if (error && /^(SecurityError|InvalidStateError)$/.test(error.name)) throw new Error('El navegador rechazó esta imagen. Comprueba que el archivo sea válido.');
      throw error;
    } finally {
      if (url) URL.revokeObjectURL(url);
      if (bitmap) bitmap.close();
    }
  }
  function applyPreparedImage(prepared, { keep = false } = {}) {
    S.img = prepared.img; S.name = prepared.name; S.fileName = prepared.fileName; S.sample = prepared.sample;
    Object.assign(S, prepared.analysis);
    if (!keep) { newProject(); S.plan = null; }
    findBounds();
  }
  async function loadImage(blob, fileName, { keep = false, sample = false, info } = {}) {
    const prepared = await prepareImage(blob, fileName, { removeBg: S.removeBg, tolerance: S.tolerance, detail: S.detail, sample }, info);
    applyPreparedImage(prepared, { keep });
  }
  function findBounds() { // caja visible de la figura: sin márgenes transparentes ni fondo
    const { w, h } = S.img; let x0 = w, x1 = -1, y0 = h, y1 = -1;
    for (let i = 0; i < w * h; i++) if (S.source.map[i] >= 0) { const x = i % w, y = (i - x) / w; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    S.box = x1 < 0 ? { x: 0, y: 0, w, h } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }
  function computeSignificant(raw) { // agrupa clústeres cercanos o residuales de antialiasing para contar colores significativos
    if (!raw || !raw.length) return [];
    const groups = [];
    raw.forEach((c, idx) => {
      const lab = c.lab || S.E.rgbToLab(c.r, c.g, c.b);
      let best = null, bd = Infinity;
      for (const g of groups) { const d = S.E.deltaE(lab, g.lab); if (d < bd) { bd = d; best = g; } }
      if (best && (bd < 14 || (c.share < 0.004 && groups.length >= 1))) {
        best.clusters.push(idx); best.share += c.share;
      } else {
        groups.push({ hex: c.hex, lab, share: c.share, clusters: [idx] });
      }
    });
    return groups;
  }
  function presetNameFor(hex, fallback) {
    const lab = S.E.rgbToLab(...S.E.hexToRgb(hex));
    let best = null, bd = Infinity;
    for (const [name, phex] of PRESETS) {
      const d = S.E.deltaE(lab, S.E.rgbToLab(...S.E.hexToRgb(phex)));
      if (d < bd) { bd = d; best = name; }
    }
    return bd < 18 ? best : fallback;
  }
  function analyze() {
    const r = Product.analyze(S.E, S.img, { tolerance: S.tolerance, removeBg: S.removeBg, detail: S.detail });
    S.bgMask = r.bgMask; S.raw = r.raw; S.source = r.source;
    S.significant = computeSignificant(S.raw);
  }
  function resuggest(only) { // asigna cada clúster conservando los colores originales de la imagen (sin aplastar a 4)
    if (only) {
      const all = [...M.FILAMENTS, ...(S.project.retired || [])];
      F.naturals(S.E, S.raw, all, S.avail, S.project.substitutions).forEach((id, k) => { if (S.source.clusters[k].natural === only) S.source.clusters[k].natural = id; });
      return;
    }
    const groups = S.significant.length ? S.significant : computeSignificant(S.raw);
    const labOf = f => S.E.rgbToLab(...S.E.hexToRgb(f.hex));
    let customIdx = 0;
    groups.forEach(g => {
      const pool = M.FILAMENTS.filter(f => S.avail.has(f.id));
      let best = null, bd = Infinity;
      for (const f of pool) { const d = S.E.deltaE(g.lab, labOf(f)); if (d < bd) { bd = d; best = f; } }
      let id;
      if (best && bd < 20) id = best.id;
      else {
        const nearAny = M.FILAMENTS.find(f => S.E.deltaE(g.lab, labOf(f)) < 12);
        if (nearAny) { id = nearAny.id; S.avail.add(id); }
        else {
          customIdx++;
          const name = presetNameFor(g.hex, `Color ${customIdx}`);
          id = `orig-${customIdx}-${g.hex.slice(1).toLowerCase()}`;
          if (!M.FILAMENTS.some(f => f.id === id)) M.FILAMENTS.push({ id, name, hex: g.hex.toUpperCase(), origin: 'image' });
          S.avail.add(id);
        }
      }
      g.id = id;
      for (const k of g.clusters) S.source.clusters[k].natural = id;
    });
    S.originalNaturals = S.source.clusters.map(c => c.natural);
  }
  function newProject() {
    const size = S.img.w * S.img.h, old = S.project;
    S.project = P.create();
    S.project.maxMaterials = old.maxMaterials; // la impresora no cambia con la imagen
    Object.assign(S.project, { holes: new Uint8Array(size), widthMm: old.widthMm, profile: old.profile, z: { ...old.z } });
    S.sel = new Uint8Array(size); S.doubt = new Uint8Array(size); S.undo = []; S.redo = []; forgetNotices(); S.justSeparated = false; S.residuals = null;
    S.editing = null; S.hole = false; S.active = 0; S.colorPiece = 0; S.colorStrategy = null; S.preview = null; S.colorUndo = []; S.compare = 'prepared'; S.fitPreview = '2d';
    resuggest(); refreshOwner(); autoPalettes(); invalidate(); S.reach = 1;
    S.needFit = true;
  }
  // cambiar de imagen o de proyecto descarta las figuras separadas: se pregunta antes
  const mayDiscard = async () => !S.project.inserts.length || !!await confirmAsk('¿Cambiar de figura?', 'Se perderán las partes separadas que no hayas guardado.', 'Sí, cambiar');
  async function loadFile(f) {
    if (!f) return;
    let info;
    try { info = await Security.inspectBlob(f); }
    catch (error) { return toast(error.message || 'Elige una imagen PNG, JPG o WEBP válida.'); }
    if (!await mayDiscard()) return;
    busy('Estamos preparando tu figura.', async () => { await loadImage(f, f.name, { info }); S.step = 1; });
  }
  const loadSample = async () => (await mayDiscard()) && busy('Cargando el ejemplo…', async () => {
    await loadImage(await (await fetch('assets/juntos_es_mejor.png')).blob(), 'juntos_es_mejor.png', { sample: true });
    S.step = 1;
  });
  function invalidate() { // cualquier cambio deja obsoleto el modelo: no se puede descargar lo anterior
    S.result = null; S.files = null; S.check = null; S.version++; S.dirty = !!S.img;
    ffReview = null;
    S.reach = Math.min(S.reach, 7);
    if (S.step === 8) S.step = 7;
  }


  // ------------------------------------------------------------ lienzo
  const vp = $('viewport'), strokeCanvas = $('cStroke');
  function pieceColor(i) {
    const k = S.source.map[i], p = pieces()[S.owner[i]];
    return hexOf(M.filamentFor(p, S.source, k) || wanted(p, k));
  }
  function preparedPixels() {
    const { w, h } = S.img, data = new ImageData(w, h), rgb = new Map();
    for (let i = 0; i < w * h; i++) {
      if (!isSolid(i)) continue;
      const hex = pieceColor(i);
      if (!rgb.has(hex)) rgb.set(hex, S.E.hexToRgb(hex));
      data.data.set([...rgb.get(hex), 255], i * 4);
    }
    return data;
  }
  const sizeCanvas = c => { const { w, h } = S.img; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } c.style.width = w + 'px'; c.style.height = h + 'px'; return c.getContext('2d'); };
  function drawBase() {
    const ctx = sizeCanvas($('cBase'));
    ctx.clearRect(0, 0, S.img.w, S.img.h);
    if (S.compare === 'original' || S.step === 1) ctx.drawImage(S.img.canvas, 0, 0);
    else ctx.putImageData(preparedPixels(), 0, 0);
  }
  // el contorno mide lo mismo en pantalla sea cual sea el acercamiento
  let rim = 0;
  const rimWidth = () => Math.max(1, Math.round(2.6 / S.k.s));
  function drawOverlay() {
    const { w, h } = S.img, ctx = sizeCanvas($('cOver'));
    ctx.clearRect(0, 0, w, h);
    const showRes = S.residuals && S.residuals.boxes.length && (S.step === 5 || S.step === 3);
    if (S.step !== 5 && !showRes) return;
    const data = ctx.createImageData(w, h), tint = TINTS.map(t => S.E.hexToRgb(t)), d = rim = rimWidth();
    const around = i => [i % w >= d ? i - d : -1, i % w < w - d ? i + d : -1, i - d * w, i + d * w < w * h ? i + d * w : -1];
    for (let i = 0; i < w * h; i++) {
      const o = S.owner[i], x = i % w, y = (i - x) / w;
      let c = null, a = 0;
      if (S.step === 5 && o && S.source.map[i] >= 0) { const edge = around(i).some(j => j < 0 || S.owner[j] !== o); c = tint[o % tint.length]; a = edge ? 255 : 90; }
      if (S.step === 5 && S.fix && S.fix.removed[i]) { c = [233, 0, 69]; a = 220; }
      else if (S.step === 5 && S.motes && S.motes.motes[i]) { c = [233, 0, 140]; a = 255; }
      else if (S.step === 5 && S.sel[i]) { const edge = around(i).some(j => j < 0 || !S.sel[j]); c = [0, 200, 224]; a = edge ? 255 : 105; }
      else if (S.step === 5 && around(i).some(j => j >= 0 && S.sel[j])) { c = [16, 24, 32]; a = 255; }
      else if (S.step === 5 && S.doubt[i]) { c = (x + y) % (8 * d) < 4 * d ? [255, 190, 0] : [255, 226, 130]; a = 215; }
      else if (showRes && S.residuals.pixels[i]) { c = [233, 0, 140]; a = 255; }
      if (a) data.data.set([c[0], c[1], c[2], a], i * 4);
    }
    ctx.putImageData(data, 0, 0);
    if (showRes) {
      const s = Math.max(2, 3 / S.k.s); ctx.lineWidth = s; ctx.strokeStyle = '#E9008C';
      for (const f of S.residuals.boxes) {
        const { x0, y0, x1, y1 } = f.box, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, r = Math.max(6 * s, Math.hypot(x1 - x0, y1 - y0) / 2 + 4 * s);
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
      }
    }
    if (S.step === 5 && S.fragments) {
      const s = Math.max(2, 3 / S.k.s); ctx.lineWidth = s; ctx.strokeStyle = ctx.fillStyle = '#E9008C';
      for (const f of S.fragments) {
        const { x0, y0, x1, y1 } = f.box, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, r = Math.max(5 * s, Math.hypot(x1 - x0, y1 - y0) / 2 + 3 * s);
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
        for (const i of f.pixels) ctx.fillRect(i % w, (i / w) | 0, 1, 1);
      }
    }
  }
  // lazo en píxeles de pantalla: grafito, blanco y el color de la acción; punto de partida visible
  let stroke = null;
  function drawStroke() {
    const r = vp.getBoundingClientRect(), k = window.devicePixelRatio || 1, ctx = strokeCanvas.getContext('2d');
    if (strokeCanvas.width !== Math.round(r.width * k) || strokeCanvas.height !== Math.round(r.height * k)) { strokeCanvas.width = Math.round(r.width * k); strokeCanvas.height = Math.round(r.height * k); }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, strokeCanvas.width, strokeCanvas.height);
    if (!stroke) return;
    ctx.setTransform(k, 0, 0, k, -r.left * k, -r.top * k);
    const accent = S.mode === 'add' || S.hole ? '#00C8E0' : '#E90045', path = () => { ctx.beginPath(); stroke.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); };
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const [width, color] of [[12, '#101820'], [8.5, '#FFFFFF'], [4.5, accent]]) { path(); ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke(); }
    const [first, last] = [stroke[0], stroke[stroke.length - 1]];
    ctx.setLineDash([2, 9]); ctx.lineWidth = 3; ctx.strokeStyle = '#101820'; ctx.beginPath(); ctx.moveTo(...last); ctx.lineTo(...first); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(first[0], first[1], 11, 0, 7); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = '#101820'; ctx.stroke();
    ctx.beginPath(); ctx.arc(first[0], first[1], 5, 0, 7); ctx.fillStyle = accent; ctx.fill();
  }
  function redraw() { if (!S.img || vp.hidden) return; drawBase(); drawOverlay(); drawStroke(); }

  let rimTimer;
  function applyView() {
    $('inner').style.transform = `translate(${S.k.x}px, ${S.k.y}px) scale(${S.k.s})`;
    clearTimeout(rimTimer); rimTimer = setTimeout(() => { if (S.img && S.step === 5 && !vp.hidden && rimWidth() !== rim) drawOverlay(); }, 140);
  }
  function fit() { // ajusta a los límites visibles de la figura, dejando libre el sitio de los controles
    if (!S.img || vp.hidden) return;
    const r = vp.getBoundingClientRect();
    if (!r.width) return;
    S.zoomed = false;
    const desktop = window.innerWidth >= 900;
    const pad = S.step === 5 ? { t: desktop ? 10 : (r.width > 700 ? 8 : 64), b: 8, x: 8 } : S.step === 6 ? { t: 14, b: 40, x: 44 } : S.step === 3 ? { t: 66, b: 10, x: 10 } : { t: 10, b: 10, x: 10 };
    const b = S.box, w = Math.max(40, r.width - pad.x * 2), h = Math.max(40, r.height - pad.t - pad.b);
    const s = Math.min(w / b.w, h / b.h);
    S.k = { s, x: pad.x + (w - b.w * s) / 2 - b.x * s, y: pad.t + (h - b.h * s) / 2 - b.y * s };
    applyView(); drawMeasure();
  }
  function drawMeasure() { // cotas de ancho y alto sobre la figura real
    if ($('measure').hidden || !S.img) return;
    const b = S.box, x = S.k.x + b.x * S.k.s, y = S.k.y + b.y * S.k.s, w = b.w * S.k.s, h = b.h * S.k.s;
    const [wide, tall] = [$('measure').children[0], $('measure').children[1]];
    Object.assign(wide.style, { left: x + 'px', top: y + h + 8 + 'px', width: w + 'px' });
    Object.assign(tall.style, { left: x + w + 8 + 'px', top: y + 'px', height: h + 'px' });
    wide.firstChild.textContent = mmFmt(S.project.widthMm) + ' mm';
    tall.firstChild.textContent = mmFmt(S.project.widthMm * ratio()) + ' mm';
  }
  function zoomAt(cx, cy, f) {
    const s = Math.max(0.05, Math.min(16, S.k.s * f)), r = s / S.k.s; S.zoomed = true;
    S.k.x = cx - (cx - S.k.x) * r; S.k.y = cy - (cy - S.k.y) * r; S.k.s = s; applyView();
  }
  const zoomButton = f => () => {
    if (!$('gl').hidden) return zoom3D(1 / f);
    const r = vp.getBoundingClientRect(); zoomAt(r.width / 2, r.height / 2, f);
  };
  $('zoomIn').onclick = zoomButton(1.3); $('zoomOut').onclick = zoomButton(1 / 1.3);
  $('zoomFit').onclick = () => { if (!$('gl').hidden) { build3D(); render3D(); } else fit(); };
  let lastSize = '', lastBox = null;
  new ResizeObserver(() => {
    const r = $('visual').getBoundingClientRect(), size = Math.round(r.width) + 'x' + Math.round(r.height);
    if (size === lastSize || !r.width) return;
    lastSize = size;
    if (!$('gl').hidden) { build3D(); render3D(); }
    else if (S.step === 5 && S.zoomed && lastBox) { S.k.x += (r.width - lastBox.width) / 2; S.k.y += (r.height - lastBox.height) / 2; applyView(); drawStroke(); }
    else fit();
    lastBox = { width: r.width, height: r.height };
  }).observe($('visual'));
  // ------------------------------------------------------------ gestos (solo al separar)
  const toImage = ([cx, cy]) => { const r = $('cBase').getBoundingClientRect(); return [(cx - r.left) / r.width * S.img.w, (cy - r.top) / r.height * S.img.h]; };
  let spaceDown = false;
  const setStroke = pts => { stroke = pts; if (S.img) drawStroke(); };
  const gestures = window.Gestures.create({
    strokeStart: p => setStroke([p]),
    strokeMove: setStroke,
    strokeEnd: pts => { setStroke(null); finishStroke(pts.map(toImage)); },
    tap: p => { setStroke(null); clickAt(toImage(p)); },
    cancel: () => setStroke(null),
    view: v => { const r = vp.getBoundingClientRect(); S.k.x += v.dx; S.k.y += v.dy; S.zoomed = true; zoomAt(v.cx - r.left, v.cy - r.top, v.scale); }
  });
  const pointer = e => ({ id: e.pointerId, x: e.clientX, y: e.clientY, button: e.button, pan: spaceDown });
  vp.oncontextmenu = e => e.preventDefault();
  vp.addEventListener('pointerdown', e => {
    if (!S.img || S.step !== 5 || S.building) return;
    e.preventDefault(); try { vp.setPointerCapture(e.pointerId); } catch { /* puntero ya liberado */ } gestures.down(pointer(e));
  });
  vp.addEventListener('pointermove', e => gestures.move(pointer(e)));
  vp.addEventListener('pointerup', e => gestures.up(pointer(e)));
  vp.addEventListener('pointercancel', e => gestures.cancel(pointer(e)));
  vp.addEventListener('wheel', e => {
    if (!S.img || S.step !== 5) return;
    e.preventDefault();
    const r = vp.getBoundingClientRect();
    zoomAt(e.clientX - r.left, e.clientY - r.top, e.deltaY > 0 ? 1 / 1.15 : 1.15);
  }, { passive: false });
  window.addEventListener('keydown', e => {
    if (S.building) { if (e.key === 'Escape') cancel(); return; }
    if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName) || $('modal').open || $('sheet').open) return;
    if (e.code === 'Space' && S.step === 5) { spaceDown = true; vp.classList.add('pan'); e.preventDefault(); }
    if (e.ctrlKey && e.key.toLowerCase() === 'z') { e.preventDefault(); if (S.step === 5) undoSelection(); else if (S.step === 3) undoColors(); }
    if (e.ctrlKey && e.key.toLowerCase() === 'y' && S.step === 5) { e.preventDefault(); redoSelection(); }
    if (e.key === 'Escape') { gestures.abort(); cancel(); }
  });
  window.addEventListener('keyup', e => { if (e.code === 'Space') { spaceDown = false; vp.classList.remove('pan'); } });
  // ------------------------------------------------------------ selección inteligente
  const snapshot = () => ({ sel: S.sel.slice(), doubt: S.doubt.slice() });
  function forgetNotices() { S.fragments = S.motes = S.fix = S.refusal = null; S.askDoubt = false; }
  function pushHistory() { S.undo.push(snapshot()); if (S.undo.length > 25) S.undo.shift(); S.redo = []; }
  function restoreSelection(s) { S.sel = s.sel; S.doubt = s.doubt; forgetNotices(); render(); }
  function undoSelection() { if (!S.undo.length) return; S.redo.push(snapshot()); restoreSelection(S.undo.pop()); }
  function redoSelection() { if (!S.redo.length) return; S.undo.push(snapshot()); restoreSelection(S.redo.pop()); }
  function solidWidth() {
    const { w, h } = S.img; let x0 = w, x1 = -1;
    for (let i = 0; i < w * h; i++) if (isSolid(i)) { const x = i % w; if (x < x0) x0 = x; if (x > x1) x1 = x; }
    return x1 < 0 ? w : x1 - x0 + 1;
  }
  function ratio() { // alto / ancho de la figura (sin el fondo)
    const { w, h } = S.img; let x0 = w, x1 = -1, y0 = h, y1 = -1;
    for (let i = 0; i < w * h; i++) if (isSolid(i)) { const x = i % w, y = (i - x) / w; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < 0 ? 1 : (y1 - y0 + 1) / (x1 - x0 + 1);
  }
  function strokeMask(points) {
    const { w, h } = S.img, rough = M.fillInteriors(M.polygonMask(points, w, h), w, h);
    for (let i = 0; i < rough.length; i++) if (!isSolid(i)) rough[i] = 0;
    return rough;
  }
  function finishStroke(points) {
    if (S.hole) return markHole(strokeMask(points));
    S.justSeparated = false;
    const rough = strokeMask(points);
    pushHistory(); forgetNotices();
    if (S.mode === 'remove') {
      for (let i = 0; i < rough.length; i++) if (rough[i]) { S.sel[i] = 0; S.doubt[i] = 0; }
      render(); return 
    }
    const r = SS.snap(S.source, rough, { holes: S.project.holes });
    const snapped = M.fillInteriors(r.mask, S.img.w, S.img.h);
    for (let i = 0; i < rough.length; i++) if (S.owner[i]) { rough[i] = 0; snapped[i] = 0; } // lo ya separado no se toca
    const more = SS.add(S.source, S.sel, rough, snapped, S.project.widthMm / solidWidth());
    for (let i = 0; i < snapped.length; i++) if (more.mask[i] && isSolid(i)) { S.sel[i] = 1; S.doubt[i] = 0; }
    if (!more.literal) for (let i = 0; i < r.doubt.length; i++) if (r.doubt[i] && !S.sel[i] && !S.owner[i]) S.doubt[i] = 1;
    const c = SS.clean(S.sel, S.img.w, S.img.h, S.project.widthMm / solidWidth());
    S.sel = c.mask; S.motes = c.moteCount ? c : null;
    render();
    
  }
  function clickAt([x, y]) {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= S.img.w || y >= S.img.h) return;
    const i = y * S.img.w + x, reg = SS.regions(S.source);
    if (S.hole) {
      if (reg.id[i] < 0) return note('Pulsa dentro de la zona que debe quedar atravesada.');
      return markHole(Uint8Array.from(reg.id, id => (id === reg.id[i] ? 1 : 0)));
    }
    if (reg.id[i] < 0 || S.owner[i]) return;
    pushHistory(); forgetNotices();
    for (let j = 0; j < S.sel.length; j++) if (reg.id[j] === reg.id[i] && !S.owner[j]) { S.sel[j] = S.mode === 'add' ? 1 : 0; S.doubt[j] = 0; }
    render();
  }
  function piecesChanged() { // cambió el reparto de la imagen: el historial de colores deja de ser válido
    S.colorUndo = []; S.preview = null; refreshOwner(); autoPalettes(); invalidate();
  }
  function markHole(mask) {
    for (let i = 0; i < mask.length; i++) if (mask[i]) { S.project.holes[i] = 1; S.sel[i] = 0; S.project.inserts.forEach(m => { m.mask[i] = 0; }); }
    S.hole = false; piecesChanged(); render(); note('Agujero marcado: quedará atravesado.');
  }
  function separate() {
    if (!S.img || S.building) return;
    if (S.editing != null) return saveEdit();
    if (!count(S.sel)) return note('Primero rodea la figura que quieres separar.');
    if (count(S.doubt) && !S.askDoubt) { S.askDoubt = true; render(); return note('Decide primero si incluyes las zonas marcadas.'); }
    if (S.project.inserts.length >= 7) return note('Puedes separar hasta 7 partes.');
    busy('Estamos creando el espacio para que las piezas encajen.', async () => {
      S.fragments = S.fix = S.refusal = null;
      const extractProject = { ...S.project, maxMaterials: Math.max(S.project.maxMaterials, ...pieces().map(p => p.palette.length)) };
      const r = await core('extract', { source: S.source, project: extractProject, selection: S.sel, options: {} });
      if (!r.ok) return refused(r, '');
      r.insert.user = false; S.project.inserts.push(r.insert);
      S.sel.fill(0); S.doubt.fill(0); forgetNotices(); S.undo = []; S.redo = []; S.active = S.project.inserts.length; S.colorPiece = S.active; S.justSeparated = true;
      piecesChanged();
      toast('Parte separada. Puedes rodear otra o continuar.');
    });
  }
  function refused(r, prefix) {
    S.fragments = r.fragments && r.fragments.length ? r.fragments : null;
    S.fix = r.fix && r.fix.ok ? r.fix : null;
    S.refusal = prefix + r.reason + (r.fix && !r.fix.ok ? ' ' + r.fix.reason : '');
  }
  function startEdit(index) {
    const m = S.project.inserts[index - 1];
    S.editing = index; S.active = index; S.sel = Uint8Array.from(m.mask); S.doubt.fill(0); S.undo = []; S.redo = []; forgetNotices();
    render(); note(`Editando «${m.name}»: añade o quita y guarda.`);
  }
  function stopEdit() { S.editing = null; S.sel.fill(0); S.doubt.fill(0); S.undo = []; S.redo = []; forgetNotices(); render(); }
  function saveEdit() {
    const index = S.editing, old = S.project.inserts[index - 1], mask = Uint8Array.from(S.sel);
    busy('Estamos creando el espacio para que las piezas encajen.', async () => {
      S.fragments = S.fix = S.refusal = null;
      const without = { ...S.project, maxMaterials: Math.max(S.project.maxMaterials, ...pieces().map(p => p.palette.length)), inserts: S.project.inserts.filter(m => m !== old) };
      const r = await core('extract', { source: S.source, project: without, selection: mask, options: { name: old.name, palette: old.palette } });
      if (!r.ok) return refused(r, 'No se guardaron los cambios: ');
      r.insert.assign = old.assign; r.insert.user = old.user;
      S.project.inserts.splice(index - 1, 1, r.insert);
      S.editing = null; S.sel.fill(0); forgetNotices(); S.undo = []; S.redo = [];
      piecesChanged();
      toast(`«${r.insert.name}» actualizada.`);
    });
  }
  async function removePiece(index) {
    const p = S.project.inserts[index - 1];
    if (!await confirmAsk(`¿Eliminar «${p.name}»?`, 'Su zona vuelve a la figura principal y el hueco desaparece.', 'Sí, eliminar')) return;
    P.remove(S.project, index - 1);
    S.active = 0; S.editing = null; S.sel.fill(0); forgetNotices();
    piecesChanged(); render();
  }
  // ------------------------------------------------------------ colores y filamentos
  const copyPiece = p => ({ ...p, palette: [...p.palette], assign: { ...p.assign } });
  const colorState = () => ({
    base: copyPiece(S.project.base), inserts: S.project.inserts.map(copyPiece), substitutions: S.project.substitutions && { ...S.project.substitutions },
    retired: S.project.retired && [...S.project.retired], naturals: S.source ? S.source.clusters.map(c => c.natural) : [], avail: new Set(S.avail), filaments: M.FILAMENTS.map(f => ({ ...f })),
    plan: S.plan
  });
  function restoreColors(s) {
    S.project.base = copyPiece(s.base); S.project.inserts = s.inserts.map(copyPiece);
    for (const k of ['substitutions', 'retired']) if (s[k]) S.project[k] = s[k]; else delete S.project[k];
    s.naturals.forEach((id, k) => { S.source.clusters[k].natural = id; });
    S.avail = new Set(s.avail); M.FILAMENTS.length = 0; M.FILAMENTS.push(...s.filaments.map(f => ({ ...f })));
    if ('plan' in s) S.plan = s.plan;
    updateResiduals();
  }
  function remember(state = colorState()) { S.colorUndo.push(state); if (S.colorUndo.length > 20) S.colorUndo.shift(); }
  function undoColors() {
    if (S.preview) return cancelSubstitution();
    const s = S.colorUndo.pop();
    if (!s) return toast('Todavía no hay cambios para deshacer.');
    restoreColors(s); invalidate(); render(); toast('Se recuperaron los colores anteriores.');
  }
  function previewSubstitution(from, to, { drop = false, before, pieceIndex = null } = {}) {
    if (S.preview) restoreColors(S.preview.before);
    before = before || colorState();
    if (pieceIndex != null) {
      const p = copyPiece(pieces()[pieceIndex]);
      if (!p) { restoreColors(before); render(); return; }
      const swap = id => (id === from ? to : id);
      let pixels = 0;
      const rows = usage();
      S.source.clusters.forEach((_, k) => {
        if (wanted(p, k) === from) { p.assign[k] = to; pixels += rows[pieceIndex][k]; }
      });
      const structural = p.base === from;
      const merged = byFilament(pieceIndex, rows).some(([id]) => id === to) && pixels > 0 ? [{ index: pieceIndex, name: p.name }] : [];
      p.palette = [...new Set(p.palette.map(swap).concat(pixels ? [to] : []))];
      p.base = swap(p.base);
      p.user = true;
      if (pieceIndex === 0) S.project.base = p; else S.project.inserts[pieceIndex - 1] = p;
      S.preview = { before, from, to, drop, pieceIndex, report: { merged } };
      S.compare = 'prepared'; invalidate(); render(); return;
    }
    const r = F.substitute(S.project, S.source, from, to);
    if (!r.ok) { restoreColors(before); render(); return toast(r.reason); }
    S.project.base = r.project.base; S.project.inserts = r.project.inserts; S.project.substitutions = r.project.substitutions;
    r.source.clusters.forEach((c, k) => { S.source.clusters[k].natural = c.natural; });
    S.preview = { before, from, to, drop, pieceIndex: null, report: r.report }; S.compare = 'prepared'; invalidate(); render();
  }
  function previewAdaptation() { // abre la vista previa de adaptación manteniendo los colores originales hasta que el usuario elija o use la sugerencia
    const o = overflow(0);
    if (!o) return;
    if (S.preview) restoreColors(S.preview.before);
    const before = colorState();
    S.plan = 'one';
    S.preview = { before, adapt: true, target: S.project.maxMaterials, from: null, history: [] };
    S.compare = 'prepared'; invalidate(); render();
  }
  function adaptSwap(from, to) {
    if (!S.preview?.adapt || !from || !to || from === to) return;
    S.preview.history.push(colorState());
    const p = copyPiece(S.project.base), rows = usage()[0];
    const swap = id => (id === from ? to : id);
    rows.forEach((n, k) => { if (n && wanted(p, k) === from) p.assign[k] = to; });
    p.palette = [...new Set(p.palette.map(swap))];
    p.base = swap(p.base);
    if (!p.palette.includes(p.base)) p.base = p.palette[0];
    p.user = true;
    S.project.base = p;
    S.preview.from = null;
    S.compare = 'prepared'; invalidate(); render();
  }
  function adaptAuto() {
    if (!S.preview?.adapt) return;
    const prev = colorState();
    restoreColors(S.preview.before);
    const o = overflow(0);
    if (!o) { restoreColors(prev); return; }
    S.preview.history.push(prev);
    const p = copyPiece(S.project.base), rows = usage()[0];
    const to = Object.fromEntries(o.drop.map(d => [d.id, d.to]));
    rows.forEach((n, k) => { if (n && to[wanted(p, k)]) p.assign[k] = to[wanted(p, k)]; });
    p.palette = o.keep; p.base = o.keep.includes(p.base) ? p.base : o.keep[0]; p.user = true;
    S.project.base = p;
    S.plan = 'one';
    S.preview.from = null;
    S.compare = 'prepared'; invalidate(); render();
  }
  function adaptUndo() {
    if (!S.preview?.adapt || !S.preview.history.length) return;
    restoreColors(S.preview.history.pop());
    S.preview.from = null;
    S.compare = 'prepared'; invalidate(); render();
  }
  function confirmSubstitution() {
    const { before, from, drop, adapt } = S.preview;
    if (adapt && byFilament(0).length > S.project.maxMaterials) return;
    if (drop && !F.references(S.project, S.source, from).length) dropFilament(from);
    if (adapt) S.plan = 'one';
    remember(before); S.preview = null; autoPalettes(); invalidate(); render(); toast('Cambio aplicado. Puedes deshacerlo.');
  }
  function cancelSubstitution() {
    if (!S.preview) return;
    restoreColors(S.preview.before); S.preview = null; invalidate(); render(); toast('Cambio cancelado. No se ha modificado nada.');
  }
  function dropFilament(id) {
    const f = M.FILAMENTS.find(x => x.id === id);
    S.avail.delete(id);
    if (!f) return;
    S.project.retired = [...(S.project.retired || []), { ...f }]; M.FILAMENTS.splice(M.FILAMENTS.indexOf(f), 1);
    if (S.source) resuggest(id);
  }
  async function deleteFilament(f) {
    const refs = S.source ? F.references(S.project, S.source, f.id) : [];
    if (!refs.length) {
      if (M.FILAMENTS.length <= 1) return toast('Necesitas al menos un filamento.');
      if (!await confirmAsk(`¿Eliminar ${f.name}?`, 'No se usa en tu figura.', 'Sí, eliminar')) return;
      remember(); dropFilament(f.id); invalidate(); render(); return toast(`${f.name} se quitó de tu lista.`);
    }
    const targets = M.FILAMENTS.filter(x => x.id !== f.id && S.avail.has(x.id));
    if (!targets.length) return toast('Añade otro filamento antes de sustituir este.');
    const select = el('select', { 'aria-label': 'Filamento que lo sustituye' }, ...targets.map(x => el('option', { value: x.id, textContent: x.name })));
    const to = await ask(`${f.name} está en uso`, [el('p', { textContent: 'Elige con cuál sustituirlo. Verás el cambio en tu figura antes de confirmarlo.' }), select],
      [['Volver', 'btn quiet', null], ['Ver cómo queda', 'btn primary', () => select.value]]);
    if (to) { closeSheet(); previewSubstitution(f.id, to, { drop: true }); }
  }
  async function editFilament(f) {
    const isNew = !f;
    const preset = el('select', { id: 'fPreset' }, el('option', { value: '', textContent: 'Elige un color común (opcional)' }), ...PRESETS.map(([n, hex]) => el('option', { value: hex, textContent: n })));
    const name = el('input', { id: 'fName', type: 'text', maxLength: 40, value: f ? f.name : '', placeholder: 'Por ejemplo, Morado' });
    const color = el('input', { id: 'fColor', type: 'color', value: (f ? f.hex : '#A020C0').toLowerCase() });
    const code = el('input', { id: 'fHex', type: 'text', maxLength: 7, value: color.value.toUpperCase() });
    const error = el('p', { className: 'note err', hidden: true, role: 'alert' });
    preset.onchange = () => { if (!preset.value) return; color.value = preset.value.toLowerCase(); code.value = preset.value; name.value = preset.options[preset.selectedIndex].textContent; };
    color.oninput = () => { code.value = color.value.toUpperCase(); };
    code.oninput = () => { if (/^#[0-9a-f]{6}$/i.test(code.value.trim())) color.value = code.value.trim().toLowerCase(); };
    const label = (text, control) => el('label', {}, text, control);
    const data = await ask(isNew ? 'Añade un filamento' : `Editar ${f.name}`, [
      el('p', { textContent: isNew ? 'Quedará disponible; no se usará en tu figura hasta que lo elijas.' : 'El cambio se verá en tu figura.' }),
      label('Color común', preset), label('Nombre', name), label('Muestra de color', color),
      el('details', { className: 'more' }, el('summary', { textContent: 'Código HEX' }), code), error
    ], [['Cancelar', 'btn quiet', null], [isNew ? 'Añadir filamento' : 'Guardar', 'btn primary', () => {
      const n = name.value.trim(), h = code.value.trim();
      if (!n || !/^#[0-9a-f]{6}$/i.test(h)) { error.textContent = !n ? 'Escribe un nombre para este filamento.' : 'Escribe un código como #159447.'; error.hidden = false; return undefined; }
      return { name: n, hex: h.toUpperCase() };
    }]]);
    if (!data) return;
    remember();
    if (isNew) { const id = `custom-${Date.now()}`; M.FILAMENTS.push({ id, ...data }); S.avail.add(id); }
    else Object.assign(M.FILAMENTS.find(x => x.id === f.id), data);
    invalidate(); render(); toast(isNew ? `${data.name} quedó disponible.` : `${data.name} se guardó.`);
  }
  function assignTone(k, id) { // un tono detectado pasa a otro filamento en todas las piezas
    remember();
    pieces().forEach(p => { p.assign[k] = id; p.user = false; });
    autoPalettes(); invalidate(); render(); toast('Tono cambiado. Puedes deshacerlo.');
  }
  function restoreOriginalColors() {
    if (!S.originalNaturals.length || !S.source) return;
    remember();
    S.originalNaturals.forEach((id, k) => {
      if (S.source.clusters[k]) S.source.clusters[k].natural = id;
      if (id && !S.avail.has(id) && M.FILAMENTS.some(f => f.id === id)) S.avail.add(id);
    });
    pieces().forEach(p => { p.assign = {}; p.user = false; });
    delete S.project.substitutions;
    S.colorStrategy = null;
    autoPalettes(); invalidate(); render();
    toast('Se restauraron los colores originales.');
  }
  function setCapacity(n, printer = 'own') {
    S.printer = printer; S.printerChosen = true;
    if (S.project.maxMaterials !== n) {
      S.project.maxMaterials = n;
      while (S.slots.length < n) S.slots.push(null);
      if (S.source) {
        autoPalettes();
        if (!S.project.inserts.length && oneFits()) S.colorStrategy = null;
      }
      invalidate();
    }
    if (S.source && !S.project.inserts.length) S.plan = oneFits() || S.colorStrategy === 'virtual' ? 'one' : null;
    render();
  }
  function applyCombination(index, keep, to) {
    remember();
    const p = pieces()[index], rows = usage();
    rows[index].forEach((n, k) => { if (n && to[wanted(p, k)]) p.assign[k] = to[wanted(p, k)]; });
    p.palette = keep; p.base = keep.includes(p.base) ? p.base : keep[0]; p.user = true;
    invalidate(); render(); toast('Colores cambiados. Puedes deshacerlo en «Tus colores».');
  }
  // ------------------------------------------------------------ tamaño, grosor y comprobación
  function setWidth(v) {
    const w = Math.max(20, Math.min(210, +v || 80));
    if (w === S.project.widthMm) return render();
    S.project.widthMm = w; invalidate(); render();
  }
  const PROFILE_OF = { 1.5: 'delgado', 2: 'normal', 3: 'reforzado' };
  function setThickness(v) {
    const t = Math.max(1.2, Math.min(10, +v || 3));
    if (PROFILE_OF[t]) P.applyProfile(S.project, PROFILE_OF[t]);
    else {
      P.applyProfile(S.project, t < 2 ? 'delgado' : t < 3 ? 'normal' : 'reforzado');
      if (!P.setTotal(S.project, t)) toast('Ese grosor es demasiado fino para esta figura.');
    }
    invalidate(); render();
  }
  function setClearance(v) {
    const c = Math.max(0, Math.min(0.6, +v));
    if (Math.abs(c - (S.project.clearance ?? H.CLEARANCE)) < 1e-9) return render();
    S.project.clearance = c; invalidate(); render();
  }
  const context = () => {
    const virtual = !S.project.inserts.length && S.colorStrategy === 'virtual';
    const project = virtual ? { ...S.project, maxMaterials: Math.max(S.project.maxMaterials, byFilament(0).length) } : S.project;
    return { rgba: S.img.rgba, w: S.img.w, h: S.img.h, bgMask: S.bgMask, raw: S.raw, source: S.source, project };
  };
  let checkTimer, checkId = 0;
  function scheduleCheck() { // avisos reales al tamaño elegido, sin generar archivos
    clearTimeout(checkTimer);
    const id = ++checkId; // una comprobación anterior que termine tarde no toca el estado
    if (S.step !== 6 || S.check || S.result || blocked()) { S.checking = false; return; }
    S.checking = true; // desde ya: la pausa antes de arrancar también es «comprobando»
    renderPanel();
    checkTimer = setTimeout(async () => {
      const version = S.version;
      try {
        const r = await core('build', { ctx: context(), files: false });
        if (version === S.version) S.check = r;
      } catch (e) { if (!e.cancelled) { console.error(e); toast(e.message); } }
      if (id !== checkId) return;
      S.checking = false;
      if (S.step === 6) {
        renderPanel();
        if (S.project.inserts.length) { if (gl && S.fitPreview !== '2d') gl.key = null; renderVisual(); }
      }
    }, 400);
  }
  function generate() {
    const why = blocked();
    if (why) return toast(why);
    clearTimeout(checkTimer); S.checking = false;
    busy('Estamos dando vida a tu modelo 3D.', async () => {
      const version = S.version;
      let r = await core('build', { ctx: context(), files: true });
      if (version !== S.version) return;
      if (!r.errors.length && r.files) {
        const thumbnails = [];
        for (let index = 0; index < r.pieces; index++) thumbnails.push(await renderPieceThumbnail(r, index));
        r = { ...r, files: { ...r.files, main: await Thumbnail3MF.embed(JSZip, r.files.main, thumbnails) } };
      }
      if (version !== S.version) return;
      S.result = r; S.files = r.files; S.view = 'assembled';
      if (!r.errors.length && r.files) S.reach = 8;
    });
  }
  const ready = () => !!(S.result && !S.result.errors.length && S.files);
  // ------------------------------------------------------------ 3D real (mallas del motor)
  let gl = null;
  function init3D() {
    try {
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }), scene = new THREE.Scene();
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      const camera = new THREE.PerspectiveCamera(35, 1, 1, 6000);
      scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 0.92));
      const sun = new THREE.DirectionalLight(0xffffff, 0.4); sun.position.set(40, 60, 100); scene.add(sun);
      const group = new THREE.Group(); scene.add(group);
      $('gl').append(renderer.domElement);
      gl = { renderer, scene, camera, group, yaw: -0.4, pitch: -0.3, dist: 230, shown: [] };
      const dom = renderer.domElement;
      let last = null;
      const orbit = window.Gestures.create({
        strokeStart: p => { last = p; }, strokeMove: pts => { const [x, y] = pts[pts.length - 1]; turn3D(-(x - last[0]) * 0.01, (y - last[1]) * 0.01); last = [x, y]; },
        strokeEnd: () => {}, tap: () => {}, cancel: () => {}, view: v => zoom3D(1 / v.scale)
      }, { step: 1 });
      dom.onpointerdown = e => { try { dom.setPointerCapture(e.pointerId); } catch { /* puntero ya liberado */ } orbit.down(pointer(e)); };
      dom.onpointermove = e => orbit.move(pointer(e));
      dom.onpointerup = e => orbit.up(pointer(e));
      dom.onpointercancel = e => orbit.cancel(pointer(e));
      dom.onwheel = e => { e.preventDefault(); zoom3D(e.deltaY > 0 ? 1.1 : 0.9); };
      $('gl').onkeydown = e => {
        const step = { ArrowLeft: [0.15, 0], ArrowRight: [-0.15, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15] }[e.key];
        if (step) { e.preventDefault(); turn3D(...step); }
        if (e.key === '+') zoom3D(0.85);
        if (e.key === '-') zoom3D(1.18);
      };
    } catch (e) { $('gl').append(el('p', { textContent: 'Este navegador no permite ver el modelo en 3D. Las descargas funcionan igual.' })); }
  }
  async function renderPieceThumbnail(result, index) {
    const meshes = result.meshes.filter(m => m.index === index && m.print?.length);
    if (!meshes.length) throw new Error(`No se pudo preparar la miniatura de la pieza ${index + 1}.`);
    if (gl?.renderer && THREE.WebGLRenderTarget) {
      let target, preview;
      const renderer = gl.renderer, camera = gl.camera, scene = gl.scene;
      const state = {
        target: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()).clone(), alpha: renderer.getClearAlpha(),
        cameraAspect: camera.aspect, cameraPosition: camera.position.clone(), cameraQuaternion: camera.quaternion.clone(),
        groupVisible: gl.group.visible, background: scene.background, autoClear: renderer.autoClear
      };
      try {
        const bounds = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
        for (const mesh of meshes) for (let i = 0; i < mesh.print.length; i += 3) for (let d = 0; d < 3; d++) {
          bounds[d * 2] = Math.min(bounds[d * 2], mesh.print[i + d]);
          bounds[d * 2 + 1] = Math.max(bounds[d * 2 + 1], mesh.print[i + d]);
        }
        const centre = [0, 1, 2].map(d => (bounds[d * 2] + bounds[d * 2 + 1]) / 2);
        preview = new THREE.Group();
        for (const mesh of meshes) {
          const pos = new Float32Array(mesh.print.length);
          for (let i = 0; i < pos.length; i += 3) for (let d = 0; d < 3; d++) pos[i + d] = mesh.print[i + d] - centre[d];
          const geometry = new THREE.BufferGeometry();
          geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geometry.computeVertexNormals();
          const color = new THREE.Color(mesh.hex); if (color.r + color.g + color.b < 0.15) color.set('#2a2f35');
          preview.add(new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color })));
        }
        scene.add(preview); gl.group.visible = false; scene.background = null; renderer.autoClear = true;
        camera.aspect = 1; camera.updateProjectionMatrix();
        gl.yaw = -0.4; gl.pitch = -0.22;
        const maxDim = Math.max(...[0, 1, 2].map(d => bounds[d * 2 + 1] - bounds[d * 2]), 1);
        gl.dist = Math.max(60, (maxDim / 2 / Math.tan(35 * Math.PI / 360)) * 1.24);
        const { yaw, pitch, dist } = gl;
        camera.position.set(dist * Math.sin(yaw) * Math.cos(pitch), dist * Math.sin(pitch), dist * Math.cos(yaw) * Math.cos(pitch));
        camera.lookAt(0, 0, 0);
        target = new THREE.WebGLRenderTarget(512, 512, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, stencilBuffer: false });
        renderer.setClearColor(0x000000, 0); renderer.setRenderTarget(target); renderer.clear(true, true, true); renderer.render(scene, camera);
        const pixels = new Uint8Array(512 * 512 * 4); renderer.readRenderTargetPixels(target, 0, 0, 512, 512, pixels);
        const canvas = el('canvas', { width: 512, height: 512 }), ctx = canvas.getContext('2d'), image = ctx.createImageData(512, 512);
        const row = 512 * 4;
        for (let y = 0; y < 512; y++) image.data.set(pixels.subarray((511 - y) * row, (512 - y) * row), y * row);
        ctx.putImageData(image, 0, 0);
        const png = await new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('No se pudo codificar la miniatura PNG.')), 'image/png'));
        return png;
      } catch (error) {
        console.warn('Se usará la vista superior ya preparada para la miniatura:', error);
      } finally {
        if (preview) { scene.remove(preview); for (const mesh of preview.children) { mesh.geometry.dispose(); mesh.material.dispose(); } }
        if (target) target.dispose();
        renderer.setRenderTarget(state.target); renderer.setClearColor(state.color, state.alpha); renderer.autoClear = state.autoClear;
        scene.background = state.background; gl.group.visible = state.groupVisible;
        camera.aspect = state.cameraAspect; camera.position.copy(state.cameraPosition); camera.quaternion.copy(state.cameraQuaternion); camera.updateProjectionMatrix();
      }
    }
    const flat = thumb(index, 512);
    return new Promise((resolve, reject) => flat.toBlob(blob => blob ? resolve(blob) : reject(new Error('No se pudo crear la miniatura transparente.')), 'image/png'));
  }
  function turn3D(dyaw, dpitch) { if (!gl) return; gl.yaw += dyaw; gl.pitch = Math.max(-1.5, Math.min(1.5, gl.pitch + dpitch)); render3D(); }
  function zoom3D(f) { if (!gl) return; gl.dist = Math.max(30, Math.min(2000, gl.dist * f)); render3D(); }
  function build3D() {
    if (!gl) return;
    for (const m of [...gl.group.children]) { m.geometry.dispose(); m.material.dispose(); gl.group.remove(m); }
    const key = S.step === 7 && S.view === 'print' ? 'print' : 'pos';
    const view = S.step === 8 ? 'assembled' : S.step === 6 ? S.fitPreview : S.view;
    let list = (S.step === 6 ? S.check?.meshes : S.result?.meshes) || [];
    if (view === 'cavities') list = list.filter(m => m.index === 0);
    const boxes = new Map(), whole = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
    for (const m of list) {
      const a = m[key], b = boxes.get(m.index) || [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
      for (let i = 0; i < a.length; i += 3) for (let d = 0; d < 3; d++) { b[d * 2] = Math.min(b[d * 2], a[i + d]); b[d * 2 + 1] = Math.max(b[d * 2 + 1], a[i + d]); }
      boxes.set(m.index, b);
    }
    // piezas separadas o puestas a imprimir: en fila, desplazadas sin cambiar su geometría
    const row = view === 'parts' || view === 'print', shift = new Map();
    const sorted = [...boxes].sort((a, b) => a[0] - b[0]);
    const cellW = Math.max(...sorted.map(([, b]) => b[1] - b[0]), 0) + 8, cellH = Math.max(...sorted.map(([, b]) => b[3] - b[2]), 0) + 8;
    // las filas que dejan las piezas más grandes en esta pantalla
    const view_ = $('gl').getBoundingClientRect(), fits = n => Math.min(view_.width / (n * cellW), view_.height / (Math.ceil(sorted.length / n) * cellH));
    const perRow = sorted.reduce((best, _, i) => (fits(i + 1) > fits(best) ? i + 1 : best), 1);
    sorted.forEach(([index, b], n) => {
      shift.set(index, row ? [(n % perRow) * cellW - (b[0] + b[1]) / 2, -Math.floor(n / perRow) * cellH - (b[2] + b[3]) / 2, view === 'print' ? -b[4] : 0] : [0, 0, 0]);
    });
    for (const [index, b] of boxes) for (let d = 0; d < 3; d++) { whole[d * 2] = Math.min(whole[d * 2], b[d * 2] + shift.get(index)[d]); whole[d * 2 + 1] = Math.max(whole[d * 2 + 1], b[d * 2 + 1] + shift.get(index)[d]); }
    const centre = [0, 1, 2].map(d => (whole[d * 2] + whole[d * 2 + 1]) / 2);
    gl.shown = [];
    for (const m of list) {
      const g = new THREE.BufferGeometry(), pos = m[key].slice(), o = shift.get(m.index);
      for (let i = 0; i < pos.length; i += 3) for (let d = 0; d < 3; d++) pos[i + d] += o[d] - centre[d];
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.computeVertexNormals();
      const color = new THREE.Color(m.hex); if (color.r + color.g + color.b < 0.15) color.set('#2a2f35');
      gl.group.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color })));
      // los huecos de una base oscura no se distinguen solo con la luz: se dibujan sus aristas reales
      if (m.index === 0 && (view === 'cavities' || view === 'parts')) gl.group.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), new THREE.LineBasicMaterial({ color: '#00C8E0' })));
      gl.shown.push(m.index);
    }
    gl.yaw = view === 'assembled' ? -0.4 : 0;
    gl.pitch = view === 'print' ? -0.75 : view === 'assembled' ? -0.22 : -0.45;
    gl.size = [whole[1] - whole[0] || 80, whole[3] - whole[2] || 80];
    const box = $('gl').getBoundingClientRect();
    gl.dist = frameDistance(box.height ? box.width / box.height : 1);
  }
  function frameDistance(aspect) { // el conjunto llena la vista (campo vertical de 35°)
    const [wide, tall] = gl.size, tan = Math.tan(35 * Math.PI / 360);
    return Math.max(60, Math.max(tall / 2 / tan, wide / 2 / (tan * aspect)) * 1.18);
  }
  function aim() {
    const { yaw, pitch, dist } = gl;
    gl.camera.position.set(dist * Math.sin(yaw) * Math.cos(pitch), dist * Math.sin(pitch), dist * Math.cos(yaw) * Math.cos(pitch));
    gl.camera.lookAt(0, 0, 0); gl.renderer.render(gl.scene, gl.camera);
  }
  function render3D() {
    if (!gl || $('gl').hidden) return;
    const box = $('gl').getBoundingClientRect();
    if (!box.width) return;
    gl.renderer.setSize(box.width, box.height, false); gl.camera.aspect = box.width / box.height; gl.camera.updateProjectionMatrix();
    aim();
  }
  for (const b of $('views').children) b.onclick = () => { S.view = b.dataset.v; if (gl) gl.key = null; renderVisual(); };
  for (const b of $('compare').children) b.onclick = () => { S.compare = b.dataset.c; renderVisual(); };
  for (const b of $('fitView').children) b.onclick = () => { S.fitPreview = b.dataset.fv; if (gl) gl.key = null; renderVisual(); };

  function thumb(index, N = 96) {
    const { w, h } = S.img, c = el('canvas', { width: N, height: N }), ctx = c.getContext('2d');
    const mine = i => isSolid(i) && S.owner[i] === index;
    let x0 = w, x1 = -1, y0 = h, y1 = -1;
    for (let i = 0; i < w * h; i++) if (mine(i)) { const x = i % w, y = (i - x) / w; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return c;
    const s = N / Math.max(x1 - x0 + 1, y1 - y0 + 1), ox = (N - (x1 - x0 + 1) * s) / 2, oy = (N - (y1 - y0 + 1) * s) / 2, img = ctx.createImageData(N, N);
    for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
      const sx = Math.floor((px - ox) / s) + x0, sy = Math.floor((py - oy) / s) + y0;
      if (sx < x0 || sx > x1 || sy < y0 || sy > y1 || !mine(sy * w + sx)) continue;
      img.data.set([...S.E.hexToRgb(pieceColor(sy * w + sx)), 255], (py * N + px) * 4);
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }
  // ------------------------------------------------------------ descargas y proyectos
  const save = (blob, name) => { const a = el('a', { href: URL.createObjectURL(blob), download: name }); (document.querySelector('dialog[open]') || document.body).append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  function downloadPng() {
    const c = el('canvas', { width: S.img.w, height: S.img.h });
    c.getContext('2d').putImageData(preparedPixels(), 0, 0);
    c.toBlob(b => save(b, `${S.name}_preparada.png`));
  }
  const pack = mask => { const runs = []; let v = 0, n = 0; for (let i = 0; i < mask.length; i++) { if ((mask[i] ? 1 : 0) !== v) { runs.push(n); v ^= 1; n = 0; } n++; } runs.push(n); return runs; };
  function saveProject() { // mismo formato que el núcleo; `naturals` y `ux` son añadidos opcionales
    if (!S.img) return;
    if (S.preview) return toast('Confirma o cancela el cambio de color antes de guardar.');
    const data = {
      name: S.name, image: S.img.canvas.toDataURL('image/png'), analysis: { removeBg: S.removeBg, tolerance: String(S.tolerance), k: String(S.detail) },
      project: P.packProject(S.project),
      final: {
        version: 2, filaments: M.FILAMENTS.map(f => ({ ...f, on: S.avail.has(f.id) })), profile: S.project.profile, total: total(),
        naturals: S.source.clusters.map(c => c.natural), ux: {
          printer: S.printer, printerChosen: S.printerChosen, plan: S.plan, screen: S.step, sample: S.sample,
          slots: S.slots, colorStrategy: S.colorStrategy, originalNaturals: S.originalNaturals
        }
      }
    };
    save(new Blob([JSON.stringify({ app: 'DiegoDebian Figure Studio', version: 1, mode: 'hibrido', data })], { type: 'application/json' }), `${S.name}_proyecto.json`);
    S.dirty = false;
  }
  async function openProject(file, checked) {
    checked = checked || await Security.validateProjectFile(file);
    if (!checked.ok) throw new Error(checked.message);
    const p = checked.parsed, d = p.data, final = d.final || {}, ux = final.ux || {};
    const fileName = (d.name || 'figura') + (checked.image.mime === 'image/jpeg' ? '.jpg' : checked.image.mime === 'image/webp' ? '.webp' : '.png');
    const removeBg = d.analysis?.removeBg ?? true, detail = checked.k;
    const imported = (checked.filaments?.length ? checked.filaments : DEFAULTS).map(f => {
      const clean = { id: f.id, name: f.name, hex: f.hex.toUpperCase() };
      if (f.origin !== undefined) clean.origin = f.origin;
      if (f.active !== undefined) clean.active = f.active;
      return clean;
    });
    const prepared = await prepareImage(checked.imageBlob, fileName, { removeBg, tolerance: checked.tolerance, detail, sample: !!ux.sample, filaments: imported }, checked.image);
    if (checked.legacy) {
      applyPreparedImage(prepared); S.step = 1; S.needFit = true;
      return toast('Proyecto de un método anterior: se cargó solo su imagen.');
    }

    let project;
    try { project = P.unpackProject(d.project, prepared.img.w * prepared.img.h, { total: final.total, profile: final.profile }); }
    catch { throw new Error('El proyecto contiene piezas incompletas o dañadas. No se cambió tu proyecto actual.'); }
    const retired = (checked.retired || []).map(f => ({ id: f.id, name: f.name, hex: f.hex.toUpperCase(), ...(f.origin !== undefined ? { origin: f.origin } : {}) }));
    const ids = new Set([...imported, ...retired].map(f => f.id));
    const allPieces = [project.base, ...project.inserts], clusterCount = prepared.analysis.source.clusters.length;
    const assignmentOk = allPieces.every(piece => [...Object.keys(piece.assign || {})].every(k => Number(k) < clusterCount));
    const invalidNaturals = final.naturals !== undefined && (final.naturals.length !== clusterCount || !final.naturals.every(id => ids.has(id)));
    const invalidOriginalNaturals = ux.originalNaturals !== undefined && (ux.originalNaturals.length !== clusterCount || !ux.originalNaturals.every(id => ids.has(id)));
    if (!assignmentOk || invalidNaturals || invalidOriginalNaturals) {
      throw new Error('Los colores de las piezas no coinciden con la imagen y los filamentos guardados. No se cambió tu proyecto actual.');
    }

    // Se prepara imagen, análisis, filamentos y geometría de proyecto antes de tocar el estado abierto.
    const previous = { ...S }, previousFilaments = M.FILAMENTS.map(f => ({ ...f }));
    try {
      M.FILAMENTS.splice(0, M.FILAMENTS.length, ...imported);
      S.avail = new Set(checked.filaments.length ? checked.filaments.filter(f => f.on !== false).map(f => f.id) : imported.map(f => f.id));
      S.removeBg = removeBg; S.tolerance = checked.tolerance; S.detail = detail;
      applyPreparedImage(prepared, { keep: true });
      project.retired = retired;
      project.base.user = true; for (const m of project.inserts) m.user = true;
      S.project = project;
      const naturals = final.naturals;
      if (naturals?.length === S.source.clusters.length) naturals.forEach((id, k) => { S.source.clusters[k].natural = id; });
      else resuggest();
      S.originalNaturals = ux.originalNaturals?.length === S.source.clusters.length ? [...ux.originalNaturals] : S.source.clusters.map(c => c.natural);
      const size = S.img.w * S.img.h;
      S.sel = new Uint8Array(size); S.doubt = new Uint8Array(size); S.undo = []; S.redo = []; forgetNotices();
      S.editing = null; S.hole = false; S.active = 0; S.preview = null; S.colorUndo = [];
      S.printer = ux.printer === 'none' ? 'none' : 'own'; S.printerChosen = ux.printerChosen ?? true;
      S.slots = Array.isArray(ux.slots) ? [...ux.slots] : [...S.avail].slice(0, S.project.maxMaterials);
      while (S.slots.length < S.project.maxMaterials) S.slots.push(null);
      S.plan = S.project.inserts.length ? 'many' : ux.plan === 'many' ? 'many' : 'one';
      S.colorStrategy = ux.colorStrategy || (!S.project.inserts.length && !oneFits() ? 'virtual' : null);
      S.customWidth = S.customThickness = false;
      refreshOwner(); autoPalettes(); invalidate(); S.dirty = false;
      const screen = +ux.screen; // los proyectos anteriores numeraban seis pasos: se abren en «Tus colores»
      S.step = Math.min(7, Math.max(1, screen || 3)); S.reach = 7;
      findBounds(); S.needFit = true;
      toast('Proyecto abierto con tus partes y colores.');
    } catch {
      Object.assign(S, previous); M.FILAMENTS.splice(0, M.FILAMENTS.length, ...previousFilaments);
      throw new Error('No se pudo validar el proyecto. Tu proyecto actual sigue intacto.');
    }
  }

  // ------------------------------------------------------------ hoja contextual
  let sheetFill = null;
  const sheet = $('sheet');
  function openSheet(title, fill) { sheetFill = fill; $('sheetTitle').textContent = title; $('sheetBody').replaceChildren(...fill().filter(Boolean)); if (!sheet.open) sheet.showModal(); }
  function closeSheet() { sheetFill = null; if (sheet.open) sheet.close(); }
  function refreshSheet() { if (sheet.open && sheetFill) $('sheetBody').replaceChildren(...sheetFill().filter(Boolean)); }
  $('sheetClose').onclick = closeSheet;
  sheet.onclose = () => { sheetFill = null; };
  sheet.onclick = e => { if (e.target === sheet) closeSheet(); };

  // ------------------------------------------------------------ ilustraciones (dibujos propios, no fotografías)
  const svg = (markup, cls = '') => { const d = el('div', { className: 'art ' + cls, 'aria-hidden': 'true' }); d.innerHTML = markup; return d; };
  const spool = (color, x = 0) => `<g transform="translate(${x} 0)"><ellipse cx="14" cy="30" rx="11" ry="24" fill="#101820"/><rect x="14" y="10" width="22" height="40" rx="5" fill="${color}"/><path d="M18 14v32M24 12v36M30 14v32" stroke="#fff" stroke-opacity=".35" stroke-width="2"/><ellipse cx="36" cy="30" rx="11" ry="24" fill="#2b3540"/><ellipse cx="36" cy="30" rx="4" ry="9" fill="#F5F4EF"/></g>`;
  const SPOOL_COLORS = ['#E90045', '#00C8E0', '#FFC400', '#A020C0'];
  const spools = n => svg(`<svg viewBox="0 0 ${50 + (n - 1) * 22} 60">${SPOOL_COLORS.slice(0, n).map((c, i) => spool(c, i * 22)).join('')}</svg>`, 'spools');
  const star = 'M60 14c8 0 12 10 18 14s18 2 20 10-8 14-8 22 8 18 2 24-18 0-26 3-12 13-20 11-9-13-16-17-19-2-21-10 9-14 9-21-9-17-3-23 18-1 25-4 12-9 20-9z';
  const ART_ONE = `<svg viewBox="0 0 160 120"><g transform="translate(20 4)"><path d="${star}" fill="#101820"/><circle cx="60" cy="60" r="31" fill="#FFC400"/><circle cx="49" cy="55" r="4" fill="#101820"/><circle cx="71" cy="55" r="4" fill="#101820"/><path d="M48 70q12 11 24 0" fill="none" stroke="#101820" stroke-width="4" stroke-linecap="round"/><path d="M60 27c5-7 15-1 9 6l-9 8-9-8c-6-7 4-13 9-6z" fill="#E90045"/></g></svg>`;
  const ART_MANY = `<svg viewBox="0 0 160 120"><path transform="translate(2 14) scale(.95)" d="${star}" fill="#101820"/><circle cx="59" cy="71" r="28" fill="#5b6774"/><circle cx="59" cy="71" r="28" fill="none" stroke="#00C8E0" stroke-width="3" stroke-dasharray="7 5"/><g transform="translate(116 46)"><circle r="29" fill="#FFC400"/><circle cx="-10" cy="-5" r="4" fill="#101820"/><circle cx="10" cy="-5" r="4" fill="#101820"/><path d="M-12 9q12 11 24 0" fill="none" stroke="#101820" stroke-width="4" stroke-linecap="round"/></g><path d="M122 92c-14 18-34 16-46 4" fill="none" stroke="#E90045" stroke-width="4" stroke-linecap="round"/><path d="M75 104v-10h11" fill="none" stroke="#E90045" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const ICON = {
    image: '<svg viewBox="0 0 32 32"><rect x="3" y="5" width="26" height="22" rx="4" fill="none" stroke="currentColor" stroke-width="2.5"/><circle cx="11" cy="12" r="2.6" fill="#00C8E0"/><path d="M5 25l8-9 5 5 4-4 5 8z" fill="#00C8E0"/></svg>',
    cube: '<svg viewBox="0 0 32 32"><path d="M16 3l11 6v14l-11 6-11-6V9z M5 9l11 6 11-6 M16 15v14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/></svg>',
    print: '<svg viewBox="0 0 32 32"><path d="M8 12V4h16v8 M6 12h20a3 3 0 013 3v9h-6v-5H9v5H3v-9a3 3 0 013-3z" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/><rect x="10" y="23" width="12" height="6" rx="2" fill="#E90045"/></svg>',
    upload: '<svg viewBox="0 0 32 32"><path d="M16 21V5 M9 11l7-7 7 7 M5 20v6a2 2 0 002 2h18a2 2 0 002-2v-6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    whatsapp: '<svg viewBox="0 0 32 32"><path d="M16 3a13 13 0 00-11.2 19.6L3 29l6.6-1.7A13 13 0 1016 3z" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/><path d="M12.2 10.6c-.3-.7-.6-.7-.9-.7h-.8c-.3 0-.8.1-1.2.6-.4.5-1.5 1.5-1.5 3.6s1.5 4.2 1.7 4.5c.2.3 3 4.8 7.4 6.5 3.6 1.4 4.4 1.2 5.2 1.1.8-.1 2.5-1 2.9-2 .4-1 .4-1.9.3-2-.1-.2-.4-.3-.9-.5l-3-1.5c-.4-.2-.8-.3-1.1.2-.3.5-1.2 1.5-1.5 1.8-.3.3-.5.3-1 .1s-1.9-.7-3.6-2.2c-1.3-1.2-2.2-2.6-2.5-3.1-.3-.5 0-.7.2-.9.2-.2.5-.6.7-.8.2-.3.3-.5.4-.8.1-.3 0-.6-.1-.8l-1-2.5z" fill="currentColor"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
    minus: '<svg viewBox="0 0 24 24"><path d="M5 12h14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
    undo: '<svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5 M4 9h10.5a5.5 5.5 0 010 11H11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    redo: '<svg viewBox="0 0 24 24"><path d="M15 14l5-5-5-5 M20 9H9.5a5.5 5.5 0 000 11H13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    reset: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>'
  };
  const icon = name => { const s = el('span', { className: 'ico', 'aria-hidden': 'true' }); s.innerHTML = ICON[name]; return s; };
  const iconBtn = (cls, name, text, onclick, props = {}) => el('button', { type: 'button', className: cls, onclick, ...props }, icon(name), el('span', { textContent: text }));

  // ------------------------------------------------------------ 1 · Tu imagen
  function screenImage() {
    const pick = () => $('imageFile').click();
    if (S.img) {
      const n = S.significant.length || 1;
      return [
        el('p', { className: 'file-name', textContent: S.sample ? 'Estás probando con un ejemplo.' : S.fileName }),
        el('div', { className: 'sig-colors', id: 'sigColors' },
          el('p', { textContent: `¡Tu imagen tiene aproximadamente ${n} ${n === 1 ? 'color' : 'colores'}!` }),
          el('div', { className: 'sig-dots', 'aria-hidden': 'true' }, ...S.significant.map(c => swatch(c.hex, 'mini')))),
        el('div', { className: 'row center' }, btn('btn outline', 'Cambiar imagen', pick, { id: 'pickImage' })),
        el('details', { className: 'more' }, el('summary', { textContent: '¿El fondo no quedó bien?' }), ...readingControls())
      ];
    }
    const chip = (name, text) => el('li', {}, icon(name), el('span', { textContent: text }));
    const hero = el('div', { className: 'hero' },
      el('div', { className: 'hero-copy' },
        el('h1', {}, 'Convierte tus imágenes en ', el('em', { textContent: 'figuras 3D' }), ' imprimibles.'),
        el('p', { textContent: 'Crea llaveros y adornos personalizados en pocos pasos.' })),
      el('figure', { className: 'hero-art' },
        svg('<svg viewBox="0 0 48 48"><path d="M8 30 16 8M22 34 38 16M28 44l18-7" stroke="#FFC400" stroke-width="6" stroke-linecap="round"/></svg>', 'decor sparks'),
        svg(`<svg viewBox="0 0 94 60">${['#0455BC', '#FFC400', '#E90045'].map((c, i) => spool(c, i * 22)).join('')}</svg>`, 'decor reels'),
        el('img', { className: 'hero-model', src: 'assets/hero.png', alt: 'Modelo 3D del diseño «Juntos es mejor»' }),
        el('img', { className: 'hero-source', src: 'assets/juntos_es_mejor.png', alt: 'Imagen original del diseño' }),
        el('figcaption', { textContent: 'De la imagen al modelo 3D. Vista generada por la aplicación.' })),
      el('ol', { className: 'hero-flow' }, chip('image', 'Tu imagen'), chip('cube', 'Se prepara en 3D'), chip('print', 'Lista para imprimir')),
      el('div', { className: 'hero-actions' },
        iconBtn('btn primary huge', 'upload', 'Elegir mi imagen', pick, { id: 'pickImage' }),
        el('p', { className: 'drop-hint', textContent: 'También puedes arrastrar aquí un PNG, JPG o WEBP.' })));
    return [hero, svg('<svg viewBox="0 0 1200 120" preserveAspectRatio="none"><path d="M0 70C220 10 380 130 640 80S1020 10 1200 50v70H0z" fill="#00C8E0"/><path d="M0 100C260 50 430 140 700 100s330-80 500-60v80H0z" fill="#A020C0"/><path d="M0 120c300-60 520 20 760-10s300-70 440-40v50z" fill="#E90045"/></svg>', 'waves')];
  }
  function readingControls() {
    const reanalyze = apply => busy('Analizando tu imagen…', async () => { apply(); analyze(); newProject(); });
    const change = async apply => {
      if (S.project.inserts.length && !await confirmAsk('¿Volver a analizar la imagen?', 'Se perderán las partes separadas y los cambios de color.', 'Sí, analizar')) return render();
      reanalyze(apply);
    };
    const bg = el('input', { type: 'checkbox', checked: S.removeBg, id: 'removeBg' });
    bg.onchange = () => change(() => { S.removeBg = bg.checked; });
    const tol = el('input', { type: 'range', min: 5, max: 90, value: S.tolerance, id: 'tolerance' });
    tol.onchange = () => change(() => { S.tolerance = +tol.value; });
    const det = el('select', { id: 'detail' }, ...[[12, 'Todos los tonos'], [8, 'Algunos tonos juntos'], [6, 'Pocos tonos']].map(([v, t]) => el('option', { value: v, textContent: t })));
    det.value = S.detail; det.onchange = () => change(() => { S.detail = +det.value; });
    return [el('label', { className: 'field-row' }, bg, 'Quitar el fondo liso'), el('label', { className: 'field-row' }, 'Cuánto quitar', tol), el('label', { className: 'field-row' }, 'Tonos', det)];
  }

  // ------------------------------------------------------------ 2 · Tu impresora
  function assignSlot(slotIndex, id) {
    while (S.slots.length <= slotIndex) S.slots.push(null);
    S.slots[slotIndex] = id;
    if (id) S.avail.add(id);
    renderPanel();
  }
  function slotSheet(slotIndex) {
    openSheet(`Filamento #${slotIndex + 1} de tu impresora`, () => {
      const current = S.slots[slotIndex];
      const mine = M.FILAMENTS.filter(f => S.avail.has(f.id));
      const extra = PRESETS.filter(([, hex]) => !sameColor(hex));
      const custom = el('input', { type: 'color', id: 'slotColor', value: current ? hexOf(current).toLowerCase() : '#a020c0', 'aria-label': 'Color personalizado' });
      const hexIn = el('input', { type: 'text', id: 'slotHex', maxLength: 7, value: custom.value.toUpperCase(), 'aria-label': 'Código HEX' });
      custom.oninput = () => { hexIn.value = custom.value.toUpperCase(); };
      hexIn.oninput = () => { if (/^#[0-9a-f]{6}$/i.test(hexIn.value.trim())) custom.value = hexIn.value.trim().toLowerCase(); };
      const applyCustom = () => {
        const hex = (/^#[0-9a-f]{6}$/i.test(hexIn.value.trim()) ? hexIn.value.trim() : custom.value).toUpperCase();
        const found = sameColor(hex);
        let id = found && found.id;
        if (!id) { id = `custom-${Date.now()}`; M.FILAMENTS.push({ id, name: presetNameFor(hex, 'Personalizado'), hex }); S.avail.add(id); }
        closeSheet(); assignSlot(slotIndex, id);
      };
      return [
        current ? btn('btn quiet', 'Dejar canal vacío', () => { closeSheet(); assignSlot(slotIndex, null); }) : null,
        mine.length ? el('h3', { textContent: 'Tu inventario' }) : null,
        mine.length ? el('div', { className: 'tone-grid' }, ...mine.map(f => dot(f.name, f.hex, () => { closeSheet(); assignSlot(slotIndex, f.id); }, { 'data-slot-pick': f.id }))) : null,
        extra.length ? el('h3', { textContent: 'Colores comunes' }) : null,
        extra.length ? el('div', { className: 'tone-grid' }, ...extra.map(([n, hex]) => dot(n, hex, () => {
          let id = sameColor(hex)?.id;
          if (!id) { id = `custom-${Date.now()}`; M.FILAMENTS.push({ id, name: n, hex: hex.toUpperCase() }); S.avail.add(id); }
          closeSheet(); assignSlot(slotIndex, id);
        }, { 'data-slot-preset': hex }))) : null,
        el('div', { className: 'field-row' }, custom, hexIn, btn('btn outline', 'Usar este color', applyCustom, { id: 'useSlotCustom' }))
      ];
    });
  }
  function screenPrinter() {
    const current = S.printerChosen && S.printer === 'own' ? S.project.maxMaterials : 0;
    const option = n => el('button', { type: 'button', className: 'choice' + (current === n ? ' on' : ''), 'data-capacity': String(n), 'aria-pressed': String(current === n), onclick: () => { S.moreColors = false; setCapacity(n); } },
      spools(n), el('b', { textContent: n === 1 ? '1 color' : `${n} colores` }));
    const more = S.moreColors || current > 4, value = current > 4 ? current : 5;
    const cap = S.project.maxMaterials;
    const activeSlots = Array.from({ length: cap }, (_, i) => S.slots[i] || null);
    const assigned = activeSlots.filter(Boolean).length;
    return [
      el('div', { className: 'printer-own' },
        el('div', { className: 'printer-grid', role: 'group', 'aria-label': 'Colores por impresión' }, ...[1, 2, 3, 4].map(option)),
        more ? el('div', { className: 'stepper-num' },
          btn('round', '−', () => setCapacity(Math.max(5, value - 1)), { id: 'capMinus', 'aria-label': 'Un color menos', disabled: value <= 5 }),
          el('b', { id: 'capValue', textContent: `${value} colores` }),
          btn('round', '+', () => setCapacity(Math.min(10, value + 1)), { id: 'capPlus', 'aria-label': 'Un color más', disabled: value >= 10 }))
          : btn('link', 'Mi impresora usa más de 4', () => { S.moreColors = true; setCapacity(5); }, { id: 'moreColors' }),
        S.printerChosen && S.printer === 'own' ? el('div', { className: 'slots-box', id: 'printerSlots' },
          el('p', { className: 'slots-head', textContent: `Filamentos en tu impresora (${assigned}/${cap})` }),
          el('div', { className: 'slots-grid' }, ...activeSlots.map((id, i) => {
            const f = id ? fil(id) : null;
            return el('button', { type: 'button', className: 'slot-chip' + (f ? '' : ' empty'), 'data-slot': String(i), onclick: () => slotSheet(i) },
              f ? swatch(f.hex, 'mini') : el('span', { className: 'slot-empty', 'aria-hidden': 'true' }, '+'),
              el('span', { textContent: f ? `${i + 1}. ${f.name}` : `${i + 1}. Sin asignar` }));
          }))) : null,
        el('p', { className: 'fine', textContent: 'Son los filamentos que puede combinar en un mismo trabajo (por ejemplo, con un cambiador). No es el número de boquillas ni cuántas bobinas tienes guardadas.' })),
      el('section', { className: 'printer-service' + (S.printerChosen && S.printer === 'none' ? ' on' : ''), 'aria-label': 'Servicio de impresión DiegoDebian' },
        el('h2', { textContent: '¿No tienes impresora? ¡Nosotros la imprimimos por ti!' }),
        el('p', { textContent: 'Crea tu proyecto gratis y, cuando termines, envíanos tu diseño. Nosotros lo convertimos en una figura real.' }),
        btn('btn primary huge', 'Crear mi figura y encargarla', () => { S.moreColors = false; setCapacity(4, 'none'); go(3); }, { id: 'noPrinter', 'aria-pressed': String(S.printerChosen && S.printer === 'none') }),
        el('p', { className: 'service-ship', textContent: 'Envíos a toda Colombia.' }))
    ];
  }

  // ------------------------------------------------------------ 3 · Tus colores
  const sameColor = hex => M.FILAMENTS.find(f => S.avail.has(f.id) && f.hex.toUpperCase() === hex.toUpperCase());
  function trySwap(from, name, hex, pieceIndex = null) { // un color habitual que aún no está en la lista se añade dentro de la misma vista previa
    closeSheet();
    if (S.preview) cancelSubstitution();
    const found = sameColor(hex);
    if (found && found.id === from) return toast('Ya es ese color.');
    const before = colorState();
    let id = found && found.id;
    if (!id) { id = `custom-${Date.now()}`; M.FILAMENTS.push({ id, name, hex: hex.toUpperCase() }); S.avail.add(id); }
    previewSubstitution(from, id, { before, pieceIndex });
  }
  const dot = (name, hex, onclick, props = {}) => el('button', { type: 'button', className: 'tone-pick', onclick, ...props }, swatch(hex), el('span', { textContent: name }));
  function colorSheet(from, pieceIndex = null) {
    const pieceLabel = pieceIndex != null ? ` en ${pieceIndex === 0 ? 'Figura principal' : pieces()[pieceIndex]?.name}` : '';
    openSheet(`Cambiar ${nameOf(from).toLowerCase()}${pieceLabel} por…`, () => {
      const mine = M.FILAMENTS.filter(f => f.id !== from && S.avail.has(f.id));
      const extra = PRESETS.filter(([, hex]) => !sameColor(hex));
      const custom = el('input', { type: 'color', id: 'customColor', value: '#a020c0', 'aria-label': 'Otro color' });
      return [
        mine.length ? el('h3', { textContent: 'Tus filamentos' }) : null,
        mine.length ? el('div', { className: 'tone-grid' }, ...mine.map(f => dot(f.name, f.hex, () => { closeSheet(); previewSubstitution(from, f.id, { pieceIndex }); }, { 'data-target': f.id }))) : null,
        extra.length ? el('h3', { textContent: 'Más colores' }) : null,
        extra.length ? el('div', { className: 'tone-grid' }, ...extra.map(([n, hex]) => dot(n, hex, () => trySwap(from, n, hex, pieceIndex), { 'data-preset': hex }))) : null,
        el('div', { className: 'field-row' }, custom, btn('btn outline', 'Usar este color', () => trySwap(from, 'Personalizado', custom.value, pieceIndex), { id: 'useCustom' }))
      ];
    });
  }
  function filamentSheet() {
    openSheet('Mis filamentos', () => {
      const rows = usage();
      return [
        el('p', { className: 'fine', textContent: 'Los colores que tienes para fabricar. Puedes tener más de los que entran en una impresión.' }),
        ...M.FILAMENTS.map(f => el('div', { className: 'filament-row', 'data-filament': f.id }, swatch(f.hex), el('b', { textContent: f.name + (S.avail.has(f.id) ? '' : ' (guardado)') }),
          S.avail.has(f.id) ? null : btn('link', 'Usar', () => { remember(); S.avail.add(f.id); invalidate(); render(); }),
          btn('link', 'Editar', () => editFilament(f), { 'aria-label': `Editar ${f.name}` }),
          btn('link', 'Quitar', () => deleteFilament(f), { 'aria-label': `Eliminar ${f.name}` }))),
        btn('btn outline', 'Añadir un filamento', () => editFilament(null), { id: 'addFilament' }),
        el('details', { className: 'more', id: 'tones', open: S.tonesOpen, ontoggle: e => { S.tonesOpen = e.target.open; } },
          el('summary', { textContent: 'Corregir un tono de la imagen' }),
          ...S.source.clusters.map((c, k) => {
            const current = pieces().map((p, i) => (rows[i][k] ? M.filamentFor(p, S.source, k) || wanted(p, k) : null)).find(Boolean) || c.natural;
            const select = el('select', { 'aria-label': `Filamento para el tono ${k + 1}`, 'data-tone': String(k) }, ...M.FILAMENTS.filter(f => S.avail.has(f.id)).map(f => el('option', { value: f.id, textContent: f.name })));
            select.value = current; select.onchange = () => assignTone(k, select.value);
            return el('label', { className: 'field-row' }, swatch(c.hex), select);
          }))
      ];
    });
  }
  function proposalBox(index, o) {
    const p = pieces()[index];
    const sels = o.drop.map(d => { const s = el('select', { 'aria-label': `Cambiar ${nameOf(d.id)} por` }, ...o.keep.map(id => el('option', { value: id, textContent: nameOf(id) }))); s.value = d.to; return [d.id, s]; });
    return el('div', { className: 'proposal' },
      el('p', { textContent: `«${p.name}» usa ${o.keep.length + o.drop.length} colores y cada impresión admite ${S.project.maxMaterials}. Nada cambia hasta que lo apliques.` }),
      ...sels.map(([id, s]) => el('label', { className: 'field-row' }, swatch(hexOf(id)), `${nameOf(id)} pasa a`, s)),
      btn('btn primary apply-proposal', 'Aplicar estos cambios', () => { applyCombination(index, o.keep, Object.fromEntries(sels.map(([id, s]) => [id, s.value]))); closeSheet(); }));
  }
  const overflowing = () => pieces().map((_, i) => [i, overflow(i)]).filter(x => x[1]);
  const proposalSheet = () => openSheet('Colores que no caben', () => overflowing().map(([i, o]) => proposalBox(i, o)));
  function screenColors() {
    if (S.preview) {
      if (S.preview.adapt) {
        const list = byFilament(0), count = list.length, limit = S.preview.target || S.project.maxMaterials;
        const ok = count <= limit, ids = list.map(([id]) => id);
        const from = ids.includes(S.preview.from) ? S.preview.from : null;
        S.preview.from = from;
        const targets = from ? ids.filter(id => id !== from) : [];
        return [el('div', { className: 'confirm adapt-box', id: 'subBox', 'aria-live': 'polite' },
          el('p', { id: 'adaptCount', className: 'note ' + (ok ? 'ok' : 'warn'), textContent: ok
            ? `¡Listo! Tu figura usa ${count} de ${limit} colores. Ya puedes confirmar o seguir ajustando.`
            : `Tu figura usa ${count} de ${limit} colores. Elige qué color sustituir por otro.` }),
          el('div', { className: 'adapt-step' },
            el('p', { className: 'fine', textContent: from ? `1. Color elegido para sustituir: ${nameOf(from)}` : '1. Toca el color que quieres sustituir:' }),
            el('div', { className: 'swatches' }, ...ids.map(id => el('button', {
              type: 'button', className: 'swatch-big' + (id === from ? ' on' : ''), 'data-adapt-from': id,
              'aria-pressed': String(id === from),
              onclick: () => { S.preview.from = S.preview.from === id ? null : id; renderPanel(); }
            }, swatch(hexOf(id)), el('span', { textContent: nameOf(id) }))))),
          from ? el('div', { className: 'adapt-step', id: 'adaptTargetStep' },
            el('p', { className: 'fine', textContent: `2. ¿Por cuál de los otros colores sustituyes ${nameOf(from)}?` }),
            el('div', { className: 'swatches' }, ...targets.map(id => el('button', {
              type: 'button', className: 'swatch-big', 'data-adapt-to': id,
              onclick: () => adaptSwap(from, id)
            }, swatch(hexOf(id)), el('span', { textContent: nameOf(id) }))))) : null,
          el('div', { className: 'row center' },
            btn('btn quiet', S.preview.history.length ? 'Restaurar propuesta automática' : 'Aplicar propuesta automática', adaptAuto, { id: 'adaptAuto' }),
            btn('btn quiet', 'Deshacer', adaptUndo, { id: 'adaptUndo', disabled: !S.preview.history.length })),
          el('div', { className: 'row center' },
            btn('btn outline', 'Cancelar', cancelSubstitution, { id: 'subNo' }),
            btn('btn primary', 'Confirmar adaptación', confirmSubstitution, { id: 'subOk', disabled: !ok })))];
      }
      const r = S.preview.report;
      const scope = S.preview.pieceIndex != null ? ` (solo en ${S.preview.pieceIndex === 0 ? 'Figura principal' : pieces()[S.preview.pieceIndex]?.name})` : '';
      return [el('div', { className: 'confirm', id: 'subBox', 'aria-live': 'polite' },
        el('div', { className: 'swap' }, swatch(hexOf(S.preview.from) === '#888888' ? '#888888' : hexOf(S.preview.from)), el('b', { textContent: `${nameOf(S.preview.from)} → ${nameOf(S.preview.to)}${scope}` }), swatch(hexOf(S.preview.to))),
        el('p', { className: 'fine', textContent: r.merged.length ? 'Esos dos colores dejarán de distinguirse.' : 'Mira tu figura. ¿Te gusta así?' }),
        el('div', { className: 'row center' }, btn('btn outline', 'Cancelar', cancelSubstitution, { id: 'subNo' }), btn('btn primary', 'Usar este color', confirmSubstitution, { id: 'subOk' })))];
    }
    const hybrid = S.project.inserts.length > 0;
    const cap = capacity();
    if (hybrid) {
      if (S.colorPiece >= pieces().length) S.colorPiece = 0;
      const idx = S.colorPiece, piece = pieces()[idx], pCap = cap.pieces[idx];
      const list = byFilament(idx), overIdx = overflow(idx);
      // En modo híbrido también incluimos el material estructural si no aparece en la cara
      const shownIds = [...new Set([...list.map(([id]) => id), ...(piece.base ? [piece.base] : [])])];
      return [
        el('div', { className: 'piece-tabs', role: 'tablist', 'aria-label': 'Elegir parte para personalizar' },
          ...pieces().map((p, i) => {
            const pc = cap.pieces[i], label = i === 0 ? 'Figura principal' : p.name;
            return el('button', {
              type: 'button', role: 'tab', 'aria-selected': String(i === idx),
              className: 'piece-tab' + (i === idx ? ' on' : '') + (!pc.ok ? ' over' : ''), 'data-color-piece': String(i),
              onclick: () => { S.colorPiece = i; renderPanel(); }
            }, thumb(i), el('span', { className: 'pt-meta' }, el('b', { textContent: label }), el('em', { textContent: `${pc.count}/${cap.limit}` })));
          })),
        el('div', { className: 'swatches' }, ...shownIds.map(id => el('button', { type: 'button', className: 'swatch-big', 'data-used': id, onclick: () => colorSheet(id, idx) }, swatch(hexOf(id)), el('span', { textContent: nameOf(id) + (id === piece.base ? ' (base)' : '') })))),
        overIdx ? el('div', { className: 'note warn', id: 'overflow' },
          el('p', { textContent: `${idx === 0 ? 'La figura principal' : piece.name} usa ${pCap.count} filamentos (el máximo por trabajo es ${cap.limit}, contando su base).` }),
          idx === 0 && S.residuals ? el('p', { className: 'fine', textContent: `Quedan fragmentos residuales de ${S.residuals.colors.map(nameOf).join(', ')} en la figura principal (marcados en rosa).` }) : null,
          btn('link', 'Ver cómo ajustarlo', () => openSheet('Ajustar colores de ' + piece.name, () => [proposalBox(idx, overIdx)]), { id: 'suggest' }))
          : el('p', { className: 'note ok', textContent: `${idx === 0 ? 'Figura principal' : piece.name}: ${pCap.count} de ${cap.limit} filamentos (incluye base). Toca un color para cambiarlo solo aquí.` }),
        el('div', { className: 'row center' },
          btn('link', 'Mis filamentos', filamentSheet, { id: 'myFilaments' }),
          S.colorUndo.length ? btn('link', 'Deshacer', undoColors, { id: 'undoColors' }) : null)
      ];
    }

    const used = [...filamentsUsed()], fits = used.length <= S.project.maxMaterials;
    const over = overflowing();
    const activeSlots = S.slots.slice(0, S.project.maxMaterials).filter(Boolean);
    const missingSlots = S.printer === 'own' && fits ? used.map(([id]) => id).filter(id => !activeSlots.includes(id)) : [];
    const hasChanged = S.originalNaturals.length === S.source.clusters.length && (S.source.clusters.some((c, k) => c.natural !== S.originalNaturals[k]) || Object.keys(S.project.base.assign || {}).length > 0);
    return [
      el('div', { className: 'swatches' }, ...used.map(([id]) => el('button', { type: 'button', className: 'swatch-big', 'data-used': id, onclick: () => colorSheet(id, null) }, swatch(hexOf(id)), el('span', { textContent: nameOf(id) })))),
      fits ? el('div', { className: 'note ok', id: 'compatibleNote' },
        el('p', { textContent: `Compatible con tu impresora: tu figura usa ${used.length} de ${S.project.maxMaterials} colores. Toca un color para cambiarlo.` }),
        missingSlots.length ? el('p', { className: 'fine', textContent: `Falta registrar en tu impresora: ${missingSlots.map(nameOf).join(', ')}.` }) : null) : null,
      !fits && S.colorStrategy === 'virtual' ? el('div', { className: 'note info', id: 'virtualNote' },
        el('p', { textContent: 'Puedes conservar tus colores y preparar su fabricación mediante mezclas virtuales o cambios de filamento en un laminador compatible.' }),
        used.length > ENGINE_COLOR_LIMIT ? el('p', { className: 'fine', textContent: `Nota: el límite técnico comprobado del motor es de ${ENGINE_COLOR_LIMIT} colores.` }) : null) : null,
      !fits && over.length ? el('div', { className: 'strategy-box', id: 'overflow' },
        el('p', { className: 'strategy-title', textContent: `Tu imagen tiene ${used.length} colores y tu impresora admite ${S.project.maxMaterials} a la vez. Elige cómo continuar:` }),
        btn('btn primary', `Adaptar a mi impresora (${S.project.maxMaterials} colores)`, previewAdaptation, { id: 'adaptColors' }),
        btn('btn outline' + (S.colorStrategy === 'virtual' ? ' on' : ''), 'Conservar mis colores', () => { S.colorStrategy = 'virtual'; S.plan = 'one'; invalidate(); render(); }, { id: 'keepVirtual' }),
        btn('btn outline', 'Fabricar por piezas', () => { S.colorStrategy = 'many'; S.plan = 'many'; go(5); }, { id: 'keepColors' })) : null,
      el('div', { className: 'row center' },
        btn('link', 'Mis filamentos', filamentSheet, { id: 'myFilaments' }),
        S.colorUndo.length ? btn('link', 'Deshacer', undoColors, { id: 'undoColors' }) : null,
        hasChanged ? btn('link', 'Restaurar originales', restoreOriginalColors, { id: 'restoreColors' }) : null,
        fits || S.colorStrategy === 'virtual' ? btn('link', 'Separar piezas manualmente', () => { S.colorStrategy = 'many'; S.plan = 'many'; go(5); }, { id: 'goSeparate' }) : null)
    ];
  }

  // ------------------------------------------------------------ 4 · Tus piezas
  const oneFits = () => F.capacity({ ...S.project, inserts: [] }, S.source).compatible;
  async function choosePlan(plan) {
    if (plan === 'one' && S.project.inserts.length) {
      if (!await confirmAsk('¿Volver a una sola pieza?', 'Las partes separadas vuelven a unirse con la figura. Tus colores se conservan.', 'Sí, unirlas')) return;
      S.project.inserts.length = 0; S.project.base.user = false; stopEdit(); piecesChanged();
    }
    S.plan = plan; if (plan === 'many') S.reach = Math.min(S.reach, 5); render();
  }
  function screenPlan() {
    const fits = oneFits();
    const card = (plan, id, art, title, text, badge, good) => el('button', { type: 'button', id, className: 'plan' + (S.plan === plan ? ' on' : ''), 'aria-pressed': String(S.plan === plan), onclick: () => choosePlan(plan) },
      svg(art), el('b', { textContent: title }), el('span', { textContent: text }), el('em', { className: good ? 'good' : 'bad', textContent: badge }));
    return [
      el('div', { className: 'plan-grid' },
        card('one', 'planOne', ART_ONE, 'Una sola pieza', 'La figura completa, de una vez.', fits ? 'Compatible con tu impresora' : 'Tiene más colores de los que caben', fits),
        card('many', 'planMany', ART_MANY, 'Varias piezas que encajan', 'Una base con huecos y partes que se imprimen aparte.', 'Conserva más colores', true)),
      S.plan === 'one' && !fits ? el('div', { className: 'note warn' },
        el('p', { textContent: `En una sola pieza no caben todos los colores (máximo ${S.project.maxMaterials}). Cambia alguno o elige varias piezas.` }),
        btn('link', 'Volver a mis colores', () => go(3), { id: 'fixColors' })) : null
    ];
  }

  // ------------------------------------------------------------ 5 · Separa tus figuras
  const started = () => S.editing != null || !!(count(S.sel) || count(S.doubt) || S.undo.length || S.redo.length);
  function pieceSheet(index) {
    openSheet(pieces()[index]?.name || 'Pieza', () => {
      const p = pieces()[index];
      if (!p) return [];
      const name = el('input', { type: 'text', value: p.name, 'aria-label': 'Nombre de la parte' });
      name.onchange = () => { p.name = name.value.trim() || p.name; $('sheetTitle').textContent = p.name; invalidate(); render(); };
      return [
        el('div', { className: 'piece-view' }, thumb(index)), name,
        el('div', { className: 'row center' }, ...byFilament(index).map(([id]) => { const s = swatch(hexOf(id)); s.title = nameOf(id); return s; })),
        overflow(index) ? proposalBox(index, overflow(index)) : null,
        index ? el('div', { className: 'row center' },
          btn('btn outline', 'Editar contorno', () => { closeSheet(); startEdit(index); }, { id: 'editPiece' }),
          btn('btn quiet danger', 'Eliminar', () => { closeSheet(); removePiece(index); }, { id: 'removePiece' })) : null
      ];
    });
  }
  function notice() { // uno cada vez, con instrucciones sencillas y detalle técnico bajo demanda
    const box = (cls, text, ...actions) => el('div', { className: 'note ' + cls }, el('p', { textContent: text }), actions.filter(Boolean).length ? el('div', { className: 'row center' }, ...actions.filter(Boolean)) : null);
    const tech = (title, lines) => btn('link', 'Ver detalles', () => openSheet(title, () => lines.map(t => el('p', { textContent: t }))), { id: 'lassoDetails' });
    if (S.fragments) return box('warn', 'Encontramos una pequeña parte suelta. Puedes quitarla o ampliar tu selección para unirla.',
      btn('btn outline', 'Quitar parte suelta', () => { pushHistory(); for (const f of S.fragments) for (const i of f.pixels) S.sel[i] = 0; S.fragments = null; render(); }, { id: 'dropFragments' }),
      tech('Detalle de selección', [`Se detectaron ${S.fragments.length} fragmento(s) desconectados (resaltados en rosa). Cada parte separada debe formar un solo bloque continuo.`]));
    if (S.fix) return box('warn', 'Esta zona chocaría con otra pieza. Podemos recortarla automáticamente para que encaje.',
      btn('btn quiet', 'No recortar', () => { S.fix = null; render(); }),
      btn('btn outline', 'Recortar', () => { pushHistory(); S.sel = S.fix.mask.slice(); forgetNotices(); render(); }, { id: 'applyFix' }),
      tech('Detalle de encaje', [`Zona en conflicto resaltada en rojo (${S.fix.removedMm2 != null ? `${S.fix.removedMm2.toFixed(1)} mm², ${S.fix.removedPercent.toFixed(0)} %` : 'ajuste requerido'} para mantener pared entre cavidades).`]));
    if (S.refusal) return box('err', 'No pudimos separar esta parte tal como está. Ajusta un poco el contorno e inténtalo de nuevo.',
      tech('Detalle técnico', [S.refusal]));
    if (count(S.doubt)) return box('warn', 'Encontramos bordes dudosos (en amarillo). ¿Quieres incluirlos?',
      btn('btn quiet', 'No', () => { pushHistory(); S.doubt.fill(0); S.askDoubt = false; render(); }, { id: 'dropDoubt' }),
      btn('btn outline', 'Sí, incluirlos', () => { pushHistory(); for (let i = 0; i < S.doubt.length; i++) if (S.doubt[i]) { S.sel[i] = 1; S.doubt[i] = 0; } S.askDoubt = false; render(); }, { id: 'takeDoubt' }));
    if (S.motes) return box('info', 'Limpiamos unos puntos diminutos (en rosa).',
      btn('link', 'Recuperarlos', () => { pushHistory(); for (let i = 0; i < S.motes.motes.length; i++) if (S.motes.motes[i]) S.sel[i] = 1; S.motes = null; render(); }));
    return null;
  }
  function screenLasso() {
    const mode = (m, ic, text) => iconBtn('tool', ic, text, () => { S.mode = m; renderPanel(); }, { 'aria-pressed': String(S.mode === m), 'data-mode': m });
    const extracted = S.project.inserts.length;
    const active = started();
    if (S.justSeparated && !active && extracted) {
      const cap = capacity(), why = blocked();
      return [
        el('div', { className: 'lasso-top' },
          el('div', { className: 'parts', 'aria-label': 'Partes' },
            ...pieces().map((p, i) => el('button', { type: 'button', className: 'part' + (!cap.pieces[i].ok ? ' over' : ''), 'data-piece': String(i), 'aria-label': `${p.name}: ver o editar`, onclick: () => pieceSheet(i) }, thumb(i), el('span', { textContent: !cap.pieces[i].ok ? 'Colores' : p.name }))))),
        el('div', { className: 'lasso-bottom' },
          el('div', { className: 'success-card', id: 'separateSuccess' },
            el('h2', { textContent: '¡Excelente, lo conseguiste!' }),
            el('p', { textContent: 'Has separado una parte de tu figura. Ahora puedes imprimirla independientemente.' }),
            el('div', { className: 'success-pieces' },
              ...pieces().map((p, i) => {
                const pc = cap.pieces[i], label = i === 0 ? 'Figura principal' : p.name;
                return el('button', { type: 'button', className: 'sp-item' + (!pc.ok ? ' over' : ''), onclick: () => { S.colorPiece = i; go(3); } },
                  thumb(i),
                  el('span', { className: 'sp-info' },
                    el('b', { textContent: label }),
                    el('em', { textContent: `${pc.count}/${cap.limit} colores · Tocar para personalizar` })));
              })),
            why ? el('p', { className: 'note warn', textContent: S.residuals ? `Quedan fragmentos residuales de ${S.residuals.colors.map(nameOf).join(', ')} en la figura principal (marcados en rosa). Edita la pieza para incluirlos o ajusta los colores.` : `${why} Ajusta los colores o separa otra parte.` }) : null,
            el('div', { className: 'success-actions' },
              btn('btn primary', 'Continuar con mi figura', () => {
                if (!blocked()) return go(6);
                const badIdx = cap.pieces.findIndex(pc => !pc.ok);
                if (badIdx >= 0) S.colorPiece = badIdx;
                go(3);
              }, { id: 'continueAfterSeparate' }),
              btn('btn outline', 'Separar otra parte', () => { S.justSeparated = false; render(); }, { id: 'separateMore' }))))
      ];
    }
    return [
      el('div', { className: 'lasso-top' },
        extracted || overflow(0) ? el('div', { className: 'parts', 'aria-label': 'Partes' },
          ...pieces().map((p, i) => el('button', { type: 'button', className: 'part' + (overflow(i) ? ' over' : ''), 'data-piece': String(i), 'aria-label': `${p.name}: ver, editar o eliminar`, onclick: () => pieceSheet(i) }, thumb(i), el('span', { textContent: overflow(i) ? 'Colores' : p.name })))) : null,
        el('details', { className: 'more lasso-advanced', open: S.hole || undefined },
          el('summary', { textContent: S.hole ? 'Opciones avanzadas (argolla activa)' : 'Opciones avanzadas' }),
          btn('pill' + (S.hole ? ' on' : ''), S.hole ? 'Toca el hueco de la argolla' : 'Marcar argolla manualmente', () => { S.hole = !S.hole; renderPanel(); }, { id: 'holeMode', 'aria-pressed': String(S.hole) }),
          el('p', { className: 'fine', textContent: 'Los agujeros transparentes de la imagen se conservan solos.' }))),
      el('div', { className: 'lasso-bottom' },
        notice(),
        active ? el('div', { className: 'tools' },
          mode('add', 'plus', 'Ampliar'),
          mode('remove', 'minus', 'Reducir'),
          iconBtn('tool', 'undo', 'Deshacer', undoSelection, { id: 'undo', disabled: !S.undo.length }),
          S.redo.length ? iconBtn('tool', 'redo', 'Rehacer', redoSelection, { id: 'redo' }) : null,
          S.editing != null ? iconBtn('tool', 'reset', 'Salir', stopEdit, { id: 'stopEdit' }) : iconBtn('tool', 'reset', 'Reiniciar', () => { S.sel.fill(0); S.doubt.fill(0); S.undo = []; S.redo = []; forgetNotices(); render(); }, { id: 'clearSel' }))
          : el('p', { className: 'lasso-hint', textContent: 'Rodea con el dedo o el ratón la parte que quieres separar.' }),
        active ? el('p', { className: 'time-hint', textContent: 'Esta operación puede tardar entre unos segundos y dos minutos o más, según tu dispositivo y la complejidad del diseño.' }) : null)
    ];
  }

  // ------------------------------------------------------------ 6 · Tu tamaño
  function screenSize() {
    const w = S.project.widthMm, h = w * ratio(), t = total();
    const pick = (name, value, current, set, kids) => {
      const input = el('input', { type: 'radio', name, value, checked: value === current });
      input.onchange = () => set(value);
      return el('label', { className: 'pick' }, input, ...kids);
    };
    const widthKey = !S.customWidth && [40, 60, 80].includes(w) ? String(w) : 'custom';
    const thickKey = !S.customThickness && PROFILE_OF[t] ? String(t) : 'custom';
    const number = (id, value, min, max, step, set, text) => { const i = el('input', { type: 'number', id, value, min, max, step, inputMode: 'decimal' }); i.onchange = () => set(i.value); return el('label', { className: 'field-row number' }, text, i, 'mm'); };
    const bar = mm => el('i', { className: 'thick-bar', style: `height:${mm * 7}px` });
    const why = blocked(), hasParts = S.project.inserts.length > 0, gap = S.project.clearance ?? H.CLEARANCE;
    const gapKey = [0.1, 0.15, 0.25].find(x => Math.abs(gap - x) < 1e-6);
    return [
      el('p', { className: 'dims', id: 'dims' }, el('b', { textContent: `${mmFmt(w)} × ${mmFmt(h)} mm` }), el('span', { textContent: `ancho por alto · ${mmFmt(t)} mm de grosor` })),
      el('fieldset', {}, el('legend', { textContent: 'Ancho' }),
        el('div', { className: 'picks' }, ...[['40', '40 mm'], ['60', '60 mm'], ['80', '80 mm'], ['custom', 'Otro']].map(([v, text]) => pick('width', v, widthKey, x => { S.customWidth = x === 'custom'; if (x === 'custom') render(); else setWidth(x); }, [el('b', { textContent: text })]))),
        widthKey === 'custom' ? number('customWidth', w, 20, 210, 1, setWidth, 'Ancho') : null),
      el('fieldset', {}, el('legend', { textContent: 'Grosor' }),
        el('div', { className: 'picks thick' }, ...[['1.5', '1,5 mm'], ['2', '2 mm'], ['3', '3 mm'], ['custom', 'Otro']].map(([v, text]) => pick('thickness', v, thickKey, x => { S.customThickness = x === 'custom'; if (x === 'custom') render(); else setThickness(+x); }, [v === 'custom' ? el('i', { className: 'thick-bar ghost' }) : bar(+v), el('b', { textContent: text })]))),
        thickKey === 'custom' ? number('customThickness', t, 1.2, 10, 0.1, setThickness, 'Grosor') : null),
      hasParts ? el('details', { className: 'more fit-details', id: 'fitDetails', open: S.fitOpen || undefined, ontoggle: e => { S.fitOpen = e.target.open; } },
        el('summary', { textContent: 'Ajustar encaje' }),
        el('div', { className: 'picks fit-picks', role: 'radiogroup', 'aria-label': 'Ajustar encaje' },
          ...[[0.1, 'Ajustado', '0,10 mm'], [0.15, 'Normal', '0,15 mm'], [0.25, 'Holgado', '0,25 mm']].map(([v, name, sub]) =>
            pick('clearance', String(v), gapKey != null ? String(gapKey) : '', x => setClearance(+x), [el('b', { textContent: name }), el('span', { textContent: sub })]))),
        el('p', { className: 'fine center', textContent: (gapKey == null ? `Actual guardado: ${String(+gap.toFixed(2)).replace('.', ',')} mm por lado. ` : '') + 'Por lado. El encaje puede variar según la impresora.' }),
        S.fitPreview !== '2d' ? el('p', { className: 'fine center', textContent: 'La vista previa muestra el resultado visual del ensamblaje con la geometría real, sin garantizar el encaje físico.' }) : null) : null,
      el('div', { id: 'sizeCheck', 'aria-live': 'polite' },
        why ? el('div', { className: 'note warn' }, el('p', { textContent: why })) : S.check ? findings(S.check, true) : el('p', { className: 'fine center', textContent: 'Comprobando detalles y paredes…' }))
    ];
  }

  // avisos del taller agrupados y breves; toda la información original en Ver información técnica
  function findings(r, onSize) {
    const risk = re => r.findings.filter(f => f.level === 'risk' && re.test(f.code));
    const rest = r.findings.filter(f => f.level !== 'error');
    const details = rest.length ? btn('link', 'Ver información técnica', () => openSheet('Información técnica del taller', () => rest.map(f => el('p', { textContent: f.message }))), { id: 'details' }) : null;
    if (r.errors.length) return el('div', { className: 'note err' },
      el('p', {}, el('b', { textContent: 'Así no se puede fabricar. ' }), S.project.inserts.length ? 'Los huecos se estorban o quedan sin pared. Prueba un tamaño mayor o corrige la parte.' : 'Prueba un tamaño mayor o más grosor.'),
      el('div', { className: 'row center' },
        S.project.inserts.length ? btn('btn outline', 'Corregir las partes', () => go(5), { id: 'fixParts' }) : null,
        btn('link', 'Ver información técnica', () => openSheet('Qué falla', () => r.errors.map(t => el('p', { textContent: t }))), { id: 'errorDetails' })));
    const detail = risk(/^(detalle|agujero)/), walls = risk(/^(pared|isla)/), thin = total() <= 1.5;
    if (!detail.length && !walls.length && !thin) return el('div', { className: 'note ok' }, el('p', { textContent: 'No encontramos problemas a este tamaño.' }), details);
    const hasRec = onSize && r.recommendedWidthMm > S.project.widthMm && r.recommendedWidthMm <= 210;
    return el('div', { className: 'note warn' },
      detail.length ? el('p', { textContent: `Detalles pequeños: recomendamos aumentar el tamaño` + (r.recommendedWidthMm > S.project.widthMm ? ` (desde unos ${r.recommendedWidthMm} mm).` : '.') }) : null,
      thin ? el('p', { textContent: 'Resistencia: recomendamos aumentar el grosor si la pieza llevará uso frecuente.' }) : null,
      walls.length ? el('p', { textContent: 'Encaje: hay paredes estrechas que pueden quedar frágiles.' }) : null,
      el('div', { className: 'row center' },
        detail.length && hasRec ? btn('btn outline', `Usar ${r.recommendedWidthMm} mm`, () => setWidth(r.recommendedWidthMm), { id: 'useRecommended' }) : null,
        details));
  }

  // ------------------------------------------------------------ 7 · Tu modelo 3D
  function screenModel() {
    const why = blocked(), r = S.result;
    if (!r) return [
      why ? el('div', { className: 'note warn' }, el('p', { textContent: why })) : null,
      btn('btn primary huge', 'Generar mi modelo 3D', generate, { id: 'generate', disabled: !!why }),
      el('p', { className: 'fine center', textContent: `${mmFmt(S.project.widthMm)} mm de ancho · ${mmFmt(total())} mm de grosor · ${1 + S.project.inserts.length === 1 ? 'una pieza' : `${1 + S.project.inserts.length} piezas`}` }),
      el('p', { className: 'time-hint', textContent: 'Esta operación puede tardar entre unos segundos y dos minutos o más, según tu dispositivo y la complejidad del diseño.' })
    ];
    return [findings(r, false), r.errors.length ? null : el('p', { className: 'fine center', textContent: 'Arrastra para girar. Con dos dedos o la rueda, acerca.' })];
  }

  // ------------------------------------------------------------ 8 · Tu creación
  const flashforgeChannels = () => Array.from({ length: 4 }, (_, i) => {
    const f = S.slots[i] ? fil(S.slots[i]) : null;
    return { filamentId: f && S.avail.has(f.id) ? f.id : '', name: f?.name || `Canal ${i + 1}`, hex: f?.hex?.toUpperCase() || '' };
  });
  function updateFlashforgeJob(job) {
    job.assignments = FF.exactAssignments(job, job.channels);
    job.confirmed.clear();
  }
  async function reviewFlashforge() {
    try {
      const inspected = await FF.inspect(JSZip, S.files.main);
      const initial = flashforgeChannels();
      ffReview = { ...inspected, jobs: inspected.jobs.map(job => {
        const channels = initial.map(c => ({ ...c }));
        return { ...job, channels, assignments: FF.exactAssignments(job, channels), confirmed: new Set() };
      }) };
      flashReviewSheet();
    } catch (error) { toast(error.message || 'No se pudo revisar este archivo para Flashforge.'); }
  }
  function flashReviewSheet() {
    if (!ffReview) return;
    openSheet('Revisar canales Flashforge', () => {
      const inventory = M.FILAMENTS.filter(f => S.avail.has(f.id));
      const content = [
        el('p', { className: 'fine', textContent: 'Flashforge AD5X usa cuatro canales. Revisa cada trabajo por separado: cada color de la figura debe coincidir con el filamento que cargarás en ese canal.' })
      ];
      for (const [ji, job] of ffReview.jobs.entries()) {
        const section = [el('h3', { textContent: job.fileName })];
        for (const [ci, channel] of job.channels.entries()) {
          const select = el('select', { 'aria-label': `${job.fileName}: filamento del canal ${ci + 1}`, 'data-ff-channel': `${ji}:${ci}` },
            el('option', { value: '', textContent: 'Canal vacío' }),
            ...inventory.map(f => el('option', { value: f.id, textContent: f.name })));
          select.value = channel.filamentId || '';
          select.onchange = () => {
            const f = fil(select.value);
            job.channels[ci] = { filamentId: f?.id || '', name: f?.name || `Canal ${ci + 1}`, hex: f?.hex?.toUpperCase() || '' };
            updateFlashforgeJob(job); refreshSheet();
          };
          section.push(el('div', { className: 'ff-channel' },
            el('b', { textContent: `Canal ${ci + 1}` }),
            swatch(channel.hex || '#d8dadd'),
            select));
        }
        for (const material of job.materials) {
          const select = el('select', { 'aria-label': `${job.fileName}: canal para ${material.name}`, 'data-ff-material': `${ji}:${material.hex}` },
            el('option', { value: '', textContent: 'Elegir canal' }),
            ...job.channels.map((c, i) => el('option', { value: String(i + 1), textContent: `Canal ${i + 1} · ${c.name}${c.hex ? '' : ' (vacío)'}`, disabled: c.hex !== material.hex })));
          select.value = job.assignments[material.hex] ? String(job.assignments[material.hex]) : '';
          select.onchange = () => {
            if (select.value) job.assignments[material.hex] = Number(select.value); else delete job.assignments[material.hex];
            job.confirmed.delete(material.hex); refreshSheet();
          };
          section.push(el('div', { className: 'ff-material' }, swatch(material.hex), el('b', { textContent: material.name }), el('span', { className: 'fine', textContent: `${material.parts.length} parte(s)` }), select));
        }
        const validation = FF.validate(job, job.assignments, job.channels, [...job.confirmed]);
        if (!validation.ok) section.push(el('p', { className: 'ff-error', textContent: validation.errors.join(' ') }));
        content.push(el('section', { className: 'ff-job', 'data-ff-job': String(ji) }, ...section));
      }
      const allValid = ffReview.jobs.every(job => FF.validate(job, job.assignments, job.channels, [...job.confirmed]).ok);
      content.push(el('div', { className: 'ff-actions' },
        btn('btn outline', 'Editar filamentos y ranuras', () => { closeSheet(); go(2); }, { id: 'ffInventory' }),
        btn('btn outline', 'Personalizar los colores de la figura', () => { closeSheet(); go(3); }, { id: 'ffColors' })));
      content.push(el('p', { className: 'fine', textContent: 'Este archivo solo añade la asignación de canales. Conserva las mallas y miniaturas; no incluye perfiles de impresión ni G-code.' }));
      content.push(btn('btn primary', 'Descargar 3MF para Flashforge', async () => {
        if (!allValid) return toast('Completa las asignaciones de todos los trabajos antes de exportar.');
        try {
          const data = await FF.prepare(JSZip, S.files.main, ffReview);
          save(data, S.result.kind === 'printface' ? `${S.name}_Flashforge.3mf` : `${S.name}_Flashforge.zip`);
          closeSheet();
        } catch (error) { toast(error.message || 'No se pudo preparar el archivo.'); }
      }, { id: 'ffDownload', disabled: !allValid }));
      return content;
    });
  }
  function downloadSheet() {
    openSheet('Descargar gratis', () => {
      const item = (text, sub, onclick, props) => el('button', { type: 'button', className: 'dl', onclick, ...props }, el('b', { textContent: text }), el('span', { textContent: sub }));
      const single = S.result.kind === 'printface';
      return [
        item(single ? '3MF' : 'ZIP con todos los 3MF', 'Para imprimir: ábrelo en tu laminador', () => save(S.files.main, `${S.name}_${S.files.suffix}`), { id: 'download' }),
        item(single ? '3MF para Flashforge' : 'ZIP 3MF para Flashforge', 'Asignar los canales instalados por trabajo', reviewFlashforge, { id: 'downloadFlashforge' }),
        ...S.files.stl.map(s => item(s.label.replace(/^Descargar /, ''), 'STL, un archivo por color', () => save(s.data, s.file === 'STL.zip' ? `${S.name}_STL.zip` : s.file), { 'data-stl': s.file })),
        item('Imagen PNG', 'Tu diseño con los colores elegidos', downloadPng, { id: 'downloadPng' }),
        item('Proyecto', 'Para continuar o cambiar otro día', saveProject, { id: 'saveFinal' }),
        el('p', { className: 'fine', id: 'slicerColorHint', textContent: 'Si tu laminador no reconoce los colores automáticamente, asigna los filamentos a las partes del modelo.' }),
        el('p', { className: 'fine', textContent: 'Gratis y sin marcas en tu pieza. No generamos G-code. Aún no se ha probado con una impresión física.' })
      ];
    });
  }
  function order() {
    const number = String(window.FIGURE_CONFIG?.whatsapp || '').replace(/\D/g, '');
    if (!number) return openSheet('Pedidos por WhatsApp', () => [
      el('p', { id: 'noNumber', textContent: 'Todavía no está disponible: falta conectar el número de DiegoDebian. No se ha enviado nada.' }),
      el('p', { textContent: 'Guarda tu proyecto para no perder tu diseño.' }),
      btn('btn primary', 'Guardar mi proyecto', saveProject)]);
    const r = S.result, colors = [...filamentsUsed().keys()].map(nameOf).join(', ');
    const text = `Hola DiegoDebian, quiero solicitar una cotización para imprimir mi proyecto "${S.name}": ${mmFmt(r.widthMm)} × ${mmFmt(r.heightMm)} mm, ${mmFmt(r.total)} mm de grosor, ${r.pieces} pieza(s), colores: ${colors}. Adjunto mi diseño.`;
    openSheet('Solicitar mi impresión por WhatsApp', () => [
      el('p', { textContent: 'Descarga tu diseño o proyecto guardado y adjúntalo manualmente al mensaje de WhatsApp.' }),
      el('div', { className: 'row center' }, btn('btn outline', 'Descargar mi diseño', downloadPng), btn('btn outline', 'Guardar proyecto', saveProject)),
      el('a', { className: 'btn primary', href: `https://wa.me/${number}?text=${encodeURIComponent(text)}`, target: '_blank', rel: 'noopener', textContent: 'Abrir WhatsApp' })]);
  }
  function resetAll() {
    clearTimeout(checkTimer); cancel(); S.checking = false; closeSheet();
    ffReview = null;
    gestures.abort(); setStroke(null);
    if (gl) {
      for (const m of [...gl.group.children]) { m.geometry.dispose(); m.material.dispose(); gl.group.remove(m); }
      gl.key = null; gl.shown = [];
      try { gl.renderer.clear(); } catch { /* contexto no inicializado */ }
    }
    for (const id of ['cBase', 'cOver', 'cStroke']) {
      const c = $(id);
      if (c && c.width && c.height) c.getContext('2d').clearRect(0, 0, c.width, c.height);
    }
    Object.assign(S, {
      step: 1, reach: 1, img: null, name: 'figura', fileName: '', sample: false, source: null, raw: null, bgMask: null,
      project: P.create(), owner: null, printer: 'own', printerChosen: false, plan: null, colorStrategy: null, moreColors: false,
      significant: [], originalNaturals: [],
      sel: null, doubt: null, undo: [], redo: [], fragments: null, motes: null, fix: null, refusal: null, askDoubt: false, justSeparated: false, residuals: null,
      mode: 'add', hole: false, editing: null, active: 0, colorPiece: 0, preview: null, colorUndo: [],
      compare: 'prepared', fitPreview: '2d', k: { x: 0, y: 0, s: 1 },
      result: null, files: null, check: null, checking: false, version: S.version + 1, building: false, view: 'assembled', dirty: false,
      customWidth: false, customThickness: false, needFit: false
    });
    render();
    $('stage').scrollTop = 0;
  }
  async function startNewProject() {
    if (S.dirty) {
      const choice = await ask('¿Crear otro proyecto?',
        [el('p', { textContent: 'Tienes cambios sin guardar en este proyecto. ¿Qué quieres hacer antes de empezar otro?' })],
        [['Guardar y empezar otro', 'btn primary', 'save'], ['Empezar sin guardar', 'btn outline', 'discard'], ['Cancelar', 'btn quiet', null]]);
      if (!choice) return;
      if (choice === 'save') {
        if (S.preview) return toast('Confirma o cancela el cambio de color antes de guardar.');
        saveProject();
      }
    }
    resetAll();
  }
  function screenDone() {
    if (!ready()) return [el('div', { className: 'note warn' }, el('p', { textContent: 'Genera de nuevo tu modelo: cambiaste algo.' }))];
    const r = S.result, names = [...filamentsUsed().keys()];
    const serviceOrder = S.printer === 'none';
    return [
      el('p', { className: 'summary', id: 'summary' },
        el('b', { textContent: `${mmFmt(r.widthMm)} × ${mmFmt(r.heightMm)} mm` }),
        el('span', { textContent: `${mmFmt(r.total)} mm · ${r.pieces === 1 ? '1 pieza' : `${r.pieces} piezas`} · ${names.length === 1 ? '1 color' : `${names.length} colores`}` }),
        el('span', { className: 'row center' }, ...names.map(id => { const s = swatch(hexOf(id)); s.title = nameOf(id); return s; }))),
      el('div', { className: 'commercial-box' + (serviceOrder ? ' emphasis' : '') },
        serviceOrder ? el('p', { className: 'service-badge', textContent: 'Elegiste impresión con nuestro taller' }) : null,
        el('h2', { textContent: '¡Hagamos realidad tu diseño!' }),
        el('p', { textContent: 'Nosotros lo fabricamos para ti y lo enviamos a donde estés en Colombia.' }),
        iconBtn('btn primary huge btn-wa', 'whatsapp', 'Solicitar mi impresión', order, { id: 'whatsapp' }),
        el('p', { className: 'wa-hint', textContent: 'Cotiza directamente por WhatsApp.' })),
      el('div', { className: 'final-secondary' },
        btn('btn graphite', 'Crear otro proyecto', startNewProject, { id: 'newProject' }),
        btn('btn crimson-outline', 'Descargar gratis', downloadSheet, { id: 'downloadFree' }))
    ];
  }

  // ------------------------------------------------------------ navegación y pintado
  const SCREENS = [
    ['Tu imagen', '', '', screenImage],
    ['Tu impresora', '¿Cuántos colores puedes imprimir a la vez?', 'Algunas impresoras combinan varios filamentos en un mismo trabajo.', screenPrinter],
    ['Tus colores', 'Dale tus colores favoritos.', '', screenColors],
    ['Tus piezas', '¿Cómo quieres fabricar tu figura?', 'Separar partes permite conservar más colores: cada una se imprime por su cuenta.', screenPlan],
    ['Separar', 'Rodea la parte que quieres separar.', 'No necesitas hacerlo perfecto. Te ayudamos a ajustar el contorno.', screenLasso],
    ['Tu tamaño', '¿Qué tamaño tendrá tu creación?', '', screenSize],
    ['Tu modelo 3D', '¡Veamos cómo quedó!', '', screenModel],
    ['Tu creación', '¡Tu creación está lista!', '', screenDone]
  ];
  const skipped = n => (S.plan === 'one' && (n === 4 || n === 5)) || (S.plan === 'many' && n === 4 && S.project.inserts.length > 0);
  function go(n) {
    if (n < 1 || n > 8 || n === S.step) return;
    if (n > 1 && !S.img) return toast('Primero elige una imagen.');
    while (skipped(n)) n += n > S.step ? 1 : -1;
    if (n > S.step) {
      if (n > 2 && !S.printerChosen) n = 2;
      else if (n > 3 && S.step === 3 && !S.plan && (oneFits() || S.colorStrategy === 'virtual')) S.plan = 'one';
      else if (n > 4 && !S.plan) n = 4;
      else if (n > 4 && S.plan === 'one' && blocked()) { toast(blocked()); n = 3; }
      else if (n > 5 && S.plan === 'many' && !S.project.inserts.length) n = 5;
      else if (n > 5 && blocked()) { toast(blocked()); n = 3; }
      else if (n === 8 && !ready()) { toast('Primero genera tu modelo 3D.'); n = 7; }
    }
    if (n === S.step) return;
    if (S.preview) cancelSubstitution();
    if (S.editing != null) stopEdit();
    clearTimeout(checkTimer); if (S.checking) { cancel(); S.checking = false; }
    closeSheet(); gestures.abort(); setStroke(null); S.hole = false; S.justSeparated = false;
    S.step = n; S.reach = Math.max(S.reach, n); S.needFit = true;
    render();
    $('stage').scrollTop = 0;
  }
  // solo se evalúa la condición de la pantalla actual: sin imagen todavía no hay piezas que revisar
  const canContinue = () => !!S.img && [() => true, () => S.printerChosen,
    () => !S.preview && (S.project.inserts.length ? !blocked() : (oneFits() || S.colorStrategy === 'virtual' || S.plan === 'many')),
    () => S.plan === 'many' || (S.plan === 'one' && !blocked()),
    () => S.project.inserts.length > 0 && !blocked(), () => !blocked() && !S.check?.errors.length, () => ready(), () => false][S.step - 1]();
  function renderSteps() {
    const list = $('stepList');
    if (!list.children.length) SCREENS.forEach(([name], i) => list.append(el('li', {}, el('button', { type: 'button', 'data-step': String(i + 1), onclick: () => go(i + 1) }, el('span', { className: 'dot' }), el('span', { className: 'lab', textContent: name })))));
    [...list.children].forEach((li, i) => {
      const n = i + 1, b = li.firstChild, skip = skipped(n);
      li.className = [n < S.step ? 'done' : '', n === S.step ? 'now' : '', skip ? 'skip' : ''].join(' ').trim();
      b.firstChild.textContent = skip ? '–' : String(n);
      b.disabled = skip || n > S.reach || (n > 1 && !S.img) || (n === 8 && !ready());
      b.setAttribute('aria-label', `Paso ${n}: ${SCREENS[i][0]}${skip ? ' (no hace falta)' : ''}`);
      if (n === S.step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    });
  }
  function renderVisual() {
    const n = S.step, fit3D = n === 6 && S.project.inserts.length > 0 && S.fitPreview !== '2d' && !!S.check?.meshes?.length;
    const has3D = (n >= 7 && !!S.result && S.result.meshes.length > 0) || fit3D;
    const show = !!S.img && [1, 3, 5, 6, 7, 8].includes(n);
    $('visual').hidden = !show;
    vp.hidden = !show || has3D; $('gl').hidden = !has3D;
    $('measure').hidden = !(show && n === 6 && !has3D);
    $('compare').hidden = !(show && n === 3);
    for (const b of $('compare').children) b.classList.toggle('on', b.dataset.c === S.compare);
    $('fitView').hidden = !(show && n === 6 && S.project.inserts.length > 0);
    for (const b of $('fitView').children) {
      b.classList.toggle('on', b.dataset.fv === S.fitPreview);
      b.disabled = b.dataset.fv !== '2d' && !S.check?.meshes?.length;
    }
    $('views').hidden = !(has3D && n === 7);
    for (const b of $('views').children) {
      b.classList.toggle('on', b.dataset.v === S.view);
      b.hidden = !S.project.inserts.length && (b.dataset.v === 'parts' || b.dataset.v === 'cavities');
    }
    $('zoom').hidden = !(show && (n === 5 || has3D));
    if (!show) return;
    if (has3D) {
      const key = `${S.version}:${n === 8 ? 'assembled' : n === 6 ? S.fitPreview : S.view}:${n === 6 ? 'c' + (S.project.clearance ?? 0.15) : ''}`;
      if (gl && gl.key !== key) { gl.key = key; build3D(); }
      render3D();
    } else {
      if (S.needFit) { S.needFit = false; fit(); }
      redraw(); drawMeasure();
    }
  }
  function renderPanel() {
    const panel = $('panel'), focus = document.activeElement?.id;
    panel.replaceChildren(...SCREENS[S.step - 1][3]().filter(Boolean));
    if (focus && $(focus) && panel.contains($(focus))) $(focus).focus({ preventScroll: true });
    renderFoot();
  }
  function renderFoot() {
    const n = S.step, separating = n === 5 && started();
    $('foot').hidden = n === 1 && !S.img;
    $('backButton').hidden = n === 1;
    $('extract').hidden = !separating;
    $('extract').textContent = S.editing != null ? 'Guardar cambios' : 'Separar esta parte';
    $('extract').disabled = separating && !count(S.sel) && !count(S.doubt);
    $('nextButton').hidden = n === 8 || separating;
    $('nextButton').disabled = !canContinue();
  }
  function render() {
    if (S.plan === 'many' && !S.project.inserts.length && S.step > 5) S.step = 5; // sin partes todavía no hay nada que medir
    const n = S.step, [, title, subtitle] = SCREENS[n - 1];
    $('app').dataset.screen = n; $('app').dataset.state = !S.img ? 'empty' : S.result && n >= 7 ? 'model' : 'ready';
    $('head').hidden = n === 1 && !S.img;
    $('title').textContent = n === 1 ? 'Esta es tu imagen' : title;
    $('subtitle').textContent = n === 1 ? '¿Seguimos con ella?' : subtitle; $('subtitle').hidden = !$('subtitle').textContent;
    $('saveProject').disabled = $('saveProject2').disabled = !S.img || !!S.preview;
    renderSteps(); renderPanel(); renderVisual(); renderFoot(); refreshSheet(); scheduleCheck();
  }

  $('backButton').onclick = () => go(S.step - 1);
  $('nextButton').onclick = () => go(S.step + 1);
  $('extract').onclick = () => separate();
  $('brandLink').onclick = e => { e.preventDefault(); go(1); };
  $('imageFile').onchange = () => { const f = $('imageFile').files[0]; $('imageFile').value = ''; loadFile(f); };
  for (const id of ['openProject', 'openProject2']) $(id).onclick = () => { $('help').open = false; $('projectFile').click(); };
  $('projectFile').onchange = async () => {
    const f = $('projectFile').files[0]; $('projectFile').value = '';
    if (!f) return;
    let checked;
    try { checked = await Security.validateProjectFile(f); }
    catch { return toast('No se pudo leer el proyecto. Tu proyecto actual sigue intacto.'); }
    if (!checked.ok) return toast(checked.message);
    if (await mayDiscard()) busy('Abriendo tu proyecto…', () => openProject(f, checked));
  };
  for (const id of ['saveProject', 'saveProject2']) $(id).onclick = () => { $('help').open = false; saveProject(); };
  const dragging = on => $('app').classList.toggle('dragging', on);
  window.addEventListener('dragover', e => { e.preventDefault(); if (S.step === 1) dragging(true); });
  window.addEventListener('dragleave', e => { if (!e.relatedTarget) dragging(false); });
  window.addEventListener('drop', e => { e.preventDefault(); dragging(false); if (S.step === 1 && !S.building) loadFile(e.dataTransfer.files[0]); });
  window.addEventListener('beforeunload', e => { if (S.dirty) e.preventDefault(); });

  // imagen del modelo actual sobre fondo transparente (la usa tests/render_hero.js)
  function snapshot3D(width, height, yaw, pitch) {
    const keep = [gl.yaw, gl.pitch, gl.dist];
    gl.renderer.setSize(width, height, false); gl.camera.aspect = width / height; gl.camera.updateProjectionMatrix();
    gl.yaw = yaw; gl.pitch = pitch; gl.dist = frameDistance(width / height) * 0.93; aim();
    const url = gl.renderer.domElement.toDataURL('image/png');
    [gl.yaw, gl.pitch, gl.dist] = keep; render3D();
    return url;
  }

  window.FigureStudio = { state: S, go, cancel, blocked, capacity, shown: () => gl && gl.shown, snapshot3D, loadSample, startNewProject };
  (async () => {
    const get = async url => { const r = await fetch(url); if (!r.ok) throw new Error('No se pudo leer ' + url); return r.text(); };
    inline = await window.Tasks.load(get);
    S.E = inline.E;
    init3D(); render();
    document.body.dataset.ready = '1';
  })().catch(e => toast('Error al iniciar: ' + e.message + ' (abre la aplicación con Iniciar.cmd)'));
})();
