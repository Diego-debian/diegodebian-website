/* PrintFace 02: imagen real -> pieza única multicolor. Funciona en Node y navegador.
 * Reutiliza (solo lectura) funciones de ../../../index.html y de ../../PRINTFACE_01/core.js */
(function (root) {
  'use strict';

  const DEFAULT_PALETTE = [
    { id: 'black', name: 'Negro', hex: '#000000', active: true },
    { id: 'white', name: 'Blanco', hex: '#FFFFFF', active: true },
    { id: 'yellow', name: 'Amarillo', hex: '#FFD700', active: true },
    { id: 'red', name: 'Rojo', hex: '#E60000', active: true },
    { id: 'blue', name: 'Azul', hex: '#0455BC', active: false }
  ];
  const DEFAULTS = {
    widthMm: 80, total: 3, face: 0.4, layer1: 0.2, layer: 0.1, nozzle: 0.4,
    faceDown: true, base: 'black', bed: 220
  };
  const BG = -1, HOLE = -2;

  // ------------------------------------------------------------------ motor reutilizado
  const FROM_ORIGINAL = ['cleanClipPath', 'ensureClipWinding', 'validateGeometry', 'parseBinarySTLToGeometry',
    'buildBinarySTLFromEntries', 'buildIndexedMeshFromEntries', 'rdpClosed', 'hexToRgb', 'rgbToHex', 'rgbToLab', 'deltaE'];

  function cutter(source) {
    const src = source.replace(/\r\n/g, '\n');
    return (start, end) => {
      const i = src.indexOf(start);
      if (i < 0) throw new Error('No encontrado en el código reutilizado: ' + start);
      return src.slice(i, src.indexOf(end, i) + end.length);
    };
  }

  function loadEngine(originalHtml, pf01Core, ClipperLib) {
    const cut = cutter(originalHtml), cut1 = cutter(pf01Core);
    const fn = (c, name) => c(`\n  function ${name}(`, '\n  }\n');
    const parts = [cut('const Earcut = (function', '\n  })();'), cut('const CLIPPER_SCALE', '\n')];
    for (const c of ['toClip', 'areaMm2', 'roundZ']) parts.push(cut(`  const ${c} = `, '\n'));
    for (const f of FROM_ORIGINAL) parts.push(fn(cut, f));
    parts.push(fn(cut1, 'healTJunctions'));
    const THREE = {
      BufferGeometry: function () {
        this.attributes = {};
        this.setAttribute = (n, v) => { this.attributes[n] = v; };
      },
      BufferAttribute: function (a) { return { array: a, count: a.length / 3 }; }
    };
    const names = FROM_ORIGINAL.concat(['Earcut', 'toClip', 'areaMm2', 'roundZ', 'CLIPPER_SCALE', 'healTJunctions']);
    const E = new Function('ClipperLib', 'THREE', parts.join('\n') + `\nreturn {${names.join(',')},THREE};`)(ClipperLib, THREE);
    E.ClipperLib = ClipperLib;

    // k-means CIELAB y sugerencia de filamento del modo Puzzle, con estado propio
    const kmeansSrc = fn(cut, 'detectColorClusters').replace('Math.min(8,', 'Math.min(state.k,');
    const suggestSrc = fn(cut, 'suggestFilament');
    const helpers = [fn(cut, 'hexToRgb'), fn(cut, 'rgbToHex'), fn(cut, 'rgbToLab'), fn(cut, 'deltaE')].join('\n');
    const colorFns = new Function('state', 'FILAMENTS', 'renderClusterListUI',
      `${helpers}\n${suggestSrc}\n${kmeansSrc}\nreturn {detectColorClusters, suggestFilament};`);
    E.colorTools = (state, filaments) => colorFns(state, filaments, () => {});

    // Exportador 3MF + ZIP validado en PRINTFACE_01, parametrizado con los materiales del trabajo
    const exportSrc = fn(cut1, 'model3MF') + cut1('\n  async function exportAll(', '\n  }\n');
    E.exporter = mats => new Function('MATS', exportSrc + '\nreturn exportAll;')(mats);
    return E;
  }

  // ------------------------------------------------------------------ imagen
  // Fondo exterior por relleno desde los bordes (mismo criterio que el modo Puzzle).
  // Los blancos interiores se conservan. No detecta argollas automáticamente: se marcan a mano.
  function separateBackground(rgba, w, h, { tolerance = 28, removeBg = true } = {}) {
    const mask = new Int16Array(w * h);
    const bg = [rgba[0], rgba[1], rgba[2], rgba[3]];
    const isBg = i => {
      const p = i * 4;
      if (rgba[p + 3] < 40) return true;
      if (!removeBg || bg[3] < 40) return false;
      return Math.hypot(rgba[p] - bg[0], rgba[p + 1] - bg[1], rgba[p + 2] - bg[2]) <= tolerance;
    };
    const q = new Int32Array(w * h);
    let qt = 0;
    const push = i => { if (mask[i] === 0 && isBg(i)) { mask[i] = BG; q[qt++] = i; } };
    for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
    for (let qh = 0; qh < qt; qh++) {
      const i = q[qh], x = i % w;
      if (x > 0) push(i - 1);
      if (x < w - 1) push(i + 1);
      if (i >= w) push(i - w);
      if (i < w * (h - 1)) push(i + w);
    }
    for (let i = 0; i < w * h; i++) if (mask[i] === 0 && rgba[i * 4 + 3] < 40) mask[i] = HOLE;
    return mask;
  }

  const isDefaultPalette = active => active.every(c => {
    const d = DEFAULT_PALETTE.find(x => x.id === c.id);
    return d && d.hex.toUpperCase() === c.hex.toUpperCase();
  });

  function suggestFor(E, palette, color) {
    const active = palette.filter(c => c.active);
    const lab = E.rgbToLab(color.r, color.g, color.b);
    const dist = c => E.deltaE(lab, E.rgbToLab(...E.hexToRgb(c.hex)));
    const nearest = active.reduce((a, b) => (dist(b) < dist(a) ? b : a));
    // Un color casi idéntico a un filamento va a ese filamento (la regla "café -> negro" del Puzzle atrapa el rojo puro)
    if (dist(nearest) < 22) return nearest.id;
    if (isDefaultPalette(active)) {
      const filaments = DEFAULT_PALETTE.map(d => ({ ...d, enabled: active.some(a => a.id === d.id) }));
      const id = E.colorTools({}, filaments).suggestFilament(color.r, color.g, color.b);
      if (active.some(a => a.id === id)) return id;
    }
    return nearest.id;
  }

  function detectColors(E, rgba, w, h, mask, palette, k = 8) {
    const state = {
      k, imgW: w, imgH: h, labelMap: mask, clusters: [],
      origCanvas: { getContext: () => ({ getImageData: () => ({ data: rgba }) }) }
    };
    E.colorTools(state, DEFAULT_PALETTE.map(c => ({ ...c, enabled: true }))).detectColorClusters();
    const total = state.clusters.reduce((s, c) => s + c.count, 0);
    return state.clusters.map(c => ({ ...c, share: c.count / total, mappedId: suggestFor(E, palette, c) }));
  }

  // Etiqueta cada píxel con el índice del material (dentro de los colores activos).
  function paint(E, rgba, w, h, mask, clusters, mats, { cleanEdges = true } = {}) {
    const labels = Int16Array.from(mask);
    const lut = new Int16Array(32768).fill(-1);
    for (let i = 0; i < w * h; i++) {
      if (mask[i] < 0) continue;
      const p = i * 4, r = rgba[p], g = rgba[p + 1], b = rgba[p + 2];
      const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      if (lut[key] < 0) {
        const lab = E.rgbToLab(r, g, b);
        let best = 0, bd = Infinity;
        clusters.forEach((c, j) => { const d = E.deltaE(lab, c.lab); if (d < bd) { bd = d; best = j; } });
        lut[key] = Math.max(0, mats.findIndex(m => m.id === clusters[best].mappedId));
      }
      labels[i] = lut[key];
    }
    if (!cleanEdges) return labels;
    cleanRim(rgba, w, h, mask, labels);
    // Limpieza 3×3 de píxeles aislados de antialiasing (la misma del modo Puzzle)
    const out = Int16Array.from(labels), count = new Int32Array(mats.length);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x, cur = labels[i];
      if (cur < 0) continue;
      let same = 0, best = cur, bc = 0;
      count.fill(0);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const n = labels[i + dy * w + dx];
        if (n === cur) same++;
        if (n >= 0 && ++count[n] > bc) { bc = count[n]; best = n; }
      }
      if (same <= 2 && bc >= 5) out[i] = best;
    }
    return out;
  }

  // Filo exterior: los 2 píxeles junto al fondo que son mezcla (antialiasing) toman el color de dentro.
  // La silueta no cambia.
  function cleanRim(rgba, w, h, mask, labels) {
    const depth = new Uint8Array(w * h), q = [];
    const near = i => { const x = i % w; return [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w].filter(n => n >= 0 && n < w * h); };
    for (let i = 0; i < w * h; i++) if (mask[i] === 0 && near(i).some(n => mask[n] === BG)) { depth[i] = 1; q.push(i); }
    for (let k = 0; k < q.length; k++) {
      if (depth[q[k]] >= 2) continue;
      for (const n of near(q[k])) if (mask[n] === 0 && !depth[n]) { depth[n] = depth[q[k]] + 1; q.push(n); }
    }
    const bg = [rgba[0], rgba[1], rgba[2]], source = Int16Array.from(labels);
    for (const i of q) {
      const x = i % w, y = (i - x) / w;
      let best = -1, bd = Infinity;
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const u = x + dx, v = y + dy, j = v * w + u, d = dx * dx + dy * dy;
        if (u >= 0 && v >= 0 && u < w && v < h && d < bd && mask[j] === 0 && !depth[j]) { bd = d; best = j; }
      }
      if (best < 0) continue; // trazo fino sin interior: se conserva
      // ¿el color está entre el fondo y el color interior?
      const c = [0, 1, 2].map(k => rgba[i * 4 + k]), inner = [0, 1, 2].map(k => rgba[best * 4 + k]);
      const ab = bg.map((v, k) => v - inner[k]), len = ab.reduce((s, v) => s + v * v, 0);
      const t = len ? Math.max(0, Math.min(1, c.reduce((s, v, k) => s + (v - inner[k]) * ab[k], 0) / len)) : 0;
      if (Math.hypot(...c.map((v, k) => v - inner[k] - t * ab[k])) < 60) labels[i] = source[best];
    }
  }

  // Región conexa (4 vecinos) con la misma etiqueta que el píxel semilla
  // La marca de visitados se comparte entre llamadas (por generación): reservar w×h por región costaba segundos
  let marks = null, generation = 0;
  function regionAt(labels, w, h, seed) {
    if (!marks || marks.length !== w * h) { marks = new Int32Array(w * h); generation = 0; }
    const v = labels[seed], seen = marks, g = ++generation, q = [seed];
    seen[seed] = g;
    for (let k = 0; k < q.length; k++) {
      const i = q[k], x = i % w;
      for (const n of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (n >= 0 && n < w * h && seen[n] !== g && labels[n] === v) { seen[n] = g; q.push(n); }
      }
    }
    return Int32Array.from(q);
  }

  // Opcional (lo activa el usuario): funde manchas menores que minPx con el color vecino dominante
  function mergeSpecks(labels, w, h, minPx) {
    const out = Int16Array.from(labels), seen = new Uint8Array(w * h);
    let merged = 0;
    for (let i = 0; i < w * h; i++) {
      if (labels[i] < 0 || seen[i]) continue;
      const px = regionAt(labels, w, h, i);
      for (const j of px) seen[j] = 1;
      if (px.length >= minPx) continue;
      const votes = new Map();
      for (const j of px) {
        const x = j % w;
        for (const n of [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) {
          if (n >= 0 && n < w * h && out[n] >= 0 && out[n] !== labels[i]) votes.set(out[n], (votes.get(out[n]) || 0) + 1);
        }
      }
      if (!votes.size) continue;
      const best = [...votes].sort((a, b) => b[1] - a[1])[0][0];
      for (const j of px) out[j] = best;
      merged++;
    }
    return { labels: out, merged };
  }

  // Partes sólidas separadas entre sí (cada una sería una pieza física distinta)
  function solidParts(labels, w, h) {
    const solid = Int16Array.from(labels, v => (v >= 0 ? 0 : -1));
    const seen = new Uint8Array(w * h), parts = [];
    for (let i = 0; i < w * h; i++) {
      if (solid[i] !== 0 || seen[i]) continue;
      const px = regionAt(solid, w, h, i);
      for (const j of px) seen[j] = 1;
      parts.push(px);
    }
    return parts.sort((a, b) => b.length - a.length);
  }

  // Dos zonas que solo se tocan en una esquina generan aristas no manifold: se corrige 1 píxel.
  function removePinches(labels, w, h, baseIdx, nMats) {
    const W = w + 2, H = h + 2;
    const g = new Int16Array(W * H).fill(-1);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = labels[y * w + x];
      g[(y + 1) * W + x + 1] = v < 0 ? -1 : v;
    }
    const preds = [v => v >= 0, v => v === baseIdx, v => v >= 0 && v !== baseIdx];
    for (let m = 0; m < nMats; m++) preds.push(v => v === m);
    let fixed = 0;
    for (let pass = 0; pass < 40; pass++) {
      let changed = 0;
      for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
        const ia = y * W + x, ib = ia + 1, ic = ia + W, id = ic + 1;
        if (g[ia] === g[ib] && g[ic] === g[id]) continue;
        for (const p of preds) {
          const a = p(g[ia]);
          if (a !== p(g[id]) || p(g[ib]) === a || p(g[ic]) === a) continue;
          // Se modifica un píxel que no esté en el marco exterior
          const border = i => { const px = i % W, py = (i - px) / W; return px === 0 || py === 0 || px === W - 1 || py === H - 1; };
          let [dst, src] = a ? [ib, ia] : [ia, ib];
          if (border(dst)) [dst, src] = a ? [ic, id] : [id, ic];
          if (border(dst)) [dst, src] = [src, dst];
          g[dst] = g[src];
          changed++;
          break;
        }
      }
      fixed += changed;
      if (!changed) break;
    }
    const out = Int16Array.from(labels);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, v = g[(y + 1) * W + x + 1];
      if (v >= 0 || labels[i] >= 0) out[i] = v;
    }
    return { labels: out, fixed };
  }

  // ------------------------------------------------------------------ vectorización con fronteras compartidas
  // Cada tramo de frontera entre dos etiquetas se suaviza UNA sola vez y lo usan ambos lados.
  function traceBoundaries(labels, w, h) {
    const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h || labels[y * w + x] < 0) ? -1 : labels[y * w + x];
    const V = w + 1, edges = [], adj = new Map();
    const add = (a, b, left, right) => {
      const id = edges.length;
      edges.push({ a, b, left, right, used: false });
      for (const v of [a, b]) { let l = adj.get(v); if (!l) adj.set(v, l = []); l.push(id); }
    };
    for (let y = 0; y <= h; y++) for (let x = 0; x < w; x++) {
      const l = at(x, y), r = at(x, y - 1);
      if (l !== r) add(y * V + x, y * V + x + 1, l, r);
    }
    for (let y = 0; y < h; y++) for (let x = 0; x <= w; x++) {
      const l = at(x - 1, y), r = at(x, y);
      if (l !== r) add(y * V + x, (y + 1) * V + x, l, r);
    }
    const pt = v => [v % V, Math.floor(v / V)];
    const chains = [];
    const walk = (start, first) => {
      const verts = [start];
      let v = start, e = first;
      const head = edges[first];
      const forward = head.a === start;
      const left = forward ? head.left : head.right, right = forward ? head.right : head.left;
      for (;;) {
        edges[e].used = true;
        v = edges[e].a === v ? edges[e].b : edges[e].a;
        verts.push(v);
        const l = adj.get(v);
        if (v === start || l.length !== 2) break;
        e = edges[l[0]].used ? l[1] : l[0];
        if (edges[e].used) break;
      }
      return { verts, left, right };
    };
    for (const [v, l] of adj) {
      if (l.length === 2) continue;
      for (const e of l) {
        if (edges[e].used) continue;
        const c = walk(v, e);
        chains.push({ ...c, closed: false });
      }
    }
    edges.forEach((e, i) => {
      if (!e.used) chains.push({ ...walk(e.a, i), closed: true });
    });
    // Puntos medios de cada arista de píxel: las escaleras diagonales quedan rectas sin cruzarse
    for (const c of chains) {
      const p = c.verts.map(pt), mids = [];
      for (let i = 0; i + 1 < p.length; i++) mids.push([(p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2]);
      c.raw = c.closed ? mids : [p[0], ...mids, p[p.length - 1]];
    }
    return chains;
  }

  function rdpOpen(pts, eps) {
    const keep = new Uint8Array(pts.length);
    keep[0] = keep[pts.length - 1] = 1;
    const stack = [[0, pts.length - 1]];
    while (stack.length) {
      const [s, e] = stack.pop();
      const a = pts[s], b = pts[e], dx = b[0] - a[0], dy = b[1] - a[1], len = dx * dx + dy * dy;
      let md = 0, idx = -1;
      for (let i = s + 1; i < e; i++) {
        const t = len ? Math.max(0, Math.min(1, ((pts[i][0] - a[0]) * dx + (pts[i][1] - a[1]) * dy) / len)) : 0;
        const d = (pts[i][0] - a[0] - t * dx) ** 2 + (pts[i][1] - a[1] - t * dy) ** 2;
        if (d > md) { md = d; idx = i; }
      }
      if (md > eps * eps) { keep[idx] = 1; stack.push([s, idx], [idx, e]); }
    }
    return pts.filter((_, i) => keep[i]);
  }

  // Devuelve los índices de cadenas cuyos segmentos se cruzan o se tocan indebidamente
  function crossingChains(paths) {
    const segs = [];
    paths.forEach((p, c) => {
      const n = p.closed ? p.pts.length : p.pts.length - 1;
      for (let i = 0; i < n; i++) segs.push({ a: p.pts[i], b: p.pts[(i + 1) % p.pts.length], c });
    });
    const cell = 800, grid = new Map(), bad = new Set();
    const orient = (a, b, c) => Math.sign((b.X - a.X) * (c.Y - a.Y) - (b.Y - a.Y) * (c.X - a.X));
    const same = (p, q) => p.X === q.X && p.Y === q.Y;
    const within = (a, b, p) => Math.min(a.X, b.X) <= p.X && p.X <= Math.max(a.X, b.X) && Math.min(a.Y, b.Y) <= p.Y && p.Y <= Math.max(a.Y, b.Y);
    const touches = (s, t) => {
      const o1 = orient(s.a, s.b, t.a), o2 = orient(s.a, s.b, t.b), o3 = orient(t.a, t.b, s.a), o4 = orient(t.a, t.b, s.b);
      if (o1 * o2 < 0 && o3 * o4 < 0) return true;
      for (const [o, seg, p] of [[o1, s, t.a], [o2, s, t.b], [o3, t, s.a], [o4, t, s.b]]) {
        if (o === 0 && within(seg.a, seg.b, p) && !same(p, seg.a) && !same(p, seg.b)) return true;
      }
      return (same(s.a, t.a) && same(s.b, t.b)) || (same(s.a, t.b) && same(s.b, t.a));
    };
    for (const s of segs) {
      const x0 = Math.floor(Math.min(s.a.X, s.b.X) / cell), x1 = Math.floor(Math.max(s.a.X, s.b.X) / cell);
      const y0 = Math.floor(Math.min(s.a.Y, s.b.Y) / cell), y1 = Math.floor(Math.max(s.a.Y, s.b.Y) / cell);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
        const k = x * 100003 + y;
        let l = grid.get(k);
        if (!l) grid.set(k, l = []);
        for (const t of l) if (touches(s, t)) { bad.add(s.c); bad.add(t.c); }
        l.push(s);
      }
    }
    return bad;
  }

  function vectorize(E, labels, w, h, toBed, epsPx = 0.75) {
    const chains = traceBoundaries(labels, w, h);
    const convert = (pts, closed) => {
      const out = [];
      for (const p of pts) {
        const [X, Y] = toBed(p);
        const q = { X: Math.round(X * E.CLIPPER_SCALE), Y: Math.round(Y * E.CLIPPER_SCALE) };
        const last = out[out.length - 1];
        if (!last || last.X !== q.X || last.Y !== q.Y) out.push(q);
      }
      return { pts: out, closed };
    };
    const paths = chains.map(c => {
      let s = c.closed ? E.rdpClosed(c.raw, epsPx) : rdpOpen(c.raw, epsPx);
      // un tramo que empieza y termina en el mismo nudo no puede reducirse a una línea
      const loopBack = !c.closed && c.verts[0] === c.verts[c.verts.length - 1];
      if ((c.closed && s.length < 3) || (loopBack && s.length < 4)) s = c.raw;
      return { ...convert(s, c.closed), left: c.left, right: c.right, simplified: s !== c.raw };
    });
    let reverted = 0;
    for (let pass = 0; pass < 6; pass++) {
      const bad = [...crossingChains(paths)].filter(i => paths[i].simplified);
      if (!bad.length) break;
      for (const i of bad) {
        Object.assign(paths[i], convert(chains[i].raw, chains[i].closed), { simplified: false });
        reverted++;
      }
    }
    return { paths, reverted, crossings: crossingChains(paths).size };
  }

  // Segmentos que delimitan el conjunto de etiquetas que cumple `pred`, con el interior a la izquierda
  function boundaryOf(paths, pred) {
    const loops = [], open = [];
    for (const p of paths) {
      const l = pred(p.left), r = pred(p.right);
      if (l === r) continue;
      const pts = l ? p.pts : p.pts.slice().reverse();
      if (p.closed) loops.push(pts); else open.push(pts);
    }
    const key = q => q.X + ',' + q.Y;
    const starts = new Map();
    open.forEach((s, i) => { const k = key(s[0]); let l = starts.get(k); if (!l) starts.set(k, l = []); l.push(i); });
    const used = new Uint8Array(open.length);
    for (let i = 0; i < open.length; i++) {
      if (used[i]) continue;
      used[i] = 1;
      const loop = open[i].slice(0, -1), first = key(open[i][0]);
      let end = open[i][open[i].length - 1];
      while (key(end) !== first) {
        const next = (starts.get(key(end)) || []).find(j => !used[j]);
        if (next === undefined) throw new Error('Frontera abierta al reconstruir un contorno.');
        used[next] = 1;
        loop.push(...open[next].slice(0, -1));
        end = open[next][open[next].length - 1];
      }
      loops.push(loop);
    }
    return loops.filter(l => l.length >= 3);
  }

  function toShapes(E, loops) {
    const C = E.ClipperLib;
    if (!loops.length) return [];
    const c = new C.Clipper();
    c.StrictlySimple = true;
    c.PreserveCollinear = true;
    c.AddPaths(loops, C.PolyType.ptSubject, true);
    const tree = new C.PolyTree();
    c.Execute(C.ClipType.ctUnion, tree, C.PolyFillType.pftEvenOdd, C.PolyFillType.pftEvenOdd);
    const shapes = [];
    const walk = node => {
      for (const outer of node.Childs()) {
        const holes = [];
        for (const hole of outer.Childs()) { holes.push(hole.Contour()); walk(hole); }
        shapes.push({ outer: outer.Contour(), holes });
      }
    };
    walk(tree);
    return shapes;
  }

  // Earcut del original, sin filtros por área (no se descarta ningún detalle)
  function triangulate(E, shapes) {
    const tris = [];
    for (const s of shapes) {
      const verts = s.outer.slice(), holeIdx = [];
      for (const h of s.holes) { holeIdx.push(verts.length); verts.push(...h); }
      const raw = E.Earcut(verts.flatMap(p => [p.X, p.Y]), holeIdx.length ? holeIdx : null, 2);
      for (let i = 0; i < raw.length; i += 3) {
        const a = verts[raw[i]], b = verts[raw[i + 1]], c = verts[raw[i + 2]];
        const cr = (b.X - a.X) * (c.Y - a.Y) - (b.Y - a.Y) * (c.X - a.X);
        if (cr > 0) tris.push([a, b, c]); else if (cr < 0) tris.push([a, c, b]);
      }
    }
    return tris;
  }

  const cap = (E, pos, tris, z, up) => {
    for (const [a, b, c] of tris) {
      for (const p of up ? [a, b, c] : [a, c, b]) pos.push(p.X / E.CLIPPER_SCALE, p.Y / E.CLIPPER_SCALE, z);
    }
  };
  const wall = (E, pos, loops, z0, z1) => {
    for (const loop of loops) for (let i = 0; i < loop.length; i++) {
      const a = loop[i], b = loop[(i + 1) % loop.length];
      const ax = a.X / E.CLIPPER_SCALE, ay = a.Y / E.CLIPPER_SCALE, bx = b.X / E.CLIPPER_SCALE, by = b.Y / E.CLIPPER_SCALE;
      pos.push(ax, ay, z0, bx, by, z0, bx, by, z1, ax, ay, z0, bx, by, z1, ax, ay, z1);
    }
  };
  const geometry = (E, pos) => {
    const g = new E.THREE.BufferGeometry();
    g.setAttribute('position', new E.THREE.BufferAttribute(Float32Array.from(pos), 3));
    return E.healTJunctions(E, g);
  };

  // ------------------------------------------------------------------ construcción
  // labels: -1/-2 vacío, 0..n-1 material. mats: colores activos. params.base: id del filamento estructural.
  function build(E, labels, w, h, mats, params) {
    const P = { ...DEFAULTS, ...params };
    if (!(P.face > 0 && P.total - P.face >= 0.2)) throw new Error('El espesor total debe superar al cromático en 0,2 mm como mínimo.');
    const baseIdx = mats.findIndex(m => m.id === P.base);
    if (baseIdx < 0) throw new Error('El filamento de la base debe ser uno de los colores activos.');
    const clean = removePinches(labels, w, h, baseIdx, mats.length);
    const L = clean.labels;

    let x0 = w, x1 = -1, y0 = h, y1 = -1;
    for (let i = 0; i < w * h; i++) if (L[i] >= 0) {
      const x = i % w, y = (i - x) / w;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 < 0) throw new Error('No queda ninguna zona sólida en la imagen.');
    // contorno suavizado por puntos medios: los extremos coinciden con los bordes de píxel
    const mmPerPx = P.widthMm / (x1 - x0 + 1);
    const cu = (x0 + x1 + 1) / 2, cv = (y0 + y1 + 1) / 2, mid = P.bed / 2;
    const widthMm = P.widthMm, heightMm = (y1 - y0 + 1) * mmPerPx;
    if (widthMm > P.bed || heightMm > P.bed) throw new Error(`La pieza (${widthMm.toFixed(0)} × ${heightMm.toFixed(0)} mm) no cabe en la cama de ${P.bed} mm.`);
    // Cara -> cama boca abajo: X reflejada, para leer bien al voltear
    const toBed = ([u, v]) => [mid - (u - cu) * mmPerPx, mid + (cv - v) * mmPerPx];

    const vec = vectorize(E, L, w, h, toBed);
    const solid = v => v >= 0, isBase = v => v === baseIdx, isColor = v => v >= 0 && v !== baseIdx;
    const f = E.roundZ(P.face), T = E.roundZ(P.total);

    // Sólido estructural: cara del color base (0..f) + respaldo común (f..T)
    const trisBase = triangulate(E, toShapes(E, boundaryOf(vec.paths, isBase)));
    const trisColor = triangulate(E, toShapes(E, boundaryOf(vec.paths, isColor)));
    const pos = [];
    cap(E, pos, trisBase, 0, false);
    cap(E, pos, trisColor, f, false);
    cap(E, pos, trisBase, T, true);
    cap(E, pos, trisColor, T, true);
    // paredes tramo a tramo, según qué hay a cada lado
    for (const p of vec.paths) {
      for (const [mine, other, pts] of [[p.left, p.right, p.pts], [p.right, p.left, p.pts.slice().reverse()]]) {
        const spans = [];
        if (isBase(mine) && !solid(other)) spans.push([0, f], [f, T]);
        else if (isColor(mine) && !solid(other)) spans.push([f, T]);
        else if (isBase(mine) && isColor(other)) spans.push([0, f]);
        const n = p.closed ? pts.length : pts.length - 1;
        for (const [a, b] of spans) {
          for (let i = 0; i < n; i++) {
            const s = pts[i], t = pts[(i + 1) % pts.length], k = E.CLIPPER_SCALE;
            pos.push(s.X / k, s.Y / k, a, t.X / k, t.Y / k, a, t.X / k, t.Y / k, b, s.X / k, s.Y / k, a, t.X / k, t.Y / k, b, s.X / k, s.Y / k, b);
          }
        }
      }
    }
    const geos = [];
    geos[baseIdx] = geometry(E, pos);
    mats.forEach((m, i) => {
      if (i === baseIdx) return;
      const loops = boundaryOf(vec.paths, v => v === i);
      if (!loops.length) return;
      const tris = triangulate(E, toShapes(E, loops));
      const p = [];
      cap(E, p, tris, 0, false);
      cap(E, p, tris, f, true);
      wall(E, p, loops, 0, f);
      geos[i] = geometry(E, p);
    });

    // Boca arriba: giro rígido de 180° alrededor del eje Y (misma geometría validada)
    if (!P.faceDown) {
      for (const g of geos) {
        if (!g) continue;
        const a = g.attributes.position.array;
        for (let i = 0; i < a.length; i += 3) { a[i] = P.bed - a[i]; a[i + 2] = E.roundZ(T - a[i + 2]); }
      }
    }

    // Lista de materiales realmente usados, la base primero
    const order = [baseIdx, ...mats.map((_, i) => i).filter(i => i !== baseIdx && geos[i])];
    const used = order.map((i, k) => {
      const name = mats[i].name.replace(/[<>&"']/g, '').trim() || 'Color';
      const slug = name.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '_') || 'Color';
      return {
        id: mats[i].id, name, hex: mats[i].hex.toUpperCase(), index: i, isBase: i === baseIdx,
        file: `${String(k + 1).padStart(2, '0')}_${slug}${i === baseIdx ? '_base' : ''}.stl`
      };
    });
    const byId = Object.fromEntries(used.map(m => [m.id, geos[m.index]]));
    return {
      P, mats: used, geos: byId, labels: L, mmPerPx, widthMm, heightMm, toBed,
      pinchesFixed: clean.fixed, reverted: vec.reverted, crossings: vec.crossings,
      parts: solidParts(L, w, h).length
    };
  }

  const exportJob = (E, JSZip, job, type) => E.exporter(job.mats)(E, JSZip, job.geos, type);

  // ------------------------------------------------------------------ diagnóstico
  function distSq(w, h, isSource) {
    const INF = 1e12, d = new Float64Array(w * h);
    for (let i = 0; i < w * h; i++) d[i] = isSource(i) ? 0 : INF;
    const n = Math.max(w, h), f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
    const pass = (len, get, set) => {
      for (let i = 0; i < len; i++) f[i] = get(i);
      let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
      for (let q = 1; q < len; q++) {
        let s;
        for (;;) {
          s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]);
          if (s > z[k]) break;
          k--;
        }
        v[++k] = q; z[k] = s; z[k + 1] = Infinity;
      }
      for (let q = 0, j = 0; q < len; q++) {
        while (z[j + 1] < q) j++;
        set(q, (q - v[j]) * (q - v[j]) + f[v[j]]);
      }
    };
    for (let x = 0; x < w; x++) pass(h, y => d[y * w + x], (y, val) => { d[y * w + x] = val; });
    for (let y = 0; y < h; y++) pass(w, x => d[y * w + x], (x, val) => { d[y * w + x] = val; });
    return d;
  }

  // Zonas donde no cabe un círculo del diámetro de la boquilla (apertura morfológica)
  // Solo se mira la caja de la pieza (con margen): mismo resultado que sobre la imagen entera
  function thinRegions(fullLabels, fullW, fullH, nMats, mmPerPx, nozzle) {
    const r = nozzle / 2 / mmPerPx, r2 = r * r, full = new Uint8Array(fullW * fullH), perMat = [];
    let x0 = fullW, x1 = -1, y0 = fullH, y1 = -1;
    for (let i = 0; i < fullW * fullH; i++) if (fullLabels[i] >= 0) {
      const x = i % fullW, y = (i - x) / fullW;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 < 0) return { mask: full, perMat: Array.from({ length: nMats }, () => ({ count: 0, area: 0 })) };
    const pad = Math.ceil(r) + 2;
    x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(fullW - 1, x1 + pad); y1 = Math.min(fullH - 1, y1 + pad);
    const w = x1 - x0 + 1, h = y1 - y0 + 1, labels = new Int16Array(w * h);
    for (let y = 0; y < h; y++) labels.set(fullLabels.subarray((y0 + y) * fullW + x0, (y0 + y) * fullW + x0 + w), y * w);
    const mask = new Uint8Array(w * h);
    for (let m = 0; m < nMats; m++) {
      const out = distSq(w, h, i => labels[i] !== m);
      const toCore = distSq(w, h, i => out[i] > r2);
      const thin = Int16Array.from(labels, (v, i) => (v === m && toCore[i] > r2 ? 0 : -1));
      const seen = new Uint8Array(w * h);
      let count = 0, area = 0;
      for (let i = 0; i < w * h; i++) {
        if (thin[i] !== 0 || seen[i]) continue;
        const px = regionAt(thin, w, h, i);
        for (const j of px) seen[j] = 1;
        const mm2 = px.length * mmPerPx * mmPerPx;
        if (mm2 < 0.08) continue; // redondeo normal de esquinas
        count++; area += mm2;
        for (const j of px) mask[j] = 1;
      }
      perMat.push({ count, area });
    }
    for (let y = 0; y < h; y++) full.set(mask.subarray(y * w, (y + 1) * w), (y0 + y) * fullW + x0);
    return { mask: full, perMat };
  }

  // thin: false omite las zonas delgadas (solo avisos) en comprobaciones previas cuyos avisos se descartan
  function diagnose(E, job, w, h, { thin: checkThin = true } = {}) {
    const errors = [], warnings = [], slicer = [];
    const stats = job.mats.map(m => {
      const v = E.validateGeometry(job.geos[m.id]);
      if (!v.valid) errors.push(`${m.name}: malla inválida (abiertas ${v.openEdges}, no manifold ${v.nonManifold}, degeneradas ${v.degenerateTris}).`);
      return { ...m, v };
    });
    if (job.crossings) errors.push('Hay contornos que se cruzan; reduce el detalle de la imagen o usa más resolución.');
    if (job.parts > 1) errors.push(`La silueta tiene ${job.parts} partes separadas: no saldría como una sola pieza.`);

    const P = job.P;
    const onLayer = z => Math.abs((z - P.layer1) / P.layer - Math.round((z - P.layer1) / P.layer)) < 1e-6;
    if (!onLayer(P.face)) warnings.push(`El espesor cromático ${P.face} mm no coincide con un límite de capa (${P.layer1} + n × ${P.layer}).`);
    if (!onLayer(P.total)) warnings.push(`El espesor total ${P.total} mm no coincide con un límite de capa.`);
    const all = [];
    job.mats.forEach(m => { all[m.index] = m; });
    const thin = checkThin ? thinRegions(job.labels, w, h, all.length, job.mmPerPx, P.nozzle) : { mask: null, perMat: [] };
    thin.perMat.forEach((t, i) => {
      if (t.count) warnings.push(`${all[i].name}: ${t.count} zona(s) más estrechas que ${P.nozzle} mm (${t.area.toFixed(1)} mm²). Se conservan en la malla.`);
    });
    if (job.mmPerPx > P.nozzle / 2) warnings.push(`Imagen de baja resolución (${job.mmPerPx.toFixed(2)} mm por píxel).`);

    if (job.mats.length > 1) slicer.push(`${job.mats.length} filamentos: asigna cada parte a su ranura en el laminador.`);
    const base = job.mats[0];
    if (base.id === 'black' && job.mats.length > 1) slicer.push('Colores claros sobre base oscura pueden verse apagados con poco espesor cromático.');
    slicer.push('El laminador puede omitir o engrosar trazos menores que la boquilla.');
    return { errors, warnings, slicer, stats, thinMask: thin.mask };
  }

  const api = {
    DEFAULT_PALETTE, DEFAULTS, BG, HOLE, loadEngine, separateBackground, detectColors, suggestFor, paint,
    regionAt, mergeSpecks, solidParts, removePinches, vectorize, build, exportJob, diagnose, distSq
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PF2 = api;
})(typeof window !== 'undefined' ? window : globalThis);
