import { createGeometryEngine } from './GeometryEngine.mjs';
import { villaShapes, displayMeshes, prismEdges } from './EngineShared.mjs';

// Worker persistente y ligero: nunca se termina ni ejecuta booleanas 3D.
let enginePromise = null;
const getEngine = () => (enginePromise ??= createGeometryEngine());

self.addEventListener('message', async ({ data }) => {
  if (data?.type === 'init') { getEngine().catch(() => {}); return; }
  if (data?.type !== 'preview') return;
  const { requestId, input, meshes } = data;
  const started = performance.now();
  try {
    const engine = await getEngine();
    const result = engine.preview(input, input.templateId === 'villa' ? villaShapes(input) : null, meshes);
    const edges = result.positions && Object.fromEntries(Object.entries(result.groups).map(([id, polygons]) =>
      [id, id === 'base' ? prismEdges(polygons, 0, input.thickness) : prismEdges(polygons, input.thickness, result.heightMm)]));
    const display = result.positions ? displayMeshes(result.positions, edges) : null;
    self.postMessage({ type: 'preview', requestId, groups: result.groups, bounds: result.bounds, heightMm: result.heightMm, textEffectiveSizeMm: result.textEffectiveSizeMm, meshes: display?.meshes ?? null, timeMs: performance.now() - started }, display?.transfer ?? []);
  } catch (error) {
    self.postMessage({ type: 'preview-error', requestId, message: error?.message || String(error), timeMs: performance.now() - started });
  }
});
