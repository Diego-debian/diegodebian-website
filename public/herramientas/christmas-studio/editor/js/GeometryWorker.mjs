import { createGeometryEngine } from './GeometryEngine.mjs';
import { validateBuild } from './MeshValidator.mjs';
import { createExports, createExportsWithThumbnail } from './ExportManager.mjs';
import { villaShapes, displayMeshes } from './EngineShared.mjs';

let enginePromise = null;
let buildResult = null;
let buildId = 0;

function getEngine() {
  if (!enginePromise) enginePromise = createGeometryEngine();
  return enginePromise;
}

function releaseBuild() {
  buildResult?.release();
  buildResult = null;
  buildId = 0;
}

function exportPartsForThumbnail(result, input) {
  const labels = { base: 'Base', text: 'Texto', deco1: 'Decoración 1', deco2: 'Decoración 2' };
  return ['base', 'text', 'deco1', 'deco2'].filter(id => result.solids[id]).map(id => ({
    id, name: labels[id], color: input.colors[id], positions: result.positions[id].slice(),
  }));
}

function finishExport(request, pngBytes = null, thumbnailError = null) {
  const { requestId, exportId, kind, input } = request;
  if (!buildResult || buildId !== requestId) {
    self.postMessage({ type: 'export-error', requestId, exportId, message: 'La geometría vigente no está disponible en el motor.' });
    return;
  }
  try {
    let exports, exportMetrics = {};
    if (pngBytes && (kind === 'neutral3MF' || kind === 'universal3MF')) {
      try {
        const generated = createExportsWithThumbnail(buildResult, input, pngBytes);
        exports = generated.files;
        exportMetrics = { packageTimeMs: generated.packageTimeMs, thumbnailBytes: generated.thumbnailBytes };
      } catch (thumbnailPackageError) {
        exports = createExports(buildResult, input);
        thumbnailError = thumbnailPackageError?.message || String(thumbnailPackageError);
        exportMetrics.thumbnailFallback = true;
      }
    } else {
      exports = createExports(buildResult, input);
      if (kind === 'neutral3MF' || kind === 'universal3MF') exportMetrics.thumbnailFallback = true;
    }
    if (thumbnailError) exportMetrics.thumbnailTimeMs = Number.isFinite(request.thumbnailTimeMs) ? request.thumbnailTimeMs : null;
    const item = exports[kind];
    if (!item?.bytes) throw new Error('El formato solicitado no está disponible.');
    const bytes = item.bytes.slice();
    exportMetrics.fileBytes = bytes.byteLength;
    self.postMessage({ type: 'exported', requestId, exportId, filename: item.filename, mime: item.mime, bytes, exportMetrics, thumbnailWarning: thumbnailError ? 'No se pudo crear la miniatura; se descargó el modelo validado sin imagen.' : null }, [bytes.buffer]);
  } catch (error) {
    self.postMessage({ type: 'export-error', requestId, exportId, message: error?.message || String(error) });
  }
}

self.addEventListener('message', async ({ data }) => {
  if (!data || typeof data.type !== 'string') return;

  if (data.type === 'init') {
    const started = performance.now();
    try {
      await getEngine();
      self.postMessage({ type: 'ready', initTimeMs: performance.now() - started });
    } catch (error) {
      self.postMessage({ type: 'worker-error', message: error?.message || String(error) });
    }
    return;
  }

  if (data.type === 'release') {
    releaseBuild();
    return;
  }

  if (data.type === 'thumbnail-result') {
    if (data.requestId !== buildId) {
      self.postMessage({ type: 'export-error', requestId: data.requestId, exportId: data.exportId, message: 'La geometría cambió durante la exportación.' });
      return;
    }
    finishExport(data, data.pngBytes ? new Uint8Array(data.pngBytes) : null, data.thumbnailError || null);
    return;
  }

  if (data.type === 'build') {
    const { requestId, input } = data;
    const started = performance.now();
    let result = null;
    releaseBuild();
    try {
      const engine = await getEngine();
      if (requestId !== data.requestId) return;
      result = input.templateId === 'villa'
        ? engine.buildParametric(input, villaShapes(input))
        : engine.build(input);
      const validation = validateBuild(result, input, { topology: true });
      if (validation.status !== 'PASS') {
        throw new Error(validation.checks.filter(item => item.status === 'FAIL').map(item => item.name + (item.detail ? `: ${item.detail}` : '')).join('; ') || 'La geometría no superó la validación.');
      }

      buildResult = result;
      buildId = requestId;
      const { meshes, transfer } = displayMeshes(result.positions);
      self.postMessage({ type: 'built', requestId, input, meta: result.meta, meshes, buildTimeMs: performance.now() - started }, transfer);
    } catch (error) {
      result?.release();
      self.postMessage({ type: 'build-error', requestId, message: error?.message || String(error), buildTimeMs: performance.now() - started });
    }
    return;
  }

  if (data.type === 'export') {
    const { requestId, exportId, kind, input } = data;
    if (!buildResult || buildId !== requestId) {
      self.postMessage({ type: 'export-error', requestId, exportId, message: 'La geometría vigente no está disponible en el motor.' });
      return;
    }
    if (kind === 'neutral3MF' || kind === 'universal3MF') {
      try {
        const parts = exportPartsForThumbnail(buildResult, input);
        const transfer = parts.map(part => part.positions.buffer);
        self.postMessage({ type: 'thumbnail-request', requestId, exportId, kind, input, parts, boundsMm: buildResult.meta.boundsMm }, transfer);
      } catch (error) {
        finishExport(data, null, error?.message || String(error));
      }
      return;
    }
    finishExport(data);
  }
});
