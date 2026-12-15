/* Estado de un proyecto híbrido y operaciones sobre él (sin interfaz). */
(function (root) {
  'use strict';
  const node = typeof require === 'function' && typeof module !== 'undefined';
  const M = node ? require('./modular.js') : root.Modular;
  const H = node ? require('./hibrido.js') : root.Hybrid;
  const SS = node ? require('./seleccion.js') : root.SmartSelect;
  const PF2 = M.PF2;

  const CAVITY_GAP = 0.8;   // pared entre cavidades: referencia experimental, sin validación física
  const MAX_MATERIALS = 4;  // filamentos por trabajo (AD5X); configurable para otras impresoras

  // El espesor total es un valor derivado (fondo + inserto + adhesivo): fijarlo ajusta el fondo
  function setTotal(project, total) {
    const floor = Math.round((total - project.z.insert - (project.z.glue || 0)) * 1000) / 1000;
    if (!(floor >= 0.4)) return false;
    project.z.floor = floor; project.profile = 'custom';
    return true;
  }

  // ---- guardado (formato de HYBRID/FINAL, más cavityGap y maxMaterials)
  const pack = mask => { const runs = []; let v = 0, n = 0; for (let i = 0; i < mask.length; i++) { if ((mask[i] ? 1 : 0) !== v) { runs.push(n); v ^= 1; n = 0; } n++; } runs.push(n); return runs; };
  const unpack = (runs, size) => { const m = new Uint8Array(size); let i = 0; runs.forEach((n, k) => { if (k % 2) m.fill(1, i, i + n); i += n; }); return m; };
  const packProject = p => ({ ...p, holes: pack(p.holes), inserts: p.inserts.map(m => ({ ...m, mask: pack(m.mask) })) });
  // saved no se modifica. Un proyecto anterior conserva la separación (0,4 mm) y el total con los que se hizo.
  function unpackProject(saved, size, { total, profile } = {}) {
    const p = {
      ...saved, z: { glue: 0, ...saved.z }, cavityGap: saved.cavityGap ?? 0.4, maxMaterials: saved.maxMaterials ?? MAX_MATERIALS,
      profile: profile || saved.profile || 'reforzado', holes: unpack(saved.holes, size),
      base: { ...saved.base, assign: { ...saved.base.assign } }, inserts: saved.inserts.map(m => ({ ...m, mask: unpack(m.mask, size) }))
    };
    if (p.profile !== 'custom') applyProfile(p, p.profile);
    // antes la pieza única guardaba su total aparte
    else if (total && !p.inserts.length && Math.abs(H.derive(p.z).total - total) > 1e-9) setTotal(p, total);
    return p;
  }

  const create = () => {
    const { name, ...z } = H.PROFILES.reforzado; // referencia inicial del híbrido
    return {
      widthMm: 80, layer1: 0.2, layer: 0.1, nozzle: 0.4, holes: null, profile: 'reforzado', z: { ...z, glue: 0 }, clearance: H.CLEARANCE,
      cavityGap: CAVITY_GAP, maxMaterials: MAX_MATERIALS,
      base: { name: 'Base', palette: ['black', 'white', 'yellow', 'red'], base: 'black', assign: {} },
      inserts: []
    };
  };

  function applyProfile(project, id) {
    const p = H.PROFILES[id];
    if (!p) return;
    project.profile = id;
    Object.assign(project.z, { face: p.face, insert: p.insert, floor: p.floor });
  }

  // Paleta propuesta: los filamentos más presentes en la selección (máximo 4)
  function proposePalette(source, selection, limit = MAX_MATERIALS) {
    const count = new Map();
    for (let i = 0; i < selection.length; i++) {
      if (!selection[i] || source.map[i] < 0) continue;
      const id = source.clusters[source.map[i]].natural;
      count.set(id, (count.get(id) || 0) + 1);
    }
    return [...count].sort((a, b) => b[1] - a[1]).slice(0, limit).map(x => x[0]);
  }

  // Diagnóstico de una selección: sus partes sólidas conexas (4 vecinos), de mayor a menor.
  // Las zonas de color distintas NO son partes distintas: solo cuenta la conexión del material sólido.
  // No modifica nada. Cada fragmento indica si toca a otra parte solo por una esquina (contacto puntual).
  function diagnoseParts(source, project, selection) {
    const { w, h } = source, size = w * h;
    const solid = i => source.map[i] >= 0 && !project.holes?.[i];
    let x0 = w, x1 = -1;
    for (let i = 0; i < size; i++) if (solid(i)) { const x = i % w; if (x < x0) x0 = x; if (x > x1) x1 = x; }
    const mmPx = project.widthMm / (x1 - x0 + 1);
    const labels = Int16Array.from({ length: size }, (_, i) => (selection[i] && solid(i) ? 0 : -1));
    const parts = PF2.solidParts(labels, w, h);
    const owner = new Int32Array(size).fill(-1);
    parts.forEach((px, n) => { for (const i of px) owner[i] = n; });
    return parts.map((pixels, n) => {
      let bx0 = w, by0 = h, bx1 = 0, by1 = 0;
      const corner = new Set();
      for (const i of pixels) {
        const x = i % w, y = (i - x) / w;
        if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
        for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const j = (y + dy) * w + x + dx;
          if (x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h && owner[j] >= 0 && owner[j] !== n) corner.add(owner[j]);
        }
      }
      return { n, pixels, mm2: pixels.length * mmPx * mmPx, box: { x0: bx0, y0: by0, x1: bx1, y1: by1 }, centerMm: [((bx0 + bx1) / 2 - x0) * mmPx, ((by0 + by1) / 2) * mmPx], touchesAtCorner: corner.size > 0, main: n === 0 };
    });
  }
  const mm2 = v => (v >= 10 ? v.toFixed(0) : v.toFixed(1)).replace('.', ',') + ' mm²';

  // Extrae una pieza. Si es incompatible no cambia nada y explica por qué.
  function extract(E, cavity, source, project, selection, { name, palette } = {}) {
    const size = source.w * source.h;
    const mask = new Uint8Array(size);
    let count = 0;
    for (let i = 0; i < size; i++) if (selection[i] && source.map[i] >= 0 && !project.holes?.[i]) { mask[i] = 1; count++; }
    if (!count) return { ok: false, reason: 'La selección no contiene ninguna zona sólida.' };
    for (const other of project.inserts) {
      let shared = 0;
      for (let i = 0; i < size; i++) if (mask[i] && other.mask[i]) shared++;
      if (shared) return { ok: false, reason: `La selección se superpone con «${other.name}». Cada zona solo puede pertenecer a una pieza.` };
    }
    // un agujero pasante (marcado o transparente) rodeado por la selección quedaría dentro de la pieza: aún no se admite
    {
      const filled = M.fillInteriors(mask, source.w, source.h);
      let enclosed = 0;
      for (let i = 0; i < size; i++) if (filled[i] && (project.holes?.[i] || source.map[i] === -2) && !mask[i]) enclosed++;
      if (enclosed) return { ok: false, reason: `La selección rodea un agujero pasante (${enclosed.toLocaleString('es')} px). De momento las piezas extraídas no pueden contener agujeros pasantes: deja el agujero (la argolla) fuera de la selección.` };
    }
    const parts = PF2.solidParts(Int16Array.from(mask, v => (v ? 0 : -1)), source.w, source.h);
    if (parts.length > 1) {
      const frags = diagnoseParts(source, project, mask);
      const list = frags.slice(1).map((f, k) => `#${k + 1}: ${mm2(f.mm2)} a ${f.centerMm[0].toFixed(0)} mm del borde izquierdo y ${f.centerMm[1].toFixed(0)} mm del superior${f.touchesAtCorner ? ' (solo toca en una esquina)' : ''}`);
      return {
        ok: false, fragments: frags.slice(1),
        reason: `La selección tiene ${parts.length} partes separadas (la principal ocupa ${mm2(frags[0].mm2)}). Un inserto debe ser una sola pieza conectada. Fragmentos: ${list.join('; ')}. Quítalos o amplía la selección hasta unirlos.`
      };
    }
    const only = diagnoseParts(source, project, mask)[0], small = H.MIN_INSERT;
    const side = Math.min(only.box.x1 - only.box.x0 + 1, only.box.y1 - only.box.y0 + 1) * Math.sqrt(only.mm2 / only.pixels.length);
    if (only.mm2 < small.mm2 || side < small.mm) return { ok: false, reason: `La selección es demasiado pequeña para un inserto (${mm2(only.mm2)}, ${side.toFixed(1).replace('.', ',')} mm de ancho mínimo). Mínimo: ${small.mm2} mm² y ${small.mm} mm de ancho.` };
    const limit = project.maxMaterials || MAX_MATERIALS;
    const colors = palette || proposePalette(source, mask, limit);
    // nombre libre: tras eliminar una pieza no deben quedar dos con el mismo
    let n = project.inserts.length + 1;
    while (project.inserts.some(m => m.name === `Pieza ${n}`)) n++;
    const insert = M.newModule(name || `Pieza ${n}`, mask, colors, {}, limit);
    let trial;
    try { trial = H.build(E, cavity, source, { ...project, quick: true, inserts: [...project.inserts, insert] }); }
    catch (e) { return { ok: false, reason: e.message }; }
    const own = trial.cavities[project.inserts.length];
    if (!own) return { ok: false, reason: trial.errors.join(' ') || 'No se pudo generar la pieza.' };
    // conflict: la forma choca con otra cavidad, el borde o un agujero; proposeFix puede recortarla
    if (own.errors.length) return { ok: false, conflict: own.errors.some(t => /cruzan|borde|agujero/.test(t)), reason: 'No se puede extraer: ' + own.errors.join(' ') };
    project.inserts.push(insert);
    return { ok: true, insert };
  }

  // Propone recortar SOLO la selección nueva para dejar las paredes mínimas. No modifica el proyecto ni la selección.
  const MAX_LOSS = 15; // % de la figura; más que eso sería perder detalles: se explica y no se recorta
  function proposeFix(E, cavity, source, project, selection) {
    const size = source.w * source.h;
    const mask = Uint8Array.from({ length: size }, (_, i) => (selection[i] && source.map[i] >= 0 && !project.holes?.[i] ? 1 : 0));
    for (let extra = 1; extra <= 5.5; extra += 1.5) {
      const fit = SS.fit(source, project, mask, { wall: H.WALL_MIN, extra });
      if (!fit.count || fit.removedPercent > MAX_LOSS) return { ok: false, removedPercent: fit.removedPercent, reason: `No se puede separar sin perder detalles importantes (habría que quitar el ${Math.round(fit.removedPercent)} % de la figura). Haz la selección más pequeña o aléjala del borde y de las otras figuras.` };
      const trial = extract(E, cavity, source, { ...project, inserts: project.inserts.slice() }, fit.mask);
      if (trial.ok) return { ok: true, mask: fit.mask, removed: fit.removed, removedMm2: fit.removedMm2, removedPercent: fit.removedPercent };
      if (!trial.conflict) return { ok: false, reason: trial.reason };
    }
    return { ok: false, reason: 'No encontré un recorte pequeño que deje las paredes necesarias sin perder detalles. Haz la selección más pequeña.' };
  }

  // Al eliminar un inserto, su zona vuelve a la base y la cavidad desaparece
  const remove = (project, index) => { project.inserts.splice(index, 1); };

  const api = { create, applyProfile, proposePalette, diagnoseParts, extract, remove, setTotal, packProject, unpackProject, proposeFix, CAVITY_GAP, MAX_MATERIALS };
  if (node) module.exports = api;
  else root.HybridProject = api;
})(typeof window !== 'undefined' ? window : globalThis);
