/* PREVENTIVE-CONSTRAINTS-01: un único aviso con salidas explícitas y límites compartidos por los controles de medida.
   Nada se cambia sin que el usuario pulse un botón. */
(function (root) {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const api = () => root.App?.__body01;
  const AXIS = { width: 'ancho', height: 'alto', depth: 'profundidad' };
  const INPUTS = {
    width: '#dd-screen input[data-field="size-w"],#r01-dim-w', height: '#dd-screen input[data-field="size-h"],#r01-dim-h',
    depth: '#dd-screen input[data-field="size-d"],#r01-dim-d', wall: '#dd-screen input[data-field="size-wall"],#r01-dim-wall'
  };
  const STAGES = [[/^Argolla/, 'keyrings', 'Revisar argollas'], [/^(Soporte|Anclaje|Pasador)/, 'supports', 'Revisar soportes'], [/^(Cierre|Unión)/, 'closure', 'Revisar el cierre']];
  const STEP = { width: 1, height: 1, depth: 1, wall: 0.2 };
  let shown = '', limitsKey = '', limits = {}, queued = false, asked = null;

  const stateNow = () => JSON.parse(api().getStateJSON());

  // Estado que el usuario está pidiendo: el proyecto más lo pendiente.
  function requested() {
    const state = stateNow(), pending = api().getPending();
    if (pending) root.DDConstraints.apply(state, pending.changes);
    return state;
  }

  // Ancho máximo por debajo del actual con el que los imanes vuelven a tocar (proyectos que ya llegan sueltos).
  function reducedWidth(rules, state) {
    const loose = w => { const next = structuredClone(state); next.enclosure.width = w; return rules.definitive(next).some(i => i.type === 'attach'); };
    const min = Math.ceil(rules.minimums(state).width * 100) / 100, value = Number(state.enclosure.width);
    if (!(value > min) || loose(min)) return null;
    let good = min, bad = value;
    for (let n = 0; n < 14; n++) { const mid = (good + bad) / 2; if (loose(mid)) bad = mid; else good = mid; }
    return Math.floor(good * 10) / 10;
  }

  function model() {
    const status = api().getBuildStatus(), pending = api().getPending();
    if (!pending && !status.failed) return null;
    const rules = api().getRules(), state = requested(), report = rules.evaluate(state);
    const known = report.issues.filter(i => i.definitive || status.failed);
    const dims = known.filter(i => i.kind === 'dimension'), magnets = known.filter(i => i.kind === 'magnets');
    const loose = magnets.filter(i => i.type === 'attach').length;
    const failure = status.failure?.message || '';
    const lines = [], buttons = [];
    let title;
    if (dims.length) {
      title = 'Los componentes no caben.';
      lines.push(dims.map(d => `${d.name} ${d.value} mm; hacen falta ${d.suggested} mm.`).join(' '));
      buttons.push(['data-dim-fix', `Ajustar ${dims.map(d => `${AXIS[d.axis]} a ${d.suggested}`).join(', ')} mm`], ['data-dim-go', 'Medidas']);
    }
    if (magnets.length) {
      title ||= loose ? 'Los imanes no quedan sujetos.' : 'El cierre de imanes no es válido.';
      lines.push(loose ? `${loose} ${loose === 1 ? 'imán no toca' : 'imanes no tocan'} la pared de la carcasa.` : magnets.map(i => i.message).slice(0, 2).join(' '));
      if (!dims.length && loose && rules.relocate(state)) buttons.push(['data-fix-magnets', 'Recolocar imanes']);
      if (!dims.length && loose && !pending) {
        const width = reducedWidth(rules, state);
        if (width !== null) buttons.push(['data-max-width', `Reducir el ancho a ${width} mm`, width]);
      }
      buttons.push(['data-fix-screws', 'Usar tornillos']);
    }
    if (pending && !report.issues.some(i => i.definitive)) {
      title = 'Ya se puede aplicar el cambio pendiente.';
      buttons.unshift(['data-apply-pending', 'Aplicar cambio']);
    }
    if (!title) {
      title = 'No se pudo construir la carcasa.';
      lines.push(failure);
      for (const [pattern, key, label] of STAGES) if (pattern.test(failure)) buttons.push([`data-go="${key}"`, label]);
      buttons.push(['data-retry', 'Reintentar']);
    }
    let reason = '', loss = '';
    if (pending) {
      reason = title;
      title = 'Cambio pendiente: no se ha aplicado ni guardado.';
      loss = 'Se perderá si recarga o cierra.';
      buttons.push(['data-discard', 'Descartar']);
    } else if (api().canUndoFailedChange()) buttons.unshift(['data-undo-change', 'Deshacer este cambio']);
    const detail = pending ? rules.message(known) : failure;
    return { title, reason, lines, loss, buttons, detail, pending: Boolean(pending) };
  }

  function render() {
    const banner = $('r01-build-failure');
    if (!banner || !api()) return;
    const data = model();
    let box = banner.querySelector('.dd-conflict');
    if (!data) { shown = ''; box?.remove(); banner.classList.remove('dd-dim', 'dd-pending-card'); if (!api().getBuildStatus().failed) banner.classList.add('hidden'); return; }
    banner.classList.remove('hidden');
    banner.classList.add('dd-dim');
    banner.classList.toggle('dd-pending-card', data.pending);
    const html = `<p role="status"><b>${esc(data.title)}</b> ${esc(data.reason)} <span class="dd-why">${data.lines.map(esc).join(' ')}</span> ${esc(data.loss)}</p>
      <div>${data.buttons.map(([attr, label, value]) => `<button type="button" ${attr}${value === undefined ? '' : `="${value}"`}>${esc(label)}</button>`).join('')}</div>
      ${data.detail ? `<details><summary>Detalle</summary><p>${esc(data.detail)}</p></details>` : ''}`;
    if (!box) { box = document.createElement('div'); box.className = 'dd-conflict'; banner.appendChild(box); shown = ''; }
    if (html !== shown) box.innerHTML = shown = html;
  }

  // La corrección se aplica sobre lo pendiente si lo hay; si no, sobre el proyecto.
  function change(mutator) {
    if (api().getPending()) api().applyPending(mutator);
    else api().edit(mutator);
    root.__ddGuidedBuilder?.requestFit?.();
  }

  function onClick(event) {
    const apply = event.target.closest('[data-limit-apply]');
    if (apply) {
      const data = explanation(apply.dataset.limitApply, Number(apply.dataset.limitDir));
      asked = null;
      if (data?.mutate) change(data.mutate);
      return root.__ddScreens?.refresh?.();
    }
    const button = event.target.closest('#r01-build-failure .dd-conflict button');
    if (!button) return;
    const rules = api().getRules(), has = name => button.hasAttribute(name);
    if (has('data-dim-go')) return root.__ddGuidedBuilder?.goToStep('size');
    if (has('data-go')) return root.__ddGuidedBuilder?.goToStep(button.getAttribute('data-go'));
    if (has('data-retry')) return root.App.retryLastBuild();
    if (has('data-discard')) api().discardPending();
    else if (has('data-undo-change')) api().undoFailedChange();
    else if (has('data-apply-pending')) change();
    else if (has('data-dim-fix')) {
      const dims = rules.evaluate(requested()).issues.filter(i => i.kind === 'dimension');
      change(n => { n.enclosure.sizeMode = 'explicit'; for (const d of dims) n.enclosure[d.axis] = d.suggested; });
    } else if (has('data-fix-magnets')) {
      const positions = rules.relocate(requested());
      if (positions) change(n => { n.squareClosure.magnets.positions = structuredClone(positions); });
    } else if (has('data-max-width')) {
      const width = Number(button.getAttribute('data-max-width'));
      change(n => { n.enclosure.width = width; });
    } else if (has('data-fix-screws')) change(n => rules.useScrews(n));
    // El asistente repinta la pantalla abierta con los valores resultantes.
    root.__ddScreens?.refresh?.();
  }

  /* ---------- Límites dinámicos en los controles de medida ---------- */
  function applyLimits() {
    if (!api()) return;
    const inputs = Object.entries(INPUTS).map(([key, selector]) => [key, [...document.querySelectorAll(selector)]]);
    if (!inputs.some(([, list]) => list.length)) return;
    const json = api().getStateJSON();
    if (json !== limitsKey) { limitsKey = json; limits = api().getRules().limits(JSON.parse(json)); }
    for (const [key, list] of inputs) for (const input of list) {
      let changed = false;
      for (const [name, value] of [['ddLo', limits[key]?.lo], ['ddHi', limits[key]?.hi]]) {
        const next = value === null || value === undefined ? undefined : String(value);
        if (input.dataset[name] === next) continue;
        if (next === undefined) delete input.dataset[name]; else input.dataset[name] = next;
        changed = true;
      }
      if (changed) root.DDSliders?.refresh(input);
    }
  }

  /* ---------- Por qué un control no puede seguir ---------- */
  const keyOf = input => Object.keys(INPUTS).find(key => input.matches(INPUTS[key]));
  const staticText = (input, dir) => `Es el ${dir > 0 ? 'máximo' : 'mínimo'} que permite este control: ${Number(Number(input.value).toFixed(2))} ${root.DDSliders?.info(input)?.unit || 'mm'}.`;
  const explanation = (key, dir) => api().getRules().explain(stateNow(), key, dir, STEP[key], limits[key]?.[dir > 0 ? 'hi' : 'lo']);

  function announce(text) {
    let live = $('dd-live');
    if (!live) {
      live = document.createElement('div');
      live.id = 'dd-live';
      live.setAttribute('role', 'status');
      live.setAttribute('aria-live', 'polite');
      document.body.appendChild(live);
    }
    live.textContent = '';
    setTimeout(() => { live.textContent = text; }, 30);
  }

  // Una explicación bajo el control: la de la pared en su tope está siempre; las demás, tras pulsar − / +.
  function renderLimits() {
    if (!api()) return;
    const blocked = api().getPending() || api().getBuildStatus().failed;
    for (const [key, selector] of Object.entries(INPUTS)) for (const input of document.querySelectorAll(selector)) {
      const anchor = input.closest('.dd-stepper') || (input.nextElementSibling?.classList.contains('dd-slider-ui') ? input.nextElementSibling : input);
      let box = anchor.nextElementSibling?.matches(`.dd-limit[data-limit-for="${key}"]`) ? anchor.nextElementSibling : null;
      const value = Number(input.value), hi = limits[key]?.hi;
      let dir = 0;
      if (asked?.key === key && Math.abs(asked.value - value) < 1e-9) dir = asked.dir;
      else if (key === 'wall' && hi !== null && hi !== undefined && value >= hi - 1e-6) dir = 1;
      let data = !blocked && dir ? explanation(key, dir) : null;
      if (!data && !blocked && dir && asked?.key === key) data = { text: staticText(input, dir) };
      if (!data) { box?.remove(); continue; }
      const html = `<p>${esc(data.text)}</p>${data.label ? `<button type="button" data-limit-apply="${key}" data-limit-dir="${dir}">${esc(data.label)}</button>` : ''}`;
      if (!box) { box = document.createElement('div'); box.className = 'dd-limit'; box.dataset.limitFor = key; anchor.after(box); }
      if (box.__html !== html) box.innerHTML = box.__html = html;
    }
  }

  function onLimit(event) {
    const input = event.target, dir = event.detail.dir, key = keyOf(input);
    if (api().getPending()) return;
    if (!key) { const text = staticText(input, dir); root.DDSliders?.note(input, text); return announce(text); }
    asked = { key, dir, value: Number(input.value) };
    applyLimits();
    renderLimits();
    announce(explanation(key, dir)?.text || staticText(input, dir));
  }

  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; render(); applyLimits(); renderLimits(); });
  }

  function start() {
    document.addEventListener('click', onClick);
    document.addEventListener('dd-limit', onLimit);
    root.addEventListener('body-status', () => { if (!api()?.getPending()) root.DDSliders?.clearPending(); schedule(); });
    root.addEventListener('body-build-settled', schedule);
    // Los paneles se vuelven a dibujar: sus controles reciben los límites en cuanto aparecen.
    new MutationObserver(records => { if (records.some(r => r.addedNodes.length)) schedule(); }).observe(document.body, { childList: true, subtree: true });
    schedule();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})(window);
