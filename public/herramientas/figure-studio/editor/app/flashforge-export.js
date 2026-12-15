/* Adaptador Flashforge aislado: añade asignaciones por canal sin editar el 3MF universal ni sus mallas. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.FlashforgeExport = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const MODEL_SETTINGS = 'Metadata/model_settings.config';

  const children = (node, name) => Array.from(node?.childNodes || []).filter(n => n.nodeType === 1 && (!name || n.localName === name));
  const esc = value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  const hex = value => {
    const s = String(value || '').trim().toUpperCase();
    const m = /^#?([0-9A-F]{6})(?:[0-9A-F]{2})?$/.exec(s);
    return m ? `#${m[1]}` : null;
  };
  const number = value => Number.isFinite(Number(value)) ? Number(value) : 0;
  const fmt = value => {
    const n = number(value);
    return String(Number(n.toFixed(9)));
  };
  const zipNames = zip => Object.keys(zip.files).filter(name => !zip.files[name].dir);
  const prohibited = names => names.filter(name => /(?:^|\/)(?:project_settings|filament_settings|process_settings|machine_settings)\.config$/i.test(name) || /(?:^|\/)(?:plate_\d+\.json|slice_info\.config)$/i.test(name) || /\.gcode(?:\.|$)/i.test(name));

  function inspectModel(text, key, fileName) {
    if (typeof DOMParser === 'undefined') throw new Error('Este navegador no permite leer la estructura XML del 3MF.');
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('El archivo 3MF contiene un XML inválido.');
    const resources = children(doc.documentElement, 'resources')[0];
    if (!resources) throw new Error('El 3MF no contiene recursos de modelo.');
    const objects = children(resources, 'object');
    const byId = new Map(objects.map(o => [o.getAttribute('id'), o]));
    const groups = new Map(children(resources, 'basematerials').map(g => [g.getAttribute('id'), children(g, 'base')]));
    const assemblies = objects.filter(o => children(o, 'components').length);
    if (assemblies.length !== 1) throw new Error('No se pudo identificar un único conjunto de piezas en este 3MF.');
    const assembly = assemblies[0], comps = children(children(assembly, 'components')[0], 'component');
    if (!comps.length) throw new Error('El 3MF no contiene piezas asignables a filamentos.');
    const parts = comps.map((component, index) => {
      const obj = byId.get(component.getAttribute('objectid'));
      if (!obj || !children(obj, 'mesh').length) throw new Error('El conjunto referencia una pieza sin malla.');
      const pid = obj.getAttribute('pid'), pindex = Number(obj.getAttribute('pindex'));
      const base = groups.get(pid)?.[pindex];
      const color = hex(base?.getAttribute('displaycolor'));
      if (!color) throw new Error(`No se pudo leer el material de «${obj.getAttribute('name') || `pieza ${index + 1}`}».`);
      const transform = component.getAttribute('transform');
      const t = transform ? transform.trim().split(/\s+/).filter(Boolean).map(Number) : [];
      const tr = t.length === 12 && t.every(Number.isFinite) ? t : [1,0,0,0,1,0,0,0,1,0,0,0];
      const matrix = [tr[0],tr[1],tr[2],tr[9],tr[3],tr[4],tr[5],tr[10],tr[6],tr[7],tr[8],tr[11],0,0,0,1].map(fmt).join(' ');
      return {
        partId: index + 1, objectId: obj.getAttribute('id'), name: obj.getAttribute('name') || `Pieza ${index + 1}`,
        hex: color, materialName: base.getAttribute('name') || color, matrix,
        offset: [tr[9], tr[10], tr[11]].map(fmt)
      };
    });
    const materials = [];
    for (const p of parts) {
      let m = materials.find(x => x.hex === p.hex);
      if (!m) { m = { hex: p.hex, name: p.materialName, parts: [] }; materials.push(m); }
      m.parts.push({ id: p.partId, name: p.name });
    }
    const build = children(doc.documentElement, 'build')[0];
    const buildUsesAssembly = children(build, 'item').some(i => i.getAttribute('objectid') === assembly.getAttribute('id'));
    if (!buildUsesAssembly) throw new Error('El conjunto de materiales no es la pieza de salida del 3MF.');
    return {
      key, path: key === 'main' ? null : key, fileName: fileName || key.split('/').pop() || 'figura.3mf',
      assemblyId: assembly.getAttribute('id'), assemblyName: assembly.getAttribute('name') || 'PrintFace_01', parts, materials
    };
  }

  async function inspect3MF(JSZip, data, key, fileName) {
    const zip = await JSZip.loadAsync(data);
    const names = zipNames(zip), bad = prohibited(names);
    if (bad.length) throw new Error(`El 3MF contiene ajustes de impresión que no se deben incluir: ${bad.join(', ')}.`);
    if (zip.file(MODEL_SETTINGS)) throw new Error('El 3MF ya tiene asignaciones de canal; se conserva intacto y no se reescribe.');
    const model = zip.file('3D/3dmodel.model');
    if (!model) throw new Error('El archivo no contiene 3D/3dmodel.model.');
    return { ...inspectModel(await model.async('string'), key, fileName), blob: data, names };
  }

  async function inspect(JSZip, data) {
    const outer = await JSZip.loadAsync(data);
    if (outer.file('3D/3dmodel.model')) return { single: true, jobs: [await inspect3MF(JSZip, data, 'main', 'figura.3mf')] };
    const paths = zipNames(outer).filter(name => /\.3mf$/i.test(name)).sort();
    if (!paths.length) throw new Error('No se encontraron trabajos 3MF para asignar.');
    const jobs = [];
    for (const path of paths) jobs.push(await inspect3MF(JSZip, await outer.file(path).async('blob'), path, path.split('/').pop()));
    return { single: false, jobs };
  }

  function exactAssignments(job, channels) {
    const out = {};
    const used = new Set();
    for (const m of job.materials) {
      const matches = channels.map((c, i) => hex(c?.hex) === m.hex ? i + 1 : 0).filter(Boolean);
      if (matches.length === 1 && !used.has(matches[0])) { out[m.hex] = matches[0]; used.add(matches[0]); }
    }
    return out;
  }

  function validate(job, assignments, channels, confirmations = []) {
    const errors = [], missing = [], mismatches = [], occupied = new Map();
    if (!job.materials.length) errors.push('Este trabajo no tiene materiales detectables.');
    if (job.materials.length > 4) errors.push(`Este trabajo usa ${job.materials.length} colores y la AD5X tiene 4 canales.`);
    for (const m of job.materials) {
      const slot = Number(assignments?.[m.hex]), channel = slot >= 1 && slot <= 4 ? channels[slot - 1] : null;
      if (!channel || !hex(channel.hex)) { missing.push(m); continue; }
      if (occupied.has(slot) && occupied.get(slot) !== m.hex) errors.push(`Los colores ${occupied.get(slot)} y ${m.hex} no pueden usar a la vez el canal ${slot}.`);
      occupied.set(slot, m.hex);
      if (hex(channel.hex) !== m.hex) {
        mismatches.push({ material: m, slot, channel });
        errors.push(`${m.name} no coincide con el color configurado en el canal ${slot}. Cambia el color del canal o el filamento instalado; no se sustituirá automáticamente.`);
      }
    }
    if (missing.length) errors.push(`Falta filamento disponible para ${missing.map(m => m.name).join(', ')}. Personaliza los colores de canal en Mis filamentos antes de exportar.`);
    return { ok: errors.length === 0, errors, missing, mismatches };
  }

  function settingsXml(job, assignments) {
    const first = job.parts[0], parentSlot = Number(assignments[first.hex]);
    const parts = job.parts.map((p, i) => {
      const slot = Number(assignments[p.hex]);
      const extras = i === 0 ? '' : `\n      <metadata key="extruder" value="${slot}"/>`;
      return `\n    <part id="${p.partId}" subtype="normal_part">\n      <metadata key="name" value="${esc(p.name)}"/>\n      <metadata key="matrix" value="${esc(p.matrix)}"/>\n      <metadata key="source_file" value="${esc(job.fileName)}"/>\n      <metadata key="source_object_id" value="0"/>\n      <metadata key="source_volume_id" value="${p.partId - 1}"/>\n      <metadata key="source_offset_x" value="${p.offset[0]}"/>\n      <metadata key="source_offset_y" value="${p.offset[1]}"/>\n      <metadata key="source_offset_z" value="${p.offset[2]}"/>${extras}\n      <mesh_stat edges_fixed="0" degenerate_facets="0" facets_removed="0" facets_reversed="0" backwards_edges="0"/>\n    </part>`;
    }).join('');
    return `<?xml version="1.0" encoding="UTF-8"?>\n<config>\n  <object id="${esc(job.assemblyId)}">\n    <metadata key="name" value="${esc(job.assemblyName)}"/>\n    <metadata key="extruder" value="${parentSlot}"/>${parts}\n  </object>\n</config>`;
  }

  async function patch3MF(JSZip, job, assignments, channels, confirmations = []) {
    const result = validate(job, assignments, channels, confirmations);
    if (!result.ok) throw Object.assign(new Error(result.errors.join(' ')), { validation: result });
    const zip = await JSZip.loadAsync(job.blob);
    const names = zipNames(zip), bad = prohibited(names);
    if (bad.length || zip.file(MODEL_SETTINGS)) throw new Error('El 3MF de origen ya contiene ajustes o asignaciones; no se modificó.');
    const xml = await zip.file('3D/3dmodel.model').async('string');
    const check = inspectModel(xml, job.key, job.fileName);
    if (check.assemblyId !== job.assemblyId || check.parts.length !== job.parts.length) throw new Error('El modelo cambió después de revisar sus canales. Vuelve a abrir la descarga.');
    zip.file(MODEL_SETTINGS, settingsXml(job, assignments));
    return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  }

  async function prepare(JSZip, source, review) {
    if (!review?.jobs?.length || review.jobs.some(j => !validate(j, j.assignments, j.channels, [...j.confirmed]).ok)) throw new Error('Completa la revisión de canales para cada trabajo antes de exportar.');
    if (review.single) return patch3MF(JSZip, review.jobs[0], review.jobs[0].assignments, review.jobs[0].channels, [...review.jobs[0].confirmed]);
    const outer = await JSZip.loadAsync(source);
    for (const job of review.jobs) {
      const patched = await patch3MF(JSZip, job, job.assignments, job.channels, [...job.confirmed]);
      outer.file(job.path, patched);
    }
    return outer.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  }

  return { inspect, exactAssignments, validate, patch3MF, prepare };
});
