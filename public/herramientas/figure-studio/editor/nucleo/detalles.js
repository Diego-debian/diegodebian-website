/* Legibilidad: qué detalles de una pieza pueden perderse al imprimirla. Sin DOM y sin modificar geometría.
 * Es una estimación geométrica (disco del diámetro de la boquilla), no una garantía física. */
(function (root) {
  'use strict';
  const node = typeof require === 'function' && typeof module !== 'undefined';
  const PF2 = node ? require('./pf2.js') : root.PF2;

  const SHARE = 0.03;      // fracción de un color sin sitio para la boquilla a partir de la cual es un riesgo
  const MIN_LOST = 1;      // mm²
  const ISLANDS = 3;       // detalles sueltos que podrían desaparecer
  const MIN_ISLAND = 0.05; // mm²: menos que esto es ruido de la imagen
  const MIN_ISLAND_PX = 20; // y en píxeles: una mota no se vuelve un detalle por imprimir más grande
  const HAIRLINE = 0.5;     // material estructural casi todo en filo (borde de un inserto, continuo con el respaldo)
  const MAX_WIDTH = 220;   // mm: cama; no se recomienda un tamaño que no quepa
  const HOLE_WALL = 1.2;   // mm de material alrededor de un agujero
  const num = v => v.toFixed(1).replace('.', ',');

  function crop(labels, w, h, pad) {
    let x0 = w, x1 = -1, y0 = h, y1 = -1;
    for (let i = 0; i < w * h; i++) if (labels[i] >= 0) {
      const x = i % w, y = (i - x) / w;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 < 0) return null;
    // margen vacío alrededor, para que el exterior exista aunque la pieza toque el borde de la imagen
    const cw = x1 - x0 + 1 + 2 * pad, ch = y1 - y0 + 1 + 2 * pad, out = new Int16Array(cw * ch).fill(-1);
    for (let y = y0; y <= y1; y++) out.set(labels.subarray(y * w + x0, y * w + x1 + 1), (y - y0 + pad) * cw + pad);
    return { l: out, w: cw, h: ch };
  }

  function components(mask, w, h, visit) {
    const seen = new Uint8Array(w * h);
    for (let s = 0; s < w * h; s++) {
      if (!mask(s) || seen[s]) continue;
      const q = [s]; seen[s] = 1;
      for (let k = 0; k < q.length; k++) {
        const i = q[k], x = i % w;
        for (const n of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (n >= 0 && n < w * h && !seen[n] && mask(n)) { seen[n] = 1; q.push(n); }
      }
      visit(q);
    }
  }

  // píxeles de un material donde no cabe un disco de diámetro D (en píxeles).
  // Igual que el validador, no cuenta manchas menores de 0,08 mm²: son el redondeo normal de las esquinas.
  // Al simular un tamaño mayor (disco menor en píxeles) la mancha mínima de 0,08 mm² también encoge.
  function narrow(c, m, out, D, minPx) {
    const r2 = (D / 2) ** 2, core = PF2.distSq(c.w, c.h, i => out[i] > r2);
    let n = 0;
    components(i => c.l[i] === m && core[i] > r2, c.w, c.h, px => { if (px.length >= minPx) n += px.length; });
    return n;
  }

  // job: resultado de PF2.build; w, h: tamaño de sus etiquetas. names: nombre de cada material por índice.
  function analyze(job, w, h, { nozzle = 0.4, piece = null } = {}) {
    const mm = job.mmPerPx, D = nozzle / mm, c = crop(job.labels, w, h, Math.ceil(D) + 2), findings = [];
    if (!c) return { findings, recommendedWidthMm: null };
    const who = piece ? `«${piece}» · ` : '';
    let fit = D, vanished = 0;
    const minPx = 0.08 / (mm * mm);
    for (const m of job.mats) {
      let area = 0;
      for (let i = 0; i < c.l.length; i++) if (c.l[i] === m.index) area++;
      if (!area) continue;
      const out = PF2.distSq(c.w, c.h, i => c.l[i] !== m.index);
      components(i => c.l[i] === m.index, c.w, c.h, px => {
        if (px.length >= MIN_ISLAND_PX && px.length * mm * mm >= MIN_ISLAND && !px.some(i => out[i] > (D / 2) ** 2)) vanished++;
      });
      const lost = narrow(c, m.index, out, D, minPx), share = lost / area;
      if (!lost) continue;
      const risk = share > SHARE && lost * mm * mm >= MIN_LOST;
      findings.push({
        level: risk ? 'risk' : 'info', code: 'detalle-fino', piece, filament: m.id, share, mm2: lost * mm * mm,
        message: `${who}${m.name}: ${num(100 * share)} % de este color tiene trazos o separaciones más finos que ${num(nozzle)} mm; al imprimir pueden perderse o engrosarse.`
      });
      if (!risk) continue;
      let lo = 0, hi = D; // mayor disco con el que la pérdida queda dentro de lo aceptable
      for (let k = 0; k < 6; k++) { const mid = (lo + hi) / 2; if (narrow(c, m.index, out, mid, minPx * (mid / D) ** 2) / area > SHARE) hi = mid; else lo = mid; }
      // el filo del respaldo, o un color que ni al tamaño máximo cabe, no arrastran la recomendación
      if (!(m.isBase && share > HAIRLINE) && lo > 0 && job.widthMm * D / lo <= MAX_WIDTH) fit = Math.min(fit, lo);
    }
    if (vanished) findings.push({
      level: vanished >= ISLANDS ? 'risk' : 'info', code: 'detalle-desaparece', piece, count: vanished,
      message: `${who}${vanished} detalle(s) suelto(s) más pequeños que la boquilla podrían no imprimirse.`
    });
    // agujeros pasantes: vacío encerrado, y cuánta pared le queda hasta el borde
    const outside = new Uint8Array(c.l.length);
    components(i => c.l[i] < 0, c.w, c.h, px => { if (px.includes(0)) for (const i of px) outside[i] = 1; });
    const toOutside = PF2.distSq(c.w, c.h, i => outside[i] === 1);
    let thinnest = Infinity;
    components(i => c.l[i] < 0 && !outside[i], c.w, c.h, px => {
      if (px.length * mm * mm < 1) return;
      for (const i of px) thinnest = Math.min(thinnest, (Math.sqrt(toOutside[i]) - 1) * mm);
    });
    if (thinnest < HOLE_WALL) findings.push({
      level: 'risk', code: 'agujero-pared', piece, mm: thinnest,
      message: `${who}queda una pared de ${num(thinnest)} mm junto a un agujero (argolla): puede romperse.`
    });
    const width = fit < D * 0.95 ? Math.ceil((job.widthMm * D / fit) / 5) * 5 : null;
    return { findings, recommendedWidthMm: width };
  }

  const api = { analyze };
  if (node) module.exports = api; else root.Details = api;
})(typeof window !== 'undefined' ? window : globalThis);
