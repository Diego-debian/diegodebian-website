/* UX 04 — visibilidad individual de las piezas en el visor del asistente.
   Es solo presentación: no toca la geometría, la validación, el proyecto guardado ni las exportaciones.
   Las piezas ocultas se recuerdan aquí (en memoria) y se reaplican en cada reconstrucción. */
(function (root) {
  'use strict';
  const hidden = new Set();
  let built = false;

  const parts = () => (root.App?.__body01?.getParts?.() || []);
  // Las tintas de texto siguen a su tapa: ocultar la tapa oculta también su rótulo.
  const physical = () => parts().filter(p => !p.ink && !p.overlay);
  const isHidden = id => {
    if (hidden.has(id)) return true;
    const part = parts().find(p => p.id === id);
    return Boolean(part && part.host && hidden.has(part.host));
  };
  root.__ddViewHidden = isHidden;

  const esc = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function apply() { root.App?.__body01?.applyPartVisibility?.(); }

  function render() {
    const button = document.getElementById('dd-parts-toggle'), pop = document.getElementById('dd-parts-pop');
    if (!button || !pop) return;
    const list = physical();
    const gone = list.filter(p => hidden.has(p.id)).length;
    button.textContent = gone ? `Piezas (${gone} oculta${gone > 1 ? 's' : ''})` : 'Piezas';
    button.classList.toggle('on', gone > 0);
    const focused = pop.contains(document.activeElement) ? document.activeElement.dataset?.part : null;
    pop.innerHTML = `<p>¿Qué piezas quiere ver?<small>Solo cambia lo que ve: lo que se imprime no cambia.</small></p>${list.map(p => `<label class="dd-part-row"><input type="checkbox" data-part="${esc(p.id)}"${hidden.has(p.id) ? '' : ' checked'}><span>${esc(p.name)}</span></label>`).join('')}
      <button type="button" class="dd-btn" id="dd-parts-all"${gone ? '' : ' disabled'}>Mostrar todas</button>`;
    if (focused) pop.querySelector(`[data-part="${CSS.escape(focused)}"]`)?.focus();
  }

  function showAll() { hidden.clear(); apply(); render(); }

  function init() {
    if (built) return;
    const corner = document.querySelector('#dd-views .dd-corner');
    if (!corner) return;
    built = true;
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'dd-parts-toggle';
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', 'dd-parts-pop');
    corner.insertBefore(button, corner.firstChild.nextSibling);
    const pop = document.createElement('div');
    pop.id = 'dd-parts-pop';
    pop.hidden = true;
    corner.parentElement.appendChild(pop);
    button.addEventListener('click', () => {
      pop.hidden = !pop.hidden;
      button.setAttribute('aria-expanded', String(!pop.hidden));
      if (!pop.hidden) render();
    });
    pop.addEventListener('change', event => {
      const id = event.target.dataset?.part;
      if (!id) return;
      if (event.target.checked) hidden.delete(id); else hidden.add(id);
      apply();
      render();
    });
    pop.addEventListener('click', event => { if (event.target.id === 'dd-parts-all') showAll(); });
    root.__ddPartsBuilt = () => { render(); };
    render();
  }

  root.__ddViewer = { init, showAll, hiddenIds: () => [...hidden], isHidden };
})(window);
