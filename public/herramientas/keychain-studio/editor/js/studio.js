/* Controlador de la interfaz de Keychain Studio. Habla con el motor solo a través de DDEngine. */
'use strict';

(() => {
  const { $, $$, el, icon, numberControl, tabs, toast, dialog, store } = window.DDUI;
  const Engine = window.DDEngine;
  const Viewport = window.DDViewport;
  const WHATSAPP = 'https://wa.me/573112449753';
  const SHAPES = { rounded: 'Redondeada', rectangular: 'Rectangular', oval: 'Ovalada', tag: 'Etiqueta' };
  const HOLES = { left: 'izquierda', right: 'derecha', top: 'arriba', none: 'sin agujero' };
  const mm = (v) => Number(v).toFixed(1).replace('.', ',');

  let state, mode = 'simple', customFontName = '';
  let model = null;          // { build, validation, params, fontEntry }
  let stale = true;          // true mientras lo visible no corresponda a los controles
  let sequence = 0, timer = null, viewerOk = false;
  let initStarted = false;
  const numbers = {};

  const ui = {};
  const dialogs = {};

  /* ------------------------------ estado -> controles ------------------------------ */

  function syncControls() {
    if (document.activeElement !== ui.text) ui.text.value = state.text;
    $('#text-count').textContent = `${state.text.length}/${Engine.TEXT_MAX}`;
    ui.font.value = state.fontId;
    $('#f-autoSize').checked = state.autoSize;
    for (const [key, control] of Object.entries(numbers)) control.set(state[key]);
    numbers.cornerRadius.disable(state.shape === 'rectangular' || state.shape === 'oval');
    const noHole = state.holePosition === 'none';
    for (const key of ['holeDiameter', 'holeEdgeMargin', 'holeOffsetX', 'holeOffsetY']) numbers[key].disable(noHole);
    for (const name of ['shape', 'holePosition']) {
      const radio = $(`input[name="${name}"][value="${state[name]}"]`);
      if (radio) radio.checked = true;
    }
    $('#f-material').value = state.material;
    $('#f-nozzle').value = String(state.nozzle);
    for (const key of ['baseColor', 'textColor']) {
      $(`#f-${key}`).value = state[key].toLowerCase();
      $(`#v-${key}`).textContent = state[key].toUpperCase();
      $$(`[data-swatches="${key}"] button`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.hex === state[key].toUpperCase())));
    }
  }

  function set(patch, delay = 60) {
    Object.assign(state, patch);
    syncControls();
    schedule(delay);
  }

  function replaceState(next, delay = 0) {
    state = next;
    syncControls();
    schedule(delay);
  }

  /* ------------------------------ generación ------------------------------ */

  function schedule(delay) {
    markStale();
    clearTimeout(timer);
    timer = setTimeout(rebuild, delay);
  }

  function markStale() {
    stale = true;
    $('#btn-download').disabled = true;
    $('#btn-quote').disabled = true;
    $$('[data-export]').forEach((b) => { b.disabled = true; });
  }

  async function rebuild() {
    const run = ++sequence;               // descarta resultados que llegan tarde
    const params = { ...state };
    setStatus('busy', 'Generando…');
    $('#font-state').textContent = 'Cargando…';
    try {
      const fontEntry = await Engine.loadFont(params.fontId);
      if (run !== sequence) return;
      const build = Engine.build(params, fontEntry);
      const validation = Engine.validate(build, params);
      const previous = model?.build;
      if (state.autoSize) {
        state.width = build.meta.effectiveWidth;
        state.height = build.meta.effectiveHeight;
      }
      model = { build, validation, params: { ...state }, fontEntry };
      Engine.dispose(previous);
      stale = false;
      $('#font-state').textContent = '';
      $('.stage').dataset.stale = 'false';
      if (viewerOk) { stageState(null); Viewport.update(build, params, measures()); }
      syncControls();
      render();
    } catch (err) {
      if (run !== sequence) return;
      console.error('[generación]', err);
      $('#font-state').textContent = '';
      $('.stage').dataset.stale = 'true';
      setStatus('error', 'No se pudo generar');
      stageState('error', `No se pudo generar el modelo: ${err?.message || String(err)}`);
      showNotices([{ level: 'error', title: 'No se pudo generar el modelo.', text: 'La imagen muestra el diseño anterior y la descarga está desactivada.', action: ['Reintentar', () => schedule(0)] }]);
    }
  }

  const measures = () => ({
    width: model.validation.baseStats.bbox.x,
    height: model.validation.baseStats.bbox.y,
    total: model.build.meta.totalThickness,
  });

  /* ------------------------------ presentación ------------------------------ */

  function setStatus(level, text) {
    const node = $('#status');
    node.dataset.level = level;
    node.replaceChildren(level === 'busy' ? el('span', { class: 'dd-spinner', 'aria-hidden': 'true' }) : icon(level), document.createTextNode(text));
  }

  function stageState(kind, text) {
    const node = $('#stage-state');
    node.hidden = !kind;
    node.classList.toggle('is-loading', kind === 'loading');
    if (!kind) return;
    node.replaceChildren(el('span', { class: kind === 'loading' ? 'dd-spinner' : '', 'aria-hidden': 'true' }), el('span', { text }));
    if (kind === 'error') node.append(el('button', { type: 'button', class: 'dd-btn dd-btn-secondary', text: 'Recargar', onclick: () => location.reload() }));
  }

  function message({ level, title, text, action }) {
    const body = el('div', {}, el('strong', { text: title }), text ? el('span', { text }) : null);
    if (action) body.append(el('br'), el('button', { type: 'button', class: 'dd-btn', text: action[0], onclick: action[1] }));
    return el('li', { class: 'dd-msg', 'data-level': level }, icon(level), body);
  }

  function showNotices(items) {
    const host = $('#notices');
    const key = JSON.stringify(items.map((i) => [i.level, i.title, i.text]));
    if (host.dataset.key === key) return; // evita repetir el anuncio al lector de pantalla
    host.dataset.key = key;
    host.replaceChildren(...items.map(message));
  }

  /* Traduce las comprobaciones del motor a lenguaje de cliente. No cambia niveles ni reglas. */
  function plainNotices() {
    const { validation, params, fontEntry, build } = model;
    const list = [];
    const goAdvanced = ['Abrir modo avanzado', () => setMode('advanced')];
    if (!params.text.trim()) list.push({ level: 'warn', title: 'Escribe el texto de tu llavero.', text: 'Por ahora solo se genera la base.' });
    if (fontEntry.type === 'builtin' && params.fontId !== 'builtin_block') {
      list.push({ level: 'warn', title: 'No se cargó la tipografía elegida.', text: 'Se está usando la de bloques. Revisa tu conexión o elige otra.' });
    }
    if (build.meta.replacedChars) {
      list.push({ level: 'warn', title: 'Revisa las letras.', text: 'Esta tipografía no tiene todos los caracteres: algunas tildes, ñ o símbolos se cambiaron o se omitieron.' });
    }
    for (const check of validation.checks) {
      if (check.level === 'ok') continue;
      const level = check.level;
      if (check.id === 'containment') {
        list.push(level === 'error'
          ? { level, title: 'El texto se sale de la base.', text: 'Reduce el tamaño de las letras o ajusta la base al texto.', action: params.autoSize ? null : ['Ajustar la base al texto', () => set({ autoSize: true }, 0)] }
          : { level, title: 'El texto queda muy cerca del agujero.', text: 'Prueba con un ancho mayor o letras más pequeñas.', action: goAdvanced });
      } else if (check.id === 'hole') {
        list.push(level === 'error'
          ? { level, title: 'El agujero rompe el borde.', text: 'Se corrige con un agujero más pequeño o más pared.', action: goAdvanced }
          : { level, title: 'El borde del agujero puede quedar frágil.', text: check.detail, action: goAdvanced });
      } else if (check.id === 'ad5x') {
        const fine = /texto fino/.test(check.detail);
        list.push(level === 'error'
          ? { level, title: 'El llavero es demasiado grande para imprimirlo.', text: 'Usa menos letras o un tamaño menor.' }
          : { level, title: fine ? 'Las letras pueden salir poco definidas.' : 'Algunas medidas son muy delgadas para este material.', text: fine ? 'Aumenta el tamaño de las letras.' : check.detail, action: fine ? null : goAdvanced });
      } else if (check.id !== 'degenerate') {
        list.push({ level, title: 'Este diseño tiene un defecto y no se puede descargar.', text: 'Prueba otra tipografía o cambia el texto.' });
      }
    }
    if (params.text.trim() && params.baseColor.toUpperCase() === params.textColor.toUpperCase()) {
      list.push({ level: 'warn', title: 'La base y el texto tienen el mismo color.', text: 'Las letras se distinguirán solo por el relieve.' });
    }
    return list;
  }

  const needsAttention = () => model.validation.status !== 'ok';

  function render() {
    if (!model) return;
    const { validation: v, build, params, fontEntry } = model;
    const m = measures();
    const level = v.status;
    const status = {
      ok: ['ok', 'Sin avisos de la validación automática'],
      warn: ['warn', 'Con advertencias de fabricación'],
      error: ['error', 'Error de geometría; exportación bloqueada'],
    }[level];
    setStatus(...status);
    $('#size-readout').textContent = `${mm(m.width)} × ${mm(m.height)} × ${mm(m.total)} mm`;
    $('#size-box').replaceChildren(el('span', { text: params.autoSize ? 'Tu llavero medirá' : 'Medidas fijadas a mano' }), el('b', { text: $('#size-readout').textContent }));
    $('#viewport').setAttribute('aria-label', `Vista tridimensional: llavero ${SHAPES[params.shape].toLowerCase()} con el texto "${params.text}", ${$('#size-readout').textContent}. ${status[1]}.`);

    const font = [];
    if (fontEntry.type === 'builtin' && params.fontId !== 'builtin_block') font.push({ level: 'warn', title: 'Tipografía no cargada.', text: 'Se usa la de bloques.' });
    if (build.meta.replacedChars) font.push({ level: 'warn', title: 'Caracteres no disponibles.', text: 'La fuente es limitada. Carga un .TTF u .OTF para tildes o ñ.' });
    showNotices(mode === 'simple' ? plainNotices() : font);

    $('#checks').replaceChildren(...v.checks.map((c) => message({ level: c.level, title: c.title, text: c.detail })));

    const swap = Math.round(params.baseThickness / Engine.printer.layerHeight) + 1;
    const rows = [
      ['Ancho × alto × total', `${mm(m.width)} × ${mm(m.height)} × ${mm(m.total)} mm`],
      ['Triángulos base / texto', `${v.baseStats.triangles} / ${v.textStats.triangles}`],
      ['Volumen', `${v.totalVolCm3.toFixed(2).replace('.', ',')} cm³`],
      ['Masa estimada', `${mm(v.estMassGrams)} g`],
    ];
    $('#telemetry').replaceChildren(...rows.flatMap(([k, val]) => [el('dt', { text: k }), el('dd', { text: val })]));

    const chip = (color) => { const i = el('i', { 'aria-hidden': 'true' }); i.style.background = color; return i; };
    $('#layers').replaceChildren(
      el('div', {}, chip(params.textColor), el('span', { text: `Relieve ${mm(params.textHeight)} mm` })),
      el('div', { class: 'swap' }, el('span', { text: `Cambio de color en Z = ${mm(params.baseThickness)} mm (capa ${swap} de ${mm(Engine.printer.layerHeight)} mm)` })),
      el('div', {}, chip(params.baseColor), el('span', { text: `Base ${mm(params.baseThickness)} mm` })),
    );

    $('#btn-download').disabled = !v.canExport;
    $('#btn-quote').disabled = false;
    $$('[data-export]').forEach((b) => { b.disabled = !v.canExport || (Engine.needsText(b.dataset.export) && !build.textGeometryFlush); });
  }

  /* ------------------------------ modo, tema y disposición ------------------------------ */

  const wide = matchMedia('(min-width: 900px) and (min-height: 561px)');
  let tabset;

  function placeInspector() {
    const inspector = $('#inspector');
    const reviewTab = $('#t-review');
    const inTabs = mode === 'advanced' && !wide.matches;
    if (inTabs) $('#p-review').appendChild(inspector);
    else $('.studio').insertBefore(inspector, $('.actionbar'));
    reviewTab.hidden = !inTabs;
    if (!inTabs && tabset.current() === reviewTab) tabset.select($('#t-text'));
  }

  function setMode(next) {
    mode = next === 'advanced' ? 'advanced' : 'simple';
    document.body.dataset.mode = mode;
    $$('#mode-switch button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
    $('#t-shape').textContent = mode === 'simple' ? 'Forma y tamaño' : 'Base';
    $('#t-material').textContent = mode === 'simple' ? 'Color y material' : 'Fabricación';
    if (mode === 'simple' && tabset.current().classList.contains('adv')) tabset.select($('#t-text'));
    /* La fuente de bloques no se ofrece en modo sencillo, salvo que el diseño ya la use. */
    const block = ui.font.querySelector('option[value="builtin_block"]');
    if (block) block.hidden = block.disabled = mode === 'simple' && state.fontId !== 'builtin_block';
    placeInspector();
    /* Sencillo no tiene botones de malla ni cama: vuelven a su estado normal. */
    if (mode === 'simple') {
      for (const [id, normal] of [['#btn-wire', 'false'], ['#btn-bed', 'true']]) {
        if ($(id).getAttribute('aria-pressed') !== normal) $(id).click();
      }
    }
    store.set('dd-ks-mode', mode);
    history.replaceState(null, '', mode === 'advanced' ? '#avanzado' : location.pathname + location.search);
    $('#notices').dataset.key = '';
    if (!stale) render();
  }

  function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    $('#btn-theme').setAttribute('aria-pressed', String(theme === 'dark'));
    store.set('dd-ks-theme', theme);
    if (viewerOk) Viewport.applyTheme();
  }

  /* ------------------------------ exportación y proyecto ------------------------------ */

  function runExport(kind) {
    if (stale || !model || !model.validation.canExport) {
      toast('Corrige los errores antes de descargar.', 'error');
      return;
    }
    try {
      const files = Engine.exportFiles(kind, model.build, model.params);
      files.forEach((file, i) => setTimeout(() => Engine.download(file), i * 320));
      const summary = files.map((f) => `${f.filename} (${(f.bytes.byteLength / 1024).toFixed(1)} KB${f.triangles ? `, ${f.triangles} triángulos` : ''})`).join(' · ');
      $('#last-export').textContent = `Última descarga: ${summary}`;
      toast(files.length > 1 ? `Descargando ${files.length} archivos STL.` : `Descargando ${files[0].filename}`);
    } catch (err) {
      console.error('[exportación]', err);
      toast('No se pudo crear la exportación. Revisa los parámetros e inténtalo otra vez.', 'error');
    }
  }

  function openExport() {
    const textAvailable = Boolean(model.build.textGeometryFlush);
    for (const value of ['flashstudio', 'multicolor', 'stl-zip', 'text']) {
      $(`input[name="exportMode"][value="${value}"]`).disabled = !textAvailable;
    }
    if (!textAvailable && ['flashstudio', 'multicolor', 'stl-zip', 'text'].includes($('input[name="exportMode"]:checked').value)) {
      $('input[name="exportMode"][value="single"]').checked = true;
    }
    $('#export-warning').replaceChildren(...(model.validation.status === 'warn' && (mode === 'advanced' || needsAttention())
      ? [message({ level: 'warn', title: 'Este diseño tiene advertencias.', text: 'Puedes descargarlo; revisa los avisos antes de imprimir.' })] : []));
    dialogs.export.open();
  }

  function saveProject() {
    const url = URL.createObjectURL(new Blob([Engine.serializeProject(state)], { type: 'application/json' }));
    const a = el('a', { href: url, download: `dd-keychain-${Engine.slug(state.text)}.json` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Diseño guardado.');
  }

  async function loadProject(file) {
    try {
      const { params, rejected } = await Engine.readProjectFile(file);
      if (params.fontId === 'custom_ttf' && !customFontName) {
        params.fontId = Engine.defaults.fontId;
        toast('El diseño usaba una tipografía propia: vuelve a cargar ese archivo.', 'error');
      }
      replaceState(params);
      dialogs.project.close();
      toast(rejected.length ? `Diseño abierto, pero ${rejected.length} valor(es) no eran válidos y se dejó el inicial.` : 'Diseño abierto.', rejected.length ? 'error' : 'ok');
    } catch (error) {
      const message = error?.code === 'DDKS_PROJECT_IMPORT'
        ? error.message
        : 'No se pudo leer el archivo. El diseño actual se conserva.';
      toast(message, 'error');
    }
  }

  /* ------------------------------ solicitud de fabricación ------------------------------ */

  const colorName = (hex) => {
    const sw = Engine.swatches.find((s) => s.hex.toUpperCase() === hex.toUpperCase());
    return sw ? `${sw.name.replace(' DD', '')} (${sw.hex})` : hex.toUpperCase();
  };
  let quoteEdited = false;

  function quantity() {
    const n = Math.floor(Number($('#q-qty').value));
    return Number.isFinite(n) && n >= 1 ? n : null;
  }

  function quoteText() {
    const p = model.params;
    const m = measures();
    const font = p.fontId === 'custom_ttf' ? `propia (${customFontName})` : Engine.FONTS.find((f) => f[0] === p.fontId)?.[1];
    return [
      'Hola, quiero cotizar la fabricación de un llavero personalizado.',
      `Texto: ${p.text.trim() || '(sin texto)'}`,
      `Tipografía: ${font}`,
      `Forma: ${SHAPES[p.shape]}`,
      `Agujero: ${HOLES[p.holePosition]}`,
      `Dimensiones: ${mm(m.width)} × ${mm(m.height)} × ${mm(m.total)} mm`,
      `Material: ${p.material}`,
      `Color solicitado para la base: ${colorName(p.baseColor)}`,
      `Color solicitado para el texto: ${colorName(p.textColor)}`,
      `Cantidad: ${quantity() ?? '(por definir)'}`,
      ...(needsAttention() ? ['Nota: la revisión automática del diseño mostró avisos.'] : []),
      '¿Me confirman precio, colores disponibles y tiempo de entrega?',
    ].join('\n');
  }

  function refreshQuote() {
    if (!quoteEdited) $('#q-text').value = quoteText();
    $('#q-reset').hidden = !quoteEdited;
    $('#q-open').href = `${WHATSAPP}?text=${encodeURIComponent($('#q-text').value)}`;
  }

  /* ------------------------------ ejemplos y suite ------------------------------ */

  function loadPreset(key) {
    const preset = Engine.presets[key];
    if (!preset) return;
    replaceState({ ...preset.params });
    $('#f-preset').value = key;
    toast(`Ejemplo cargado: ${preset.label}`);
  }

  /* Mismo criterio de aprobación que la suite del original. */
  async function runSuite() {
    dialogs.suite.open();
    const rows = $('#suite-rows');
    const keys = Object.keys(Engine.presets);
    let passed = 0;
    rows.replaceChildren();
    $('#suite-summary').textContent = 'Generando y comprobando las geometrías…';
    for (const key of keys) {
      const { label, params } = Engine.presets[key];
      try {
        const font = await Engine.loadFont(params.fontId);
        const build = Engine.build(params, font);
        const val = Engine.validate(build, params);
        const [file] = Engine.exportFiles('single', build, params);
        const ok = val.canExport && build.source.singleSolid.status() === 'NoError';
        if (ok) passed++;
        const generated = { filename: `dd-keychain-${Engine.slug(params.text)}-candidato.stl`, bytes: file.bytes, mime: file.mime };
        rows.append(el('tr', {},
          el('td', { text: label }),
          el('td', { text: `${SHAPES[params.shape]} / ${params.material}` }),
          el('td', { text: `${mm(val.baseStats.bbox.x)} × ${mm(val.baseStats.bbox.y)} × ${mm(build.meta.totalThickness)}` }),
          el('td', { text: String(file.triangles) }),
          el('td', {}, el('span', { class: 'dd-status', 'data-level': ok ? 'ok' : 'error' }, icon(ok ? 'ok' : 'error'), document.createTextNode(ok ? 'Pasa' : 'Falla'))),
          el('td', { text: `${(file.bytes.byteLength / 1024).toFixed(1)} KB` }),
          el('td', {}, el('div', { class: 'dd-actions' },
            el('button', { type: 'button', class: 'dd-btn dd-btn-secondary', text: 'Ver', 'aria-label': `Ver ${label}`, onclick: () => { dialogs.suite.close(); loadPreset(key); } }),
            el('button', { type: 'button', class: 'dd-btn dd-btn-secondary', text: 'STL', 'aria-label': `Descargar STL de ${label}`, onclick: () => Engine.download(generated) }))),
        ));
        Engine.dispose(build);
      } catch (err) {
        console.error('[suite]', key, err);
        rows.append(el('tr', {}, el('td', { text: label }), el('td', { colspan: '6', text: 'No se pudo generar.' })));
      }
    }
    $('#suite-summary').textContent = `${passed} de ${keys.length} ejemplos pasan las comprobaciones del motor. No equivale a una prueba de impresión.`;
  }

  /* ------------------------------ arranque ------------------------------ */

  function bind() {
    ui.text = $('#f-text');
    ui.font = $('#f-fontId');
    ui.text.maxLength = Engine.TEXT_MAX;
    ui.font.append(...Engine.FONTS.map(([id, name]) => el('option', { value: id, text: Engine.FONT_NOTES[id] ? `${name} (${Engine.FONT_NOTES[id]})` : name })));

    $$('[data-num]').forEach((host) => {
      const key = host.dataset.num;
      numbers[key] = numberControl(host, Engine.RANGES[key], (k, v) => {
        const patch = { [k]: v };
        if (k === 'width' || k === 'height') patch.autoSize = false;
        set(patch);
      });
    });

    ui.text.addEventListener('input', () => set({ text: ui.text.value }));
    ui.font.addEventListener('change', () => set({ fontId: ui.font.value }, 0));
    $('#f-autoSize').addEventListener('change', (e) => set({ autoSize: e.target.checked }, 0));
    $$('input[name="shape"], input[name="holePosition"]').forEach((r) => r.addEventListener('change', () => set({ [r.name]: r.value }, 0)));
    $('#f-material').addEventListener('change', (e) => set({ material: e.target.value }, 0));
    $('#f-nozzle').addEventListener('change', (e) => set({ nozzle: Number(e.target.value) }, 0));

    $$('[data-swatches]').forEach((host) => {
      const key = host.dataset.swatches;
      host.append(...Engine.swatches.map((s) => {
        const name = s.name.replace(' DD', '');
        const b = el('button', { type: 'button', class: 'dd-swatch', 'aria-label': name, title: name, 'data-hex': s.hex.toUpperCase(), 'aria-pressed': 'false', onclick: () => set({ [key]: s.hex }, 0) });
        b.style.background = s.hex;
        return b;
      }));
      $(`#f-${key}`).addEventListener('input', (e) => set({ [key]: e.target.value.toUpperCase() }));
    });

    const p = Engine.printer;
    $('#printer-note').textContent = `Perfil de referencia: ${p.name}, ${p.bedX} × ${p.bedY} × ${p.bedZ} mm.`;

    $('#f-customfont').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        const loaded = await Engine.loadCustomFont(file);
        customFontName = loaded.name;
        let option = ui.font.querySelector('option[value="custom_ttf"]');
        if (!option) { option = el('option', { value: 'custom_ttf' }); ui.font.prepend(option); }
        option.textContent = `Propia: ${loaded.name}`;
        set({ fontId: 'custom_ttf' }, 0);
        toast(`Tipografía "${loaded.name}" cargada en tu equipo.`);
      } catch {
        toast('No se pudo leer ese archivo de fuente (.ttf u .otf).', 'error');
      }
    });

    tabset = tabs($('#tablist'));

    for (const name of ['export', 'quote', 'project', 'suite']) dialogs[name] = dialog($(`#dlg-${name}`));

    $('#mode-switch').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setMode(b.dataset.mode); });
    $('#btn-theme').addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
    $('#btn-project').addEventListener('click', () => dialogs.project.open());
    $('#btn-new-project').addEventListener('click', () => {
      dialogs.project.open();
      $('#btn-reset').focus();
    });
    $('#btn-download').addEventListener('click', openExport);
    $('#btn-export-go').addEventListener('click', () => {
      runExport($('input[name="exportMode"]:checked').value);
      dialogs.export.close();
    });
    $$('[data-export]').forEach((b) => b.addEventListener('click', () => runExport(b.dataset.export)));

    $('#btn-quote').addEventListener('click', () => { quoteEdited = false; refreshQuote(); dialogs.quote.open(); });
    $('#q-qty').addEventListener('input', refreshQuote);
    $('#q-text').addEventListener('input', () => { quoteEdited = true; refreshQuote(); });
    $('#q-reset').addEventListener('click', () => { quoteEdited = false; refreshQuote(); });
    $('#q-save').addEventListener('click', saveProject);

    $('#btn-save').addEventListener('click', saveProject);
    $('#f-load').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) loadProject(f); });
    $('#btn-reset').addEventListener('click', () => {
      replaceState(Engine.defaults);
      $('#f-preset').value = '';
      dialogs.project.close();
      toast('Valores iniciales restablecidos.');
    });

    $('#f-preset').append(...Object.entries(Engine.presets).map(([k, v]) => el('option', { value: k, text: v.label })));
    $('#f-preset').addEventListener('change', (e) => loadPreset(e.target.value));
    $('#btn-suite').addEventListener('click', runSuite);

    $('#view-switch').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      $$('#view-switch button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      if (viewerOk) Viewport.setView(b.dataset.view);
    });
    for (const [id, flag] of [['#btn-dims', 'dims'], ['#btn-bed', 'bed'], ['#btn-wire', 'wire']]) {
      $(id).addEventListener('click', (e) => { if (viewerOk) e.currentTarget.setAttribute('aria-pressed', String(Viewport.toggle(flag))); });
    }
    $('#btn-frame').addEventListener('click', () => { if (viewerOk) Viewport.reframe(); });
    wide.addEventListener('change', placeInspector);
  }

  function showInitializationError(error) {
    const detail = error instanceof Error ? error.message : String(error || 'Unknown error');
    const text = `No se pudo iniciar la aplicación: ${detail}`;
    console.error('[inicio]', error);
    document.documentElement.dataset.engineError = 'true';
    try {
      setStatus('error', 'Error de inicio');
      stageState('error', text);
      $('#btn-download').disabled = true;
      $('#btn-quote').disabled = true;
      $$('[data-export]').forEach((button) => { button.disabled = true; });
    } catch (renderError) {
      console.error('[inicio] No se pudo mostrar el error de arranque.', renderError);
      const status = document.querySelector('#status');
      if (status) status.textContent = text;
    }
  }

  function init() {
    if (initStarted) return;
    initStarted = true;
    try {
    if (!Engine.available()) {
      setStatus('error', 'Sin conexión');
      stageState('error', 'No se pudieron cargar las librerías 3D. Revisa tu conexión y vuelve a cargar la página.');
      $$('.controls :is(input, select, button), .inspector :is(select, button), .dd-head button').forEach((n) => { n.disabled = true; });
      document.documentElement.dataset.engineError = 'true';
      $('#btn-download').disabled = true;
      $('#btn-quote').disabled = true;
      $$('[data-export]').forEach((button) => { button.disabled = true; });
      return;
    }
    state = Engine.defaults;
    stageState('loading', 'Preparando el visor…');
    bind();
    setTheme(store.get('dd-ks-theme') === 'dark' ? 'dark' : 'light');
    viewerOk = Viewport.init($('#viewport'), $('#viewport-labels'));
    if (!viewerOk) stageState('error', 'Este navegador no puede mostrar la vista 3D (WebGL). Los controles, la validación y la descarga siguen disponibles.');
    setMode(location.hash === '#avanzado' ? 'advanced' : store.get('dd-ks-mode') || 'simple');
    syncControls();
    schedule(0);
    } catch (error) {
      showInitializationError(error);
    }
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
