/* INTERACTIVE-ENGINE-02 — Reconstrucción selectiva (Worker e hilo principal usan el mismo camino).
 * Etapa base: carcasa, mecánica y argollas, sin rótulos; se reutiliza mientras no cambie nada de ello.
 * Etapa de textos: una por cara; editar un texto solo rehace la tapa que lo lleva. */
(function (root) {
  'use strict';
  const HOSTS = { front: 'front_shell', back: 'back_cover' };
  const STYLE_COLORS = ['shellColor', 'centerColor', 'backColor', 'baseColor', 'diffuserColor', 'buttonColor', 'accentColor'];
  const GLOBALS = ['__keyringReports', '__screwlessReport', '__mech02Last', '__closure01Report', '__lastMagnetReport', '__threadCheck'];
  const bases = new Map(), faces = new Map(), stats = { baseBuilds: 0, baseHits: 0, faceBuilds: 0, faceHits: 0 };

  // Mapa con desalojo del menos usado.
  const recall = (map, key) => { const v = map.get(key); if (v) { map.delete(key); map.set(key, v); } return v; };
  const remember = (map, key, value, size) => { map.set(key, value); if (map.size > size) map.delete(map.keys().next().value); return value; };

  const baseKey = state => JSON.stringify(state, (k, v) => {
    if (['labels', 'importedGeometry', 'partVisibility', 'projectName', 'visible', 'showBed', 'showGrid', 'references', 'color', 'inkColor'].includes(k)) return undefined;
    if (k === 'style' && v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([name]) => !STYLE_COLORS.includes(name)));
    return v;
  });
  const faceOf = item => (item.face === 'back' ? 'back' : 'front');

  function buildBase({ GeometryEngine, EnclosureBuilder }, state, key) {
    let base = recall(bases, key);
    if (base) {
      stats.baseHits++;
      for (const name of GLOBALS) root[name] = base.globals[name];
      return base;
    }
    stats.baseBuilds++;
    for (const name of GLOBALS) if (name !== '__closure01Report') root[name] = name.endsWith('Reports') || name.endsWith('Report') ? [] : null;
    root.__lastMagnetReport = null;
    const bare = { ...state, labels: { items: [] } };
    const res = GeometryEngine.scope(() => EnclosureBuilder.buildAllParts(bare));
    const { faceZ } = root.__labelPreview, center = root.__labelPreview.center;
    delete bare.labels;
    base = { res, faceZ, center, state: JSON.parse(JSON.stringify(bare)), globals: Object.fromEntries(GLOBALS.map(n => [n, root[n]])) };
    return remember(bases, key, base, 4);
  }

  // Misma limpieza que hace el constructor con las facetas degeneradas que deja un inserto trasero.
  function canonical(GeometryEngine, geometry, name) {
    if (GeometryEngine.validate(geometry, name).degenerateTris === 0) return geometry;
    const clean = GeometryEngine.scope(() => GeometryEngine.CSG.fromGeometry(geometry).toGeometry()), report = GeometryEngine.validate(clean, name);
    if (!report.passed || report.degenerateTris > 0 || report.openEdges > 0 || report.nonManifoldEdges > 0) throw new Error(`La malla ${name} conserva defectos tras canonicalizar: ${report.issues.join(', ')}`);
    return clean;
  }

  function* buildFace({ GeometryEngine, THREE }, state, base, key, face) {
    const host = HOSTS[face], items = (state.labels?.items || []).filter(i => faceOf(i) === face);
    const part = base.res.parts.find(p => p.id === host);
    if (!part || !items.length) return null;
    const faceKey = key + face + JSON.stringify([items.map(i => ({ ...i, inkColor: undefined })), state.dfm?.nozzle]);
    let done = recall(faces, faceKey);
    if (done) { stats.faceHits++; return done; }
    stats.faceBuilds++;
    done = yield* GeometryEngine.scopeSteps((function* () {
      const { CSG } = GeometryEngine, solids = { [host]: CSG.fromGeometry(part.geometry) };
      const report = yield* root.TextLabels.applySteps(CSG, { ...state, labels: { items } }, { centerX: base.center[0], centerY: base.center[1] }, solids, base.faceZ, key);
      const geometry = canonical(GeometryEngine, solids[host].toGeometry(), part.name);
      const inks = (solids.inlays || []).map(i => ({ id: i.id, face: i.face, host, color: i.color,
        name: `Letras ${face === 'back' ? 'trasera' : 'frontal'} ${i.color.toUpperCase()}`,
        geometry: face === 'back' ? canonical(GeometryEngine, i.solid.toGeometry(), part.name) : i.solid.toGeometry() }));
      let split = null;
      if (part.splitGeometry) {
        let rest = solids[host];
        for (const overlay of base.res.parts.filter(p => p.overlay && p.host === host)) rest = rest.subtract(CSG.fromGeometry(overlay.geometry));
        split = rest.toGeometry();
      }
      return { geometry, split, inks, report };
    })());
    return remember(faces, faceKey, done, 24);
  }

  // Devuelven lo mismo que EnclosureBuilder.buildAllParts y dejan los informes en los mismos globales.
  function prepare(engine, state) {
    const t0 = performance.now(), key = baseKey(state);
    const base = buildBase(engine, state, key);
    // El constructor completa valores por defecto y resuelve posiciones: se conservan al reutilizar.
    const fill = (target, source) => { for (const [k, v] of Object.entries(source)) { if (target[k] === undefined) target[k] = structuredClone(v); else if (v && typeof v === 'object' && target[k] && typeof target[k] === 'object') fill(target[k], v); } };
    fill(state, base.state);
    if (base.state.squareClosure) state.squareClosure = structuredClone(base.state.squareClosure);
    return { t0, key, base };
  }
  // Antes de cada paso (textos y caras) cede el turno: si llegó una edición posterior, abandona y libera.
  async function build(engine, state, obsolete = () => false) {
    const work = assemble(engine, state, prepare(engine, state));
    try {
      for (;;) {
        await new Promise(resolve => setTimeout(resolve, 0));
        if (obsolete()) return null;
        const step = work.next();
        if (step.done) return step.value;
      }
    } finally { work.return(); }
  }
  function buildSync(engine, state) {
    const work = assemble(engine, state, prepare(engine, state));
    let step;
    do step = work.next(); while (!step.done);
    return step.value;
  }
  function* assemble(engine, state, { t0, key, base }) {
    const results = {};
    for (const face of ['front', 'back']) {
      results[face] = yield* buildFace(engine, state, base, key, face);
      if (results[face]) yield;
    }
    const parts = base.res.parts.map(p => ({ ...p }));
    const preview = root.__labelPreview = { faceZ: base.faceZ, center: base.center, bases: {} };
    const inks = [], report = [];
    for (const [face, done] of Object.entries(results)) {
      if (!done) continue;
      const part = parts.find(p => p.id === HOSTS[face]);
      preview.bases[part.id] = part.splitGeometry || part.geometry;
      part.geometry = done.geometry;
      if (done.split) part.splitGeometry = done.split;
      inks.push(...done.inks.map(i => ({ ...i })));
      report.push(...done.report.map(r => ({ ...r })));
    }
    // En el orden de los textos del proyecto, con el color actual de cada uno.
    const order = new Map((state.labels?.items || []).map((l, i) => [l.id, i]));
    report.sort((a, b) => order.get(a.id) - order.get(b.id));
    for (const list of [report, inks]) for (const entry of list) {
      const item = state.labels.items.find(l => l.id === entry.id);
      if (!item) continue;
      const color = root.TextLabels.normalize(item).inkColor;
      if ('color' in entry) entry.color = color; else entry.inkColor = color;
    }
    report.forEach(root.TextLabels.refreshAnalysis);
    root.__labelReport = report;
    root.__labelInks = inks;
    const overlays = parts.filter(p => p.overlay);
    for (const overlay of overlays) parts.splice(parts.indexOf(overlay), 1);
    root.TextLabels.regroupInks(engine.THREE, parts, inks);
    parts.push(...overlays);
    return { ...base.res, parts, buildTimeMs: Math.round(performance.now() - t0) };
  }

  root.BuildPipeline = { build, buildSync, stats: () => ({ ...stats }) };
})(typeof window !== 'undefined' ? window : globalThis);
