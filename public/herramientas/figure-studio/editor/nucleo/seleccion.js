/* Selección inteligente: convierte un trazo aproximado en una propuesta de contorno ajustado a las regiones de la imagen.
 * Sin modelos ni dependencias: solo regiones conexas de color (ya calculadas por el análisis), el trazo del usuario y
 * el grado de «encierro» de las zonas que el trazo corta. Es una propuesta EDITABLE: nunca se confirma sola.
 *
 * Reglas (cada una verificable en tests/seleccion.js):
 *  1. Una región de color conexa cuya mayor parte (≥ tIn) queda dentro del trazo entra COMPLETA (el contorno se ajusta
 *     a sus bordes en vez de seguir el trazo).
 *  2. Una región que el trazo corta por la mitad (menos de tIn dentro) NO entra entera: se examina cada trozo cortado.
 *     Entra si está rodeado por la figura ya aceptada (hueco interior: ratio de encierro ≥ tEnc = 0,9). Si solo se apoya
 *     parcialmente en ella (típico de un trazo que se pasa hacia el fondo) queda FUERA y se marca como DUDOSO.
 *  3. Nunca entra lo que no es sólido (fondo, agujeros marcados).
 * La máscara devuelta y la de dudosos son independientes: el usuario decide los dudosos con Añadir/Quitar. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const cache = new WeakMap();

  // regiones conexas (4 vecinos) de igual color
  function regions(source) {
    if (cache.has(source)) return cache.get(source);
    const { w, h, map } = source, size = w * h, id = new Int32Array(size).fill(-1), sizes = [];
    const stack = new Int32Array(size);
    let n = 0;
    for (let s = 0; s < size; s++) {
      if (id[s] >= 0 || map[s] < 0) continue;
      const c = map[s];
      let top = 0, count = 0;
      stack[top++] = s; id[s] = n;
      while (top) {
        const i = stack[--top], x = i % w;
        count++;
        if (x > 0 && id[i - 1] < 0 && map[i - 1] === c) { id[i - 1] = n; stack[top++] = i - 1; }
        if (x < w - 1 && id[i + 1] < 0 && map[i + 1] === c) { id[i + 1] = n; stack[top++] = i + 1; }
        if (i >= w && id[i - w] < 0 && map[i - w] === c) { id[i - w] = n; stack[top++] = i - w; }
        if (i < size - w && id[i + w] < 0 && map[i + w] === c) { id[i + w] = n; stack[top++] = i + w; }
      }
      sizes.push(count); n++;
    }
    const r = { id, sizes, count: n };
    cache.set(source, r);
    return r;
  }

  const neighbors = (i, w, size) => {
    const x = i % w;
    return [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i >= w ? i - w : -1, i < size - w ? i + w : -1];
  };

  /* rough: Uint8Array w*h con el interior del trazo (polígono o lazo ya rellenado). */
  function snap(source, rough, { holes = null, tIn = 0.5, tEnc = 0.9, tDoubt = 0.3, minDoubt = 30, big = 0.05, sure = 0.9, debug = null } = {}) {
    const { w, h } = source, size = w * h, R = regions(source);
    const solid = i => R.id[i] >= 0 && !(holes && holes[i]);
    const inside = new Uint32Array(R.count);
    for (let i = 0; i < size; i++) if (rough[i] && R.id[i] >= 0) inside[R.id[i]]++;

    let area = 0;
    for (let i = 0; i < size; i++) if (rough[i] && R.id[i] >= 0) area++;
    const mask = new Uint8Array(size), doubt = new Uint8Array(size), bigDoubt = [];
    const accepted = new Uint8Array(R.count);
    let whole = 0;
    for (let r = 0; r < R.count; r++) {
      const f = inside[r] / R.sizes[r];
      if (!inside[r] || f < tIn) continue;
      // una región muy grande (respecto al trazo) que solo está dentro en parte es dudosa: típico de un trazo que se pasa hacia el fondo
      if (f < sure && R.sizes[r] > big * area) { bigDoubt.push(r); continue; }
      accepted[r] = 1; whole++;
    }
    for (let i = 0; i < size; i++) if (R.id[i] >= 0 && accepted[R.id[i]] && solid(i)) mask[i] = 1;

    // regiones cortadas por el trazo: trozos de (región ∩ trazo)
    const seen = new Uint8Array(size), stack = new Int32Array(size);
    let slicesIn = 0, slicesDoubt = 0;
    for (let s = 0; s < size; s++) {
      if (seen[s] || !rough[s] || R.id[s] < 0 || accepted[R.id[s]] || !solid(s)) continue;
      const r = R.id[s], piece = [];
      let top = 0;
      stack[top++] = s; seen[s] = 1;
      while (top) {
        const i = stack[--top];
        piece.push(i);
        for (const j of neighbors(i, w, size)) if (j >= 0 && !seen[j] && rough[j] && R.id[j] === r) { seen[j] = 1; stack[top++] = j; }
      }
      // contactos del borde del trozo
      let touchIn = 0, touchOther = 0;
      for (const i of piece) for (const j of neighbors(i, w, size)) {
        if (j >= 0 && R.id[j] === r && rough[j]) continue;      // dentro del mismo trozo
        if (j >= 0 && mask[j] && accepted[R.id[j]]) touchIn++; else touchOther++;
      }
      const ratio = touchIn / Math.max(1, touchIn + touchOther);
      if (debug) debug.push({ n: piece.length, ratio, region: r, pixels: piece });
      if (ratio >= tEnc) { for (const i of piece) mask[i] = 1; slicesIn++; }
      else if (ratio >= tDoubt && piece.length >= minDoubt) { for (const i of piece) doubt[i] = 1; slicesDoubt++; }
    }
    for (let i = 0; i < size; i++) if (R.id[i] >= 0 && !accepted[R.id[i]] && rough[i] && solid(i) && bigDoubt.includes(R.id[i])) doubt[i] = 1;
    return { mask, doubt, info: { regionsWhole: whole, slicesIn, slicesDoubt, bigDoubt: bigDoubt.length } };
  }

  // ---- métricas contra una máscara de referencia
  function score(mask, ref) {
    let inter = 0, a = 0, b = 0;
    for (let i = 0; i < mask.length; i++) { const m = mask[i] ? 1 : 0, r = ref[i] ? 1 : 0; a += m; b += r; inter += m & r; }
    const union = a + b - inter;
    return { iou: union ? inter / union : 1, precision: a ? inter / a : 1, recall: b ? inter / b : 1, selected: a, reference: b, extra: a - inter, missing: b - inter };
  }

  const PF2 = () => (node ? require('./pf2.js') : root.PF2);

  // Separa las motas (restos microscópicos) de los fragmentos que pueden ser detalles. No modifica la entrada.
  // Mota = parte suelta menor que moteMm2 y que el 2 % de la figura principal.
  function clean(selection, w, h, mmPerPx, { moteMm2 = 1 } = {}) {
    const parts = PF2().solidParts(Int16Array.from(selection, v => (v ? 0 : -1)), w, h);
    const mask = Uint8Array.from(selection, v => (v ? 1 : 0)), motes = new Uint8Array(selection.length), relevant = [];
    let moteCount = 0, motePx = 0;
    parts.slice(1).forEach(px => {
      if (px.length * mmPerPx * mmPerPx < moteMm2 && px.length < 0.02 * parts[0].length) {
        moteCount++; motePx += px.length;
        for (const i of px) { mask[i] = 0; motes[i] = 1; }
      } else relevant.push(px);
    });
    return { mask, motes, moteCount, moteMm2: motePx * mmPerPx * mmPerPx, relevant };
  }

  // Qué añadir con un trazo. Normalmente la propuesta inteligente (snapped). Si el trazo es una corrección (toca lo ya
  // seleccionado) y la propuesta no aporta nada o deja suelto algo apreciable, se añade justo lo rodeado: así se une.
  function add(source, selection, rough, snapped, mmPerPx, { moteMm2 = 1 } = {}) {
    const { w, h, map } = source;
    const literal = () => ({ literal: true, mask: Uint8Array.from(rough, (v, i) => (v && map[i] >= 0 ? 1 : 0)) });
    let touches = false, news = false;
    for (let i = 0; i < w * h; i++) {
      if (rough[i] && selection[i]) touches = true;
      if (snapped[i] && !selection[i]) news = true;
    }
    if (!news) return literal();
    if (touches) {
      const parts = PF2().solidParts(Int16Array.from(snapped, (v, i) => (v || selection[i] ? 0 : -1)), w, h);
      if (parts.slice(1).some(px => px.length * mmPerPx * mmPerPx >= moteMm2 && px.some(i => rough[i]))) return literal();
    }
    return { literal: false, mask: snapped };
  }

  // Recorta una selección para que su cavidad respete las paredes: junto a otras piezas (cavityGap + holguras)
  // y junto al borde o un agujero (wall + holgura). extra: margen en píxeles por el suavizado del contorno.
  function fit(source, project, selection, { wall = 0.4, extra = 1 } = {}) {
    const { w, h, map } = source, size = w * h;
    const solid = i => map[i] >= 0 && !project.holes?.[i];
    let x0 = w, x1 = -1;
    for (let i = 0; i < size; i++) if (solid(i)) { const x = i % w; if (x < x0) x0 = x; if (x > x1) x1 = x; }
    const mmPerPx = project.widthMm / (x1 - x0 + 1), gap = project.clearance;
    const limits = [{ d: PF2().distSq(w, h, i => !solid(i)), min: (wall + gap) / mmPerPx + 1 + extra }];
    for (const other of project.inserts) {
      limits.push({ d: PF2().distSq(w, h, i => other.mask[i] === 1), min: (Math.max(wall, project.cavityGap ?? wall) + gap + (other.clearance ?? gap)) / mmPerPx + 1 + extra });
    }
    const kept = new Int16Array(size).fill(-1);
    let before = 0;
    for (let i = 0; i < size; i++) if (selection[i]) { before++; if (limits.every(l => l.d[i] >= l.min * l.min)) kept[i] = 0; }
    const main = PF2().solidParts(kept, w, h)[0] || [];
    const mask = new Uint8Array(size), removed = new Uint8Array(size);
    for (const i of main) mask[i] = 1;
    for (let i = 0; i < size; i++) if (selection[i] && !mask[i]) removed[i] = 1;
    const lost = before - main.length;
    return { mask, removed, count: main.length, removedMm2: lost * mmPerPx * mmPerPx, removedPercent: before ? 100 * lost / before : 0 };
  }

  const api = { regions, snap, score, clean, fit, add };
  if (node) module.exports = api; else root.SmartSelect = api;
})(typeof window !== 'undefined' ? window : globalThis);
