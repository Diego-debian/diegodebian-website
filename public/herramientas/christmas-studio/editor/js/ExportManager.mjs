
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

function objectMesh(id, name, positions, colorIndex, materialId) {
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
  return `<object id="${id}" type="model" name="${xml(name)}" pid="${materialId}" pindex="${colorIndex}"><mesh><vertices>${vertices.join('')}</vertices><triangles>${triangles.join('')}</triangles></mesh></object>`;
}

function modelXml({ parts, title, compatibility = false }) {
  if (!Array.isArray(parts) || !parts.length) throw new TypeError('El paquete requiere componentes con geometría.');
  const valid = parts.filter(part => part.positions?.length);
  if (!valid.length || valid.length > 4) throw new RangeError('El paquete admite de uno a cuatro componentes con geometría.');
  const color = value => {
    if (!/^#[0-9a-f]{6}$/i.test(value)) throw new TypeError('Color sRGB inválido.');
    return `${value.slice(1).toUpperCase()}FF`;
  };
  const uniqueColors=[...new Set(valid.map(part=>part.color.toUpperCase()))];
  const colorIndex=new Map(uniqueColors.map((value,index)=>[value,index]));
  const minimum=[Infinity,Infinity,Infinity];
  for(const part of valid) for(let i=0;i<part.positions.length;i+=3) for(let axis=0;axis<3;axis++) minimum[axis]=Math.min(minimum[axis],part.positions[i+axis]);
  const buildTransform=compatibility?`1 0 0 0 1 0 0 0 1 ${number(-minimum[0])} ${number(-minimum[1])} ${number(-minimum[2])}`:'1 0 0 0 1 0 0 0 1 0 0 0';
  const materials=uniqueColors.map((hex,index)=>`<base name="Material ${index+1}" displaycolor="#${color(hex)}"/>`).join('');
  const parentId=valid.length+1;
  const materialsId=parentId+1;
  const objects=valid.map((part,index)=>objectMesh(index+1,part.name,part.positions,colorIndex.get(part.color.toUpperCase()),materialsId)).join('');
  const components=valid.map((part,index)=>`<component objectid="${index+1}" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>`+
    `<model unit="millimeter" xml:lang="es" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"${compatibility?' xmlns:BambuStudio="http://schemas.bambulab.com/package/2021"':''}>`+
    `<metadata name="Title">${xml(title)}</metadata>`+
    (compatibility?`<metadata name="Application">DiegoDebian Christmas Studio</metadata><metadata name="BambuStudio:3mfVersion">1</metadata>`:'')+
    `<resources><basematerials id="${materialsId}">${materials}</basematerials>${objects}`+
    `<object id="${parentId}" type="model" name="Christmas Studio"><components>${components}</components></object>`+
    `</resources><build><item objectid="${parentId}" transform="${buildTransform}"/></build></model>`;
}

function package3MF(model, extraEntries = [], thumbnailPNG = null) {
  const hasProjectSettings = extraEntries.some((entry) => entry.name === 'Metadata/project_settings.config');
  const configTypes = extraEntries.length
    ? `<Default Extension="config" ContentType="application/xml"/>${hasProjectSettings ? '<Override PartName="/Metadata/project_settings.config" ContentType="application/json"/>' : ''}`
    : '';
  const pngType = thumbnailPNG ? '<Default Extension="png" ContentType="image/png"/>' : '';
  const contentTypes = `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>${configTypes}${pngType}</Types>`;
  const thumbnailRel = thumbnailPNG ? '<Relationship Target="/Metadata/thumbnail.png" Id="rel-thumbnail-1" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/thumbnail"/>' : '';
  const rels = `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>${thumbnailRel}</Relationships>`;
  return zipStore([
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rels },
    { name: '3D/3dmodel.model', data: model },
    ...(thumbnailPNG ? [{ name: 'Metadata/thumbnail.png', data: thumbnailPNG }] : []),
    ...extraEntries,
  ]);
}

export function build3MF(options) {
  return package3MF(modelXml(options), [], options.thumbnailPNG ?? null);
}

/**
 * Bambu/Orca-flavour project metadata for slicers that consume model_settings.config.
 * The producer remains truthfully identified as DD Keychain Studio. BambuStudio:3mfVersion
 * identifies the compatible project-format revision, not the application that authored it.
 */
export function buildFlashStudio3MF({ parts, title, thumbnailPNG = null }) {
  const color = (value) => {
    if (!/^#[0-9a-f]{6}$/i.test(value)) throw new TypeError('Color sRGB inválido.');
    return value.toUpperCase();
  };
  const colors = parts.filter(part=>part.positions?.length).map(part=>color(part.color));
  const filamentColors = [...new Set(colors)];
  const modelSettings = modelSettingsXml({ title, parts }, filamentColors);
  // Keep this a neutral model package. project_settings.config makes Orca-family slicers
  // enter project/profile loading and fill missing machine/process values from defaults.
  // Per-part extruder slots remain in model_settings; visual colors remain in Core 3MF.
  const model = modelXml({ parts, title, compatibility: true });
  return package3MF(model, [
    { name: 'Metadata/model_settings.config', data: modelSettings },
  ], thumbnailPNG);
}

function modelSettingsXml({ title, parts }, filamentColors) {
  const color = (value) => {
    if (!/^#[0-9a-f]{6}$/i.test(value)) throw new TypeError('Color sRGB inválido.');
    return value.toUpperCase();
  };
  const slotFor = (value) => filamentColors.indexOf(color(value)) + 1;
  const label = xml(title);
  const active=parts.filter(part=>part.positions?.length);
  const objectId=active.length+1;
  const defaultSlot=slotFor(active[0].color);
  const records=active.map((part,index)=>`<part id="${index+1}" subtype="normal_part"><metadata key="name" value="${xml(part.name)}"/><metadata key="extruder" value="${slotFor(part.color)}"/></part>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<config><object id="${objectId}"><metadata key="name" value="${label}"/><metadata key="extruder" value="${defaultSlot}"/>${records}</object></config>`;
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

export function buildProjectJSON(state) {
  const {custom,...config}=state;
  const payload=custom?{schema:'diegodebian-christmas-studio/v2',config,custom}:{schema:'diegodebian-christmas-studio/v1',config};
  const text=JSON.stringify(payload,null,2);
  if(new TextEncoder().encode(text).byteLength>65536) throw new RangeError('El proyecto JSON supera 64 KiB.');
  return text;
}

export function parseProjectJSON(text, validate) {
  if(typeof text!=='string'||new TextEncoder().encode(text).byteLength>65536) throw new RangeError('El archivo JSON supera 64 KiB.');
  const payload=JSON.parse(text);
  if(!payload||Object.getPrototypeOf(payload)!==Object.prototype||!['diegodebian-christmas-studio/v1','diegodebian-christmas-studio/v2'].includes(payload.schema)||Object.keys(payload).some(key=>!['schema','config','custom'].includes(key))||(payload.schema.endsWith('/v1')&&Object.hasOwn(payload,'custom'))||(payload.schema.endsWith('/v2')&&!Object.hasOwn(payload,'custom'))) throw new TypeError('Esquema JSON no permitido.');
  validate(payload.config);
  if(payload.custom){const c=payload.custom,keys=['frame','background','motifs','instances','symmetry','spacing','scale','border','holeX','holeY','nameOffset'];if(Object.getPrototypeOf(c)!==Object.prototype||Object.keys(c).some(k=>!keys.includes(k))||!['Circular','Hexagonal','Escudo','Ondulada','Estrella','Corazón'].includes(c.frame)||!['solid','cutout'].includes(c.background)||!Array.isArray(c.motifs)||!c.motifs.length||c.motifs.some(x=>!['Reno','Árbol','Copo de nieve','Estrella','Campana','Muñeco de nieve','Regalo','Huella de mascota'].includes(x))||typeof c.symmetry!=='boolean'||!Number.isFinite(c.spacing)||c.spacing<0||c.spacing>8||!Number.isFinite(c.scale)||c.scale<.6||c.scale>1.4||!Number.isFinite(c.border)||c.border<4||c.border>12||!Number.isFinite(c.holeX)||!Number.isFinite(c.holeY)||!Number.isFinite(c.nameOffset)||c.nameOffset< -8||c.nameOffset>8)throw new TypeError('Parámetros paramétricos JSON inválidos.');}
  if(payload.custom?.instances!==undefined){const allowed=['id','type','x','y','scale','rotation','flipX','flipY','group'],items=payload.custom.instances;if(!Array.isArray(items)||items.length>24||items.some(i=>!i||Object.getPrototypeOf(i)!==Object.prototype||Object.keys(i).some(k=>!allowed.includes(k))||allowed.some(k=>!Object.hasOwn(i,k))||typeof i.id!=='string'||i.id.length>64||!['Reno','Árbol','Copo de nieve','Estrella','Campana','Muñeco de nieve','Regalo','Huella de mascota'].includes(i.type)||![i.x,i.y,i.scale,i.rotation].every(Number.isFinite)||i.scale<.4||i.scale>2||typeof i.flipX!=='boolean'||typeof i.flipY!=='boolean'||!['deco1','deco2'].includes(i.group))||new Set(items.map(i=>i.id)).size!==items.length)throw new TypeError('Instancias de motivos JSON inválidas.');}  return structuredClone(payload.custom?{...payload.config,custom:payload.custom}:payload.config);
}

function exportParts(result, state) {
  const labels={base:'Base',text:'Texto',deco1:'Decoración 1',deco2:'Decoración 2'};
  return ['base','text','deco1','deco2'].filter(id=>result.solids[id]).map((id,index)=>({
    id, name:labels[id], objectId:index+1, positions:result.positions[id], color:state.colors[id],
  }));
}

function createExportsFromParts(result, state, parts, thumbnailPNG = null) {
  const slug=String(state.name||state.templateId).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,36).toLowerCase()||'navidad';
  const files=parts.map(part=>({name:`${part.id}.stl`,bytes:result.exportSTL(part.id)}));
  const filesWithManifest=[...files,{name:'materiales.json',bytes:new TextEncoder().encode(JSON.stringify({units:'mm',orientation:'Z-up',parts:parts.map(p=>({id:p.id,name:p.name,colorSrgb:p.color,slot:[...new Set(parts.map(q=>q.color.toUpperCase()))].indexOf(p.color.toUpperCase())+1}))},null,2))}];
  return Object.freeze({
    fileBase:slug,
    singleSTL:{filename:`christmas-${slug}.stl`,mime:'model/stl',bytes:result.exportSTL('single')},
    partsZip:{filename:`christmas-${slug}-componentes.zip`,mime:'application/zip',bytes:buildZip(files)},
    multicolorZip:{filename:`christmas-${slug}-multicolor.zip`,mime:'application/zip',bytes:buildZip(filesWithManifest)},
    universal3MF:{filename:`christmas-${slug}-universal.3mf`,mime:'model/3mf',bytes:build3MF({parts,thumbnailPNG,title:`Christmas Studio - ${state.name||state.templateId}`})},
    neutral3MF:{filename:`christmas-${slug}-flash-neutral.3mf`,mime:'model/3mf',bytes:buildFlashStudio3MF({parts,thumbnailPNG,title:`Christmas Studio - ${state.name||state.templateId}`})},
    json:{filename:`christmas-${slug}.json`,mime:'application/json',bytes:new TextEncoder().encode(buildProjectJSON(state))},
  });
}


export function createExports(result, state) {
  return createExportsFromParts(result, state, exportParts(result, state));
}

export function createExportsWithThumbnail(result, state, pngBytes) {
  const started = performance.now();
  const parts = exportParts(result, state);
  if (!(pngBytes instanceof Uint8Array) || pngBytes.length < 100) throw new TypeError('La miniatura PNG no es válida.');
  const packageStarted = performance.now();
  const files = createExportsFromParts(result, state, parts, pngBytes);
  return { files, packageTimeMs: performance.now() - packageStarted, totalTimeMs: performance.now() - started, thumbnailBytes: pngBytes.length };
}
