// Pantallas propias del asistente (Forma, Aberturas, Revisar y Descargar).
// No guardan datos: leen y escriben el proyecto abierto por la misma API y los mismos controles del editor.
(function (root) {
  const api = () => root.App.__body01;
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const PLACES = { front: 'Delante', back: 'Detrás', top: 'Arriba', bottom: 'Abajo', left: 'A la izquierda', right: 'A la derecha', cylindrical: 'En el borde curvo' };
  const TARGETS = { front_shell: 'Carcasa frontal', center_body: 'Cuerpo central', back_cover: 'Tapa posterior' };
  const SHAPES = { square: ['Cuadrada', '<rect x="12" y="10" width="40" height="44" rx="10"/>'], circular_threaded: ['Redonda', '<circle cx="32" cy="32" r="23"/>'] };
  // A qué pantalla lleva cada grupo de la revisión.
  const CHECK_STEP = { Aberturas: 'holes', Argollas: 'keyrings', 'Rotulación': 'text', Soportes: 'supports', 'Metrología': 'electronics', Uniones: 'closure', Roscas: 'closure', 'Iluminación LED': 'electronics', 'RF / Antena': 'electronics', 'Seguridad Eléctrica': 'electronics', 'Sísmica QUYCA': 'electronics', 'Mecánica': 'electronics' };
  const STEP_NAME = { colors: 'Colores', size: 'Dimensiones', pieces: 'Piezas', thread: 'Rosca', closure: 'Cierre', text: 'Textos', holes: 'Aberturas', keyrings: 'Argollas', electronics: 'Componentes', supports: 'Soportes' };
  const LIMITS = { w: 1, h: 1 };
  // Color de cada pieza física: el motor ya lo guarda en state.style y lo usa en el visor; no cambia la geometría.
  const COLOR_KEYS = { front_shell: 'shellColor', center_body: 'centerColor', back_cover: 'backColor', seismic_base: 'baseColor', led_diffuser: 'diffuserColor', button_cap: 'buttonColor', animal_accents: 'accentColor' };
  const PALETTE = [['#F5F4EF', 'Blanco'], ['#101820', 'Negro'], ['#8A8F98', 'Gris'], ['#E90045', 'Rojo'], ['#F28C28', 'Naranja'], ['#FBD309', 'Amarillo'], ['#2BB673', 'Verde'], ['#00C8E0', 'Celeste'], ['#4127C4', 'Azul'], ['#A020C0', 'Morado']];
  // Rango de «Dividir al superar» en el editor: por debajo de este fondo la división en tres piezas no se ofrece.
  const MIN_THREE_PIECE_DEPTH = 55;

  let lastAnimal = null, notice = null, pendingHole = null, hooks = null, current = '', editing = null, removed = null, shapeBefore = null, moreSettings = false, partsOpen = false;

  const state = () => api().getState();
  const hasDraft = () => Boolean($('r01-hole-draft-box'));
  const isDraftEditor = () => current === 'holes' && hasDraft();
  const savedHole = () => state().holes.find(h => h.id === editing?.id);

  function draftHole() {
    const value = id => $(id).value;
    return { id: 'draft', target: value('hd-target'), face: value('hd-face'), type: value('hd-type'), u: Number(value('hd-u')), v: Number(value('hd-v')), w: Number(value('hd-w')), h: Number(value('hd-h')), radius: Number(value('hd-r')), rot: Number(value('hd-rot')) };
  }
  const openHole = () => isDraftEditor() ? draftHole() : savedHole();

  // Escribe en el proyecto: el borrador usa sus propios campos; un hueco guardado cambia al momento.
  function write(field, value) {
    const text = ['name', 'target', 'face', 'type'].includes(field);
    const next = text ? value : Math.max(LIMITS[field] ?? -Infinity, Math.round(Number(value) * 10) / 10);
    if (!text && !Number.isFinite(next)) return;
    if (isDraftEditor()) {
      const control = $({ radius: 'hd-r' }[field] || 'hd-' + field);
      if (!control) return;
      control.value = next;
      control.dispatchEvent(new Event('change'));
    } else {
      api().edit(n => { const hole = n.holes.find(h => h.id === editing.id); if (hole) hole[field] = next; });
    }
    render();
  }

  function restoreHoles(holes) {
    api().edit(n => { n.holes = structuredClone(holes); });
  }

  /* ---------- Aberturas: pieza física y cara ---------- */
  // La pieza es la que se corta; la cara solo dice hacia dónde mira el hueco. Solo se ofrece lo que la geometría permite:
  // la cara frontal pertenece a la pieza frontal, la trasera a la tapa y las caras laterales a la pieza que ocupa esa profundidad.
  const SIDES = ['top', 'bottom', 'left', 'right'];
  const depthField = face => face === 'left' || face === 'right' ? 'u' : 'v';
  function holePieces(current) {
    const built = api().getParts().filter(p => !p.ink && !p.overlay).map(p => p.id);
    const ids = ['front_shell', 'center_body', 'back_cover'].filter(id => built.includes(id) || id === 'front_shell' || id === 'back_cover');
    if (current && !ids.includes(current)) ids.push(current);
    return ids.filter(id => id !== 'center_body' || built.includes(id) || id === current);
  }
  const pieceName = id => api().getParts().find(p => p.id === id)?.name || TARGETS[id] || id;
  function pieceRange(id) {
    const part = api().getParts().find(p => p.id === id);
    if (!part?.geometry) return null;
    part.geometry.computeBoundingBox?.();
    const box = part.geometry.boundingBox;
    return box ? [box.min.z, box.max.z] : null;
  }
  function facesFor(id, round) {
    const faces = id === 'front_shell' ? ['front'] : id === 'back_cover' ? ['back'] : [];
    return [...faces, ...SIDES, ...(round ? ['cylindrical'] : [])];
  }
  // ¿Corta el hueco la pieza elegida? Misma regla que el motor: cara frontal/trasera por pieza, caras laterales por profundidad.
  function holeReaches(h, id = h.target) {
    if (h.face === 'front') return id === 'front_shell';
    if (h.face === 'back') return id === 'back_cover';
    const range = pieceRange(id), env = api().getEnv();
    if (!range || !env) return true;
    const z = env.centerZ + (Number(h[depthField(h.face)]) || 0), half = Math.max(Number(h.w) || 0, Number(h.h) || 0) / 2;
    return z + half >= range[0] && z - half <= range[1];
  }
  // Pone el hueco en la mitad de la pieza elegida cuando su cara lateral quedaría fuera de ella.
  function fitDepth(h) {
    if (!SIDES.includes(h.face) && h.face !== 'cylindrical') return;
    const range = pieceRange(h.target), env = api().getEnv();
    if (!range || !env || holeReaches(h)) return;
    write(depthField(h.face), Math.round(((range[0] + range[1]) / 2 - env.centerZ) * 10) / 10);
  }
  function choosePiece(id) {
    const round = state().enclosure.enclosureType === 'circular_threaded';
    write('target', id);
    if (!facesFor(id, round).includes(openHole().face)) write('face', facesFor(id, round)[0]);
    fitDepth(openHole());
  }
  function chooseFace(face) {
    write('face', face);
    const h = openHole();
    // La cara frontal y la trasera cambian de pieza con ella; las laterales conservan la pieza y ajustan la profundidad.
    if (face === 'front' && h.target !== 'front_shell') write('target', 'front_shell');
    else if (face === 'back' && h.target !== 'back_cover') write('target', 'back_cover');
    else fitDepth(openHole());
  }
  const holeProblem = h => !holeReaches(h)
    ? `Con esta posición el hueco no toca «${pieceName(h.target)}»: queda fuera de ella. Elija otra pieza o mueva el hueco.`
    : null;

  // Tras «Listo»: se comprueba en lo ya construido que el hueco cambió la pieza; si no, se explica sin tecnicismos.
  function verifyPending() {
    if (!pendingHole) return;
    const check = pendingHole;
    pendingHole = null;
    const failure = api().getBuildStatus().failure;
    const part = api().getParts().find(p => p.id === check.target);
    if (failure) notice = `No se pudo hacer el hueco «${check.name}»: el diseño no se pudo calcular con él. Cámbielo o quítelo y vuelva a probar. (${failure.message})`;
    else if (check.before !== null && part?.geometry?.attributes?.position?.count === check.before) notice = `El hueco «${check.name}» no cambió «${pieceName(check.target)}». Ábralo, revise la pieza y la cara, y pulse Listo otra vez.`;
    else notice = null;
    if (notice && !failure) root.App.toast?.(notice, 'err');
    render();
  }

  /* ---------- Forma ---------- */
  function shapeScreen() {
    const shape = state().enclosure.enclosureType || 'square';
    return `<div class="dd-two">${Object.entries(SHAPES).map(([value, [name, drawing]]) => `
        <button type="button" class="dd-choice${value === shape ? ' on' : ''}" data-shape="${value}" aria-pressed="${value === shape}"><svg viewBox="0 0 64 64" aria-hidden="true">${drawing}</svg>${name}</button>`).join('')}</div>
      ${shapeBefore && shapeBefore.enclosure.enclosureType !== shape ? '<button type="button" class="dd-btn" id="dd-shape-undo">↶ Deshacer el cambio de forma</button>' : ''}`;
  }

  function chooseShape(value) {
    if (value === (state().enclosure.enclosureType || 'square')) return;
    // Volver a la forma de partida recupera el proyecto exacto, sin valores añadidos por el cambio.
    if (shapeBefore && (shapeBefore.enclosure.enclosureType || 'square') === value) {
      api().replaceState(shapeBefore);
      shapeBefore = null;
    } else {
      shapeBefore ||= state();
      const select = $('cad-enclosure-type');
      select.value = value;
      select.dispatchEvent(new Event('change'));
    }
    hooks.requestFit();
    render();
  }

  /* ---------- Dimensiones ---------- */
  const SIZE_FIELDS = [['w', 'Ancho', 1], ['h', 'Alto', 1], ['d', 'Profundidad', 1]];
  // Límites de los deslizadores (un valor guardado fuera de ellos los amplía, nunca se recorta).
  const SIZE_BOUNDS = { w: [20, 200], h: [20, 200], d: [20, 200], wall: [1.2, 6] };

  function currentSize() {
    const st = state(), env = api().getEnv();
    const fromState = st.enclosure.sizeMode === 'explicit';
    const pick = (key, total) => fromState ? Number(st.enclosure[key]) : Number((env?.[total] ?? 0).toFixed(2));
    return { w: pick('width', 'totalOuterW'), h: pick('height', 'totalOuterH'), d: pick('depth', 'totalOuterD'), wall: Number(st.dfm.wallThickness) };
  }

  let sizeTab = 'outer', holeTab = 'place', outerStep = 1, wallStep = 0.2, holeStep = 0.5;
  const pane = (id, current, html) => `<div class="dd-pane" data-pane="${id}"${id === current ? '' : ' hidden'}>${html}</div>`;
  function sizeScreen() {
    const size = currentSize();
    return `${root.__ddUI.tabs([['outer', 'Exterior'], ['wall', 'Pared y bordes']], sizeTab)}
      ${pane('outer', sizeTab, `<div class="dd-sizes">${SIZE_FIELDS.map(([key, label]) => stepper('size-' + key, label, size[key], outerStep, SIZE_BOUNDS[key], { w: 'x', h: 'y', d: 'z' }[key])).join('')}</div>
        ${root.__ddUI.chips([0.1, 1, 5], outerStep)}`)}
      ${pane('wall', sizeTab, `<div class="dd-sizes">${stepper('size-wall', 'Espesor de pared', size.wall, wallStep, SIZE_BOUNDS.wall)}</div>
        ${root.__ddUI.chips([0.1, 0.2, 0.5], wallStep)}
        ${optionalBlock()}
        <button type="button" class="dd-link" id="dd-tech">Ajustes técnicos ▾</button>`)}`;
  }

  // Elementos opcionales de la carcasa cuadrada: incluidos en el diseño (se imprimen) o no. Es distinto de ocultarlos en el visor.
  function optionalBlock() {
    if (state().enclosure.enclosureType === 'circular_threaded') return '';
    const base = state().enclosure.includeBase !== false, features = state().animal !== 'neutral';
    const row = (key, name, on, text) => `<button type="button" class="dd-row" data-opt="${key}" role="switch" aria-checked="${on}"><span>${name}<small>${text}</small></span><em>${on ? 'Incluida' : 'No incluida'}</em></button>`;
    return `<div class="dd-label">Elementos opcionales</div>
      ${row('base', 'Base sísmica', base, 'Una pieza aparte debajo de la carcasa.')}
      ${row('features', 'Rasgos del animal', features, 'Branquias, orejas o aletas; cambia también la silueta.')}
      <p class="dd-hint">«Incluida» decide si se imprime. Para solo verla u ocultarla use «Piezas» en el visor.</p>`;
  }

  function toggleOptional(key) {
    api().edit(n => {
      if (key === 'base') n.enclosure.includeBase = n.enclosure.includeBase === false;
      else if (n.animal === 'neutral') n.animal = lastAnimal && lastAnimal !== 'neutral' ? lastAnimal : 'axolotl';
      else { lastAnimal = n.animal; n.animal = 'neutral'; }
    });
    render();
  }

  // Escribe en el proyecto igual que el editor: fija las tres medidas visibles y cambia la que se tocó.
  // − / + respetan los mismos límites que el deslizador: se detienen en ellos (y desde fuera solo dejan volver hacia dentro).
  function stepSize(field, delta) {
    const value = Number(currentSize()[field.replace('size-', '')]);
    const input = $('dd-screen').querySelector(`input[data-field="${field}"]`);
    const lo = Number(input?.dataset.ddLo ?? NaN), hi = Number(input?.dataset.ddHi ?? NaN);
    let next = value + delta;
    if (next < lo && next < value) next = Math.min(value, lo);
    if (next > hi && next > value) next = Math.max(value, hi);
    if (field === 'size-wall') next = Math.min(6, Math.max(1.2, next)); // tope fijo de la pared
    root.DDSliders?.dropPending(input);
    if (Math.abs(next - value) > 1e-9) writeSize(field, next); else render();
    if (Math.abs(next - (value + delta)) > 1e-9) limitReached(field, Math.sign(delta));
  }

  // El − / + se detuvo en un límite: recovery.js explica cuál sobre el control ya repintado.
  const limitReached = (field, dir) => $('dd-screen').querySelector(`input[data-field="${field}"]`)?.dispatchEvent(new CustomEvent('dd-limit', { bubbles: true, detail: { dir } }));

  function writeSize(field, value) {
    const key = field.replace('size-', '');
    const next = Math.round(Number(value) * 100) / 100;
    if (!Number.isFinite(next)) return;
    const base = currentSize();
    if (key === 'wall') {
      if (next < 1.2 || next > 6) return render();
      api().edit(n => { n.dfm.wallThickness = next; });
    } else {
      if (next < 1) return render();
      api().edit(n => { n.enclosure.sizeMode = 'explicit'; n.enclosure.width = base.w; n.enclosure.height = base.h; n.enclosure.depth = base.d; n.enclosure[{ w: 'width', h: 'height', d: 'depth' }[key]] = next; });
      hooks.requestFit();
    }
    render();
  }

  /* ---------- Piezas (solo carcasa redonda) ---------- */
  // La división en tres solo existe en la carcasa redonda y el editor la limita a fondos de más de 55 mm.
  function piecesInfo() {
    const st = state(), env = api().getEnv(), ct = st.circularThread || {};
    const depth = Number(env?.totalOuterD ?? st.enclosure.depth ?? 0);
    const threshold = Number(ct.modularThresholdMm || 80);
    return { depth, threshold, canThree: depth > MIN_THREE_PIECE_DEPTH, three: Boolean(ct.modularThreePiece && depth > threshold) };
  }
  const piecesChoice = () => state().enclosure.enclosureType === 'circular_threaded' && piecesInfo().canThree;

  function piecesScreen() {
    const { three } = piecesInfo();
    const cards = [[false, 'Dos piezas', 'Frente y tapa de atrás.', '<rect x="8" y="22" width="22" height="20" rx="4"/><rect x="34" y="22" width="22" height="20" rx="4"/>'],
      [true, 'Tres piezas', 'Frente, centro y tapa de atrás.', '<rect x="4" y="22" width="16" height="20" rx="4"/><rect x="24" y="22" width="16" height="20" rx="4"/><rect x="44" y="22" width="16" height="20" rx="4"/>']];
    return `<div class="dd-two">${cards.map(([value, name, text, drawing]) => `
        <button type="button" class="dd-choice${value === three ? ' on' : ''}" data-pieces="${value}" aria-pressed="${value === three}"><svg viewBox="0 0 64 64" aria-hidden="true">${drawing}</svg>${name}<small>${text}</small></button>`).join('')}</div>`;
  }

  function choosePieces(three) {
    if (three === piecesInfo().three) return;
    const { depth, threshold } = piecesInfo();
    // El motor divide en tres cuando el fondo supera el valor «Dividir al superar»: se ajusta solo lo justo para que la elección valga.
    api().edit(n => {
      n.circularThread = n.circularThread || {};
      n.circularThread.modularThreePiece = three;
      if (three && depth <= threshold) n.circularThread.modularThresholdMm = Math.max(MIN_THREE_PIECE_DEPTH, Math.min(threshold, Math.floor(depth - 1)));
    });
    hooks.requestFit();
    render();
  }

  // Frase corta para la pantalla de rosca: cuántas piezas habrá y por qué.
  function piecesNote() {
    const info = piecesInfo();
    if (info.canThree) return `Se imprimirá en ${info.three ? 3 : 2} piezas.`;
    return `Se imprimirá en 2 piezas: para dividirla en 3 necesita más de ${MIN_THREE_PIECE_DEPTH} mm de profundidad (ahora tiene ${Number(info.depth.toFixed(1))} mm).`;
  }

  /* ---------- Cierre (solo carcasa cuadrada) ---------- */
  function closureScreen() {
    const mode = state().squareClosure?.mode || 'screws';
    const cards = [['screws', 'Tornillos', 'Cuatro tornillos pequeños.', '<circle cx="32" cy="32" r="16"/><path d="M24 32h16M32 24v16"/>'],
      ['magnets', 'Imanes', 'Se cierra sola, sin tornillos.', '<path d="M18 14v20a14 14 0 0 0 28 0V14H38v20a6 6 0 0 1-12 0V14z"/>']];
    return `<div class="dd-two">${cards.map(([value, name, text, drawing]) => `
        <button type="button" class="dd-choice${value === mode ? ' on' : ''}" data-closure="${value}" aria-pressed="${value === mode}"><svg viewBox="0 0 64 64" aria-hidden="true">${drawing}</svg>${name}<small>${text}</small></button>`).join('')}</div>
      <button type="button" class="dd-link" id="dd-closure-more">Ajustar el cierre ▾</button>`;
  }

  function chooseClosure(value) {
    if (value === (state().squareClosure?.mode || 'screws')) return;
    const select = $('r01-square-closure');
    if (!select) return;
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    render();
  }

  /* ---------- Aberturas ---------- */
  // Ajuste de la rosca. Los límites son los que el motor aplica (clamp en closure01.js) y la ficha del CAD (min/max de #cad-ct-rclear y #cad-ct-aclear).
  // Normal = valor por defecto del motor; Ajustada y Holgada = punto medio entre ese valor y cada límite, a pasos de 0,05 mm.
  const THREAD_LIMITS = { radialClearanceMm: { min: 0.15, max: 0.80, def: 0.40 }, axialClearanceMm: { min: 0.10, max: 0.60, def: 0.25 } };
  const snap = v => Number((Math.round(v * 20 + 1e-9) / 20).toFixed(2));
  const THREAD_MODES = ['tight', 'normal', 'loose'].map(id => {
    const out = { id, name: id === 'tight' ? 'Ajustada' : id === 'normal' ? 'Normal' : 'Holgada', text: id === 'tight' ? 'Cierra con más firmeza.' : id === 'normal' ? 'El valor de siempre.' : 'Cierra con menos fuerza.' };
    for (const [key, l] of Object.entries(THREAD_LIMITS)) out[key] = id === 'normal' ? l.def : snap(id === 'tight' ? (l.min + l.def) / 2 : (l.def + l.max) / 2);
    return out;
  });
  const threadNow = () => { const ct = state().circularThread || {}; return { radialClearanceMm: Number(ct.radialClearanceMm) || THREAD_LIMITS.radialClearanceMm.def, axialClearanceMm: Number(ct.axialClearanceMm) || THREAD_LIMITS.axialClearanceMm.def }; };
  const threadMode = () => { const now = threadNow(); return THREAD_MODES.find(m => Math.abs(m.radialClearanceMm - now.radialClearanceMm) < 1e-6 && Math.abs(m.axialClearanceMm - now.axialClearanceMm) < 1e-6); };
  function setThread(values) {
    api().edit(n => {
      n.circularThread = n.circularThread || {};
      for (const [key, value] of Object.entries(values)) { const l = THREAD_LIMITS[key]; n.circularThread[key] = Number(Math.min(l.max, Math.max(l.min, Number(value) || l.def)).toFixed(2)); }
    });
    render();
  }
  function threadScreen() {
    const now = threadNow(), mode = threadMode();
    return `<div class="dd-thread"><p class="dd-hint">¿Le cuesta cerrar la carcasa? Pruebe «Holgada». Cambia solo el juego entre las dos roscas: el paso, el perfil, las vueltas y las medidas de la carcasa no cambian.</p>
      <div class="dd-three">${THREAD_MODES.map(m => `<button type="button" class="dd-choice${mode?.id === m.id ? ' on' : ''}" data-thread="${m.id}" aria-pressed="${mode?.id === m.id}">${m.name}<small>${m.text}</small><small>${m.radialClearanceMm.toFixed(2)} mm</small></button>`).join('')}</div>
      <p class="dd-hint" id="dd-thread-now">${mode ? `Ajuste actual: ${mode.name}.` : 'Este proyecto tiene valores propios; no se cambian hasta que usted elija un ajuste.'} Holgura radial: ${now.radialClearanceMm.toFixed(2)} mm · axial: ${now.axialClearanceMm.toFixed(2)} mm.</p>
      <details class="dd-more-box" id="dd-thread-adv"><summary>Ajuste avanzado ▾</summary>
        <label>Holgura radial (mm)<input type="number" inputmode="decimal" data-thread-field="radialClearanceMm" min="${THREAD_LIMITS.radialClearanceMm.min}" max="${THREAD_LIMITS.radialClearanceMm.max}" step="0.05" value="${now.radialClearanceMm}"></label>
        <p class="dd-hint">Es el espacio, en cada lado, entre la cresta de la rosca macho y el fondo de la hembra. Más holgura = gira con menos fuerza, pero queda más juego. Entre ${THREAD_LIMITS.radialClearanceMm.min} y ${THREAD_LIMITS.radialClearanceMm.max} mm.</p>
        <label>Holgura axial (mm)<input type="number" inputmode="decimal" data-thread-field="axialClearanceMm" min="${THREAD_LIMITS.axialClearanceMm.min}" max="${THREAD_LIMITS.axialClearanceMm.max}" step="0.05" value="${now.axialClearanceMm}"></label>
        <p class="dd-hint">Es lo que la rosca macho se queda corta antes de topar con el fondo. Entre ${THREAD_LIMITS.axialClearanceMm.min} y ${THREAD_LIMITS.axialClearanceMm.max} mm.</p>
      </details>
      <div class="dd-alert" role="note"><p>Estos valores son un punto de partida calculado con los límites del programa. No están validados con una impresión: imprima la carcasa (o una prueba) y confirme cómo cierra con su impresora y su material.</p></div></div>`;
  }

  const colorParts = () => api().getParts().filter(p => COLOR_KEYS[p.id] && !p.ink);
  const hex = v => String(v || '').toLowerCase();
  function colorsScreen() {
    const parts = colorParts();
    if (!parts.length) return '<div class="dd-alert" role="status"><p>Todavía no hay piezas que colorear. Espere a que termine de construirse la carcasa.</p></div>';
    return `<div class="dd-colors">${parts.map(p => {
      const now = hex(p.color);
      return `<section class="dd-color-card" aria-label="Color de ${esc(p.name)}"><header><i style="background:${esc(now)}"></i>${esc(p.name)}</header>
        <div class="dd-swatches">${PALETTE.map(([value, name]) => `<button type="button" class="dd-swatch${hex(value) === now ? ' on' : ''}" style="background:${value}" data-color="${value}" data-part="${esc(p.id)}" aria-label="${name}" aria-pressed="${hex(value) === now}"></button>`).join('')}
          <label>Otro color <input type="color" value="${/^#[0-9a-f]{6}$/.test(now) ? now : '#808080'}" data-color-input="${esc(p.id)}" aria-label="Otro color para ${esc(p.name)}"></label></div></section>`;
    }).join('')}
      <p class="dd-color-note">El color se ve en el visor y se guarda con su proyecto. No cambia la forma ni las medidas. Los archivos STL no llevan color: cada pieza se descarga por separado para imprimirla con el filamento que elija. El paquete 3MF multicolor usa el color de las tapas con los textos incrustados.</p></div>`;
  }
  function setColor(id, value) {
    const key = COLOR_KEYS[id];
    if (!key || !/^#[0-9a-f]{6}$/i.test(value)) return;
    api().edit(n => { (n.style ||= {})[key] = value; });
    render();
  }

  function holeList() {
    const holes = state().holes;
    return `${notice ? `<div class="dd-alert" role="alert"><p>${esc(notice)}</p></div>` : ''}${removed ? '<button type="button" class="dd-btn" id="dd-restore">↶ Deshacer: recuperar el hueco quitado</button>' : ''}
      ${holes.map(h => `<button type="button" class="dd-row" data-edit="${esc(h.id)}"><span>${esc(h.name || 'Hueco')}<small>${PLACES[h.face] || esc(h.face)} · ${esc(h.w)}${h.type === 'circle' ? '' : ' × ' + esc(h.h)} mm</small></span><em>Cambiar</em></button>`).join('')}
      ${holes.length ? '' : '<p class="dd-hint">Todavía no hay aberturas.</p>'}
      <button type="button" class="dd-btn dash" id="dd-add">＋ Añadir una abertura</button>`;
  }

  function stepper(field, label, value, delta, bounds, axis) {
    const lim = bounds ? ` min="${bounds[0]}" max="${bounds[1]}" data-dd-soft` : '';
    return `<div class="dd-stepper"${axis ? ` data-axis="${axis}"` : ''}><span class="dd-pname" aria-hidden="true">${label}</span><button type="button" data-step="${field}" data-delta="${-delta}" aria-label="Menos ${label}">−</button>
      <label><span class="dd-sr">${label} (mm)</span><input type="number" step="${delta}"${lim} data-field="${field}" value="${esc(value)}"></label>
      <button type="button" data-step="${field}" data-delta="${delta}" aria-label="Más ${label}">＋</button></div>`;
  }

  function options(selected, entries) {
    return entries.map(([value, label]) => `<option value="${value}"${value === selected ? ' selected' : ''}>${label}</option>`).join('');
  }

  function holeEditor(h) {
    const round = state().enclosure.enclosureType === 'circular_threaded';
    const circle = h.type === 'circle';
    const cylinder = h.face === 'cylindrical';
    const pieces = holePieces(h.target).map(id => [id, pieceName(id)]);
    const compatible = facesFor(h.target, round);
    const faces = Object.entries(PLACES).filter(([value]) => compatible.includes(value) || h.face === value);
    const targets = pieces;
    const problem = holeProblem(h);
    const types = [['circle', 'Redondo'], ['rect', 'Rectangular'], ['rounded_rect', 'Rectangular con puntas redondas'], ['usbc', 'Puerto USB-C']];
    const number = (field, label, step) => `<label>${label}<input type="number" step="${step}" data-field="${field}" value="${esc(h[field] ?? (field === 'radius' ? 1.6 : 0))}"></label>`;
    const chips = (field, current, entries) => `<div class="dd-chips" role="group">${entries.map(([value, label]) => `<button type="button" class="dd-chip${value === current ? ' on' : ''}" data-pick="${field}" data-value="${value}" aria-pressed="${value === current}">${label}</button>`).join('')}</div>`;
    // Una abertura, en orden: dónde va, qué forma tiene y qué tamaño; lo demás queda en «Más ajustes».
    return `<button type="button" class="dd-btn dd-back-strong" id="dd-hole-back">${isDraftEditor() ? '← Volver sin añadirla' : '← Volver a mis aberturas'}</button>
      ${root.__ddUI.tabs([['place', 'Lugar'], ['size', 'Tamaño'], ['pos', 'Posición']], holeTab)}
      <div class="dd-pane" data-pane="place"${holeTab === 'place' ? '' : ' hidden'}>
      <div class="dd-label">¿En qué pieza se hace?</div>
      ${chips('target', h.target, pieces)}
      <p class="dd-hint" id="dd-hole-where">El hueco se cortará en: <strong>${esc(pieceName(h.target))}</strong>.</p>
      <div class="dd-label">¿En qué cara de esa pieza?</div>
      ${chips('face', h.face, faces)}
      </div><div class="dd-pane" data-pane="size"${holeTab === 'size' ? '' : ' hidden'}>
      <div class="dd-sizes">${stepper('w', circle ? 'Diámetro' : 'Ancho', h.w, holeStep, [1, 60], 'x')}${circle ? '' : stepper('h', 'Alto', h.h, holeStep, [1, 60], 'y')}</div>
      ${root.__ddUI.chips([0.1, 0.5, 1], holeStep)}
      <div class="dd-label">¿Qué forma tiene?</div>
      ${chips('type', h.type, types)}
      </div><div class="dd-pane" data-pane="pos"${holeTab === 'pos' ? '' : ' hidden'}>
      <div class="dd-pad">${[['up', '▲', 'arriba'], ['left', '◀', 'a la izquierda'], ['down', '▼', 'abajo'], ['right', '▶', 'a la derecha']].map(([dir, mark, name]) => `<button type="button" data-arrow="${dir}" aria-label="Mover ${name}">${mark}</button>`).join('')}</div>
      <p class="dd-hint">Las flechas van como se ve la cara de frente.</p>
      <button type="button" class="dd-btn" id="dd-look">👁 Ver elemento</button>
      </div>
      <details class="dd-more-box"${moreSettings ? ' open' : ''}><summary>Más ajustes ▾</summary><div class="dd-fields">
        ${isDraftEditor() ? '' : `<label>Nombre<input type="text" data-field="name" value="${esc(h.name)}"></label>`}
        <label>Pieza<select data-field="target">${options(h.target, targets)}</select></label>
        ${number('u', cylinder ? 'Ángulo (°)' : 'Posición U (mm)', cylinder ? 5 : 0.5)}
        ${number('v', cylinder ? 'Posición Z (mm)' : 'Posición V (mm)', 0.5)}
        ${number('rot', 'Giro (°)', 5)}
        ${number('radius', 'Radio de puntas (mm)', 0.2)}
      </div></details>
      ${problem || notice ? `<div class="dd-alert dd-float" role="alert"><p>${esc(problem || notice)}</p></div>` : ''}`;
  }

  function editActions(isNew) {
    let bar = $('dd-edit-actions');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'dd-edit-actions';
      $('dd-guided-footer').appendChild(bar);
      bar.addEventListener('click', onAction);
    }
    const changed = !isNew && editing && JSON.stringify(savedHole()) !== JSON.stringify(editing.before.find(h => h.id === editing.id));
    bar.innerHTML = isNew
      ? '<button type="button" class="dd-btn quiet" id="dd-edit-cancel">Cancelar</button><button type="button" class="dd-btn primary" id="dd-edit-done">Listo</button>'
      : `<button type="button" class="dd-btn quiet" id="dd-edit-remove">Quitar</button><button type="button" class="dd-btn quiet" id="dd-undo"${changed ? '' : ' disabled'}>↶ Deshacer</button><button type="button" class="dd-btn primary" id="dd-edit-done">Listo</button>`;
  }

  function closeEditor() {
    editing = null;
    notice = null;
    moreSettings = false;
    api().setHoleDraft(null);
    render();
  }

  function onAction(event) {
    const id = event.target.closest('button')?.id;
    if (id === 'dd-edit-done') {
      // «Listo» solo cierra cuando el hueco corta de verdad la pieza elegida; si no, se explica qué cambiar.
      const problem = holeProblem(openHole());
      if (problem) { notice = problem; return render(); }
      notice = null;
      if (!isDraftEditor()) return closeEditor();
      const draft = openHole();
      pendingHole = { name: draft.name, target: draft.target, before: api().getParts().find(p => p.id === draft.target)?.geometry?.attributes?.position?.count ?? null };
      $('hd-confirm').click();
      moreSettings = false;
    } else if (id === 'dd-edit-cancel') {
      notice = null;
      $('hd-cancel').click();
      moreSettings = false;
    } else if (id === 'dd-undo') {
      restoreHoles(editing.before);
      api().setHoleDraft(structuredClone(editing.before.find(h => h.id === editing.id)));
    } else if (id === 'dd-edit-remove') {
      const gone = editing.id;
      removed = state().holes;
      editing = null;
      api().setHoleDraft(null);
      api().edit(n => { n.holes = n.holes.filter(h => h.id !== gone); });
    }
    render();
  }

  /* ---------- Revisar y Descargar ---------- */
  // Errores que bloquean la descarga según las reglas de exportación existentes; cada uno dice qué pasó y a dónde ir.
  function problems() {
    const list = [];
    const face = t => t.face === 'back' ? 'la tapa trasera' : 'la tapa frontal';
    for (const t of api().getTextManifest().filter(t => t.status !== 'applied' && t.status !== 'excluded')) {
      list.push({ blocking: true, key: 'text', textId: t.id, label: 'Corregir este texto', title: `El texto «${t.text}» no cabe en ${face(t)}`,
        short: 'Pruebe con letras más pequeñas, menos palabras o muévalo.', detail: t.reason || 'No se pudo colocar en la pieza.' });
    }
    const failure = api().getBuildStatus().failure;
    if (failure) list.push({ blocking: true, key: 'size', title: 'No se pudo construir el diseño', short: 'Revise las medidas o lo último que cambió.', detail: failure.message });
    const parts = api().getParts();
    for (const m of (api().getValidation()?.meshReports || []).filter(m => m.openEdges || m.nonManifoldEdges || m.orientationEdges)) {
      const part = parts.find(x => x.name === m.name);
      list.push({ blocking: true, key: part?.ink ? 'text' : 'size', title: `La pieza «${m.name}» no está lista para imprimir`, short: 'Su superficie tiene huecos o cruces.', detail: (m.issues || []).join(', ') });
    }
    const reason = api().getExportBlockReason();
    if (reason && !list.length) list.push({ blocking: false, key: 'size', title: 'Todavía no se puede descargar', short: 'El diseño se está recalculando; espere un momento.', detail: reason });
    return list;
  }
  const hasBlocking = () => problems().some(p => p.blocking);

  // Tras ir al paso que corrige un aviso, deja el cursor en su primer control para que no haya que buscarlo.
  function focusFix() {
    root.setTimeout(() => {
      for (const id of ['dd-screen', 'panel-left', 'panel-right']) {
        const area = $(id);
        if (!area?.getClientRects().length) continue;
        const target = [...area.querySelectorAll('input:not([type=hidden]):not(.dd-slider):not([disabled]),select,textarea,button:not([disabled])')].find(e => e.getClientRects().length && !e.closest('details:not([open])'));
        if (target) { target.focus(); target.scrollIntoView?.({ block: 'center' }); return; }
      }
    }, 300);
  }

  // Lleva al texto concreto, abre su editor y deja el cursor en el control que lo arregla.
  function fixText(id) {
    hooks.goToKey('text');
    root.setTimeout(() => {
      document.querySelector(`#label-card [data-label-select="${CSS.escape(id)}"]`)?.click();
      root.setTimeout(() => { const field = document.querySelector('#label-card [data-label="size"]') || document.querySelector('#label-card [data-label="text"]'); field?.focus(); field?.select?.(); }, 120);
    }, 120);
  }

  // Los avisos del motor hablan con nombres internos de pieza y términos de malla: aquí se traducen a lo que usted ve.
  function plain(text) {
    let t = String(text ?? '');
    for (const part of api().getParts()) t = t.split(`"${part.id}"`).join(`«${part.name}»`).split(part.id).join(part.name);
    return t.replace(/non-?manifold/gi, 'con cruces en la superficie').replace(/\bmanifold\b/gi, 'cerrada').replace(/\bCSG\b/g, 'corte').replace(/aristas abiertas/gi, 'huecos en la superficie');
  }
  const problemCard = p => `<div class="dd-alert"><div>${esc(plain(p.title))}</div>${p.short ? `<p class="dd-hint">${esc(plain(p.short))}</p>` : ''}
    ${p.detail ? `<details><summary>Detalle técnico ▾</summary><p class="dd-hint">${esc(plain(p.detail))}</p></details>` : ''}
    ${p.key ? `<button type="button" class="dd-btn" data-fix="${p.key}"${p.textId ? ` data-fix-text="${esc(p.textId)}"` : ''}>${esc(p.label || 'Ir a ' + STEP_NAME[p.key])}</button>` : ''}</div>`;

  const warnings = () => (api().getValidation()?.checks || []).filter(c => c.status !== 'pass' && c.status !== 'ok' && c.category !== 'Rotulación');

  function reviewScreen() {
    const blocking = problems();
    const notes = warnings();
    return `${blocking.map(problemCard).join('')}
      ${notes.map(c => problemCard({ key: CHECK_STEP[c.category] || 'size', title: c.title, detail: c.detail || '' })).join('')}
      ${blocking.length || notes.length ? '<p class="dd-hint">Nada se cambia solo: usted decide qué ajustar.</p>' : '<div class="dd-ok">✓ No encontramos problemas.</div>'}
      <button type="button" class="dd-btn" id="dd-save-project">⬇ Descargar copia de mi proyecto (.json)</button>
      <button type="button" class="dd-btn" id="dd-report">Ver informe completo</button>`;
  }

  /* ---------- Solicitar fabricación por WhatsApp ----------
   * Solo arma un enlace wa.me con un resumen de texto. No se envía nada automáticamente: la persona decide
   * si abre WhatsApp y adjunta ella misma su archivo. El número sale de engine/site-config.js (vacío hasta que el propietario lo confirme). */
  const fmt = v => String(Number(Number(v).toFixed(1)));
  const colorName = value => (PALETTE.find(([h]) => hex(h) === hex(value)) || [])[1] || String(value || '').toUpperCase();
  function designSummary() {
    const st = state(), env = api().getEnv();
    const round = st.enclosure.enclosureType === 'circular_threaded';
    const parts = api().getParts().filter(p => !p.ink && !p.overlay);
    const colored = colorParts();
    return {
      name: st.projectName || 'Mi carcasa',
      shape: round ? 'Circular con rosca' : 'Cuadrada',
      size: env ? `${fmt(env.totalOuterW)} × ${fmt(env.totalOuterH)} × ${fmt(env.totalOuterD)} mm (exterior)` : 'sin calcular',
      pieces: `${parts.length}${parts.length ? ' (' + parts.map(p => p.name).join(', ') + ')' : ''}`,
      colors: colored.length ? colored.map(p => `${p.name}: ${colorName(p.color)}`).join('; ') : 'sin definir'
    };
  }
  function whatsappMessage() {
    const d = designSummary();
    return ['Hola, quiero solicitar la fabricación de una carcasa diseñada en DD Body Studio.', '',
      `Proyecto: ${d.name}`, `Forma: ${d.shape}`, `Medidas: ${d.size}`, `Piezas: ${d.pieces}`, `Colores: ${d.colors}`, '',
      'Voy a adjuntar mi archivo .json o .3mf en esta conversación.'].join('\n');
  }
  const whatsappNumber = () => { const n = String(root.DD_SITE?.whatsappNumber || '').replace(/[\s+()-]/g, ''); return /^\d{8,15}$/.test(n) ? n : ''; };
  const whatsappLink = () => whatsappNumber() ? `https://wa.me/${whatsappNumber()}?text=${encodeURIComponent(whatsappMessage())}` : '';
  function whatsappCard(blocked) {
    const d = designSummary(), link = whatsappLink();
    const button = link && !blocked
      ? `<a class="dd-wa-btn" id="dd-wa" href="${esc(link)}" target="_blank" rel="noopener noreferrer">Solicitar fabricación por WhatsApp</a>`
      : `<button type="button" class="dd-wa-btn" id="dd-wa" aria-disabled="true" disabled>Solicitar fabricación por WhatsApp</button>`;
    const note = blocked ? 'Primero corrija los errores de arriba para poder solicitar la fabricación.'
      : link ? `Se abrirá WhatsApp con un mensaje ya escrito para el contacto comercial de DiegoDebian${root.DD_SITE?.whatsappDisplay ? ' (' + root.DD_SITE.whatsappDisplay + ')' : ''}. Para pedir la fabricación exacta, adjunte usted mismo, si quiere, su archivo .json o .3mf en la conversación. Nada se envía automáticamente.`
      : 'Este botón todavía no tiene un número de contacto configurado, así que por ahora no abre ninguna conversación. Puede descargar sus archivos más abajo.';
    return `<section class="dd-wa" aria-labelledby="dd-wa-title"><h2 id="dd-wa-title">¿Quiere que lo fabriquemos?</h2>
      <dl><dt>Proyecto</dt><dd>${esc(d.name)}</dd><dt>Forma</dt><dd>${esc(d.shape)}</dd><dt>Medidas</dt><dd>${esc(d.size)}</dd><dt>Piezas</dt><dd>${esc(d.pieces)}</dd><dt>Colores</dt><dd>${esc(d.colors)}</dd></dl>
      ${button}<p class="dd-hint">${note}</p></section>`;
  }

  function exportScreen() {
    const reason = api().getExportBlockReason();
    const notes = warnings().length;
    return `${reason ? problems().map(problemCard).join('') : '<div class="dd-ok">✓ Revisada: se puede descargar</div>'}
      ${whatsappCard(Boolean(reason))}
      ${notes ? `<button type="button" class="dd-link" data-fix="review">Hay ${notes} aviso(s) para revisar</button>` : ''}
      <p class="dd-free-title"><b>Descargas gratuitas</b> · sin cuenta y sin enviar nada</p>
      <button type="button" class="dd-btn primary" data-guided-export="3mf"${reason ? ' disabled' : ''}>⬇ Descargar en colores (3MF)</button>
      <details class="dd-more-box" id="dd-parts"${partsOpen ? ' open' : ''}><summary class="dd-btn">Descargar las piezas (STL) ▾</summary>
        ${api().getParts().map(p => `<button type="button" class="dd-row" data-stl="${esc(p.id)}"${api().getExportBlockReason(p.id) ? ' disabled' : ''}><span>${esc(p.name)}${api().getExportBlockReason(p.id) ? '<small>Bloqueada: revise el aviso</small>' : ''}</span><em>STL</em></button>`).join('')}
      </details>
      <button type="button" class="dd-btn" id="dd-save-project">⬇ Descargar copia de mi proyecto (.json)</button>
      <button type="button" class="dd-link" id="dd-more">Más opciones ▾</button>
      <p class="dd-hint">La revisión es digital: antes de usarla, imprima una prueba.</p>
      <p class="dd-hint">Tus diseños se guardan en este navegador. Descarga una copia para conservarlos o abrirlos en otro dispositivo.</p>`;
  }

  function setMore(open, label = 'Volver a Descargar') {
    document.body.toggleAttribute('data-dd-more', open);
    $('main-workspace').dataset.wizardPanel = open ? 'left' : 'none';
    if (open && !$('dd-more-back')) {
      const back = document.createElement('button');
      back.type = 'button';
      back.id = 'dd-more-back';
      back.className = 'dd-btn quiet';
      back.textContent = '← ' + label;
      back.style.order = '-1';
      back.addEventListener('click', () => setMore(false));
      $('panel-left').appendChild(back);
    }
    if (open && $('dd-more-back')) $('dd-more-back').textContent = '← ' + label;
    if (!open) render();
  }

  /* ---------- común ---------- */
  function render() {
    const screen = $('dd-screen');
    if (!screen || !hooks?.isGuided()) return;
    const draft = isDraftEditor();
    if (editing && !savedHole()) editing = null;
    const hole = current === 'holes' ? (draft ? draftHole() : savedHole()) : null;
    document.body.toggleAttribute('data-dd-editing', Boolean(hole));
    if (hole) {
      $('dd-question').textContent = draft ? 'Ajusta el hueco nuevo' : `Ajusta «${hole.name || 'el hueco'}»`;
      $('dd-wizard-detail').textContent = draft ? 'Toca «Listo» para añadirlo.' : 'Los cambios se ven al momento.';
      editActions(draft);
    } else if (current === 'thread') {
      $('dd-wizard-detail').textContent = piecesNote();
    } else if (current === 'holes') {
      $('dd-question').textContent = '¿Dónde quieres huecos?';
      $('dd-wizard-detail').textContent = 'Para cables, botones o sonido.';
    }
    const scroll = screen.scrollTop;
    const focused = screen.contains(document.activeElement) ? focusKey(document.activeElement) : null;
    const html = current === 'shape' ? shapeScreen() : current === 'size' ? sizeScreen() : current === 'pieces' ? piecesScreen() : current === 'closure' ? closureScreen() : current === 'holes' ? (hole ? holeEditor(hole) : holeList())
      : current === 'colors' ? colorsScreen() : current === 'review' ? reviewScreen() : current === 'export' ? exportScreen() : '';
    screen.innerHTML = html;
    screen.scrollTop = scroll;
    if (focused) screen.querySelector(focused)?.focus({ preventScroll: true });
  }
  const focusKey = el => el.dataset?.step ? `[data-step="${el.dataset.step}"]${Number(el.dataset.delta) < 0 ? '[data-delta^="-"]' : ':not([data-delta^="-"])'}`
    : el.dataset?.arrow ? `[data-arrow="${el.dataset.arrow}"]` : el.dataset?.ddTab ? `[data-dd-tab="${el.dataset.ddTab}"]` : el.dataset?.ddChip ? `button[data-dd-chip="${el.dataset.ddChip}"]` : null;

  function onClick(event) {
    const target = event.target.closest('button,summary');
    if (!target) return;
    const data = target.dataset;
    if (data.ddTab) { if (current === 'holes') holeTab = data.ddTab; else sizeTab = data.ddTab; render(); }
    else if (data.ddChip) {
      const step = Number(data.ddChip);
      if (current === 'holes') holeStep = step; else if (sizeTab === 'wall') wallStep = step; else outerStep = step;
      render();
    }
    else if (target.id === 'dd-hole-back') { notice = null; if (isDraftEditor()) { $('hd-cancel').click(); moreSettings = false; render(); } else closeEditor(); }
    else if (data.thread) { const m = THREAD_MODES.find(x => x.id === data.thread); setThread({ radialClearanceMm: m.radialClearanceMm, axialClearanceMm: m.axialClearanceMm }); }
    else if (data.color) setColor(data.part, data.color);
    else if (data.opt) toggleOptional(data.opt);
    else if (data.pick === 'target') choosePiece(data.value);
    else if (data.pick === 'face') chooseFace(data.value);
    else if (data.pick) write(data.pick, data.value);
    else if (data.shape) chooseShape(data.shape);
    else if (data.pieces) choosePieces(data.pieces === 'true');
    else if (data.closure) chooseClosure(data.closure);
    else if (target.id === 'dd-tech') hooks.openTechnical();
    else if (target.id === 'dd-closure-more') setMore(true, 'Volver al cierre');
    else if (current === 'size' && data.step) stepSize(data.step, Number(data.delta));
    else if (target.id === 'dd-shape-undo') chooseShape(shapeBefore.enclosure.enclosureType || 'square');
    else if (data.edit) {
      editing = { id: data.edit, before: state().holes };
      holeTab = 'size';
      removed = null;
      api().setHoleDraft(structuredClone(savedHole()));
      render();
      $('dd-screen').scrollTop = 0;
    } else if (target.id === 'dd-add') {
      removed = null;
      holeTab = 'place';
      $('r01-new-hole').click();
      render();
    } else if (target.id === 'dd-restore') {
      restoreHoles(removed);
      removed = null;
      render();
    } else if (data.step) {
      const before = Number(openHole()[data.step]);
      write(data.step, before + Number(data.delta));
      if (Number(openHole()?.[data.step]) === before) limitReached(data.step, Math.sign(Number(data.delta)));
    }
    else if (data.arrow) {
      const hole = openHole();
      const move = api().holeArrows(hole)[data.arrow];
      write(move.field, (Number(hole[move.field]) || 0) + move.delta);
    } else if (target.id === 'dd-look') api().lookAtHole(openHole());
    else if (data.fixText) fixText(data.fixText);
    else if (data.fix) { hooks.goToKey(data.fix); focusFix(); }
    else if (target.id === 'dd-report') root.App.openValidationModal();
    else if (data.guidedExport) {
      const reason = api().getExportBlockReason();
      if (reason) root.App.toast(reason, 'err'); else root.App.exportMulticolor3MFZIP();
    } else if (data.stl) root.App.exportSinglePartSTL(data.stl);
    else if (target.id === 'dd-save-project') root.App.exportProjectJSON();
    else if (target.id === 'dd-more') setMore(true);
    else if (target.tagName === 'SUMMARY') {
      const details = target.parentElement;
      root.setTimeout(() => { if (details.id === 'dd-parts') partsOpen = details.open; else moreSettings = details.open; });
    }
  }

  function show(key) {
    if (current === 'holes' && key !== 'holes' && editing) { editing = null; api().setHoleDraft(null); }
    if (key !== 'holes') { removed = null; notice = null; }
    current = key;
    render();
    $('dd-screen').scrollTop = 0;
  }

  function reset() {
    if (editing) api().setHoleDraft(null);
    editing = removed = shapeBefore = notice = pendingHole = null;
    moreSettings = partsOpen = false;
    document.body.removeAttribute('data-dd-editing');
  }

  function init(options) {
    hooks = options;
    const screen = $('dd-screen');
    screen.addEventListener('click', onClick);
    screen.addEventListener('change', event => { if (event.target.dataset.threadField) return setThread({ [event.target.dataset.threadField]: event.target.value }); if (event.target.dataset.colorInput) return setColor(event.target.dataset.colorInput, event.target.value); const field = event.target.dataset.field; if (!field) return; if (current === 'size') writeSize(field, event.target.value); else if (field === 'target') choosePiece(event.target.value); else write(field, event.target.value); });
    // El sólido se calcula después: se repinta al terminar, sin pisar un campo que se esté escribiendo.
    root.addEventListener('body-build-settled', () => {
      verifyPending();
      if (!document.activeElement?.matches?.('#dd-screen input,#dd-screen select')) render();
    });
  }

  root.__ddScreens = { whatsappMessage, whatsappLink, designSummary, threadModes: () => THREAD_MODES, threadHtml: threadScreen, threadMode: id => { const m = THREAD_MODES.find(x => x.id === id); if (m) setThread({ radialClearanceMm: m.radialClearanceMm, axialClearanceMm: m.axialClearanceMm }); }, threadField: (field, value) => setThread({ [field]: value }), init, show, reset, piecesChoice, piecesNote, refresh: render, hasBlocking };
})(typeof window !== 'undefined' ? window : globalThis);
