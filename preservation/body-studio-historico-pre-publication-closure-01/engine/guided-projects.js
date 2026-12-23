/* Proyectos: copia descargable siempre disponible, aviso antes de reemplazar un proyecto con cambios sin guardar
 * y copia de seguridad del proyecto anterior en este navegador. Todo es local: sin servidor, cuentas ni nube.
 * Límite honesto: el navegador puede borrar sus datos (limpiar caché, otro dirección web, modo privado). Solo el archivo .json descargado es una copia segura. */
(function (root) {
  'use strict';
  const $ = id => document.getElementById(id);
  const api = () => root.App.__body01;
  const KEY_SIG = 'dd_body_studio_saved_sig';           // firma del proyecto en la última descarga, apertura o inicio limpio
  const KEY_PREV = 'quyca_body_studio_previous';        // hasta 3 proyectos reemplazados
  const KEY_AUTO = 'quyca_body_studio_autosave';
  const MAX_PREV = 3;
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const read = key => { try { return localStorage.getItem(key); } catch (e) { return null; } };
  const write = (key, value) => { try { localStorage.setItem(key, value); return true; } catch (e) { return false; } };

  const hash = text => { let h = 5381; for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0; return `${h >>> 0}:${text.length}`; };
  const signature = () => hash(api().getStateJSON());
  const markSaved = () => write(KEY_SIG, signature());
  // Un proyecto vacío (carcasa limpia sin nada añadido) no tiene nada que perder.
  const substantial = st => Boolean(st.components?.length || st.holes?.length || st.screwlessMounts?.length || st.references?.length || st.labels?.items?.length || st.keyringAnchors?.length);
  function isDirty() {
    const saved = read(KEY_SIG);
    if (saved === null) return substantial(api().getState());
    return saved !== signature();
  }

  /* ---------- copia de seguridad del proyecto anterior ---------- */
  function previous() {
    try { const list = JSON.parse(read(KEY_PREV) || '[]'); return Array.isArray(list) ? list : []; } catch (e) { return []; }
  }
  function keepPrevious() {
    const st = api().getState();
    if (!substantial(st)) return false;
    const json = api().getStateJSON();
    if (previous()[0]?.json === json) return true;
    let list = [{ name: st.projectName || 'Proyecto', at: Date.now(), json }, ...previous()].slice(0, MAX_PREV);
    while (list.length && !write(KEY_PREV, JSON.stringify(list))) list = list.slice(0, -1); // sin espacio: se descartan las copias más viejas
    return list.length > 0;
  }
  const when = at => new Date(at).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' });

  /* ---------- descarga de la copia ---------- */
  let originalExport = null;
  async function downloadCopy() {
    try {
      await originalExport();
      markSaved();
      return true;
    } catch (error) {
      // Si los modelos importados no se pueden leer, se descarga igualmente el proyecto sin ellos y se dice.
      try {
        const blob = new Blob([api().getStateJSON()], { type: 'application/json' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `${(api().getState().projectName || 'proyecto').replace(/[^a-z0-9_-]/gi, '_')}.json`;
        document.body.appendChild(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 4000);
        markSaved();
        root.App.toast('Se descargó el proyecto sin los modelos 3D importados: el navegador no pudo leerlos.', 'warn');
        return true;
      } catch (second) {
        root.App.toast(`No se pudo descargar la copia: ${second.message || error.message}`, 'err');
        return false;
      }
    }
  }

  /* ---------- confirmación antes de reemplazar ---------- */
  let dialog = null, pending = null;
  function build() {
    if (dialog) return;
    dialog = document.createElement('div');
    dialog.id = 'dd-confirm';
    dialog.hidden = true;
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'dd-confirm-title');
    dialog.innerHTML = `<div class="dd-confirm-card">
      <h2 id="dd-confirm-title">Tiene cambios sin guardar</h2>
      <p>Si continúa, este proyecto se reemplaza. Puede descargar una copia ahora para conservarlo.</p>
      <button type="button" class="dd-btn primary" data-confirm="save">⬇ Descargar copia y continuar</button>
      <button type="button" class="dd-btn" data-confirm="discard">Continuar sin guardar</button>
      <button type="button" class="dd-btn quiet" data-confirm="cancel">Cancelar</button>
      <small>Este navegador también guarda una copia del proyecto anterior, pero solo el archivo descargado es una copia segura.</small>
      <p class="dd-confirm-error" role="alert" hidden></p></div>`;
    dialog.addEventListener('click', async event => {
      const button = event.target.closest('[data-confirm]');
      if (!button || !pending) return;
      const choice = button.dataset.confirm;
      if (choice === 'save') {
        button.disabled = true;
        const ok = await downloadCopy();
        button.disabled = false;
        if (!ok) { const e = dialog.querySelector('.dd-confirm-error'); e.textContent = 'No se pudo descargar la copia. Elija otra opción o cancele.'; e.hidden = false; return; }
      }
      finish(choice !== 'cancel');
    });
    dialog.addEventListener('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); finish(false); } });
    document.body.appendChild(dialog);
  }
  function finish(answer) {
    const resolve = pending;
    pending = null;
    dialog.hidden = true;
    resolve?.(answer);
  }
  // Devuelve true si se puede reemplazar el proyecto (sin cambios, guardado o descartado a propósito).
  function confirmReplace() {
    if (!isDirty()) return Promise.resolve(true);
    build();
    if (pending) finish(false);
    dialog.querySelector('.dd-confirm-error').hidden = true;
    dialog.hidden = false;
    dialog.querySelector('[data-confirm="save"]').focus();
    return new Promise(resolve => { pending = resolve; });
  }

  /* ---------- recuperar el proyecto anterior ---------- */
  async function restorePrevious(index) {
    const entry = previous()[index];
    if (!entry) return false;
    const ok = await root.ReferenceModels.openProject(entry.json);
    if (ok !== false) root.App.toast(`Se recuperó «${entry.name}».`, 'ok');
    return ok !== false;
  }

  function init() {
    build();
    const RM = root.ReferenceModels, open = RM.openProject;
    // Todo reemplazo de proyecto (archivo, modelo QUYCA, recuperar) pasa por aquí: confirma, guarda copia y fija el nuevo punto de partida.
    RM.openProject = async (...args) => {
      // Un archivo que no es un proyecto se rechaza antes de preguntar nada.
      let project; try { project = JSON.parse(args[0]); } catch (e) { throw new Error('El archivo no es un proyecto válido (no se puede leer).'); }
      if (!project?.components || !project?.dfm) throw new Error('El archivo no es un proyecto de Body Studio.');
      if (!(await confirmReplace())) return false;
      keepPrevious();
      await open(...args);
      await api().whenIdle();
      markSaved();
      return true;
    };
    const newProject = root.App.newProject;
    root.App.newProject = (...args) => { keepPrevious(); const out = newProject(...args); api().whenIdle().then(markSaved); return out; };
    originalExport = root.App.exportProjectJSON;
    root.App.exportProjectJSON = downloadCopy;
    // Un inicio limpio o un modelo recién abierto es el nuevo punto de partida: no cuenta como «cambios sin guardar».
    const reset = api().resetHistory;
    api().resetHistory = (...args) => { const out = reset?.(...args); markSaved(); return out; };
    if (root.__ddAutosaveUnreadable) { root.App.toast('No se pudo leer el guardado anterior de este navegador. Se conservó aparte; no se borró.', 'warn'); markSaved(); } // el proyecto de ejemplo que lo reemplaza no es trabajo suyo
    document.addEventListener('click', event => { if (event.target.closest('[data-dd-download]')) { event.preventDefault(); downloadCopy(); } });
    // Si el navegador no puede guardar solo (espacio lleno, modo privado), se dice una vez: la copia descargada es la única segura.
    root.addEventListener('dd-autosave-failed', () => { if (!init.warned) { init.warned = true; root.App.toast('El navegador no puede guardar solo este proyecto. Descargue una copia (.json).', 'warn'); } });
    // Cerrar o recargar con cambios sin guardar: el navegador pregunta antes (no en pruebas automáticas).
    root.addEventListener('beforeunload', event => { if (!navigator.webdriver && shouldWarnOnLeave()) { event.preventDefault(); event.returnValue = ''; } });
  }
  const shouldWarnOnLeave = () => { try { return isDirty() && substantial(api().getState()); } catch (e) { return false; } };

  root.__ddProjects = {
    init, confirmReplace, isDirty, markSaved, downloadCopy, keepPrevious, restorePrevious, previous, when, esc,
    shouldWarnOnLeave, leaveGuardActive: () => !navigator.webdriver
  };
})(typeof window !== 'undefined' ? window : globalThis);
