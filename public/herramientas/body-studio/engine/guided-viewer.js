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
    pop.innerHTML = `<button type="button" id="dd-parts-close" aria-label="Cerrar la lista de piezas">✕</button><p>¿Qué piezas quiere ver?<small>Solo cambia lo que ve: lo que se imprime no cambia.</small></p>${list.map(p => `<label class="dd-part-row"><input type="checkbox" data-part="${esc(p.id)}"${hidden.has(p.id) ? '' : ' checked'}><span>${esc(p.name)}</span></label>`).join('')}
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
    // El menú vive en <body>, fuera de los contextos de apilamiento del visor y de los paneles: así ningún panel lo tapa ni él tapa nada cuando está cerrado.
    document.body.appendChild(pop);
    // En escritorio el menú cuelga del botón; en pantallas pequeñas es una hoja sobre el pie (lo define el CSS).
    const place = () => {
      if (window.innerWidth < 900) { pop.style.top = pop.style.right = ''; return; }
      const r = button.getBoundingClientRect();
      // A la izquierda de la columna de iconos, para no taparla.
      pop.style.top = Math.max(8, Math.round(Math.min(r.top, window.innerHeight - pop.offsetHeight - 8))) + 'px';
      pop.style.right = Math.max(8, Math.round(window.innerWidth - r.left + 8)) + 'px';
    };
    window.addEventListener('resize', () => { if (!pop.hidden) place(); });
    const setOpen = open => {
      pop.hidden = !open;
      button.setAttribute('aria-expanded', String(open));
      if (open) { render(); place(); }
    };
    button.addEventListener('click', () => setOpen(pop.hidden));
    // Política de eventos: el menú abierto se cierra con un toque fuera de él, con Escape, al cambiar de paso y al abrir otro menú.
    // Cerrado no existe para los eventos (display:none), así que no puede tapar ningún botón.
    document.addEventListener('pointerdown', event => {
      if (pop.hidden || pop.contains(event.target) || button.contains(event.target)) return;
      setOpen(false);
    }, true);
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && !pop.hidden) { setOpen(false); button.focus(); } });
    new MutationObserver(() => { if (!pop.hidden) setOpen(false); }).observe(document.body, { attributes: true, attributeFilter: ['data-dd-screen', 'data-dd-detail', 'data-dd-more', 'data-dd-tech', 'data-dd-editing', 'data-dd-textedit'] });
    document.addEventListener('toggle', event => { if (event.target.tagName === 'DETAILS' && event.target.open && !pop.hidden) setOpen(false); }, true);
    pop.addEventListener('change', event => {
      const id = event.target.dataset?.part;
      if (!id) return;
      if (event.target.checked) hidden.delete(id); else hidden.add(id);
      apply();
      render();
    });
    pop.addEventListener('click', event => {
      if (event.target.id === 'dd-parts-all') showAll();
      if (event.target.id === 'dd-parts-close') { setOpen(false); button.focus(); }
    });
    root.__ddPartsBuilt = () => { render(); };
    render();
  }

  root.__ddViewer = { init, showAll, close: () => { const p = document.getElementById('dd-parts-pop'); if (p && !p.hidden) document.getElementById('dd-parts-toggle').click(); }, hiddenIds: () => [...hidden], isHidden };
})(window);
