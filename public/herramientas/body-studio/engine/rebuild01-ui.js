(function (root) {
  'use strict';

  function initRebuild01UI() {
    if (!root.App || !root.App.__body01 || !root.Rebuild01Core) return;

    const api = root.App.__body01;
    let activeWorkspace = 'design'; // 'design' | 'electronics' | 'holes' | 'joints' | 'export'
    let holeDraft = null;
    let jointDraft = null;
    let mountDraft = null;
    let selectedKeyringId = null;
    let selectedEntity = { kind: 'enclosure', id: 'enclosure' }; // 'enclosure' | 'joint' | 'hole' | 'mount' | 'component' | 'part'
    let lastUiError = null;
    let componentApplyTimer = null;

    const panelLeft = document.getElementById('panel-left');
    const panelRight = document.getElementById('panel-right');
    if (!panelLeft || !panelRight) return;
    let leftCollapsed = false;
    let rightCollapsed = false;

    panelLeft.innerHTML = `
      <div class="px-3 py-2 border-b border-current/10 flex items-center justify-between shrink-0">
        <span class="text-[11px] font-bold uppercase tracking-wider text-cian">Árbol del proyecto</span>
        <button type="button" id="r01-tree-collapse" class="text-[10px] opacity-70 hover:opacity-100" title="Plegar árbol">Plegar</button>
      </div>
      <div id="r01-tree" class="flex-1 overflow-y-auto p-2.5 text-xs"></div>
      <div id="r01-left-body" class="hidden flex-1 overflow-y-auto p-2.5 space-y-3 text-xs"></div>
    `;

    const header = document.querySelector('body > header');
    if (header && !document.getElementById('r01-cad-toolbar')) {
      const toolbar = document.createElement('nav');
      toolbar.id = 'r01-cad-toolbar';
      toolbar.className = 'shrink-0 panel-surface border-b flex items-center gap-1 px-2 py-1 overflow-x-auto';
      const tools = [
        ['select', 'Seleccionar'], ['design', 'Carcasa'], ['electronics', 'PCB / electrónica'],
        ['supports', 'Soportes'], ['keyrings', 'Argollas'], ['holes', 'Aberturas'], ['joints', 'Uniones'], ['text', 'Texto'],
        ['measure', 'Medición'], ['validate', 'Validación'], ['export', 'Exportación']
      ];
      toolbar.innerHTML = tools.map(([id, label]) => `<button type="button" data-tool="${id}" class="r01-tool px-2.5 py-1.5 rounded border border-transparent hover:border-cian/40 hover:bg-cian/10 whitespace-nowrap text-[11px]">${label}</button>`).join('') +
        '<span class="flex-1"></span><button id="r01-collapse-left" class="px-2 py-1.5 rounded hover:bg-cian/10 text-[10px]">Árbol</button><button id="r01-collapse-right" class="px-2 py-1.5 rounded hover:bg-cian/10 text-[10px]">Inspector</button>';
      header.insertAdjacentElement('afterend', toolbar);
      document.querySelector('header button[onclick*="openValidationModal"]')?.classList.add('hidden');
      document.querySelector('header button[onclick*="openExportModal"]')?.classList.add('hidden');
      toolbar.addEventListener('click', event => {
        const button = event.target.closest('[data-tool]');
        if (!button) return;
        const id = button.dataset.tool;
        if (id === 'measure') { root.App.toggleMeasureTool(); return; }
        if (id === 'validate') { root.App.openValidationModal(); return; }
        if (id === 'supports') { activeWorkspace = 'supports'; }
        else if (id === 'select' || id === 'design') { activeWorkspace = 'design'; root.App.selectItem('enclosure', 'enclosure'); }
        else if (id === 'electronics') { activeWorkspace = 'electronics'; const first = api.getState().components[0]; if (first) root.App.selectItem('component', first.id); }
        else if (['keyrings', 'holes', 'joints', 'export', 'text'].includes(id)) activeWorkspace = id;
        for (const b of toolbar.querySelectorAll('[data-tool]')) b.classList.toggle('bg-cian/15', b === button);
        renderTree(); renderLeftBody(); renderInspector();
      });
      toolbar.querySelector('#r01-collapse-left').addEventListener('click', () => {
        leftCollapsed = !leftCollapsed;
        panelLeft.classList.toggle('hidden', leftCollapsed);
        panelLeft.classList.toggle('lg:flex', !leftCollapsed);
        setTimeout(() => window.dispatchEvent(new Event('resize')), 30);
      });
      toolbar.querySelector('#r01-collapse-right').addEventListener('click', () => {
        rightCollapsed = !rightCollapsed;
        panelRight.classList.toggle('hidden', rightCollapsed);
        panelRight.classList.toggle('lg:flex', !rightCollapsed);
        setTimeout(() => window.dispatchEvent(new Event('resize')), 30);
      });
      const failure = document.createElement('section');
      failure.id = 'r01-build-failure';
      failure.className = 'hidden shrink-0 border-b border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-700 dark:text-rose-200 flex items-center gap-3';
      failure.innerHTML = '<strong>Reconstrucción fallida.</strong><span data-error class="flex-1"></span><button type="button" class="px-2 py-1 rounded border border-current/30" onclick="App.retryLastBuild()">Reintentar modelo vigente</button>';
      toolbar.insertAdjacentElement('afterend', failure);
    }

    panelRight.innerHTML = `
      <div class="px-3 py-2 border-b border-current/10 flex items-center justify-between shrink-0">
        <span class="text-[11px] font-bold uppercase tracking-wider text-cian">Inspector Contextual</span>
        <span id="r01-ctx-badge" class="text-[10px] font-mono opacity-70">Carcasa</span>
      </div>
      <div id="r01-inspector-body" class="flex-1 overflow-y-auto p-2.5 space-y-3 text-xs"></div>
    `;

    const updateHudPrinter = () => {
      const st = api.getState();
      const hudPrinter = document.getElementById('hud-printer');
      if (!hudPrinter) return;
      if (st.manufacturing?.usePrinterProfile) {
        hudPrinter.textContent = `${st.dfm.printerName} (${st.dfm.bedX}×${st.dfm.bedY}×${st.dfm.bedZ})`;
      } else {
        hudPrinter.textContent = 'Sin impresora (diseño independiente)';
      }
    };

    const applyStateChange = (mutator) => {
      const prev = api.getState();
      const next = structuredClone(prev);
      mutator(next);
      lastUiError = null;
      try {
        api.replaceState(next);
        const val = api.getValidation();
        if (val && val.checks && val.checks[0]?.category === 'Reconstrucción' && val.checks[0]?.status === 'error') {
          lastUiError = val.checks[0].detail;
        }
      } catch (err) {
        lastUiError = err.message;
      }
      updateHudPrinter();
      renderLeftBody();
      renderInspector();
    };

    // BODY-PERF-02: edición reactiva. Cada pulsación válida actualiza la vista previa; "Aplicar" deja de ser necesario.
    const bindLive = (controls, applyButtonId, write, options = {}) => {
      if (!api.isReactive?.()) return;
      const list = [...controls];
      document.getElementById(applyButtonId)?.classList.add('hidden');
      for (const control of list) {
        if (control.readOnly) continue;
        control.addEventListener('input', () => {
          if (isIncomplete(options.validateOnlyChanged ? [control] : list, control)) return;
          lastUiError = null;
          api.edit(n => write(n, control.id || control.dataset.compDim || control.dataset.cable));
        });
      }
    };
    // Valores a medio escribir ("", "-", fuera de rango) no tocan la geometría.
    const isIncomplete = (list, control) =>
      list.some(i => (i.type === 'number' || i.type === 'range') && (i.value === '' || !Number.isFinite(Number(i.value)))) ||
      ((control.type === 'number' || control.type === 'range') && (control.validity.rangeUnderflow || control.validity.rangeOverflow));
    const setField = (id, value) => {
      const el = document.getElementById(id);
      if (el && el !== document.activeElement) el.value = value;
    };

    // En modo libre, U/V/Rotación no se aplican: editarlos devolvería el soporte a la superficie.
    const showSurfaceFields = visible => {
      for (const id of ['mi-surface', 'mi-u', 'mi-v', 'mi-rot']) document.getElementById(id)?.closest('label')?.classList.toggle('hidden', !visible);
    };

    const setWorkspace = (ws) => {
      activeWorkspace = ws;
      // En el modo guiado cambiar de pantalla no descarta lo que está sin confirmar: solo quita su vista previa.
      const keep = root.__ddGuidedBuilder?.getState().mode === 'guided';
      if (ws !== 'holes' && holeDraft) {
        if (!keep) holeDraft = null;
        api.setHoleDraft(null);
      }
      if (ws !== 'joints' && jointDraft) {
        if (keep) api.setJointDraft(null); else jointDraft = null;
      }
      if (ws !== 'supports' && mountDraft) {
        if (!keep) mountDraft = null;
        api.setMountDraft?.(null);
      }
      if (keep && ws === 'holes' && holeDraft) api.setHoleDraft(holeDraft);
      if (keep && ws === 'joints' && jointDraft) api.setJointDraft(jointDraft);
      if (keep && ws === 'supports' && mountDraft) api.setMountDraft?.(mountDraft);
      for (const b of document.querySelectorAll('#r01-cad-toolbar [data-tool]')) b.classList.toggle('bg-cian/15', b.dataset.tool === ws);
      renderLeftBody();
      renderInspector();
    };

    const origSelectItem = root.App.selectItem;
    root.App.selectItem = function (kind, id) {
      origSelectItem(kind, id);
      selectedEntity = { kind, id };
      renderTree();
      renderLeftBody();
      renderInspector();
    };

    const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const makeMagnetLayout = (count, env, magnet, dfm) => {
      const minWall = Math.max(0.8, Number(dfm.nozzle || 0.4) * 2);
      const halfX = (magnet.shape === 'round' ? Number(magnet.diameterMm) / 2 : Number(magnet.widthMm) / 2) + Number(magnet.clearanceMm) + minWall;
      const halfY = (magnet.shape === 'rectangular' ? Number(magnet.lengthMm) / 2 : magnet.shape === 'round' ? Number(magnet.diameterMm) / 2 : Number(magnet.widthMm) / 2) + Number(magnet.clearanceMm) + minWall;
      const x = env.outerW / 2 - halfX, yMin = halfY + 3, yMax = env.topY - halfY - 3;
      const leftCount = Math.ceil(count / 2), rightCount = Math.floor(count / 2);
      const sideYs = n => Array.from({ length: n }, (_, i) => Number((n === 1 ? env.centerY : yMin + (i + 1) * (yMax - yMin) / (n + 1)).toFixed(1)));
      const left = sideYs(leftCount), right = sideYs(rightCount), positions = [];
      for (let i = 0; i < Math.max(left.length, right.length); i++) {
        if (left[i] !== undefined) positions.push({ id: `magnet_${positions.length + 1}`, x: Number((env.centerX - x).toFixed(1)), y: left[i], rotationDeg: 0 });
        if (right[i] !== undefined) positions.push({ id: `magnet_${positions.length + 1}`, x: Number((env.centerX + x).toFixed(1)), y: right[i], rotationDeg: 0 });
      }
      return positions;
    };
    function renderTree() {
      const tree = document.getElementById('r01-tree');
      if (!tree) return;
      const st = api.getState();
      const parts = api.getParts();
      const row = (kind, id, label, visible = null) => `
        <div class="flex items-center gap-1 rounded px-1.5 py-1 ${selectedEntity.kind === kind && selectedEntity.id === id ? 'bg-cian/15 text-cian' : 'hover:bg-current/5'}">
          <button type="button" data-select-kind="${escapeHtml(kind)}" data-select-id="${escapeHtml(id)}" class="flex-1 min-w-0 text-left truncate">${escapeHtml(label)}</button>
          ${visible === null ? '' : `<button type="button" data-visibility-kind="${escapeHtml(kind)}" data-visibility-id="${escapeHtml(id)}" class="px-1 opacity-70 hover:opacity-100" title="Mostrar u ocultar">${visible ? '◉' : '○'}</button>`}
        </div>`;
      const section = (title, body, action = '') => `<section class="mb-2"><div class="flex justify-between items-center px-1 py-1 text-[9px] font-bold uppercase tracking-wider opacity-65"><span>${title}</span>${action}</div><div>${body || '<div class="px-2 py-1 opacity-50 text-[10px]">Vacío</div>'}</div></section>`;
      const tools = '<button type="button" data-tree-action="hole" class="text-cian text-[10px]">+ abertura</button>';
      const jointAction = '<button type="button" data-tree-action="joint" class="text-cian text-[10px]">+ unión</button>';
      const mountAction = '<button type="button" data-tree-action="mount" class="text-cian text-[10px]">+ soporte</button>';
      const keyringAction = '<button type="button" data-tree-action="keyring" class="text-cian text-[10px]">+ argolla</button>';
      const cradleActive = st.enclosure?.includeInternalCradle !== false;
      const mountRows = [
        ...(cradleActive ? [row('part', 'internal_cradle', 'Esqueleto interno (cradle)', st.partVisibility.internal_cradle !== false)] : []),
        ...(st.screwlessMounts || []).map(m => row('mount', m.id, `${m.name} · ${m.type}`))
      ].join('');
      const encTypeLabel = st.enclosure?.enclosureType === 'circular_threaded' ? 'Carcasa circular con rosca' : 'Carcasa cuadrada';
      tree.innerHTML = section('Diseño', row('enclosure', 'enclosure', encTypeLabel)) +
        section('Piezas', parts.map(p => row('part', p.id, p.name, st.partVisibility[p.id] !== false)).join('')) +
        section('Electrónica', st.components.map(c => row('component', c.id, c.active === false ? `${c.name} (excluido)` : c.name, c.visible !== false)).join('')) +
        section('Soportes', mountRows, mountAction) +
        section('Argollas', (st.keyringAnchors || []).map(a => row('keyring', a.id, a.name)).join(''), keyringAction) +
        section('Aberturas', (st.holes || []).map(h => row('hole', h.id, `${h.name} · ${h.type}`)).join(''), tools) +
        (st.enclosure?.enclosureType === 'circular_threaded' ? '' : section('Uniones', (st.joints || []).map(j => row('joint', j.id, `${j.name} · M${j.screwDia}`)).join(''), jointAction));
      tree.onclick = event => {
        const action = event.target.closest('[data-tree-action]');
        if (action) {
          const tool = action.dataset.treeAction;
          setWorkspace(tool === 'hole' ? 'holes' : tool === 'mount' ? 'supports' : tool === 'keyring' ? 'keyrings' : 'joints');
          const add = document.getElementById(tool === 'hole' ? 'r01-new-hole' : tool === 'mount' ? 'r01-new-mount' : tool === 'keyring' ? 'r01-keyring-add' : 'r01-new-joint');
          if (add) add.click();
          return;
        }
        const vis = event.target.closest('[data-visibility-kind]');
        if (vis) {
          if (vis.dataset.visibilityKind === 'part') root.App.togglePartVis(vis.dataset.visibilityId);
          else if (vis.dataset.visibilityKind === 'component') root.App.toggleCompVis(vis.dataset.visibilityId);
          return;
        }
        const select = event.target.closest('[data-select-kind]');
        if (select?.dataset.selectKind === 'keyring') { selectedKeyringId = select.dataset.selectId; setWorkspace('keyrings'); return; }
        if (select) root.App.selectItem(select.dataset.selectKind, select.dataset.selectId);
      };
    }

    function renderLeftBody() {
      const enc = api.getState().enclosure || { enclosureType: 'square' };
      const tree = document.getElementById('r01-tree');
      const body = document.getElementById('r01-left-body');
      const st = api.getState();
      const env = api.getEnv();
      const parts = api.getParts();

      const isDesign = activeWorkspace === 'design';
      if (tree) {
        tree.className = isDesign
          ? 'flex-1 overflow-y-auto p-2.5 text-xs'
          : 'shrink-0 max-h-[48%] overflow-y-auto p-2.5 border-b border-current/10 text-xs';
      }
      if (body) {
        body.classList.toggle('hidden', isDesign);
      }
      if (isDesign) {
        body.innerHTML = '';
        return;

        const enc = st.enclosure || { sizeMode: 'auto', enclosureType: 'square', width: 67.86, height: 61.47, depth: 54.14, includeBase: true };
        const encType = enc.enclosureType === 'circular_threaded' ? 'circular_threaded' : 'square';
        const dispW = enc.sizeMode === 'explicit' ? enc.width : Number((env?.totalOuterW || 67.86).toFixed(2));
        const dispH = enc.sizeMode === 'explicit' ? enc.height : Number((env?.totalOuterH || 61.47).toFixed(2));
        const dispD = enc.sizeMode === 'explicit' ? enc.depth : Number((env?.totalOuterD || 54.14).toFixed(2));

        body.innerHTML = `
          <div class="card-surface border rounded-lg p-2.5 space-y-2">
            <div class="text-[10px] font-bold uppercase tracking-wider text-cian">Tipo de Carcasa</div>
            <select id="r01-enclosure-type" class="cad-input">
              <option value="square" ${encType === 'square' ? 'selected' : ''}>Carcasa cuadrada</option>
              <option value="circular_threaded" ${encType === 'circular_threaded' ? 'selected' : ''}>Carcasa circular con rosca</option>
            </select>
          </div>

          <div class="card-surface border rounded-lg p-2.5 space-y-2">
            <div class="text-[10px] font-bold uppercase tracking-wider text-carmesi">Dimensiones Generales (mm)</div>
            <label class="flex items-center justify-between text-[10px] cursor-pointer">
              <span>Modo dimensiones explícitas</span>
              <input id="r01-size-mode" type="checkbox" ${enc.sizeMode === 'explicit' ? 'checked' : ''} class="accent-cian" />
            </label>
            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="text-[10px] opacity-75">Ancho (mm)</label>
                <input id="r01-dim-w" type="number" step="0.5" value="${dispW}" class="cad-input" />
              </div>
              <div>
                <label class="text-[10px] opacity-75">Alto (mm)</label>
                <input id="r01-dim-h" type="number" step="0.5" value="${dispH}" class="cad-input" />
              </div>
              <div>
                <label class="text-[10px] opacity-75">Profundidad (mm)</label>
                <input id="r01-dim-d" type="number" step="0.5" value="${dispD}" class="cad-input" />
              </div>
              <div>
                <label class="text-[10px] opacity-75">Espesor pared (mm)</label>
                <input id="r01-dim-wall" type="number" step="0.2" min="1.2" max="6" value="${st.dfm.wallThickness}" class="cad-input" />
              </div>
            </div>
            <button id="r01-apply-dims" type="button" class="w-full py-1.5 rounded-md bg-cian text-grafito font-semibold text-[11px] hover:opacity-90 transition">
              Aplicar dimensiones
            </button>
            ${lastUiError ? `<div id="r01-dim-error" class="p-2 rounded bg-carmesi/15 border border-carmesi/40 text-carmesi text-[10px] leading-snug">${lastUiError}</div>` : ''}
          </div>

          <div class="card-surface border rounded-lg p-2.5 space-y-2">
            <div class="text-[10px] font-bold uppercase tracking-wider opacity-80">Botón físico</div>
            ${st.components.some(c => c.type === 'button') ? `
              <label class="flex items-center justify-between text-[10px] cursor-pointer">
                <span>Incluir botón (perfora la carcasa)</span>
                <input id="r01-include-button" type="checkbox" ${st.components.some(c => c.type === 'button' && c.active !== false) ? 'checked' : ''} class="accent-cian" />
              </label>` : `
              <button id="r01-add-button" type="button" class="w-full py-1.5 rounded border border-current/20 text-[10px]">Añadir botón físico</button>`}
          </div>

          <div class="card-surface border rounded-lg p-2.5 space-y-2">
            <div class="text-[10px] font-bold uppercase tracking-wider opacity-80">Piezas del Ensamblaje</div>
            <label class="flex items-center justify-between text-[10px] cursor-pointer">
              <span>Incluir base independiente (IMU)</span>
              <input id="r01-include-base" type="checkbox" ${enc.includeBase !== false ? 'checked' : ''} class="accent-cian" />
            </label>
            <div class="space-y-1 pt-1">
              ${parts.map(p => `
                <button type="button" data-part="${p.id}" class="r01-part-btn w-full text-left px-2 py-1.5 rounded border border-current/10 hover:border-cian flex items-center justify-between text-[11px] ${selectedEntity.kind === 'part' && selectedEntity.id === p.id ? 'bg-cian/15 border-cian' : ''}">
                  <span class="truncate">${p.name}</span>
                  <span class="text-[9px] opacity-60 font-mono">${p.id}</span>
                </button>
              `).join('')}
            </div>
          </div>

        `;

        document.getElementById('r01-include-button')?.addEventListener('change', e => {
          applyStateChange(n => { n.components.filter(c => c.type === 'button').forEach(c => { c.active = e.target.checked; }); });
        });
        document.getElementById('r01-add-button')?.addEventListener('click', () => root.App.addLibraryComponent('btn_tact'));
        document.getElementById('r01-enclosure-type').addEventListener('change', (e) => {
          const val = e.target.value === 'circular_threaded' ? 'circular_threaded' : 'square';
          applyStateChange(n => { n.enclosure.enclosureType = val; });
        });
        document.getElementById('r01-apply-dims').addEventListener('click', () => {
          const w = parseFloat(document.getElementById('r01-dim-w').value);
          const h = parseFloat(document.getElementById('r01-dim-h').value);
          const d = parseFloat(document.getElementById('r01-dim-d').value);
          const wall = parseFloat(document.getElementById('r01-dim-wall').value);
          applyStateChange(n => {
            n.enclosure.sizeMode = 'explicit';
            n.enclosure.width = w;
            n.enclosure.height = h;
            n.enclosure.depth = d;
            n.dfm.wallThickness = wall;
            if (document.getElementById('cad-fs-led')) {
              n.frontSeats = n.frontSeats || {};
              n.frontSeats.ledRadialClearanceMm = read('cad-fs-led');
              n.frontSeats.oledSideClearanceMm = read('cad-fs-oled');
              n.frontSeats.reliefHeightMm = read('cad-fs-h');
              n.frontSeats.reliefThicknessMm = read('cad-fs-t');
              n.frontSeats.leadInChamferMm = read('cad-fs-cham');
              n.frontSeats.filletMm = read('cad-fs-fil');
            }
          });
        });
        document.getElementById('r01-size-mode').addEventListener('change', (e) => {
          const checked = e.target.checked;
          applyStateChange(n => {
            n.enclosure.sizeMode = checked ? 'explicit' : 'auto';
            if (document.getElementById('cad-fs-led')) {
              n.frontSeats = n.frontSeats || {};
              n.frontSeats.ledRadialClearanceMm = read('cad-fs-led');
              n.frontSeats.oledSideClearanceMm = read('cad-fs-oled');
              n.frontSeats.reliefHeightMm = read('cad-fs-h');
              n.frontSeats.reliefThicknessMm = read('cad-fs-t');
              n.frontSeats.leadInChamferMm = read('cad-fs-cham');
              n.frontSeats.filletMm = read('cad-fs-fil');
            }
          });
        });
        bindLive(['r01-dim-w', 'r01-dim-h', 'r01-dim-d', 'r01-dim-wall'].map(id => document.getElementById(id)), 'r01-apply-dims', (n, changed) => {
          const value = id => Number(document.getElementById(id).value);
          if (changed === 'r01-dim-wall') { n.dfm.wallThickness = value('r01-dim-wall'); return; }
          n.enclosure.sizeMode = 'explicit';
          n.enclosure.width = value('r01-dim-w');
          n.enclosure.height = value('r01-dim-h');
          n.enclosure.depth = value('r01-dim-d');
        });
        document.getElementById('r01-include-base').addEventListener('change', (e) => {
          const checked = e.target.checked;
          applyStateChange(n => { n.enclosure.includeBase = checked; });
        });
        for (const btn of body.querySelectorAll('.r01-part-btn')) {
          btn.addEventListener('click', () => root.App.selectItem('part', btn.dataset.part));
        }
      } else if (activeWorkspace === 'electronics') {
        const cable = st.cablePassage || { enabled: true, width: 5.5, height: 5, radius: 1.5, clearance: 0.5, x: 14.3, y: 5.0 };
        body.innerHTML = `
          <div class="flex items-center justify-between">
            <span class="text-[10px] font-bold uppercase tracking-wider text-carmesi">Componentes Electrónicos</span>
            <button id="r01-open-lib" type="button" class="text-[10px] px-2 py-1 rounded bg-cian/15 text-cian hover:bg-cian/25">+ Añadir</button>
          </div>
          <div id="ref-card"></div>
          <div class="space-y-1.5">
            ${st.components.map(c => `
              <div class="p-2 rounded border border-current/15 flex items-center justify-between gap-2 cursor-pointer ${selectedEntity.kind === 'component' && selectedEntity.id === c.id ? 'bg-cian/15 border-cian' : ''}"
                   data-comp="${c.id}">
                <div class="min-w-0">
                  <div class="font-semibold text-[11px] truncate">${c.name}</div>
                  <div class="text-[9px] font-mono opacity-65">(${c.pos.x.toFixed(1)}, ${c.pos.y.toFixed(1)}, ${c.pos.z.toFixed(1)}) mm</div>
                </div>
                <div class="flex items-center gap-2 text-[9px] shrink-0">
                  <label class="flex items-center gap-1" title="Solo afecta a la vista 3D"><input type="checkbox" data-vis="${c.id}" ${c.visible !== false ? 'checked' : ''} class="accent-cian" />Ver</label>
                  <label class="flex items-center gap-1" title="Crea su geometría, cortes y alojamientos"><input type="checkbox" data-inc="${c.id}" ${c.active !== false ? 'checked' : ''} class="accent-cian" />Incluir</label>
                </div>
              </div>
            `).join('')}
          </div>
          <div id="r01-cable-card" class="card-surface border border-cian/30 rounded p-2 space-y-1.5">
            <div class="text-[10px] font-bold text-cian">Paso OLED → ESP32 (cuna)</div>
            <div class="grid grid-cols-2 gap-1.5">
              ${[['width','Ancho'],['height','Alto'],['radius','Radio'],['clearance','Holgura'],['x','X'],['y','Y']].map(([k,l]) => `<label class="text-[9px] opacity-75">${l} mm<input data-cable="${k}" type="number" step="0.5" value="${cable[k]}" class="cad-input mt-1" /></label>`).join('')}
            </div>
            <div class="text-[9px] opacity-65">Canal booleano en el soporte; el conector OLED aún no está modelado. Confirma su envolvente antes del montaje.</div>
            <button id="r01-apply-cable" class="w-full py-1.5 rounded bg-cian text-grafito font-semibold text-[10px]">Aplicar paso y reconstruir</button>
          </div>
        `;
        document.getElementById('r01-apply-cable').addEventListener('click', () => {
          const values = Object.fromEntries([...body.querySelectorAll('[data-cable]')].map(input => [input.dataset.cable, Number(input.value)]));
          applyStateChange(n => { n.cablePassage = { ...(n.cablePassage || {}), ...values, enabled: true }; });
        });
        bindLive(body.querySelectorAll('[data-cable]'), 'r01-apply-cable', n => {
          const values = Object.fromEntries([...body.querySelectorAll('[data-cable]')].map(input => [input.dataset.cable, Number(input.value)]));
          n.cablePassage = { ...(n.cablePassage || {}), ...values, enabled: true };
        });
        body.querySelectorAll('[data-comp]').forEach(el => {
          el.addEventListener('click', (e) => {
            if (e.target.closest('label')) return;
            root.App.selectItem('component', el.dataset.comp);
            if (document.getElementById('cad-fs-led')) {
              n.frontSeats = n.frontSeats || {};
              n.frontSeats.ledRadialClearanceMm = read('cad-fs-led');
              n.frontSeats.oledSideClearanceMm = read('cad-fs-oled');
              n.frontSeats.reliefHeightMm = read('cad-fs-h');
              n.frontSeats.reliefThicknessMm = read('cad-fs-t');
              n.frontSeats.leadInChamferMm = read('cad-fs-cham');
              n.frontSeats.filletMm = read('cad-fs-fil');
            }
          });
        });
        root.ReferenceModels.renderCard();
        body.querySelectorAll('input[data-vis]').forEach(chk => {
          chk.addEventListener('change', () => root.App.toggleCompVis(chk.dataset.vis));
        });
        body.querySelectorAll('input[data-inc]').forEach(chk => {
          chk.addEventListener('change', () => applyStateChange(n => { n.components.find(c => c.id === chk.dataset.inc).active = chk.checked; }));
        });
        document.getElementById('r01-open-lib').addEventListener('click', () => root.App.openCustomComponentModal());
      } else if (activeWorkspace === 'supports') {
        const mounts = st.screwlessMounts || [];
        const cradleActive = st.enclosure?.includeInternalCradle !== false;
        body.innerHTML = `
          <div class="card-surface border rounded-lg p-2.5 space-y-2">
            <div class="text-[10px] font-bold uppercase tracking-wider text-cian">Fijación Sin Tornillos</div>
            <label class="flex items-center justify-between text-[10px] cursor-pointer">
              <span>Activar esqueleto interno (cradle)</span>
              <input id="r01-enable-cradle" type="checkbox" ${cradleActive ? 'checked' : ''} class="accent-cian" />
            </label>
            <div class="grid grid-cols-2 gap-1.5">
              <button id="r01-new-mount" type="button" class="py-1.5 rounded bg-cian text-grafito font-bold text-[10px]">+ Nuevo soporte</button>
              <button id="r01-kit-mount" type="button" class="py-1.5 rounded border border-cian/40 text-cian font-semibold text-[10px]">Kit OLED+LED+PCB</button>
            </div>
          </div>
          ${mountDraft ? `
            <div class="card-surface border border-cian/50 rounded-lg p-2.5 space-y-2">
              <div class="text-[10px] font-bold uppercase tracking-wider text-cian">Previsualización de Soporte</div>
              <div class="grid grid-cols-2 gap-1.5">
                <select id="md-type" class="cad-input col-span-2">
                  <option value="l_bracket" ${mountDraft.type === 'l_bracket' ? 'selected' : ''}>Apoyo en L</option>
                  <option value="u_guide" ${mountDraft.type === 'u_guide' ? 'selected' : ''}>Guía en U</option>
                  <option value="flat_pin" ${mountDraft.type === 'flat_pin' ? 'selected' : ''}>Pasador plano extraíble</option>
                  <option value="curved_retainer" ${mountDraft.type === 'curved_retainer' ? 'selected' : ''}>Retenedor curvo</option>
                </select>
                <select id="md-target" class="cad-input">
                  <option value="front_shell" ${mountDraft.target === 'front_shell' ? 'selected' : ''}>Frontal</option>
                  <option value="back_cover" ${mountDraft.target === 'back_cover' ? 'selected' : ''}>Posterior</option>
                  <option value="center_body" ${mountDraft.target === 'center_body' ? 'selected' : ''}>Central</option>
                  <option value="seismic_base" ${mountDraft.target === 'seismic_base' ? 'selected' : ''}>Base</option>
                </select>
                <select id="md-surface" class="cad-input">
                  <option value="interior_front" ${mountDraft.surface === 'interior_front' ? 'selected' : ''}>Int. frontal</option>
                  <option value="interior_back" ${mountDraft.surface === 'interior_back' ? 'selected' : ''}>Int. posterior</option>
                  <option value="interior_bottom" ${mountDraft.surface === 'interior_bottom' ? 'selected' : ''}>Int. fondo</option>
                  <option value="interior_left" ${mountDraft.surface === 'interior_left' ? 'selected' : ''}>Int. izquierda</option>
                  <option value="interior_right" ${mountDraft.surface === 'interior_right' ? 'selected' : ''}>Int. derecha</option>
                  <option value="interior_top" ${mountDraft.surface === 'interior_top' ? 'selected' : ''}>Int. superior</option>
                </select>
                <label class="text-[9px] opacity-75">U (mm)<input id="md-u" type="number" step="0.5" value="${mountDraft.u}" class="cad-input" /></label>
                <label class="text-[9px] opacity-75">V (mm)<input id="md-v" type="number" step="0.5" value="${mountDraft.v}" class="cad-input" /></label>
                <label class="text-[9px] opacity-75">Rotación (°)<input id="md-rot" type="number" step="15" value="${mountDraft.rotDeg}" class="cad-input" /></label>
                <label class="text-[9px] opacity-75">Altura (mm)<input id="md-h" type="number" step="0.5" value="${mountDraft.height ?? 3.5}" class="cad-input" /></label>
                ${mountDraft.type === 'curved_retainer' ? `
                  <label class="text-[9px] opacity-75">Ø Curvo (mm)<input id="md-dia" type="number" step="0.5" value="${mountDraft.diameter ?? 45.0}" class="cad-input" /></label>
                  <label class="text-[9px] opacity-75">Ángulo (°)<input id="md-cov" type="number" step="5" value="${mountDraft.coverageDeg ?? 45}" class="cad-input" /></label>
                  <label class="text-[9px] opacity-75">Holgura radial<input id="md-rclear" type="number" step="0.05" value="${mountDraft.radialClearance ?? 0.40}" class="cad-input" /></label>
                  <label class="flex items-center gap-1 text-[9px] cursor-pointer"><input id="md-lock" type="checkbox" ${mountDraft.includeLockPin ? 'checked' : ''} class="accent-cian" /><span>Seguro</span></label>
                ` : ''}
              </div>
              <div class="grid grid-cols-2 gap-1.5">
                <button id="md-confirm" type="button" class="py-1.5 rounded bg-cian text-grafito font-bold text-[10px]">Confirmar</button>
                <button id="md-cancel" type="button" class="py-1.5 rounded bg-black/20 text-[10px]">Cancelar</button>
              </div>
            </div>
          ` : ''}
          <div class="card-surface border rounded-lg p-2.5 space-y-1.5">
            <div class="text-[10px] font-bold uppercase tracking-wider opacity-80">Soportes Integrados (${mounts.length})</div>
            ${mounts.length === 0 ? '<div class="text-[10px] opacity-60">Sin soportes sin tornillos configurados.</div>' : mounts.map(m => `
              <button type="button" data-mount="${m.id}" class="r01-mount-row w-full text-left px-2 py-1.5 rounded border border-current/10 hover:border-cian flex items-center justify-between text-[11px] ${selectedEntity.kind === 'mount' && selectedEntity.id === m.id ? 'bg-cian/15 border-cian' : ''}">
                <span class="truncate">${escapeHtml(m.name)}</span>
                <span class="text-[9px] opacity-65 font-mono">${m.type}</span>
              </button>
            `).join('')}
          </div>
          ${lastUiError ? `<div class="p-2 rounded bg-carmesi/15 border border-carmesi/40 text-carmesi text-[10px]">${escapeHtml(lastUiError)}</div>` : ''}
        `;
        document.getElementById('r01-enable-cradle').addEventListener('change', (e) => {
          const checked = e.target.checked;
          applyStateChange(n => { n.enclosure.includeInternalCradle = checked; });
        });
        document.getElementById('r01-new-mount').addEventListener('click', () => {
          mountDraft = root.ScrewlessMounts ? root.ScrewlessMounts.defaultMountParams('l_bracket') : { type: 'l_bracket', target: 'front_shell', surface: 'interior_front', u: 0, v: 0, rotDeg: 0 };
          api.setMountDraft?.(mountDraft);
          renderLeftBody();
        });
        document.getElementById('r01-kit-mount').addEventListener('click', () => {
          if (!root.ScrewlessMounts) return;
          applyStateChange(n => {
            n.screwlessMounts = root.ScrewlessMounts.createDefaultScrewlessKit(env, n);
          });
        });
        if (mountDraft) {
          const syncDraft = () => {
            const prevType = mountDraft.type;
            const prevSurface = JSON.stringify([mountDraft.surface, mountDraft.u, mountDraft.v, mountDraft.rotDeg]);
            mountDraft.type = document.getElementById('md-type').value;
            mountDraft.target = document.getElementById('md-target').value;
            mountDraft.surface = document.getElementById('md-surface').value;
            mountDraft.u = parseFloat(document.getElementById('md-u').value) || 0;
            mountDraft.v = parseFloat(document.getElementById('md-v').value) || 0;
            mountDraft.rotDeg = parseFloat(document.getElementById('md-rot').value) || 0;
            mountDraft.height = parseFloat(document.getElementById('md-h').value) || 3.5;
            if (prevSurface !== JSON.stringify([mountDraft.surface, mountDraft.u, mountDraft.v, mountDraft.rotDeg])) mountDraft.positionMode = 'surface';
            if (document.getElementById('md-dia')) mountDraft.diameter = parseFloat(document.getElementById('md-dia').value) || 45.0;
            if (document.getElementById('md-cov')) mountDraft.coverageDeg = parseFloat(document.getElementById('md-cov').value) || 45;
            if (document.getElementById('md-rclear')) mountDraft.radialClearance = parseFloat(document.getElementById('md-rclear').value) ?? 0.40;
            if (document.getElementById('md-lock')) mountDraft.includeLockPin = document.getElementById('md-lock').checked;
            if (mountDraft.type !== prevType) {
              const def = root.ScrewlessMounts?.defaultMountParams(mountDraft.type);
              if (def) { mountDraft.name = def.name; mountDraft.height = def.height; }
              renderLeftBody();
            }
            api.setMountDraft?.(mountDraft);
          };
          for (const id of ['md-type', 'md-target', 'md-surface', 'md-u', 'md-v', 'md-rot', 'md-h', 'md-dia', 'md-cov', 'md-rclear', 'md-lock']) {
            const control = document.getElementById(id);
            control?.addEventListener('change', syncDraft);
            if (control?.type === 'number' || control?.type === 'range') control.addEventListener('input', () => { if (control.value !== '' && Number.isFinite(Number(control.value))) syncDraft(); });
          }
          document.getElementById('md-confirm').addEventListener('click', () => {
            const committed = structuredClone(mountDraft);
            mountDraft = null;
            api.setMountDraft?.(null);
            applyStateChange(n => {
              n.screwlessMounts = n.screwlessMounts || [];
              n.screwlessMounts.push(committed);
            });
            if (!lastUiError) root.App.selectItem('mount', committed.id);
          });
          document.getElementById('md-cancel').addEventListener('click', () => {
            mountDraft = null;
            api.setMountDraft?.(null);
            renderLeftBody();
          });
        }
        for (const row of body.querySelectorAll('.r01-mount-row')) {
          row.addEventListener('click', () => {
            root.App.selectItem('mount', row.dataset.mount);
          });
        }
      } else if (activeWorkspace === 'keyrings') {
        const anchors = st.keyringAnchors || [];
        const selected = anchors.find(a => a.id === selectedKeyringId) || anchors[0] || null;
        if (selected && !selectedKeyringId) selectedKeyringId = selected.id;
        const targets = ['front_shell','center_body','back_cover'].map(id => {
          const available = parts.some(p => p.id === id), label = id === 'front_shell' ? 'Frontal' : id === 'center_body' ? 'Central' : 'Trasera';
          return `<option value="${id}" ${selected?.target === id ? 'selected' : ''} ${available ? '' : 'disabled'}>${label}${available ? '' : ' (no disponible)'}</option>`;
        }).join('');
        body.innerHTML = `
          <div class="card-surface border rounded-lg p-2.5 space-y-2">
            <div class="flex items-center justify-between"><b class="text-[10px] uppercase text-cian">Argollas exteriores</b><button id="r01-keyring-add" class="px-2 py-1 rounded bg-cian text-grafito text-[10px]">+ Añadir</button></div>
            <div class="space-y-1">${anchors.map(a => `<div class="flex gap-1"><button data-kr-select="${escapeHtml(a.id)}" class="flex-1 text-left px-2 py-1 rounded border ${selected?.id === a.id ? 'border-cian bg-cian/10' : 'border-current/15'}">${escapeHtml(a.name)} · ${escapeHtml(a.target)}</button><button data-kr-copy="${escapeHtml(a.id)}" title="Duplicar">＋</button><button data-kr-delete="${escapeHtml(a.id)}" title="Eliminar">×</button></div>`).join('') || '<div class="text-[10px] opacity-60">Desactivado: todavía no hay argollas.</div>'}</div>
          </div>
          ${selected ? `<div class="card-surface border rounded-lg p-2.5 space-y-2">
            <b class="text-[10px] uppercase text-cian">Editar argolla</b>
            <label>Activa <input type="checkbox" data-kr="enabled" ${selected.enabled ? 'checked' : ''}></label>
            <label>Nombre<input class="cad-input" data-kr="name" value="${escapeHtml(selected.name)}"></label>
            <label>Pieza<select class="cad-input" data-kr="target">${targets}</select></label>
            ${enc.enclosureType === 'circular_threaded' ? `<label>Ángulo de superficie (°)<input class="cad-input" type="number" data-kr="angleDeg" value="${selected.angleDeg}"></label>` : `<label>Superficie<select class="cad-input" data-kr="surface">${['+x','-x','+y','-y'].map(x=>`<option ${selected.surface===x?'selected':''}>${x}</option>`).join('')}</select></label><label>Posición U (mm)<input class="cad-input" type="number" data-kr="uMm" value="${selected.uMm}"></label>`}
            <label>Posición Z (mm)<input class="cad-input" type="number" data-kr="zMm" value="${selected.zMm}"></label>
            <label>Orientación (°)<input class="cad-input" type="number" data-kr="rotationDeg" value="${selected.rotationDeg}"></label>
            <div class="grid grid-cols-2 gap-1">${[['lengthMm','Largo',7,30],['widthMm','Ancho',5,18],['holeDiaMm','Agujero',2.5,10],['thicknessMm','Espesor',1.2,8],['reinforcementMm','Refuerzo',0,8]].map(([k,l,min,max])=>`<label>${l} (mm)<input class="cad-input" type="number" min="${min}" max="${max}" step="0.1" data-kr="${k}" value="${selected[k]}"></label>`).join('')}</div>
            <label>Color<input type="color" data-kr="color" value="${selected.color}"></label>
            ${lastUiError ? `<div class="text-rose-500 text-[9px]">${escapeHtml(lastUiError)}</div>` : ''}
          </div>` : ''}`;
        document.getElementById('r01-keyring-add').addEventListener('click', () => {
          const a = root.KeyringAnchors.create(), p = parts.find(x => x.id === a.target); if (enc.enclosureType !== 'circular_threaded') a.uMm = Number(((env?.outerH || env?.totalOuterH || 60) / 4).toFixed(2)); p?.geometry.computeBoundingBox();
          if (p?.geometry.boundingBox) a.zMm = Number(((p.geometry.boundingBox.min.z + p.geometry.boundingBox.max.z) / 2).toFixed(2));
          selectedKeyringId = a.id; selectedEntity = {kind:'keyring',id:a.id}; applyStateChange(n => { n.keyringAnchors = n.keyringAnchors || []; const count=n.keyringAnchors.length; if(enc.enclosureType==='circular_threaded'){const r=Math.max(1,(env?.outerDiaMm||40)/2);a.angleDeg+=count*((a.thicknessMm+2.5)/r*180/Math.PI);}else a.uMm+=count*(a.thicknessMm+1); n.keyringAnchors.push(a); });
        });
        body.querySelectorAll('[data-kr-select]').forEach(b => b.addEventListener('click', () => { selectedKeyringId=b.dataset.krSelect; renderLeftBody(); }));
        body.querySelectorAll('[data-kr-copy]').forEach(b => b.addEventListener('click', () => { const source=anchors.find(a=>a.id===b.dataset.krCopy);if(!source)return;const copy={...structuredClone(source),...root.KeyringAnchors.create(),name:source.name+' copia',target:source.target,surface:source.surface,angleDeg:source.angleDeg+(enc.enclosureType==='circular_threaded'?((source.thicknessMm+2.5)/Math.max(1,(env?.outerDiaMm||40)/2)*180/Math.PI):0),uMm:source.uMm+(enc.enclosureType==='circular_threaded'?0:source.thicknessMm+1),zMm:source.zMm,rotationDeg:source.rotationDeg,lengthMm:source.lengthMm,widthMm:source.widthMm,holeDiaMm:source.holeDiaMm,thicknessMm:source.thicknessMm,reinforcementMm:source.reinforcementMm,color:source.color,enabled:source.enabled};selectedKeyringId=copy.id;applyStateChange(n=>n.keyringAnchors.push(copy));}));
        body.querySelectorAll('[data-kr-delete]').forEach(b => b.addEventListener('click', () => {const id=b.dataset.krDelete;if(selectedKeyringId===id)selectedKeyringId=anchors.find(a=>a.id!==id)?.id||null;applyStateChange(n=>{n.keyringAnchors=n.keyringAnchors.filter(a=>a.id!==id)});}));
        body.querySelectorAll('[data-kr]').forEach(input => input.addEventListener('change', () => {if(input.type==='number'&&(input.value===''||!Number.isFinite(Number(input.value))))return;const k=input.dataset.kr,v=input.type==='checkbox'?input.checked:(input.type==='number'||input.type==='range')?Number(input.value):input.value;applyStateChange(n=>{const a=n.keyringAnchors.find(x=>x.id===selectedKeyringId);if(a)a[k]=v;});}));
      } else if (activeWorkspace === 'holes') {
        const holes = st.holes || [];
        body.innerHTML = `
          <div class="flex items-center justify-between">
            <span class="text-[10px] font-bold uppercase tracking-wider text-cian">Aberturas Configurables</span>
            <button id="r01-new-hole" type="button" class="px-2 py-1 rounded bg-cian text-grafito font-semibold text-[10px]">+ Nueva abertura</button>
          </div>
          ${holeDraft ? renderHoleDraftBox(holeDraft) : ''}
          <div class="space-y-1.5">
            ${holes.length === 0 ? '<div class="opacity-60 text-[11px] py-3 text-center">Sin aberturas personalizadas aún. Pulsa "+ Nueva abertura".</div>' : ''}
            ${holes.map(h => `
              <button type="button" data-hole="${h.id}" class="r01-hole-row w-full text-left p-2 rounded border border-current/15 hover:border-cian flex items-center justify-between ${selectedEntity.kind === 'hole' && selectedEntity.id === h.id ? 'bg-cian/15 border-cian' : ''}">
                <div>
                  <div class="font-semibold text-[11px]">${h.name}</div>
                  <div class="text-[9px] font-mono opacity-65">${h.target} · ${h.face} · ${h.type} (${h.w}×${h.h} mm)</div>
                </div>
                <span class="text-[10px] text-cian">Editar →</span>
              </button>
            `).join('')}
          </div>
          ${lastUiError ? `<div class="p-2 rounded bg-carmesi/15 border border-carmesi/40 text-carmesi text-[10px]">${lastUiError}</div>` : ''}
        `;
        document.getElementById('r01-new-hole').addEventListener('click', () => {
          holeDraft = {
            id: 'hole_' + Date.now(),
            name: `Abertura ${holes.length + 1}`,
            type: 'usbc',
            target: 'back_cover',
            face: st.enclosure?.enclosureType === 'circular_threaded' ? 'cylindrical' : 'back',
            u: 0,
            v: st.enclosure?.enclosureType === 'circular_threaded' ? 0 : -14,
            w: 9.2,
            h: 3.6,
            radius: 1.6,
            rot: 0,
            depth: 0,
            enabled: true
          };
          api.setHoleDraft(holeDraft);
          renderLeftBody();
        });
        if (holeDraft) bindHoleDraftEvents();
        for (const row of body.querySelectorAll('.r01-hole-row')) {
          row.addEventListener('click', () => {
            selectedEntity = { kind: 'hole', id: row.dataset.hole };
            renderLeftBody();
            renderInspector();
          });
        }
      } else if (activeWorkspace === 'joints') {
        if (st.enclosure?.enclosureType === 'circular_threaded') {
          body.innerHTML = `
            <div class="card-surface border rounded-lg p-2.5 space-y-1.5">
              <div class="text-[10px] font-bold uppercase tracking-wider text-cian">Cierre Roscado Sin Tornillos</div>
              <div class="text-[10px] opacity-80 leading-snug">
                La carcasa circular se cierra exclusivamente mediante rosca perimetral integrada y descansa sobre una base plana integrada. No utiliza tornillería de cierre.
              </div>
            </div>
          `;
        } else {
        const joints = st.joints || [];
        const closureMode = st.squareClosure?.mode || 'screws';
        const magnets = st.squareClosure?.magnets || { shape: 'round', diameterMm: 4, widthMm: 4, lengthMm: 6, thicknessMm: 2, clearanceMm: 0.2, positions: [] };
        const magnetReport = api.getMagnetReport ? api.getMagnetReport() : null;
        const jReports = api.getJointReports();
        const m2Diag = api.getMech02Diagnostics ? api.getMech02Diagnostics() : null;
        const cl = m2Diag?.clearance;
        body.innerHTML = `
          <label class="block text-[10px] p-2 rounded card-surface border">Tipo de cierre
            <select id="r01-square-closure" class="cad-input mt-1 w-full">
              <option value="screws" ${closureMode === 'screws' ? 'selected' : ''}>Tornillos</option>
              <option value="magnets" ${closureMode === 'magnets' ? 'selected' : ''}>Imanes</option>
            </select>
          </label>
          ${closureMode === 'magnets' ? `
            <section class="p-2 rounded card-surface border space-y-2" aria-label="Configuración del cierre magnético">
              <div class="text-[10px] font-bold uppercase tracking-wider text-cian">Imanes enfrentados · tapa y cuerpo</div>
              <label class="block text-[10px]">Forma<select id="r01-mag-shape" class="cad-input mt-1 w-full"><option value="round" ${magnets.shape === 'round' ? 'selected' : ''}>Redondo</option><option value="square" ${magnets.shape === 'square' ? 'selected' : ''}>Cuadrado</option><option value="rectangular" ${magnets.shape === 'rectangular' ? 'selected' : ''}>Rectangular</option></select></label>
              ${magnets.shape === 'round' ? `<label class="block text-[10px]">Diámetro (mm)<input id="r01-mag-diameter" type="number" min="2" max="20" step="0.1" value="${magnets.diameterMm}" class="cad-input mt-1 w-full"></label>` : `<div class="grid grid-cols-2 gap-2"><label class="text-[10px]">Ancho (mm)<input id="r01-mag-width" type="number" min="2" max="20" step="0.1" value="${magnets.widthMm}" class="cad-input mt-1 w-full"></label>${magnets.shape === 'rectangular' ? `<label class="text-[10px]">Largo (mm)<input id="r01-mag-length" type="number" min="2" max="20" step="0.1" value="${magnets.lengthMm}" class="cad-input mt-1 w-full"></label>` : ''}</div>`}
              <div class="grid grid-cols-2 gap-2"><label class="text-[10px]">Espesor (mm)<input id="r01-mag-thickness" type="number" min="0.8" max="8" step="0.1" value="${magnets.thicknessMm}" class="cad-input mt-1 w-full"></label><label class="text-[10px]">Holgura lateral (mm)<input id="r01-mag-clearance" type="number" min="0" max="0.8" step="0.05" value="${magnets.clearanceMm}" class="cad-input mt-1 w-full"></label></div>
              <label class="block text-[10px]">Cantidad de pares<select id="r01-mag-count" class="cad-input mt-1 w-full">${[2,3,4,5,6,7,8].map(n => `<option value="${n}" ${magnets.positions.length === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
              <div class="text-[9px] opacity-70">X/Y define cada par; la orientación se aplica a ambos alojamientos.</div>
              <div class="space-y-1">${magnets.positions.map((p, i) => `<div class="grid grid-cols-3 gap-1 items-end"><span class="text-[9px] opacity-70">Par ${i + 1}</span><label class="text-[9px]">X<input data-mag-pos="${i}" data-axis="x" type="number" step="0.5" value="${p.x}" class="cad-input mt-1 w-full"></label><label class="text-[9px]">Y<input data-mag-pos="${i}" data-axis="y" type="number" step="0.5" value="${p.y}" class="cad-input mt-1 w-full"></label><label class="text-[9px] col-start-2 col-span-2">Orientación °<input data-mag-pos="${i}" data-axis="rotationDeg" type="number" step="5" value="${p.rotationDeg || 0}" class="cad-input mt-1 w-full"></label></div>`).join('')}</div>
              ${magnetReport ? `<div class="text-[9px] font-mono ${magnetReport.valid ? 'text-emerald-400' : 'text-carmesi'}">${magnetReport.valid ? `Espesor residual mínimo ${Math.min(...magnetReport.magnets.map(r => r.residualWallMm)).toFixed(2)} mm · alojamientos alineados` : magnetReport.issues.join(' ')}</div>` : ''}
              ${lastUiError ? `<div class="text-[9px] text-carmesi">${escapeHtml(lastUiError)}</div>` : ''}
            </section>` : `
          <div class="flex items-center justify-between">
            <span class="text-[10px] font-bold uppercase tracking-wider text-cian">Uniones por Tornillo</span>
            <button id="r01-new-joint" type="button" class="px-2 py-1 rounded bg-cian text-grafito font-semibold text-[10px]">+ Agregar unión</button>
          </div>
          <label class="flex items-center justify-between text-[10px] p-2 rounded card-surface border cursor-pointer">
            <span>Mostrar tornillos virtuales de referencia</span>
            <input id="r01-virtual-screws" type="checkbox" ${st.showVirtualScrews !== false ? 'checked' : ''} class="accent-cian" />
          </label>
          <div class="p-2 rounded card-surface border space-y-1.5">
            <div class="flex items-center justify-between text-[10px]">
              <span>Holgura mín. tornillo ↔ soporte</span>
              <select id="r01-min-clearance" class="cad-input w-20 text-[10px]">
                <option value="1" ${(st.dfm?.minScrewSupportClearance ?? 2) === 1 ? 'selected' : ''}>1.0 mm</option>
                <option value="2" ${(st.dfm?.minScrewSupportClearance ?? 2) === 2 ? 'selected' : ''}>2.0 mm</option>
                <option value="3" ${(st.dfm?.minScrewSupportClearance ?? 2) === 3 ? 'selected' : ''}>3.0 mm</option>
              </select>
            </div>
            ${cl ? `<div class="text-[9px] font-mono ${cl.allPassed ? 'text-emerald-400' : 'text-carmesi'}">Mínima real: ${cl.minObservedMm.toFixed(2)} mm · ${cl.allPassed ? 'OK' : 'INSUFICIENTE'}</div>` : ''}
          </div>
          <div class="space-y-1.5">
            ${joints.map(j => {
              const rep = jReports.find(r => r.id === j.id);
              const clRow = cl?.joints?.find(x => x.id === j.id);
              const ok = (rep ? rep.valid : true) && (clRow ? clRow.passed : true);
              return `
                <button type="button" data-joint="${j.id}" class="r01-joint-row w-full text-left p-2 rounded border border-current/15 hover:border-cian flex items-center justify-between ${selectedEntity.kind === 'joint' && selectedEntity.id === j.id ? 'bg-cian/15 border-cian' : ''}">
                  <div>
                    <div class="font-semibold text-[11px]">${j.name}</div>
                    <div class="text-[9px] font-mono opacity-65">X=${j.x} Y=${j.y} · M${j.screwDia}${clRow ? ` · Δsop=${clRow.minSupportDistMm}mm` : ''}</div>
                  </div>
                  <span class="text-[9px] font-mono px-1.5 py-0.5 rounded ${ok ? 'bg-emerald-500/20 text-emerald-400' : 'bg-carmesi/20 text-carmesi'}">${ok ? 'OK' : 'ERR'}</span>
                </button>
              `;
            }).join('')}
          </div>
          ${lastUiError ? `<div class="p-2 rounded bg-carmesi/15 border border-carmesi/40 text-carmesi text-[10px]">${lastUiError}</div>` : ''}
          <div class="p-2 rounded bg-black/15 text-[10px] opacity-80 leading-snug">
            Cada unión genera: <strong>agujero pasante + apoyo</strong> en Tapa Posterior y <strong>columna receptora + perforación piloto</strong> en Carcasa Frontal. Los tornillos virtuales no se exportan al STL.
          </div>
          `}
        `;
        document.getElementById('r01-square-closure').addEventListener('change', e => applyStateChange(n => {
          if (!n.squareClosure) n.squareClosure = { mode: 'screws', savedScrewJoints: null, magnets: null };
          if (e.target.value === 'magnets') {
            n.squareClosure.savedScrewJoints = structuredClone(n.joints || []); n.squareClosure.mode = 'magnets'; n.joints = [];
            const env = api.getEnv(), m = n.squareClosure.magnets;
            if (!m.positions?.length && env) m.positions = makeMagnetLayout(4, env, m, n.dfm);
          }
          else { n.squareClosure.mode = 'screws'; n.joints = Array.isArray(n.squareClosure.savedScrewJoints) && n.squareClosure.savedScrewJoints.length ? structuredClone(n.squareClosure.savedScrewJoints) : undefined; if (!n.joints) window.Rebuild01Core.ensureRebuildState(n); }
        }));
        if (closureMode === 'magnets') {
          const writeMag = (field, value) => applyStateChange(n => { n.squareClosure.magnets[field] = value; });
          document.getElementById('r01-mag-shape').addEventListener('change', e => writeMag('shape', e.target.value));
          for (const [id, field] of [['r01-mag-diameter','diameterMm'],['r01-mag-width','widthMm'],['r01-mag-length','lengthMm'],['r01-mag-thickness','thicknessMm'],['r01-mag-clearance','clearanceMm']]) document.getElementById(id)?.addEventListener('change', e => { const value = Number(e.target.value); if (Number.isFinite(value)) writeMag(field, value); });
          document.getElementById('r01-mag-count').addEventListener('change', e => applyStateChange(n => {
            const list = n.squareClosure.magnets.positions, count = Number(e.target.value), env = api.getEnv();
            while (list.length > count) list.pop();
            const defaults = env ? makeMagnetLayout(count, env, n.squareClosure.magnets, n.dfm) : [];
            while (list.length < count) { const next = defaults.find(p => !list.some(existing => existing.id === p.id)); if (!next) break; list.push(structuredClone(next)); }
          }));
          for (const input of body.querySelectorAll('[data-mag-pos]')) input.addEventListener('change', e => { const i = Number(e.target.dataset.magPos), axis = e.target.dataset.axis, value = Number(e.target.value); if (Number.isFinite(value)) applyStateChange(n => { n.squareClosure.magnets.positions[i][axis] = value; }); });
        }
        if (closureMode === 'screws') {
        document.getElementById('r01-min-clearance').addEventListener('change', (e) => {
          applyStateChange(n => { n.dfm.minScrewSupportClearance = parseFloat(e.target.value) || 2.0; });
        });
        document.getElementById('r01-virtual-screws').addEventListener('change', (e) => {
          applyStateChange(n => { n.showVirtualScrews = e.target.checked; });
        });
        document.getElementById('r01-new-joint').addEventListener('click', () => {
          const newId = 'joint_' + (joints.length + 1) + '_' + Date.now().toString().slice(-3);
          const envNow = api.getEnv();
          const clearY = envNow ? Number((envNow.topY - st.dfm.wallThickness - 5.0).toFixed(1)) : 54.0;
          jointDraft = {
            id: newId,
            name: `Unión ${joints.length + 1}`,
            x: -12.0,
            y: clearY,
            screwDia: 3.0,
            pilotDia: 2.4,
            bossDia: 6.8,
            headDia: 5.8,
            headHeight: 2.2,
            engagementDepth: 10.0,
            counterbore: true,
            enabled: true
          };
          api.setJointDraft(jointDraft);
          renderLeftBody();
          renderInspector();
        });
        for (const row of body.querySelectorAll('.r01-joint-row')) {
          row.addEventListener('click', () => {
            selectedEntity = { kind: 'joint', id: row.dataset.joint };
            renderLeftBody();
            renderInspector();
          });
        }
        }
        }
      } else if (activeWorkspace === 'text') {
        body.innerHTML = '<div id="label-card"></div>';
        // Text fields are geometry edits, but should use the debounced worker
        // path instead of replaceState's synchronous scene rebuild.
        root.TextLabels.renderCard({ state: st, parts: parts.map(p => p.id), edit: root.App.__body01.edit, previewLabel: root.App.__body01.previewLabel });
      } else if (activeWorkspace === 'export') {
        const mfg = st.manufacturing || { usePrinterProfile: false, showBed: false, showGrid: true };
        let screwRows = [];
        try { screwRows = root.App.getScrewSchedule(); } catch (err) { lastUiError = err.message; }
        body.innerHTML = `
          <div class="card-surface border rounded-lg p-2.5 space-y-2">
            <div class="text-[10px] font-bold uppercase tracking-wider text-carmesi">Exportar Piezas Individuales (STL)</div>
            <div class="space-y-1.5">
              ${parts.map(p => `
                <div class="p-2 rounded border border-current/15 flex items-center justify-between gap-2">
                  <div class="min-w-0">
                    <div class="font-semibold text-[11px] truncate">${p.name}</div>
                    <div class="text-[9px] opacity-65 truncate">${p.purpose || p.id}</div>
                  </div>
                  <button type="button" data-exp="${p.id}" class="r01-exp-btn px-2.5 py-1 rounded bg-carmesi hover:bg-pink-600 text-white font-semibold text-[10px] shrink-0">
                    STL
                  </button>
                </div>
              `).join('')}
            </div>
            <button id="r01-open-export-modal" type="button" class="w-full py-1.5 rounded border border-current/20 hover:border-cian text-[11px]">
              Diálogo completo (STL / OpenSCAD / JSON)
            </button>
          </div>

          ${st.enclosure?.enclosureType === 'circular_threaded' ? '' : `
          <div class="card-surface border rounded-lg p-2.5 space-y-2">
            <div class="text-[10px] font-bold uppercase tracking-wider text-cian">Cómo se arma</div>
            <div class="text-[9px] opacity-65">Los tornillos entran por la tapa posterior y roscan en alojamientos ciegos dentro de la frontal. El frente queda sin agujeros.</div>
            <button type="button" data-assembly="exploded" class="w-full py-1.5 rounded border border-current/20 text-[10px]">Ver recorrido de los tornillos</button>
            <button type="button" data-assembly="threads" class="w-full py-1.5 rounded border border-current/20 text-[10px]">Ver roscas por dentro</button>
            <button type="button" data-assembly="closed" class="w-full py-1.5 rounded border border-current/20 text-[10px]">Volver a la vista cerrada</button>
          </div>`}

          ${st.enclosure?.enclosureType === 'circular_threaded' ? '' : `
          <div class="card-surface border rounded-lg p-2.5 space-y-2">
            <div class="text-[10px] font-bold uppercase tracking-wider text-cian">Tornillería virtual · referencia</div>
            <div class="text-[9px] opacity-65">Cada STL es un modelo visual calculado con la unión. No sustituye un tornillo metálico ni se incluye en piezas impresas.</div>
            ${screwRows.map(s => `<div class="p-2 rounded border border-current/15 flex items-center justify-between gap-2"><div class="text-[10px]"><b>${s.name}</b><div>${s.quantity} × Ø${s.diameterMm} × ${s.lengthMm} mm · ${s.headType} · inserción ${s.insertionDepthMm} mm</div></div><button type="button" data-screw="${s.id}" class="r01-screw-stl px-2 py-1 rounded bg-cian/15 text-cian text-[10px]">STL ref.</button></div>`).join('')}
            <button id="r01-screw-bom" class="w-full py-1.5 rounded border border-current/20 text-[10px]">Descargar lista de tornillos (CSV)</button>
            <div class="text-[9px] opacity-55">Insertos, tuercas y arandelas: ampliación futura según selección de fijación.</div>
          </div>`}

          <div class="card-surface border rounded-lg p-2.5 space-y-2">
            <div class="text-[10px] font-bold uppercase tracking-wider text-violeta">Proyecto editable</div>
            <button id="r01-project-json" class="w-full py-1.5 rounded border border-current/20 text-[10px]">Descargar proyecto JSON</button>
            <button id="r01-project-zip" class="w-full py-1.5 rounded border border-current/20 text-[10px]">Descargar paquete completo ZIP</button>
          </div>

          <div class="card-surface border rounded-lg p-2.5 space-y-2">
            <div class="text-[10px] font-bold uppercase tracking-wider text-violeta dark:text-purple-300">Fabricación e Impresora (Opcional)</div>
            <label class="flex items-center justify-between text-[10px] cursor-pointer">
              <span>Usar perfil de impresora</span>
              <input id="r01-use-printer" type="checkbox" ${mfg.usePrinterProfile ? 'checked' : ''} class="accent-cian" />
            </label>
            <label class="flex items-center justify-between text-[10px] cursor-pointer">
              <span>Mostrar cama virtual 3D</span>
              <input id="r01-show-bed" type="checkbox" ${mfg.showBed ? 'checked' : ''} class="accent-cian" />
            </label>
            <label class="flex items-center justify-between text-[10px] cursor-pointer">
              <span>Mostrar grilla</span>
              <input id="r01-show-grid" type="checkbox" ${mfg.showGrid !== false ? 'checked' : ''} class="accent-cian" />
            </label>
            ${mfg.usePrinterProfile ? `
              <div class="pt-1 space-y-1.5 border-t border-current/10">
                <div class="text-[10px] font-semibold">${st.dfm.printerName} (${st.dfm.bedX}×${st.dfm.bedY}×${st.dfm.bedZ} mm)</div>
                <div class="text-[9px] opacity-70">Boquilla ${st.dfm.nozzle} mm · Material ${st.dfm.material}</div>
              </div>
            ` : '<div class="text-[9px] opacity-60">Diseñando y exportando sin dependencia de impresora.</div>'}
          </div>
        `;
        for (const btn of body.querySelectorAll('.r01-exp-btn')) {
          btn.addEventListener('click', () => root.App.exportSinglePartSTL(btn.dataset.exp));
        }
        body.querySelectorAll('.r01-screw-stl').forEach(btn => btn.addEventListener('click', () => root.App.exportScrewReferenceSTL(btn.dataset.screw)));
        document.getElementById('r01-screw-bom')?.addEventListener('click', () => root.App.exportScrewBOMCSV());
        body.querySelectorAll('[data-assembly]').forEach(btn => {
          btn.addEventListener('click', () => root.App.showAssembly(btn.dataset.assembly));
        });
        document.getElementById('r01-project-json').addEventListener('click', () => root.App.exportProjectJSON());
        document.getElementById('r01-project-zip').addEventListener('click', () => root.App.exportFullZIP());
        document.getElementById('r01-open-export-modal').addEventListener('click', () => root.App.openExportModal());
        document.getElementById('r01-use-printer').addEventListener('change', (e) => {
          applyStateChange(n => { n.manufacturing.usePrinterProfile = e.target.checked; });
        });
        document.getElementById('r01-show-bed').addEventListener('change', (e) => {
          applyStateChange(n => { n.manufacturing.showBed = e.target.checked; });
        });
        document.getElementById('r01-show-grid').addEventListener('change', (e) => {
          applyStateChange(n => { n.manufacturing.showGrid = e.target.checked; });
        });
      }
    }

    function renderHoleDraftBox(d) {
      const isCirc = api.getState()?.enclosure?.enclosureType === 'circular_threaded';
      const isCyl = d.face === 'cylindrical';
      return `
        <div id="r01-hole-draft-box" class="card-surface border border-cian/50 rounded-lg p-2.5 space-y-2">
          <div class="text-[10px] font-bold uppercase tracking-wider text-cian">Nueva Abertura (Previsualización)</div>
          <div class="grid grid-cols-2 gap-1.5">
            <div>
              <label class="text-[9px] opacity-75">Pieza</label>
              <select id="hd-target" class="cad-input text-[10px]">
                <option value="front_shell" ${d.target === 'front_shell' ? 'selected' : ''}>Carcasa Frontal</option>
                ${isCirc ? `<option value="center_body" ${d.target === 'center_body' ? 'selected' : ''}>Cuerpo Central</option>` : ''}
                <option value="back_cover" ${d.target === 'back_cover' ? 'selected' : ''}>Tapa Posterior</option>
              </select>
            </div>
            <div>
              <label class="text-[9px] opacity-75">Superficie</label>
              <select id="hd-face" class="cad-input text-[10px]">
                <option value="front" ${d.face === 'front' ? 'selected' : ''}>Frontal</option>
                <option value="back" ${d.face === 'back' ? 'selected' : ''}>Posterior</option>
                ${isCirc ? `<option value="cylindrical" ${d.face === 'cylindrical' ? 'selected' : ''}>Pared cilíndrica (ángulo/Z)</option>` : ''}
                <option value="top" ${d.face === 'top' ? 'selected' : ''}>Superior</option>
                <option value="bottom" ${d.face === 'bottom' ? 'selected' : ''}>Inferior</option>
                <option value="left" ${d.face === 'left' ? 'selected' : ''}>Izquierda</option>
                <option value="right" ${d.face === 'right' ? 'selected' : ''}>Derecha</option>
              </select>
            </div>
            <div class="col-span-2">
              <label class="text-[9px] opacity-75">Tipo de abertura</label>
              <select id="hd-type" class="cad-input text-[10px]">
                <option value="circle" ${d.type === 'circle' ? 'selected' : ''}>Circular</option>
                <option value="rect" ${d.type === 'rect' ? 'selected' : ''}>Rectangular</option>
                <option value="rounded_rect" ${d.type === 'rounded_rect' ? 'selected' : ''}>Rectangular redondeada</option>
                <option value="usbc" ${d.type === 'usbc' ? 'selected' : ''}>USB-C (configurable)</option>
              </select>
            </div>
            <div><label id="hd-u-lbl" class="text-[9px] opacity-75">${isCyl ? 'Ángulo (°)' : 'Pos U (mm)'}</label><input id="hd-u" type="number" step="${isCyl ? '5' : '0.5'}" value="${d.u}" class="cad-input" /></div>
            <div><label id="hd-v-lbl" class="text-[9px] opacity-75">${isCyl ? 'Pos Z (mm)' : 'Pos V (mm)'}</label><input id="hd-v" type="number" step="0.5" value="${d.v}" class="cad-input" /></div>
            <div><label class="text-[9px] opacity-75">${d.type === 'circle' ? 'Diámetro' : 'Ancho'} (mm)</label><input id="hd-w" type="number" step="0.5" min="1" value="${d.w}" class="cad-input" /></div>
            <div><label class="text-[9px] opacity-75">Alto (mm)</label><input id="hd-h" type="number" step="0.5" min="1" value="${d.h}" class="cad-input" /></div>
            <div><label class="text-[9px] opacity-75">Radio (mm)</label><input id="hd-r" type="number" step="0.2" min="0.1" value="${d.radius}" class="cad-input" /></div>
            <div><label class="text-[9px] opacity-75">Rotación (°)</label><input id="hd-rot" type="number" step="5" value="${d.rot}" class="cad-input" /></div>
          </div>
          <div class="grid grid-cols-2 gap-1.5 pt-1">
            <button id="hd-confirm" type="button" class="py-1.5 rounded bg-emerald-500 text-grafito font-bold text-[10px]">Confirmar</button>
            <button id="hd-cancel" type="button" class="py-1.5 rounded border border-current/25 text-[10px]">Cancelar</button>
          </div>
        </div>
      `;
    }

    function bindHoleDraftEvents() {
      const readDraft = () => {
        if (!holeDraft) return;
        holeDraft.target = document.getElementById('hd-target').value;
        holeDraft.face = document.getElementById('hd-face').value;
        holeDraft.type = document.getElementById('hd-type').value;
        holeDraft.u = parseFloat(document.getElementById('hd-u').value) || 0;
        holeDraft.v = parseFloat(document.getElementById('hd-v').value) || 0;
        holeDraft.w = parseFloat(document.getElementById('hd-w').value) || 8;
        holeDraft.h = parseFloat(document.getElementById('hd-h').value) || 8;
        holeDraft.radius = parseFloat(document.getElementById('hd-r').value) || 1.6;
        holeDraft.rot = parseFloat(document.getElementById('hd-rot').value) || 0;
        api.setHoleDraft(holeDraft);
      };
      for (const id of ['hd-target', 'hd-face', 'hd-type', 'hd-u', 'hd-v', 'hd-w', 'hd-h', 'hd-r', 'hd-rot']) {
        const control = document.getElementById(id);
        control.addEventListener('change', readDraft);
        if (control.type === 'number' || control.type === 'range') control.addEventListener('input', () => { if (control.value !== '' && Number.isFinite(Number(control.value))) readDraft(); });
      }
      document.getElementById('hd-confirm').addEventListener('click', () => {
        readDraft();
        const confirmed = structuredClone(holeDraft);
        holeDraft = null;
        api.setHoleDraft(null);
        selectedEntity = { kind: 'hole', id: confirmed.id };
        applyStateChange(n => { n.holes.push(confirmed); });
      });
      document.getElementById('hd-cancel').addEventListener('click', () => {
        holeDraft = null;
        api.setHoleDraft(null);
        renderLeftBody();
      });
    }

    function renderInspector() {
      const box = document.getElementById('r01-inspector-body');
      const badge = document.getElementById('r01-ctx-badge');
      const st = api.getState();
      const env = api.getEnv();

      if (activeWorkspace === 'joints' && jointDraft) {
        badge.textContent = 'Nueva unión';
        box.innerHTML = `
          <div class="card-surface border rounded-lg p-3 space-y-2">
            <div class="text-[10px] font-bold uppercase tracking-wider text-cian">Previsualizar unión atornillada</div>
            <div class="text-[9px] opacity-70">Carcasa frontal ↔ tapa posterior · eje Z</div>
            <label class="text-[9px] opacity-75">Nombre<input id="jd-name" value="${escapeHtml(jointDraft.name)}" class="cad-input mt-1" /></label>
            <div class="grid grid-cols-2 gap-2">
              <label class="text-[9px] opacity-75">X mm<input id="jd-x" type="number" step="0.5" value="${jointDraft.x}" class="cad-input mt-1" /></label>
              <label class="text-[9px] opacity-75">Y mm<input id="jd-y" type="number" step="0.5" value="${jointDraft.y}" class="cad-input mt-1" /></label>
              <label class="text-[9px] opacity-75">Tornillo mm<input id="jd-screw" type="number" step="0.5" value="${jointDraft.screwDia}" class="cad-input mt-1" /></label>
              <label class="text-[9px] opacity-75">Piloto mm<input id="jd-pilot" type="number" step="0.1" value="${jointDraft.pilotDia}" class="cad-input mt-1" /></label>
              <label class="text-[9px] opacity-75">Receptor mm<input id="jd-boss" type="number" step="0.2" value="${jointDraft.bossDia}" class="cad-input mt-1" /></label>
              <label class="text-[9px] opacity-75">Inserción mm<input id="jd-depth" type="number" step="0.5" value="${jointDraft.engagementDepth}" class="cad-input mt-1" /></label>
            </div>
            <div class="grid grid-cols-2 gap-2 pt-1">
              <button id="jd-confirm" type="button" class="py-2 rounded bg-cian text-grafito font-bold text-[10px]">Confirmar unión</button>
              <button id="jd-cancel" type="button" class="py-2 rounded border border-current/25 text-[10px]">Cancelar</button>
            </div>
          </div>
        `;
        const updatePreview = () => {
          if (!jointDraft) return;
          jointDraft = { ...jointDraft, name: document.getElementById('jd-name').value, x: Number(document.getElementById('jd-x').value), y: Number(document.getElementById('jd-y').value), screwDia: Number(document.getElementById('jd-screw').value), pilotDia: Number(document.getElementById('jd-pilot').value), bossDia: Number(document.getElementById('jd-boss').value), engagementDepth: Number(document.getElementById('jd-depth').value) };
          api.setJointDraft(jointDraft);
        };
        for (const id of ['jd-name', 'jd-x', 'jd-y', 'jd-screw', 'jd-pilot', 'jd-boss', 'jd-depth']) {
          const control = document.getElementById(id);
          control.addEventListener('change', updatePreview);
          if (control.type === 'number' || control.type === 'range') control.addEventListener('input', () => { if (control.value !== '' && Number.isFinite(Number(control.value))) updatePreview(); });
        }
        document.getElementById('jd-confirm').addEventListener('click', () => {
          const draft = { ...jointDraft, name: document.getElementById('jd-name').value, x: Number(document.getElementById('jd-x').value), y: Number(document.getElementById('jd-y').value), screwDia: Number(document.getElementById('jd-screw').value), pilotDia: Number(document.getElementById('jd-pilot').value), bossDia: Number(document.getElementById('jd-boss').value), engagementDepth: Number(document.getElementById('jd-depth').value) };
          jointDraft = null;
          api.setJointDraft(null);
          selectedEntity = { kind: 'joint', id: draft.id };
          applyStateChange(n => { n.joints.push(draft); });
        });
        document.getElementById('jd-cancel').addEventListener('click', () => { jointDraft = null; api.setJointDraft(null); selectedEntity = { kind: 'enclosure', id: 'enclosure' }; renderTree(); renderLeftBody(); renderInspector(); });
        return;
      }

      if (selectedEntity.kind === 'enclosure') {
        const enc = st.enclosure || {};
        const encType = enc.enclosureType === 'circular_threaded' ? 'circular_threaded' : 'square';
        const ct = st.circularThread || {};
        const cRep = api.getClosureReport?.();
        const dims = env ? [env.totalOuterW, env.totalOuterH, env.totalOuterD].map(v => Number(v.toFixed(2))) : [0, 0, 0];
        const bedWarn = st.manufacturing?.usePrinterProfile && env && (env.totalOuterW > st.dfm.bedX || env.totalOuterH > st.dfm.bedY || env.totalOuterD > st.dfm.bedZ)
          ? `Volumen (${env.totalOuterW.toFixed(1)}×${env.totalOuterH.toFixed(1)}×${env.totalOuterD.toFixed(1)} mm) excede la cama (${st.dfm.bedX}×${st.dfm.bedY}×${st.dfm.bedZ} mm).`
          : null;
        badge.textContent = encType === 'circular_threaded' ? 'Circular Roscada' : 'Carcasa Cuadrada';
        box.innerHTML = `
          <div class="card-surface border rounded-lg p-3 space-y-2.5">
            <div class="text-[10px] font-bold uppercase tracking-wider text-cian">Tipo de Carcasa</div>
            <select id="cad-enclosure-type" class="cad-input">
              <option value="square" ${encType === 'square' ? 'selected' : ''}>Carcasa cuadrada</option>
              <option value="circular_threaded" ${encType === 'circular_threaded' ? 'selected' : ''}>Carcasa circular con rosca</option>
            </select>
            <div class="grid grid-cols-3 gap-2">
              ${[['Ancho', 'w'], ['Alto', 'h'], ['Profundidad', 'd']].map(([label, key], i) => `<label class="text-[9px] opacity-75">${label} mm<input id="cad-dim-${key}" type="number" min="1" step="0.5" value="${dims[i]}" class="cad-input mt-1" /></label>`).join('')}
            </div>
            <label class="block text-[9px] opacity-75">Espesor de pared (mm)<input id="cad-wall" type="number" min="1.2" max="6" step="0.2" value="${st.dfm.wallThickness}" class="cad-input mt-1" /></label>
            ${encType === 'square' ? `
              <div class="border-t border-current/10 pt-2 space-y-1.5">
                <div class="text-[9px] font-bold uppercase tracking-wider opacity-80">Refuerzos Laterales</div>
                <div class="grid grid-cols-2 gap-1.5">
                  <label class="text-[9px] opacity-75">Long. máx. tramo (mm)<input id="cad-lat-span" type="number" min="4" max="24" step="0.5" value="${enc.lateralMaxSpanMm ?? 12}" class="cad-input mt-0.5" /></label>
                  <label class="text-[9px] opacity-75">Espesor refuerzo (mm)<input id="cad-lat-thick" type="number" min="1.5" max="6" step="0.2" value="${enc.lateralReinforcementMm ?? 3}" class="cad-input mt-0.5" /></label>
                  <label class="text-[9px] opacity-75">Redondeo trans. (mm)<input id="cad-lat-fillet" type="number" min="0.5" max="1.0" step="0.05" value="${enc.lateralFilletMm ?? 0.75}" class="cad-input mt-0.5" /></label>
                </div>
                ${cRep && cRep.enclosureType === 'square' ? `<div class="text-[9px] font-mono opacity-75">Apoyos: ${cRep.ribCount} por lado · Tramo máx: ${cRep.bayLenMm} mm</div>` : ''}
              </div>
            ` : `
              <div class="border-t border-current/10 pt-2 space-y-1.5">
                <div class="text-[9px] font-bold uppercase tracking-wider opacity-80">Rosca Perimetral Oculta</div>
                <div class="grid grid-cols-2 gap-1.5">
                  <label class="text-[9px] opacity-75">Paso (mm)<input id="cad-ct-pitch" type="number" min="1.5" max="6" step="0.25" value="${ct.pitchMm ?? 3.0}" class="cad-input mt-0.5" /></label>
                  <label class="text-[9px] opacity-75">Altura filete (mm)<input id="cad-ct-height" type="number" min="0.6" max="2.0" step="0.1" value="${ct.threadHeightMm ?? 1.1}" class="cad-input mt-0.5" /></label>
                  <label class="text-[9px] opacity-75">Holg. radial (mm)<input id="cad-ct-rclear" type="number" min="0.15" max="0.80" step="0.05" value="${ct.radialClearanceMm ?? 0.40}" class="cad-input mt-0.5" /></label>
                  <label class="text-[9px] opacity-75">Holg. axial (mm)<input id="cad-ct-aclear" type="number" min="0.10" max="0.60" step="0.05" value="${ct.axialClearanceMm ?? 0.25}" class="cad-input mt-0.5" /></label>
                  <label class="text-[9px] opacity-75">Vueltas útiles<input id="cad-ct-turns" type="number" min="1.5" max="4.0" step="0.5" value="${ct.turns ?? 2.5}" class="cad-input mt-0.5" /></label>
                  <label class="text-[9px] opacity-75">Esp. residual mín.<input id="cad-ct-reswall" type="number" min="2.0" max="4.0" step="0.2" value="${ct.minResidualWallMm ?? 2.4}" class="cad-input mt-0.5" /></label>
                </div>
                <div class="border-t border-current/10 pt-2 space-y-1.5">
                  <label class="flex items-center justify-between text-[10px] cursor-pointer">
                    <span>División modular en tres piezas</span>
                    <input id="cad-ct-modular" type="checkbox" ${ct.modularThreePiece ? 'checked' : ''} class="accent-cian" />
                  </label>
                  <label class="block text-[9px] opacity-75">Dividir al superar (mm)<input id="cad-ct-thresh" type="number" min="55" max="200" step="1" value="${ct.modularThresholdMm ?? 80}" class="cad-input mt-0.5" /></label>
                </div>
                ${cRep && cRep.enclosureType === 'circular_threaded' ? `<div class="text-[9px] font-mono opacity-80">ØExt ${cRep.outerDiaMm} mm · Acople ${cRep.engagementLenMm} mm · ${cRep.isThreePiece ? '3 piezas' : '2 piezas'} · cierre roscado · base plana</div>` : ''}
                ${cRep?.helicalTravel?.measured && !cRep.helicalTravel.passed ? `<div class="p-1.5 rounded bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[9px] leading-snug">Advertencia: la rosca solapa hasta ${(cRep.helicalTravel.maxIntersectionCm3 * 1000).toFixed(1)} mm³ en la entrada. No bloquea la exportación.</div>` : ''}
              </div>
            `}
            ${cRep && cRep.frontSeats ? `
              <div class="border-t border-current/10 pt-2 space-y-1.5">
                <div class="text-[9px] font-bold uppercase tracking-wider opacity-80">Asientos Frontales (LED / OLED)</div>
                <div class="grid grid-cols-2 gap-1.5">
                  <label class="text-[9px] opacity-75">Holg. radial LED (mm)<input id="cad-fs-led" type="number" min="0.1" max="1.2" step="0.05" value="${st.frontSeats?.ledRadialClearanceMm ?? 0.40}" class="cad-input mt-0.5" /></label>
                  <label class="text-[9px] opacity-75">Holg. OLED lado (mm)<input id="cad-fs-oled" type="number" min="0.1" max="1.2" step="0.05" value="${st.frontSeats?.oledSideClearanceMm ?? 0.35}" class="cad-input mt-0.5" /></label>
                  <label class="text-[9px] opacity-75">Altura soporte OLED (mm)<input id="cad-fs-oh" type="number" min="0.8" max="12" step="0.5" value="${st.frontSeats?.oledSupportHeightMm ?? 6}" class="cad-input mt-0.5" /></label>
                  <label class="text-[9px] opacity-75">Altura relieve (mm)<input id="cad-fs-h" type="number" min="0.8" max="4.5" step="0.1" value="${st.frontSeats?.reliefHeightMm ?? 2.0}" class="cad-input mt-0.5" /></label>
                  <label class="text-[9px] opacity-75">Espesor relieve (mm)<input id="cad-fs-t" type="number" min="0.8" max="3.6" step="0.1" value="${st.frontSeats?.reliefThicknessMm ?? 1.6}" class="cad-input mt-0.5" /></label>
                  <label class="text-[9px] opacity-75">Bisel entrada (mm)<input id="cad-fs-cham" type="number" min="0" max="1.2" step="0.1" value="${st.frontSeats?.leadInChamferMm ?? 0.5}" class="cad-input mt-0.5" /></label>
                  <label class="text-[9px] opacity-75">Redondeo (mm)<input id="cad-fs-fil" type="number" min="0" max="1.2" step="0.1" value="${st.frontSeats?.filletMm ?? 0.5}" class="cad-input mt-0.5" /></label>
                </div>
                ${(cRep.frontSeats.warnings || []).map(w => `<div class="p-1.5 rounded bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[9px] leading-snug">${escapeHtml(w)}</div>`).join('')}
              </div>
            ` : ''}
            <button id="cad-apply-dimensions" type="button" class="w-full py-2 rounded bg-cian text-grafito font-semibold text-[11px]">Aplicar y reconstruir</button>
            <div class="text-[9px] opacity-65">Cotas mostradas desde la última geometría reconstruida${api.getBuildStatus?.().failed ? ' (anterior conservada)' : ''}.</div>
          </div>
          ${bedWarn ? `<div class="p-2 rounded bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[10px]">${bedWarn}</div>` : ''}
          ${lastUiError ? `<div class="p-2 rounded bg-carmesi/15 border border-carmesi/40 text-carmesi text-[10px]">${escapeHtml(lastUiError)}</div>` : ''}
        `;
        document.getElementById('cad-enclosure-type').addEventListener('change', (e) => {
          const val = e.target.value === 'circular_threaded' ? 'circular_threaded' : 'square';
          applyStateChange(n => { n.enclosure.enclosureType = val; });
        });
        const read = id => Number(document.getElementById(id).value);
        const writeEnclosure = (n, changed) => {
            if (!changed || changed.startsWith('cad-dim-')) {
              n.enclosure.sizeMode = 'explicit';
              n.enclosure.width = read('cad-dim-w');
              n.enclosure.height = read('cad-dim-h');
              n.enclosure.depth = read('cad-dim-d');
            }
            n.dfm.wallThickness = read('cad-wall');
            if (n.enclosure.enclosureType === 'circular_threaded') {
              n.circularThread = n.circularThread || {};
              n.circularThread.pitchMm = read('cad-ct-pitch');
              n.circularThread.threadHeightMm = read('cad-ct-height');
              n.circularThread.radialClearanceMm = read('cad-ct-rclear');
              n.circularThread.axialClearanceMm = read('cad-ct-aclear');
              n.circularThread.turns = read('cad-ct-turns');
              n.circularThread.minResidualWallMm = read('cad-ct-reswall');
              n.circularThread.modularThreePiece = document.getElementById('cad-ct-modular').checked;
              n.circularThread.modularThresholdMm = read('cad-ct-thresh');
            } else {
              n.enclosure.lateralMaxSpanMm = read('cad-lat-span');
              n.enclosure.lateralReinforcementMm = read('cad-lat-thick');
              n.enclosure.lateralFilletMm = read('cad-lat-fillet');
            }
            if (document.getElementById('cad-fs-led')) {
              n.frontSeats = n.frontSeats || {};
              n.frontSeats.ledRadialClearanceMm = read('cad-fs-led');
              n.frontSeats.oledSideClearanceMm = read('cad-fs-oled');
              n.frontSeats.reliefHeightMm = read('cad-fs-h');
              n.frontSeats.oledSupportHeightMm = read('cad-fs-oh');
              n.frontSeats.reliefThicknessMm = read('cad-fs-t');
              n.frontSeats.leadInChamferMm = read('cad-fs-cham');
              n.frontSeats.filletMm = read('cad-fs-fil');
            }
        };
        document.getElementById('cad-apply-dimensions').addEventListener('click', () => applyStateChange(n => writeEnclosure(n)));
        bindLive([...box.querySelectorAll('input,select')].filter(c => c.id !== 'cad-enclosure-type'), 'cad-apply-dimensions', writeEnclosure);
        return;
      }

      if (selectedEntity.kind === 'joint') {
        const j = (st.joints || []).find(x => x.id === selectedEntity.id);
        if (!j) { selectedEntity = { kind: 'enclosure', id: 'enclosure' }; return renderInspector(); }
        const rep = api.getJointReports().find(r => r.id === j.id);
        badge.textContent = 'Unión';
        box.innerHTML = `
          <div class="card-surface border rounded-lg p-2.5 space-y-2">
            <div class="text-[10px] font-bold uppercase tracking-wider text-cian">Entidad Paramétrica de Unión</div>
            <input id="ji-name" type="text" value="${j.name}" class="cad-input font-semibold" />
            <div class="grid grid-cols-2 gap-1.5">
              <div><label class="text-[9px] opacity-75">Posición X (mm)</label><input id="ji-x" type="number" step="0.5" value="${j.x}" class="cad-input" /></div>
              <div><label class="text-[9px] opacity-75">Posición Y (mm)</label><input id="ji-y" type="number" step="0.5" value="${j.y}" class="cad-input" /></div>
              <div>
                <label class="text-[9px] opacity-75">Diámetro nominal</label>
                <select id="ji-screw" class="cad-input">
                  <option value="3.0" ${j.screwDia === 3.0 ? 'selected' : ''}>M3 (3.0 mm)</option>
                  <option value="4.0" ${j.screwDia === 4.0 ? 'selected' : ''}>M4 (4.0 mm)</option>
                  <option value="5.0" ${j.screwDia === 5.0 ? 'selected' : ''}>M5 (5.0 mm)</option>
                </select>
              </div>
              <div><label class="text-[9px] opacity-75">Holg. rosca radial (mm)</label><input id="ji-thread-clear" type="number" step="0.05" min="0.10" max="0.80" value="${(j.threadClearanceRadial ?? 0.40).toFixed(2)}" class="cad-input" /></div>
              <div><label class="text-[9px] opacity-75">Holg. rosca axial (mm)</label><input id="ji-thread-axial" type="number" step="0.05" min="0.05" max="0.60" value="${(j.threadClearanceAxial ?? 0.25).toFixed(2)}" class="cad-input" /></div>
              <div><label class="text-[9px] opacity-75">Holg. pasante radial</label><input id="ji-through-clear" type="number" step="0.05" min="0.10" max="0.80" value="${(j.throughClearanceRadial ?? 0.35).toFixed(2)}" class="cad-input" /></div>
              <div><label class="text-[9px] opacity-75">Comp. agujero (mm)</label><input id="ji-hole-comp" type="number" step="0.05" min="-0.20" max="0.60" value="${(j.holeCompensationMm ?? 0.00).toFixed(2)}" class="cad-input" /></div>
              <div><label class="text-[9px] opacity-75">Holg. axial fondo</label><input id="ji-axial-clear" type="number" step="0.05" min="0.20" max="3.00" value="${(j.axialBottomClearance ?? 0.50).toFixed(2)}" class="cad-input" /></div>
              <div><label class="text-[9px] opacity-75">Boquilla / extrusión</label><input id="ji-nozzle" type="number" step="0.05" min="0.20" max="1.00" value="${(st.dfm?.nozzle ?? 0.40).toFixed(2)}" class="cad-input" /></div>
              <div><label class="text-[9px] opacity-75">Ø Receptor (mm)</label><input id="ji-boss" type="number" step="0.2" value="${j.bossDia}" class="cad-input" /></div>
              <div><label class="text-[9px] opacity-75">Prof. rosca útil</label><input id="ji-depth" type="number" step="0.5" value="${j.engagementDepth}" class="cad-input" /></div>
              <div><label class="text-[9px] opacity-75">Bisel entrada (mm)</label><input id="ji-chamfer" type="number" step="0.1" min="0" max="2.5" value="${(j.chamferDepth ?? 1.0).toFixed(1)}" class="cad-input" /></div>
              <div><label class="text-[9px] opacity-75">Longitud tornillo</label><input id="ji-len-ro" type="text" readonly value="${rep && rep.screwLengthMm ? rep.screwLengthMm.toFixed(2) + ' mm' : '—'}" class="cad-input opacity-75" /></div>
              <div>
                <label class="text-[9px] opacity-75">Tipo refuerzo</label>
                <select id="ji-reinf-type" class="cad-input">
                  <option value="rib_dual" ${(j.reinforcement?.type || 'rib_dual') === 'rib_dual' ? 'selected' : ''}>Dos nervaduras</option>
                  <option value="rib_single" ${j.reinforcement?.type === 'rib_single' ? 'selected' : ''}>Nervadura única</option>
                  <option value="integrated" ${j.reinforcement?.type === 'integrated' ? 'selected' : ''}>Integrada al perfil</option>
                  <option value="none" ${j.reinforcement?.type === 'none' ? 'selected' : ''}>Sin refuerzo</option>
                </select>
              </div>
              <div><label class="text-[9px] opacity-75">Esp. refuerzo</label><input id="ji-reinf-thick" type="number" step="0.2" min="1.2" max="4.5" value="${j.reinforcement?.thickness ?? 2.2}" class="cad-input" /></div>
              <div class="col-span-2"><label class="text-[9px] opacity-75">Altura refuerzo (mm)</label><input id="ji-reinf-height" type="number" step="1" min="6" value="${j.reinforcement?.height ?? 24.0}" class="cad-input" /></div>
            </div>
            <label class="flex items-center justify-between text-[10px] cursor-pointer">
              <span>Seguir la esquina al cambiar el tamaño</span>
              <input id="ji-anchor" type="checkbox" ${j.cornerAnchor ? 'checked' : ''} class="accent-cian" />
            </label>
            <label class="flex items-center justify-between text-[10px] cursor-pointer">
              <span>Rebaje cabeza en tapa</span>
              <input id="ji-cb" type="checkbox" ${j.counterbore ? 'checked' : ''} class="accent-cian" />
            </label>
            <div class="grid grid-cols-2 gap-1.5 pt-1">
              <button id="ji-apply" type="button" class="py-1.5 rounded bg-cian text-grafito font-bold text-[10px]">Aplicar cambios</button>
              <button id="ji-delete" type="button" class="py-1.5 rounded bg-carmesi/20 text-carmesi font-semibold text-[10px]">Eliminar unión</button>
            </div>
          </div>
          ${rep ? `
            <div class="card-surface border rounded-lg p-2.5 space-y-1 text-[10px] font-mono">
              <div class="font-sans font-bold text-[10px] uppercase tracking-wider opacity-80">Rosca FDM &amp; Recorrido Helicoidal</div>
              <div>Rosca: M${rep.screwDia} · Paso ${rep.pitchMm} mm · Núcleo ${rep.coreDiaMm} mm</div>
              <div>Holgura rosca: ${rep.threadClearanceRadial.toFixed(2)} mm radial (${rep.threadClearanceDiametral.toFixed(2)} mm diam.)</div>
              <div>Pasante tapa: ${rep.throughHoleDia.toFixed(2)} mm · Esp. receptor: ${rep.receptorRadialWallMm.toFixed(2)} mm</div>
              <div>Espesor residual fondo: ${rep.residualWallMm.toFixed(2)} mm (holg. ${rep.axialBottomClearance.toFixed(2)} mm)</div>
              <div>Rebaje cabeza: ${rep.counterboreActive ? `Sí (${rep.counterboreDia.toFixed(2)} mm)` : 'Superficie plana'}</div>
              ${rep.helicalTravel?.measured
                ? `<div class="${rep.helicalTravel.passed ? 'text-emerald-400' : 'text-amber-400'}">Recorrido helicoidal: ${rep.helicalTravel.passed ? 'sin solape' : 'ADVERTENCIA, solape'} (máx ${(rep.helicalTravel.maxIntersectionCm3 * 1000).toFixed(1)} mm³)</div>`
                : '<div class="text-amber-400">Recorrido helicoidal: no verificado (agujero piloto liso, sin rosca modelada)</div>'}
              ${rep.reinforcement ? `<div>Refuerzo: ${rep.reinforcement.type} (${rep.reinforcement.thickness}×${rep.reinforcement.height} mm)</div>` : ''}
            </div>
          ` : ''}
        `;
        const writeJoint = (n, changed) => {
            const target = n.joints.find(x => x.id === j.id);
            if (!target) return;
            target.name = document.getElementById('ji-name').value;
            target.x = parseFloat(document.getElementById('ji-x').value);
            target.y = parseFloat(document.getElementById('ji-y').value);
            // Mover a mano suelta el anclaje; marcar la casilla lo fija en la posición actual.
            const moved = Math.abs(target.x - j.x) > 0.001 || Math.abs(target.y - j.y) > 0.001;
            const anchor = document.getElementById('ji-anchor').checked;
            if (!anchor || (moved && j.cornerAnchor)) delete target.cornerAnchor;
            else if (moved || !j.cornerAnchor) window.Rebuild01Core.anchorJointToCorner(target, n, api.getEnv());
            target.screwDia = parseFloat(document.getElementById('ji-screw').value);
            target.threadClearanceRadial = parseFloat(document.getElementById('ji-thread-clear').value);
            target.threadClearanceAxial = parseFloat(document.getElementById('ji-thread-axial').value);
            target.throughClearanceRadial = parseFloat(document.getElementById('ji-through-clear').value);
            target.holeCompensationMm = parseFloat(document.getElementById('ji-hole-comp').value);
            target.axialBottomClearance = parseFloat(document.getElementById('ji-axial-clear').value);
            n.dfm.nozzle = parseFloat(document.getElementById('ji-nozzle').value);
            target.chamferDepth = parseFloat(document.getElementById('ji-chamfer').value);
            target.bossDia = parseFloat(document.getElementById('ji-boss').value);
            target.engagementDepth = parseFloat(document.getElementById('ji-depth').value);
            target.counterbore = document.getElementById('ji-cb').checked;
            target.reinforcement = {
              type: document.getElementById('ji-reinf-type').value,
              thickness: parseFloat(document.getElementById('ji-reinf-thick').value),
              height: parseFloat(document.getElementById('ji-reinf-height').value)
            };
            if (document.getElementById('cad-fs-led')) {
              n.frontSeats = n.frontSeats || {};
              n.frontSeats.ledRadialClearanceMm = read('cad-fs-led');
              n.frontSeats.oledSideClearanceMm = read('cad-fs-oled');
              n.frontSeats.reliefHeightMm = read('cad-fs-h');
              n.frontSeats.reliefThicknessMm = read('cad-fs-t');
              n.frontSeats.leadInChamferMm = read('cad-fs-cham');
              n.frontSeats.filletMm = read('cad-fs-fil');
            }
        };
        document.getElementById('ji-apply').addEventListener('click', () => applyStateChange(n => writeJoint(n)));
        bindLive(box.querySelectorAll('input,select'), 'ji-apply', writeJoint);
        document.getElementById('ji-delete').addEventListener('click', () => {
          selectedEntity = { kind: 'enclosure', id: 'enclosure' };
          applyStateChange(n => { n.joints = n.joints.filter(x => x.id !== j.id); });
        });
        return;
      }

      if (selectedEntity.kind === 'mount') {
        const m = (st.screwlessMounts || []).find(x => x.id === selectedEntity.id);
        if (!m) { selectedEntity = { kind: 'enclosure', id: 'enclosure' }; return renderInspector(); }
        const rep = (api.getScrewlessReport?.() || []).find(r => r.id === m.id);
        const gMode = api.getGizmoMode?.() || 'translate';
        const p3 = (m.positionMode === 'free' && m.pos3d) ? m.pos3d : (root.ScrewlessMounts && env ? root.ScrewlessMounts.syncFreeTransformFromSurface(root.THREE, m, env, st).pos3d : { x: 0, y: 0, z: 0 });
        const r3 = (m.positionMode === 'free' && m.rot3d) ? m.rot3d : (root.ScrewlessMounts && env ? root.ScrewlessMounts.syncFreeTransformFromSurface(root.THREE, m, env, st).rot3d : { x: 0, y: 0, z: 0 });
        const anc = m.anchor || { mode: 'direct', surface: m.surface || 'interior_front', widthMm: 8.0, thicknessMm: 2.5, baseFilletMm: 0.8, triangularGusset: false, gussetThicknessMm: 2.0, gussetLengthMm: 6.0 };
        const ancSpec = root.ScrewlessMounts && env ? root.ScrewlessMounts.computeAnchorSpec(root.THREE, m, env, st) : { separationMm: 0 };
        const isExtended = anc.mode === 'extended';
        const mountNumber = (id, label, value, min, max, step) => `<label class="text-[9px] opacity-75">${label}<input id="${id}" type="number" inputmode="decimal" lang="es-CO" step="${step}" min="${min}" max="${max}" value="${value}" class="cad-input font-mono tabular-nums" /></label>`;
        const mountCheck = (id, label, checked) => `<label class="flex items-center gap-1 text-[9px] cursor-pointer"><input id="${id}" type="checkbox" ${checked ? 'checked' : ''} class="accent-cian" /><span>${label}</span></label>`;
        const geometryFields = {
          l_bracket: [
            mountNumber('mi-st', 'Espesor del soporte (mm)', m.supportThickness ?? 2.0, 0.8, 5, 0.2),
            mountNumber('mi-len', 'Brazo principal (mm)', m.length ?? 8.0, 3, 40, 0.5),
            mountNumber('mi-arm2', 'Segundo brazo (mm)', m.arm2Length ?? 6.0, 3, 40, 0.5),
            mountNumber('mi-h', 'Altura (mm)', m.height ?? 4.0, 1.5, 25, 0.5),
            mountNumber('mi-cham', 'Bisel de entrada (mm)', m.leadInChamfer ?? 0.6, 0, 1.5, 0.1),
            mountNumber('mi-fil', 'Redondeo de base (mm)', m.baseFillet ?? 0.8, 0, 1.8, 0.1)
          ],
          u_guide: [
            mountNumber('mi-st', 'Espesor del riel (mm)', m.supportThickness ?? 2.0, 0.8, 5, 0.2),
            mountNumber('mi-len', 'Longitud de guía (mm)', m.length ?? 18.0, 4, 80, 0.5),
            mountNumber('mi-h', 'Altura (mm)', m.height ?? 5.5, 2, 20, 0.5),
            mountNumber('mi-pcbt', 'Espesor PCB (mm)', m.pcbThickness ?? 1.6, 0.6, 4, 0.1),
            mountNumber('mi-pcbc', 'Holgura PCB por lado (mm)', m.pcbClearance ?? 0.35, 0.1, 1, 0.05),
            mountNumber('mi-solder', 'Holgura de soldadura (mm)', m.solderClearance ?? 1.5, 0, 6, 0.1),
            mountCheck('mi-endstop', 'Tope de extremo', m.endStop !== false),
            mountNumber('mi-fil', 'Redondeo de base (mm)', m.baseFillet ?? 0.8, 0, 1.8, 0.1)
          ],
          flat_pin: [
            mountNumber('mi-st', 'Espesor de paredes (mm)', m.supportThickness ?? 2.0, 0.8, 5, 0.2),
            mountNumber('mi-pin-length', 'Longitud del pasador (mm)', m.pinLength ?? 12.0, 6, 40, 0.5),
            mountNumber('mi-pin-width', 'Ancho del pasador (mm)', m.pinWidth ?? 5.5, 3, 16, 0.5),
            mountNumber('mi-pint', 'Espesor del pasador (mm)', m.pinThickness ?? 2.5, 1.4, 5, 0.1),
            mountNumber('mi-pinc', 'Holgura por lado (mm)', m.pinClearance ?? 0.4, 0.15, 1, 0.05),
            mountNumber('mi-pull-tab', 'Longitud de pestaña (mm)', m.pullTabLen ?? 4.5, 2.5, 10, 0.5),
            mountNumber('mi-detent', 'Resalto de retención (mm)', m.detentBump ?? 0.35, 0.15, 0.7, 0.05),
            mountNumber('mi-cham', 'Bisel de entrada (mm)', m.leadInChamfer ?? 0.6, 0, 1.5, 0.1),
            mountNumber('mi-fil', 'Redondeo de base (mm)', m.baseFillet ?? 0.8, 0, 1.8, 0.1)
          ],
          curved_retainer: [
            mountNumber('mi-st', 'Espesor del retenedor (mm)', m.supportThickness ?? 2.0, 0.8, 5, 0.2),
            mountNumber('mi-dia', 'Diámetro de referencia (mm)', m.diameter ?? 45, 10, 120, 0.5),
            mountNumber('mi-cov', 'Cobertura angular (°)', m.coverageDeg ?? 45, 12, 140, 1),
            mountNumber('mi-h', 'Altura (mm)', m.height ?? 3.2, 1.5, 15, 0.5),
            mountNumber('mi-rclear', 'Holgura radial (mm)', m.radialClearance ?? 0.4, 0.1, 1.2, 0.05),
            mountCheck('mi-lock', 'Seguro curvo', m.includeLockPin)
          ]
        };
        const typeFields = geometryFields[m.type] || geometryFields.l_bracket;
        badge.textContent = 'Soporte 3D';
        box.innerHTML = `
          <div class="card-surface border rounded-lg p-2.5 space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-[10px] font-bold uppercase tracking-wider text-cian">Soporte Sin Tornillos</span>
              <div class="flex gap-1">
                <button id="mi-gizmo-tr" type="button" class="px-1.5 py-0.5 rounded text-[9px] font-semibold ${gMode === 'translate' ? 'bg-cian text-grafito' : 'border border-current/20'}">Trasladar (G)</button>
                <button id="mi-gizmo-rot" type="button" class="px-1.5 py-0.5 rounded text-[9px] font-semibold ${gMode === 'rotate' ? 'bg-cian text-grafito' : 'border border-current/20'}">Rotar (R)</button>
              </div>
            </div>
            <input id="mi-name" type="text" value="${escapeHtml(m.name)}" class="cad-input font-semibold" />
            <div class="grid grid-cols-2 gap-1.5">
              <label class="text-[9px] opacity-75">Tipo
                <select id="mi-type" class="cad-input">
                  <option value="l_bracket" ${m.type === 'l_bracket' ? 'selected' : ''}>Apoyo en L</option>
                  <option value="u_guide" ${m.type === 'u_guide' ? 'selected' : ''}>Guía en U</option>
                  <option value="flat_pin" ${m.type === 'flat_pin' ? 'selected' : ''}>Pasador plano</option>
                  <option value="curved_retainer" ${m.type === 'curved_retainer' ? 'selected' : ''}>Retenedor curvo</option>
                </select>
              </label>
              <label class="text-[9px] opacity-75">Pieza destino
                <select id="mi-target" class="cad-input">
                  <option value="front_shell" ${m.target === 'front_shell' ? 'selected' : ''}>Frontal</option>
                  <option value="back_cover" ${m.target === 'back_cover' ? 'selected' : ''}>Posterior</option>
                  <option value="center_body" ${m.target === 'center_body' ? 'selected' : ''}>Central</option>
                  <option value="seismic_base" ${m.target === 'seismic_base' ? 'selected' : ''}>Base</option>
                </select>
              </label>
              <label class="text-[9px] opacity-75 col-span-2">Modo de posicionamiento
                <select id="mi-pos-mode" class="cad-input">
                  <option value="surface" ${m.positionMode !== 'free' ? 'selected' : ''}>Superficie interior (U/V)</option>
                  <option value="free" ${m.positionMode === 'free' ? 'selected' : ''}>Libre tridimensional (X/Y/Z)</option>
                </select>
              </label>
              ${m.positionMode !== 'free' ? `
                <label class="text-[9px] opacity-75 col-span-2">Superficie interior
                  <select id="mi-surface" class="cad-input">
                    <option value="interior_front" ${m.surface === 'interior_front' ? 'selected' : ''}>Interior frontal</option>
                    <option value="interior_back" ${m.surface === 'interior_back' ? 'selected' : ''}>Interior posterior</option>
                    <option value="interior_bottom" ${m.surface === 'interior_bottom' ? 'selected' : ''}>Interior fondo</option>
                    <option value="interior_left" ${m.surface === 'interior_left' ? 'selected' : ''}>Interior izquierda</option>
                    <option value="interior_right" ${m.surface === 'interior_right' ? 'selected' : ''}>Interior derecha</option>
                    <option value="interior_top" ${m.surface === 'interior_top' ? 'selected' : ''}>Interior superior</option>
                  </select>
                </label>
                <label class="text-[9px] opacity-75">U (mm)<input id="mi-u" type="number" inputmode="decimal" lang="es-CO" step="0.5" value="${m.u}" class="cad-input" /></label>
                <label class="text-[9px] opacity-75">V (mm)<input id="mi-v" type="number" inputmode="decimal" lang="es-CO" step="0.5" value="${m.v}" class="cad-input" /></label>
                <label class="text-[9px] opacity-75 col-span-2">Rotación (°)<input id="mi-rot" type="number" step="15" value="${m.rotDeg}" class="cad-input" /></label>
              ` : ''}
              <div class="col-span-2 border-t border-current/10 pt-1.5 grid grid-cols-3 gap-1">
                <label class="text-[9px] opacity-75">X (mm)<input id="mi-x" type="number" inputmode="decimal" lang="es-CO" step="0.5" value="${p3.x}" class="cad-input font-mono" /></label>
                <label class="text-[9px] opacity-75">Y (mm)<input id="mi-y" type="number" inputmode="decimal" lang="es-CO" step="0.5" value="${p3.y}" class="cad-input font-mono" /></label>
                <label class="text-[9px] opacity-75">Z (mm)<input id="mi-z" type="number" inputmode="decimal" lang="es-CO" step="0.5" value="${p3.z}" class="cad-input font-mono" /></label>
                <label class="text-[9px] opacity-75">Rot X (°)<input id="mi-rx" type="number" step="5" value="${r3.x}" class="cad-input font-mono" /></label>
                <label class="text-[9px] opacity-75">Rot Y (°)<input id="mi-ry" type="number" step="5" value="${r3.y}" class="cad-input font-mono" /></label>
                <label class="text-[9px] opacity-75">Rot Z (°)<input id="mi-rz" type="number" step="5" value="${r3.z}" class="cad-input font-mono" /></label>
              </div>
              ${typeFields.join('')}
            </div>
            <div class="border-t border-current/10 pt-2 space-y-1.5">
              <div class="text-[9px] font-bold uppercase tracking-wider text-amber-400">Anclaje</div>
              <div class="grid grid-cols-2 gap-1.5">
                <label class="text-[9px] opacity-75">Tipo
                  <select id="mi-anc-mode" class="cad-input">
                    <option value="direct" ${anc.mode !== 'extended' ? 'selected' : ''}>Directo</option>
                    <option value="extended" ${anc.mode === 'extended' ? 'selected' : ''}>Prolongado</option>
                  </select>
                </label>
                <label class="text-[9px] opacity-75">Superficie destino
                  <select id="mi-anc-surface" class="cad-input">
                    <option value="interior_front" ${anc.surface === 'interior_front' ? 'selected' : ''}>Int. frontal</option>
                    <option value="interior_back" ${anc.surface === 'interior_back' ? 'selected' : ''}>Int. posterior</option>
                    <option value="interior_bottom" ${anc.surface === 'interior_bottom' ? 'selected' : ''}>Int. fondo</option>
                    <option value="interior_left" ${anc.surface === 'interior_left' ? 'selected' : ''}>Int. izquierda</option>
                    <option value="interior_right" ${anc.surface === 'interior_right' ? 'selected' : ''}>Int. derecha</option>
                    <option value="interior_top" ${anc.surface === 'interior_top' ? 'selected' : ''}>Int. superior</option>
                  </select>
                </label>
                <label class="text-[9px] opacity-75">Separación (mm)<input id="mi-anc-sep" type="number" step="0.5" min="0" value="${Number(ancSpec.separationMm || 0).toFixed(2)}" class="cad-input font-mono" /></label>
                <label class="text-[9px] opacity-75">Ancho (mm)<input id="mi-anc-w" type="number" step="0.5" min="2" max="30" value="${anc.widthMm ?? 8.0}" class="cad-input" /></label>
                <label class="text-[9px] opacity-75">Espesor (mm)<input id="mi-anc-t" type="number" step="0.2" min="0.8" max="12" value="${anc.thicknessMm ?? 2.5}" class="cad-input" /></label>
                <label class="text-[9px] opacity-75">Redondeo base<input id="mi-anc-fil" type="number" step="0.1" min="0" max="2.5" value="${anc.baseFilletMm ?? 0.8}" class="cad-input" /></label>
                <label class="flex items-center gap-1 text-[9px] col-span-2 cursor-pointer"><input id="mi-anc-gusset" type="checkbox" ${anc.triangularGusset ? 'checked' : ''} class="accent-cian" /><span>Refuerzo triangular</span></label>
                <label class="text-[9px] opacity-75">Esp. refuerzo<input id="mi-anc-gt" type="number" step="0.2" min="0.8" max="8" value="${anc.gussetThicknessMm ?? 2.0}" class="cad-input" /></label>
                <label class="text-[9px] opacity-75">Long. refuerzo<input id="mi-anc-gl" type="number" step="0.5" min="2" max="20" value="${anc.gussetLengthMm ?? 6.0}" class="cad-input" /></label>
              </div>
              <div class="grid grid-cols-2 gap-1.5">
                <button id="mi-anc-reanchor" type="button" class="py-1 rounded border border-amber-400/50 text-amber-300 font-semibold text-[9px]">Reanclar</button>
                <button id="mi-anc-remove" type="button" class="py-1 rounded border border-current/20 text-[9px]">Quitar prolongación</button>
              </div>
            </div>
            <div class="grid grid-cols-3 gap-1.5 pt-1">
              <button id="mi-apply" type="button" class="py-1.5 rounded bg-cian text-grafito font-bold text-[10px]">Aplicar</button>
              <button id="mi-dup" type="button" class="py-1.5 rounded border border-cian/40 text-cian font-semibold text-[10px]">Duplicar</button>
              <button id="mi-del" type="button" class="py-1.5 rounded bg-carmesi/20 text-carmesi font-semibold text-[10px]">Eliminar</button>
            </div>
          </div>
          ${rep ? `<div class="card-surface border rounded-lg p-2 text-[10px] font-mono space-y-0.5">
            <div>Contacto vol.: ${rep.contactVolMm3} mm³ · Anclaje: ${rep.anchorMode} (${rep.separationMm} mm)</div>
            <div>Trayectoria: ${rep.trajectory?.valid ? 'OK' : 'BLOQ'} · Pasador ind.: ${rep.hasIndependentPin ? 'Sí' : 'No'}</div>
            ${(rep.warnings || []).map(w => `<div class="text-amber-400">${escapeHtml(w)}</div>`).join('')}
          </div>` : ''}
          ${lastUiError ? `<div class="p-2 rounded bg-carmesi/15 border border-carmesi/40 text-carmesi text-[10px]">${escapeHtml(lastUiError)}</div>` : ''}
        `;
        const read = id => {
          const el = document.getElementById(id);
          if (!el) return undefined;
          const raw = String(el.value ?? '').trim().replace(',', '.');
          if (!raw || raw === '-' || raw === '.') return undefined;
          const value = Number(raw);
          return Number.isFinite(value) ? value : undefined;
        };
        const contextualIds = new Set([
          'mi-name', 'mi-type', 'mi-target', 'mi-pos-mode', 'mi-anc-mode',
          ...(m.positionMode === 'free' ? ['mi-x', 'mi-y', 'mi-z', 'mi-rx', 'mi-ry', 'mi-rz'] : ['mi-surface', 'mi-u', 'mi-v', 'mi-rot']),
          ...typeFields.join('').matchAll(/id="(mi-[^"]+)"/g).map(match => match[1]),
          ...(isExtended ? ['mi-anc-surface', 'mi-anc-sep', 'mi-anc-w', 'mi-anc-t', 'mi-anc-fil', 'mi-anc-gusset', 'mi-anc-reanchor', 'mi-anc-remove'] : []),
          ...(isExtended && anc.triangularGusset ? ['mi-anc-gt', 'mi-anc-gl'] : [])
        ]);
        for (const el of box.querySelectorAll('input[id^="mi-"],select[id^="mi-"]')) {
          el.closest('label')?.classList.toggle('hidden', !contextualIds.has(el.id));
          if (el.id === 'mi-anc-reanchor' || el.id === 'mi-anc-remove') el.classList.toggle('hidden', !contextualIds.has(el.id));
        }
        const refreshContext = (focusId) => {
          applyStateChange(n => writeMount(n, focusId));
          document.getElementById(focusId)?.focus();
        };
        document.getElementById('mi-gizmo-tr').addEventListener('click', () => { api.setGizmoMode?.('translate'); renderInspector(); });
        document.getElementById('mi-gizmo-rot').addEventListener('click', () => { api.setGizmoMode?.('rotate'); renderInspector(); });
        document.getElementById('mi-pos-mode').addEventListener('change', (e) => {
          const newMode = e.target.value;
          applyStateChange(n => {
            const t = n.screwlessMounts.find(x => x.id === m.id);
            if (!t) return;
            if (newMode === 'free' && t.positionMode !== 'free' && root.ScrewlessMounts && env) {
              const synced = root.ScrewlessMounts.syncFreeTransformFromSurface(root.THREE, t, env, n);
              t.pos3d = synced.pos3d;
              t.rot3d = synced.rot3d;
            }
            t.positionMode = newMode;
          });
        });
        document.getElementById('mi-type').addEventListener('change', () => refreshContext('mi-type'));
        document.getElementById('mi-anc-mode').addEventListener('change', () => refreshContext('mi-anc-mode'));
        document.getElementById('mi-anc-gusset').addEventListener('change', () => refreshContext('mi-anc-gusset'));
        const writeMount = (n, changed) => {
            const t = n.screwlessMounts.find(x => x.id === m.id);
            if (!t) return;
            const value = (id) => document.getElementById(id)?.value;
            const number = (id) => read(id);
            if (!changed || changed === 'mi-name') t.name = value('mi-name');
            if (!changed || changed === 'mi-type') t.type = value('mi-type');
            if (!changed || changed === 'mi-target') t.target = value('mi-target');
            if (!changed || changed === 'mi-pos-mode') t.positionMode = value('mi-pos-mode');
            const surfaceEdit = !changed || ['mi-surface', 'mi-u', 'mi-v', 'mi-rot'].includes(changed);
            const freeEdit = ['mi-x', 'mi-y', 'mi-z', 'mi-rx', 'mi-ry', 'mi-rz'].includes(changed);
            if (surfaceEdit && document.getElementById('mi-surface')) {
              if (!changed || changed === 'mi-surface') t.surface = value('mi-surface');
              if (!changed || changed === 'mi-u') t.u = number('mi-u');
              if (!changed || changed === 'mi-v') t.v = number('mi-v');
              if (!changed || changed === 'mi-rot') t.rotDeg = number('mi-rot');
              if (changed) t.positionMode = 'surface';
            }
            if (!changed || freeEdit) {
              const nx = read('mi-x'), ny = read('mi-y'), nz = read('mi-z');
              const nrx = read('mi-rx'), nry = read('mi-ry'), nrz = read('mi-rz');
              if (freeEdit || nx !== p3.x || ny !== p3.y || nz !== p3.z || nrx !== r3.x || nry !== r3.y || nrz !== r3.z) {
                t.positionMode = 'free';
              }
              t.pos3d = { x: nx, y: ny, z: nz };
              t.rot3d = { x: nrx, y: nry, z: nrz };
            }
            const fieldMap = { 'mi-st':'supportThickness', 'mi-cham':'leadInChamfer', 'mi-fil':'baseFillet', 'mi-len':'length', 'mi-arm2':'arm2Length', 'mi-h':'height', 'mi-pcbt':'pcbThickness', 'mi-pcbc':'pcbClearance', 'mi-solder':'solderClearance', 'mi-pin-length':'pinLength', 'mi-pin-width':'pinWidth', 'mi-pint':'pinThickness', 'mi-pinc':'pinClearance', 'mi-pull-tab':'pullTabLen', 'mi-detent':'detentBump', 'mi-dia':'diameter', 'mi-cov':'coverageDeg', 'mi-rclear':'radialClearance' };
            if (!changed || fieldMap[changed]) {
              const ids = changed ? [changed] : [...typeFields.join('').matchAll(/id="(mi-[^"]+)"/g)].map(match => match[1]);
              for (const id of ids) if (fieldMap[id]) { const v = number(id); if (v !== undefined) t[fieldMap[id]] = v; }
            }
            if (!changed || changed === 'mi-endstop') t.endStop = document.getElementById('mi-endstop')?.checked ?? t.endStop;
            if (!changed || changed === 'mi-lock') t.includeLockPin = document.getElementById('mi-lock')?.checked ?? t.includeLockPin;
            t.anchor = t.anchor || {};
            if (!changed || changed === 'mi-anc-mode') t.anchor.mode = value('mi-anc-mode');
            if (!changed || changed === 'mi-anc-surface') t.anchor.surface = value('mi-anc-surface');
            for (const [id, key] of [['mi-anc-w','widthMm'],['mi-anc-t','thicknessMm'],['mi-anc-fil','baseFilletMm'],['mi-anc-gt','gussetThicknessMm'],['mi-anc-gl','gussetLengthMm']]) if ((!changed || changed === id) && number(id) !== undefined) t.anchor[key] = number(id);
            if (!changed || changed === 'mi-anc-gusset') t.anchor.triangularGusset = document.getElementById('mi-anc-gusset').checked;
            const reqSep = read('mi-anc-sep');
            if (t.anchor.mode === 'extended' && (!changed || changed === 'mi-anc-sep') && Number.isFinite(reqSep) && Math.abs(reqSep - (changed ? root.ScrewlessMounts.computeAnchorSpec(root.THREE, t, env, n).separationMm : ancSpec.separationMm)) > 0.05 && root.ScrewlessMounts && env) {
              if (t.positionMode !== 'free') {
                const synced = root.ScrewlessMounts.syncFreeTransformFromSurface(root.THREE, t, env, n);
                t.pos3d = synced.pos3d; t.rot3d = synced.rot3d; t.positionMode = 'free';
              }
              const sp = root.ScrewlessMounts.computeAnchorSpec(root.THREE, t, env, n);
              const np = sp.wallPt.clone().addScaledVector(sp.wallNormal, reqSep);
              t.pos3d = { x: Number(np.x.toFixed(2)), y: Number(np.y.toFixed(2)), z: Number(np.z.toFixed(2)) };
            }
            // Mantener coherentes los campos que dependen del editado.
            if (changed && root.ScrewlessMounts && env) {
              const shown = t.positionMode === 'free' ? t : root.ScrewlessMounts.syncFreeTransformFromSurface(root.THREE, t, env, n);
              for (const axis of ['x', 'y', 'z']) { setField('mi-' + axis, shown.pos3d[axis]); setField('mi-r' + axis, shown.rot3d[axis]); }
              setField('mi-pos-mode', t.positionMode);
              showSurfaceFields(t.positionMode !== 'free');
              if (t.anchor.mode === 'extended') setField('mi-anc-sep', root.ScrewlessMounts.computeAnchorSpec(root.THREE, t, env, n).separationMm.toFixed(2));
            }
        };
        document.getElementById('mi-apply').addEventListener('click', () => applyStateChange(n => writeMount(n)));
        bindLive([...box.querySelectorAll('input,select')].filter(c => !['mi-pos-mode','mi-type','mi-anc-mode','mi-anc-gusset'].includes(c.id)), 'mi-apply', writeMount, { validateOnlyChanged: true });
        document.getElementById('mi-anc-reanchor').addEventListener('click', () => {
          applyStateChange(n => {
            const t = n.screwlessMounts.find(x => x.id === m.id);
            if (!t) return;
            t.anchor = t.anchor || {};
            t.anchor.mode = 'extended';
            t.anchor.surface = document.getElementById('mi-anc-surface').value;
            t.anchor.widthMm = read('mi-anc-w');
            t.anchor.thicknessMm = read('mi-anc-t');
            t.anchor.baseFilletMm = read('mi-anc-fil');
            t.anchor.triangularGusset = document.getElementById('mi-anc-gusset').checked;
            t.anchor.gussetThicknessMm = read('mi-anc-gt');
            t.anchor.gussetLengthMm = read('mi-anc-gl');
          });
        });
        document.getElementById('mi-anc-remove').addEventListener('click', () => {
          applyStateChange(n => {
            const t = n.screwlessMounts.find(x => x.id === m.id);
            if (!t) return;
            t.anchor = t.anchor || {};
            t.anchor.mode = 'direct';
          });
        });
        document.getElementById('mi-dup').addEventListener('click', () => {
          const copy = structuredClone(m);
          copy.id = 'mnt_' + Math.random().toString(36).slice(2, 7);
          copy.name = m.name + ' (copia)';
          copy.u = Number(m.u) + 4;
          applyStateChange(n => { n.screwlessMounts.push(copy); });
          if (!lastUiError) root.App.selectItem('mount', copy.id);
        });
        document.getElementById('mi-del').addEventListener('click', () => {
          selectedEntity = { kind: 'enclosure', id: 'enclosure' };
          applyStateChange(n => { n.screwlessMounts = n.screwlessMounts.filter(x => x.id !== m.id); });
        });
        return;
      }

      if (selectedEntity.kind === 'hole') {
        const h = (st.holes || []).find(x => x.id === selectedEntity.id);
        if (!h) { selectedEntity = { kind: 'enclosure', id: 'enclosure' }; return renderInspector(); }
        const isCirc = st.enclosure?.enclosureType === 'circular_threaded';
        const isCyl = h.face === 'cylindrical';
        const holeEval = (root.Rebuild01Core?.evaluateHolesMechanical && env)
          ? root.Rebuild01Core.evaluateHolesMechanical(st, env, api.getClosureReport?.(), null).find(r => r.id === h.id)
          : null;
        badge.textContent = 'Abertura';
        box.innerHTML = `
          <div class="card-surface border rounded-lg p-2.5 space-y-2">
            <div class="text-[10px] font-bold uppercase tracking-wider text-cian">Inspector de Abertura</div>
            <input id="hi-name" type="text" value="${escapeHtml(h.name)}" class="cad-input font-semibold" />
            <div class="grid grid-cols-2 gap-1.5">
              <div>
                <label class="text-[9px] opacity-75">Pieza</label>
                <select id="hi-target" class="cad-input text-[10px]">
                  <option value="front_shell" ${h.target === 'front_shell' ? 'selected' : ''}>Carcasa Frontal</option>
                  ${isCirc ? `<option value="center_body" ${h.target === 'center_body' ? 'selected' : ''}>Cuerpo Central</option>` : ''}
                  <option value="back_cover" ${h.target === 'back_cover' ? 'selected' : ''}>Tapa Posterior</option>
                </select>
              </div>
              <div>
                <label class="text-[9px] opacity-75">Superficie</label>
                <select id="hi-face" class="cad-input text-[10px]">
                  <option value="front" ${h.face === 'front' ? 'selected' : ''}>Frontal</option>
                  <option value="back" ${h.face === 'back' ? 'selected' : ''}>Posterior</option>
                  ${isCirc ? `<option value="cylindrical" ${h.face === 'cylindrical' ? 'selected' : ''}>Pared cilíndrica (ángulo/Z)</option>` : ''}
                  <option value="top" ${h.face === 'top' ? 'selected' : ''}>Superior</option>
                  <option value="bottom" ${h.face === 'bottom' ? 'selected' : ''}>Inferior</option>
                  <option value="left" ${h.face === 'left' ? 'selected' : ''}>Izquierda</option>
                  <option value="right" ${h.face === 'right' ? 'selected' : ''}>Derecha</option>
                </select>
              </div>
              <div><label class="text-[9px] opacity-75">${isCyl ? 'Ángulo (°)' : 'Pos U (mm)'}</label><input id="hi-u" type="number" step="${isCyl ? '5' : '0.5'}" value="${h.u}" class="cad-input" /></div>
              <div><label class="text-[9px] opacity-75">${isCyl ? 'Pos Z (mm)' : 'Pos V (mm)'}</label><input id="hi-v" type="number" step="0.5" value="${h.v}" class="cad-input" /></div>
              <div><label class="text-[9px] opacity-75">${h.type === 'circle' ? 'Diámetro' : 'Ancho'} (mm)</label><input id="hi-w" type="number" step="0.5" min="1" value="${h.w}" class="cad-input" /></div>
              <div><label class="text-[9px] opacity-75">Alto (mm)</label><input id="hi-h" type="number" step="0.5" min="1" value="${h.h}" class="cad-input" /></div>
              <div><label class="text-[9px] opacity-75">Radio (mm)</label><input id="hi-r" type="number" step="0.2" min="0.1" value="${h.radius}" class="cad-input" /></div>
              <div><label class="text-[9px] opacity-75">Rotación (°)</label><input id="hi-rot" type="number" step="5" value="${h.rot}" class="cad-input" /></div>
            </div>
            ${(holeEval?.warnings || []).map(w => `<div class="p-1.5 rounded bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[9px] leading-snug">${escapeHtml(w)}</div>`).join('')}
            <div class="grid grid-cols-2 gap-1.5 pt-1">
              <button id="hi-apply" type="button" class="py-1.5 rounded bg-cian text-grafito font-bold text-[10px]">Aplicar cambios</button>
              <button id="hi-delete" type="button" class="py-1.5 rounded bg-carmesi/20 text-carmesi font-semibold text-[10px]">Eliminar abertura</button>
            </div>
          </div>
        `;
        const writeHole = (n, changed) => {
            const target = n.holes.find(x => x.id === h.id);
            if (!target) return;
            target.name = document.getElementById('hi-name').value;
            target.target = document.getElementById('hi-target').value;
            target.face = document.getElementById('hi-face').value;
            target.u = parseFloat(document.getElementById('hi-u').value) || 0;
            target.v = parseFloat(document.getElementById('hi-v').value) || 0;
            target.w = parseFloat(document.getElementById('hi-w').value) || 8;
            target.h = parseFloat(document.getElementById('hi-h').value) || 8;
            target.radius = parseFloat(document.getElementById('hi-r').value) || 1.6;
            target.rot = parseFloat(document.getElementById('hi-rot').value) || 0;
            if (document.getElementById('cad-fs-led')) {
              n.frontSeats = n.frontSeats || {};
              n.frontSeats.ledRadialClearanceMm = read('cad-fs-led');
              n.frontSeats.oledSideClearanceMm = read('cad-fs-oled');
              n.frontSeats.reliefHeightMm = read('cad-fs-h');
              n.frontSeats.reliefThicknessMm = read('cad-fs-t');
              n.frontSeats.leadInChamferMm = read('cad-fs-cham');
              n.frontSeats.filletMm = read('cad-fs-fil');
            }
        };
        document.getElementById('hi-apply').addEventListener('click', () => applyStateChange(n => writeHole(n)));
        bindLive(box.querySelectorAll('input,select'), 'hi-apply', writeHole);
        document.getElementById('hi-delete').addEventListener('click', () => {
          selectedEntity = { kind: 'enclosure', id: 'enclosure' };
          applyStateChange(n => { n.holes = n.holes.filter(x => x.id !== h.id); });
        });
        return;
      }

      if (selectedEntity.kind === 'part') {
        const part = api.getParts().find(p => p.id === selectedEntity.id);
        const metrics = api.getMeshReport(selectedEntity.id);
        badge.textContent = 'Pieza';
        if (!part) return;
        box.innerHTML = `
          <div class="card-surface border rounded-lg p-2.5 space-y-2">
            <div class="text-[10px] font-bold uppercase tracking-wider text-cian">Pieza Imprimible</div>
            <div class="text-sm font-bold">${part.name}</div>
            <div class="text-[10px] opacity-75">${part.purpose || 'Pieza estructural del conjunto QUYCA'}</div>
            ${metrics ? `
              <div class="grid grid-cols-2 gap-1.5 text-[10px] font-mono pt-1">
                <div class="p-1.5 rounded bg-black/15"><span class="opacity-60 block">Triángulos</span>${metrics.triangles}</div>
                <div class="p-1.5 rounded bg-black/15"><span class="opacity-60 block">Cuerpos</span>${metrics.bodies}</div>
                <div class="p-1.5 rounded bg-black/15"><span class="opacity-60 block">Volumen</span>${metrics.volumeCm3} cm³</div>
                <div class="p-1.5 rounded bg-black/15"><span class="opacity-60 block">Abiertas</span>${metrics.openEdges}</div>
              </div>
            ` : ''}
            <button id="pi-export" type="button" class="w-full py-1.5 rounded bg-carmesi text-white font-semibold text-[11px]">
              ⬇ Exportar STL (${part.id})
            </button>
          </div>
        `;
        document.getElementById('pi-export').addEventListener('click', () => root.App.exportSinglePartSTL(part.id));
        return;
      }

      if (selectedEntity.kind === 'component') {
        const c = st.components.find(x => x.id === selectedEntity.id);
        badge.textContent = 'Componente';
        if (!c) return;
        const isLed = c.type === 'led_ring';
        const m2Led = isLed && api.getMech02Diagnostics ? (api.getMech02Diagnostics()?.ledReports || [])[0] : null;
        const d = c.dims || {};
        box.innerHTML = `
          <div class="card-surface border rounded-lg p-2.5 space-y-2">
            <div class="text-[10px] font-bold uppercase tracking-wider text-carmesi">Componente Electrónico</div>
            <div class="text-sm font-bold">${c.name}</div>
            <div class="grid grid-cols-2 gap-2 text-[10px]">
              <label class="flex items-center gap-1.5 cursor-pointer"><input id="ci-visible" type="checkbox" ${c.visible !== false ? 'checked' : ''} class="accent-cian" /> Ver (solo vista)</label>
              <label class="flex items-center gap-1.5 cursor-pointer"><input id="ci-active" type="checkbox" ${c.active !== false ? 'checked' : ''} class="accent-cian" /> Incluir en la pieza</label>
            </div>
            <div class="grid grid-cols-3 gap-1.5">
              <div><label class="text-[9px] opacity-75">X (mm)</label><input id="ci-x" type="number" step="0.5" value="${c.pos.x}" class="cad-input" /></div>
              <div><label class="text-[9px] opacity-75">Y (mm)</label><input id="ci-y" type="number" step="0.5" value="${c.pos.y}" class="cad-input" /></div>
              <div><label class="text-[9px] opacity-75">Z (mm)</label><input id="ci-z" type="number" step="0.5" value="${c.pos.z}" class="cad-input" /></div>
            </div>
            <div class="grid grid-cols-3 gap-1.5">
              <div><label class="text-[9px] opacity-75">RX (°)</label><input id="ci-rx" type="number" step="5" value="${c.rot.x}" class="cad-input" /></div>
              <div><label class="text-[9px] opacity-75">RY (°)</label><input id="ci-ry" type="number" step="5" value="${c.rot.y}" class="cad-input" /></div>
              <div><label class="text-[9px] opacity-75">RZ (°)</label><input id="ci-rz" type="number" step="5" value="${c.rot.z}" class="cad-input" /></div>
            </div>
            ${isLed ? `
              <div class="border-t border-current/10 pt-2 space-y-2">
                <div class="text-[10px] font-bold uppercase tracking-wider text-cian">Alojamiento LED &amp; Radios</div>
                ${m2Led?.lightPath ? `<div class="p-1.5 rounded text-[10px] font-mono ${m2Led.lightPath.allClear ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-300'}">${m2Led.lightPath.clearCount}/${m2Led.lightPath.ledCount} LEDs despejados (+Z)</div>` : ''}
                <div class="grid grid-cols-2 gap-1.5">
                  <div><label class="text-[9px] opacity-75">Radios</label>
                    <select id="led-spoke-count" class="cad-input">
                      ${[3,4,6,8].map(n => `<option value="${n}" ${Number(d.spokeCount || 6) === n ? 'selected' : ''}>${n} radios</option>`).join('')}
                    </select>
                  </div>
                  <div><label class="text-[9px] opacity-75">Ancho radio (mm)</label><input id="led-spoke-width" type="number" step="0.1" min="1.4" max="8" value="${d.spokeWidth ?? 2.5}" class="cad-input" /></div>
                  <div><label class="text-[9px] opacity-75">Prof. radios (mm)</label><input id="led-spoke-depth" type="number" step="0.2" min="1.2" max="5" value="${d.spokeDepth ?? 2.0}" class="cad-input" /></div>
                  <div><label class="text-[9px] opacity-75">Rotación (°)</label><input id="led-rot-deg" type="number" step="5" value="${d.rotationDeg ?? 15}" class="cad-input" /></div>
                  <div><label class="text-[9px] opacity-75">Ø Vent. Int (mm)</label><input id="led-win-in" type="number" step="0.5" value="${d.winInnerDia ?? d.innerDia ?? 35}" class="cad-input" /></div>
                  <div><label class="text-[9px] opacity-75">Ø Vent. Ext (mm)</label><input id="led-win-out" type="number" step="0.5" value="${d.winOuterDia ?? d.outerDia ?? 45}" class="cad-input" /></div>
                  <div><label class="text-[9px] opacity-75">Prof. Alojam. (mm)</label><input id="led-pocket-depth" type="number" step="0.2" value="${d.pocketDepth ?? d.h ?? 3.2}" class="cad-input" /></div>
                  <div><label class="text-[9px] opacity-75">Holgura mont. (mm)</label><input id="led-mount-clear" type="number" step="0.05" value="${d.mountClearance ?? 0.2}" class="cad-input" /></div>
                </div>
                <label class="flex items-center justify-between text-[10px] pt-1 cursor-pointer">
                  <span>Difusor translúcido opcional</span>
                  <input id="led-diffuser-on" type="checkbox" ${d.diffuser ? 'checked' : ''} class="accent-cian" />
                </label>
                <div class="grid grid-cols-3 gap-1.5">
                  <div><label class="text-[9px] opacity-75">Esp. dif.</label><input id="led-diff-h" type="number" step="0.2" min="1.2" value="${d.diffuserH ?? 1.8}" class="cad-input" /></div>
                  <div><label class="text-[9px] opacity-75">Holg. dif.</label><input id="led-diff-clear" type="number" step="0.05" min="0.1" value="${d.diffuserClearance ?? 0.25}" class="cad-input" /></div>
                  <div><label class="text-[9px] opacity-75">Montaje</label>
                    <select id="led-diff-mount" class="cad-input text-[10px]">
                      <option value="front" ${(d.diffuserMount || 'front') === 'front' ? 'selected' : ''}>Frontal</option>
                      <option value="back" ${d.diffuserMount === 'back' ? 'selected' : ''}>Trasero</option>
                    </select>
                  </div>
                </div>
                <label class="flex items-center justify-between text-[10px] pt-1 cursor-pointer">
                  <span>Paso de cables LED (5V/GND/DIN)</span>
                  <input id="led-cable-on" type="checkbox" ${d.ledCableEnabled !== false ? 'checked' : ''} class="accent-cian" />
                </label>
                <div class="grid grid-cols-3 gap-1.5">
                  <div><label class="text-[9px] opacity-75">Ángulo (°)</label><input id="led-cable-ang" type="number" step="15" value="${d.ledCableAngleDeg ?? 270}" class="cad-input" /></div>
                  <div><label class="text-[9px] opacity-75">Ancho</label><input id="led-cable-w" type="number" step="0.5" value="${d.ledCableWidth ?? 5.0}" class="cad-input" /></div>
                  <div><label class="text-[9px] opacity-75">Alto</label><input id="led-cable-h" type="number" step="0.5" value="${d.ledCableHeight ?? 3.5}" class="cad-input" /></div>
                </div>
                <div class="text-[9px] opacity-65">Material difusor recomendado: PETG Translúcido / PMMA.</div>
              </div>
            ` : `
              <div class="grid grid-cols-2 gap-1.5">
                ${Object.entries(c.dims || {}).filter(([, value]) => Number.isFinite(Number(value))).map(([key, value]) => `<label class="text-[9px] opacity-75">${escapeHtml(key)} (mm)<input data-comp-dim="${escapeHtml(key)}" type="number" step="0.2" value="${Number(value)}" class="cad-input mt-1" /></label>`).join('')}
              </div>
            `}
            <div class="text-[9px] opacity-65">La previsualización cambia al editar; las cotas de fabricación se consolidan automáticamente.</div>
            <button id="ci-apply" type="button" class="hidden" tabindex="-1" aria-hidden="true">Consolidación automática</button>
          </div>
        `;
        const writeComponent = (n, changed) => {
            const target = n.components.find(x => x.id === c.id);
            if (!target) return;
            target.pos.x = parseFloat(document.getElementById('ci-x').value) || 0;
            target.pos.y = parseFloat(document.getElementById('ci-y').value) || 0;
            target.pos.z = parseFloat(document.getElementById('ci-z').value) || 0;
            target.rot.x = parseFloat(document.getElementById('ci-rx').value) || 0;
            target.rot.y = parseFloat(document.getElementById('ci-ry').value) || 0;
            target.rot.z = parseFloat(document.getElementById('ci-rz').value) || 0;
            target.visible = document.getElementById('ci-visible').checked;
            target.active = document.getElementById('ci-active').checked;
            if (target.type === 'led_ring') {
              target.dims.spokeCount = parseInt(document.getElementById('led-spoke-count').value, 10);
              target.dims.spokeWidth = parseFloat(document.getElementById('led-spoke-width').value);
              target.dims.spokeDepth = parseFloat(document.getElementById('led-spoke-depth').value);
              target.dims.rotationDeg = parseFloat(document.getElementById('led-rot-deg').value);
              target.dims.winInnerDia = parseFloat(document.getElementById('led-win-in').value);
              target.dims.winOuterDia = parseFloat(document.getElementById('led-win-out').value);
              target.dims.pocketDepth = parseFloat(document.getElementById('led-pocket-depth').value);
              target.dims.mountClearance = parseFloat(document.getElementById('led-mount-clear').value);
              target.dims.diffuser = document.getElementById('led-diffuser-on').checked;
              target.dims.diffuserH = parseFloat(document.getElementById('led-diff-h').value);
              target.dims.diffuserClearance = parseFloat(document.getElementById('led-diff-clear').value);
              target.dims.diffuserMount = document.getElementById('led-diff-mount').value;
              target.dims.ledCableEnabled = document.getElementById('led-cable-on').checked;
              target.dims.ledCableAngleDeg = parseFloat(document.getElementById('led-cable-ang').value);
              target.dims.ledCableWidth = parseFloat(document.getElementById('led-cable-w').value);
              target.dims.ledCableHeight = parseFloat(document.getElementById('led-cable-h').value);
            } else {
              for (const input of document.querySelectorAll('[data-comp-dim]')) target.dims[input.dataset.compDim] = Number(input.value);
            }
            if (document.getElementById('cad-fs-led')) {
              n.frontSeats = n.frontSeats || {};
              n.frontSeats.ledRadialClearanceMm = read('cad-fs-led');
              n.frontSeats.oledSideClearanceMm = read('cad-fs-oled');
              n.frontSeats.reliefHeightMm = read('cad-fs-h');
              n.frontSeats.reliefThicknessMm = read('cad-fs-t');
              n.frontSeats.leadInChamferMm = read('cad-fs-cham');
              n.frontSeats.filletMm = read('cad-fs-fil');
            }
        };
        document.getElementById('ci-apply').addEventListener('click', () => applyStateChange(n => writeComponent(n)));
        bindLive(box.querySelectorAll('input,select'), 'ci-apply', writeComponent);
        // Ruta síncrona (?sync=1): consolidación diferida como antes.
        if (!api.isReactive?.()) {
          box.querySelectorAll('input,select').forEach(control => control.addEventListener('input', () => {
            clearTimeout(componentApplyTimer);
            componentApplyTimer = setTimeout(() => document.getElementById('ci-apply')?.click(), 300);
          }));
        }
        return;
      }

      badge.textContent = 'Resumen';
      const val = api.getValidation();
      box.innerHTML = `
        <div class="card-surface border rounded-lg p-2.5 space-y-2">
          <div class="text-[10px] font-bold uppercase tracking-wider text-cian">QUYCA_AXOLOTL-01</div>
          <div class="text-[11px] font-mono">
            Envolvente: ${env ? `${env.totalOuterW.toFixed(1)} × ${env.totalOuterH.toFixed(1)} × ${env.totalOuterD.toFixed(1)} mm` : '—'}
          </div>
          <div class="text-[11px]">Uniones activas: <strong>${(st.joints || []).filter(j => j.enabled !== false).length}</strong></div>
          <div class="text-[11px]">Aberturas custom: <strong>${(st.holes || []).length}</strong></div>
          <div class="text-[11px]">Estado validación: <strong>${val?.errorCount === 0 ? 'Sin errores geométricos' : `${val?.errorCount} error(es)`}</strong></div>
          <div class="text-[10px] opacity-70 pt-1">Selecciona una pieza, componente, abertura o unión para ver sus propiedades aquí.</div>
        </div>
      `;
    }

    root.__rebuild01UI = {
      setWorkspace,
      getWorkspace: () => activeWorkspace,
      getSelected: () => selectedEntity,
      hasJointDraft: () => Boolean(jointDraft),
      discardDrafts: () => {
        if (holeDraft) { holeDraft = null; api.setHoleDraft(null); }
        if (jointDraft) { jointDraft = null; api.setJointDraft(null); }
        if (mountDraft) { mountDraft = null; api.setMountDraft?.(null); }
      },
      selectEntity: (kind, id) => { selectedEntity = { kind, id }; renderTree(); renderLeftBody(); renderInspector(); },
      refresh: () => refreshPanels()
    };

    let deferredRefresh = false, pointerHeld = false;
    const isTyping = panelId => {
      const a = document.activeElement;
      return Boolean(api.isReactive?.() && a && a.matches('input:not([type=checkbox]),select') && a.closest('#' + panelId));
    };
    function refreshPanels() {
      updateHudPrinter();
      renderTree();
      if (isTyping('r01-left-body')) deferredRefresh = true; else renderLeftBody();
      if (isTyping('r01-inspector-body')) deferredRefresh = true; else renderInspector();
    }
    // Redibujar al salir del campo, sin robar el clic en curso.
    const flushDeferred = () => setTimeout(() => {
      if (!deferredRefresh || pointerHeld || isTyping('r01-left-body') || isTyping('r01-inspector-body')) return;
      deferredRefresh = false;
      refreshPanels();
    }, 0);
    document.addEventListener('focusout', flushDeferred);
    document.addEventListener('pointerdown', () => { pointerHeld = true; }, true);
    document.addEventListener('pointerup', () => { pointerHeld = false; flushDeferred(); }, true);
    root.addEventListener('body-build-settled', ev => {
      lastUiError = ev.detail.ok ? null : ev.detail.error;
      // La geometría ya se redibujó; solo falta reflejar el error o los informes nuevos.
      refreshPanels();
    });

    root.addEventListener('body01-mount-transformed', (ev) => {
      const d = ev.detail || {};
      // El borrador del panel y el del visor son objetos distintos: sin esto, Confirmar deshacía el arrastre.
      if (mountDraft && d.isDraft && mountDraft.id === d.id) {
        const value = d.cancelled ? d.restore : d;
        mountDraft.pos3d = { ...value.pos3d };
        mountDraft.rot3d = { ...value.rot3d };
        mountDraft.positionMode = d.positionMode;
      }
      if (selectedEntity.kind === 'mount' && selectedEntity.id === d.id) {
        setField('mi-pos-mode', d.positionMode);
        showSurfaceFields(d.positionMode !== 'free');
        if (document.getElementById('mi-x') && d.pos3d) {
          document.getElementById('mi-x').value = d.pos3d.x;
          document.getElementById('mi-y').value = d.pos3d.y;
          document.getElementById('mi-z').value = d.pos3d.z;
        }
        if (document.getElementById('mi-rx') && d.rot3d) {
          document.getElementById('mi-rx').value = d.rot3d.x;
          document.getElementById('mi-ry').value = d.rot3d.y;
          document.getElementById('mi-rz').value = d.rot3d.z;
        }
      }
    });
    root.addEventListener('body01-gizmo-mode', () => {
      if (selectedEntity.kind === 'mount') renderInspector();
    });

    updateHudPrinter();
    renderTree();
    renderLeftBody();
    renderInspector();
  }

  const timer = setInterval(() => {
    if (root.__body02bInit && root.App && root.App.__body01) {
      clearInterval(timer);
      if (root.__body02bInit.ok) initRebuild01UI();
    }
  }, 30);
})(typeof window !== 'undefined' ? window : globalThis);
