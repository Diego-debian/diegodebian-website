const encoder = new TextEncoder();

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function zipStore(entries) {
  const localParts = [], centralParts = [];
  let offset = 0;
  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const data = typeof entry.data === 'string' ? encoder.encode(entry.data) : new Uint8Array(entry.data);
    const crc = crc32(data);
    const local = new Uint8Array(30 + name.length + data.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true); lv.setUint32(14, crc, true); lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true); lv.setUint16(26, name.length, true);
    local.set(name, 30); local.set(data, 30 + name.length);
    localParts.push(local);

    const central = new Uint8Array(46 + name.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true); cv.setUint16(10, 0, true); cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true); cv.setUint32(42, offset, true); central.set(name, 46);
    centralParts.push(central);
    offset += local.length;
  }
  const centralOffset = offset;
  for (const part of centralParts) offset += part.length;
  const centralSize = offset - centralOffset;
  const end = new Uint8Array(22), ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, entries.length, true); ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true); ev.setUint32(16, centralOffset, true);
  return concat([...localParts, ...centralParts, end]);
}

function concat(parts) {
  const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) { result.set(part, offset); offset += part.length; }
  return result;
}

const xml = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
const number = (value) => {
  if (!Number.isFinite(value)) throw new TypeError('3MF no admite coordenadas no finitas.');
  return Object.is(value, -0) ? '0' : String(value);
};

function objectMesh(id, name, positions, colorIndex) {
  if (!positions || positions.length === 0 || positions.length % 9 !== 0) throw new Error(`Malla inválida para ${name}.`);
  const vertices = [], triangles = [], indices = new Map();
  const vertexIndex = (offset) => {
    const point = [number(positions[offset]), number(positions[offset + 1]), number(positions[offset + 2])];
    const key = point.join(',');
    if (indices.has(key)) return indices.get(key);
    const index = vertices.length; indices.set(key, index);
    vertices.push(`<vertex x="${point[0]}" y="${point[1]}" z="${point[2]}"/>`);
    return index;
  };
  for (let i = 0; i < positions.length; i += 9) {
    const [v1, v2, v3] = [vertexIndex(i), vertexIndex(i + 3), vertexIndex(i + 6)];
    if (v1 === v2 || v2 === v3 || v1 === v3) throw new Error(`Triángulo degenerado en ${name}.`);
    triangles.push(`<triangle v1="${v1}" v2="${v2}" v3="${v3}"/>`);
  }
  return `<object id="${id}" type="model" name="${xml(name)}" pid="4" pindex="${colorIndex}"><mesh><vertices>${vertices.join('')}</vertices><triangles>${triangles.join('')}</triangles></mesh></object>`;
}

function modelXml({ basePositions, textPositions, baseColor, textColor, title, compatibility = false }) {
  const color = (value) => {
    if (!/^#[0-9a-f]{6}$/i.test(value)) throw new TypeError('Color sRGB inválido.');
    return `${value.slice(1).toUpperCase()}FF`;
  };
  // 3MF coordinates use the build-volume origin. The geometry engine centers meshes
  // around XY=0, so the Flash/Orca project form must shift the complete assembly by its
  // shared bounds. The universal export keeps its previous build placement unchanged.
  const minimum = [Infinity, Infinity, Infinity];
  for (const positions of [basePositions, textPositions]) {
    for (let i = 0; i < positions.length; i += 3) {
      for (let axis = 0; axis < 3; axis++) minimum[axis] = Math.min(minimum[axis], positions[i + axis]);
    }
  }
  const buildTransform = compatibility
    ? `1 0 0 0 1 0 0 0 1 ${number(-minimum[0])} ${number(-minimum[1])} ${number(-minimum[2])}`
    : '1 0 0 0 1 0 0 0 1 0 0 0';
  const model = `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<model unit="millimeter" xml:lang="es" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"${compatibility ? ' xmlns:BambuStudio="http://schemas.bambulab.com/package/2021"' : ''}>` +
    `<metadata name="Title">${xml(title)}</metadata>` +
    (compatibility ? `<metadata name="Application">DD Keychain Studio (DiegoDebian)</metadata><metadata name="BambuStudio:3mfVersion">1</metadata>` : '') +
    `<resources>` +
    `<basematerials id="4"><base name="Base" displaycolor="#${color(baseColor)}"/><base name="Texto" displaycolor="#${color(textColor)}"/></basematerials>` +
    objectMesh(1, 'Base', basePositions, 0) + objectMesh(2, 'Texto', textPositions, 1) +
    `<object id="3" type="model" name="DD Keychain Studio"><components><component objectid="1" transform="1 0 0 0 1 0 0 0 1 0 0 0"/><component objectid="2" transform="1 0 0 0 1 0 0 0 1 0 0 0"/></components></object>` +
    `</resources><build><item objectid="3" transform="${buildTransform}"/></build></model>`;
  return model;
}

function package3MF(model, extraEntries = []) {
  const hasProjectSettings = extraEntries.some((entry) => entry.name === 'Metadata/project_settings.config');
  const configTypes = extraEntries.length
    ? `<Default Extension="config" ContentType="application/xml"/>${hasProjectSettings ? '<Override PartName="/Metadata/project_settings.config" ContentType="application/json"/>' : ''}`
    : '';
  const contentTypes = `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>${configTypes}</Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`;
  return zipStore([
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rels },
    { name: '3D/3dmodel.model', data: model },
    ...extraEntries,
  ]);
}

export function build3MF(options) {
  return package3MF(modelXml(options));
}

/**
 * Bambu/Orca-flavour project metadata for slicers that consume model_settings.config.
 * The producer remains truthfully identified as DD Keychain Studio. BambuStudio:3mfVersion
 * identifies the compatible project-format revision, not the application that authored it.
 */
export function buildFlashStudio3MF({ basePositions, textPositions, baseColor, textColor, title }) {
  const color = (value) => {
    if (!/^#[0-9a-f]{6}$/i.test(value)) throw new TypeError('Color sRGB inválido.');
    return value.toUpperCase();
  };
  const colors = [color(baseColor), color(textColor)];
  const filamentColors = [...new Set(colors)];
  const slotFor = (value) => filamentColors.indexOf(value) + 1;
  const modelSettings = modelSettingsXml({ title, baseColor, textColor }, filamentColors);
  // Keep this a neutral model package. project_settings.config makes Orca-family slicers
  // enter project/profile loading and fill missing machine/process values from defaults.
  // Per-part extruder slots remain in model_settings; visual colors remain in Core 3MF.
  const model = modelXml({ basePositions, textPositions, baseColor, textColor, title, compatibility: true });
  return package3MF(model, [
    { name: 'Metadata/model_settings.config', data: modelSettings },
  ]);
}

function modelSettingsXml({ title, baseColor, textColor }, filamentColors) {
  const color = (value) => {
    if (!/^#[0-9a-f]{6}$/i.test(value)) throw new TypeError('Color sRGB inválido.');
    return value.toUpperCase();
  };
  const slotFor = (value) => filamentColors.indexOf(color(value)) + 1;
  const label = xml(title);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<config><object id="3"><metadata key="name" value="${label}"/><metadata key="extruder" value="${slotFor(baseColor)}"/><part id="1" subtype="normal_part"><metadata key="name" value="Base"/><metadata key="extruder" value="${slotFor(baseColor)}"/></part><part id="2" subtype="normal_part"><metadata key="name" value="Texto"/><metadata key="extruder" value="${slotFor(textColor)}"/></part></object></config>`;
}

/** Experimental controls used by FIX-04 to isolate slicer project/profile behavior. */
export function buildFlashStudio3MFVariant(options, variant = 'model-settings-only') {
  if (variant === 'model-settings-only') return buildFlashStudio3MF(options);
  if (variant === 'core-only') return build3MF(options);
  if (variant === 'fix03-project-metadata') {
    const { baseColor, textColor, title } = options;
    const color = (value) => {
      if (!/^#[0-9a-f]{6}$/i.test(value)) throw new TypeError('Color sRGB inválido.');
      return value.toUpperCase();
    };
    const uniqueColors = [...new Set([color(baseColor), color(textColor)])];
    const settings = JSON.stringify({
      name: 'project_settings', filament_colour: uniqueColors, filament_multi_colour: uniqueColors,
    });
    const model = modelXml({ ...options, compatibility: true });
    return package3MF(model, [
      { name: 'Metadata/model_settings.config', data: modelSettingsXml(options, uniqueColors) },
      { name: 'Metadata/project_settings.config', data: settings },
      { name: 'Metadata/slice_info.config', data: '<config><header><header_item key="X-BBL-Client-Type" value="slicer"/><header_item key="X-BBL-Client-Version" value=""/></header></config>' },
    ]);
  }
  throw new RangeError(`Variante 3MF experimental desconocida: ${variant}`);
}

export function buildZip(files) {
  return zipStore(files.map(({ name, bytes }) => ({ name, data: bytes })));
}
