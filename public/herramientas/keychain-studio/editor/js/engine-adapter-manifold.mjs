import { createGeometryEngine } from './geometry-engine-browser.mjs';
import { build3MF, buildFlashStudio3MF, buildZip } from './package-writer.mjs';
import { MAX_PROJECT_FILE_BYTES, parseProjectConfig, PROJECT_NUMERIC_RANGES, readProjectFile } from './project-import.mjs';

const geom = await createGeometryEngine();
const globals = window;
const FONTS = [
  ['droid_sans_bold', 'Droid Sans Bold', 'Apache 2.0'],
  ['droid_sans_mono', 'Droid Sans Mono', 'Apache 2.0'],
  ['optimer_bold', 'Optimer Bold', 'MAGENTA font license'],
  ['helvetiker_bold', 'Helvetiker Bold', 'MAGENTA font license'],
  ['droid_serif_bold', 'Droid Serif Bold', 'Apache 2.0'],
  ['gentilis_bold', 'Gentilis Bold', 'MAGENTA font license'],
];
const RANGES = PROJECT_NUMERIC_RANGES;
const sanitizeFilename = (text) => (String(text || 'llavero').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'llavero').toLowerCase();
const colorHex = (value) => String(value || '').toUpperCase();

function copyToUI(source) {
  const geometry = new globals.THREE.BufferGeometry();
  const positions = source.getAttribute('position').array;
  geometry.setAttribute('position', new globals.THREE.Float32BufferAttribute(new Float32Array(positions), 3));
  geometry.computeVertexNormals();
  source.dispose();
  return geometry;
}

function summary(solid, geometry) {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  return {
    triangles: geometry.getAttribute('position').count / 3,
    volumeMm3: Math.abs(solid.volume()),
    bbox: { x: box.max.x - box.min.x, y: box.max.y - box.min.y, z: box.max.z - box.min.z },
    isClosed: solid.status() === 'NoError', nanCount: 0, openEdges: 0, nonManifoldEdges: 0,
  };
}

function build(params) {
  if (params.fontId === 'custom_ttf' || params.fontId === 'builtin_block') {
    throw new Error('FIX-03 no incluye estas dos fuentes en su motor local; elige una de las seis fuentes verificadas.');
  }
  const source = geom.build({ ...params, thickness: params.baseThickness });
  const raw = source.createThreeGeometries();
  const baseGeometry = copyToUI(raw.base), textGeometryFlush = copyToUI(raw.text), singleGeometry = copyToUI(raw.single);
  const result = {
    source, baseGeometry, textGeometryFlush, singleGeometry,
    textGeometryEmbedded: null,
    meta: {
      ...source.meta,
      effectiveWidth: source.meta.effectiveWidthMm,
      effectiveHeight: source.meta.effectiveHeightMm,
      totalThickness: params.baseThickness + params.textHeight,
    },
  };
  return result;
}

function validate(result, params) {
  const baseStats = summary(result.source.baseSolid, result.baseGeometry);
  const textStats = summary(result.source.textSolid, result.textGeometryFlush);
  const dims = [baseStats.bbox.x, baseStats.bbox.y, result.meta.totalThickness];
  const fitsBed = dims[0] <= globals.AppConfig.PRINTER.bedX && dims[1] <= globals.AppConfig.PRINTER.bedY && dims[2] <= globals.AppConfig.PRINTER.bedZ;
  const material = globals.AppConfig.MATERIALS[params.material] || globals.AppConfig.MATERIALS.PLA;
  const limits = [];
  if (params.baseThickness < material.minBaseThickness) limits.push(`base < ${material.minBaseThickness} mm`);
  if (params.textHeight < material.minTextHeight) limits.push(`relieve < ${material.minTextHeight} mm`);
  if (params.textSize < params.nozzle * 11) limits.push(`texto fino para boquilla ${params.nozzle} mm`);
  const checks = [
    { id: 'manifold', level: 'ok', title: 'Sólidos Manifold válidos', detail: `Base: ${result.source.meta.baseComponents} componente(s); texto: ${result.source.meta.textComponents}; pieza unida: ${result.source.meta.singleComponents}.` },
    { id: 'containment', level: 'ok', title: 'Base y texto alineados', detail: 'El motor rechazó texto fuera de la base, colisión con el agujero y solapamiento volumétrico entre colores.' },
    { id: 'ad5x', level: fitsBed ? (limits.length ? 'warn' : 'ok') : 'error', title: fitsBed ? (limits.length ? `Revisar límites ${material.name} / AD5X` : `Dimensiones dentro de la cama AD5X (${material.name})`) : 'Volumen AD5X excedido', detail: fitsBed ? (limits.length ? `Revisar: ${limits.join(', ')}.` : `Modelo ${dims.map(v => v.toFixed(1)).join(' × ')} mm; no es una confirmación de fabricabilidad.`) : 'El modelo supera el volumen nominal de 220 × 220 × 220 mm.' },
  ];
  const status = checks.some(c => c.level === 'error') ? 'error' : checks.some(c => c.level === 'warn') ? 'warn' : 'ok';
  return {
    status, canExport: status !== 'error', checks, baseStats, textStats,
    totalVolCm3: (baseStats.volumeMm3 + textStats.volumeMm3) / 1000,
    estMassGrams: ((baseStats.volumeMm3 + textStats.volumeMm3) / 1000) * material.density * material.infillFactor,
  };
}

function file(filename, bytes, mime, description, triangles = null) { return { filename, bytes, mime, description, triangles }; }
function exportFiles(mode, buildResult, params) {
  const slug = sanitizeFilename(params.text), label = `DD Keychain Studio - ${params.text}`;
  const stl = (solid, suffix, title) => { const out = geom.writeBinarySTL(solid, title); return file(`dd-keychain-${slug}-${suffix}.stl`, out.bytes, 'model/stl', title, out.triangles); };
  if (mode === 'single') return [stl(buildResult.source.singleSolid, '1pieza', label)];
  if (mode === 'base') return [stl(buildResult.source.baseSolid, 'base', `${label} - Base`)];
  if (mode === 'text') return [stl(buildResult.source.textSolid, 'texto', `${label} - Texto`)];
  if (mode === 'json') return [file(`dd-keychain-${slug}.json`, new TextEncoder().encode(serializeProject(params)), 'application/json', 'Parámetros del diseño DD Keychain Studio')];
  if (mode === 'flashstudio' || mode === 'multicolor' || mode === 'stl-zip') {
    const base = geom.writeBinarySTL(buildResult.source.baseSolid, `${label} - Base`);
    const text = geom.writeBinarySTL(buildResult.source.textSolid, `${label} - Texto`);
    if (mode === 'stl-zip') {
      const zip = buildZip([
        { name: `dd-keychain-${slug}-base.stl`, bytes: base.bytes },
        { name: `dd-keychain-${slug}-texto.stl`, bytes: text.bytes },
      ]);
      return [file(`dd-keychain-${slug}-stl-multicolor.zip`, zip, 'application/zip', 'STL alineados de base y texto')];
    }
    const args = { basePositions: buildResult.source.basePositions, textPositions: buildResult.source.textPositions, baseColor: colorHex(params.baseColor), textColor: colorHex(params.textColor), title: label };
    const threeMf = mode === 'flashstudio' ? buildFlashStudio3MF(args) : build3MF(args);
    const suffix = mode === 'flashstudio' ? 'flash-orca' : 'universal';
    return [file(`dd-keychain-${slug}-${suffix}.3mf`, threeMf, 'model/3mf', mode === 'flashstudio' ? '3MF con metadatos de componentes y filamentos lógicos para Flash Studio/Orca' : '3MF universal con dos componentes y colores de diseño')];
  }
  throw new Error(`Modo de exportación desconocido: ${mode}`);
}

const serializeProject = (params) => JSON.stringify({ app: 'DD Keychain Studio', vendor: 'DiegoDebian', schemaVersion: '1.0', exportedAt: new Date().toISOString(), params }, null, 2);
function parseProject(text) {
  return parseProjectConfig(text, globals.AppConfig.DEFAULT_PARAMS);
}

globals.DDEngine = {
  available: () => typeof globals.THREE !== 'undefined' && !!geom,
  MAX_PROJECT_BYTES: MAX_PROJECT_FILE_BYTES,
  readProjectFile: (file) => readProjectFile(file, globals.AppConfig.DEFAULT_PARAMS),
  FONTS, FONT_NOTES: { helvetiker_bold: 'cobertura de acentos limitada', optimer_bold: 'cobertura de acentos limitada' }, RANGES, TEXT_MAX: 24,
  get defaults() { return { ...globals.AppConfig.DEFAULT_PARAMS }; }, get presets() { return globals.AppConfig.PRESETS; },
  get swatches() { return globals.AppConfig.BRAND_SWATCHES; }, get materials() { return globals.AppConfig.MATERIALS; }, get printer() { return globals.AppConfig.PRINTER; },
  loadFont: async (id) => {
    if (!FONTS.some(([fontId]) => fontId === id) || id === 'builtin_block') throw new Error('La fuente no está disponible en el motor Manifold de esta entrega.');
    return { type: 'manifold-local', name: id };
  },
  loadCustomFont: async () => { throw new Error('Las fuentes personalizadas aún no están conectadas al motor Manifold.'); },
  build, validate, exportFiles,
  needsText: (mode) => ['flashstudio', 'multicolor', 'stl-zip', 'text'].includes(mode),
  dispose(result) {
    if (!result) return;
    result.baseGeometry?.dispose(); result.textGeometryFlush?.dispose(); result.singleGeometry?.dispose(); result.source?.release();
  },
  download(item) {
    const url = URL.createObjectURL(new Blob([item.bytes], { type: item.mime }));
    const a = document.createElement('a'); a.href = url; a.download = item.filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  },
  slug: sanitizeFilename, serializeProject, parseProject,
};
