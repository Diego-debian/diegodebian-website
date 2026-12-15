/* Validaciones locales de entradas del Figure Studio. No muta el estado de la aplicación. */
(function (root) {
  'use strict';
  const MAX_PROJECT_BYTES = 64 * 1024 * 1024;
  const MAX_IMAGE_BYTES = 40 * 1024 * 1024;
  const MAX_IMAGE_EDGE = 16384;
  const MAX_IMAGE_PIXELS = 50_000_000;
  const MAX_PROJECT_IMAGE_EDGE = 4096;
  const MAX_RENDER_PIXELS = 4096 * 4096;
  const MAX_PIECES = 17;
  const MAX_FILAMENTS = 256;
  const MAX_COLORS = 12;
  const MAX_MASK_RUNS = 2_000_000;
  const HEX = /^#[0-9a-f]{6}$/i;
  const ID = /^[A-Za-z0-9_-]{1,64}$/;
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const record = o => !!o && typeof o === 'object' && !Array.isArray(o);
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const text = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v);
  const fail = message => ({ ok: false, message });

  function imageSize(bytes, mime) {
    const u = bytes, ascii = (at, value) => value.split('').every((c, i) => u[at + i] === c.charCodeAt(0));
    let width = 0, height = 0;
    if (mime === 'image/png') {
      if (u.length < 24 || ![137,80,78,71,13,10,26,10].every((n, i) => u[i] === n) || !ascii(12, 'IHDR')) return null;
      const v = new DataView(u.buffer, u.byteOffset, u.byteLength); width = v.getUint32(16); height = v.getUint32(20);
    } else if (mime === 'image/jpeg') {
      if (u.length < 4 || u[0] !== 0xff || u[1] !== 0xd8) return null;
      let p = 2;
      while (p + 4 <= u.length) {
        if (u[p++] !== 0xff) return null;
        while (p < u.length && u[p] === 0xff) p++;
        const marker = u[p++];
        if (marker === 0xd9 || marker === 0xda) break;
        if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
        const len = (u[p] << 8) | u[p + 1];
        if (len < 2 || p + len > u.length) return null;
        if ([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)) {
          height = (u[p + 3] << 8) | u[p + 4]; width = (u[p + 5] << 8) | u[p + 6]; break;
        }
        p += len;
      }
    } else if (mime === 'image/webp') {
      if (u.length < 25 || !ascii(0, 'RIFF') || !ascii(8, 'WEBP')) return null;
      if (ascii(12, 'VP8X')) {
        if (u.length < 30) return null;
        width = 1 + u[24] + (u[25] << 8) + (u[26] << 16); height = 1 + u[27] + (u[28] << 8) + (u[29] << 16);
      } else if (ascii(12, 'VP8 ') && u[23] === 0x9d && u[24] === 0x01 && u[25] === 0x2a) {
        if (u.length < 30) return null;
        width = ((u[27] & 0x3f) << 8) | u[26]; height = ((u[29] & 0x3f) << 8) | u[28];
      } else if (ascii(12, 'VP8L') && u[20] === 0x2f) {
        width = 1 + u[21] + ((u[22] & 0x3f) << 8);
        height = 1 + ((u[22] >> 6) | (u[23] << 2) | ((u[24] & 0x0f) << 10));
      } else return null;
    } else return null;
    if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1 || width > MAX_IMAGE_EDGE || height > MAX_IMAGE_EDGE || width * height > MAX_IMAGE_PIXELS) return { width, height, tooLarge: true };
    return { width, height, tooLarge: false };
  }

  async function inspectBlob(blob, expectedMime) {
    if (!blob || !Number.isFinite(blob.size) || blob.size < 1 || blob.size > MAX_IMAGE_BYTES) throw new Error('La imagen supera el límite de 40 MB o está vacía.');
    const mime = expectedMime || blob.type;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(mime) || (blob.type && blob.type !== mime)) throw new Error('El proyecto debe incluir una imagen PNG, JPG o WEBP local.');
    const bytes = new Uint8Array(await blob.arrayBuffer()), dims = imageSize(bytes, mime);
    if (!dims) throw new Error('La imagen está dañada o su formato no coincide con el archivo.');
    if (dims.tooLarge) throw new Error('La imagen supera el límite de 16.384 px por lado o 50 megapíxeles.');
    return { bytes, mime, width: dims.width, height: dims.height };
  }

  function validateFilament(f, seen) {
    if (!record(f) || !text(f.id, 64) || !ID.test(f.id) || !text(f.name, 80) || typeof f.hex !== 'string' || !HEX.test(f.hex)) return false;
    if (f.origin !== undefined && !['image','custom'].includes(f.origin) || f.active !== undefined && typeof f.active !== 'boolean') return false;
    if (seen.has(f.id)) return false;
    seen.add(f.id);
    return f.on === undefined || typeof f.on === 'boolean';
  }

  function validRuns(runs, pixels, budget) {
    if (!Array.isArray(runs) || runs.length < 1 || runs.length > MAX_MASK_RUNS || budget.count + runs.length > MAX_MASK_RUNS) return false;
    let total = 0;
    for (const n of runs) {
      if (!Number.isSafeInteger(n) || n < 0 || n > pixels - total) return false;
      total += n;
    }
    budget.count += runs.length;
    return total === pixels;
  }

  function validPiece(piece, pixels, ids, budget, isInsert) {
    if (!record(piece) || !text(piece.name, 80) || !Array.isArray(piece.palette) || piece.palette.length < 1 || piece.palette.length > MAX_COLORS ||
        !piece.palette.every(id => typeof id === 'string' && ids.has(id)) || new Set(piece.palette).size !== piece.palette.length ||
        typeof piece.base !== 'string' || !ids.has(piece.base) || !piece.palette.includes(piece.base) || !record(piece.assign)) return false;
    if (Object.keys(piece.assign).length > 512 || !Object.entries(piece.assign).every(([k, id]) => /^(0|[1-9]\d{0,3})$/.test(k) && Number(k) < 4096 && typeof id === 'string' && ids.has(id) && piece.palette.includes(id))) return false;
    if (isInsert && !validRuns(piece.mask, pixels, budget)) return false;
    if (piece.clearance !== undefined && (!finite(piece.clearance) || piece.clearance < 0 || piece.clearance > 0.6)) return false;
    return true;
  }

  function validateProjectObject(p) {
    if (!record(p) || p.app !== 'DiegoDebian Figure Studio' || p.version !== undefined && p.version !== 1 || !record(p.data)) return fail('El archivo no es un proyecto válido de Figure Studio.');
    const d = p.data;
    const mode = p.mode ?? 'legacy';
    if (!text(mode, 32) || d.name !== undefined && !text(d.name, 160)) return fail('El proyecto está incompleto o tiene datos inválidos.');
    if (!['legacy', 'hibrido', 'final'].includes(mode)) return fail('El formato del proyecto no es compatible.');
    if (mode === 'legacy') return { ok: true, legacy: true, data: d, tolerance: 28, k: 12 };
    if (!record(d.analysis)) return fail('El proyecto está incompleto o tiene datos inválidos.');
    if (d.analysis.removeBg !== undefined && typeof d.analysis.removeBg !== 'boolean') return fail('El proyecto tiene opciones de imagen inválidas.');
    const tolerance = Number(d.analysis.tolerance ?? 28), k = Number(d.analysis.k ?? 12);
    if (!Number.isFinite(tolerance) || tolerance < 0 || tolerance > 100 || ![6,8,12].includes(k)) return fail('El proyecto tiene opciones de imagen inválidas.');
    const project = d.project;
    if (!record(project) || !record(project.z) || !record(project.base) || !record(d.final || {})) return fail('Faltan datos necesarios para abrir este proyecto.');
    if (!finite(project.widthMm) || project.widthMm < 20 || project.widthMm > 210 ||
        !finite(project.layer1) || project.layer1 < 0.05 || project.layer1 > 1 ||
        !finite(project.layer) || project.layer < 0.05 || project.layer > 1 ||
        !finite(project.nozzle) || project.nozzle < 0.2 || project.nozzle > 1.2) return fail('El tamaño o los parámetros de impresión del proyecto están fuera de los límites admitidos.');
    if (!['delgado','normal','reforzado','custom',undefined].includes(project.profile) ||
        !finite(project.z.face) || project.z.face < 0.2 || project.z.face > 3 ||
        !finite(project.z.insert) || project.z.insert < project.z.face + 0.2 || project.z.insert > 8 ||
        !finite(project.z.floor) || project.z.floor < 0.4 || project.z.floor > 8 ||
        !finite(project.z.glue ?? 0) || (project.z.glue ?? 0) < 0 || (project.z.glue ?? 0) > 2 ||
        project.z.face + project.z.insert + project.z.floor + (project.z.glue ?? 0) > 10.001) return fail('Los grosores del proyecto están fuera de los límites admitidos.');
    if (project.clearance !== undefined && (!finite(project.clearance) || project.clearance < 0 || project.clearance > 0.6) ||
        project.cavityGap !== undefined && (!finite(project.cavityGap) || project.cavityGap < 0.4 || project.cavityGap > 5) ||
        project.maxMaterials !== undefined && (!Number.isInteger(project.maxMaterials) || project.maxMaterials < 1 || project.maxMaterials > MAX_COLORS)) return fail('La holgura o la capacidad de materiales del proyecto no es válida.');
    const inserts = project.inserts ?? [];
    if (!Array.isArray(inserts) || inserts.length + 1 > MAX_PIECES) return fail('El proyecto supera el máximo de 17 piezas.');
    const pixels = Number.isSafeInteger(d._validatedPixels) ? d._validatedPixels : 0;
    // Máscara RLE validada después de leer las dimensiones de la imagen.
    if (!pixels) return { ok: true, pendingPixels: true, data: d, tolerance, k };
    const budget = { count: 0 }, seen = new Set();
    const final = d.final || {};
    if (final.version !== undefined && ![1,2].includes(final.version)) return fail('La versión del proyecto no es compatible.');
    const filaments = final.filaments ?? [];
    if (!Array.isArray(filaments) || filaments.length > MAX_FILAMENTS) return fail('El proyecto contiene demasiados filamentos.');
    for (const f of filaments) if (!validateFilament(f, seen)) return fail('El proyecto contiene un filamento inválido o repetido.');
    const retired = project.retired ?? [];
    if (!Array.isArray(retired) || retired.length > MAX_FILAMENTS || filaments.length + retired.length > MAX_FILAMENTS) return fail('El proyecto contiene demasiados filamentos guardados.');
    for (const f of retired) if (!validateFilament(f, seen)) return fail('El proyecto contiene un filamento guardado inválido.');
    if (!Array.isArray(final.filaments)) for (const id of ['black','white','yellow','red','blue']) seen.add(id);
    if (!validRuns(project.holes ?? [pixels], pixels, budget) || !validPiece(project.base, pixels, seen, budget, false) || !inserts.every(m => validPiece(m, pixels, seen, budget, true))) return fail('Las piezas o sus máscaras tienen datos incompletos o incoherentes.');
    if (Object.keys(project.substitutions || {}).length > MAX_FILAMENTS || !Object.entries(project.substitutions || {}).every(([from,to]) => seen.has(from) && typeof to === 'string' && seen.has(to))) return fail('Las sustituciones de filamentos no son válidas.');
    if (final.total !== undefined && (!finite(final.total) || final.total < 1.2 || final.total > 10)) return fail('El grosor total del proyecto está fuera del rango permitido.');
    if (final.profile !== undefined && !['delgado','normal','reforzado','custom'].includes(final.profile)) return fail('El perfil de grosor del proyecto no es válido.');
    const naturals = final.naturals;
    if (naturals !== undefined && (!Array.isArray(naturals) || naturals.length > 4096 || !naturals.every(id => typeof id === 'string' && seen.has(id)))) return fail('Los colores guardados no son coherentes con los filamentos.');
    const ux = final.ux;
    if (ux !== undefined) {
      if (!record(ux) || ux.printer !== undefined && !['own','none'].includes(ux.printer) || ux.printerChosen !== undefined && typeof ux.printerChosen !== 'boolean' ||
          ux.plan !== undefined && !['one','many',null].includes(ux.plan) || ux.colorStrategy !== undefined && !['virtual',null].includes(ux.colorStrategy) || ux.screen !== undefined && (!Number.isInteger(ux.screen) || ux.screen < 1 || ux.screen > 8) ||
          ux.sample !== undefined && typeof ux.sample !== 'boolean' || ux.slots !== undefined && (!Array.isArray(ux.slots) || ux.slots.length > MAX_COLORS || !ux.slots.every(id => id === null || typeof id === 'string' && seen.has(id))) ||
          ux.originalNaturals !== undefined && (!Array.isArray(ux.originalNaturals) || ux.originalNaturals.length > 4096 || !ux.originalNaturals.every(id => typeof id === 'string' && seen.has(id)))) return fail('Las opciones guardadas de la aplicación no son válidas.');
    }
    return { ok: true, legacy: false, data: d, tolerance, k, pixelCount: pixels, filaments, retired };
  }

  async function validateProjectFile(file) {
    if (!file || !Number.isFinite(file.size) || file.size < 1 || file.size > MAX_PROJECT_BYTES) return fail('El proyecto supera el límite de 64 MB o está vacío.');
    let parsed;
    try { parsed = JSON.parse(await file.text()); } catch { return fail('No se pudo leer el proyecto. Revisa que el archivo JSON no esté dañado.'); }
    if (!record(parsed) || parsed.app !== 'DiegoDebian Figure Studio' || parsed.version !== undefined && parsed.version !== 1 || !record(parsed.data) || typeof parsed.data.image !== 'string') return fail('El archivo no es un proyecto válido de Figure Studio.');
    const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(parsed.data.image);
    if (!match || match[2].length % 4 !== 0 || match[2].length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 8) return fail('El proyecto debe incluir una imagen local PNG, JPG o WEBP; no se permiten direcciones externas.');
    let binary;
    try { binary = atob(match[2]); } catch { return fail('La imagen guardada en el proyecto está dañada.'); }
    if (binary.length > MAX_IMAGE_BYTES) return fail('La imagen guardada supera el límite de 40 MB.');
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0)), dims = imageSize(bytes, match[1]);
    if (!dims) return fail('La imagen guardada no coincide con su formato o está dañada.');
    if (dims.tooLarge) return fail('La imagen supera el límite de 16.384 px por lado o 50 megapíxeles.');
    if (dims.width > MAX_PROJECT_IMAGE_EDGE || dims.height > MAX_PROJECT_IMAGE_EDGE) return fail('La imagen del proyecto supera los 4.096 px preparados por lado. Guarda de nuevo el proyecto desde Figure Studio.');
    const checked = validateProjectObject(parsed);
    if (!checked.ok) return checked;
    if (checked.legacy) return { ...checked, parsed, imageBlob: new Blob([bytes], { type: match[1] }), image: dims };
    parsed.data._validatedPixels = dims.width * dims.height;
    const full = validateProjectObject(parsed);
    delete parsed.data._validatedPixels;
    if (!full.ok) return full;
    return { ...full, parsed, imageBlob: new Blob([bytes], { type: match[1] }), image: dims };
  }

  const validHex = value => typeof value === 'string' && HEX.test(value);
  const xmlEscape = value => String(value).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;' })[c]);
  root.FigureSecurity = { MAX_PROJECT_BYTES, MAX_IMAGE_BYTES, MAX_IMAGE_EDGE, MAX_IMAGE_PIXELS, MAX_PROJECT_IMAGE_EDGE, MAX_RENDER_PIXELS, MAX_PIECES, MAX_FILAMENTS, MAX_COLORS,
    imageSize, inspectBlob, validateProjectFile, validateProjectObject, validHex, xmlEscape };
})(typeof window !== 'undefined' ? window : globalThis);
