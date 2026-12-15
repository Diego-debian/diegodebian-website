/* Filamentos de un proyecto: uso real, sustitución global y capacidad por trabajo de impresión. Sin DOM.
 * Ninguna función modifica lo que recibe: previsualizar es calcular, cancelar es descartar y
 * deshacer es volver a la versión anterior del proyecto. */
(function (root) {
  'use strict';
  const node = typeof require === 'function' && typeof module !== 'undefined';
  const M = node ? require('./modular.js') : root.Modular;

  const resolve = (subs, id) => { for (let n = 0; subs?.[id] && n < 12; n++) id = subs[id]; return id; };
  const effective = (piece, source, k) => M.filamentFor(piece, source, k) || resolve(null, piece.assign[k]) || source.clusters[k].natural;
  const list = project => [project.base, ...project.inserts];

  // píxeles sólidos de cada grupo de color en cada pieza ([base, ...figuras])
  function usage(project, source) {
    const size = source.w * source.h, owner = new Uint8Array(size);
    project.inserts.forEach((m, n) => { for (let i = 0; i < size; i++) if (m.mask[i]) owner[i] = n + 1; });
    const count = list(project).map(() => new Array(source.clusters.length).fill(0));
    for (let i = 0; i < size; i++) if (source.map[i] >= 0 && !project.holes?.[i]) count[owner[i]][source.map[i]]++;
    return count;
  }
  const colorsOf = (piece, source, counts) => [...new Set(counts.flatMap((n, k) => (n ? [effective(piece, source, k)] : [])))];

  // dónde se sigue usando un filamento (vacío: se puede eliminar)
  function references(project, source, id) {
    const count = usage(project, source);
    return list(project).flatMap((p, i) => {
      const structural = p.base === id, pixels = count[i].reduce((s, n, k) => s + (n && effective(p, source, k) === id ? n : 0), 0);
      return structural || pixels ? [{ index: i, name: p.name, pixels, structural }] : [];
    });
  }

  // Sustituye `from` por `to` en todas las piezas. Devuelve copias: proyecto, fuente (colores propuestos) e informe.
  function substitute(project, source, from, to) {
    if (!from || !to || from === to) return { ok: false, reason: 'Elige un filamento distinto para la sustitución.' };
    const count = usage(project, source), pieces = [], merged = [];
    const swap = id => (id === from ? to : id);
    const next = list(project).map((p, i) => {
      const before = colorsOf(p, source, count[i]);
      const assign = Object.fromEntries(Object.entries(p.assign).map(([k, v]) => [k, swap(v)]));
      let pixels = 0;
      source.clusters.forEach((_, k) => { if (effective(p, source, k) === from) { assign[k] = to; pixels += count[i][k]; } });
      const structural = p.base === from;
      const touched = pixels > 0 || structural || p.palette.includes(from);
      const palette = touched ? [...new Set(p.palette.map(swap).concat(pixels ? [to] : []))] : [...p.palette];
      const piece = { ...p, assign, palette, base: swap(p.base) };
      if (pixels || structural) {
        pieces.push({ index: i, name: p.name, pixels, structural, colorsBefore: before, colorsAfter: colorsOf(piece, source, count[i]) });
        if (pixels && before.includes(to)) merged.push({ index: i, name: p.name });
      }
      return piece;
    });
    const substitutions = { ...project.substitutions };
    delete substitutions[to];
    for (const k of Object.keys(substitutions)) substitutions[k] = swap(substitutions[k]);
    substitutions[from] = to;
    return {
      ok: true,
      project: { ...project, base: next[0], inserts: next.slice(1), substitutions },
      source: { ...source, clusters: source.clusters.map(c => ({ ...c, natural: swap(c.natural) })) },
      report: { from, to, pieces, merged, structural: pieces.some(p => p.structural) }
    };
  }

  // Color propuesto para cada grupo: el más cercano entre los disponibles, respetando las sustituciones hechas
  function naturals(E, raw, filaments, available, substitutions = {}) {
    const palette = filaments.filter(f => available.has(f.id) || substitutions[f.id]).map(f => ({ ...f, active: true }));
    return raw.map(c => resolve(substitutions, M.PF2.suggestFor(E, palette, c)));
  }

  // Filamentos por trabajo de impresión (cada pieza es un trabajo; el material estructural cuenta)
  function capacity(project, source) {
    const limit = project.maxMaterials || 4, count = usage(project, source), hybrid = project.inserts.length > 0;
    const pieces = list(project).map((p, i) => {
      const ids = colorsOf(p, source, count[i]);
      if (hybrid && !ids.includes(p.base)) ids.unshift(p.base);
      return { index: i, name: p.name, filaments: ids, count: ids.length, ok: ids.length <= limit };
    });
    return {
      limit, totalColors: new Set(pieces.flatMap(p => p.filaments)).size, pieces, compatible: pieces.every(p => p.ok),
      problems: pieces.filter(p => !p.ok).map(p => `«${p.name}» necesita ${p.count} filamentos y la impresora admite ${limit} por trabajo.`)
    };
  }

  const api = { usage, effective, references, substitute, naturals, capacity };
  if (node) module.exports = api; else root.Filaments = api;
})(typeof window !== 'undefined' ? window : globalThis);
