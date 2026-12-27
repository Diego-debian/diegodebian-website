// Paquetes descargables: lámpara sin tornillos y muestras de encaje. Un 3MF por pieza.
import { buildSlideBox, buildKeeper, addTab, FACE_NAMES, BOX_DEFAULTS } from '../geometry/slidebox.js';
import { withKernel } from '../geometry/kernel.js';
import { createHole, outline, holeSize, SHAPE_NAMES, PROVISIONAL_SHAPES } from '../geometry/holes.js';
import { power } from '../domain/power.js';
import { meshFromGeometry, orientForPrint, analyzeMesh, isPrintable } from './mesh.js';
import { renderThumbnail } from './thumbnail.js';
import { renderShaded } from './shaded-thumb.js';
import { encodePNG } from './png.js';
import { build3MF } from './3mf.js';
import { createZip } from './zip.js';
import { DEFAULT_COLORS, TRANSLUCENT, COLOR_PARTS, colorName, cleanColor } from '../config/colors.js';

// Del montaje a la cama. Todas son rotaciones: conservan el sentido de los triángulos.
const TO_BED = {
  back: (x, y, z) => [x, z, -y],   // soporte, cuña, difusor: cara posterior abajo
  roof: (x, y, z) => [x, -y, -z],  // tapa deslizante: cara superior abajo
  flat: (x, y, z) => [x, y, z],    // carcasa: de pie
  side: (x, y, z) => [-z, y, x]    // seguro pegado: de canto, con el perfil sobre la cama (capas a favor)
};
const KIT = [
  ['body', '2_carcasa', 'flat'], ['lid', '3_tapa_deslizante', 'roof'], ['tray', '4_soporte_led', 'back'],
  ['key', '5_cuna_usbc', 'back'], ['diffuser', '6_difusor', 'back']
];

const turn = ({ vertices, triangles }, kind) => {
  const v = [];
  for (let i = 0; i < vertices.length; i += 3) v.push(...TO_BED[kind](vertices[i], vertices[i + 1], vertices[i + 2]));
  return orientForPrint({ vertices: v, triangles }, 'flat');
};

async function threeMf(mesh, name, description, thumb, color) {
  thumb ??= renderShaded(mesh, 512, color?.hex);
  const report = analyzeMesh(mesh);
  if (!isPrintable(report)) throw new Error(`La pieza ${name} no es un sólido imprimible (abiertas ${report.openEdges}, no manifold ${report.nonManifoldEdges}, degenerados ${report.degenerate}, componentes ${report.components})`);
  const data = await build3MF({ mesh, name, description, thumbnailPng: await encodePNG(thumb.width, thumb.height, thumb.rgb), color });
  return { data, size: report.max.map(x => +x.toFixed(2)) };
}

// Malla de la lámina tal como se exporta: con lengüeta y en la posición de impresión elegida.
export async function plateMesh({ geometry, litho, info, print = 'vertical' }) {
  const mesh = await addTab(meshFromGeometry(geometry), litho, info);
  return orientForPrint(mesh, print === 'flat' ? 'flat' : 'vertical');
}

export async function buildLampKit({ geometry, litho, box = {}, holes = [], usb = {}, sw = {}, mu = 0.92, print = 'vertical', light = {}, colors = {} }) {
  if (litho.shape !== 'flat') throw new Error('La lámpara solo admite placas planas');
  const model = await buildSlideBox({ plate: litho, box, holes, usb, sw });
  const errors = model.issues.filter(i => i.level === 'error');
  if (errors.length) throw new Error(errors.map(e => e.text).join(' '));

  const size = `${Math.round(litho.width)}x${Math.round(litho.height)}mm`;
  const files = [], printed = {};
  const paint = key => { const hex = cleanColor(colors[key], DEFAULT_COLORS[key]); return { hex, name: colorName(hex) }; };
  const used = {};
  const push = async (name, mesh, description, thumb, color) => {
    const out = await threeMf(mesh, name, description, thumb, color);
    used[name] = color;
    files.push({ name: `${name}.3mf`, data: out.data, store: true });
    printed[name] = out.size;
  };

  const plate = await plateMesh({ geometry, litho, info: model.info, print });
  const orientation = print === 'flat' ? 'flat' : 'vertical';
  await push(`1_litofania_${size}`, plate,
    `${print === 'flat' ? 'Acostada sobre la cara lisa.' : 'De pie.'} Espesor ${litho.tMin}-${litho.tMax} mm. La cara lisa mira a los LED.`,
    renderThumbnail(plate, { orientation, tMin: litho.tMin, tMax: litho.tMax, mu }), TRANSLUCENT);
  for (const [key, name, kind] of KIT) {
    if (model.parts[key]) await push(name, turn(model.parts[key].mesh, kind), `${model.parts[key].label}. Dimensiones de electrónica PROVISIONALES.`, undefined, key === 'diffuser' ? TRANSLUCENT : paint(key));
  }

  const text = s => new TextEncoder().encode(s);
  files.push({ name: 'GUIA_ensamblaje.txt', data: text(guide(model, litho, holes, light, printed, used)) });
  files.push({
    name: 'medidas.json',
    data: text(JSON.stringify({
      unidades: 'mm', medido: false, colores: used, lamina: model.plate, impresion_lamina: print, carcasa: model.params, usbc: model.info.usb, interruptor: model.info.sw, tapa: model.info.lid,
      huecos: holes, exterior: model.info.outer, ranura: model.info.slot, piezas_en_cama: printed, avisos: model.issues.map(i => i.text)
    }, null, 2))
  });
  return { zipName: `diegodebian_lampara_sin_tornillos_${size}_PROVISIONAL.zip`, zip: await createZip(files), files: files.map(f => f.name), printed };
}

const n = v => (+(+v).toFixed(2)).toString().replace('.', ',');

export function holeLines(holes, faces) {
  return holes.map((h, i) => {
    const f = faces[h.face], [w, v] = holeSize(h);
    const size = h.shape === 'circle' ? `diámetro ${n(h.d)}` : `${n(w)} x ${n(v)}`;
    return `${i + 1}. ${SHAPE_NAMES[h.shape]}, cara ${FACE_NAMES[h.face].toLowerCase()}: ${size}, holgura ${n(h.clearance)} por lado, centro a ${n(h.x + f.w / 2)} del borde izquierdo y ${n(h.y + f.h / 2)} del inferior${PROVISIONAL_SHAPES.includes(h.shape) ? ' (PROVISIONAL)' : ''}`;
  });
}

function guide(model, litho, holes, light, printed, colours) {
  const { params: p, info } = model;
  const e = power({ wattsPerM: light.wattsPerM, lengthMm: info.stripLength });
  const side = p.openTo === 'left' ? 'izquierda' : 'derecha';
  const usb = model.parts.key
    ? 'Módulo USB-C: deslízalo hacia la pared, bajo los dos labios, y baja la cuña detrás hasta que haga clic.'
    : 'No hay alojamiento USB-C en este diseño.';
  return `LÁMPARA DE LITOFANÍA SIN TORNILLOS, LÁMINA ${litho.width} x ${litho.height} mm - DiegoDebian
PROVISIONAL: el módulo USB-C, el interruptor y la tira LED no se han medido.
Nada de este paquete se ha impreso ni probado físicamente.

MEDIDAS (mm)
Exterior: ${n(info.outer[0])} ancho x ${n(info.outer[2])} alto x ${n(info.outer[1])} fondo
Lámina: ${litho.width} x ${litho.height}, espesor ${litho.tMin} a ${litho.tMax}, marco ${litho.border}
Guía: ${n(info.slot.width)} de ancho x ${n(info.slot.thickness)} de ranura (holgura ${n(p.clearance)} POR LADO, ${n(2 * p.clearance)} total)
Tapa: sale hacia la ${side}, holgura ${n(p.lidGap)} POR LADO
Cara lisa de la lámina a los LED: ${n(p.mixing)}
Tira: ${info.rows} filas de ${n(info.rowLen)} (total ${n(info.stripLength)}), ancho ${n(p.stripW)}, grosor ${n(p.stripT)} (PROVISIONAL)

HUECOS
${holes.length ? holeLines(holes, info.faces).join('\n') : 'Ninguno.'}

PIEZAS (tamaño en la cama; ya orientadas, sin soportes previstos)
${Object.entries(printed).map(([k, d]) => `${k}: ${d.map(n).join(' x ')}`).join('\n')}

COLORES ELEGIDOS (asigna el filamento a mano en el laminador)
${Object.entries(colours).map(([k, c]) => `${k}: ${c.name} (${c.hex.toUpperCase()})`).join('\n')}
El 3MF declara estos colores como material estándar, pero el laminador puede ignorarlos.

No se necesitan tornillos, pegamento estructural ni herramientas para cambiar la fotografía.
(La tira LED se fija con su propio adhesivo.)

ELECTRICIDAD (baja tensión, 5 V)
USB-C 5 V -> interruptor -> tira LED. Usa un adaptador USB externo; nunca conectes la red eléctrica a la caja.
El interruptor va en el cable positivo (+). El negativo va directo del módulo a la tira. Respeta la polaridad.
El módulo USB-C debe ser de entrada de 5 V y tener Rd de 5,1 kohm en CC1 y otra en CC2.
${e.watts === null ? 'Potencia: PENDIENTE (faltan los W/m de la tira).' : `Potencia ${n(e.watts)} W, corriente ${n(e.amps)} A (I = P / V). Fuente USB de 5 V y al menos ${n(e.supplyAmps)} A.`}
Aísla cada unión con termorretráctil y sujeta los cables para que no tiren de las soldaduras.

MONTAJE (con la carcasa vacía y sin tapa)
1. ${usb}
2. Encaja el interruptor y suelda los cables. Aísla las uniones.
3. Pega las filas de tira al soporte LED y únelas en paralelo (+ con +, - con -).
4. Baja el soporte LED entre las guías y los nervios, con las tiras mirando al frente${p.diffuser ? ' (antes, baja el difusor contra las guías)' : ''}.
5. Baja la lámina: relieve hacia fuera, cara lisa hacia los LED.
6. Desliza la tapa desde la ${side}, con los dos ganchos delanteros entrando en su ranura, hasta oír el clic del retén.
   La tapa solo entra y sale de lado: no la fuerces hacia arriba ni hacia el frente.

CAMBIAR LA FOTO
Levanta con la uña la lengüeta del retén, desliza la tapa hacia la ${side}, tira de la lengüeta de la lámina
y pon la otra. No hace falta tocar la electrónica.

ANTES DE IMPRIMIR TODO
Imprime las muestras A (guía), B (tramo de tapa) y C (retén) y mide con calibrador.
`;
}

/* ---------- Muestras de encaje ---------- */
// Trozo real de una pieza: lo que cae dentro de la caja [x0, y0, z0, x1, y1, z1], con `marks` muescas para reconocerlo
const cut = (part, bounds, kind, marks = []) => withKernel(k => {
  let solid = k.intersect(k.fromMesh(part.mesh), k.box(bounds));
  if (marks.length) solid = k.subtract(solid, k.union(marks.map(m => k.box(m))));
  return k.toMesh(solid);
}).then(mesh => turn(mesh, kind));

// Esquina de la tapa a todo el fondo (gancho delantero y guía trasera). atEntry: la del retén; si no, la del tope.
async function lidCorner({ litho, box, usb, p, gap, atEntry, marks = 0 }) {
  const { info, parts } = await buildSlideBox({ plate: litho, box: { ...box, lidGap: gap }, holes: [], usb, checks: false });
  const Wo = info.outer[0], D = info.depth, side = (p.openTo === 'left' ? -1 : 1) * (atEntry ? 1 : -1);
  const x = v => side * v, span = (a, b) => [Math.min(x(a), x(b)), Math.max(x(a), x(b))];
  const [x0, x1] = span(Wo / 2 - (atEntry ? 30 : 14), Wo / 2 + 1);
  const bounds = [x0, -10, litho.height - p.engage - 6, x1, D + 1, info.outer[2]];
  const notch = (j, z0, z1, y0, y1) => { const [a, b] = span(Wo / 2 - 8 + 2.5 * j, Wo / 2 - 7 + 2.5 * j); return [a, y0, z0, b, y1, z1]; };
  const list = Array.from({ length: marks }, (_, j) => j);
  return {
    body: await cut(parts.body, bounds, 'flat', list.map(j => notch(j, 0, info.outer[2] + 1, D - 0.6, D + 1))),
    lid: await cut(parts.lid, bounds, 'roof', list.map(j => notch(j, info.lidZ + 1.5, info.lidZ + 3, D - 20, D - 8)))
  };
}

/* Probetas del cierre cautivo: A guía y tapa, B retén lateral, C seguro para una carcasa ya impresa. */
export async function buildClosureKit({ litho, box = {}, lidGaps = [0.15, 0.25, 0.35], keeperGaps = [0.2, 0.35, 0.5] }) {
  const p = { ...BOX_DEFAULTS, ...box };
  const files = [];
  const push = async (name, mesh, description) => files.push({ name: `${name}.3mf`, data: (await threeMf(mesh, name, description)).data, store: true });
  for (const [i, gap] of lidGaps.entries()) {
    const c = await lidCorner({ litho, box, p, gap, atEntry: false, marks: i + 1 });
    await push(`A_guia_${gap}_carcasa`, c.body, `Esquina con gancho delantero y guía trasera, holgura ${gap} mm. ${i + 1} muesca(s).`);
    await push(`A_guia_${gap}_tapa`, c.lid, `Tramo de tapa cautiva, holgura ${gap} mm. ${i + 1} muesca(s).`);
  }
  const latch = await lidCorner({ litho, box, p, gap: p.lidGap, atEntry: true });
  await push('B_reten_carcasa', latch.body, 'Esquina de entrada: gancho, guía y pared donde engancha el retén.');
  await push('B_reten_tapa', latch.lid, `Tramo de tapa con la lengüeta del retén (holgura ${p.lidGap} mm).`);
  for (const gap of keeperGaps) {
    await push(`C_seguro_${gap}_imprimir_2`, turn(await buildKeeper({ gap }), 'side'), `Seguro pegado para la carcasa ya impresa, holgura ${gap} mm. Imprimir 2.`);
  }
  files.push({ name: 'LEEME.txt', data: new TextEncoder().encode(closureGuide(lidGaps, keeperGaps)) });
  return { zipName: 'probetas_cierre_cautivo.zip', zip: await createZip(files), files: files.map(f => f.name) };
}

const closureGuide = (lidGaps, keeperGaps) => `PROBETAS DEL CIERRE CAUTIVO - DiegoDebian
Comprobado solo en el ordenador. Nada de esto se ha impreso todavía.

IMPRESIÓN (AD5X, boquilla 0,4, PLA, capa 0,20, 3 paredes, SIN soportes, como vienen orientadas)

EMPIEZA POR C (carcasa que ya tienes, con su tapa)
Elige una holgura (${keeperGaps.join(' / ')} mm; empieza por ${keeperGaps[1]}) e imprime DOS seguros iguales.
1. Limpia con alcohol la cara frontal de las dos columnas que hay a los lados de la ventana, bajo la tapa.
2. Cierra la tapa hasta el clic.
3. Apoya el seguro contra la cara frontal, pegado al borde lateral, con el labio sobre la tapa.
   Pon un papel doblado entre el labio y la tapa para que no quede apretado.
4. Prueba primero con cinta de doble cara. Si va bien, pega SOLO el pie (la parte plana de abajo, 12 mm)
   con cianoacrilato. Que no caiga pegamento en la tapa ni en la ventana.
5. Espera a que cure y prueba: la tapa debe deslizar de lado y no salir hacia el frente ni hacia arriba.
El pie no tapa la imagen: queda sobre el marco.

A - GUÍA Y TAPA CAUTIVA (diseño nuevo)
Parejas con 1, 2 y 3 muescas: holgura ${lidGaps.join(', ')} mm. Desliza el tramo de tapa de lado.
Debe entrar sin forzar y, una vez puesto, no salir tirando hacia el frente ni hacia arriba, ni torciéndolo.
Anota la pareja que mejor vaya.

B - RETÉN LATERAL
Debe hacer clic, no abrirse al empujar la tapa y soltarse al levantar la lengüeta con la uña.
Ábrelo y ciérralo 30 veces: la lengüeta no debe blanquearse ni partirse.

DESPUÉS
Escribe la holgura ganadora en la aplicación (paso 3, holgura de la tapa) antes de imprimir la carcasa nueva.
La tapa anterior NO sirve con la carcasa nueva, ni la tapa nueva con la carcasa anterior.
`;

export async function buildSamplesKit({ litho, box = {}, holes = [], usb = {}, gaps = [0.2, 0.3, 0.4], lidGaps = [0.15, 0.25, 0.35] }) {
  const p = { ...BOX_DEFAULTS, ...box };
  const files = [];
  const push = async (name, mesh, description) => files.push({ name: `${name}.3mf`, data: (await threeMf(mesh, name, description)).data, store: true });
  const build = extra => buildSlideBox({ plate: litho, box: { ...box, ...extra }, holes: [], usb, checks: false });
  for (const g of gaps) {
    const { info, parts } = await build({ clearance: g });
    const Wo = info.outer[0];
    await push(`A_guia_holgura_${g}`, await cut(parts.body, [-Wo / 2 - 1, -1, -p.wall - 1, -info.slot.width / 2 + 16, info.guideEnd + 1, 28], 'flat'),
      `Esquina de la guía de la lámina, holgura ${g} mm por lado.`);
  }
  const slab = await withKernel(k => k.toMesh(k.union([k.box([0, 0, 0, 30, litho.tMax, 40])])));
  await push('A_lamina_de_prueba', orientForPrint(slab, 'flat'), `Trozo de marco de ${litho.tMax} mm para probar la guía. Imprimir como la litofanía.`);

  // B: esquina de tope (gancho y guía de la tapa). C: esquina de entrada con la lengüeta del retén.
  const corner = (gap, atEntry) => lidCorner({ litho, box, usb, p, gap, atEntry });
  for (const g of lidGaps) {
    const c = await corner(g, false);
    await push(`B_tapa_${g}_carcasa`, c.body, `Tramo de la guía de la tapa, holgura ${g} mm por lado.`);
    await push(`B_tapa_${g}_tapa`, c.lid, `Tramo de tapa para la guía con holgura ${g} mm.`);
  }
  const latch = await corner(p.lidGap, true);
  await push('C_reten_carcasa', latch.body, 'Esquina de entrada: pared donde engancha el retén.');
  await push('C_reten_tapa', latch.lid, `Tramo de tapa con la lengüeta del retén (holgura ${p.lidGap} mm).`);

  const pick = shape => holes.find(h => h.shape === shape) || createHole(shape, 'back');
  for (const [i, g] of gaps.entries()) {
    const test = [{ ...pick('usbc'), x: -18, y: 0, clearance: g }, { ...pick('switch'), x: 14, y: 0, clearance: g }];
    const mesh = await withKernel(k => {
      const sheet = k.box([-34, -13, 0, 34, 13, p.wall]);
      const cuts = [
        ...test.map(h => k.prism(outline(h), -1, p.wall + 1)),
        ...Array.from({ length: i + 1 }, (_, j) => k.box([-30 + 5 * j, 11, -1, -28 + 5 * j, 14, p.wall + 1])) // muescas: 1, 2 o 3
      ];
      return k.toMesh(k.subtract(sheet, k.union(cuts)));
    });
    await push(`D_huecos_holgura_${g}`, mesh, `Huecos USB-C e interruptor con holgura ${g} mm por lado. ${i + 1} muesca(s). Medidas PROVISIONALES.`);
  }
  const size = `${Math.round(litho.width)}x${Math.round(litho.height)}mm`;
  return { zipName: `prueba_encaje_${size}.zip`, zip: await createZip(files), files: files.map(f => f.name) };
}
