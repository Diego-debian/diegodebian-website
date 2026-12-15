/* MODULAR 01: partes de una imagen -> piezas físicas PrintFace independientes (superposición).
 * Usa ../../PRINTFACE_02/lib/pf2.js sin modificarlo. Funciona en Node y navegador. */
(function (root) {
  'use strict';
  const PF2 = typeof require === 'function' && typeof module !== 'undefined' ? require('./pf2.js') : root.PF2;

  const FILAMENTS = PF2.DEFAULT_PALETTE.map(f => ({ id: f.id, name: f.name, hex: f.hex }));
  const MAIN = { total: 3, face: 0.4 };
  const PART = { total: 1.2, face: 0.4 };

  // ------------------------------------------------------------------ imagen fuente
  // map[i] = índice del color detectado (k-means) en cada píxel; -1 fondo, -2 transparente
  function analyze(E, rgba, w, h, { tolerance = 28, removeBg = true, k = 12, cleanEdges = true } = {}) {
    const mask = PF2.separateBackground(rgba, w, h, { tolerance, removeBg });
    const palette = FILAMENTS.map(f => ({ ...f, active: true }));
    const clusters = PF2.detectColors(E, rgba, w, h, mask, palette, k);
    // el pintor de PF2 con un "material" por color detectado devuelve el índice del color, ya limpio
    const keyed = clusters.map((c, i) => ({ ...c, mappedId: 'k' + i }));
    const map = PF2.paint(E, rgba, w, h, mask, keyed, keyed.map((_, i) => ({ id: 'k' + i })), { cleanEdges });
    return { w, h, map, clusters: clusters.map(c => ({ hex: c.hex, share: c.share, natural: c.mappedId })) };
  }

  const newModule = (name, mask, palette, extra = {}, limit = 4) => ({
    name, mask, palette: palette.slice(0, limit), base: palette.includes('black') ? 'black' : palette[0], assign: {}, ...PART, ...extra
  });

  // Filamento de un color dentro de un módulo: asignación explícita, o el natural si está en su paleta.
  // null = falta decidir (nunca se sustituye en silencio).
  function filamentFor(piece, source, c) {
    const chosen = piece.assign[c];
    if (chosen && piece.palette.includes(chosen)) return chosen;
    const natural = source.clusters[c].natural;
    return piece.palette.includes(natural) ? natural : null;
  }

  // ------------------------------------------------------------------ selección
  function polygonMask(points, w, h) {
    const out = new Uint8Array(w * h);
    if (points.length < 3) return out;
    for (let y = 0; y < h; y++) {
      const yc = y + 0.5, xs = [];
      for (let i = 0; i < points.length; i++) {
        const a = points[i], b = points[(i + 1) % points.length];
        if ((a[1] > yc) !== (b[1] > yc)) xs.push(a[0] + (yc - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let x = Math.max(0, Math.ceil(xs[k] - 0.5)); x < w && x + 0.5 < xs[k + 1]; x++) out[y * w + x] = 1;
      }
    }
    return out;
  }

  // Añade lo que queda completamente encerrado por la selección (ojos, letras, detalles)
  function fillInteriors(sel, w, h) {
    const outside = new Uint8Array(w * h), q = new Int32Array(w * h);
    let n = 0;
    const push = i => { if (!sel[i] && !outside[i]) { outside[i] = 1; q[n++] = i; } };
    for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
    for (let k = 0; k < n; k++) {
      const i = q[k], x = i % w;
      if (x > 0) push(i - 1);
      if (x < w - 1) push(i + 1);
      if (i >= w) push(i - w);
      if (i < w * (h - 1)) push(i + w);
    }
    return Uint8Array.from(outside, v => (v ? 0 : 1));
  }

  // Cada píxel pertenece como máximo a un módulo
  function claim(modules, target, sel) {
    for (const m of modules) {
      if (m === target) continue;
      for (let i = 0; i < sel.length; i++) if (sel[i]) m.mask[i] = 0;
    }
    for (let i = 0; i < sel.length; i++) if (sel[i]) target.mask[i] = 1;
  }

  const isSolid = (source, holes, i) => source.map[i] >= 0 && !(holes && holes[i]);

  function bbox(test, w, h) {
    let x0 = w, x1 = -1, y0 = h, y1 = -1;
    for (let i = 0; i < w * h; i++) {
      if (!test(i)) continue;
      const x = i % w, y = (i - x) / w;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return x1 < 0 ? null : { x0, x1, y0, y1, cu: (x0 + x1 + 1) / 2, cv: (y0 + y1 + 1) / 2 };
  }

  // ------------------------------------------------------------------ construcción
  // project: { widthMm, layer1, layer, nozzle, holes: Uint8Array, main: {name,palette,base,assign,total,face}, modules: [] }
  function buildProject(E, source, project) {
    const { w, h } = source, holes = project.holes;
    const whole = bbox(i => isSolid(source, holes, i), w, h);
    if (!whole) throw new Error('No queda ninguna zona sólida en la imagen.');
    const mmPerPx = project.widthMm / (whole.x1 - whole.x0 + 1);
    const covered = new Uint8Array(w * h);
    for (const m of project.modules) for (let i = 0; i < w * h; i++) if (m.mask[i] && isSolid(source, holes, i)) covered[i] = 1;

    const defs = [{ piece: project.main, isMain: true }, ...project.modules.map(piece => ({ piece, isMain: false }))];
    const pieces = defs.map(({ piece, isMain }, order) => {
      const result = { piece, isMain, letter: String.fromCharCode(65 + order), errors: [], pending: [], job: null };
      const limit = project.maxMaterials || 4; // materiales por trabajo de la impresora (el respaldo cuenta)
      if (piece.palette.length < 1 || piece.palette.length > limit) { result.errors.push(`La paleta debe tener de 1 a ${limit} filamentos.`); return result; }
      if (!piece.palette.includes(piece.base)) { result.errors.push('El respaldo debe ser uno de los filamentos de la paleta.'); return result; }
      const mats = piece.palette.map(id => FILAMENTS.find(f => f.id === id) || project.extraFilaments?.find(f => f.id === id));
      const baseIdx = piece.palette.indexOf(piece.base);
      const labels = new Int16Array(w * h).fill(-1);
      const missing = new Map();
      for (let i = 0; i < w * h; i++) {
        if (!isSolid(source, holes, i) || !(isMain || piece.mask[i])) continue;
        // bajo un módulo la pieza principal usa solo material estructural (superficie de apoyo continua)
        if (isMain && covered[i]) { labels[i] = baseIdx; continue; }
        const c = source.map[i], id = filamentFor(piece, source, c);
        if (!id) { missing.set(c, (missing.get(c) || 0) + 1); labels[i] = baseIdx; continue; }
        labels[i] = piece.palette.indexOf(id);
      }
      result.pending = [...missing].map(([cluster, px]) => ({ cluster, mm2: px * mmPerPx * mmPerPx }));
      if (result.pending.length) result.errors.push(`Faltan por asignar ${result.pending.length} color(es) a un filamento de este módulo.`);
      const clean = PF2.removePinches(labels, w, h, baseIdx, mats.length).labels;
      const box = bbox(i => clean[i] >= 0, w, h);
      if (!box) { result.errors.push('El módulo está vacío.'); return result; }
      try {
        result.job = PF2.build(E, clean, w, h, mats, {
          widthMm: (box.x1 - box.x0 + 1) * mmPerPx, total: piece.total, face: piece.face, base: piece.base,
          layer1: project.layer1, layer: project.layer, nozzle: project.nozzle, faceDown: true
        });
      } catch (e) { result.errors.push(e.message); return result; }
      result.diag = PF2.diagnose(E, result.job, w, h, { thin: !project.quick });
      result.errors.push(...result.diag.errors);
      result.parts = result.job.parts;
      // posición de ensamblaje: centro de la pieza respecto al centro del conjunto (vista de frente, mm)
      result.position = {
        x: (box.cu - whole.cu) * mmPerPx, y: (whole.cv - box.cv) * mmPerPx, z: isMain ? 0 : project.main.total,
        left: (box.x0 - whole.x0) * mmPerPx, top: (box.y0 - whole.y0) * mmPerPx
      };
      return result;
    });
    return {
      pieces, whole, mmPerPx, covered, w, h,
      widthMm: project.widthMm, heightMm: (whole.y1 - whole.y0 + 1) * mmPerPx,
      physicalPieces: pieces.reduce((s, p) => s + (p.job ? p.parts : 0), 0)
    };
  }

  // Coordenadas de fabricación (cama, boca abajo) -> coordenadas de ensamblaje (cara hacia +Z).
  // Es un giro de 180° más una traslación: no deforma ni refleja la pieza.
  function toAssembly(entry, [X, Y, Z]) {
    const P = entry.job.P, mid = P.bed / 2;
    return [mid - X + entry.position.x, Y - mid + entry.position.y, entry.position.z + P.total - Z];
  }

  // ------------------------------------------------------------------ imágenes
  const rgbOf = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  function renderAssembly(result) {
    const { w, h } = result, rgba = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) rgba.set([232, 230, 223, 255], i * 4);
    for (const entry of result.pieces) { // la principal primero; los módulos encima
      if (!entry.job) continue;
      const byIndex = [];
      for (const m of entry.job.mats) byIndex[m.index] = rgbOf(m.hex);
      const L = entry.job.labels;
      // un color que quedó entero dentro de una cavidad no tiene malla: ahí se ve el material estructural
      for (let i = 0; i < w * h; i++) if (L[i] >= 0) rgba.set(byIndex[L[i]] || rgbOf(entry.job.mats[0].hex), i * 4);
    }
    return { w, h, rgba };
  }

  const GLYPHS = { A: '01110100011000111111100011000110001', B: '11110100011000111110100011000111110', C: '01111100001000010000100001000001111',
    D: '11110100011000110001100011000111110', E: '11111100001000011110100001000011111', F: '11111100001000011110100001000010000',
    G: '01111100001000010111100011000101111', H: '10001100011000111111100011000110001' };
  const TINTS = [[120, 130, 140], [0, 170, 200], [233, 0, 69], [240, 150, 0], [120, 60, 200], [20, 150, 80]];

  // Guía: dónde va cada módulo sobre la pieza principal, con su letra
  function renderGuide(result) {
    const { w, h } = result, rgba = new Uint8ClampedArray(w * h * 4).fill(255);
    const main = result.pieces[0].job;
    const dot = (x, y, c) => { if (x >= 0 && y >= 0 && x < w && y < h) rgba.set([...c, 255], (y * w + x) * 4); };
    if (main) for (let i = 0; i < w * h; i++) if (main.labels[i] >= 0) dot(i % w, i / w | 0, [214, 214, 208]);
    const s = Math.max(3, Math.round(w / 180));
    result.pieces.forEach((entry, n) => {
      if (!entry.job) return;
      const L = entry.job.labels, tint = TINTS[n % TINTS.length];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (L[y * w + x] < 0) continue;
        const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !(L[(y + dy * 2) * w + x + dx * 2] >= 0));
        if (edge) dot(x, y, tint); else if (!entry.isMain) dot(x, y, tint.map(v => v + (255 - v) * 0.6 | 0));
      }
    });
    result.pieces.forEach((entry, n) => {
      if (!entry.job) return;
      let sx = 0, sy = 0, c = 0;
      for (let i = 0; i < w * h; i++) if (entry.job.labels[i] >= 0) { sx += i % w; sy += i / w | 0; c++; }
      // la principal se rotula cerca de su borde inferior para no quedar bajo los módulos
      const cx = Math.round(sx / c), cy = entry.isMain ? Math.round(result.whole.y1 - (result.whole.y1 - result.whole.y0) * 0.1) : Math.round(sy / c);
      for (let y = -6 * s; y <= 6 * s; y++) for (let x = -5 * s; x <= 5 * s; x++) dot(cx + x, cy + y, TINTS[n % TINTS.length]);
      const glyph = GLYPHS[entry.letter] || GLYPHS.H;
      for (let gy = 0; gy < 7; gy++) for (let gx = 0; gx < 5; gx++) {
        if (glyph[gy * 5 + gx] !== '1') continue;
        for (let y = 0; y < s * 1.4; y++) for (let x = 0; x < s * 1.4; x++) dot(Math.round(cx + (gx - 2.5) * s * 1.4 + x), Math.round(cy + (gy - 3.5) * s * 1.4 + y), [255, 255, 255]);
      }
    });
    return { w, h, rgba };
  }

  // ------------------------------------------------------------------ exportación
  const slug = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'pieza';

  function instructions(result) {
    const lines = ['DiegoDebian Figure Studio - Modular', '',
      `Conjunto: ${result.widthMm.toFixed(1)} x ${result.heightMm.toFixed(1)} mm. Piezas fisicas: ${result.physicalPieces}.`,
      'Cada carpeta es un trabajo de impresion independiente (boca abajo, sin soportes).', ''];
    for (const e of result.pieces) {
      lines.push(`${e.letter}. ${e.piece.name}: ${e.job.widthMm.toFixed(1)} x ${e.job.heightMm.toFixed(1)} x ${e.job.P.total} mm`);
      lines.push(`   Filamentos: ${e.job.mats.map((m, i) => `${i + 1}=${m.name}${m.isBase ? ' (respaldo)' : ''}`).join(', ')}`);
      lines.push(e.isMain ? '   Pieza principal.' : `   Pegar sobre A: a ${e.position.left.toFixed(1)} mm del borde izquierdo y ${e.position.top.toFixed(1)} mm del borde superior del conjunto (medido de frente).`);
      lines.push('');
    }
    lines.push('Imprime, voltea cada pieza y pega los modulos sobre la pieza A siguiendo guia_posicionamiento.png.');
    return lines.join('\r\n');
  }

  // png(imagen) -> bytes/blob del PNG (depende del entorno)
  async function exportProject(E, JSZip, result, png, type) {
    const bad = result.pieces.filter(p => !p.job || p.errors.length);
    if (bad.length) throw new Error('No se puede exportar: ' + bad.map(p => `${p.piece.name}: ${p.errors.join(' ')}`).join(' | '));
    const zip = new JSZip(), modules = [];
    for (const e of result.pieces) {
      const files = await PF2.exportJob(E, JSZip, e.job, type);
      const name = `${e.letter}_${slug(e.piece.name)}`;
      zip.file(`${name}/${name}.3mf`, files.threeMF);
      for (const s of files.stls) zip.file(`${name}/stl/${s.name}`, s.data);
      modules.push({ name, entry: e, files });
    }
    const assembled = await png(renderAssembly(result)), guide = await png(renderGuide(result));
    zip.file('ensamblaje.png', assembled);
    zip.file('guia_posicionamiento.png', guide);
    zip.file('LEEME.txt', instructions(result));
    zip.file('posiciones.json', JSON.stringify(result.pieces.map(e => ({
      pieza: e.letter, nombre: e.piece.name, anchoMm: +e.job.widthMm.toFixed(3), altoMm: +e.job.heightMm.toFixed(3), espesorMm: e.job.P.total,
      centroX: +e.position.x.toFixed(3), centroY: +e.position.y.toFixed(3), baseZ: e.position.z, materiales: e.job.mats.map(m => m.name)
    })), null, 2));
    return { modules, assembled, guide, zip: await zip.generateAsync({ type, compression: 'DEFLATE' }) };
  }

  const api = { PF2, FILAMENTS, MAIN, PART, analyze, newModule, filamentFor, polygonMask, fillInteriors, claim, buildProject, toAssembly, renderAssembly, renderGuide, exportProject, slug };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Modular = api;
})(typeof window !== 'undefined' ? window : globalThis);
