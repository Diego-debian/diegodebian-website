// Asistente de seis pasos. La geometría que se ve es la que se exporta.
import { processImage, generateLithophaneMesh, buildProductZip } from '../engine/index.js';
import { createDefaultState } from '../config/state.js';
import { initDemoPhoto } from '../image/demo-photo.js';
import { computeCrop } from '../image/crop.js';
import { meshFromGeometry, analyzeMesh, isPrintable } from '../export/mesh.js';
import { buildLampKit, buildSamplesKit } from '../export/lamp-kit.js';
import { buildSlideBox, addTab, BOX_DEFAULTS, SWITCH_DEFAULTS, FACE_NAMES, PART_NAMES } from '../geometry/slidebox.js';
import { USBC_DEFAULTS } from '../geometry/usbc-mount.js';
import { createHole, convertHole, resizeHole, faceConflicts, holeLabel, hasRadius, SHAPE_NAMES, PROVISIONAL_SHAPES } from '../geometry/holes.js';
import { power } from '../domain/power.js';
import { loadImageFile } from '../ui/image-loader.js';
import { downloadBytes } from '../ui/download.js';
import { createFields, el, tabs, fmt } from './fields.js';
import { createFaceEditor } from './face-editor.js';
import { createViewer } from './viewer3d.js';
import { createDevice } from './device.js';
import { BRAND } from '../config/brand.js';
import { PALETTE, COLOR_PARTS, DEFAULT_COLORS, colorName } from '../config/colors.js';
import { cleanDesign } from '../config/sanitize.js';
import { quoteMessage, whatsappUrl } from '../domain/quote.js';

const $ = id => document.getElementById(id);
const THREE = window.THREE;
const createCanvas = () => document.createElement('canvas');
const MU = createDefaultState().optics.attenuation;
const STEPS = ['Foto', 'Litofanía', 'Caja', 'Huecos', 'Luz', 'Descargar'];
const THICKNESS = [1, 1.5, 2, 2.5, 3];
const STORE = 'diegodebian-lampara-sin-tornillos-v1';

/* ---------- Estado ---------- */
const defaults = () => ({
  litho: { width: 96, height: 72, tMin: 0.8, tMax: 2.5, border: 3, resolution: 180, print: 'vertical', lock: true },
  box: { ...BOX_DEFAULTS },
  holes: [],
  light: { type: 'cob', wattsPerM: '' },
  usb: {},
  sw: { ...SWITCH_DEFAULTS },
  colors: { ...DEFAULT_COLORS }
});
function restore() {
  try {
    return cleanDesign(JSON.parse(localStorage.getItem(STORE)), defaults());
  } catch { /* almacenamiento no disponible o dañado: se empieza de cero */ }
  return defaults();
}
const freshImage = () => ({ zoom: 1, cropX: 0, cropY: 0, brightness: 0, contrast: 10 });
let design = restore();
let image = freshImage();
let photo = null, photoId = 0;
let step = 1, reached = 1;
let selected = null, face = 'back';
let piece = null, plateView = null;       // litofanía calculada
let model = null, modelKey = '', modelSeq = 0, modelTimer = 0, modelError = '';
let busy = false;
// Lo que depende del diseño se renueva con cada litofanía; la luz del visor y los precios se conservan.
const freshUi = () => ({ part: 'body', product: 'lamp', open: {}, barMore: false, tab: {}, view2: '3d', view4: 'plan', view: 'home', extract: 0, lid: 0, hidden: new Set() });
const ui = { ...freshUi(), light: true, costs: {} };
let epoch = Date.now(); // distingue en el historial del navegador los pasos de un diseño descartado
const fields = createFields();
const device = createDevice(() => { barKey = ''; document.documentElement.removeAttribute('data-big'); dropCopy(); renderPanel(); refreshVisual(); syncNav(); });

// En móvil los controles secundarios se pliegan; en tablet y PC quedan a la vista.
function more(key, summary, ...nodes) {
  if (device.name !== 'movil') return el('div', { class: 'group' }, ...nodes);
  const box = el('details', { class: 'more', 'data-more': key, open: !!ui.open[key] }, el('summary', {}, summary), ...nodes);
  box.addEventListener('toggle', () => { ui.open[key] = box.open; });
  return box;
}

const mobile = () => device.name === 'movil';
const sub = text => el('h2', { class: 'sub' }, text);

/* ---------- Deshacer / rehacer ---------- */
const snapshot = () => JSON.stringify(design);
let last = snapshot(), past = [], future = [];
function commit() {
  const now = snapshot();
  if (now === last) return;
  past.push(last); last = now; future = [];
  if (past.length > 100) past.shift();
  syncHistory();
}
function travel(from, to) {
  if (!from.length) return;
  to.push(last); last = from.pop(); design = JSON.parse(last);
  if (!design.holes.some(h => h.id === selected)) selected = null;
  face = design.holes.find(h => h.id === selected)?.face ?? face;
  changed({ history: false, rebuild: true });
}
function syncHistory() {
  for (const [id, stack] of [['btn-undo', past], ['btn-redo', future]]) if ($(id)) $(id).disabled = !stack.length;
}
function changed({ history = true, rebuild = false } = {}) {
  if (history) commit();
  try { localStorage.setItem(STORE, snapshot()); } catch { /* sin almacenamiento */ }
  if (rebuild) renderPanel(); else fields.refresh();
  requestModel();
  refreshVisual();
  syncHistory();
  syncNav();
}

function say(text, error = false) {
  const box = $('message');
  box.textContent = text;
  box.classList.toggle('error', error);
  clearTimeout(say.timer);
  if (text) say.timer = setTimeout(() => { box.textContent = ''; }, error ? 8000 : 3500);
}

/* ---------- Litofanía ---------- */
const plate = () => { const { width, height, tMax, border } = design.litho; return { width, height, tMax, border }; };
const lithoParams = () => { const { width, height, tMin, tMax, border } = design.litho; return { shape: 'flat', width, height, tMin, tMax, border }; };
const imageParams = resolution => ({ cropZoom: image.zoom, cropX: image.cropX, cropY: image.cropY, brightness: image.brightness, contrast: image.contrast, resolution });
const pieceKey = () => JSON.stringify([photoId, image, lithoParams(), design.litho.resolution]);

function buildPiece() {
  const key = pieceKey();
  if (piece?.key === key) return piece;
  const litho = lithoParams();
  const processed = processImage(photo, { image: imageParams(design.litho.resolution), litho }, { createCanvas });
  const geometry = generateLithophaneMesh(processed, { THREE, litho });
  piece?.geometry.dispose();
  piece = { key, geometry, litho, report: analyzeMesh(meshFromGeometry(geometry)) };
  return piece;
}

// La lámina tal como va en la lámpara (con lengüeta si está activada)
async function plateForLamp() {
  const p = buildPiece();
  if (!model.info.tab) return { geometry: p.geometry };
  const key = p.key + JSON.stringify(model.info.tab);
  if (plateView?.key !== key) plateView = { key, mesh: await addTab(meshFromGeometry(p.geometry), p.litho, model.info) };
  return { mesh: plateView.mesh, thickness: (x, y, z) => z };
}

function drawPhoto() {
  if (!photo) return;
  const { engine } = processImage(photo, { image: imageParams(360), litho: lithoParams() }, { createCanvas });
  const canvas = $('photo'), { width, height, border } = design.litho, aspect = width / height;
  canvas.width = aspect >= 1 ? 720 : Math.round(720 * aspect);
  canvas.height = aspect >= 1 ? Math.round(720 / aspect) : 720;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(engine.procCanvas, 0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'multiply'; // tono cálido de luz LED
  ctx.fillStyle = '#ffe8c8';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'source-over';
  const bx = canvas.width * border / width, by = canvas.height * border / height;
  ctx.fillStyle = 'rgba(16, 12, 8, .88)';
  ctx.fillRect(0, 0, canvas.width, by); ctx.fillRect(0, canvas.height - by, canvas.width, by);
  ctx.fillRect(0, 0, bx, canvas.height); ctx.fillRect(canvas.width - bx, 0, bx, canvas.height);
}

function panLimits() {
  const aspect = design.litho.width / design.litho.height;
  const baseW = Math.min(photo.width, photo.height * aspect);
  const limit = (raw, used) => +Math.min(100, Math.max(0, (raw - used) / 2) / (raw * 0.4) * 100).toFixed(2);
  return { x: limit(photo.width, baseW / image.zoom), y: limit(photo.height, baseW / aspect / image.zoom) };
}
function reframe(patch) {
  image = { ...image, ...patch };
  if (photo) {
    const lim = panLimits();
    image.cropX = Math.max(-lim.x, Math.min(lim.x, image.cropX));
    image.cropY = Math.max(-lim.y, Math.min(lim.y, image.cropY));
    $('photo').classList.toggle('movable', lim.x > 0 || lim.y > 0);
  }
  fields.refresh();
  drawPhoto();
}

function photoReady(canvas, message) {
  if (photo) { photo.width = 0; photo.height = 0; } // libera la foto anterior
  photo = canvas; photoId++;
  image = { ...image, zoom: 1, cropX: 0, cropY: 0 }; // los demás parámetros se conservan
  renderPanel(); refreshVisual(); syncNav();
  say(message);
}
let loadToken = 0;
function loadFile(file) {
  if (!file) return;
  const token = ++loadToken, holder = { rawCanvas: createCanvas(), process() {} };
  say('Cargando imagen…');
  loadImageFile(holder, file,
    () => { if (token === loadToken) photoReady(holder.rawCanvas, 'Imagen cargada.'); },
    message => { if (token === loadToken) say(message, true); });
}

/* ---------- Modelo de la caja ---------- */
const currentKey = () => JSON.stringify([plate(), design.box, design.holes, design.usb, design.sw]);
function requestModel() {
  const key = currentKey();
  if (key === modelKey) return;
  modelKey = key;
  const seq = ++modelSeq;
  clearTimeout(modelTimer);
  modelTimer = setTimeout(async () => {
    try {
      const built = await buildSlideBox({ plate: plate(), box: design.box, holes: design.holes, usb: design.usb, sw: design.sw });
      if (seq !== modelSeq) return;
      model = { ...built, key }; modelError = '';
    } catch (error) {
      if (seq !== modelSeq) return;
      model = null;
      // Los avisos propios se muestran; los fallos internos no exponen detalles
      modelError = error?.name === 'Error' ? error.message : 'No se pudo calcular la caja. Revisa las medidas o recarga la página.';
    }
    fields.refresh(); refreshVisual(); syncNav();
  }, 140);
}
const ready = () => model?.key === currentKey();
const errors = () => (model?.issues.filter(i => i.level === 'error') ?? []);

// Conflictos inmediatos (sin esperar al sólido), para arrastrar con respuesta
function liveConflicts() {
  if (!model) return [];
  return Object.entries(model.info.faces).flatMap(([name, f]) => {
    const list = design.holes.filter(h => h.face === name);
    return faceConflicts(f, list, list.map(h => holeLabel(h, design.holes.indexOf(h))));
  });
}

/* ---------- Visor ---------- */
let viewer = null, sceneSeq = 0, faceEditor = null;
function ensureViewer() {
  if (!viewer && THREE) {
    try { viewer = createViewer({ THREE, canvas: $('canvas3d'), onPick: picked }); }
    catch { say('Este navegador no puede mostrar el 3D. Las descargas siguen disponibles.', true); }
  }
  return viewer;
}
function picked(name, normal) {
  viewer.highlight(name);
  if (name === 'plate') return say('Lámina de litofanía');
  if (name === 'strips') return say('Tira LED (referencia, no se imprime)');
  if (name === 'usb') return say('Módulo USB-C (referencia PROVISIONAL, no se imprime)');
  if (name === 'switch') return say('Cuerpo del interruptor (referencia, no se imprime)');
  if (name === 'keyPlaced') return say(PART_NAMES.key);
  if (step === 4) {
    // La cara tocada se elige para crear huecos
    const hit = name === 'lid' ? 'top' : name === 'body' && normal.y > 0.7 ? 'back'
      : name === 'body' && normal.x < -0.7 ? 'left' : name === 'body' && normal.x > 0.7 ? 'right' : name === 'body' && normal.z < -0.7 ? 'bottom' : null;
    if (hit) { face = hit; selected = null; renderPanel(); return say(`Cara ${FACE_NAMES[hit].toLowerCase()} seleccionada`); }
  }
  say(PART_NAMES[name] ?? name);
}

const PRESETS = [['home', 'Caja cerrada'], ['open', 'Tapa retirada'], ['half', 'Lámina a medias'], ['inside', 'Interior y LED'], ['exploded', 'Explotada'], ['front', 'Frente'], ['back', 'Posterior'], ['left', 'Lado izquierdo'], ['right', 'Lado derecho']];
// Posición de tapa (0 cerrada, 1 fuera) y de lámina en cada vista
const POSE = { open: [1, 0], half: [1, 0.5] };
// En el paso de huecos, el 3D mira la cara que se está editando
const FACE_VIEW = { back: 'faceBack', left: 'faceLeft', right: 'faceRight', bottom: 'faceBottom', top: 'faceTop' };
// Color de cada pieza en el visor (la lámina y el difusor son siempre translúcidos)
const viewColours = () => ({ body: design.colors.body, lid: design.colors.lid, tray: design.colors.tray, keyPlaced: design.colors.key });
const EXPLODE = { lid: [0, 0, 55], tray: [0, 0, 100], strips: [0, 0, 100], diffuser: [0, -15, 45], keyPlaced: [0, 45, 45], usb: [0, 45, 20], switch: [0, 45, 30] };

// Desplazamientos de las piezas móviles según la tapa y la lámina
function offsets(view) {
  const [Wo] = model.info.outer, H = model.plate.height, open = design.box.openTo === 'left' ? -1 : 1;
  const exploded = view === 'exploded' ? EXPLODE : {};
  const lid = exploded.lid ?? [open * ui.lid * (Wo + 8), 0, 0];
  const lifted = ui.extract * (H + 14);
  return { ...exploded, lid, plate: view === 'exploded' ? [0, -35, H * 0.55] : [0, 0, lifted] };
}

let animation = 0;
function stopAnimation() { cancelAnimationFrame(animation); animation = 0; }
// Abre la tapa, saca la lámina y vuelve a cerrar
function animate() {
  stopAnimation();
  if (!model || !viewer) return;
  ui.view = 'home'; ui.lid = 0; ui.extract = 0; barKey = ''; renderBar();
  const owner = photoId;
  showScene().then(() => {
    if (owner !== photoId) return;
    viewer.zoom(0.62);
    const start = performance.now(), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ease = t => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
    const frame = now => {
      if (!model) return;
      const t = still ? 2.6 : (now - start) / 1000; // sin movimiento: se muestra abierta
      ui.lid = ease(t / 1.2) - ease((t - 4.4) / 1.2);
      ui.extract = 0.85 * (ease((t - 1.3) / 1.3) - ease((t - 3) / 1.3));
      viewer.move(offsets('home'));
      $('chip').textContent = ui.extract > 0.02 ? 'Cambiando la fotografía' : ui.lid > 0.98 ? 'Tapa retirada' : ui.lid > 0.02 ? 'Deslizando la tapa' : 'Caja cerrada';
      if (!still && t < 5.7) animation = requestAnimationFrame(frame);
      else { animation = 0; if (!still) { ui.lid = 0; ui.extract = 0; showScene(); } }
    };
    animation = requestAnimationFrame(frame);
  });
}

async function showScene() {
  const seq = ++sceneSeq;
  if (!ensureViewer()) return;
  const chip = $('chip');
  if (step === 2) {
    if (!photo) return;
    chip.textContent = 'Construyendo la pieza…';
    await new Promise(r => setTimeout(r, 20));
    if (seq !== sceneSeq) return;
    const p = buildPiece();
    viewer.setOptics({ mu: MU, tMin: p.litho.tMin, tMax: p.litho.tMax });
    viewer.show([{ name: 'plate', geometry: p.geometry, glow: true, matrix: new THREE.Matrix4().makeRotationX(Math.PI / 2) }], { key: 'plate', look: 'front' });
    viewer.setLight(ui.light);
    const r = p.report;
    chip.textContent = `${fmt(r.max[0] - r.min[0])} × ${fmt(r.max[1] - r.min[1])} mm · espesor ${fmt(p.litho.tMin)} a ${fmt(p.litho.tMax)} mm`;
    return;
  }
  if (!model || !photo) { chip.textContent = modelError || 'Calculando la caja…'; return; }
  const H = model.plate.height;
  const plateEntry = await plateForLamp();
  if (seq !== sceneSeq) return;
  const view = step === 6 ? ui.view : step === 5 ? 'inside' : step === 3 ? ui.view : FACE_VIEW[face];
  const moved = offsets(view);
  viewer.setOptics({ mu: MU, tMin: design.litho.tMin, tMax: design.litho.tMax });
  const entries = [];
  const add = (name, data, extra = {}) => {
    if (step === 6 && ui.hidden.has(name)) return;
    if (view === 'inside' && ['lid', 'plate'].includes(name)) return;
    const seeThrough = view === 'inside' && name === 'body' ? { opacity: 0.28 } : {};
    entries.push({ name, colour: viewColours()[name], ...data, ...extra, ...seeThrough, offset: moved[name] });
  };
  for (const [name, part] of Object.entries(model.parts)) if (name !== 'key') add(name, { mesh: part.mesh });
  for (const name of ['strips', 'usb', 'keyPlaced', 'switch']) if (model.refs[name]) add(name, { mesh: model.refs[name] });
  if (view !== 'inside' && (step !== 6 || !ui.hidden.has('plate'))) {
    const matrix = new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0)).setPosition(0, model.info.yBack, H / 2);
    entries.push({ name: 'plate', ...plateEntry, glow: true, matrix, offset: moved.plate });
  }
  const look = view === 'exploded' ? 'home' : view;
  viewer.show(entries, { key: `lamp-${view}-${model.info.outer.join()}`, look });
  viewer.setLight(ui.light);
  const { outer, slot } = model.info;
  chip.textContent = ui.extract > 0
    ? `Lámina extraída ${Math.round(ui.extract * 100)} %, sin la tapa`
    : ui.lid > 0 ? 'Tapa retirada' : step === 4 ? `Cara ${FACE_NAMES[face].toLowerCase()}` : `${fmt(outer[0])} × ${fmt(outer[2])} × ${fmt(outer[1])} mm · ranura ${fmt(slot.width)} × ${fmt(slot.thickness)}`;
}

function refreshVisual() {
  const plan = step === 4 && ui.view4 === 'plan';
  const show3d = !!photo && ((step === 2 && ui.view2 === '3d') || step === 3 || (step === 4 && !plan) || step >= 5);
  const showPhoto = !!photo && (step === 1 || (step === 2 && ui.view2 === 'photo'));
  $('drop').hidden = !!photo;
  $('photo').hidden = !showPhoto;
  $('view3d').hidden = !show3d;
  $('face').toggleAttribute('hidden', !(plan && photo)); // SVG no tiene la propiedad .hidden
  document.documentElement.toggleAttribute('data-photo', !!photo);
  if (showPhoto) drawPhoto();
  if (show3d) showScene().catch(error => { $('chip').textContent = `No se pudo mostrar: ${error.message}`; });
  if (plan && model) faceEditor.render(new Set(liveConflicts().filter(c => c.level === 'error').map(c => c.id)));
  renderBar();
}

// Visor ampliado (solo móvil)
const big = () => document.documentElement.hasAttribute('data-big');
function setBig(on) {
  document.documentElement.toggleAttribute('data-big', on);
  barKey = ''; renderBar();
}

let barKey = '';
function renderBar() {
  const key = JSON.stringify([step, !!photo, ui.view2, ui.view4, ui.view, ui.light, face, ui.barMore, device.name, big()]);
  if (key === barKey) return;
  barKey = key;
  const bar = $('visual-bar');
  bar.replaceChildren();
  if (!photo) return;
  const tool = (text, pressed, onclick, attrs = {}) => el('button', { type: 'button', class: 'tool', 'aria-pressed': pressed === null ? undefined : String(pressed), onclick, ...attrs }, text);
  const redraw = () => { refreshVisual(); };
  const light = () => tool(ui.light ? 'Luz sí' : 'Luz no', ui.light, () => { ui.light = !ui.light; viewer?.setLight(ui.light); barKey = ''; renderBar(); }, { id: 'btn-light' });
  const zoom = () => [tool('−', null, () => viewer?.zoom(1 / 1.2), { 'aria-label': 'Alejar' }), tool('+', null, () => viewer?.zoom(1.2), { 'aria-label': 'Acercar' })];
  const extraction = () => {
    const input = el('input', { id: 'rng-extract', type: 'range', min: 0, max: 100, step: 1, value: ui.extract * 100 });
    input.addEventListener('input', () => { stopAnimation(); ui.extract = +input.value / 100; ui.lid = ui.extract > 0 || POSE[ui.view] ? 1 : 0; showScene(); });
    return el('label', {}, 'Extraer lámina', input);
  };
  if (step === 2) {
    bar.append(tool('3D', ui.view2 === '3d', () => { ui.view2 = '3d'; redraw(); }), tool('Foto', ui.view2 === 'photo', () => { ui.view2 = 'photo'; redraw(); }), light(), ...zoom());
  } else if (step === 3 || step === 6) {
    const views = el('select', { id: 'sel-view', 'aria-label': 'Vista' }, ...PRESETS.map(([id, text]) => el('option', { value: id, selected: id === ui.view }, text)));
    views.addEventListener('change', () => {
      stopAnimation();
      ui.view = views.value;
      [ui.lid, ui.extract] = POSE[ui.view] ?? [0, 0];
      barKey = ''; renderBar(); showScene();
      viewer?.look(ui.view === 'exploded' ? 'home' : ui.view);
    });
    const toggle = tool(ui.barMore ? 'Menos' : 'Más', null, () => { ui.barMore = !ui.barMore; barKey = ''; renderBar(); }, { id: 'btn-bar-more', class: 'tool bar-toggle', 'aria-expanded': String(ui.barMore), 'aria-label': 'Más controles del visor' });
    const play = tool('Animar apertura', null, animate, { id: 'btn-animate' });
    const hidden = el('div', { class: ui.barMore ? 'bar-extra open' : 'bar-extra' }, mobile() ? views : null, light(), ...zoom(), extraction());
    bar.append(...[mobile() ? null : views, play, toggle, hidden].filter(Boolean));
  } else if (step === 4) {
    bar.append(tool('Plano de la cara', ui.view4 === 'plan', () => { ui.view4 = 'plan'; redraw(); }, { id: 'btn-plan' }), tool('Ver en 3D', ui.view4 === '3d', () => { ui.view4 = '3d'; redraw(); }, { id: 'btn-3d' }), ...(ui.view4 === '3d' ? zoom() : []));
  } else if (step === 5) {
    bar.append(light(), ...zoom());
  }
  if (mobile() && step > 1) {
    const expand = tool(big() ? 'Reducir' : 'Ampliar', big(), () => setBig(!big()), { id: 'btn-expand' });
    const after = $('btn-animate');
    if (after) after.after(expand); else bar.append(expand);
  }
}

/* ---------- Panel ---------- */
const bound = (id, label, obj, key, min, max, step_ = 1, hint) => fields.number({ id, label, hint, min, max, step: step_, get: () => design[obj][key], set: v => { design[obj][key] = v; changed(); } });

function issuesList() {
  const list = el('ul', { class: 'issues', id: 'issues', 'aria-live': 'polite' });
  fields.track(() => {
    const items = modelError ? [{ level: 'error', text: modelError }] : model?.issues ?? [];
    const signature = JSON.stringify(items);
    if (list.dataset.signature === signature) return;
    list.dataset.signature = signature;
    const row = i => el('li', { class: i.level }, i.id && design.holes.some(h => h.id === i.id)
      ? el('button', { type: 'button', onclick: () => { selectHole(i.id); if (step !== 4) goTo(4); } }, i.text)
      : i.text);
    // Móvil: dos errores a la vista (bastan para saber qué corregir); el resto, a un toque
    const shown = mobile() ? items.filter(i => i.level === 'error').slice(0, 2) : items;
    const notes = items.filter(i => !shown.includes(i));
    list.replaceChildren(...shown.map(row));
    if (!notes.length) return;
    const more_ = notes.filter(i => i.level === 'error').length, other = notes.length - more_;
    const warnings = other === 1 ? '1 aviso' : `${other} avisos`;
    const label = !more_ ? warnings : `${more_ === 1 ? '1 error más' : `${more_} errores más`}${other ? ` y ${warnings}` : ''}`;
    const box = el('details', { class: 'more', open: !!ui.open.notes },
      el('summary', {}, label), el('ul', { class: 'issues' }, ...notes.map(row)));
    box.addEventListener('toggle', () => { ui.open.notes = box.open; });
    list.append(el('li', { class: 'notes' }, box));
  });
  return list;
}

function colourPanel() {
  const parts = Object.entries(COLOR_PARTS).filter(([k]) => k !== 'key' || model?.parts.key || design.holes.some(h => h.shape === 'usbc'));
  if (!parts.some(([k]) => k === ui.part)) ui.part = 'body';
  const paint = () => viewer?.paint(viewColours());
  const apply = (hex, history = true) => {
    design.colors = { ...design.colors, [ui.part]: hex };
    paint();
    changed({ history });
  };
  const which = fields.segmented({ id: 'seg-part', label: 'Pieza que se colorea', options: parts, get: () => ui.part, set: v => {
    ui.part = v;
    ui.view = v === 'tray' || v === 'key' ? 'inside' : 'home';
    [ui.lid, ui.extract] = [0, 0];
    renderPanel(); barKey = ''; refreshVisual();
  } });
  const swatches = PALETTE.map(({ name, hex }) => {
    const dot = el('span', { class: 'dot', 'aria-hidden': 'true' });
    dot.style.setProperty('background', hex);
    return el('button', { type: 'button', class: 'swatch', 'data-hex': hex, onclick: () => apply(hex) }, dot, el('span', {}, name));
  });
  const custom = el('input', { id: 'inp-colour', type: 'color' });
  custom.addEventListener('input', () => apply(custom.value, false));
  custom.addEventListener('change', () => { apply(custom.value, false); commit(); });
  const current = el('p', { class: 'lead', id: 'colour-note' });
  fields.track(() => {
    const hex = design.colors[ui.part];
    swatches.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.hex === hex)));
    if (document.activeElement !== custom) custom.value = hex;
    current.textContent = `${COLOR_PARTS[ui.part]}: ${colorName(hex)}`;
  });
  const palette = el('div', { class: 'swatches', role: 'group', 'aria-label': 'Paleta' }, ...swatches);
  const own = el('div', { class: 'field' }, el('label', { for: 'inp-colour' }, 'Color personalizado'), custom);
  const all = el('button', { type: 'button', class: 'btn ghost wide', id: 'btn-colour-all', onclick: () => {
    design.colors = Object.fromEntries(Object.keys(COLOR_PARTS).map(k => [k, design.colors[ui.part]]));
    paint(); changed();
  } }, 'Usar este color en todas las piezas');
  const about = el('p', { class: 'lead' }, 'La lámina y el difusor se imprimen en blanco translúcido. El color es orientativo: asigna el filamento en tu laminador.');
  if (mobile()) return [current, palette, more('colour', 'Más opciones de color', which, own, all, about)];
  return [which, current, palette, own, all, more('colour', 'Sobre los filamentos', about)];
}

function setSize(side, value) {
  const L = design.litho, other = side === 'width' ? 'height' : 'width', ratio = L[other] / L[side];
  L[side] = Math.round(value);
  if (L.lock) L[other] = Math.round(Math.max(50, Math.min(200, L[side] * ratio)));
  changed();
  reframe({});
}

const PANELS = {
  1: () => {
    if (!photo) return mobile() ? [] : [el('p', { class: 'lead', id: 'load-state' }, 'Elige una foto JPG, PNG o WebP de tu dispositivo.')];
    const tab = ui.tab[1] ?? 'frame';
    const slider = (id, label, key, min, max, step_) => fields.range({ id, label, min, max, step: step_, get: () => image[key], set: v => reframe({ [key]: v }) });
    const frame = () => [
      el('p', { class: 'lead' }, 'Arrastra la foto para encuadrar. El recorte mantiene la proporción de la lámina.'),
      slider('inp-zoom', 'Zoom', 'zoom', 1, 2.5, 0.05),
      slider('inp-cx', 'Posición horizontal', 'cropX', () => -panLimits().x, () => panLimits().x, 0.5),
      slider('inp-cy', 'Posición vertical', 'cropY', () => -panLimits().y, () => panLimits().y, 0.5)
    ];
    const tone = () => [
      el('p', { class: 'lead' }, 'Ajustes de tono. No se modifican los rasgos de las personas.'),
      slider('inp-contrast', 'Contraste', 'contrast', -60, 60, 1),
      slider('inp-brightness', 'Luminosidad', 'brightness', -60, 60, 1)
    ];
    const change = el('button', { type: 'button', class: 'btn ghost', id: 'btn-change', onclick: () => $('inp-photo').click() }, 'Cambiar foto');
    const reset = el('button', { type: 'button', class: 'btn ghost', id: 'btn-reset-image', onclick: () => reframe({ zoom: 1, cropX: 0, cropY: 0, brightness: 0, contrast: 10 }) }, 'Restablecer ajustes');
    if (mobile()) return [el('div', { class: 'row' }, change), more('adjust', 'Ajustar encuadre y tono', ...frame(), ...tone(), el('div', { class: 'row' }, reset))];
    return [tabs([['frame', 'Encuadre'], ['tone', 'Tono']], tab, t => { ui.tab[1] = t; renderPanel(); }), ...(tab === 'frame' ? frame() : tone()),
      el('div', { class: 'row' }, change, reset)];
  },

  2: () => {
    const tab = ui.tab[2] ?? 'main';
    const L = () => design.litho;
    const essentials = () => [
      el('p', { class: 'lead' }, mobile() ? 'Espesor máximo en milímetros (sombras)' : 'Espesor máximo (sombras)'),
      fields.segmented({ id: 'seg-tmax', label: 'Espesor máximo en milímetros', options: THICKNESS.map(t => [t, mobile() ? t.toFixed(1).replace('.', ',') : `${fmt(t.toFixed(1))} mm`]), get: () => L().tMax, set: t => {
        if (t <= L().tMin) return say(`El espesor máximo debe superar al mínimo (${fmt(L().tMin)} mm).`, true);
        L().tMax = t; changed();
      } }),
      el('div', { class: 'pair' },
        fields.number({ id: 'num-width', label: 'Ancho (mm)', min: 50, max: 200, get: () => L().width, set: v => setSize('width', v) }),
        fields.number({ id: 'num-height', label: 'Alto (mm)', min: 50, max: 200, get: () => L().height, set: v => setSize('height', v) }))
    ];
    const secondary = () => [
      fields.number({ id: 'num-tmin', label: 'Espesor mínimo (luces)', hint: 'mm, independiente del máximo', min: 0.4, max: 2.8, step: 0.1, get: () => L().tMin, set: v => {
        if (v >= L().tMax) return say(`El mínimo debe ser menor que el máximo (${fmt(L().tMax)} mm).`, true);
        L().tMin = v; changed();
      } }),
      fields.check({ id: 'chk-lock', label: 'Mantener proporción', get: () => L().lock, set: v => { L().lock = v; changed(); } })
    ];
    const detail = () => [
      bound('num-border', 'Marco perimetral (mm)', 'litho', 'border', 0, 8, 0.5, 'va dentro de las guías'),
      el('p', { class: 'lead' }, 'Resolución de la malla'),
      fields.segmented({ id: 'seg-res', label: 'Resolución', options: [[120, 'Baja'], [180, 'Media'], [280, 'Alta']], get: () => L().resolution, set: v => { L().resolution = v; changed(); } }),
      el('p', { class: 'lead' }, 'Posición al imprimir la lámina'),
      fields.segmented({ id: 'seg-print', label: 'Posición al imprimir', options: [['vertical', 'De pie'], ['flat', 'Acostada']], get: () => L().print, set: v => { L().print = v; changed(); } }),
      el('p', { class: 'lead' }, 'Tus pruebas: 1,5 mm acostada y 2,5 mm de pie te gustaron; 2,0 mm de pie, no. Todavía no hay un espesor óptimo.')
    ];
    if (mobile()) return [...essentials(), more('litho', 'Ajustes avanzados', ...secondary(), ...detail())];
    return [tabs([['main', 'Espesor y tamaño'], ['detail', 'Detalle']], tab, t => { ui.tab[2] = t; renderPanel(); }), ...(tab === 'main' ? [...essentials(), more('litho', 'Más ajustes', ...secondary())] : detail())];
  },

  3: () => {
    const tab = ui.tab[3] ?? 'box';
    const B = () => design.box;
    const note = el('p', { class: 'lead', id: 'guide-note' });
    fields.track(() => {
      note.textContent = model ? `Holgura ${fmt(B().clearance)} mm por lado (${fmt(2 * B().clearance)} en total). Ranura de ${fmt(model.info.slot.width)} × ${fmt(model.info.slot.thickness)} mm para una lámina de ${fmt(design.litho.width)} × ${fmt(design.litho.tMax)} mm.` : '';
    });
    const depthNote = el('p', { class: 'lead', id: 'depth-note' });
    fields.track(() => { depthNote.textContent = model ? `Profundidad usada: ${fmt(model.info.depth)} mm (mínima ${fmt(model.info.minDepth)}). 0 = automática.` : ''; });
    const boxMain = () => [bound('num-depth', 'Profundidad (mm)', 'box', 'depth', 0, 140, 1), depthNote];
    const boxExtra = () => [
      bound('num-wall', 'Paredes y piso (mm)', 'box', 'wall', 1.6, 5, 0.2),
      fields.check({ id: 'chk-tab', label: 'Lengüeta para sacar la lámina', get: () => B().tab, set: v => { B().tab = v; changed(); } }),
      bound('num-grip', 'Alto de la lengüeta (mm)', 'box', 'grip', 3, 12, 0.5)];
    const lidAbout = () => el('p', { class: 'lead' }, 'Carcasa de una sola pieza y tapa deslizante, sin tornillos. Un diente en una lengüeta flexible la retiene: levántala con la uña para abrir.');
    const lidSide = () => [
      el('p', { class: 'lead' }, 'La tapa sale hacia'),
      fields.segmented({ id: 'seg-open', label: 'Dirección de apertura', options: [['left', 'La izquierda'], ['right', 'La derecha']], get: () => B().openTo, set: v => { B().openTo = v; changed(); } })];
    const lidExtra = () => [
      bound('num-lidGap', 'Holgura de la tapa (mm)', 'box', 'lidGap', 0.1, 0.45, 0.05, 'por lado'),
      el('p', { class: 'lead' }, 'Hacia atrás no es posible: el faldón frontal de la tapa chocaría con la lámina.')];
    const clearance = () => bound('num-clearance', mobile() ? 'Ajuste de la lámina (mm)' : 'Holgura por lado (mm)', 'box', 'clearance', 0.1, 0.8, 0.05, mobile() ? 'holgura por lado' : undefined);
    const guideExtra = () => [
      bound('num-engage', 'Ancho de la guía (mm)', 'box', 'engage', 1.2, 6, 0.2, 'medido desde la pared'),
      bound('num-railT', 'Grosor del nervio (mm)', 'box', 'railT', 1.2, 5, 0.2),
      bound('num-lip', 'Posición: frente (mm)', 'box', 'lip', 1.2, 6, 0.2, 'distancia desde la cara frontal')];
    const resetBox = () => el('button', { type: 'button', class: 'link', id: 'btn-reset-box', onclick: () => { design.box = { ...BOX_DEFAULTS }; changed({ rebuild: true }); } }, 'Restablecer medidas de la caja (conserva huecos)');
    if (mobile()) return [issuesList(), ...colourPanel(), ...lidSide(), clearance(),
      more('box', 'Ajustes avanzados', sub('Caja'), ...boxMain(), ...boxExtra(), sub('Guías'), note, ...guideExtra(), sub('Tapa'), lidAbout(), ...lidExtra(), resetBox())];
    const body = tab === 'box' ? [...boxMain(), more('box', 'Paredes y lengüeta', ...boxExtra())]
      : tab === 'color' ? colourPanel()
        : tab === 'lid' ? [lidAbout(), ...lidSide(), more('lid', 'Holgura y detalles', ...lidExtra())]
          : [note, clearance(), more('guides', 'Medidas de la guía', ...guideExtra())];
    return [tabs([['box', 'Caja'], ['guides', 'Guías'], ['lid', 'Tapa'], ['color', 'Color']], tab, t => { ui.tab[3] = t; renderPanel(); }), issuesList(), ...body,
      tab === 'color' ? null : resetBox()].filter(Boolean);
  },

  4: () => {
    const current = () => design.holes.find(h => h.id === selected);
    const history = el('div', { class: 'row' },
      el('button', { type: 'button', class: 'tool', id: 'btn-undo', onclick: () => travel(past, future) }, 'Deshacer'),
      el('button', { type: 'button', class: 'tool', id: 'btn-redo', onclick: () => travel(future, past) }, 'Rehacer'));
    const faces = fields.segmented({ id: 'seg-face', label: 'Cara de la caja', options: Object.entries(FACE_NAMES), get: () => face, set: v => { face = v; selected = null; ui.view4 = 'plan'; renderPanel(); refreshVisual(); } });
    const add = el('div', { class: 'grid', id: 'add-holes' }, ...Object.entries(SHAPE_NAMES).map(([shape, name]) =>
      el('button', { type: 'button', class: 'tool', 'data-shape': shape, onclick: () => addHole(shape) }, `+ ${name}`)));
    const list = el('div', { class: 'seg', id: 'hole-list' }, ...design.holes.map((h, i) =>
      el('button', { type: 'button', class: 'tool', 'data-id': h.id, 'aria-pressed': String(h.id === selected), onclick: () => selectHole(h.id) }, `${i + 1} ${SHAPE_NAMES[h.shape]}`)));
    const h = current();
    const empty = () => el('p', { class: 'lead' }, 'Sin huecos todavía. Añade uno y arrástralo sobre el plano.');
    const out = mobile() ? [] : [history, el('p', { class: 'lead' }, 'Cara'), faces, design.holes.length ? more('add', 'Añadir otro hueco', add) : add, design.holes.length ? list : empty()];
    if (mobile() && !h) return [el('p', { class: 'lead' }, 'Elige la cara'), faces, issuesList(), design.holes.length ? list : empty(),
      more('add', design.holes.length ? 'Añadir otro hueco' : 'Añadir un hueco', add), more('holemore', 'Deshacer y rehacer', history)];
    if (h) {
      const set = patch => { replaceHole(resizeHole(current(), patch)); changed(); };
      const size = () => model.info.faces[current().face];
      const num = (id, label, get, key, min, max, step_ = 0.5, hint) => fields.number({ id, label, hint, min, max, step: step_, get, set: v => set({ [key]: v }) });
      const select = (id, label, options, value, onchange) => {
        const s = el('select', { id }, ...options.map(([v, t]) => el('option', { value: v, selected: v === value }, t)));
        s.addEventListener('change', () => onchange(s.value));
        return el('div', { class: 'field' }, el('label', { for: id }, label), s);
      };
      const shape = select('sel-shape', 'Forma', Object.entries(SHAPE_NAMES), h.shape, shape => { replaceHole(convertHole(current(), shape)); changed({ rebuild: true }); });
      const move = select('sel-face', 'Mover a la cara', Object.entries(FACE_NAMES), h.face, moveToFace);
      const provisional = PROVISIONAL_SHAPES.includes(h.shape) ? el('p', { class: 'lead' }, 'Medidas provisionales: mide la pieza real antes de imprimir.') : null;
      const dims = [], position = [];
      if (model) {
        if (h.shape === 'circle') dims.push(num('num-d', 'Diámetro (mm)', () => current().d, 'd', 1, 120));
        else if (h.shape === 'square') dims.push(num('num-w', 'Lado (mm)', () => current().w, 'w', 1, 120));
        else dims.push(num('num-w', 'Ancho (mm)', () => current().w, 'w', 1, 120), num('num-h', 'Alto (mm)', () => current().h, 'h', 1, 120));
        if (hasRadius(h.shape)) dims.push(num('num-r', 'Radio de esquina (mm)', () => current().r, 'r', 0, 60));
        position.push(
          fields.number({ id: 'num-x', label: 'Desde el borde izquierdo', hint: 'al centro, mm', min: 0, max: 400, step: 0.5, get: () => +(current().x + size().w / 2).toFixed(2), set: v => set({ x: v - size().w / 2 }) }),
          fields.number({ id: 'num-y', label: 'Desde el borde inferior', hint: 'al centro, mm', min: 0, max: 400, step: 0.5, get: () => +(current().y + size().h / 2).toFixed(2), set: v => set({ y: v - size().h / 2 }) }),
          num('num-clear', 'Holgura por lado (mm)', () => current().clearance, 'clearance', 0, 1.5, 0.05),
          h.shape === 'circle' ? null : num('num-rot', 'Giro (grados)', () => current().rot, 'rot', 0, 345, 15));
      }
      const actions = el('div', { class: 'row' },
        el('button', { type: 'button', class: 'btn ghost', id: 'btn-duplicate', onclick: duplicateHole }, 'Duplicar'),
        el('button', { type: 'button', class: 'btn ghost', id: 'btn-delete', onclick: deleteHole }, 'Eliminar'));
      if (mobile()) return [
        el('div', { class: 'editing' },
          el('p', {}, `Hueco ${design.holes.indexOf(h) + 1} · ${SHAPE_NAMES[h.shape]}`, el('small', {}, `Cara ${FACE_NAMES[h.face].toLowerCase()}`)),
          el('button', { type: 'button', class: 'btn primary', id: 'btn-hole-done', onclick: () => { selected = null; renderPanel(); refreshVisual(); } }, 'Listo')),
        issuesList(), el('div', { class: 'pair' }, ...dims), provisional,
        more('hole', 'Forma y posición', shape, move, ...position),
        more('holemore', 'Más acciones', actions, history)].filter(Boolean);
      out.push(more('hole', 'Forma, medidas y posición', ...[shape, move, provisional, ...dims, ...position].filter(Boolean)), actions);
    }
    out.push(issuesList());
    return out.filter(Boolean);
  },

  5: () => {
    const tab = ui.tab[5] ?? 'strip';
    const B = () => design.box;
    let body;
    const part = (id, label, obj, key, fallback, min, max, step_ = 0.5, hint) => fields.number({ id, label, hint, min, max, step: step_, get: () => design[obj][key] ?? fallback, set: v => { design[obj][key] = v; changed(); } });
    if (tab === 'usb') {
      const usbField = (key, label, min, max, step_, hint) => part(`num-usb-${key}`, label, 'usb', key, USBC_DEFAULTS[key], min, max, step_, hint);
      body = [
        el('p', { class: 'lead' }, 'Módulo USB-C sin comprar: mide el tuyo y escribe aquí. El alojamiento aparece al añadir un hueco USB-C.'),
        usbField('pcbW', 'Ancho de la placa (mm)', 8, 30, 0.5), usbField('pcbL', 'Largo de la placa (mm)', 8, 40, 0.5), usbField('overhang', 'Conector que sobresale (mm)', 0, 5, 0.1, 'por delante de la placa'),
        more('usb', 'Más medidas del módulo', usbField('pcbT', 'Grosor de la placa (mm)', 0.6, 3, 0.1),
        usbField('shellW', 'Ancho del conector (mm)', 6, 14, 0.1), usbField('shellH', 'Alto del conector (mm)', 2, 6, 0.1), usbField('shellLen', 'Largo del conector (mm)', 4, 12, 0.2),
        usbField('solderZone', 'Zona de soldadura (mm)', 0, 10, 0.5, 'al fondo de la placa'),
        usbField('clearance', 'Holgura del módulo (mm)', 0, 0.8, 0.05, 'por lado'))
      ];
    } else if (tab === 'switch') {
      const swField = (key, label, max, hint) => part(`num-sw-${key}`, label, 'sw', key, SWITCH_DEFAULTS[key], 0, max, 0.5, hint);
      body = [
        el('p', { class: 'lead' }, 'La abertura se edita en el paso Huecos. Aquí va lo que queda por dentro.'),
        swField('w', 'Ancho del cuerpo (mm)', 40), swField('h', 'Alto del cuerpo (mm)', 40),
        swField('d', 'Profundidad del cuerpo (mm)', 60, '0 = sin medir'),
        swField('panelT', 'Grosor de panel (mm)', 3, 'donde encaja; 0 = toda la pared')
      ];
    } else if (tab === 'strip') {
      body = [
        el('p', { class: 'lead' }, 'Tira blanca de 5 V, aún sin comprar: estas medidas son provisionales.'),
        fields.segmented({ id: 'seg-strip', label: 'Tipo de tira', options: [['cob', 'COB'], ['smd', 'SMD']], get: () => design.light.type, set: v => { design.light.type = v; B().stripW = v === 'cob' ? 8 : 10; changed(); } }),
        bound('num-rows', 'Número de filas', 'box', 'rows', 1, 8, 1),
        bound('num-mixing', 'LED a litofanía (mm)', 'box', 'mixing', 8, 80, 1, 'mueve el soporte LED'),
        more('strip', 'Más medidas y difusor',
        bound('num-stripW', 'Ancho de la tira (mm)', 'box', 'stripW', 4, 20, 0.5),
        bound('num-stripT', 'Grosor de la tira (mm)', 'box', 'stripT', 0.8, 6, 0.1),
        bound('num-rowGap', 'Separación entre filas (mm)', 'box', 'rowGap', 0, 80, 1, '0 = repartidas'),
        bound('num-rowLen', 'Longitud por fila (mm)', 'box', 'rowLen', 0, 200, 1, '0 = todo el ancho'),
        bound('num-cable', 'Espacio para cables (mm)', 'box', 'cableSpace', 8, 60, 1, 'detrás del soporte'),
        fields.check({ id: 'chk-diffuser', label: 'Añadir difusor desmontable', get: () => B().diffuser, set: v => { B().diffuser = v; changed(); } }))
      ];
    } else {
      const table = el('table', { id: 'power' });
      fields.track(() => {
        const len = model?.info.stripLength ?? 0, p = power({ wattsPerM: design.light.wattsPerM, lengthMm: len });
        const rows = [['Longitud instalada', `${fmt(len)} mm`], ['Potencia total', p.watts === null ? 'Pendiente' : `${fmt(p.watts)} W`], ['Corriente (I = P / V, 5 V)', p.amps === null ? 'Pendiente' : `${fmt(p.amps)} A`], ['Fuente USB mínima', p.supplyAmps === null ? 'Pendiente' : `5 V · ${fmt(p.supplyAmps)} A`]];
        table.replaceChildren(...rows.map(([a, b]) => el('tr', {}, el('th', {}, a), el('td', {}, b))));
      });
      const wiring = () => [
        el('p', { class: 'schema' }, 'USB-C 5 V → interruptor → tira LED'),
        el('ul', { class: 'checks' }, ...[
          'Módulo USB-C hembra de entrada 5 V con Rd de 5,1 kΩ en CC1 y en CC2.',
          'Interruptor en el cable positivo (+); negativo directo a la tira.',
          'Aísla las uniones y sujeta los cables. Sin tensión de red dentro de la caja.',
          'Al comprar, mide: ancho, grosor, paso de corte y W/m de la tira; placa, conector y enchufe del USB-C; cuerpo y abertura del interruptor.'
        ].map(t => el('li', { class: 'wait' }, t)))];
      const wpm = el('input', { id: 'num-wpm', class: 'text', type: 'number', min: 0, step: 'any', inputmode: 'decimal', placeholder: 'sin dato', value: design.light.wattsPerM });
      wpm.addEventListener('input', () => { design.light.wattsPerM = wpm.value; changed({ history: false }); });
      body = [
        el('div', { class: 'field' }, el('label', { for: 'num-wpm' }, 'Potencia de la tira (W/m)', el('small', {}, 'lee la etiqueta al comprarla')), wpm),
        table,
        ...(mobile() ? [more('wiring', 'Cómo se conecta', ...wiring())] : wiring()),
        el('p', { class: 'lead' }, 'Sistema eléctrico y térmico: sin validar.')
      ];
    }
    return [tabs([['strip', 'Tira LED'], ['usb', 'USB-C'], ['switch', 'Interruptor'], ['power', 'Energía']], tab, t => { ui.tab[5] = t; renderPanel(); }), issuesList(), ...body];
  },

  6: () => {
    const tab = ui.tab[6] ?? 'files';
    const head = tabs([['files', 'Descargar'], ['parts', 'Piezas'], ['costs', 'Costos']], tab, t => { ui.tab[6] = t; renderPanel(); });
    const parts = () => {
      const names = model ? [...Object.keys(model.parts).filter(n => n !== 'key'), 'plate', ...['strips', 'usb', 'keyPlaced', 'switch'].filter(n => model.refs[n])] : [];
      const label = { ...PART_NAMES, plate: 'Lámina', strips: 'Tira LED (referencia)', usb: 'Módulo USB-C (referencia)', keyPlaced: PART_NAMES.key, switch: 'Interruptor (referencia)' };
      return [el('p', { class: 'lead' }, 'Muestra u oculta piezas en el visor. Toca una pieza para identificarla.'),
        ...names.map(n => fields.check({ id: `vis-${n}`, label: label[n], get: () => !ui.hidden.has(n), set: v => { v ? ui.hidden.delete(n) : ui.hidden.add(n); showScene(); } }))];
    };
    if (!mobile() && tab === 'parts') return [head, ...parts()];
    if (!mobile() && tab === 'costs') return [head, ...costTable()];
    const checks = el('ul', { class: 'checks', id: 'checks' });
    fields.track(() => {
      const item = (text, state = '') => el('li', { class: state }, text);
      if (!ready() || !photo) return checks.replaceChildren(item(modelError || 'Construyendo las piezas…', 'wait'));
      const report = piece ? piece.report : buildPiece().report;
      const solid = Object.values(model.parts).every(p => isPrintable(analyzeMesh(p.mesh)));
      checks.replaceChildren(
        item(isPrintable(report) && solid ? 'Todas las mallas están cerradas' : 'Hay mallas que no se pueden imprimir', isPrintable(report) && solid ? '' : 'bad'),
        item(model.info.travel.maxCollision <= 0.5 ? 'La lámina entra y sale sin chocar' : 'La lámina choca en la guía', model.info.travel.maxCollision <= 0.5 ? '' : 'bad'),
        item(model.info.lid.heldOpen && model.info.lid.heldUp && model.info.lid.heldFront ? 'La tapa solo sale de lado y no se cae al invertirla' : 'La tapa no queda retenida', model.info.lid.heldOpen && model.info.lid.heldUp && model.info.lid.heldFront ? '' : 'bad'),
        item(errors().length ? `${errors().length} conflicto(s) por corregir` : 'Sin conflictos', errors().length ? 'bad' : ''),
        item('Impresión, encaje, luz y electricidad: pendientes de prueba física', 'wait'));
    });
    const button = (id, text, run, kind = 'ghost') => el('button', { type: 'button', class: `btn ${kind} wide`, id, onclick: run }, text);
    const blocked = errors().length > 0;
    // Orden comercial: fabricar, descargar y, al final, volver a editar o empezar de nuevo
    const extra = [
      quotePreview(), checks, blocked ? null : issuesList(),
      button('btn-litho', 'Litofanía sola (ZIP)', () => exportKit('litho')),
      button('btn-samples', 'Muestras de encaje (ZIP)', () => exportKit('samples')),
      el('p', { class: 'lead' }, 'Imprime primero las muestras: guía de la lámina, tramo de tapa, retén y huecos.')
    ].filter(Boolean);
    return [mobile() ? null : head, blocked ? issuesList() : null,
      quoteBlock(),
      button('btn-lamp', ui.product === 'lamp' ? 'Descargar ZIP (3MF)' : 'Descargar litofanía (3MF)', () => exportKit(ui.product), 'secondary'),
      el('div', { class: 'minor' },
        el('button', { type: 'button', class: 'link', id: 'btn-new', onclick: () => $('dlg-new').showModal() }, 'Crear una nueva'),
        el('button', { type: 'button', class: 'link', id: 'btn-edit', onclick: () => goTo(2) }, 'Volver a editar')),
      mobile() ? more('extra', 'Más opciones', ...extra, sub('Piezas a la vista'), ...parts(), sub('Costos'), ...costTable())
        : more('extra', 'Mensaje, avisos y más descargas', ...extra)].filter(Boolean);
  }
};

const quoteText = () => {
  const L = design.litho;
  return quoteMessage({ product: ui.product, width: L.width, height: L.height, tMax: L.tMax, colors: design.colors });
};

// Impresora 3D: pórtico, boquilla y la pieza que crece
function printerIcon() {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' })) svg.setAttribute(k, v);
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', 'M4 21V3h16v18M4 8h16M10 8v3l2 2 2-2V8M8 17h8M7 21h10v-4');
  svg.append(path);
  return svg;
}

// Pedido de fabricación: prepara el enlace de WhatsApp. No envía nada ni adjunta la foto.
function quoteBlock() {
  const which = fields.segmented({ id: 'seg-product', label: 'Qué quieres cotizar', options: [['lamp', 'Lámpara'], ['litho', 'Solo litofanía']], get: () => ui.product, set: v => { ui.product = v; fields.refresh(); const download = $("btn-lamp"); if (download) download.textContent = v === "lamp" ? "Descargar ZIP (3MF)" : "Descargar litofanía (3MF)"; } });
  const summary = el('p', { class: 'summary', id: 'summary' });
  const link = el('a', { class: 'btn cta', id: 'btn-quote', target: '_blank', rel: 'noopener noreferrer', 'aria-describedby': 'quote-help' }, printerIcon(), el('span', {}, 'Te lo imprimimos'));
  const missing = el('p', { class: 'lead', id: 'quote-missing' }, 'Falta configurar el número comercial de WhatsApp (js/config/brand.js).');
  fields.track(() => {
    const L = design.litho, url = whatsappUrl(BRAND.whatsapp, quoteText());
    summary.textContent = `${fmt(L.width)} × ${fmt(L.height)} mm · máx. ${fmt(L.tMax)} mm · ${ui.product === 'lamp' ? `carcasa ${colorName(design.colors.body)}` : 'litofanía plana'}`;
    missing.hidden = !!url;
    link.hidden = !url;
    if (url) link.href = url;
  });
  return el('section', { class: 'final', 'aria-label': 'Fabricación con DiegoDebian' }, summary, which, link,
    el('p', { class: 'help', id: 'quote-help' }, 'Solicita tu litofanía personalizada por WhatsApp.'), missing);
}

function quotePreview() {
  const preview = el('pre', { id: 'quote-text' });
  fields.track(() => { preview.textContent = quoteText(); });
  // En móvil ya está dentro de «Más opciones»: sin plegables anidados
  if (mobile()) return el('div', { class: 'group' }, sub('Mensaje de WhatsApp'),
    el('p', { class: 'lead' }, 'Se abre WhatsApp con el mensaje listo; tú decides si lo envías. La foto no se adjunta.'), preview);
  const details = el('details', { class: 'more', 'data-more': 'quote', open: !!ui.open.quote },
    el('summary', {}, 'Ver el mensaje'),
    el('p', { class: 'lead' }, 'Se abre WhatsApp con el mensaje listo; tú decides si lo envías. La foto no se adjunta.'), preview);
  details.addEventListener('toggle', () => { ui.open.quote = details.open; });
  return details;
}

function costTable() {
  const rows = [
    ['price', 'Filamento (COP/kg)'], ['grams', 'Filamento (g)'], ['hours', 'Impresión (h)'], ['machine', 'Máquina (COP/h)'],
    ['watts', 'Impresora (W)'], ['kwh', 'Electricidad (COP/kWh)'], ['led', 'Tira LED (COP)'], ['usb', 'Módulo USB-C (COP)'],
    ['switch', 'Interruptor (COP)'], ['labourH', 'Mano de obra (h)'], ['labour', 'Mano de obra (COP/h)'], ['packing', 'Embalaje (COP)']
  ];
  const volume = model ? Object.values(model.parts).reduce((s, p) => s + p.volume, 0) + (piece ? piece.report.volume : 0) : 0;
  const estimate = Math.round(volume * 1.24 / 1000);
  const total = el('p', { class: 'schema', id: 'cost-total' });
  const num = k => (ui.costs[k] === undefined || ui.costs[k] === '' ? null : +ui.costs[k]);
  const update = () => {
    const grams = num('grams') ?? estimate, v = Object.fromEntries(rows.map(([k]) => [k, num(k)]));
    const lines = [
      [v.price, v.price * grams / 1000], [v.hours && v.machine, v.hours * v.machine], [v.hours && v.watts && v.kwh, v.hours * v.watts / 1000 * v.kwh],
      [v.led, v.led], [v.usb, v.usb], [v.switch, v.switch], [v.labourH && v.labour, v.labourH * v.labour], [v.packing, v.packing]
    ];
    const missing = lines.filter(([have]) => have === null).length;
    const sum = lines.reduce((s, [have, value]) => s + (have === null ? 0 : value), 0);
    total.textContent = `${missing ? `Parcial (faltan ${missing} conceptos)` : 'Total'}: ${Math.round(sum).toLocaleString('es-CO')} COP`;
  };
  const table = el('table', {}, ...rows.map(([key, label]) => {
    const input = el('input', { class: 'text', id: `cost-${key}`, type: 'number', min: 0, step: 'any', inputmode: 'decimal', value: ui.costs[key] ?? '', placeholder: key === 'grams' ? `${estimate} est.` : 'sin dato', 'aria-label': label });
    input.addEventListener('input', () => { ui.costs[key] = input.value; update(); });
    return el('tr', {}, el('th', {}, label), el('td', {}, input));
  }));
  update();
  return [el('p', { class: 'lead' }, `Lámpara completa en COP. Los gramos propuestos (${estimate} g) son una ESTIMACIÓN por volumen macizo; usa el dato del laminador cuando lo tengas.`), total, table];
}

function renderPanel() {
  const panel = $('panel'), scroll = panel.scrollTop, key = `${step}-${ui.tab[step]}`;
  fields.reset();
  const titles = ['Sube tu fotografía', 'Configura la litofanía', 'Carcasa integral y tapa', 'Crea y edita huecos', 'Iluminación y alimentación', 'Revisa y descarga'];
  panel.replaceChildren(el('h1', { id: 'title', tabindex: '-1' }, titles[step - 1]), ...PANELS[step]());
  panel.scrollTop = panel.dataset.key === key ? scroll : 0;
  panel.dataset.key = key;
  syncHistory();
}

/* ---------- Huecos ---------- */
const replaceHole = next => { design.holes = design.holes.map(h => (h.id === next.id ? next : h)); };
function selectHole(id) {
  const h = design.holes.find(x => x.id === id);
  selected = h ? id : null;
  if (h) face = h.face;
  if (step === 4) { renderPanel(); refreshVisual(); }
}
// Busca un sitio libre en la cara; si no lo hay, el centro (y se muestra el conflicto)
function freeSpot(hole) {
  const f = model.info.faces[hole.face], others = design.holes.filter(h => h.face === hole.face && h.id !== hole.id);
  const offsets = size => [0, ...Array.from({ length: 12 }, (_, i) => (i + 1) * 6).flatMap(d => [-d, d])].filter(d => Math.abs(d) < size / 2);
  for (const y of offsets(f.h)) {
    for (const x of offsets(f.w)) {
      const candidate = { ...hole, x, y };
      if (!faceConflicts(f, [...others, candidate]).some(c => c.level === 'error' && c.id === hole.id) && !faceConflicts(f, [candidate, ...others]).some(c => c.id === hole.id)) return candidate;
    }
  }
  return { ...hole, x: 0, y: 0 };
}
function addHole(shape) {
  if (!model) return say('Espera un momento: la caja se está calculando.');
  const hole = freeSpot(createHole(shape, face));
  design.holes = [...design.holes, hole];
  selected = hole.id; ui.view4 = 'plan';
  changed({ rebuild: true });
}
function duplicateHole() {
  const source = design.holes.find(h => h.id === selected);
  const copy = freeSpot({ ...source, id: createHole(source.shape, source.face).id });
  design.holes = [...design.holes, copy];
  selected = copy.id;
  changed({ rebuild: true });
}
function deleteHole() {
  design.holes = design.holes.filter(h => h.id !== selected);
  selected = null;
  changed({ rebuild: true });
}
function moveToFace(name) {
  const hole = design.holes.find(h => h.id === selected), f = model.info.faces[name];
  const clamp = (v, size) => Math.max(-size / 2 + 6, Math.min(size / 2 - 6, v));
  let next = { ...hole, face: name, x: clamp(hole.x, f.w), y: clamp(hole.y, f.h) };
  const trial = [...design.holes.filter(h => h.face === name), next];
  if (faceConflicts(f, trial).some(c => c.level === 'error')) next = { ...freeSpot(next) };
  replaceHole(next);
  face = name;
  changed({ rebuild: true });
}

/* ---------- Exportar ---------- */
async function exportKit(kind) {
  if (busy || !photo) return;
  if (kind === 'lamp' && (!ready() || errors().length)) return say(errors()[0]?.text ?? 'La caja todavía se está calculando.', true);
  busy = true; syncNav();
  say('Preparando el archivo…');
  await new Promise(r => setTimeout(r, 30));
  try {
    const p = buildPiece(), print = design.litho.print;
    const out = kind === 'lamp' ? await buildLampKit({ geometry: p.geometry, litho: p.litho, box: design.box, holes: design.holes, usb: design.usb, sw: design.sw, mu: MU, print, light: design.light, colors: design.colors })
      : kind === 'samples' ? await buildSamplesKit({ litho: p.litho, box: design.box, holes: design.holes, usb: design.usb })
        : await buildProductZip({ geometry: p.geometry, litho: p.litho, mu: MU, orientation: print === 'flat' ? 'flat' : 'vertical' });
    downloadBytes(out.zip, out.zipName, 'application/zip');
    say(`Descargado ${out.zipName}`);
  } catch (error) {
    say('No se pudo crear el archivo. Revisa las medidas o recarga la página.', true);
  }
  setTimeout(() => { busy = false; syncNav(); }, 1500);
}

/* ---------- Nueva litofanía ---------- */
// Descarta el diseño y la foto de esta sesión sin recargar la página
function newDesign() {
  loadToken++; modelSeq++; sceneSeq++; photoId++; // anula cargas y cálculos en curso
  clearTimeout(modelTimer);
  stopAnimation();
  for (const canvas of [photo, $('photo')]) if (canvas) { canvas.width = 0; canvas.height = 0; }
  $('photo').classList.remove('movable');
  viewer?.clear();
  $('chip').textContent = '';
  $('face').replaceChildren();
  $('inp-photo').value = '';
  piece?.geometry.dispose();
  photo = piece = plateView = model = drag = null;
  modelKey = ''; modelError = '';
  design = defaults();
  image = freshImage();
  try { localStorage.removeItem(STORE); } catch { /* sin almacenamiento */ }
  last = snapshot(); past = []; future = [];
  selected = null; face = 'back';
  Object.assign(ui, freshUi());
  delete ui.costs.grams; delete ui.costs.hours; // eran de la pieza anterior
  reached = 1; epoch++;
  history.replaceState({ step: 1, epoch }, '');
  show(1);
  $('btn-pick').focus({ preventScroll: true });
}

/* ---------- Navegación ---------- */
function syncNav() {
  $('btn-back').disabled = step === 1;
  const next = $('btn-next');
  next.textContent = step === 1 ? 'Generar litofanía' : 'Siguiente';
  next.disabled = !photo || step === 6; // en el último paso las acciones están en el panel
  if ($('btn-lamp')) $('btn-lamp').disabled = busy || !ready() || errors().length > 0;
  for (const id of ['btn-litho', 'btn-samples', 'btn-new']) if ($(id)) $(id).disabled = busy; // se ve que hay un archivo en curso
  const count = errors().length;
  $('where').textContent = count && step > 2 ? `${count} conflicto(s)` : `Paso ${step} de 6`;
  $('where').classList.toggle('alert', !!count && step > 2);
  $('step-count').textContent = `Paso ${step} de 6`;
  $('step-name').textContent = STEPS[step - 1];
  $('progress').style.setProperty('width', `${step / 6 * 100}%`);
  document.querySelectorAll('[data-goto]').forEach(b => {
    const n = +b.dataset.goto;
    b.disabled = !photo || n > reached || n === step;
    b.classList.toggle('done', n < step);
    if (n === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
  });
}
function show(n, focus = false) {
  step = n; reached = Math.max(reached, n);
  document.documentElement.dataset.step = n;
  say('');
  stopAnimation();
  setMenu(false);
  document.documentElement.removeAttribute('data-big');
  if (n !== 3 && n !== 6) { ui.extract = 0; ui.lid = 0; ui.view = 'home'; }
  barKey = '';
  renderPanel();
  refreshVisual();
  requestModel();
  syncNav();
  if (focus) $('title').focus({ preventScroll: true });
}
// Lista de pasos a demanda (móvil)
function setMenu(open) {
  document.documentElement.toggleAttribute('data-menu', open);
  $('btn-steps').setAttribute('aria-expanded', String(open));
}
// La pantalla de carga usa palabras más directas en el teléfono
function dropCopy() {
  $('btn-pick').textContent = mobile() ? 'Seleccionar foto' : 'Elegir fotografía';
  $('drop-formats').hidden = !mobile();
}
function goTo(n) {
  history.pushState({ step: n, epoch }, '');
  show(n, true);
}

$('steps').append(...STEPS.map((name, i) => el('li', {}, el('button', { type: 'button', 'data-goto': i + 1, onclick: () => goTo(i + 1) }, el('b', {}, String(i + 1)), el('span', {}, name)))));
history.replaceState({ step: 1, epoch }, '');
window.addEventListener('popstate', e => show(photo && e.state?.epoch === epoch ? e.state.step : 1, true));
$('btn-next').addEventListener('click', () => goTo(step + 1));
$('btn-back').addEventListener('click', () => goTo(step - 1));
$('btn-pick').addEventListener('click', () => $('inp-photo').click());
$('inp-photo').addEventListener('change', e => { loadFile(e.target.files[0]); e.target.value = ''; });
$('btn-demo').addEventListener('click', () => {
  const holder = { rawCanvas: createCanvas(), process() {} };
  initDemoPhoto(holder);
  loadToken++;
  photoReady(holder.rawCanvas, 'Imagen de ejemplo cargada.');
});
$('btn-new-cancel').addEventListener('click', () => $('dlg-new').close());
$('btn-new-ok').addEventListener('click', () => { $('dlg-new').close(); newDesign(); });
const visual = $('visual');
window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('drop', e => e.preventDefault());
visual.addEventListener('dragover', () => { if (step === 1) visual.classList.add('over'); });
visual.addEventListener('dragleave', () => visual.classList.remove('over'));
visual.addEventListener('drop', e => { visual.classList.remove('over'); if (step === 1) loadFile(e.dataTransfer.files[0]); });

let drag = null;
$('photo').addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; $('photo').setPointerCapture(e.pointerId); });
$('photo').addEventListener('pointermove', e => {
  if (!drag || step !== 1) return;
  const canvas = $('photo'), box = canvas.getBoundingClientRect();
  const shown = Math.min(box.width / canvas.width, box.height / canvas.height) * canvas.width;
  const { sw } = computeCrop({ rawW: photo.width, rawH: photo.height, aspect: design.litho.width / design.litho.height, zoom: image.zoom });
  const perPixel = sw / shown;
  reframe({ cropX: image.cropX - (e.clientX - drag.x) * perPixel / (photo.width * 0.4) * 100, cropY: image.cropY - (e.clientY - drag.y) * perPixel / (photo.height * 0.4) * 100 });
  drag = { x: e.clientX, y: e.clientY };
});
for (const type of ['pointerup', 'pointercancel']) $('photo').addEventListener(type, () => { drag = null; });

faceEditor = createFaceEditor({
  svg: $('face'),
  getFace: () => model?.info.faces[face],
  getHoles: () => design.holes.filter(h => h.face === face),
  getSelected: () => design.holes.find(h => h.id === selected && h.face === face),
  select: id => { if (id !== selected) { selected = id; renderPanel(); } },
  change: next => {
    replaceHole(next);
    fields.refresh();
    faceEditor.render(new Set(liveConflicts().filter(c => c.level === 'error').map(c => c.id)));
  },
  commit: () => changed()
});

$('btn-steps').addEventListener('click', () => setMenu(!document.documentElement.hasAttribute('data-menu')));
window.addEventListener('keydown', e => { if (e.key === 'Escape' && document.documentElement.hasAttribute('data-menu')) { setMenu(false); $('btn-steps').focus(); } });
document.addEventListener('pointerdown', e => { if (!e.target.closest('.top')) setMenu(false); });
dropCopy();
if (!THREE) say('No se pudo cargar la librería 3D. Revisa la conexión y recarga la página.', true);
window.addEventListener('keydown', e => {
  if (step !== 4 || !(e.ctrlKey || e.metaKey) || e.target.matches('input')) return;
  if (e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? travel(future, past) : travel(past, future); }
  if (e.key.toLowerCase() === 'y') { e.preventDefault(); travel(future, past); }
});
show(1);
