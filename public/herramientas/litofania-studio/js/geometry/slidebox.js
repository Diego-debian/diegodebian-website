// Carcasa integral con lámina y tapa deslizantes, sin tornillos. Paramétrica, en mm, sin DOM.
// Ejes montada: X ancho; Y profundidad desde el frente (0) hacia atrás; Z alto, 0 en el piso donde apoya la lámina.
// La lámina entra por arriba, con el relieve hacia el frente (-Y) y la cara lisa hacia los LED (+Y).
import { withKernel } from './kernel.js';
import { cradleSpec } from './usbc-cradle.js';
import { faceConflicts, outline, holeLabel, PROVISIONAL_SHAPES } from './holes.js';

export const BOX_DEFAULTS = {
  clearance: 0.3,   // holgura de la guía POR LADO (ancho y espesor)
  engage: 2.4,      // ancho de la guía: cuánto entra desde la pared
  railT: 2.0,       // grosor del nervio trasero de la guía
  lip: 2.0,         // frente; fija la posición de las guías
  wall: 2.4,        // paredes, piso
  lidGap: 0.25,     // holgura de la tapa deslizante, por lado
  openTo: 'right',  // lado hacia el que sale la tapa: 'left' | 'right'
  depth: 0,         // 0 = automática
  mixing: 30,       // cara lisa -> LED
  cableSpace: 18,   // detrás del soporte LED
  trayT: 2.0,
  fit: 0.25,        // holgura de soporte LED y difusor, por lado
  tab: true,        // lengüeta de agarre en la lámina
  grip: 6,
  // Tira LED de 5 V: PROVISIONAL hasta comprarla
  stripW: 8, stripT: 2.5, rows: 3, rowGap: 0, rowLen: 0,
  diffuser: false, diffuserT: 0.8
};

export const PART_NAMES = {
  body: 'Carcasa integral', lid: 'Tapa deslizante', tray: 'Soporte LED', diffuser: 'Difusor', key: 'Cuña del módulo USB-C'
};
export const FACE_NAMES = { back: 'Posterior', left: 'Izquierda', right: 'Derecha', bottom: 'Inferior', top: 'Superior' };
export const SWITCH_DEFAULTS = { w: 13, h: 9, d: 0, panelT: 0 }; // cuerpo del interruptor: d = 0 es "sin medir"

const TOP_CLEAR = 0.5, WIRE_END = 8;
const LID_T = 2.0, GROOVE = 1.4, ROOF = 1.2, FINGER_T = 1.6, TOOTH = 1.0, FINGER_LEN = 18, FINGER_W = 7;
// Gancho delantero (cola de milano de media cara). Perfil (y, z) sobre lo alto de la columna frontal, con lip = 2:
// espiga de 1,35 mm, cabeza que avanza 1 mm a 45° (se imprime sin soportes) y ménsula a 45° bajo lo que sobresale.
const HOOK = { back: 0.8, stem: -0.55, tip: -1.55, neck: 1.2, head: 2.2, top: 3.2, front: -3.0 };
const hookProfile = (dy, b) => [[HOOK.back, -0.6], [HOOK.back, HOOK.top], [HOOK.tip, HOOK.top], [HOOK.tip, HOOK.head],
  [HOOK.stem, HOOK.neck], [HOOK.stem, 0], [0.05, -0.6]].map(([y, z]) => [y + dy, b + z]);
// La ranura de la tapa: el mismo perfil con la holgura añadida, abierta por abajo
const hookSlot = (dy, b, c) => {
  const slant = c * (Math.SQRT2 - 1); // desplazamiento en z del flanco a 45° para que la holgura sea c
  return [[HOOK.back + c, -3], [HOOK.back + c, HOOK.top + c], [HOOK.tip - c, HOOK.top + c], [HOOK.tip - c, HOOK.head - slant],
    [HOOK.stem - c, HOOK.neck - slant], [HOOK.stem - c, -3]].map(([y, z]) => [y + dy, b + z]);
};

// Seguro para una carcasa ya impresa con la tapa anterior: una C que se pega a la cara frontal, bajo la tapa,
// y pasa por delante y por encima de ella. z = 0 es la cara superior de la tapa; la cara de pegado es y = 0.
export async function buildKeeper({ gap = 0.35, width = 5 } = {}) {
  const T = 2.2, LIP_T = 1.8, FOOT = [-25, -13];
  return withKernel(k => k.toMesh(k.union([
    k.box([0, -T, FOOT[0], width, 0, FOOT[1]]),             // pie: la única parte que se pega
    k.box([0, -T, FOOT[1] - 0.01, width, -gap, gap + LIP_T]), // alma, separada del faldón
    k.box([0, -T, gap, width, 1.3, gap + LIP_T])              // labio sobre la tapa
  ])));
}

export const LID_GAP_MAX = 0.45; // comprobado en tests/lid.test.mjs: con 0,6 la tapa se puede sacar
const n1 = v => (+v.toFixed(1)).toString().replace('.', ',');
const r2 = v => Math.round(v * 100) / 100;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add3 = (...v) => [0, 1, 2].map(k => v.reduce((s, x) => s + x[k], 0));
const mul = (v, s) => v.map(x => x * s);
// Matriz 4x4 por columnas: imágenes de los ejes locales y origen
const frame = (ex, ey, ez, t) => [...ex, 0, ...ey, 0, ...ez, 0, ...t, 1];

// legacy: la tapa anterior, sin gancho delantero. Solo sirve para las pruebas y para diseñar el seguro pegado.
export async function buildSlideBox({ plate, box = {}, holes = [], usb = {}, sw = {}, checks = true, legacy = false }) {
  const unknown = Object.keys(box).filter(k => !(k in BOX_DEFAULTS));
  if (unknown.length) throw new Error(`Medida desconocida: ${unknown.join(', ')}`);
  const p = { ...BOX_DEFAULTS, ...box };
  const { width: W, height: H, tMax, border } = plate;
  if (!(border >= 0)) throw new Error('El marco de la lámina no puede ser negativo');
  if (!(p.mixing >= 8)) throw new Error('La distancia LED-litofanía es demasiado pequeña (mínimo 8 mm)');
  for (const k of ['clearance', 'engage', 'railT', 'lip', 'wall', 'lidGap', 'stripW', 'stripT']) {
    if (!(p[k] > 0)) throw new Error(`La medida "${k}" debe ser mayor que cero`);
  }

  const issues = [];
  const issue = (level, text, id) => issues.push({ level, text, id });

  /* ---------- Medidas derivadas ---------- */
  const g = p.clearance, e = p.engage, T = p.wall, lc = p.lidGap;
  const Wi = W + 2 * g, Wo = Wi + 2 * T, Hin = H + TOP_CLEAR;
  const open = p.openTo === 'left' ? -1 : 1;            // lado de entrada de la tapa
  const lidZ = H + (p.tab ? p.grip : TOP_CLEAR) + 0.6;  // cara inferior de la tapa, sobre la lengüeta
  const lidTop = lidZ + LID_T, rim = lidTop + lc + ROOF;
  const slotEnd = p.lip + tMax + 2 * g;
  const yBack = p.lip + g + tMax;                       // cara lisa de la lámina en posición
  const railStart = slotEnd - g;                        // el nervio nace en la pared; a la altura del canto queda en slotEnd
  const guideEnd = railStart + e + p.railT;
  const diffT = p.diffuser ? p.diffuserT : 0;
  const trayFront = yBack + p.mixing + p.stripT, trayBack = trayFront + p.trayT;
  const hookY = p.lip - 2, frontY = legacy ? 0 : Math.min(0, hookY + HOOK.front);
  const trayW = Wi - 2 * p.fit, ribStart = trayBack + p.fit, ribEnd = ribStart + 1.6;

  const usbHole = holes.find(h => h.shape === 'usbc');
  const cradle = usbHole ? cradleSpec(usb) : null;
  const cradled = !!cradle && ['back', 'left', 'right'].includes(usbHole.face);
  const swp = { ...SWITCH_DEFAULTS, ...sw };
  const swHole = holes.find(h => h.shape === 'switch');
  // Detrás del soporte LED: cables, módulo USB-C, interruptor y la lengüeta del retén
  const behind = Math.max(p.cableSpace, 16,
    cradled && usbHole.face === 'back' ? cradle.length + 1.5 : 0,
    swHole?.face === 'back' && swp.d > 0 ? swp.d + (swp.panelT || T) - T + 3 : 0);
  const minDepth = Math.ceil(trayBack + behind + T);
  if (p.depth > 0 && p.depth < minDepth) issue('error', `Profundidad insuficiente: la caja necesita al menos ${minDepth} mm.`);
  const D = Math.max(p.depth, minDepth), Yi = D - T;    // Yi: cara interior de la pared posterior
  const tabHalf = Math.min(12, W / 2 - 4), tabT = Math.min(tMax, 2);
  const fy = Yi - 9, xRoot = Wi / 2 - FINGER_LEN;       // lengüeta del retén (x medida hacia el lado de entrada)
  const strain = 3 * FINGER_T * (TOOTH + 0.2) / (2 * (FINGER_LEN - lc - 0.5) ** 2);

  if (e <= g + 0.4) issue('error', 'La guía es más angosta que la holgura: la lámina no queda sujeta.');
  const covered = e - g - border;
  if (covered > 0.05) issue('warn', `Las guías tapan ${n1(covered)} mm de imagen por lado. Con un marco de ${n1(e - g)} mm no tapan nada.`);
  if (lc > LID_GAP_MAX) issue('error', `La holgura de la tapa no puede pasar de ${String(LID_GAP_MAX).replace('.', ',')} mm: con más, deja de quedar cautiva.`);
  if (xRoot < -Wi / 2 + 6) issue('error', 'La caja es demasiado angosta para la lengüeta del retén.');

  /* ---------- LED ---------- */
  const windowH = H - 2 * e, channel = p.stripW + 0.6 + 2;
  const rows = Math.max(1, Math.round(p.rows));
  const spacing = rows === 1 ? 0 : p.rowGap > 0 ? p.rowGap : (windowH - channel) / (rows - 1);
  if (rows * channel > windowH + 0.01 || (rows > 1 && spacing < channel - 0.01) || (rows - 1) * spacing + channel > Hin - 2 * p.fit) {
    issue('error', `Las ${rows} filas de tira no caben: reduce las filas, su separación o el ancho de la tira.`);
  }
  const rowMax = trayW - 2 * WIRE_END;
  if (p.rowLen > rowMax + 0.01) issue('error', `La longitud por fila supera el espacio: máximo ${n1(rowMax)} mm.`);
  if (rowMax < 10) issue('error', 'La caja es demasiado angosta para una tira LED.');
  const rowLen = Math.max(5, p.rowLen > 0 ? Math.min(p.rowLen, rowMax) : rowMax);
  const rowZ = Array.from({ length: rows }, (_, i) => H / 2 + (i - (rows - 1) / 2) * spacing);
  if (diffT && trayFront - p.stripT - (guideEnd + diffT) < 5) issue('error', 'El difusor queda a menos de 5 mm de los LED: aumenta la distancia.');

  /* ---------- Caras (para huecos) ---------- */
  const faceH = lidZ + T, faceZ = (lidZ - T) / 2;
  const faces = {
    back: { part: 'body', w: Wo, h: faceH, c: [0, D, faceZ], R: [-1, 0, 0], U: [0, 0, 1], N: [0, 1, 0], t: T },
    left: { part: 'body', w: D, h: faceH, c: [-Wo / 2, D / 2, faceZ], R: [0, -1, 0], U: [0, 0, 1], N: [-1, 0, 0], t: T },
    right: { part: 'body', w: D, h: faceH, c: [Wo / 2, D / 2, faceZ], R: [0, 1, 0], U: [0, 0, 1], N: [1, 0, 0], t: T },
    bottom: { part: 'body', w: Wo, h: D, c: [0, D / 2, -T], R: [1, 0, 0], U: [0, -1, 0], N: [0, 0, -1], t: T },
    top: { part: 'lid', w: Wo, h: Yi, c: [0, Yi / 2, lidTop], R: [1, 0, 0], U: [0, 1, 0], N: [0, 0, 1], t: LID_T }
  };
  // Zonas prohibidas: se declaran en el mundo y se proyectan a cada cara
  const FAR = 1e4;
  const zone = (face, label, { x = [-FAR, FAR], y = [-FAR, FAR], z = [-FAR, FAR] }, level = 'error', shapes) => {
    const f = faces[face];
    const corners = x.flatMap(a => y.flatMap(b => z.map(c => [a - f.c[0], b - f.c[1], c - f.c[2]])));
    const u = corners.map(v => dot(v, f.R)), v = corners.map(w => dot(w, f.U));
    (f.keepouts ??= []).push({ u0: Math.min(...u), u1: Math.max(...u), v0: Math.min(...v), v1: Math.max(...v), label, level, shapes });
  };
  const round = ['circle', 'square', 'rect', 'rounded'];
  for (const face of ['left', 'right']) {
    zone(face, 'las guías de la lámina', { y: [-1, guideEnd] });
    zone(face, 'el piso de la caja', { z: [-T - 1, 0] });
    zone(face, 'la pared posterior', { y: [Yi, D + 1] });
    zone(face, 'el nervio del soporte LED', { y: [ribStart, ribEnd], z: [0, Hin] });
    zone(face, 'el soporte LED, justo detrás', { y: [guideEnd, trayBack], z: [0, Hin] }, 'error', PROVISIONAL_SHAPES);
    zone(face, 'el soporte LED, que tapa la abertura por dentro', { y: [guideEnd, trayBack], z: [0, Hin] }, 'warn', round);
  }
  zone(open > 0 ? 'right' : 'left', 'el retén de la tapa', { y: [fy - 5, fy + 5], z: [lidZ - 4, lidZ] });
  zone('bottom', 'las guías de la lámina', { y: [-1, guideEnd] });
  zone('bottom', 'la pared posterior', { y: [Yi, D + 1] });
  zone('bottom', 'el soporte LED, justo encima', { y: [guideEnd, trayBack] }, 'error', PROVISIONAL_SHAPES);
  for (const s of [-1, 1]) {
    zone('bottom', 'la pared lateral', { x: [s * Wi / 2, s * Wo] });
    zone('bottom', 'el nervio del soporte LED', { x: [s * (Wi / 2 - 2), s * Wi / 2], y: [ribStart, ribEnd] });
    zone('back', 'la pared lateral', { x: [s * Wi / 2, s * Wo] });
    zone('top', 'la guía lateral de la tapa', { x: [s * (Wi / 2 - 1), s * Wo] });
  }
  zone('back', 'el piso de la caja', { z: [-T - 1, 0] });
  zone('top', 'la zona de la lámina y el faldón', { y: [-1, slotEnd + 2] });
  zone('top', 'la guía trasera de la tapa', { y: [Yi - 1, Yi + 1] });
  zone('top', 'la lengüeta del retén', { x: [open * (xRoot - 1), open * Wo], y: [fy - 5.5, fy + 5.5] });

  const names = holes.map((h, i) => holeLabel(h, i));
  for (const [face, f] of Object.entries(faces)) {
    f.keepouts ??= [];
    const mine = holes.map((h, i) => [h, names[i]]).filter(([h]) => h.face === face);
    issues.push(...faceConflicts(f, mine.map(m => m[0]), mine.map(m => m[1])));
  }
  holes.forEach((h, i) => { if (!faces[h.face]) issue('error', `${names[i]}: la cara "${h.face}" no admite huecos.`, h.id); });
  if (holes.filter(h => h.shape === 'usbc').length > 1) issue('warn', 'Solo el primer hueco USB-C recibe alojamiento; los demás quedan como aberturas.');
  if (cradle && !cradled) issue('warn', 'En la tapa o el piso el USB-C queda solo como abertura, sin alojamiento.', usbHole.id);
  if (cradled && (usbHole.rot || 0) % 360 !== 0) issue('warn', 'El alojamiento USB-C girado puede necesitar soportes al imprimir.', usbHole.id);
  if (swHole && !(swp.d > 0)) issue('warn', 'Interruptor sin medir: solo se abre el hueco; no se comprueba el espacio que ocupa detrás.', swHole.id);

  /* ---------- Sólidos ---------- */
  return withKernel(async k => {
    const B = (x0, x1, y0, y1, z0, z1) => k.box([Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)]);
    const solids = {};

    // Perfiles extruidos. prismX: puntos (y, z) a lo largo de X; prismY: puntos (x, z) a lo largo de Y
    const ccw = points => (points.reduce((s, [x, y], i) => { const [u, v] = points[(i + 1) % points.length]; return s + x * v - u * y; }, 0) < 0 ? [...points].reverse() : points);
    const prismX = (points, x0, x1) => k.transform(k.prism(ccw(points), Math.min(x0, x1), Math.max(x0, x1)), frame([0, 1, 0], [0, 0, 1], [1, 0, 0], [0, 0, 0]));
    const prismY = (points, y0, y1) => k.transform(k.prism(ccw(points), -y1, -y0), frame([1, 0, 0], [0, 0, 1], [0, -1, 0], [0, 0, 0]));

    // Nervio en L con la cara de apoyo a 45° (a = cuánto entra desde la pared, y)
    const profile = [[-0.01, railStart], [e, railStart + e], [e, guideEnd], [-0.01, guideEnd]];
    const sideRail = s => k.prism(s < 0 ? profile.map(([a, y]) => [-Wi / 2 + a, y]) : profile.map(([a, y]) => [Wi / 2 - a, y]).reverse(), -0.01, Hin);
    // Nervio inferior: el mismo perfil extruido a lo largo de X (prisma en Z y girado)
    const floorRail = k.transform(k.prism(profile.map(([a, y]) => [a, y]), -Wi / 2, Wi / 2), frame([0, 0, 1], [0, 1, 0], [1, 0, 0], [0, 0, 0]));

    /* Carcasa: se imprime de pie, sin soportes. Frente en U; el travesaño superior va en la tapa. */
    const skirtZ = H - e;
    const entry = (a, b) => [open * a, open * b];
    let body = k.union([
      k.subtract(B(-Wo / 2, Wo / 2, 0, p.lip, -T, skirtZ - lc), B(-W / 2 + e, W / 2 - e, -1, p.lip + 1, e, Hin + 20)),
      B(-Wo / 2, Wo / 2, 0, D, -T, 0),
      B(...entry(-Wo / 2, -Wi / 2), p.lip + lc, D, -T, rim),        // pared de tope (con guía de la tapa)
      B(...entry(Wi / 2, Wo / 2), p.lip + lc, D, -T, lidZ - lc),    // pared de entrada (más baja)
      B(...entry(-Wo / 2, -Wi / 2), 0, p.lip + lc + 0.01, -T, skirtZ - lc),
      B(...entry(Wi / 2, Wo / 2), 0, p.lip + lc + 0.01, -T, skirtZ - lc),
      B(-Wo / 2, Wo / 2, Yi, D, -T, rim),                           // pared posterior
      sideRail(-1), sideRail(1), floorRail,
      // Ganchos en las dos columnas frontales: la tapa solo puede salir de lado
      ...(legacy ? [] : [-1, 1].map(s => prismX(hookProfile(hookY, skirtZ - lc), s * (W / 2 - e), s * Wo / 2))),
      ...[-1, 1].map(s => B(s * (Wi / 2 - 2), s * (Wi / 2 + 0.01), ribStart, ribEnd, -0.01, Hin))
    ]);
    // Guías de la tapa: ranura trasera pasante y alojamiento cerrado en la pared de tope
    // Techo de las guías a 45°: se imprime sin soportes y sigue reteniendo la tapa
    const roof = lidTop + lc, deep = roof - GROOVE, sill = lidZ - lc;
    const stopX = x => -open * x; // distancia desde el centro hacia la pared de tope
    body = k.subtract(body, k.union([
      prismX([[Yi - 0.01, sill], [Yi + GROOVE, sill], [Yi + GROOVE, deep], [Yi - 0.01, roof + 0.01]], ...entry(-Wi / 2 - GROOVE, Wo / 2 + 1)),
      prismY([[Wi / 2 - 0.01, sill], [Wi / 2 + GROOVE, sill], [Wi / 2 + GROOVE, deep], [Wi / 2 - 0.01, roof + 0.01]].map(([x, z]) => [stopX(x), z]), p.lip + 1.5, Yi + GROOVE),
      B(...entry(Wi / 2 + 1.2, Wo / 2 + 1), fy - FINGER_W / 2, fy + FINGER_W / 2, lidZ - 3, lidZ)   // uña para levantar el retén
    ]));
    solids.body = body;

    /* Tapa: faldón frontal, placa y lengüeta flexible con diente */
    const half = FINGER_W / 2;
    let flat = k.union([
      B(-Wo / 2, Wo / 2, frontY, p.lip, skirtZ, lidTop),
      B(...entry(-Wi / 2 - 0.01, Wo / 2), p.lip - 0.01, Yi + GROOVE - lc, lidZ, lidTop),
      B(...entry(-Wi / 2 - GROOVE + lc, -Wi / 2), p.lip + 1.5 + lc, Yi + GROOVE - lc, lidZ, lidTop)
    ]);
    flat = k.subtract(flat, k.union([
      ...(legacy ? [] : [prismX(hookSlot(hookY, skirtZ - lc, lc), -Wo, Wo)]),
      ...[-1, 1].map(s => B(...entry(xRoot, Wo / 2 + 1), fy + s * half, fy + s * (half + 0.8), lidZ - 1, lidTop + 1)),
      B(...entry(xRoot, Wi / 2 - 2.6), fy - half, fy + half, lidZ - 1, lidZ + (LID_T - FINGER_T)),
      // Cantos biselados a 45° que encajan bajo el techo de las guías
      prismX([[Yi, lidTop], [Yi + GROOVE + 0.5, lidTop - GROOVE - 0.5], [Yi + GROOVE + 0.5, lidTop + 1], [Yi, lidTop + 1]], -Wo, Wo),
      prismY([[Wi / 2, lidTop], [Wi / 2 + GROOVE + 0.5, lidTop - GROOVE - 0.5], [Wi / 2 + GROOVE + 0.5, lidTop + 1], [Wi / 2, lidTop + 1]].map(([x, z]) => [stopX(x), z]), p.lip + 0.01, D + 1)
    ]));
    // Diente: rampa hacia el lado de cierre, cara recta hacia el de apertura
    const tx = Wi / 2 - lc, zb = lidZ - lc - TOOTH;
    const xz = [[tx, lidZ + 0.01], [tx, zb], [tx - 0.5, zb], [tx - 0.5 - (lidZ - zb), lidZ + 0.01]].map(([x, z]) => [open * x, z]);
    const tooth = prismY(xz, fy - half, fy + half);
    solids.lid = k.union([flat, tooth]);

    /* Soporte LED: baja desde arriba entre las guías y los nervios; la tapa impide que se salga */
    const ridge = p.stripW / 2 + 0.3, holdZ = lidZ - 0.4;
    let tray = k.union([
      B(-trayW / 2, trayW / 2, trayFront, trayBack, p.fit, Hin - p.fit),
      ...[-1, 1].map(s => B(s * (trayW / 2 - 2), s * trayW / 2, guideEnd + diffT + 0.2, trayFront + 0.01, p.fit, holdZ)),
      ...rowZ.flatMap(z => [-1, 1].map(s => B(-rowLen / 2, rowLen / 2, trayFront - 1, trayFront + 0.01, z + s * ridge, z + s * (ridge + 1))))
    ]);
    const wires = rowZ.flatMap(z => [-1, 1].map(s => B(s * (rowLen / 2 + 3.5) - 2, s * (rowLen / 2 + 3.5) + 2, trayFront - 2, trayBack + 1, z - 2.5, z + 2.5)));
    solids.tray = k.subtract(tray, k.union(wires));

    if (p.diffuser) solids.diffuser = B(-trayW / 2, trayW / 2, guideEnd + 0.1, guideEnd + 0.1 + p.diffuserT, p.fit, holdZ);

    const refs = {};
    const prismOn = (f, shape, z0, z1) => k.transform(k.prism(outline(shape), z0, z1), frame(f.R, f.U, f.N, f.c));

    /* Alojamiento USB-C (se une antes de perforar) */
    let place = null, seat = null;
    if (cradled) {
      const f = faces[usbHole.face], a = (usbHole.rot || 0) * Math.PI / 180;
      const ex = add3(mul(f.R, Math.cos(a)), mul(f.U, Math.sin(a)));
      const ez = add3(mul(f.R, -Math.sin(a)), mul(f.U, Math.cos(a)));
      const origin = add3(f.c, mul(f.N, -f.t), mul(f.R, usbHole.x), mul(f.U, usbHole.y), mul(ez, -cradle.mouthZ));
      place = s => k.transform(s, frame(ex, mul(f.N, -1), ez, origin));
      const local = list => k.union(list.map(c => k.box(c)));
      seat = k.union([k.subtract(local(cradle.add), local(cradle.cut)), ...cradle.lips.map(l => prismY(l.xz, l.y0, l.y1))]);
      // Apoyo a 45° para que no necesite soportes, recortado por el piso
      const o = cradle.outer, len = cradle.length;
      const gusset = (usbHole.rot || 0) % 360 === 0
        ? k.intersect(place(k.hull([B(-o, o, -0.05, len, -0.02, 0.01), B(-o, o, -0.05, 0.02, -len - 0.02, -len)])), B(-Wo, Wo, -T, D, -0.01, rim))
        : null;
      if (origin[2] < -0.01) issue('error', 'El USB-C queda demasiado bajo: súbelo para que el alojamiento no atraviese el piso.', usbHole.id);
      seat = gusset ? k.union([place(seat), gusset]) : place(seat);
      solids.body = k.union([solids.body, seat]);
      solids.key = k.subtract(local(cradle.key.add), local(cradle.key.cut));
      refs.keyPlaced = place(solids.key);
      // La boca de un USB-C tiene los extremos redondeados: la referencia también
      const [sx0, sy0, sz0, sx1, sy1, sz1] = cradle.shell;
      const oval = outline({ shape: 'usbc', x: 0, y: (sz0 + sz1) / 2, w: sx1 - sx0, h: sz1 - sz0, r: Math.min(1.6, (sz1 - sz0) / 2), rot: 0, clearance: 0 });
      const shell = k.transform(k.prism(oval, -sy1, -sy0), frame([1, 0, 0], [0, 0, 1], [0, -1, 0], [0, 0, 0]));
      refs.usb = place(k.union([k.box(cradle.pcb), shell]));
      const sunk = f.t - (cradle.params.overhang - cradle.params.clearance);
      if (sunk > 0.05) issue('warn', `El conector USB-C queda ${n1(sunk)} mm hundido: comprueba que el cable enchufa hasta el fondo.`, usbHole.id);
    }

    /* Huecos: prisma que atraviesa solo la pared de su cara */
    for (const h of holes) {
      const f = faces[h.face];
      if (!f) continue;
      solids[f.part] = k.subtract(solids[f.part], prismOn(f, h, -f.t - 0.02, 0.02));
      if (seat && h.id !== usbHole.id && f.part === 'body' && k.volume(k.intersect(seat, prismOn(f, h, -f.t - cradle.length, -f.t - 0.05))) > 0.5) {
        issue('error', `${names[holes.indexOf(h)]}: lo tapa el alojamiento USB-C.`, h.id);
      }
    }

    /* Interruptor: rebaje de panel y cuerpo de referencia */
    if (swHole && faces[swHole.face]) {
      const f = faces[swHole.face], panel = swp.panelT > 0 && swp.panelT < f.t ? swp.panelT : f.t;
      const rect = (w, h) => ({ shape: 'rect', x: swHole.x, y: swHole.y, w, h, r: 0, rot: swHole.rot || 0, clearance: 0 });
      if (panel < f.t) solids[f.part] = k.subtract(solids[f.part], prismOn(f, rect(Math.max(swp.w, swHole.w) + 1, Math.max(swp.h, swHole.h) + 1), -f.t - 0.02, -panel));
      if (swp.d > 0) refs.switch = prismOn(f, rect(swp.w, swp.h), -panel - swp.d, -panel - 0.01);
    }

    refs.strips = k.union(rowZ.map(z => B(-rowLen / 2, rowLen / 2, trayFront - p.stripT, trayFront, z - p.stripW / 2, z + p.stripW / 2)));
    const tabBox = [-tabHalf, yBack - tabT, H - 0.5, tabHalf, yBack, H + p.grip];
    const proxy = k.union([B(-W / 2, W / 2, yBack - tMax, yBack, 0, H), ...(p.tab ? [k.box(tabBox)] : [])]);
    refs.plate = proxy;

    /* ---------- Comprobaciones ---------- */
    const travel = { steps: 0, maxCollision: 0, floorSupports: false, heldFront: false, heldBack: false };
    const lid = { direction: p.openTo, z: r2(lidZ), strain: +strain.toFixed(4), heldUp: false, heldFront: false, heldOpen: false, heldStop: false, heldSides: false, travel: 0, plateGap: 0 };
    const assembly = {};
    let trayHeld = false, usbHeld = false;
    if (checks) {
      const hit = (a, b) => k.volume(k.intersect(a, b));
      const inside = ['tray', 'diffuser'].filter(n => solids[n]).map(n => solids[n]);
      const extras = [refs.usb, refs.keyPlaced, refs.switch].filter(Boolean);
      const fixed = [solids.body, ...inside];
      // Inserción y extracción: la lámina sube con la tapa retirada
      for (let dz = 0; dz <= H + 9; dz += Math.min(3, H / 25)) {
        const moved = k.translate(proxy, [0, 0, dz]);
        for (const s of fixed) travel.maxCollision = Math.max(travel.maxCollision, hit(s, moved));
        travel.steps++;
      }
      travel.floorSupports = hit(solids.body, k.translate(proxy, [0, 0, -0.5])) > 0;
      travel.heldFront = hit(solids.body, k.translate(proxy, [0, -(g + 0.3), 0])) > 0;
      travel.heldBack = hit(solids.body, k.translate(proxy, [0, g + 0.3, 0])) > 0;
      if (travel.maxCollision > 0.5) issue('error', 'La lámina choca al introducirla o retirarla.');
      if (!travel.floorSupports || !travel.heldFront || !travel.heldBack) issue('error', 'La guía no sujeta la lámina: aumenta el ancho de guía.');

      const sweep = (part, against, axis, length, sign = 1) => {
        let worst = 0;
        for (let d = 0.6; d <= length; d += 2.5) {
          const moved = k.translate(part, [0, 1, 2].map(i => (i === axis ? sign * d : 0)));
          for (const s of against) worst = Math.max(worst, hit(s, moved));
        }
        return r2(worst);
      };

      // Tapa: retenida en los seis sentidos cuando está cerrada
      const step = lc + 0.6, held = v => hit(solids.body, k.translate(solids.lid, v)) > 0.01;
      lid.heldUp = held([0, 0, step]);
      lid.heldFront = held([0, -step, 0]);
      lid.heldOpen = held([open * step, 0, 0]);
      lid.heldStop = held([-open * step, 0, 0]);
      lid.heldSides = held([0, step, 0]) && held([0, -(lc + 1.6), 0]);
      // Apertura con el diente levantado por la uña
      lid.travel = sweep(flat, [solids.body, ...inside, proxy, ...extras], 0, Wo + 2, open);
      for (let dz = 0.1; dz <= 12; dz += 0.1) {
        if (hit(solids.lid, k.translate(proxy, [0, 0, dz])) > 0.01) break;
        lid.plateGap = r2(dz);
      }
      if (lid.travel > 0.5) issue('error', `La tapa choca al abrirse (${n1(lid.travel)} mm³).`);
      if (!lid.heldUp || !(lid.heldFront || legacy) || !lid.heldOpen || !lid.heldStop || !lid.heldSides) issue('error', 'La tapa no queda retenida: reduce su holgura.');
      if (hit(solids.lid, solids.body) > 0.5) issue('error', 'La tapa cerrada choca con la carcasa.');

      // Montaje: todo entra por arriba
      const soft = [solids.body, ...extras];
      assembly['Soporte LED'] = sweep(k.union([solids.tray, refs.strips]), soft, 2, lidZ + 4);
      if (solids.diffuser) assembly['Difusor'] = sweep(solids.diffuser, soft, 2, lidZ + 4);
      if (cradled) {
        const f = faces[usbHole.face];
        const inward = axis => -f.N[axis];
        const axis = [0, 1].find(i => Math.abs(f.N[i]) > 0.5);
        assembly['Módulo USB-C'] = sweep(refs.usb, [solids.body], axis, cradle.params.pcbL + 4, inward(axis));
        assembly['Cuña USB-C'] = sweep(refs.keyPlaced, [solids.body, refs.usb], 2, 14);
        usbHeld = hit(solids.body, k.translate(refs.usb, [0, 0, cradle.params.clearance + 0.5])) > 0
          && hit(refs.keyPlaced, k.translate(refs.usb, [0, 1, 2].map(i => -f.N[i] * (cradle.params.clearance + 0.6)))) > 0;
        if (!usbHeld) issue('error', 'El módulo USB-C no queda sujeto: revisa sus medidas.', usbHole.id);
      }
      for (const [name, v] of Object.entries(assembly)) {
        // La cuña pasa forzando su resalte (menos de 1 mm³): es su clic
        if (v > (name === 'Cuña USB-C' ? 1 : 0.5)) issue('error', `${name}: no se puede montar sin chocar (${n1(v)} mm³).`);
      }
      trayHeld = hit(solids.body, k.translate(solids.tray, [0, p.fit + 0.5, 0])) > 0
        && hit(k.union(solids.diffuser ? [solids.body, solids.diffuser] : [solids.body]), k.translate(solids.tray, [0, -0.9, 0])) > 0
        && hit(solids.lid, k.translate(solids.tray, [0, 0, 1])) > 0;

      const assembled = { body: solids.body, lid: solids.lid, tray: solids.tray, diffuser: solids.diffuser, plate: proxy, strips: refs.strips, usb: refs.usb, keyPlaced: refs.keyPlaced, switch: refs.switch };
      const label = { ...PART_NAMES, plate: 'Lámina', strips: 'Tira LED', usb: 'Módulo USB-C', keyPlaced: 'Cuña USB-C', switch: 'Cuerpo del interruptor' };
      const present = Object.keys(assembled).filter(n => assembled[n]);
      for (let i = 0; i < present.length; i++) {
        for (let j = i + 1; j < present.length; j++) {
          const v = hit(assembled[present[i]], assembled[present[j]]);
          if (v > 0.5) issue('error', `${label[present[i]]} choca con ${label[present[j]].toLowerCase()} (${n1(v)} mm³).`);
        }
      }
    }

    const parts = {};
    for (const [name, solid] of Object.entries(solids)) {
      const count = k.pieces(solid);
      if (count !== 1) issue('error', `${PART_NAMES[name]} queda partida en ${count} trozos.`);
      parts[name] = { mesh: k.toMesh(solid), volume: k.volume(solid), label: PART_NAMES[name] };
    }
    const meshes = Object.fromEntries(Object.entries(refs).map(([n, s]) => [n, k.toMesh(s)]));

    return {
      params: p,
      plate: { width: W, height: H, tMax, border },
      parts,
      refs: meshes,
      issues,
      info: {
        outer: [r2(Wo), r2(D - frontY), r2(rim + T)],
        depth: D, minDepth, faces, guideEnd, yBack, top: Hin, lidZ: r2(lidZ), behind: r2(Yi - trayBack),
        slot: { width: r2(Wi), thickness: r2(tMax + 2 * g), perSide: g },
        tab: p.tab ? tabBox : null,
        rows, rowLen: r2(rowLen), rowSpacing: r2(spacing), stripLength: r2(rows * rowLen),
        travel, assembly, lid, trayHeld, usbHeld,
        usb: cradle ? cradle.params : null, sw: swp
      }
    };
  });
}

// La lámina con su lengüeta, en las coordenadas del motor (x, y de la foto, z espesor).
export async function addTab(mesh, plate, info) {
  if (!info.tab) return mesh;
  const [x0, y0, z0, x1, y1, z1] = info.tab, H = plate.height;
  return withKernel(k => {
    const t = [info.yBack - y1, info.yBack - y0];
    return k.toMesh(k.union([k.fromMesh(mesh), k.box([x0, z0 - H / 2, t[0], x1, z1 - H / 2, t[1]])]));
  });
}
