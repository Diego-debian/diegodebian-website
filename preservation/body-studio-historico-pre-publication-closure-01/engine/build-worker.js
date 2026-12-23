/* BODY-PERF-02 — Worker geométrico: Manifold, constructor, booleanas y validación.
 * No duplica fórmulas: ejecuta el bloque BUILD-CORE de index.html y los mismos módulos engine/. */
/* global BuildCodec */
'use strict';
self.window = self;

importScripts('../vendor/three.min.js', './geometry-engine.js', './universal-enclosure.js', './fastener-probetas.js', './closure01.js',
  './screwless-mounts.js', './keyring-anchors.js', './rebuild01-core.js', './mech02-led-and-clearance.js', './build-codec.js',
  '../vendor/droid-sans-bold.typeface.js', '../vendor/droid-fonts.typeface.js', './text-labels.js', './build-pipeline.js');

const engineName = new URL(self.location.href).searchParams.get('engine') === 'bsp' ? 'bsp' : 'manifold';
self.__BODY02B_OPTIONS = {
  name: engineName,
  loadWasm: async () => {
    const base = new URL('../vendor/manifold-3d-3.5.5/', self.location.href);
    const { default: Module } = await import(new URL('manifold.js', base).href);
    const wasm = await Module({ locateFile: () => new URL('manifold.wasm', base).href });
    wasm.setup();
    return wasm;
  }
};

const core = (async () => {
  const html = await (await fetch(new URL('../index.html', self.location.href), { cache: 'no-store' })).text();
  const begin = html.indexOf('/* @BUILD-CORE-BEGIN */'), end = html.indexOf('/* @BUILD-CORE-END */');
  if (begin < 0 || end < begin) throw new Error('No se encontraron los marcadores BUILD-CORE en index.html');
  (0, eval)(html.slice(begin, end) + '\nself.__core = { GeometryEngine, EnclosureBuilder, runEngineeringValidation };\n//# sourceURL=build-core.js');
  await self.__core.GeometryEngine.ready();
  // Las mallas reutilizadas no se vuelven a validar.
  const { validate } = self.__core.GeometryEngine, reports = new WeakMap();
  self.__core.GeometryEngine.validate = (geometry, name) => {
    let report = reports.get(geometry);
    if (!report) reports.set(geometry, report = validate(geometry, name));
    return { ...report, name };
  };
  return self.__core;
})();

core.then(
  () => self.postMessage({ type: 'ready' }),
  err => self.postMessage({ type: 'init-error', message: String(err && err.message || err) })
);

self.__deferLegibility = true;
let latest = 0;

// Tras entregar el sólido: avisos de legibilidad pendientes, cediendo el turno si llega otra edición.
async function analyzeLegibility(id, keys, CSG) {
  // Margen para encadenar ediciones sin que el análisis se interponga.
  await new Promise(resolve => setTimeout(resolve, 700));
  for (const key of keys) {
    try {
      let result;
      do {
        await new Promise(resolve => setTimeout(resolve, 0));
        if (latest !== id) return;
        result = self.TextLabels.stepAnalysis(CSG, key);
      } while (result === undefined);
      if (result) self.postMessage({ type: 'legibility', id, key, result });
    } catch (err) { console.error('Análisis de legibilidad:', err); }
  }
}

self.onmessage = async ({ data }) => {
  // Aviso de que hay una edición posterior: el cálculo en curso puede abandonarse entre etapas.
  if (data.obsolete) { latest = Math.max(latest, data.obsolete); return; }
  const { id, stateJSON, closureReport } = data;
  latest = id;
  try {
    const { GeometryEngine, EnclosureBuilder, runEngineeringValidation } = await core;
    const state = JSON.parse(stateJSON);
    // El constructor consulta el informe de la geometría anterior (paredes curvas), igual que en el hilo principal.
    self.__closure01Report = closureReport;
    self.__screwlessReport = [];
    self.__mech02Last = null;
    self.__labelReport = [];
    self.__keyringReports = [];

    self.__labelInks = [];
    self.__labelPreview = null;
    self.__lastMagnetReport = null;
    const t0 = performance.now();
    const res = await self.BuildPipeline.build({ GeometryEngine, EnclosureBuilder, THREE: self.THREE }, state, () => latest > id);
    if (!res) { self.postMessage({ type: 'cancelled', id }); return; }
    for (const part of res.parts) part.geometry.userData.reusable = true;
    const t1 = performance.now();
    const validation = runEngineeringValidation(state, res.parts, res.env);
    const t2 = performance.now();
    const transfer = [];
    const payload = BuildCodec.encode({
      res, validation,
      globals: { __labelInks: self.__labelInks, __labelPreview: self.__labelPreview, __closure01Report: self.__closure01Report, __screwlessReport: self.__screwlessReport, __mech02Last: self.__mech02Last, __labelReport: self.__labelReport, __keyringReports: self.__keyringReports, __lastMagnetReport: self.__lastMagnetReport },
      normalizedState: state
    }, transfer);
    self.postMessage({ type: 'result', id, payload, workerMs: performance.now() - t0, timings: { buildMs: t1 - t0, validationMs: t2 - t1, encodeMs: performance.now() - t2 }, engine: GeometryEngine.stats() }, transfer);
    analyzeLegibility(id, new Set((self.__labelReport || []).map(r => r.analysisKey).filter(Boolean)), GeometryEngine.CSG);
  } catch (err) {
    self.postMessage({ type: 'error', id, error: { name: err.name || 'Error', kind: err.kind || 'CONSTRUCTOR', message: String(err.message || err) } });
  }
};
