// UX 03: editores simples dentro del asistente (componentes, soportes y textos).
// No crea controles nuevos de CAD: reordena los que ya existen. Cada campo, su identificador y su manejador siguen siendo los
// del editor original; aquí solo se cambian etiquetas, se agrupa lo técnico en «Más ajustes» y se muestran las opciones como tarjetas.
(function (root) {
  'use strict';
  const $ = id => document.getElementById(id);
  const guided = () => document.body.classList.contains('dd-guided-mode');
  const screen = () => document.body.dataset.ddScreen || '';

  const MOUNT_TYPES = [
    ['l_bracket', 'Apoyo en L', 'Sostiene una pieza por una esquina.', '<path d="M18 12v38h30"/><path d="M18 36h12"/>'],
    ['u_guide', 'Guía en U', 'Una placa se desliza por dos rieles.', '<path d="M16 12v30a10 10 0 0 0 10 10h12a10 10 0 0 0 10-10V12"/>'],
    ['flat_pin', 'Pasador plano', 'Una pieza que se saca y se pone.', '<rect x="8" y="26" width="38" height="12" rx="3"/><path d="M46 32h10"/>'],
    ['curved_retainer', 'Retenedor curvo', 'Abraza una pieza redonda.', '<path d="M12 46a24 24 0 0 1 40 0"/><path d="M12 46h8M44 46h8"/>']
  ];
  const MOUNT_NAME = Object.fromEntries(MOUNT_TYPES.map(t => [t[0], t[1]]));
  // Nombres comprensibles para los giros; los valores y su sentido no cambian.
  const ROT_LABEL = { x: 'Inclinar adelante o atrás (RX)', y: 'Girar a izquierda o derecha (RY)', z: 'Girar sobre sí mismo (RZ)' };
  const POS_LABEL = { x: 'Horizontal (X)', y: 'Vertical (Y)', z: 'Profundidad (Z)' };

  // «Más ajustes» abierto o cerrado se recuerda por editor mientras no se cambie de pantalla.
  const moreOpen = {};
  let textEditing = false, lastScreen = '', busy = false, observers = [], libOpen = false;

  const make = (html, tag = 'div') => { const el = document.createElement(tag); el.innerHTML = html; return el; };
  // Cambia solo el texto de la etiqueta: el campo que lleva dentro no se toca.
  const labelText = (label, text) => {
    const node = [...label.childNodes].find(n => n.nodeType === 3 && n.textContent.trim());
    if (node) node.textContent = text + ' '; else if (!label.querySelector('input,select')) label.textContent = text;
  };
  const setLabel = (id, text) => {
    const el = $(id);
    if (!el) return;
    const label = el.closest('label');
    if (label) labelText(label, text);
    else if (el.previousElementSibling?.tagName === 'LABEL') el.previousElementSibling.textContent = text;
  };
  const caption = (select, text) => {
    const label = document.createElement('label');
    label.className = 'text-[9px] opacity-75';
    label.append(text + ' ');
    select.before(label);
    label.appendChild(select);
    return label;
  };

  // El paso de cable del diseño necesita una OLED y un microcontrolador incluidos. Si se quita o se excluye uno de ellos, el motor
  // no puede construir la cuna con ese paso; en vez de dejar el diseño bloqueado se apaga el paso de cable, y se avisa.
  const cableNeedsParts = (n, skip) => {
    const has = type => n.components.some(c => c.type === type && c.active !== false && c.id !== skip);
    return n.cablePassage?.enabled !== false && n.enclosure?.includeInternalCradle !== false && !(has('oled') && has('mcu'));
  };
  const CABLE_NOTE = ' También se apagó el paso de cable, que necesita la pantalla OLED y la placa. Puede volver atrás con «Deshacer».';
  function removeComponent(id) {
    const api = root.App.__body01;
    let cable = false;
    api.edit(n => {
      const wasBroken = cableNeedsParts(n);
      n.components = n.components.filter(c => c.id !== id);
      if (!wasBroken && cableNeedsParts(n)) { n.cablePassage = { ...(n.cablePassage || {}), enabled: false }; cable = true; }
    });
    root.__rebuild01UI.selectEntity('enclosure', 'enclosure');
    root.App.toast?.('Componente quitado.' + (cable ? CABLE_NOTE : ''), 'info');
  }
  // «Incluir» desmarcado: mismo cuidado antes de que el editor aplique el cambio.
  function guardExclusion(event) {
    const box = event.target;
    if (!guided() || box?.id !== 'ci-active' || box.checked) return;
    const api = root.App.__body01, id = root.__rebuild01UI.getSelected().id;
    const now = api.getState(), cable = !cableNeedsParts(now) && cableNeedsParts(now, id);
    if (cable) api.edit(n => { n.cablePassage = { ...(n.cablePassage || {}), enabled: false }; });
    if (cable) root.App.toast?.('Componente excluido del diseño.' + CABLE_NOTE, 'info');
  }

  function more(key, nodes, before) {
    nodes = nodes.filter(Boolean);
    const box = document.createElement('details');
    box.className = 'dd-more-box dd-auto';
    box.open = Boolean(moreOpen[key]);
    box.innerHTML = '<summary>Más ajustes ▾</summary><div class="dd-more-inner"></div>';
    box.addEventListener('toggle', () => { moreOpen[key] = box.open; });
    const inner = box.lastElementChild;
    (before?.parentNode || nodes[0]?.parentNode)?.insertBefore(box, before || nodes[0]);
    for (const node of nodes) inner.appendChild(node);
    return box;
  }

  function typeCards(select, onPick) {
    const wrap = make(MOUNT_TYPES.map(([value, name, text, drawing]) => `<button type="button" class="dd-choice${select.value === value ? ' on' : ''}" data-mount-type="${value}" aria-pressed="${select.value === value}"><svg viewBox="0 0 64 64" aria-hidden="true">${drawing}</svg>${name}<small>${text}</small></button>`).join(''));
    wrap.className = 'dd-two dd-types';
    wrap.addEventListener('click', event => {
      const button = event.target.closest('[data-mount-type]');
      if (!button || button.dataset.mountType === select.value) return;
      select.value = button.dataset.mountType;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      onPick?.();
    });
    return wrap;
  }

  /* ---------- Componentes: elegir de la biblioteca ---------- */
  // La biblioteca (pantallas OLED, anillos LED, placas, sensores, botones…) es la del motor: App.componentLibrary() y App.addLibraryComponent().
  // Aquí solo se muestra como botones grandes; «Crear un componente personalizado» sigue disponible al final.
  const RING_D45 = 'ws2812_12_d45', OLED_13 = 'oled_13';
  function pickComponent(preset, withRetainers) {
    libOpen = false;
    const before = root.App.__body01.getState().components.length;
    root.App.addLibraryComponent(preset);
    if (root.App.__body01.getState().components.length === before) return refreshLib();
    if (withRetainers) { addLedRetainers(); root.App.toast('Se añadieron el anillo LED y sus 4 retenedores curvos.', 'ok'); }
    else if (/^ws2812/.test(preset)) root.App.toast('Anillo LED añadido. Sus 4 retenedores se añaden en «Soportes».', 'ok');
    root.__rebuild01UI.refresh?.();
  }
  function refreshLib() { root.__rebuild01UI.refresh?.(); }
  function libraryBlock() {
    const groups = root.App.componentLibrary ? root.App.componentLibrary() : [];
    const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const item = (it, extra = '') => `<button type="button" class="dd-btn dd-lib-item" data-lib-preset="${esc(it.preset)}"${extra}>${esc(it.name)}</button>`;
    const all = groups.flatMap(g => g.items);
    const ring = all.find(i => i.preset === RING_D45), oled = all.find(i => i.preset === OLED_13);
    const quick = [
      oled ? item(oled) : '',
      ring ? item(ring) : '',
      ring ? `<button type="button" class="dd-btn dd-lib-item" data-lib-preset="${RING_D45}" data-lib-retainers="1">Anillo LED Ø45 con sus 4 retenedores curvos</button>` : ''
    ].join('');
    const el = make(`<p class="dd-sub">Lo más usado</p><div class="dd-lib-grid">${quick}</div>` +
      groups.map(g => `<p class="dd-sub">${esc(g.group)}</p><div class="dd-lib-grid">${g.items.map(i => item(i)).join('')}</div>`).join('') +
      '<p class="dd-hint">Las medidas del catálogo son orientativas: confírmelas con un calibre antes de imprimir.</p>' +
      '<button type="button" class="dd-link" id="dd-lib-custom">Crear un componente personalizado…</button>' +
      '<button type="button" class="dd-btn quiet" id="dd-lib-close">Cerrar</button>');
    el.id = 'dd-lib';
    el.className = 'dd-lib';
    el.addEventListener('click', event => {
      const pick = event.target.closest('[data-lib-preset]');
      if (pick) return pickComponent(pick.dataset.libPreset, Boolean(pick.dataset.libRetainers));
      if (event.target.closest('#dd-lib-custom')) { libOpen = false; refreshLib(); return root.App.openCustomComponentModal(); }
      if (event.target.closest('#dd-lib-close')) { libOpen = false; refreshLib(); }
    });
    return el;
  }

  /* ---------- Componentes: lista ---------- */
  function componentList() {
    const add = $('r01-open-lib');
    if (!add || add.dataset.ddDone) return;
    add.dataset.ddDone = '1';
    const header = add.parentElement;
    header.querySelector('span').textContent = 'Tus componentes';
    const pcb = $('ref-card');
    const list = pcb.nextElementSibling;
    for (const row of list.querySelectorAll('[data-comp]')) {
      row.classList.add('dd-comp-row');
      row.querySelector('.font-mono')?.remove();
      const comp = root.App.__body01.getState().components.find(c => c.id === row.dataset.comp);
      const flags = [comp?.active === false ? 'No incluido en el diseño' : '', comp?.visible === false ? 'Oculto en el visor' : ''].filter(Boolean).join(' · ');
      row.querySelector('.min-w-0')?.insertAdjacentHTML('beforeend', `<small class="dd-chg">${flags ? flags + ' · ' : ''}Toque para cambiar</small>`);
    }
    if (!list.children.length) list.innerHTML = '<p class="dd-hint">Todavía no hay componentes.</p>';
    // El botón original solo abría el formulario personalizado: se sustituye por la biblioteca (el formulario queda dentro de ella).
    const lib = add.cloneNode(false);
    lib.id = 'r01-open-lib';
    lib.dataset.ddDone = '1';
    lib.className = 'dd-btn dash dd-add-big';
    lib.type = 'button';
    lib.textContent = libOpen ? '✕ Cerrar la biblioteca' : '＋ Añadir componente';
    lib.setAttribute('aria-expanded', String(libOpen));
    lib.addEventListener('click', () => { libOpen = !libOpen; refreshLib(); });
    add.replaceWith(lib);
    list.after(lib);
    if (libOpen) lib.after(libraryBlock());
    (libOpen ? $('dd-lib') : lib).after(importsBox());
    root.setTimeout(scrollToChosen, 0);
    const box = document.createElement('details');
    box.className = 'dd-more-box dd-auto';
    box.open = Boolean(moreOpen.ref);
    box.innerHTML = '<summary>Importar una placa (PCB) o un modelo 3D ▾</summary>';
    box.addEventListener('toggle', () => { moreOpen.ref = box.open; });
    $('dd-imports').after(box);
    box.appendChild(pcb);
  }

  /* ---------- Rosca: ajuste Ajustada / Normal / Holgada ---------- */
  function threadBlock() {
    const section = document.querySelector('#r01-inspector-body [data-dd-section="rosca"]');
    if (!section || !root.__ddScreens?.threadHtml) return;
    let box = $('dd-thread-box');
    if (!box) {
      box = make('');
      box.id = 'dd-thread-box';
      box.className = 'dd-thread-box';
      box.addEventListener('click', event => { const b = event.target.closest('[data-thread]'); if (b) root.__ddScreens.threadMode(b.dataset.thread); });
      box.addEventListener('change', event => { const f = event.target.dataset.threadField; if (f) root.__ddScreens.threadField(f, event.target.value); });
    }
    const wasOpen = box.querySelector('details')?.open ?? Boolean(moreOpen.thread);
    const html = root.__ddScreens.threadHtml();
    if (box.dataset.sig !== html) { box.innerHTML = html; box.dataset.sig = html; }
    const details = box.querySelector('details');
    if (details) { details.open = wasOpen; details.ontoggle = () => { moreOpen.thread = details.open; }; }
    if (box.nextElementSibling !== section) section.before(box);
  }

  /* ---------- Objetos importados (PCB y modelos 3D) ---------- */
  // Mostrar en el visor = solo presentación. Incluir en el diseño = cuenta para la comprobación de interferencias. Ninguno forma parte de la carcasa ni se exporta.
  // Mover, girar y escalar usan las transformaciones de ReferenceModels (mismo sistema de coordenadas del visor, en milímetros).
  let scrollTarget = 0, lastShown = null, lastImportRemoved = null, stepPos = 1, stepRot = 5, collapsed = false, resetAsk = null, tfNote = '';
  const escHtml = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const AXIS = {
    x: { name: 'X', hint: 'izquierda ↔ derecha', color: '#E03A3A' },
    y: { name: 'Y', hint: 'abajo ↔ arriba', color: '#2F9E44' },
    z: { name: 'Z', hint: 'atrás ↔ adelante', color: '#2F6FDE' }
  };
  const num = v => String(+Number(v).toFixed(2)).replace('.', ',');
  const fmt = v => String(+Number(v).toFixed(2));
  function axisRow(kind, axis, value) {
    const a = AXIS[axis], unit = kind === 'pos' ? 'mm' : '°', word = kind === 'pos' ? 'Posición' : 'Giro';
    const step = kind === 'pos' ? stepPos : stepRot;
    return '<div class="dd-tf-row"><span class="dd-tf-axis" style="--ax:' + a.color + '"><b>' + a.name + '</b><small>' + a.hint + '</small></span>' +
      '<button type="button" class="dd-tf-btn" data-tfstep="' + kind + '.' + axis + '" data-dir="-1" data-fk="' + kind + axis + '-" aria-label="' + word + ' ' + a.name + ': restar ' + num(step) + ' ' + unit + '">−</button>' +
      '<input type="text" inputmode="decimal" data-tf="' + kind + '.' + axis + '" data-fk="' + kind + axis + '" aria-label="' + word + ' ' + a.name + ' en ' + (kind === 'pos' ? 'milímetros' : 'grados') + '" value="' + fmt(value) + '">' +
      '<button type="button" class="dd-tf-btn" data-tfstep="' + kind + '.' + axis + '" data-dir="1" data-fk="' + kind + axis + '+" aria-label="' + word + ' ' + a.name + ': sumar ' + num(step) + ' ' + unit + '">＋</button><em>' + unit + '</em></div>';
  }
  const chips = (kind, values, current) => '<div class="dd-chips" role="group" aria-label="Tamaño del paso">' + values.map(v => '<button type="button" class="dd-chip' + (v === current ? ' on' : '') + '" data-tfchip="' + kind + '" data-v="' + v + '" aria-pressed="' + (v === current) + '">' + num(v) + (kind === 'pos' ? ' mm' : '°') + '</button>').join('') + '</div>';
  function editorHtml(r) {
    const RM = root.ReferenceModels, scale = RM.scaleOf(r), env = RM.origin();
    const real = ['x', 'y', 'z'].map(k => num(r.sizeMm[k] * scale)).join(' × ');
    return '<div class="dd-tf" data-tf-for="' + escHtml(r.id) + '">' +
      '<p class="dd-hint">Las medidas están en milímetros desde el punto 0, 0, 0 del visor (donde se cruzan los ejes de colores). ' + (env ? 'La carcasa está centrada en X ' + num(env.x) + ', Y ' + num(env.y) + ', Z ' + num(env.z) + '. ' : '') + 'La posición es la del centro del objeto.</p>' +
      '<div class="dd-sub">Mover</div>' + axisRow('pos', 'x', r.pos.x) + axisRow('pos', 'y', r.pos.y) + axisRow('pos', 'z', r.pos.z) +
      '<div class="dd-tf-step"><span>Cada toque mueve</span>' + chips('pos', [0.1, 1, 10], stepPos) + '</div>' +
      '<div class="dd-sub">Girar (sobre su propio centro, en orden X, Y, Z)</div>' + axisRow('rot', 'x', r.rot.x) + axisRow('rot', 'y', r.rot.y) + axisRow('rot', 'z', r.rot.z) +
      '<div class="dd-tf-step"><span>Cada toque gira</span>' + chips('rot', [1, 5, 15, 90], stepRot) + '</div>' +
      '<div class="dd-sub">Tamaño</div><div class="dd-tf-row dd-tf-scale"><span class="dd-tf-axis"><b>%</b><small>del original</small></span>' +
      '<button type="button" class="dd-tf-btn" data-tfstep="scale" data-dir="-1" data-fk="scale-" aria-label="Reducir el tamaño un 5 por ciento">−</button>' +
      '<input type="text" inputmode="decimal" data-tf="scale" data-fk="scale" aria-label="Tamaño en porcentaje del original" value="' + fmt(scale * 100) + '">' +
      '<button type="button" class="dd-tf-btn" data-tfstep="scale" data-dir="1" data-fk="scale+" aria-label="Aumentar el tamaño un 5 por ciento">＋</button><em>%</em></div>' +
      '<p class="dd-hint">Medida actual: <span data-live="real">' + real + '</span> mm. ' + (scale !== 1 ? '<b>Cambió la escala del original: compruebe que las medidas coincidan con la pieza real.</b>' : 'Escala original: no se ajusta sola al importar.') + '</p>' +
      '<div class="dd-tf-note" role="status" data-live="note">' + escHtml(tfNote) + '</div>' +
      '<div class="dd-imp-actions">' + (resetAsk === r.id
        ? '<span class="dd-tf-ask">¿Volver a la posición y el giro con que se importó?</span><button type="button" class="dd-btn danger" data-tfact="reset-yes" data-fk="reset-yes">Sí, restablecer</button><button type="button" class="dd-btn" data-tfact="reset-no" data-fk="reset-no">Cancelar</button>'
        : '<button type="button" class="dd-btn" data-tfact="reset" data-fk="reset">↺ Restablecer posición y giro</button><button type="button" class="dd-btn" data-tfact="center" data-fk="center">Llevar al centro de la carcasa</button>' + (scale !== 1 ? '<button type="button" class="dd-btn" data-tfact="scale-reset" data-fk="scale-reset">Tamaño original (100 %)</button>' : '')) + '</div>' +
      '<details class="dd-more-box dd-auto" data-fk="tf-adv"><summary>Más ajustes ▾</summary><div class="dd-more-inner"><label>Unidades del archivo<select data-tf-units data-fk="units">' +
      [['Milímetros', 1], ['Centímetros', 10], ['Metros', 1000], ['Pulgadas', 25.4]].map(([n, v]) => '<option value="' + v + '"' + (r.unitScale === v ? ' selected' : '') + '>' + n + '</option>').join('') +
      '</select></label><p class="dd-hint">Úselo solo si el objeto se ve mucho más grande o más pequeño de lo que es.</p></div></details></div>';
  }
  function importsHtml() {
    const items = root.ReferenceModels.list();
    return '<div class="dd-sub">Objetos importados (placas y modelos 3D)</div>' +
      '<p class="dd-hint">Son los que usted trajo. Sirven para ver y comprobar: no cambian la carcasa y no se imprimen.</p>' +
      (lastImportRemoved ? '<div class="dd-alert" role="status"><p>Se quitó «' + escHtml(lastImportRemoved.ref.name) + '».</p><button type="button" class="dd-btn" data-imp="undo">↶ Recuperarlo</button></div>' : '') +
      (items.length ? items.map(r => {
        const open = r.selected && !collapsed && r.status === 'ready';
        return '<div class="dd-imp-row' + (r.selected ? ' sel' : '') + '" data-imp-id="' + escHtml(r.id) + '">' +
          '<button type="button" class="dd-link" data-imp="select" aria-expanded="' + open + '"><b>' + escHtml(r.name) + '</b></button>' +
          '<small>' + (r.status === 'missing' ? 'Falta el archivo: vuelva a importarlo.' : r.status === 'loading' ? 'Cargando…' : (r.sizeMm.x * root.ReferenceModels.scaleOf(r)).toFixed(1).replace(/\.0$/, '') + ' × ' + (r.sizeMm.y * root.ReferenceModels.scaleOf(r)).toFixed(1).replace(/\.0$/, '') + ' × ' + (r.sizeMm.z * root.ReferenceModels.scaleOf(r)).toFixed(1).replace(/\.0$/, '') + ' mm') + (r.visible === false ? ' · Oculto en el visor' : '') + (r.included === false ? ' · No incluido en el diseño' : '') + (r.selected ? '' : ' · Toque el nombre para moverlo') + '</small>' +
          '<label><input type="checkbox" data-imp-visible ' + (r.visible !== false ? 'checked' : '') + '> Mostrar en el visor</label>' +
          '<label><input type="checkbox" data-imp-included ' + (r.included !== false ? 'checked' : '') + '> Incluir en el diseño</label>' +
          '<div class="dd-imp-actions"><button type="button" class="dd-btn" data-imp="locate">◎ Centrar en el visor</button><button type="button" class="dd-btn danger" data-imp="remove">✕ Quitar</button></div>' +
          (open ? editorHtml(r) : '') + '</div>';
      }).join('') : '<p class="dd-hint" id="dd-imports-empty">No hay objetos importados.</p>') +
      '<button type="button" class="dd-btn" data-imp="import">＋ Importar una placa o un modelo 3D</button>';
  }
  const selectedRef = () => root.ReferenceModels.list().find(r => r.selected);
  function importsBox() {
    const box = make(importsHtml());
    box.id = 'dd-imports';
    box.className = 'dd-imports';
    box.addEventListener('click', event => {
      const RM = root.ReferenceModels, id = event.target.closest('[data-imp-id]')?.dataset.impId;
      const chip = event.target.closest('[data-tfchip]');
      if (chip) { if (chip.dataset.tfchip === 'pos') stepPos = Number(chip.dataset.v); else stepRot = Number(chip.dataset.v); return refreshImports(); }
      const stepButton = event.target.closest('[data-tfstep]');
      if (stepButton && id) {
        const [kind, axis] = stepButton.dataset.tfstep.split('.'), dir = Number(stepButton.dataset.dir);
        tfNote = '';
        const now = () => { const r = RM.list().find(x => x.id === id); return r ? (kind === 'scale' ? RM.scaleOf(r) : r[kind][axis]) : null; };
        const before = now();
        RM.nudge(id, kind, axis, kind === 'scale' ? dir * 0.05 : dir * (kind === 'pos' ? stepPos : stepRot));
        // Si el objeto no se movió, el botón está en su límite: se dice en la nota del editor.
        if (now() === before) { tfNote = 'Ya está en el ' + (dir > 0 ? 'máximo' : 'mínimo') + ' que admite este control.'; refreshImports(); }
        return;
      }
      const act = event.target.closest('[data-tfact]')?.dataset.tfact;
      if (act && id) {
        tfNote = '';
        if (act === 'reset') { if (RM.isMoved(id)) { resetAsk = id; refreshImports(); } else tfNote = 'Ya está en su posición y giro de origen.', refreshImports(); }
        else if (act === 'reset-yes') { resetAsk = null; RM.resetPose(id); }
        else if (act === 'reset-no') { resetAsk = null; refreshImports(); }
        else if (act === 'center') RM.centerOnEnclosure(id);
        else if (act === 'scale-reset') RM.transform(id, 'scale', null, 1);
        return;
      }
      const button = event.target.closest('[data-imp]');
      if (!button) return;
      if (button.dataset.imp === 'import') RM.importDialog();
      else if (button.dataset.imp === 'select') { collapsed = selectedRef()?.id === id ? !collapsed : false; resetAsk = null; RM.select(id); }
      else if (button.dataset.imp === 'locate') RM.locate(id);
      else if (button.dataset.imp === 'remove') { lastImportRemoved = RM.remove(id); root.App.toast?.('Objeto quitado. Puede recuperarlo aquí o con «Deshacer».', 'info'); }
      else if (button.dataset.imp === 'undo') { const back = lastImportRemoved; lastImportRemoved = null; RM.restore(back); refreshImports(); }
    });
    box.addEventListener('change', event => {
      const t = event.target, RM = root.ReferenceModels, id = t.closest('[data-imp-id]')?.dataset.impId;
      if (!id) return;
      if (t.matches('[data-imp-visible]')) RM.patch(id, { visible: t.checked });
      else if (t.matches('[data-imp-included]')) RM.patch(id, { included: t.checked });
      else if (t.matches('[data-tf-units]')) RM.setUnits(id, Number(t.value));
      else if (t.matches('[data-tf]')) {
        const value = Number(String(t.value).trim().replace(',', '.'));
        if (t.value.trim() === '' || !Number.isFinite(value)) { tfNote = 'Escriba solo un número.'; return refreshImports(); }
        const [kind, axis] = t.dataset.tf.split('.'), L = RM.LIMITS;
        const wanted = kind === 'scale' ? value / 100 : value;
        const limit = kind === 'pos' ? [-L.pos, L.pos] : kind === 'rot' ? [-L.rot, L.rot] : [L.scaleMin, L.scaleMax];
        tfNote = wanted < limit[0] || wanted > limit[1]
          ? 'Se ajustó al límite seguro: ' + (kind === 'pos' ? '±' + L.pos + ' mm' : kind === 'rot' ? '±' + L.rot + '°' : Math.round(L.scaleMin * 100) + ' % a ' + Math.round(L.scaleMax * 100) + ' %') + '.' : '';
        RM.transform(id, kind, axis, wanted);
        refreshImports();
      }
    });
    box.addEventListener('keydown', event => { if (event.key === 'Enter' && event.target.matches('[data-tf]')) event.target.blur(); });
    return box;
  }
  // Se redibuja solo si cambió la estructura; si solo cambiaron valores, se actualizan sin perder el foco ni lo que se está escribiendo.
  const structure = html => html.replace(/ value="[^"]*"/g, '').replace(/ (checked|selected)(="")?/g, '').replace(/(<[^>]+data-live="[^"]*"[^>]*>)[^<]*/g, '$1');
  function refreshImports() {
    const box = $('dd-imports');
    if (!box) return;
    const html = importsHtml(), sig = structure(html);
    const active = document.activeElement && box.contains(document.activeElement) ? document.activeElement.dataset.fk : null;
    if (box.dataset.sig === sig) {
      const next = document.createElement('div');
      next.innerHTML = html;
      for (const input of next.querySelectorAll('input[data-tf]')) { const mine = box.querySelector('input[data-tf="' + input.dataset.tf + '"]'); if (mine && document.activeElement !== mine) mine.value = input.value; }
      for (const live of next.querySelectorAll('[data-live]')) { const mine = box.querySelector('[data-live="' + live.dataset.live + '"]'); if (mine) mine.textContent = live.textContent; }
      for (const check of next.querySelectorAll('input[type=checkbox]')) { const mine = box.querySelector('[data-imp-id="' + check.closest('[data-imp-id]').dataset.impId + '"] input[' + (check.hasAttribute('data-imp-visible') ? 'data-imp-visible' : 'data-imp-included') + ']'); if (mine) mine.checked = check.checked; }
    } else {
      const wasOpen = box.querySelector('[data-fk="tf-adv"]')?.open;
      box.innerHTML = html;
      box.dataset.sig = sig;
      const adv = box.querySelector('[data-fk="tf-adv"]');
      if (adv && wasOpen) adv.open = true;
      if (active) box.querySelector('[data-fk="' + active + '"]')?.focus();
    }
    const chosen = selectedRef();
    document.body.toggleAttribute('data-dd-objedit', Boolean(chosen && chosen.status === 'ready' && !collapsed));
    // Al importar o elegir un objeto, el panel baja hasta él: queda debajo de la lista de componentes y no debe haber que buscarlo.
    if (chosen && chosen.id !== lastShown) { lastShown = chosen.id; scrollTarget = Date.now() + 4000; }
    scrollToChosen();
  }
  // El panel se vuelve a dibujar cuando termina de recalcularse la carcasa; durante unos segundos se repite el desplazamiento, salvo que la persona ya haya movido el panel.
  function scrollToChosen() {
    const box = $('dd-imports');
    if (!box || Date.now() > scrollTarget || !box.getClientRects().length) return;
    const row = box.querySelector('.dd-imp-row.sel');
    let scroller = row?.parentElement;
    while (scroller && !(scroller.scrollHeight > scroller.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(scroller).overflowY))) scroller = scroller.parentElement;
    if (!row || !scroller) return;
    if (!scroller.dataset.ddScrollWatch) { scroller.dataset.ddScrollWatch = '1'; for (const type of ['wheel', 'touchstart', 'keydown']) scroller.addEventListener(type, () => { scrollTarget = 0; }, { passive: true }); }
    scroller.scrollTop += row.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 8;
  }
  root.addEventListener('dd-references-changed', refreshImports);

  /* ---------- Componentes: editor ---------- */
  // Mover, tamaño y girar en pestañas: una fila por parámetro. La pestaña y el paso se recuerdan al redibujar.
  const COMP_STEPS = { move: [[0.1, 0.5, 1, 5], 'mm'], size: [[0.1, 0.2, 1, 5], 'mm'], turn: [[1, 5, 15, 90], '°'] };
  const compStep = { move: 0.5, size: 0.2, turn: 5 };
  let compTab = 'move';
  const MOVE_NAME = { x: 'Izquierda / Derecha', y: 'Abajo / Arriba', z: 'Atrás / Adelante' };
  const DIM_NAME = { pcbW: 'Ancho de placa', pcbH: 'Alto de placa', pcbT: 'Grosor de placa', w: 'Ancho', h: 'Alto', d: 'Profundidad', visW: 'Ancho visible', visH: 'Alto visible', glassW: 'Ancho del cristal', glassH: 'Alto del cristal', visOffX: 'Visor a lo ancho', visOffY: 'Visor a lo alto', holeDia: 'Diámetro de agujeros', holeSpacingX: 'Separación a lo ancho', holeSpacingY: 'Separación a lo alto', connH: 'Alto del conector', cableClear: 'Espacio del cable', usbW: 'Ancho del USB', usbH: 'Alto del USB', antennaZone: 'Zona de antena', dia: 'Diámetro', travel: 'Recorrido', extH: 'Alto exterior', outerDia: 'Diámetro exterior', innerDia: 'Diámetro interior', ledCount: 'Número de LED', diffuserH: 'Grosor del difusor', thermalGap: 'Espacio térmico' };
  const MAIN_DIMS = ['pcbW', 'pcbH', 'pcbT', 'w', 'h', 'd', 'outerDia', 'innerDia', 'dia'];
  const AXIS_OF = { pcbW: 'x', pcbH: 'y', pcbT: 'z', w: 'x', h: 'y', d: 'z' };
  const paramRow = (input, name, axis) => {
    const row = input.parentElement;
    row.classList.add('dd-p');
    if (axis) row.dataset.axis = axis;
    const label = row.matches('label') ? row : row.querySelector('label');
    labelText(label, name);
    return row;
  };
  const describe = (input, name, step) => { root.DDSliders.convert(input); root.DDSliders.describe(input, name, step); };
  function applyCompSteps(card) {
    for (const [tab, selector] of [['move', '#ci-x,#ci-y,#ci-z'], ['size', '[data-comp-dim]'], ['turn', '#ci-rx,#ci-ry,#ci-rz']]) {
      for (const input of card.querySelectorAll(selector)) root.DDSliders.describe(input, input.closest('.dd-p')?.dataset.name || input.getAttribute('aria-label'), compStep[tab]);
    }
  }
  function showCompTab(card) {
    for (const tab of card.querySelectorAll('[data-dd-tab]')) tab.setAttribute('aria-selected', String(tab.dataset.ddTab === compTab));
    for (const pane of card.querySelectorAll('[data-pane]')) pane.hidden = pane.dataset.pane !== compTab;
    const [values, unit] = COMP_STEPS[compTab];
    card.querySelector('.dd-steps-slot').innerHTML = root.__ddUI.chips(values, compStep[compTab], unit);
  }

  function componentEditor() {
    const x = $('ci-x');
    const card = x?.closest('.card-surface');
    if (!card || card.dataset.ddDone) return;
    card.dataset.ddDone = 'component';
    card.classList.add('dd-comp-editor');
    const [kind, name] = card.children;
    kind.classList.add('dd-hidden');
    name.classList.add('dd-comp-name');
    // Dos ideas distintas: estar en el diseño (se imprime y se corta para él) y verse en el visor (solo presentación).
    setLabel('ci-active', 'Incluido en el diseño');
    setLabel('ci-visible', 'Mostrar en el visor');
    $('ci-active').closest('.grid')?.insertAdjacentHTML('afterend', '<p class="dd-hint">«Incluido» decide si cuenta para el diseño. «Mostrar» solo cambia lo que usted ve.</p>');
    const moveGrid = $('ci-x').parentElement.parentElement, rotGrid = $('ci-rx').parentElement.parentElement;
    const extra = rotGrid.nextElementSibling;
    const pane = id => { const el = document.createElement('div'); el.dataset.pane = id; el.className = 'dd-pane'; return el; };
    const move = pane('move'), size = pane('size'), turn = pane('turn');
    const rows = [];
    for (const axis of ['x', 'y', 'z']) {
      rows.push([$('ci-' + axis), MOVE_NAME[axis], axis, move, 'move'], [$('ci-r' + axis), ROT_LABEL[axis], axis, turn, 'turn']);
    }
    for (const [input, label, axis, host, tab] of rows) {
      const row = paramRow(input, label, axis);
      row.dataset.name = label;
      host.appendChild(row);
      describe(input, label, compStep[tab]);
    }
    const dims = [...card.querySelectorAll('[data-comp-dim]')];
    let extraDims = null;
    if (dims.length) {
      const rest = [];
      for (const input of dims) {
        const key = input.dataset.compDim, label = DIM_NAME[key] || key;
        const row = paramRow(input, label, AXIS_OF[key]);
        row.dataset.name = label;
        describe(input, label, compStep.size);
        if (MAIN_DIMS.includes(key)) size.appendChild(row); else rest.push(row);
      }
      if (rest.length) {
        for (const row of rest) size.appendChild(row);
        extraDims = more('dims', rest, null);
        extraDims.querySelector('summary').textContent = 'Más medidas ▾';
        extraDims.dataset.pane = 'size';
      }
      extra.remove();
    } else size.appendChild(extra); // anillo LED: su alojamiento completo
    moveGrid.remove();
    rotGrid.remove();
    const tabs = make(root.__ddUI.tabs([['move', 'Mover'], ['size', 'Tamaño'], ['turn', 'Girar']], compTab)).firstElementChild;
    const slot = make('');
    slot.className = 'dd-steps-slot';
    name.after(tabs, move, size, turn, slot);
    if (extraDims) slot.after(extraDims);
    const options = [...card.children].filter(el => el.querySelector?.('#ci-active') || el.matches('p.dd-hint'));
    const box = more('component', options, $('ci-apply'));
    box.querySelector('summary').textContent = 'Opciones del componente ▾';
    card.addEventListener('click', event => {
      const tab = event.target.closest('[data-dd-tab]'), chip = event.target.closest('[data-dd-chip]');
      if (tab) { compTab = tab.dataset.ddTab; showCompTab(card); }
      else if (chip) { compStep[compTab] = Number(chip.dataset.ddChip); applyCompSteps(card); showCompTab(card); }
    });
    showCompTab(card);
    const actions = make('<button type="button" class="dd-btn" data-comp-act="dup">⧉ Duplicar</button><button type="button" class="dd-btn danger" data-comp-act="del">✕ Quitar componente</button>');
    actions.className = 'dd-two';
    actions.addEventListener('click', event => {
      const act = event.target.closest('[data-comp-act]')?.dataset.compAct;
      const id = root.__rebuild01UI.getSelected().id;
      if (act === 'dup') root.App.duplicateComp(id);
      else if (act === 'del') removeComponent(id);
    });
    box.querySelector('.dd-more-inner').appendChild(actions);
  }

  // Un soporte cuya pieza ya no existe (p. ej. «Cuerpo central» en una carcasa de 2 piezas) hace fallar el cálculo: se marca en la lista.
  function markOrphanMounts() {
    const api = root.App.__body01, pieces = new Set(api.getParts().map(p => p.id)), mounts = api.getState().screwlessMounts || [];
    if (!pieces.size) return;
    document.querySelectorAll('#r01-left-body .r01-mount-row').forEach(row => {
      const mount = mounts.find(m => m.id === row.dataset.mount);
      const marked = row.querySelector('[data-orphan]');
      if (mount && !pieces.has(mount.target)) { if (!marked) (row.querySelector('.min-w-0') || row).insertAdjacentHTML('beforeend', '<small class="dd-chg" data-orphan>⚠ Su pieza ya no existe: elija otra en «Más ajustes».</small>'); }
      else marked?.remove();
    });
  }

  /* ---------- Soportes: retenedores del anillo LED ---------- */
  // Reutiliza la definición existente (ScrewlessMounts.quycaLedRetainers): mismos ids, ángulos, Ø45, holgura de 0,4 mm, altura y anclaje al anillo.
  // Único cambio (BODY-FIX-LED-01): los arcos se centran en el anillo (u = v = 0). Las cotas u/v de la definición histórica (de 0,5 a 4 mm)
  // se midieron desde otro origen y, tomadas desde el centro del anillo, separaban cada retenedor de 3,3 a 4,4 mm en lugar de los 0,4 mm de diseño.
  const ledRetainers = () => root.ScrewlessMounts.quycaLedRetainers().map(m => ({ ...m, u: 0, v: 0 }));
  // Un retenedor es «del anillo LED» si lleva el id de la plantilla o es uno de los cuatro históricos (mismo nombre, curvo, Ø45): los proyectos guardados antes tienen otros ids.
  const LED_NAMES = ['Retenedor curvo d', 'Retenedor curvo S', 'Retenedor curvo I', 'Retenedor curvo I (copia)'];
  const isLedRetainer = m => String(m.id).startsWith('quyca_ret_') || (m.type === 'curved_retainer' && Number(m.diameter) === 45 && LED_NAMES.includes(m.name));
  function retainerState() {
    const st = root.App.__body01.getState();
    return {
      ring: (st.components || []).some(c => c.type === 'led_ring' && c.active !== false),
      have: new Set((st.screwlessMounts || []).filter(isLedRetainer).map(m => m.name)).size
    };
  }
  function addLedRetainers() {
    if (retainerState().have >= 4) return;
    root.App.__body01.edit(n => {
      const mounts = n.screwlessMounts || [];
      const names = new Set(mounts.filter(isLedRetainer).map(m => m.name));
      n.screwlessMounts = [...mounts, ...ledRetainers().filter(m => !names.has(m.name))];
    });
    root.App.toast('Se añadieron los 4 retenedores del anillo LED.', 'ok');
  }
  function removeLedRetainers() {
    root.App.__body01.edit(n => { n.screwlessMounts = (n.screwlessMounts || []).filter(m => !isLedRetainer(m)); });
    root.App.toast('Se quitaron los retenedores del anillo LED. «Deshacer» los recupera.', 'info');
  }
  function retainerBlock(anchor) {
    const { ring, have } = retainerState();
    const addBtn = have < 4 && ring ? '<button type="button" class="dd-btn" id="dd-led-retainers">＋ Añadir los 4 retenedores del anillo LED</button>' : '';
    const note = have >= 4 ? '<p class="dd-hint" id="dd-led-retainers-done">Los 4 retenedores del anillo LED ya están añadidos.</p>'
      : have === 0 && !ring ? '<p class="dd-hint" id="dd-led-retainers-need">Los retenedores del anillo LED aparecen cuando hay un anillo LED en «Componentes».</p>' : '';
    const removeBtn = have > 0 ? '<button type="button" class="dd-btn danger" id="dd-led-retainers-remove">✕ Quitar los retenedores del anillo LED</button>' : '';
    const block = make(note + addBtn + removeBtn);
    block.querySelector('#dd-led-retainers')?.addEventListener('click', addLedRetainers);
    block.querySelector('#dd-led-retainers-remove')?.addEventListener('click', removeLedRetainers);
    anchor.before(block);
  }

  /* ---------- Soportes: lista y nuevo ---------- */
  function supportList() {
    const add = $('r01-new-mount');
    if (!add || add.dataset.ddDone) return;
    add.dataset.ddDone = '1';
    const top = add.closest('.card-surface');
    const body = $('r01-left-body');
    const draft = $('md-type');
    const cards = [...body.querySelectorAll(':scope>.card-surface')];
    const listCard = cards.find(c => c.querySelector('.r01-mount-row') || /Soportes Integrados/.test(c.textContent));
    const cradle = $('r01-enable-cradle')?.closest('label');
    const kit = $('r01-kit-mount');
    add.className = 'dd-btn dash dd-add-big';
    add.textContent = '＋ Añadir soporte';
    kit.className = 'dd-link';
    kit.textContent = 'Añadir el kit completo (pantalla, LED y placa)';
    retainerBlock(kit);
    top.firstElementChild.classList.add('dd-hidden');
    top.querySelector('.grid')?.classList.remove('grid-cols-2');
    if (cradle) { cradle.querySelector('span').textContent = 'Usar la cuna interna de la carcasa'; more('support', [cradle], null); }
    // Una sola cosa a la vez: mientras se crea un soporte no se ve el resto.
    if (draft) {
      top.classList.add('dd-hide');
      listCard?.classList.add('dd-hide');
      draft.closest('.card-surface').classList.add('dd-draft');
    }
    if (listCard) {
      const title = listCard.firstElementChild;
      title.textContent = title.textContent.replace('Soportes Integrados', 'Tus soportes');
      listCard.classList.add('dd-support-list');
      listCard.querySelectorAll('.r01-mount-row').forEach(row => {
        const kind = row.lastElementChild;
        const raw = kind?.textContent.trim();
        if (kind && MOUNT_NAME[raw]) { kind.textContent = MOUNT_NAME[raw]; kind.classList.remove('font-mono'); }
      });
      const empty = [...listCard.querySelectorAll('div')].find(d => /Sin soportes sin tornillos/.test(d.textContent) && !d.children.length);
      if (empty) empty.textContent = 'Todavía no hay soportes.';
    }
    if (draft) supportDraft(draft);
  }

  function supportDraft(select) {
    const card = select.closest('.card-surface');
    card.firstElementChild.textContent = 'Nuevo soporte';
    select.classList.add('dd-hidden');
    select.before(typeCards(select, null));
    caption($('md-surface'), 'Cara interior');
    const target = caption($('md-target'), 'Pieza donde va');
    setLabel('md-u', 'A lo ancho (U, mm)');
    setLabel('md-v', 'A lo alto (V, mm)');
    const rest = [target, $('md-rot'), $('md-h'), ...['md-dia', 'md-cov', 'md-rclear', 'md-lock'].map($)].filter(Boolean).map(el => el.closest('label') || el);
    more('support-draft', rest, $('md-confirm').parentElement);
  }

  /* ---------- Soportes: editor ---------- */
  function supportEditor() {
    const name = $('mi-name');
    const card = name?.closest('.card-surface');
    if (!card || card.dataset.ddDone) return;
    card.dataset.ddDone = 'mount';
    const header = card.firstElementChild;
    header.querySelector('span').textContent = 'Tu soporte';
    const gizmo = header.querySelector('.flex.gap-1');
    const grid = name.nextElementSibling;
    const type = $('mi-type');
    const typeLabel = type.closest('label');
    typeLabel.classList.add('dd-hidden');
    const cards = typeCards(type, null);
    name.after(cards);
    const basic = make('', 'div');
    basic.className = 'grid grid-cols-2 gap-1.5';
    for (const id of ['mi-surface', 'mi-u', 'mi-v']) { const label = $(id)?.closest('label'); if (label) { label.classList.remove('col-span-2'); basic.appendChild(label); } }
    setLabel('mi-surface', 'Cara interior');
    setLabel('mi-u', 'A lo ancho (U, mm)');
    setLabel('mi-v', 'A lo alto (V, mm)');
    cards.after(basic);
    for (const axis of ['x', 'y', 'z']) { setLabel('mi-r' + axis, ROT_LABEL[axis]); setLabel('mi-' + axis, POS_LABEL[axis]); }
    const anchor = [...card.children].find(c => /Anclaje/.test(c.textContent) && c !== header);
    const buttons = [...card.children].find(c => c.querySelector('#mi-apply'));
    const report = card.nextElementSibling && !card.nextElementSibling.matches('.hidden') && card.nextElementSibling.classList.contains('card-surface') ? card.nextElementSibling : null;
    gizmo?.classList.add('dd-gizmo');
    more('mount', [gizmo, grid, anchor, report], buttons);
    $('mi-del').textContent = 'Quitar soporte';
    $('mi-apply').textContent = 'Aplicar';
    buttons.classList.add('dd-keep');
  }

  /* ---------- Textos ---------- */
  function textEditor() {
    const host = $('label-card');
    const card = host?.firstElementChild;
    if (!card || card.dataset.ddDone) return;
    card.dataset.ddDone = 'text';
    const title = card.firstElementChild;
    title.textContent = 'Tus textos';
    const actions = card.querySelector('[data-label-action="add"]')?.parentElement;
    const addButton = card.querySelector('[data-label-action="add"]');
    const colors = [...card.children].find(c => c.querySelector('[data-style]'));
    const rows = [...card.children].filter(c => c.querySelector('[data-label-select]'));
    const content = $('r01-left-body').querySelector('[data-label="text"]')?.closest('label');
    const fields = $('r01-left-body').querySelector('[data-label="face"]')?.closest('.grid');
    const template = card.querySelector('[data-label-action="template"]');
    const arrange = card.querySelector('[data-label-action="arrange"]');
    for (const r of rows) r.classList.add('dd-t-list', 'dd-text-row');
    title.classList.add('dd-t-list');
    // Lista: añadir debajo de los textos; plantilla, disposición y colores de tapa en «Más opciones».
    addButton.className = 'dd-btn dash dd-add-big dd-t-list';
    addButton.textContent = '＋ Añadir texto';
    (rows[rows.length - 1] || title).after(addButton);
    if (!rows.length) addButton.before(make('<p class="dd-hint">Todavía no hay textos.</p>'));
    const listBox = more('text-list', [template, arrange, colors], null);
    listBox.classList.add('dd-t-list');
    listBox.querySelector('summary').textContent = 'Más opciones ▾';
    addButton.after(listBox);
    actions?.classList.add('dd-hidden');
    // Edición de un solo texto.
    if (content && fields) {
      const back = make('← Volver a mis textos', 'button');
      back.type = 'button';
      back.id = 'dd-text-back';
      back.className = 'dd-btn dd-back-strong dd-t-edit';
      // Al volver se suelta el campo que se estaba escribiendo y la lista se redibuja con lo último escrito.
      back.addEventListener('click', () => { textEditing = false; document.activeElement?.blur?.(); root.__rebuild01UI.refresh(); apply(); });
      card.prepend(back);
      labelText(content, 'Lo que dice');
      content.classList.add('dd-t-edit');
      const basic = document.createElement('div');
      basic.className = 'grid grid-cols-2 gap-1.5 dd-t-edit';
      const pick = key => card.querySelector(`[data-label="${key}"]`)?.closest('label');
      const face = pick('face'), size = pick('size'), on = pick('enabled');
      if (face) { labelText(face, '¿En qué tapa?'); basic.appendChild(face); }
      if (size) { labelText(size, 'Tamaño de las letras (mm)'); basic.appendChild(size); }
      if (on) basic.appendChild(on);
      content.after(basic);
      const rest = more('text', [fields], null);
      rest.classList.add('dd-t-edit');
      basic.after(rest);
      const current = rows.find(r => r.className.includes('bg-cian/15'));
      const id = current?.querySelector('[data-label-remove]')?.dataset.labelRemove;
      if (id) {
        const remove = make('✕ Quitar este texto', 'button');
        remove.type = 'button';
        remove.className = 'dd-btn danger dd-t-edit';
        remove.dataset.labelRemove = id;
        rest.after(remove);
      }
      const dep = pick('depth');
      if (dep) labelText(dep, 'Profundidad / alto (mm)');
    }
    host.dataset.ddView = textEditing && content ? 'edit' : 'list';
    document.body.toggleAttribute('data-dd-textedit', host.dataset.ddView === 'edit' && screen() === 'text');
  }

  function apply() {
    const host = $('label-card');
    if (host) host.dataset.ddView = textEditing && host.querySelector('[data-label="text"]') ? 'edit' : 'list';
    document.body.toggleAttribute('data-dd-textedit', Boolean(host) && host.dataset.ddView === 'edit' && screen() === 'text');
  }

  /* ---------- común ---------- */
  function process() {
    if (busy || !guided()) return;
    busy = true;
    observers.forEach(o => o.disconnect());
    try {
      if (screen() !== lastScreen) { lastScreen = screen(); if (screen() !== 'text') textEditing = false; for (const k of Object.keys(moreOpen)) delete moreOpen[k]; libOpen = false; }
      const key = screen();
      if (key === 'electronics') componentList();
      if (key === 'supports') { supportList(); markOrphanMounts(); }
      if (key === 'text') textEditor();
      if (key === 'thread') threadBlock();
      const kind = root.__rebuild01UI?.getSelected().kind;
      if (key === 'electronics' && kind === 'component') componentEditor();
      if (key === 'supports' && kind === 'mount') supportEditor();
    } finally {
      busy = false;
      watch();
    }
  }

  function watch() {
    observers.forEach(o => o.disconnect());
    const left = $('r01-left-body'), inspector = $('r01-inspector-body');
    if (!left || !inspector) return;
    observers = [new MutationObserver(() => process()), new MutationObserver(() => process())];
    observers[0].observe(left, { childList: true, subtree: true });
    observers[1].observe(inspector, { childList: true });
  }

  function init() {
    // Tocar un texto de la lista o añadir uno abre su edición; «Volver a mis textos» regresa a la lista.
    $('r01-left-body').addEventListener('click', event => {
      if (!guided()) return;
      if (event.target.closest('[data-label-select]')) { textEditing = true; root.setTimeout(apply, 0); }
      else if (event.target.closest('[data-label-action="add"]')) textEditing = true;
      else if (event.target.closest('[data-label-remove]')) textEditing = false;
    }, true);
    $('r01-inspector-body').addEventListener('input', guardExclusion, true);
    watch();
    process();
  }

  root.__ddEditors = { init, process, refresh: process, isEditingText: () => textEditing };
})(typeof window !== 'undefined' ? window : globalThis);
