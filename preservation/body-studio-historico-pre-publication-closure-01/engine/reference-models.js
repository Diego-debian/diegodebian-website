/* Modelos 3D de referencia (PCB, módulos): se ven, se colocan y se comprueban contra la carcasa.
 * Viven en state.references, fuera de state.components: no cambian el tamaño, no cortan y no se exportan.
 * El proyecto guarda los metadatos; el binario se conserva en IndexedDB y viaja dentro del JSON descargado. */
(function (root) {
  'use strict';

  const UNITS = [['Milímetros', 1], ['Centímetros', 10], ['Metros', 1000], ['Pulgadas', 25.4]];
  const cache = new Map();   // sha256 -> { object, buffer }
  const loading = new Set();
  const missing = new Set();
  let hooks = null, input = null, selectedId = null, lastReport = null, context = {}, group = null;

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const refs = () => hooks.getState().references || [];

  /* ---------- almacenamiento local ---------- */
  function db() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('dd-body-studio', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('assets');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function store(mode, action) {
    const handle = await db();
    try {
      return await new Promise((resolve, reject) => {
        const tx = handle.transaction('assets', mode);
        const req = action(tx.objectStore('assets'));
        tx.oncomplete = () => resolve(req.result);
        tx.onerror = tx.onabort = () => reject(tx.error);
      });
    } finally { handle.close(); }
  }
  const saveAsset = (sha, buffer) => store('readwrite', s => s.put(buffer, sha));
  const readAsset = sha => store('readonly', s => s.get(sha));
  async function forgetAll() {
    await store('readwrite', s => s.clear());
    cache.clear(); missing.clear();
  }

  async function sha256(buffer) {
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
  }
  function toBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  const fromBase64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0)).buffer;

  /* ---------- lectura de modelos ---------- */
  async function parse(format, buffer) {
    if (format === 'stl') {
      const geometry = hooks.parseSTL(buffer);
      if (!geometry.attributes.position.count) throw new Error('El STL no contiene triángulos.');
      return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: '#2F9E6E', roughness: 0.6, side: THREE.DoubleSide }));
    }
    const gltf = await new Promise((resolve, reject) => new THREE.GLTFLoader().parse(buffer, '', resolve, reject));
    gltf.scene.traverse(o => {
      for (const m of [].concat(o.material || [])) {
        // El visor trabaja en sRGB y sin mapa de entorno: ajustar para que la placa no se vea negra.
        m.color?.convertLinearToSRGB();
        if (m.metalness !== undefined) m.metalness = Math.min(m.metalness, 0.2);
      }
    });
    return gltf.scene;
  }

  function measure(object, unitScale) {
    object.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3()).multiplyScalar(unitScale);
    return { x: +size.x.toFixed(2), y: +size.y.toFixed(2), z: +size.z.toFixed(2) };
  }

  async function importFile(file) {
    const format = file.name.split('.').pop().toLowerCase();
    if (format !== 'glb' && format !== 'stl') throw new Error('Formato no admitido: usa GLB o STL.');
    const buffer = await file.arrayBuffer();
    const sha = await sha256(buffer);
    const object = await parse(format, buffer);
    const wasMissing = missing.delete(sha);
    cache.set(sha, { object, buffer });
    try { await saveAsset(sha, buffer); }
    catch (e) { hooks.toast('El navegador no pudo conservar el modelo; guarda el proyecto JSON para no perderlo.', 'warn'); }

    if (wasMissing) return hooks.redraw(); // reposición de un archivo que faltaba: ya está en la lista
    const unitScale = format === 'glb' ? 1000 : 1;
    const env = hooks.getEnv();
    const ref = {
      id: 'ref_' + Date.now(), name: file.name, format, sha256: sha, bytes: buffer.byteLength, unitScale,
      // glTF usa Y hacia arriba: girar 90° deja la cara de componentes mirando al frente.
      pos: { x: +(env?.centerX || 0).toFixed(2), y: +(env?.centerY || 0).toFixed(2), z: +(env?.centerZ || 0).toFixed(2) },
      rot: { x: format === 'glb' ? 90 : 0, y: 0, z: 0 },
      visible: true, sizeMm: measure(object, unitScale), scale: 1
    };
    ref.home = { pos: { ...ref.pos }, rot: { ...ref.rot } };
    selectedId = ref.id;
    hooks.edit(list => { list.push(ref); });
    hooks.toast(`Referencia importada: ${file.name} (${ref.sizeMm.x} × ${ref.sizeMm.y} × ${ref.sizeMm.z} mm)`, 'ok');
  }

  /* ---------- escena ---------- */
  function wrap(ref) {
    const model = cache.get(ref.sha256).object.clone(true);
    model.updateMatrixWorld(true);
    const center = new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3());
    model.position.sub(center);
    const scaled = new THREE.Group();
    scaled.scale.setScalar(ref.unitScale * scaleOf(ref));
    scaled.add(model);
    const holder = new THREE.Group();
    holder.position.set(ref.pos.x, ref.pos.y, ref.pos.z);
    holder.rotation.set(...['x', 'y', 'z'].map(a => THREE.MathUtils.degToRad(ref.rot[a])));
    holder.visible = ref.visible !== false;
    holder.userData = { kind: 'reference', id: ref.id, included: ref.included !== false };
    holder.add(scaled);
    return holder;
  }

  async function restore(sha, format) {
    loading.add(sha);
    try {
      const buffer = await readAsset(sha);
      if (buffer) cache.set(sha, { object: await parse(format, buffer), buffer });
      else missing.add(sha);
    } catch (e) {
      console.error('Referencia no recuperada:', e);
      missing.add(sha);
    } finally {
      loading.delete(sha);
      context.redraw?.();
    }
  }

  function sync(state, ctx) {
    if (ctx.parts !== context.parts) lastReport = null; // la carcasa cambió: el informe ya no vale
    context = ctx;
    group.clear();
    for (const ref of state.references || []) {
      if (!cache.has(ref.sha256)) {
        if (!loading.has(ref.sha256) && !missing.has(ref.sha256)) restore(ref.sha256, ref.format);
        continue;
      }
      const holder = wrap(ref);
      holder.traverse(o => { for (const m of [].concat(o.material || [])) m.clippingPlanes = ctx.clipping; });
      group.add(holder);
    }
    renderCard();
    root.dispatchEvent(new Event('dd-references-changed'));
  }

  /* ---------- transformaciones (corrección 2/3) ---------- */
  // Mismo sistema de coordenadas del visor, en milímetros: X derecha, Y arriba, Z hacia el frente. Origen = (0, 0, 0) del visor;
  // la carcasa apoya su base en Y = 0. La posición es la del CENTRO del objeto; el giro (grados) es sobre ese centro, en orden X, Y, Z.
  const LIMITS = { pos: 1000, rot: 360, scaleMin: 0.1, scaleMax: 10 };
  const scaleOf = ref => { const s = Number(ref.scale); return Number.isFinite(s) && s > 0 ? s : 1; };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const round = (v, n) => +v.toFixed(n);
  const AXES = ['x', 'y', 'z'];
  const homeOf = ref => {
    if (ref.home) return ref.home;
    const env = hooks.getEnv?.();
    return { pos: { x: round(env?.centerX || 0, 2), y: round(env?.centerY || 0, 2), z: round(env?.centerZ || 0, 2) }, rot: { x: ref.format === 'glb' ? 90 : 0, y: 0, z: 0 } };
  };
  const moved = ref => { const h = homeOf(ref); return AXES.some(a => Math.abs(ref.pos[a] - h.pos[a]) > 1e-6 || Math.abs(ref.rot[a] - h.rot[a]) > 1e-6); };
  let lastTransform = { key: null, at: 0 };
  // Cada cambio entra en el historial (Deshacer/Rehacer); los ajustes seguidos del mismo valor se agrupan en una sola entrada.
  function transform(id, kind, axis, value) {
    const v = Number(value);
    if (!Number.isFinite(v) || !refs().some(r => r.id === id)) return false;
    lastReport = null;
    const key = `${id}:${kind}:${axis || ''}`, merge = lastTransform.key === key && Date.now() - lastTransform.at < 900;
    lastTransform = { key, at: Date.now() };
    hooks.edit(l => {
      const r = l.find(x => x.id === id);
      if (!r) return;
      if (kind === 'scale') r.scale = round(clamp(v, LIMITS.scaleMin, LIMITS.scaleMax), 4);
      else if (kind === 'pos') r.pos[axis] = round(clamp(v, -LIMITS.pos, LIMITS.pos), 2);
      else if (kind === 'rot') r.rot[axis] = round(clamp(v, -LIMITS.rot, LIMITS.rot), 2);
    }, merge);
    return true;
  }
  const nudge = (id, kind, axis, delta) => {
    const r = refs().find(x => x.id === id);
    if (!r) return false;
    const now = kind === 'scale' ? scaleOf(r) : r[kind][axis];
    return transform(id, kind, axis, round(now + delta, kind === 'scale' ? 4 : 2));
  };
  function resetPose(id) {
    const r = refs().find(x => x.id === id);
    if (!r) return false;
    const home = structuredClone(homeOf(r));
    lastReport = null; lastTransform = { key: null, at: 0 };
    hooks.edit(l => { const x = l.find(y => y.id === id); if (x) { x.pos = structuredClone(home.pos); x.rot = structuredClone(home.rot); x.home = home; } });
    return true;
  }
  function centerOnEnclosure(id) {
    const env = hooks.getEnv?.();
    if (!env || !refs().some(r => r.id === id)) return false;
    lastReport = null; lastTransform = { key: null, at: 0 };
    hooks.edit(l => { const x = l.find(y => y.id === id); if (x) x.pos = { x: round(clamp(env.centerX, -LIMITS.pos, LIMITS.pos), 2), y: round(clamp(env.centerY, -LIMITS.pos, LIMITS.pos), 2), z: round(clamp(env.centerZ, -LIMITS.pos, LIMITS.pos), 2) }; });
    return true;
  }
  // Unidades del archivo (mm, cm, m, pulgadas): cambia la escala base y la medida real del objeto.
  function setUnits(id, unitScale) {
    if (![1, 10, 1000, 25.4].includes(unitScale) || !refs().some(x => x.id === id)) return false;
    lastReport = null;
    hooks.edit(l => { const x = l.find(y => y.id === id); if (x) { x.unitScale = unitScale; if (cache.has(x.sha256)) x.sizeMm = measure(cache.get(x.sha256).object, unitScale); } });
    return true;
  }
  const origin = () => { const e = hooks.getEnv?.(); return e ? { x: round(e.centerX, 1), y: round(e.centerY, 1), z: round(e.centerZ, 1) } : null; };

  /* ---------- gestión unificada (asistente) ---------- */
  // Mostrar en el visor = ref.visible (solo presentación). Incluir en el diseño = ref.included (cuenta para la comprobación de interferencias).
  // Ninguna de las dos convierte el objeto en parte de la carcasa ni lo exporta.
  const statusOf = ref => missing.has(ref.sha256) ? 'missing' : loading.has(ref.sha256) || !cache.has(ref.sha256) ? 'loading' : 'ready';
  function patch(id, values) {
    lastReport = null;
    hooks.edit(l => { const r = l.find(x => x.id === id); if (r) Object.assign(r, values); });
  }
  function removeRef(id) {
    const index = refs().findIndex(r => r.id === id);
    if (index < 0) return null;
    const copy = structuredClone(refs()[index]);
    lastReport = null;
    hooks.edit(l => { l.splice(index, 1); });
    return { ref: copy, index };
  }
  function restoreRef(removed) {
    if (!removed || refs().some(r => r.id === removed.ref.id)) return;
    lastReport = null;
    hooks.edit(l => { l.splice(Math.min(removed.index, l.length), 0, removed.ref); });
  }
  // Localizar: lo selecciona, centra la vista en él y lo resalta un instante.
  function locate(id) {
    selectedId = id;
    const holder = group.children.find(h => h.userData.id === id);
    if (!holder) return false;
    group.updateMatrixWorld(true);
    hooks.focus?.(new THREE.Box3().setFromObject(holder).getCenter(new THREE.Vector3()));
    const touched = [];
    holder.traverse(o => { for (const m of [].concat(o.material || [])) if (m.emissive && !touched.some(t => t[0] === m)) { touched.push([m, m.emissive.clone(), m.emissiveIntensity]); m.emissive.set('#E90045'); m.emissiveIntensity = 0.8; } });
    setTimeout(() => { for (const [m, c, i] of touched) { m.emissive.copy(c); m.emissiveIntensity = i; } }, 1400);
    renderCard();
    root.dispatchEvent(new Event('dd-references-changed'));
    return true;
  }

  /* ---------- interferencias ---------- */
  // El sólido del motor no expone volumen: se calcula sobre la malla cerrada que devuelve (mm³).
  function meshVolume(geometry) {
    const p = geometry.attributes.position?.array || [];
    let six = 0;
    for (let i = 0; i < p.length; i += 9) {
      six += p[i] * (p[i + 4] * p[i + 8] - p[i + 5] * p[i + 7])
        + p[i + 1] * (p[i + 5] * p[i + 6] - p[i + 3] * p[i + 8])
        + p[i + 2] * (p[i + 3] * p[i + 7] - p[i + 4] * p[i + 6]);
    }
    return six / 6;
  }

  // Una caja por elemento del modelo: las primitivas de una misma malla glTF se agrupan.
  function elementBoxes() {
    const boxes = new Map();
    group.updateMatrixWorld(true);
    group.traverse(o => {
      if (!o.isMesh) return;
      // Un objeto excluido del diseño no entra en la comprobación de interferencias.
      for (let up = o; up; up = up.parent) if (up.userData?.included === false) return;
      const siblings = o.parent.children;
      const key = siblings.length > 1 && siblings.every(s => s.isMesh && !s.children.length) ? o.parent : o;
      const box = new THREE.Box3().setFromObject(o);
      if (boxes.has(key)) boxes.get(key).union(box); else boxes.set(key, box);
    });
    return [...boxes.values()];
  }

  // Aproximación por cajas: cada elemento del modelo contra el sólido de cada pieza, en posición de ensamblaje.
  function checkInterference() {
    const boxes = elementBoxes();
    const found = new Map();
    hooks.engine.scope(() => {
      const { CSG } = hooks.engine;
      for (const part of hooks.getParts()) {
        part.geometry.computeBoundingBox();
        let solid = null;
        for (const box of boxes) {
          if (!box.intersectsBox(part.geometry.boundingBox)) continue;
          solid = solid || CSG.fromGeometry(part.geometry);
          const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
          const g = new THREE.BoxGeometry(Math.max(size.x, 0.05), Math.max(size.y, 0.05), Math.max(size.z, 0.05));
          const inter = solid.intersect(CSG.fromGeometry(g, new THREE.Matrix4().makeTranslation(center.x, center.y, center.z)));
          g.dispose();
          const overlap = inter.toGeometry();
          const volume = meshVolume(overlap);
          overlap.dispose();
          if (volume < 0.5) continue;
          const hit = found.get(part.id) || { part: part.name, elements: 0, maxMm3: 0 };
          hit.elements++;
          hit.maxMm3 = +Math.max(hit.maxMm3, volume).toFixed(1);
          found.set(part.id, hit);
        }
      }
    });
    lastReport = { checked: boxes.length, hits: [...found.values()] };
    renderCard();
    return lastReport;
  }

  /* ---------- proyecto ---------- */
  async function projectJSON() {
    const project = JSON.parse(hooks.serialize());
    const assets = {};
    const lost = [];
    for (const ref of project.references || []) {
      const buffer = cache.get(ref.sha256)?.buffer || await readAsset(ref.sha256).catch(() => null);
      if (buffer) assets[ref.sha256] = toBase64(buffer);
      else lost.push(ref.name);
    }
    if (lost.length) hooks.toast(`El JSON se guarda sin estos modelos (no están disponibles): ${lost.join(', ')}`, 'warn');
    if (Object.keys(assets).length) project.referenceAssets = assets;
    return JSON.stringify(project, null, 2);
  }

  async function openProject(text) {
    const project = JSON.parse(text);
    if (!project.components || !project.dfm) throw new Error('Formato JSON inválido');
    for (const [sha, data] of Object.entries(project.referenceAssets || {})) {
      const buffer = fromBase64(data);
      if (await sha256(buffer) !== sha) throw new Error('Un modelo incluido en el proyecto está dañado.');
      await saveAsset(sha, buffer);
      missing.delete(sha);
    }
    delete project.referenceAssets;
    lastReport = null;
    hooks.loadProject(project);
  }

  /* ---------- panel ---------- */
  function renderCard() {
    const card = document.getElementById('ref-card');
    if (!card) return;
    const list = refs();
    const current = list.find(r => r.id === selectedId) || list[0];
    selectedId = current?.id || null;
    const field = (key, axis, value) => `<label class="text-[9px] opacity-75">${key === 'pos' ? 'Pos.' : 'Giro'} ${axis.toUpperCase()}<input type="number" step="${key === 'pos' ? 0.1 : 1}" data-ref-num="${key}.${axis}" value="${value}" class="cad-input mt-0.5" /></label>`;
    card.innerHTML = `
      <div class="card-surface border border-cian/30 rounded-lg p-2.5 space-y-2">
        <div class="text-[10px] font-bold uppercase tracking-wider text-cian">Referencias 3D</div>
        <div class="text-[9px] opacity-65">Solo para visualizar y comprobar. No cambian la carcasa ni salen en los STL.</div>
        <button type="button" data-ref-action="import" class="w-full py-1.5 rounded bg-cian text-grafito font-semibold text-[10px]">Importar GLB / STL</button>
        ${list.map(r => `
          <div class="flex items-center gap-1.5 p-1.5 rounded border ${r.id === selectedId ? 'border-cian bg-cian/15' : 'border-current/15'}">
            <button type="button" data-ref-select="${esc(r.id)}" class="flex-1 min-w-0 text-left">
              <div class="truncate text-[10px] font-semibold">${esc(r.name)}</div>
              <div class="text-[9px] font-mono opacity-65">${missing.has(r.sha256) ? 'Falta el archivo: vuelve a importarlo' : loading.has(r.sha256) ? 'Cargando…' : `${r.sizeMm.x} × ${r.sizeMm.y} × ${r.sizeMm.z} mm`}</div>
            </button>
            <label class="flex items-center gap-1 text-[9px]"><input type="checkbox" data-ref-visible="${esc(r.id)}" ${r.visible !== false ? 'checked' : ''} class="accent-cian" />Ver</label>
            <button type="button" data-ref-remove="${esc(r.id)}" class="px-1 hover:text-carmesi" title="Quitar">✕</button>
          </div>`).join('')}
        ${current ? `
          <div class="grid grid-cols-3 gap-1.5">
            ${['x', 'y', 'z'].map(a => field('pos', a, current.pos[a])).join('')}
            ${['x', 'y', 'z'].map(a => field('rot', a, current.rot[a])).join('')}
          </div>
          <label class="block text-[9px] opacity-75">Unidades del archivo
            <select data-ref-units class="cad-input mt-0.5">${UNITS.map(([name, v]) => `<option value="${v}" ${current.unitScale === v ? 'selected' : ''}>${name}</option>`).join('')}</select>
          </label>
          <button type="button" data-ref-action="check" class="w-full py-1.5 rounded border border-current/25 text-[10px]">Comprobar interferencias</button>` : ''}
        ${lastReport ? `<div class="text-[9px] leading-snug">${lastReport.hits.length
          ? lastReport.hits.map(h => `<div class="text-amber-400">${esc(h.part)}: ${h.elements} elemento(s), hasta ${h.maxMm3} mm³</div>`).join('') + '<div class="opacity-60">Aproximado por cajas: confirma en vista de corte.</div>'
          : `<div class="text-emerald-400">Sin solapes entre ${lastReport.checked} elementos y la carcasa.</div>`}</div>` : ''}
      </div>`;

    card.onclick = e => {
      const action = e.target.closest('[data-ref-action]')?.dataset.refAction;
      const select = e.target.closest('[data-ref-select]')?.dataset.refSelect;
      const remove = e.target.closest('[data-ref-remove]')?.dataset.refRemove;
      if (action === 'import') input.click();
      else if (action === 'check') checkInterference();
      else if (select) { selectedId = select; renderCard(); }
      else if (remove) { lastReport = null; hooks.edit(l => { l.splice(l.findIndex(r => r.id === remove), 1); }); }
    };
    card.onchange = e => {
      const t = e.target;
      const id = t.dataset.refVisible || selectedId;
      lastReport = null;
      hooks.edit(l => {
        const r = l.find(x => x.id === id);
        if (!r) return;
        if (t.dataset.refVisible) r.visible = t.checked;
        else if (t.dataset.refNum) {
          const [key, axis] = t.dataset.refNum.split('.');
          r[key][axis] = Number(t.value) || 0;
        } else if (t.hasAttribute('data-ref-units')) {
          r.unitScale = Number(t.value);
          if (cache.has(r.sha256)) r.sizeMm = measure(cache.get(r.sha256).object, r.unitScale);
        }
      });
    };
  }

  function init(appHooks) {
    hooks = appHooks;
    group = new THREE.Group();
    input = document.createElement('input');
    input.type = 'file';
    input.id = 'reference-input';
    input.accept = '.glb,.stl';
    input.className = 'hidden';
    input.addEventListener('change', async () => {
      const file = input.files[0];
      input.value = '';
      if (!file) return;
      try { await importFile(file); }
      catch (err) { hooks.toast('No se pudo importar: ' + (err.message || err), 'err'); }
    });
    document.body.appendChild(input);
    return group;
  }

  root.ReferenceModels = {
    init, sync, renderCard, checkInterference, projectJSON, openProject, forgetAll,
    select: id => { selectedId = id; renderCard(); root.dispatchEvent(new Event('dd-references-changed')); },
    isLoaded: sha => cache.has(sha),
    list: () => refs().map(r => ({ ...r, status: statusOf(r), selected: r.id === selectedId })),
    patch, remove: removeRef, restore: restoreRef, locate,
    transform, nudge, resetPose, centerOnEnclosure, setUnits, origin, LIMITS, scaleOf,
    isMoved: id => { const r = refs().find(x => x.id === id); return Boolean(r && moved(r)); },
    importDialog: () => input.click(),
    getGroup: () => group
  };
})(window);
