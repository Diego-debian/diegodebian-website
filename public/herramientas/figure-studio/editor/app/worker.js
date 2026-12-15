/* Web Worker: geometría fuera del hilo de la interfaz. Cancelar = terminar el worker. */
/* global importScripts, Tasks */
importScripts('../vendor/clipper.js', '../vendor/jszip.min.js', '../nucleo/pf2.js', '../nucleo/modular.js', '../nucleo/hibrido.js',
  '../nucleo/seleccion.js', '../nucleo/proyecto-hibrido.js', '../nucleo/filamentos.js', '../nucleo/detalles.js', '../nucleo/producto.js', 'tareas.js');
const engine = Tasks.load(async url => { const r = await fetch('../' + url); if (!r.ok) throw new Error('No se pudo leer ' + url); return r.text(); });
self.onmessage = async ({ data: { id, op, args } }) => {
  try { self.postMessage({ id, value: await Tasks.run(await engine, op, args) }); }
  catch (e) { self.postMessage({ id, error: e.message }); }
};
