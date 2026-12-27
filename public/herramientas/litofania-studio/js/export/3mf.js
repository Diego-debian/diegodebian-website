// Paquete 3MF (3MF Core 1.x sobre OPC). Unidades: milímetros. No usa el DOM.
import { createZip } from './zip.js';

const REL_MODEL = 'http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel';
const REL_THUMB = 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/thumbnail';
const XML = '<?xml version="1.0" encoding="UTF-8"?>\n';

const escape = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const relationships = list => XML +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n' +
  list.map(([id, type, target]) => `  <Relationship Id="${id}" Type="${type}" Target="${target}"/>`).join('\n') +
  '\n</Relationships>\n';

// Color de la pieza: material estándar de 3MF Core. Es informativo; el laminador puede ignorarlo.
const material = color => (color && /^#[0-9a-f]{6}$/i.test(color.hex)
  ? `<basematerials id="2">\n<base name="${escape(color.name)}" displaycolor="${color.hex.toUpperCase()}FF"/>\n</basematerials>\n`
  : '');

function modelXML({ vertices, triangles }, name, description, color) {
  const materials = material(color);
  const out = [XML,
    '<model unit="millimeter" xml:lang="es" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n',
    `<metadata name="Title">${escape(name)}</metadata>\n`,
    `<metadata name="Description">${escape(description)}</metadata>\n`,
    '<metadata name="Application">DiegoDebian Lithophane Studio</metadata>\n',
    `<resources>\n${materials}<object id="1" type="model" name="${escape(name)}" thumbnail="/Metadata/object_1.png"${materials ? ' pid="2" pindex="0"' : ''}>\n<mesh>\n<vertices>\n`];
  for (let i = 0; i < vertices.length; i += 3) out.push(`<vertex x="${vertices[i]}" y="${vertices[i + 1]}" z="${vertices[i + 2]}"/>\n`);
  out.push('</vertices>\n<triangles>\n');
  for (let i = 0; i < triangles.length; i += 3) out.push(`<triangle v1="${triangles[i]}" v2="${triangles[i + 1]}" v3="${triangles[i + 2]}"/>\n`);
  out.push('</triangles>\n</mesh>\n</object>\n</resources>\n<build>\n<item objectid="1"/>\n</build>\n</model>\n');
  return out.join('');
}

export function build3MF({ mesh, name, description, thumbnailPng, color }) {
  const utf8 = s => new TextEncoder().encode(s);
  const types = XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n' +
    '  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\n' +
    '  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>\n' +
    '  <Default Extension="png" ContentType="image/png"/>\n</Types>\n';
  return createZip([
    { name: '[Content_Types].xml', data: utf8(types) },
    { name: '_rels/.rels', data: utf8(relationships([['rel0', REL_MODEL, '/3D/3dmodel.model'], ['rel1', REL_THUMB, '/Metadata/thumbnail.png']])) },
    { name: '3D/3dmodel.model', data: utf8(modelXML(mesh, name, description, color)) },
    { name: '3D/_rels/3dmodel.model.rels', data: utf8(relationships([['rel0', REL_THUMB, '/Metadata/object_1.png']])) },
    { name: 'Metadata/thumbnail.png', data: thumbnailPng, store: true },
    { name: 'Metadata/object_1.png', data: thumbnailPng, store: true }
  ]);
}
