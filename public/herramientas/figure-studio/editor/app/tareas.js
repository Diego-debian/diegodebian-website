/* Operaciones largas del núcleo, iguales dentro del Web Worker o (sin soporte) en la página. Sin DOM.
 * Reciben copias: el proyecto de la interfaz solo cambia cuando ella aplica el resultado. */
(function (root) {
  'use strict';
  async function load(read) {
    const E = root.PF2.loadEngine(await read('nucleo/motor-original.html'), await read('nucleo/pf01-core.js'), root.ClipperLib);
    return { E, cavity: root.Hybrid.loadCavityEngine(E, await read('motores/puzzle/index.html')) };
  }
  async function png({ w, h, rgba }) {
    const c = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
    c.getContext('2d').putImageData(new ImageData(rgba, w, h), 0, 0);
    return c.convertToBlob ? c.convertToBlob({ type: 'image/png' }) : new Promise(ok => c.toBlob(ok));
  }
  const ops = {
    // extrae; si la forma choca con otra cavidad, el borde o un agujero, añade una propuesta de recorte (sin aplicarla)
    extract({ E, cavity }, { source, project, selection, options }) {
      const r = root.HybridProject.extract(E, cavity, source, project, selection, options);
      if (!r.ok && r.conflict) r.fix = root.HybridProject.proposeFix(E, cavity, source, project, selection);
      return r;
    },
    build({ E, cavity }, { ctx, files }) {
      return root.Product.build(E, cavity, ctx, { files: files ? { JSZip: root.JSZip, png, type: 'blob' } : null });
    }
  };
  const run = async (engine, op, args) => {
    const M = root.Modular;
    M.FILAMENTS.length = 0; M.FILAMENTS.push(...args.filaments);
    return ops[op](engine, args);
  };
  root.Tasks = { load, run };
})(typeof window !== 'undefined' ? window : globalThis);
