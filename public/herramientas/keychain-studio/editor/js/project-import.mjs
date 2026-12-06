export const MAX_PROJECT_FILE_BYTES = 64 * 1024;

export const PROJECT_NUMERIC_RANGES = Object.freeze({
  textSize: [4, 24, 0.5], textHeight: [0.4, 5, 0.2], letterSpacing: [-0.5, 4, 0.1],
  textOffsetX: [-15, 15, 0.5], textOffsetY: [-10, 10, 0.5], width: [24, 160, 1], height: [14, 70, 1],
  baseThickness: [1.2, 8, 0.2], cornerRadius: [0, 20, 0.5], marginX: [2, 16, 0.5], marginY: [2, 14, 0.5],
  holeDiameter: [2.5, 10, 0.2], holeEdgeMargin: [1.2, 10, 0.2], holeOffsetX: [-8, 8, 0.5], holeOffsetY: [-8, 8, 0.5],
});

export const PROJECT_IMPORT_ENUMS = Object.freeze({
  fontIds: Object.freeze(['droid_sans_bold', 'droid_sans_mono', 'optimer_bold', 'helvetiker_bold', 'droid_serif_bold', 'gentilis_bold']),
  shapes: Object.freeze(['rounded', 'rectangular', 'oval', 'tag']),
  holePositions: Object.freeze(['left', 'right', 'top', 'none']),
  materials: Object.freeze(['PLA', 'PETG']),
  nozzles: Object.freeze([0.25, 0.4, 0.6]),
});

export class ProjectImportError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ProjectImportError';
    this.code = 'DDKS_PROJECT_IMPORT';
  }
}

const fail = (message) => { throw new ProjectImportError(message); };

export function assertProjectFileSize(size) {
  if (!Number.isSafeInteger(size) || size < 0) fail('No se pudo comprobar el tamaño del archivo.');
  if (size > MAX_PROJECT_FILE_BYTES) fail('El archivo supera el máximo permitido de 64 KiB.');
}

export function parseProjectConfig(text, defaults) {
  if (typeof text !== 'string') fail('El contenido del archivo no es válido.');
  assertProjectFileSize(new TextEncoder().encode(text).byteLength);

  let project;
  try {
    project = JSON.parse(text);
  } catch {
    fail('El archivo no contiene JSON válido.');
  }

  if (!isPlainObject(project)) fail('El archivo no tiene la estructura de un proyecto Keychain Studio.');
  const rootKeys = Object.keys(project);
  const allowedRootKeys = new Set(['app', 'vendor', 'schemaVersion', 'exportedAt', 'params']);
  if (rootKeys.some((key) => !allowedRootKeys.has(key) || isDangerousKey(key))) {
    fail('El archivo contiene propiedades no reconocidas.');
  }
  if (project.app !== 'DD Keychain Studio' || project.vendor !== 'DiegoDebian' || project.schemaVersion !== '1.0') {
    fail('La versión del archivo no es compatible. Abre y vuelve a guardar el diseño en Keychain Studio.');
  }
  if ('exportedAt' in project && (typeof project.exportedAt !== 'string' || !Number.isFinite(Date.parse(project.exportedAt)))) {
    fail('La fecha del archivo no es válida.');
  }

  const loaded = project.params;
  if (!isPlainObject(loaded)) fail('El archivo está incompleto: faltan los parámetros del diseño.');
  const keys = Object.keys(loaded);
  const expectedKeys = Object.keys(defaults);
  if (keys.some((key) => isDangerousKey(key) || !Object.prototype.hasOwnProperty.call(defaults, key))) {
    fail('El archivo contiene propiedades no reconocidas.');
  }
  if (expectedKeys.some((key) => !Object.prototype.hasOwnProperty.call(loaded, key))) {
    fail('El archivo está incompleto: vuelve a guardarlo desde Keychain Studio.');
  }

  const params = { ...defaults };
  for (const key of expectedKeys) {
    const value = loaded[key];
    if (!isValidValue(key, value, defaults[key])) {
      fail('El archivo contiene una opción inválida o una medida fuera de rango.');
    }
    params[key] = value;
  }
  return { params, rejected: [] };
}

export async function readProjectFile(file, defaults) {
  assertProjectFileSize(file?.size);
  let text;
  try {
    text = await file.text();
  } catch {
    fail('No se pudo leer el archivo. El diseño actual se conserva.');
  }
  return parseProjectConfig(text, defaults);
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.getPrototypeOf(value) === Object.prototype;
}

function isDangerousKey(key) {
  return key === '__proto__' || key === 'prototype' || key === 'constructor';
}

function isValidValue(key, value, defaultValue) {
  if (key === 'text') return typeof value === 'string' && value.length <= 24 && !/[\u0000-\u001f\u007f]/.test(value);
  if (key === 'fontId') return PROJECT_IMPORT_ENUMS.fontIds.includes(value);
  if (key === 'shape') return PROJECT_IMPORT_ENUMS.shapes.includes(value);
  if (key === 'holePosition') return PROJECT_IMPORT_ENUMS.holePositions.includes(value);
  if (key === 'material') return PROJECT_IMPORT_ENUMS.materials.includes(value);
  if (key === 'nozzle') return typeof value === 'number' && PROJECT_IMPORT_ENUMS.nozzles.includes(value);
  if (key === 'baseColor' || key === 'textColor') return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value);
  if (typeof defaultValue === 'boolean') return typeof value === 'boolean';
  if (typeof defaultValue === 'number') {
    const range = PROJECT_NUMERIC_RANGES[key];
    return typeof value === 'number' && Number.isFinite(value) && !!range && value >= range[0] && value <= range[1];
  }
  return false;
}
