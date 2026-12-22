/* Pantalla inicial: carcasa nueva, proyecto guardado y, si están instaladas, plantillas.
 * Abrir una plantilla siempre carga una COPIA (los originales viven en su propio archivo y nunca se escriben). */
(function (root) {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const api = () => root.App.__body01;
  const DRAWING = { circular_threaded: '<circle cx="32" cy="32" r="23"/>', square: '<rect x="12" y="10" width="40" height="44" rx="10"/>' };
  let el = null, first = false, busy = false, problem = '', view = 'main', busyText = '';

  function build() {
    if (el) return;
    el = document.createElement('section');
    el.id = 'dd-start';
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Empezar');
    el.addEventListener('click', onClick);
    document.body.appendChild(el);
    // Si se elige un archivo desde cualquier botón «Abrir», esta pantalla ya no hace falta.
    $('file-open-json')?.addEventListener('change', event => { if (event.target.files?.length) hide(); });
  }

  const PRIVACY = 'Tus diseños se guardan en este navegador. Descarga una copia para conservarlos o abrirlos en otro dispositivo.';
  const site = () => root.DD_SITE || {};
  const homeLink = () => (site().homeUrl ? `<a class="dd-start-home" href="${esc(site().homeUrl)}">← Volver a ${esc(site().homeLabel || 'diegodebian.online')}</a>` : '');

  function actionCard(id, icon, title, text, extra = '') {
    return `<button type="button" class="dd-start-action${extra}" id="${id}"><svg viewBox="0 0 64 64" aria-hidden="true">${icon}</svg><span class="dd-start-text"><b>${title}</b><span>${text}</span></span></button>`;
  }

  // Sin plantillas instaladas (p. ej. en la versión pública) no se muestra la tarjeta: nunca una opción vacía.
  const hasModels = () => Boolean(root.__ddModels?.list().length);

  function mainView() {
    const keep = first ? '' : actionCard('dd-start-keep', '<path d="M14 32h30M32 18l14 14-14 14"/>', 'Continuar mi proyecto', `Volver a «${esc(api().getState().projectName || 'Mi carcasa')}» tal como está.`, ' quiet');
    return `<h1>¿Qué quiere hacer?</h1>
      <p class="dd-start-lead">Diseñe una carcasa a su medida, paso a paso.</p>
      ${problem ? `<div class="dd-alert" role="alert"><p>${esc(problem)}</p></div>` : ''}
      <div class="dd-start-list">
        ${actionCard('dd-start-new', '<path d="M32 12v40M12 32h40"/>', 'Crear una carcasa nueva', 'Empieza vacía: usted elige la forma, el tamaño y lo que lleva dentro.', ' primary')}
        <div class="dd-start-two${hasModels() ? '' : ' one'}">
          ${actionCard('dd-start-open', '<path d="M10 20h18l4 6h22v24H10z"/>', 'Abrir proyecto guardado', 'Un archivo .json que descargó antes.')}
          ${hasModels() ? actionCard('dd-start-templates', '<rect x="12" y="10" width="40" height="44" rx="8"/><path d="M22 24h20M22 34h20M22 44h12"/>', 'Usar una plantilla', 'Un modelo ya armado que se abre como copia.') : ''}
        </div>
        ${keep}
      </div>
      ${previousHtml()}`;
  }

  function templatesView() {
    const models = root.__ddModels ? root.__ddModels.list() : [];
    return `<button type="button" class="dd-btn quiet dd-start-back" id="dd-start-back">← Volver</button>
      <h1>Elija una plantilla</h1>
      <p class="dd-start-lead">Se abre una copia para modificar. El modelo original no cambia nunca.</p>
      ${problem ? `<div class="dd-alert" role="alert"><p>${esc(problem)}</p></div>` : ''}
      <div class="dd-start-list">
        ${models.map(m => `<button type="button" class="dd-start-action dd-tpl" data-model="${esc(m.id)}"><svg viewBox="0 0 64 64" aria-hidden="true">${DRAWING[m.shape] || ''}</svg><span class="dd-start-text"><b>${esc(m.name)}</b><span>${esc(m.summary)}</span>${m.pending ? '<em class="dd-pending">Pendiente de identificar: todavía no se confirmó que sea el modelo oficial.</em>' : ''}</span></button>`).join('')}
      </div>`;
  }

  function render() {
    const body = busy
      ? `<div class="dd-start-busy" role="status" aria-live="polite"><i class="dd-spin" aria-hidden="true"></i><b>${esc(busyText)}</b><span>Un momento, no cierre esta pantalla.</span></div>`
      : view === 'templates' ? templatesView() : mainView();
    el.innerHTML = `<div class="dd-start-wrap">
      <header class="dd-start-brand"><img src="./assets/brand/diegodebian-claro.png" alt="DiegoDebian"><i></i><b>Body Studio</b></header>
      ${body}
      <footer class="dd-start-foot"><p>${PRIVACY}</p>${homeLink()}</footer></div>`;
  }

  // Proyectos reemplazados que este navegador aún conserva: se pueden recuperar desde aquí.
  function previousHtml() {
    const list = root.__ddProjects?.previous() || [];
    if (!list.length) return '';
    return `<div class="dd-start-prev"><b>Proyectos anteriores en este navegador</b>${list.map((p, i) => `<button type="button" class="dd-btn" data-previous="${i}"${busy ? ' disabled' : ''}>↶ ${esc(p.name)} · ${esc(root.__ddProjects.when(p.at))}</button>`).join('')}<small>Solo el archivo .json descargado es una copia segura.</small></div>`;
  }

  function show(options = {}) {
    build();
    first = Boolean(options.first);
    busy = false;
    problem = '';
    view = 'main';
    render();
    el.hidden = false;
    document.body.setAttribute('data-dd-start', '');
    el.scrollTop = 0;
    el.querySelector('button:not([disabled])')?.focus();
  }

  function hide() {
    if (!el) return;
    el.hidden = true;
    document.body.removeAttribute('data-dd-start');
  }

  async function openModel(id) {
    const copy = root.__ddModels?.copy(id);
    if (!copy) return;
    busy = true; busyText = 'Abriendo la plantilla…'; problem = ''; render();
    try {
      const opened = await root.ReferenceModels.openProject(JSON.stringify(copy));
      if (opened === false) { busy = false; view = 'templates'; render(); return; } // el usuario canceló: su proyecto sigue igual
      await api().whenIdle();
      const status = api().getBuildStatus();
      if (status.failed) throw new Error(status.failure?.message || 'no se pudo construir la carcasa');
      api().resetHistory?.();
      root.__ddScreens.reset?.();
      root.__ddViewer?.showAll();
      root.__ddGuidedBuilder.goToStep('shape');
      root.__ddGuidedBuilder.requestFit?.();
      busy = false;
      hide();
      root.App.toast(`Se abrió una copia: «${copy.projectName}». El modelo original no cambia.`, 'ok');
    } catch (error) {
      busy = false;
      problem = `No se pudo abrir el modelo: ${error.message}`;
      view = 'templates';
      render();
    }
  }

  async function newProject() {
    if (first) return hide();
    if (!(await root.__ddProjects.confirmReplace())) return; // cancelar deja todo como estaba
    hide();
    root.App.newProject();
  }

  async function openPrevious(index) {
    busy = true; busyText = 'Recuperando su proyecto…'; render();
    const ok = await root.__ddProjects.restorePrevious(index);
    busy = false;
    if (ok) { await api().whenIdle(); root.__ddGuidedBuilder.goToStep('shape'); root.__ddGuidedBuilder.requestFit?.(); hide(); } else render();
  }

  function onClick(event) {
    const button = event.target.closest('button');
    if (!button || busy) return;
    if (button.dataset.model) openModel(button.dataset.model);
    else if (button.id === 'dd-start-templates') { view = 'templates'; problem = ''; render(); el.scrollTop = 0; el.querySelector('#dd-start-back')?.focus(); }
    else if (button.id === 'dd-start-back') { view = 'main'; problem = ''; render(); el.querySelector('#dd-start-new')?.focus(); }
    else if (button.dataset.previous !== undefined) openPrevious(Number(button.dataset.previous));
    else if (button.id === 'dd-start-new') newProject();
    else if (button.id === 'dd-start-open') $('file-open-json').click();
    else if (button.id === 'dd-start-keep') hide();
  }

  root.__ddStart = { init: build, show, hide, isOpen: () => Boolean(el && !el.hidden) };
})(typeof window !== 'undefined' ? window : globalThis);
