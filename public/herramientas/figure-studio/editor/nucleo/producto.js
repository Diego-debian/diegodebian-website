/* Fachada del producto para cualquier interfaz (sin DOM; funciona en Node, ventana y Web Worker).
 * Decide el motor, construye y devuelve SIEMPRE el mismo contrato, hecho solo de datos clonables:
 *   analyze(E, {rgba,w,h}, {removeBg,tolerance,detail}) -> { bgMask, raw, source }
 *   build(E, cavity, ctx, {files:{JSZip,png,type}}?) con ctx = {rgba,w,h,bgMask,raw,source,project}
 *     -> { kind, errors[], warnings[], widthMm, heightMm, total, pieces, meshes:[{index,hex,pos}], assembled:{w,h,rgba}|null, files|null }
 *        files = { suffix, main, stl:[{label,file,data}] } (solo si se pidió y no hay errores) */
(function (root) {
  'use strict';
  const node = typeof require === 'function' && typeof module !== 'undefined';
  const M = node ? require('./modular.js') : root.Modular;
  const H = node ? require('./hibrido.js') : root.Hybrid;
  const F = node ? require('./filamentos.js') : root.Filaments;
  const D = node ? require('./detalles.js') : root.Details;
  const PF2 = M.PF2;

  // Hallazgos para la interfaz: error (impide exportar), risk (puede salir mal al imprimir), info
  function report(project, source, errors, notes, jobs) {
    const findings = [...errors.map(message => ({ level: 'error', code: 'geometria', message })), ...notes];
    let recommendedWidthMm = null;
    for (const { job, w, h, piece } of jobs) {
      const d = D.analyze(job, w, h, { nozzle: project.nozzle, piece });
      findings.push(...d.findings);
      // el ancho recomendado es del conjunto: se escala el de la pieza más exigente
      if (d.recommendedWidthMm) recommendedWidthMm = Math.max(recommendedWidthMm || 0, Math.ceil((project.widthMm * d.recommendedWidthMm / job.widthMm) / 5) * 5);
    }
    return { findings, recommendedWidthMm, capacity: F.capacity(project, source) };
  }

  const kind = project => (project.inserts.length ? 'hibrido' : 'printface');

  function analyze(E, { rgba, w, h }, { removeBg = true, tolerance = 28, detail = 12 } = {}) {
    const bgMask = PF2.separateBackground(rgba, w, h, { tolerance, removeBg });
    const palette = M.FILAMENTS.map(f => ({ ...f, active: true }));
    const raw = PF2.detectColors(E, rgba, w, h, bgMask, palette, detail);
    const keyed = raw.map((c, i) => ({ ...c, mappedId: 'k' + i }));
    const map = PF2.paint(E, rgba, w, h, bgMask, keyed, keyed.map((_, i) => ({ id: 'k' + i })), { cleanEdges: true });
    return { bgMask, raw, source: { w, h, map, clusters: raw.map(c => ({ hex: c.hex, share: c.share, natural: c.mappedId })) } };
  }

  // Pieza única: mismo motor PrintFace de siempre, con los filamentos decididos en el proyecto
  function single(E, { rgba, w, h, bgMask, raw, source, project }) {
    const base = project.base, holes = project.holes, limit = project.maxMaterials || 4;
    const errors = [];
    const present = new Set();
    for (let i = 0; i < w * h; i++) if (source.map[i] >= 0 && !holes?.[i]) present.add(source.map[i]);
    const chosen = [...present].map(k => M.filamentFor(base, source, k));
    if (chosen.includes(null)) errors.push(`${base.name}: faltan colores por asignar a un filamento.`);
    const ids = base.palette.filter(id => chosen.includes(id));
    if (ids.length > limit) errors.push(`${base.name}: usa ${ids.length} filamentos y el trabajo admite ${limit}.`);
    const mats = (ids.length ? ids : base.palette).map(id => ({ ...M.FILAMENTS.find(f => f.id === id), active: true }));
    const mapped = raw.map((c, k) => ({ ...c, mappedId: M.filamentFor(base, source, k) || mats[0].id }));
    const labels = PF2.paint(E, rgba, w, h, bgMask, mapped, mats, { cleanEdges: true });
    if (holes) for (let i = 0; i < labels.length; i++) if (holes[i]) labels[i] = PF2.HOLE;
    const total = H.derive(project.z).total;
    const job = PF2.build(E, labels, w, h, mats, {
      widthMm: project.widthMm, total, face: project.z.face, layer1: project.layer1, layer: project.layer, nozzle: project.nozzle,
      faceDown: true, base: mats.some(m => m.id === base.base) ? base.base : mats[0].id
    });
    const diag = PF2.diagnose(E, job, w, h);
    const notes = diag.warnings.filter(t => !/zona\(s\)/.test(t)).map(message => ({ level: 'info', code: 'fabricacion', message }));
    return { job, total, errors: [...errors, ...diag.errors], warnings: [...diag.warnings], notes };
  }

  const meshesOfJob = (job, index, place) => job.mats.map(m => {
    const a = job.geos[m.id].attributes.position.array, pos = new Float32Array(a.length);
    for (let i = 0; i < a.length; i += 3) pos.set(place(a[i], a[i + 1], a[i + 2]), i);
    return { index, hex: m.hex, pos, print: Float32Array.from(a) }; // pos: ensamblada; print: tal como se exporta
  });

  function picture(job, w, h) {
    const rgb = [], rgba = new Uint8ClampedArray(w * h * 4);
    for (const m of job.mats) rgb[m.index] = [1, 3, 5].map(i => parseInt(m.hex.slice(i, i + 2), 16));
    for (let i = 0; i < w * h; i++) rgba.set(job.labels[i] >= 0 ? [...(rgb[job.labels[i]] || rgb[job.mats[0].index]), 255] : [232, 230, 223, 255], i * 4);
    return { w, h, rgba };
  }

  async function exportSingle(E, JSZip, job, type) {
    const f = await PF2.exportJob(E, JSZip, job, type);
    return { suffix: 'printface.3mf', main: f.threeMF, stl: [{ label: 'STL por material (ZIP)', file: 'STL.zip', data: f.zip }] };
  }
  async function exportSet(E, JSZip, r, png, type) {
    const f = await H.exportProject(E, JSZip, r, png, type);
    return { suffix: 'hibrido.zip', main: f.zip, stl: f.parts.map(p => ({ label: `STL de ${p.entry.letter} · ${p.entry.piece.name} (ZIP)`, file: `${p.name}_STL.zip`, data: p.files.zip })) };
  }

  // Geometría en el mismo paso; solo la exportación (files) es asíncrona: entonces se devuelve una promesa
  function build(E, cavity, ctx, { files = null } = {}) {
    const { w, h, project } = ctx;
    if (kind(project) === 'printface') {
      const r = single(E, ctx), { job } = r, P0 = job.P;
      const view = {
        kind: 'printface', errors: r.errors, warnings: r.warnings, widthMm: job.widthMm, heightMm: job.heightMm, total: r.total, pieces: 1,
        meshes: meshesOfJob(job, 0, (x, y, z) => [P0.bed / 2 - x, y - P0.bed / 2, r.total / 2 - z]),
        assembled: picture(job, w, h), files: null,
        ...report(project, ctx.source, r.errors, r.notes, [{ job, w, h, piece: null }])
      };
      if (!files || r.errors.length) return view;
      return exportSingle(E, files.JSZip, job, files.type).then(out => ({ ...view, files: out }));
    }
    const r = H.build(E, cavity, ctx.source, project);
    const entries = [r.base, ...r.inserts], complete = entries.every(e => e.job);
    const view = {
      kind: 'hibrido', errors: r.errors, warnings: r.warnings, widthMm: r.widthMm, heightMm: r.heightMm, total: r.d.total, pieces: entries.length,
      meshes: complete ? entries.flatMap((e, index) => meshesOfJob(e.job, index, (x, y, z) => H.toAssembly(e, [x, y, z]))) : [],
      assembled: complete ? M.renderAssembly(r.mod) : null, files: null,
      ...report(project, ctx.source, r.errors, r.findings, complete ? entries.map(e => ({ job: e.job, w, h, piece: e.piece.name })) : [])
    };
    if (!files || r.errors.length) return view;
    return exportSet(E, files.JSZip, r, files.png, files.type).then(out => ({ ...view, files: out }));
  }

  const api = { kind, analyze, build };
  if (node) module.exports = api; else root.Product = api;
})(typeof window !== 'undefined' ? window : globalThis);
