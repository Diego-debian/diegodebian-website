(function (root) {
  'use strict';

  // Una pantalla, una operación. «tool» es la mesa de trabajo existente que aporta los controles.
  // Cada pantalla aparece solo si corresponde al tipo de carcasa (ver route()).
  const CATALOG = {
    shape: { title: 'Forma', question: '¿Qué forma tendrá?', detail: 'Toca la que más te guste.', tool: 'design', panel: 'none', custom: true, group: 0 },
    size: { title: 'Dimensiones', question: '¿De qué tamaño?', detail: 'Las medidas van en milímetros.', tool: 'design', panel: 'none', custom: true, group: 0 },
    pieces: { title: 'Piezas', question: '¿En cuántas piezas?', detail: 'Elige cómo se imprimirá.', tool: 'design', panel: 'none', custom: true, group: 0 },
    thread: { title: 'Rosca', question: '¿Cómo es la rosca?', detail: 'Normalmente no hace falta cambiar nada.', tool: 'design', panel: 'right', group: 0 },
    closure: { title: 'Cierre', question: '¿Cómo se cierra?', detail: 'Elige cómo se unen las partes.', tool: 'joints', panel: 'none', custom: true, item: 'joint', group: 0 },
    electronics: { title: 'Componentes', question: '¿Qué va dentro?', detail: 'Añada las partes electrónicas.', tool: 'electronics', panel: 'left', item: 'component', optional: true, group: 1 },
    holes: { title: 'Aberturas', question: '¿Dónde quieres huecos?', detail: 'Para cables, botones o sonido.', tool: 'holes', panel: 'none', custom: true, optional: true, group: 1 },
    cable: { title: 'Paso de cable', question: '¿Pasa un cable?', detail: 'Ajusta el paso entre la pantalla y la placa.', tool: 'electronics', panel: 'left', optional: true, group: 1 },
    supports: { title: 'Soportes', question: 'Soportes para tus componentes', detail: 'Elige cómo se sujeta cada pieza.', tool: 'supports', panel: 'left', item: 'mount', optional: true, group: 1 },
    keyrings: { title: 'Argollas', question: '¿Quieres colgarla?', detail: 'Añade una argolla.', tool: 'keyrings', panel: 'left', optional: true, group: 2 },
    text: { title: 'Textos', question: '¿Qué quieres escribir?', detail: 'Los textos van en las tapas.', tool: 'text', panel: 'left', optional: true, group: 2 },
    colors: { title: 'Colores', question: '¿De qué color es cada pieza?', detail: 'Toque una pieza y elija su color.', tool: 'design', panel: 'none', custom: true, optional: true, group: 2 },
    measure: { title: 'Medir', question: '¿Quieres medir?', detail: 'Toca «Medir» y después dos puntos.', tool: 'design', panel: 'none', optional: true, group: 3 },
    review: { title: 'Revisar', question: 'Vamos a revisar', detail: 'Antes de descargar.', tool: 'design', panel: 'none', custom: true, group: 3 },
    export: { title: 'Descargar', question: 'Descarga tu carcasa', detail: 'Elige cómo quieres guardarla.', tool: 'export', panel: 'none', custom: true, group: 4 }
  };
  // Clave nueva: quien ya tenía guardado «cad» ve una vez el asistente y desde ahí se recuerda su elección.
  const MODE_KEY = 'dd_body_studio_mode_v2';
  const GROUPS = ['Carcasa', 'Por dentro', 'Detalles', 'Revisar', 'Descargar'];
  // A dónde lleva una pantalla que ya no existe para esta carcasa (p. ej. un aviso de «cierre» en una carcasa roscada).
  const FALLBACK = { closure: 'thread', thread: 'closure', pieces: 'thread' };
  let currentKey = 'shape';
  let mode = null;
  let detailOpen = false;
  let restoreDark = false;
  let preCleaned = false;
  let bootHold = !root.__ddHadAutosave && !/[?&]plantilla/.test(root.location.search);

  // Los avisos flotantes se pueden minimizar. Solo presentación: el texto y las acciones de recuperación
  // siguen en el aviso y vuelven al abrirlo. Un aviso con contenido nuevo aparece abierto.
  function minimizableNotices() {
    const SELECTOR = '#r01-build-failure,.dd-limit,.dd-float';
    const minimized = new Map(); // aviso → contenido que se minimizó
    const keyOf = n => n.id || (n.dataset.limitFor ? 'limit-' + n.dataset.limitFor : 'screen');
    const contentOf = n => [...n.children].filter(c => !c.classList.contains('dd-min')).map(c => c.textContent).join(' ').replace(/\s+/g, ' ').trim();
    const label = (n, on) => {
      if (!on) return '▾';
      if (n.classList.contains('dd-pending-card')) return '⚠ Cambio pendiente ▴';
      return n.classList.contains('dd-limit') ? '⚠ Límite alcanzado ▴' : '⚠ Ver aviso ▴';
    };
    const sync = () => {
      for (const key of [...minimized.keys()]) if (key === 'r01-build-failure' && document.getElementById(key)?.classList.contains('hidden')) minimized.delete(key);
      for (const notice of document.querySelectorAll(SELECTOR)) {
        const key = keyOf(notice);
        let button = notice.querySelector(':scope > .dd-min');
        if (!button) {
          button = document.createElement('button');
          button.type = 'button';
          button.className = 'dd-min';
          button.addEventListener('click', event => {
            event.stopPropagation();
            if (minimized.has(key)) minimized.delete(key); else minimized.set(key, contentOf(notice));
            sync();
          });
          notice.append(button); // al final: el primer botón del aviso sigue siendo su acción
        }
        if (minimized.has(key) && minimized.get(key) !== contentOf(notice)) minimized.delete(key);
        const on = minimized.has(key), text = label(notice, on);
        if (notice.classList.contains('dd-min-on') !== on) notice.classList.toggle('dd-min-on', on);
        if (button.textContent !== text) button.textContent = text;
        if (on) button.removeAttribute('aria-label'); else if (!button.hasAttribute('aria-label')) button.setAttribute('aria-label', 'Minimizar aviso');
        if (button.getAttribute('aria-expanded') !== String(!on)) button.setAttribute('aria-expanded', String(!on));
      }
    };
    let queued = false;
    new MutationObserver(() => {
      if (queued) return;
      queued = true;
      root.requestAnimationFrame(() => { queued = false; sync(); });
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class'] });
    sync();
  }

  function waitForApp() {
    if (!root.App || !root.App.__body01 || !root.__rebuild01UI || !root.__ddScreens || !document.getElementById('main-workspace')) {
      root.setTimeout(waitForApp, 40);
      return;
    }
    initialize();
  }

  function initialize() {
    if (document.getElementById('dd-guided-header')) return;
    mode = localStorage.getItem(MODE_KEY) === 'cad' ? 'cad' : 'guided';
    // En la primera visita la pantalla de carga espera a la carcasa limpia: así nunca se ve la plantilla de ejemplo.

    const header = document.createElement('section');
    header.id = 'dd-guided-header';
    header.setAttribute('aria-label', 'Diseño guiado');
    header.innerHTML = `
      <div class="dd-bar"><img src="./assets/brand/favicon_192.png" alt="DiegoDebian"><span class="dd-title"><b>DD Body Studio</b><small>Diseña tu carcasa en 3D</small></span><span class="dd-space"></span>
        <button type="button" id="dd-new" class="dd-pill" aria-label="Nuevo proyecto">＋ Nuevo</button>
        <button type="button" id="dd-open" class="dd-pill" aria-label="Abrir proyecto guardado">Abrir</button>
        <button type="button" id="dd-download-copy" class="dd-pill dd-copy" data-dd-download aria-label="Guardar copia de mi proyecto (.json)"><span class="dd-long">⬇ Guardar copia</span><span class="dd-short">⬇ Copia</span></button>
        <details class="dd-help" id="dd-help"><summary class="dd-pill">? Ayuda</summary><div>
          <label>Nombre del proyecto<input type="text" id="dd-project-name"></label>
          <div id="dd-previous"></div>
          <button type="button" id="dd-wizard-save">Guardar en este navegador</button>
          <button type="button" id="dd-wizard-open-cad">Modo avanzado</button>
          <p class="dd-privacy">Tus diseños se guardan en este navegador. Descarga una copia para conservarlos o abrirlos en otro dispositivo.</p>
          ${root.DD_SITE?.homeUrl ? `<a class="dd-home" href="${root.DD_SITE.homeUrl}">← Volver a ${root.DD_SITE.homeLabel || 'diegodebian.online'}</a>` : ''}
        </div></details>
      </div>
      <ol class="dd-steps" aria-label="Progreso del diseño">${GROUPS.map((name, n) => `<li><button type="button" data-group="${n}"><s>${n + 1}</s>${name}</button></li>`).join('')}</ol>`;
    const workspace = document.getElementById('main-workspace');
    workspace.parentElement.insertBefore(header, workspace);

    const head = document.createElement('div');
    head.id = 'dd-head';
    head.innerHTML = '<div class="dd-eyebrow"><span id="dd-wizard-title"></span> · <span id="dd-wizard-count"></span></div><h1 id="dd-question"></h1><p id="dd-wizard-detail"></p>';
    const screen = document.createElement('div');
    screen.id = 'dd-screen';
    workspace.append(head, screen);

    const views = document.createElement('div');
    views.id = 'dd-views';
    views.innerHTML = '<div class="dd-corner"><button type="button" id="dd-expand" aria-pressed="false" aria-label="Ampliar vista">Ampliar vista</button><button type="button" id="dd-corner-undo">↶ Deshacer</button><button type="button" id="dd-fit">Ver todo</button><button type="button" id="dd-compact" class="dd-compact-toggle">Achicar vista</button></div><div class="dd-seg"><button type="button" data-view="exterior" class="on">Por fuera</button><button type="button" data-view="transparent">Por dentro</button><button type="button" data-view="exploded">Piezas</button></div>';
    document.getElementById('panel-center').appendChild(views);

    // «Ampliar vista»: el visor ocupa la pantalla y vuelve con el mismo botón o con Escape.
    const expand = document.getElementById('dd-expand');
    const setExpanded = on => {
      document.body.toggleAttribute('data-dd-expanded', on);
      expand.setAttribute('aria-pressed', String(on));
      expand.textContent = on ? 'Cerrar vista ampliada' : 'Ampliar vista';
      expand.setAttribute('aria-label', expand.textContent);
      root.setTimeout(() => { root.dispatchEvent(new Event('resize')); requestFit(); }, 60);
    };
    expand.addEventListener('click', () => setExpanded(!document.body.hasAttribute('data-dd-expanded')));
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && document.body.hasAttribute('data-dd-expanded')) setExpanded(false); });
    // Los avisos flotan sobre el visor: la hoja de estilos necesita saber dónde empieza y dónde acaba.
    const visor = document.getElementById('panel-center');
    const placeNotices = () => {
      const box = visor.getBoundingClientRect();
      document.body.style.setProperty('--dd-vt', Math.round(box.top) + 'px');
      document.body.style.setProperty('--dd-vb', Math.round(box.bottom) + 'px');
    };
    new ResizeObserver(placeNotices).observe(visor);
    root.addEventListener('resize', () => root.requestAnimationFrame(placeNotices));
    minimizableNotices();

    const footer = document.createElement('nav');
    footer.id = 'dd-guided-footer';
    footer.setAttribute('aria-label', 'Navegación del diseño');
    footer.innerHTML = '<div class="dd-nav"><button type="button" id="dd-wizard-previous" class="dd-btn quiet">Atrás</button><button type="button" id="dd-wizard-skip" class="dd-btn quiet">Omitir</button><button type="button" id="dd-wizard-next" class="dd-btn primary">Continuar</button></div>';
    workspace.parentElement.insertBefore(footer, workspace.nextSibling);

    const modeButton = document.createElement('button');
    modeButton.id = 'dd-mode-switch';
    modeButton.type = 'button';
    modeButton.className = 'px-3 py-2 rounded-lg border border-cian/40 text-cian font-bold';
    modeButton.textContent = 'Diseño guiado';
    modeButton.addEventListener('click', () => setMode('guided'));
    document.querySelector('body > header > div:first-child')?.appendChild(modeButton);

    document.getElementById('dd-wizard-save').addEventListener('click', saveLocally);
    document.getElementById('dd-open').addEventListener('click', () => document.getElementById('file-open-json').click());
    // «Nuevo proyecto» solo abre la pantalla de inicio; el proyecto actual no se toca hasta elegir una opción (y si tiene cambios, antes se pregunta).
    document.getElementById('dd-new').addEventListener('click', () => root.__ddStart.show({ first: false }));
    document.getElementById('dd-help').addEventListener('toggle', renderPrevious);
    document.getElementById('dd-help').addEventListener('click', event => { if (event.target.tagName === 'BUTTON') event.currentTarget.open = false; });
    header.querySelector('.dd-steps').addEventListener('click', event => {
      const button = event.target.closest('[data-group]');
      if (button) goToStep(route().find(key => CATALOG[key].group === Number(button.dataset.group)));
    });
    const undo = document.getElementById('dd-corner-undo'), appUndo = document.getElementById('btn-undo');
    const syncUndo = () => { undo.disabled = appUndo.disabled; };
    new MutationObserver(syncUndo).observe(appUndo, { attributes: true, attributeFilter: ['disabled'] });
    syncUndo();
    undo.addEventListener('click', () => root.App.undo());
    const name = document.getElementById('dd-project-name'), appName = document.getElementById('project-name-input');
    document.getElementById('dd-help').addEventListener('toggle', () => { name.value = appName.value; });
    name.addEventListener('change', () => {
      appName.value = name.value;
      for (const type of ['input', 'change']) appName.dispatchEvent(new Event(type, { bubbles: true }));
    });
    document.getElementById('dd-fit').addEventListener('click', () => root.App.__body01.fitView());
    document.getElementById('dd-compact').addEventListener('click', event => {
      const compact = document.body.toggleAttribute('data-dd-compact');
      event.currentTarget.textContent = compact ? 'Agrandar vista' : 'Achicar vista';
      requestFit();
    });
    views.querySelector('.dd-seg').addEventListener('click', event => {
      const button = event.target.closest('[data-view]');
      if (button) showView(button.dataset.view);
    });
    root.matchMedia('(min-width: 900px)').addEventListener('change', requestFit);
    root.matchMedia('(min-width: 700px)').addEventListener('change', requestFit);

    document.getElementById('dd-wizard-open-cad').addEventListener('click', () => setMode('cad'));
    document.getElementById('dd-wizard-previous').addEventListener('click', () => navigate(-1));
    document.getElementById('dd-wizard-next').addEventListener('click', () => navigate(1));
    document.getElementById('dd-wizard-skip').addEventListener('click', () => navigate(1));
    buildScreenParts();
    root.__ddGuidedBuilder = { setMode, goToStep, requestFit, route, getState: () => ({ mode, step: route().indexOf(currentKey), choice: currentKey, route: route() }) };
    setMode(mode);
  }

  function showView(view) {
    root.App.setViewMode(view);
    for (const b of document.querySelectorAll('#dd-views [data-view]')) b.classList.toggle('on', b.dataset.view === view);
  }

  // Encuadrar solo al abrir, al cambiar de forma o de tamaño de pantalla; nunca al seleccionar algo.
  function requestFit() {
    root.setTimeout(async () => {
      await root.App.__body01.whenIdle();
      root.requestAnimationFrame(() => root.requestAnimationFrame(() => { if (mode === 'guided') root.App.__body01.fitView(); }));
    }, 60);
  }

  function setMode(next) {
    mode = next === 'cad' ? 'cad' : 'guided';
    const dark = document.documentElement.classList.contains('dark');
    if (mode === 'guided' && dark) { root.App.toggleTheme(); restoreDark = true; }
    if (mode === 'cad' && restoreDark) { root.App.toggleTheme(); restoreDark = false; }
    localStorage.setItem(MODE_KEY, mode);
    if (mode === 'cad') {
      delete document.body.dataset.ddScreen;
      for (const name of ['data-dd-detail', 'data-dd-more', 'data-dd-compact', 'data-dd-editing', 'data-dd-tech']) document.body.removeAttribute(name);
      detailOpen = false;
      root.__ddScreens.reset();
    }
    placeFailureBanner();
    const wasMode = document.body.classList.contains('dd-guided-mode');
    document.body.classList.toggle('dd-guided-mode', mode === 'guided');
    const settings = root.App.__body01.getState().manufacturing || {};
    root.App.__body01.setGridVisible(settings.showGrid !== false);
    root.App.__body01.setViewerLook(mode === 'guided');
    root.App.__body01.setBedVisible(mode === 'cad' && Boolean(settings.showBed));
    document.getElementById('dd-mode-switch')?.classList.toggle('hidden', mode === 'guided');
    const header = document.getElementById('dd-guided-header');
    const footer = document.getElementById('dd-guided-footer');
    if (mode === 'guided') {
      header?.classList.remove('hidden');
      footer?.classList.remove('hidden');
      document.getElementById('main-workspace')?.classList.add('dd-guided-workspace');
      showScreen();
      root.__rebuild01UI.refresh();
      requestFit();
    } else {
      header?.classList.add('hidden');
      footer?.classList.add('hidden');
      const workspace = document.getElementById('main-workspace');
      workspace?.removeAttribute('data-wizard-panel');
      workspace?.classList.remove('dd-guided-workspace');
      document.querySelectorAll('#panel-left,#panel-right,#panel-center').forEach(el => el.classList.remove('dd-wizard-hidden'));
      root.App.setMobilePanel('center');
      // El editor avanzado recupera sus paneles originales, sin la reorganización del asistente.
      if (wasMode) root.__rebuild01UI.refresh();
    }
    root.setTimeout(() => root.dispatchEvent(new Event('resize')), 100);
    endBoot();
  }

  // En el asistente el aviso de recuperación vive dentro del visor: así nunca empuja los controles. En el modo avanzado vuelve a su sitio.
  let bannerHome = null;
  function placeFailureBanner() {
    const banner = document.getElementById('r01-build-failure'), visor = document.getElementById('panel-center');
    if (!banner || !visor) return;
    bannerHome ||= { parent: banner.parentNode, next: banner.nextSibling };
    if (mode === 'guided') visor.appendChild(banner);
    else bannerHome.parent.insertBefore(banner, bannerHome.next);
  }

  // Pestañas y selector de paso compartidos por las pantallas del asistente.
  const tabsHtml = (entries, current) => `<div class="dd-tabs" role="tablist">${entries.map(([id, name]) => `<button type="button" role="tab" data-dd-tab="${id}" aria-selected="${id === current}">${name}</button>`).join('')}</div>`;
  const chipsHtml = (values, current, unit) => `<div class="dd-steprow" role="group" aria-label="Paso de ajuste"><span>Paso</span>${values.map(v => `<button type="button" data-dd-chip="${v}" aria-pressed="${v === current}">${v}${unit === '°' ? '°' : ''}</button>`).join('')}${unit === '°' ? '' : '<span>mm</span>'}</div>`;
  root.__ddUI = { tabs: tabsHtml, chips: chipsHtml };

  // Retira la pantalla de carga (html.dd-boot) cuando el asistente ya está dibujado.
  function endBoot() {
    if (bootHold || !document.documentElement.classList.contains('dd-boot')) return;
    root.requestAnimationFrame(() => root.requestAnimationFrame(() => document.documentElement.classList.remove('dd-boot')));
  }

  // Piezas propias del asistente dentro de los paneles existentes: volver a la lista y la tarjeta de revisión.
  function buildScreenParts() {
    const back = document.createElement('button');
    back.type = 'button';
    back.id = 'dd-detail-back';
    back.className = 'dd-btn quiet';
    back.textContent = '← Volver a la lista';
    back.addEventListener('click', () => { document.activeElement?.blur?.(); setDetail(false); root.__rebuild01UI.refresh(); });
    document.getElementById('panel-right').prepend(back);

    // Tocar un elemento de la lista abre su editor, que vive en el inspector.
    document.getElementById('panel-left').addEventListener('click', event => {
      if (mode !== 'guided' || event.target.closest('label,input')) return;
      if (event.target.closest('[data-comp],[data-mount],[data-joint],#r01-new-joint')) setDetail(true);
    });
    new MutationObserver(onInspectorRendered).observe(document.getElementById('r01-inspector-body'), { childList: true });

    const forget = () => { root.__rebuild01UI.discardDrafts(); root.__ddScreens.reset(); if (detailOpen) setDetail(false); };
    const newProject = root.App.newProject;
    // Un proyecto nuevo siempre empieza en el primer paso («Carcasa»), venga de donde venga: la pantalla y el indicador de progreso lo siguen.
    root.App.newProject = (...args) => {
      forget();
      const out = newProject(...args);
      if (mode === 'guided') {
        currentKey = 'shape';
        showScreen();
        startClean().then(() => { if (mode === 'guided') { currentKey = 'shape'; showScreen(); requestFit(); } });
      }
      requestFit();
      return out;
    };
    const openProject = root.ReferenceModels.openProject;
    root.ReferenceModels.openProject = async (...args) => {
      forget();
      const out = await openProject(...args);
      // Un proyecto abierto empieza en el primer paso; si se cancela la apertura (out === false) el proyecto y el paso siguen como estaban.
      if (mode === 'guided') { if (out !== false) currentKey = 'shape'; showScreen(); }
      requestFit();
      return out;
    };
    // Primera visita de este navegador (nada guardado antes de cargar la página): carcasa limpia, no la plantilla de ejemplo.
    if (!root.__ddHadAutosave && mode === 'guided' && !/[?&]plantilla/.test(root.location.search)) startClean(true);
    else bootHold = false;
    root.__ddEditors?.init();
    root.__ddStart?.init();
    root.__ddProjects?.init();
    root.__ddViewer?.init();
    root.__ddScreens.init({ goToKey, stepKey: () => currentKey, isGuided: () => mode === 'guided', showView, requestFit, openTechnical, route, refresh: () => { if (mode === 'guided') renderWizard(); } });
  }

  // Carcasa limpia: la plantilla de ejemplo sin componentes, textos, aberturas, cuna interna ni paso de cable. Conserva su tamaño y todos sus valores.
  function applyClean(n, env) {
    if (env && n.enclosure.sizeMode !== 'explicit') {
      n.enclosure.sizeMode = 'explicit';
      n.enclosure.width = Number(env.totalOuterW.toFixed(2));
      n.enclosure.height = Number(env.totalOuterH.toFixed(2));
      n.enclosure.depth = Number(env.totalOuterD.toFixed(2));
    }
    n.projectName = 'Mi carcasa';
    n.components = [];
    n.holes = [];
    n.keyringAnchors = [];
    n.screwlessMounts = [];
    n.enclosure.includeInternalCradle = false;
    n.cablePassage = { ...(n.cablePassage || {}), enabled: false };
    // Proyecto nuevo sin base sísmica ni rasgos del animal: lo opcional se añade a propósito (pantalla «Dimensiones»).
    n.enclosure.includeBase = false;
    n.animal = 'neutral';
    if (n.labels) n.labels.items = [];
    else n.labels = { items: [], seeded: 'quyca' }; // igual que dejaba la plantilla de ejemplo: sin textos y sin volver a sembrar los de QUYCA
  }
  // Primera visita: el motor llama a esto antes de su primera construcción, así no se construye la plantilla de ejemplo para descartarla enseguida.
  root.__ddPrepareFirstState = (state, env) => {
    if (!bootHold || localStorage.getItem(MODE_KEY) === 'cad') return false;
    applyClean(state, env);
    preCleaned = true;
    return true;
  };

  // Solo se usa en proyectos nuevos; un proyecto abierto o guardado nunca pasa por aquí.
  async function startClean(firstVisit = false) {
    try { await cleanProject(); } finally { bootHold = false; endBoot(); }
    // Primera visita: la carcasa limpia ya está detrás; esta pantalla deja elegir un modelo QUYCA, una nueva o un proyecto guardado.
    if (firstVisit && mode === 'guided') root.__ddStart?.show({ first: true });
  }

  async function cleanProject() {
    const api = root.App.__body01;
    await api.whenIdle();
    // Si mientras tanto se abrió otro proyecto o se cambió de modo, no se toca nada.
    if (mode !== 'guided' || !(preCleaned || ['QUYCA AXOLOTL-01', 'QUYCA PROYECTO NUEVO'].includes(api.getState().projectName))) return;
    if (preCleaned) preCleaned = false; // la carcasa limpia ya se construyó directamente: no hay nada que reconstruir
    else api.edit(n => applyClean(n, api.getEnv()));
    await api.whenIdle();
    // El proyecto limpio es el primer estado del historial: «Deshacer» no vuelve a la plantilla de ejemplo.
    api.resetHistory?.();
    root.__ddViewer?.showAll();
    root.__ddScreens.refresh?.();
    if (mode === 'guided') { renderWizard(); requestFit(); }
  }

  function onInspectorRendered() {
    if (mode !== 'guided') return;
    const step = CATALOG[currentKey];
    if (step.tool === 'design') markInspectorSections();
    if (!detailOpen || document.body.hasAttribute('data-dd-tech')) return;
    const draft = step.item === 'joint' && root.__rebuild01UI.hasJointDraft();
    if (!draft && root.__rebuild01UI.getSelected().kind !== step.item) return setDetail(false);
    document.getElementById('dd-detail-back').hidden = draft;
  }

  // El botón de regreso dice a dónde vuelve según la pantalla.
  const BACK = { electronics: '← Volver a mis componentes', supports: '← Volver a mis soportes' };
  const backLabel = () => BACK[currentKey] || '← Volver a la lista';

  // El componente que se edita está dentro de la carcasa: mientras se edita se ve «por dentro» y al salir se recupera la vista.
  let viewBeforeEdit = false;
  function showEdited(open) {
    if (open && !viewBeforeEdit && document.querySelector('#dd-views [data-view="exterior"].on')) { viewBeforeEdit = true; showView('transparent'); }
    else if (!open && viewBeforeEdit) { viewBeforeEdit = false; showView('exterior'); }
  }

  function setDetail(open) {
    detailOpen = open;
    showEdited(open && currentKey === 'electronics');
    const panel = open ? 'right' : document.body.hasAttribute('data-dd-more') ? 'left' : CATALOG[currentKey].panel;
    if (!open) { document.body.removeAttribute('data-dd-tech'); document.getElementById('dd-detail-back').textContent = backLabel(); }
    else if (!document.body.hasAttribute('data-dd-tech')) document.getElementById('dd-detail-back').textContent = backLabel();
    document.getElementById('main-workspace').dataset.wizardPanel = panel;
    document.body.toggleAttribute('data-dd-detail', open);
    showPanel(panel);
    if (open) document.getElementById('dd-detail-back').hidden = CATALOG[currentKey].item === 'joint' && root.__rebuild01UI.hasJointDraft() && !document.body.hasAttribute('data-dd-tech');
  }

  // Al salir de «Medir» el visor vuelve a su estado normal.
  function leaveMeasure() {
    if (!document.getElementById('measure-readout').classList.contains('hidden')) root.App.toggleMeasureTool();
    if (document.getElementById('btn-colmap').classList.contains('bg-carmesi')) root.App.toggleCollisionMap();
    if (!document.getElementById('vm-exterior').classList.contains('bg-cian')) root.App.setViewMode('exterior');
  }

  function renderWizard() {
    const step = CATALOG[currentKey], keys = route(), index = keys.indexOf(currentKey);
    const count = document.getElementById('dd-wizard-count');
    if (!count) return;
    count.textContent = `Paso ${index + 1} de ${keys.length}`;
    document.getElementById('dd-wizard-title').textContent = step.title;
    document.getElementById('dd-question').textContent = step.question;
    document.getElementById('dd-wizard-detail').textContent = step.detail;
    const group = step.group;
    document.querySelectorAll('.dd-steps li').forEach((li, n) => { li.classList.toggle('done', n < group); li.classList.toggle('now', n === group); });
    document.getElementById('dd-wizard-previous').disabled = index === 0;
    document.getElementById('dd-wizard-skip').hidden = !step.optional;
    document.getElementById('dd-wizard-next').hidden = index === keys.length - 1;
  }

  function showScreen() {
    if (!route().includes(currentKey)) currentKey = FALLBACK[currentKey] && route().includes(FALLBACK[currentKey]) ? FALLBACK[currentKey] : 'shape';
    const step = CATALOG[currentKey];
    const resized = (document.body.dataset.ddScreen === 'measure') !== (currentKey === 'measure'); // «Medir» cambia el alto del visor
    if (document.body.dataset.ddScreen === 'measure' && currentKey !== 'measure') leaveMeasure();
    if (resized) requestFit();
    document.body.dataset.ddScreen = currentKey;
    if (currentKey !== 'text') document.body.removeAttribute('data-dd-textedit'); // no dejar el visor reducido al salir de editar un texto
    detailOpen = false;
    document.body.removeAttribute('data-dd-more');
    document.body.removeAttribute('data-dd-tech');
    root.__rebuild01UI.setWorkspace(step.tool);
    if (step.tool === 'design') {
      root.App.selectItem('enclosure', 'enclosure');
      markInspectorSections();
    }
    if (step.panel === 'right') root.App.setRightTab('inspector');
    setDetail(step.item === 'joint' && root.__rebuild01UI.hasJointDraft());
    renderWizard();
    root.__ddScreens.show(currentKey);
    root.setTimeout(() => root.dispatchEvent(new Event('resize')), 100);
  }

  function showPanel(panel) {
    for (const id of ['panel-left', 'panel-right']) {
      const el = document.getElementById(id);
      el.classList.toggle('dd-wizard-hidden', id !== `panel-${panel}`);
      el.classList.toggle('hidden', id !== `panel-${panel}`);
      el.classList.toggle('flex', id === `panel-${panel}`);
    }
    const center = document.getElementById('panel-center');
    center.classList.remove('hidden');
    center.classList.add('flex');
  }

  // Cada grupo técnico del inspector de la carcasa se marca; la hoja de estilos decide en qué pantalla se ve.
  function markInspectorSections() {
    const body = document.getElementById('r01-inspector-body');
    if (!body) return;
    for (const group of body.querySelectorAll('.card-surface>.border-t')) {
      const title = group.querySelector(':scope>div:first-child')?.textContent.trim() || '';
      const kind = /Refuerzos Laterales/.test(title) ? 'refuerzos' : /Rosca Perimetral/.test(title) ? 'rosca' : /Asientos Frontales/.test(title) ? 'asientos' : '';
      if (kind) group.dataset.ddSection = kind;
    }
  }

  // Las pantallas que corresponden a esta carcasa, en orden. Solo lee el proyecto: navegar nunca lo modifica.
  function route() {
    const st = root.App.__body01.getState();
    const round = st.enclosure?.enclosureType === 'circular_threaded';
    const keys = ['shape', 'size'];
    if (round) {
      if (root.__ddScreens.piecesChoice()) keys.push('pieces');
      keys.push('thread');
    } else keys.push('closure');
    keys.push('electronics', 'holes');
    const kinds = new Set((st.components || []).map(c => c.type));
    // El paso entre pantalla y placa solo existe si hay cuna interna, pasaje activo y ambas piezas.
    if (st.enclosure?.includeInternalCradle !== false && st.cablePassage?.enabled !== false && kinds.has('oled') && kinds.has('mcu')) keys.push('cable');
    keys.push('supports', 'keyrings', 'text', 'colors', 'measure', 'review', 'export');
    return keys;
  }

  function goToKey(key) {
    const keys = route();
    const target = keys.includes(key) ? key : keys.includes(FALLBACK[key]) ? FALLBACK[key] : null;
    if (target) goToStep(target);
  }

  function goToStep(where) {
    const keys = route();
    let target = typeof where === 'string' && keys.includes(where) ? where : keys[Math.max(0, Math.min(keys.length - 1, Number.isInteger(where) ? where : keys.indexOf(currentKey)))] || 'shape';
    // No se llega a Descargar con un error bloqueante: se queda en Revisar, donde cada aviso lleva al paso que lo arregla.
    if (target === 'export' && currentKey !== 'export' && keys.includes('review') && root.__ddScreens.hasBlocking()) {
      root.App.toast('Antes de descargar hay que corregir un aviso. Cada uno tiene su botón.', 'err');
      target = 'review';
    }
    currentKey = target;
    showScreen();
  }

  function navigate(delta) {
    const keys = route();
    const next = keys.indexOf(currentKey) + delta;
    if (next < 0 || next >= keys.length) return;
    goToStep(keys[next]);
  }

  // Ajustes técnicos de la carcasa (refuerzos, asientos): el mismo inspector, sin los campos de la pantalla principal.
  function openTechnical() {
    document.body.setAttribute('data-dd-tech', '');
    root.App.setRightTab('inspector');
    setDetail(true);
    document.getElementById('dd-detail-back').textContent = '← Volver';
    document.getElementById('dd-detail-back').hidden = false;
  }

  // Proyectos reemplazados que este navegador aún conserva (hasta 3): se pueden recuperar desde el menú.
  function renderPrevious() {
    const box = document.getElementById('dd-previous'), list = root.__ddProjects?.previous() || [];
    if (!box) return;
    box.replaceChildren();
    list.forEach((entry, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.ddPrevious = String(index);
      button.textContent = `↶ Recuperar «${entry.name}» (${root.__ddProjects.when(entry.at)})`;
      button.addEventListener('click', () => root.__ddProjects.restorePrevious(index));
      box.appendChild(button);
    });
  }

  function saveLocally() {
    try {
      localStorage.setItem('quyca_body_studio_autosave', root.App.__body01.getStateJSON());
      root.App.toast('Proyecto guardado en este dispositivo.', 'ok');
    } catch (error) {
      root.App.toast(`No se pudo guardar localmente: ${error.message}`, 'err');
    }
  }

  waitForApp();
})(typeof window !== 'undefined' ? window : globalThis);
