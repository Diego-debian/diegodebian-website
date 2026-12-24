/* BODY-STABILITY-01B: ningún valor numérico de diseño se escribe con teclado.
   Todo `input[type=number]` (y los campos de texto con inputmode="decimal") se convierte, en el mismo elemento, en un deslizador
   táctil con nombre, valor, unidad, mínimo, máximo y botones − / +, con un campo editable para escribir la medida exacta.
   - El elemento es el mismo: sus escuchas (`input`/`change`) y su identidad siguen intactas; solo cambia el control.
   - No se redondea nada guardado: el deslizador usa step="any" y el paso solo se aplica a lo que el usuario mueve.
     Un valor guardado fuera del rango previsto amplía el rango en lugar de recortarse.
   - Los campos de texto libre (nombre del proyecto, texto de la carcasa) no se tocan. */
(function (root) {
  'use strict';
  const SELECTOR = 'input[type="number"],input[inputmode="decimal"]:not([type="range"]):not(.dd-sl-field)';
  const NUMBER = /^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/;
  const LIMITS = new Map(), NOTES = new Map();
  // Valores escritos que la aplicación ha dejado pendientes: se siguen viendo en su campo hasta que se resuelvan.
  const PENDING = new Map();
  const pendingSerial = () => root.App?.__body01?.getPending?.()?.serial ?? 0;
  // Límites del diseño actual (data-dd-lo / data-dd-hi). Se puede volver hacia dentro desde fuera, nunca alejarse más.
  const bound = (el, value) => { const n = el.dataset[value]; return n === undefined ? NaN : Number(n); };
  const within = (el, next, current) => {
    const lo = bound(el, 'ddLo'), hi = bound(el, 'ddHi');
    if (next < lo && next < current) return Math.min(current, lo);
    if (next > hi && next > current) return Math.max(current, hi);
    return next;
  };
  const NOTE_MS = 8000;
  const nativeValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');

  const decimals = step => { const s = String(step); const i = s.indexOf('.'); return i < 0 ? 0 : Math.min(6, s.length - i - 1); };
  const clean = (n, d) => Number(n.toFixed(Math.max(d, 0)));
  const labelText = el => {
    const lab = el.closest('label');
    let t = '';
    if (lab) { const c = lab.cloneNode(true); c.querySelectorAll('input,select,textarea,output,.dd-slider-ui,button').forEach(x => x.remove()); t = c.textContent; }
    if (!t.trim() && el.id) { const l = document.querySelector('label[for="' + el.id + '"]'); if (l) t = l.textContent; }
    if (!t.trim()) t = el.getAttribute('aria-label') || '';
    if (!t.trim()) { const p = el.previousElementSibling; if (p && p.tagName !== 'INPUT') t = p.textContent; }
    return t.replace(/\s+/g, ' ').trim();
  };
  const guessUnit = (el, label) => {
    const m = /\(([^()]{1,8})\)\s*$/.exec(label) || /\(([^()]{1,8})\)/.exec(label);
    if (m && /^(mm|°|%|mm³|cm|deg|grados|x)$/i.test(m[1].trim())) return m[1].trim();
    const key = (el.id + ' ' + Object.keys(el.dataset).map(k => k + '=' + el.dataset[k]).join(' ') + ' ' + label).toLowerCase();
    if (/scale|porcentaje|%|cov|cobertura/.test(key)) return '%';
    if (/rot|ang|deg|giro|grados|°/.test(key)) return '°';
    return 'mm';
  };
  const isAngle = (el, unit) => unit === '°' || /rot|ang|deg|giro/.test((el.id + ' ' + Object.values(el.dataset).join(' ')).toLowerCase());
  const isSigned = (el, label) => /(^|[-_ ])(x|y|z|u|v|rx|ry|rz|pos|dx|dy)([-_ ]|$)/i.test(el.id + ' ' + Object.values(el.dataset).join(' ') + ' ' + label) || /posici|desplaz|offset|compens/i.test(label);
  const fmt = (v, d) => (Number.isFinite(v) ? v.toFixed(Math.min(Math.max(d, 0), 3)).replace(/\.?0+$/, m => (m.includes('.') ? '' : m)) : '—');

  // Límites razonables por tipo de control cuando el campo no los declara. Un valor guardado fuera de ellos los amplía.
  const tagOf = el => String(el.dataset.label || el.dataset.kr || el.dataset.tf || el.dataset.threadField || el.dataset.refNum || el.dataset.compDim || el.dataset.cable || el.dataset.field || el.dataset.magPos && el.dataset.axis || el.id || '').toLowerCase();
  const PRESETS = [
    [el => el.dataset.label === 'size', [1, 40]], [el => el.dataset.label === 'depth', [0.1, 3]], [el => el.dataset.label === 'radius', [5, 100]], [el => el.dataset.label === 'weight', [-2, 2]],
    [el => el.dataset.kr === 'angledeg' || tagOf(el) === 'angledeg', [0, 360]],
    [el => /^dfm-bed/.test(el.id), [50, 500]],
    [el => el.dataset.tf === 'scale', [10, 400]],
    [el => /^(cc-|data-comp-dim)/.test(el.id) || el.dataset.compDim !== undefined, [0.5, 120]]
  ];
  function ranges(el, v, step, unit, label) {
    const hasMin = el.hasAttribute('min') && el.getAttribute('min') !== '', hasMax = el.hasAttribute('max') && el.getAttribute('max') !== '';
    let min = hasMin ? Number(el.getAttribute('min')) : NaN, max = hasMax ? Number(el.getAttribute('max')) : NaN;
    const span = Math.max(Math.abs(v) * 2, 1);
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      const hit = PRESETS.find(([test]) => test(el));
      if (hit) { if (!Number.isFinite(min)) min = hit[1][0]; if (!Number.isFinite(max)) max = hit[1][1]; }
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      if (isAngle(el, unit)) { if (!Number.isFinite(min)) min = -180; if (!Number.isFinite(max)) max = 180; }
      else if (unit === '%') { if (!Number.isFinite(min)) min = 0; if (!Number.isFinite(max)) max = 300; }
      else {
        const signed = isSigned(el, label) || v < 0;
        const big = signed ? Math.max(100, Math.ceil(Math.abs(v) / 50) * 50) : Math.max(20, Math.ceil((Math.abs(v) * 4) / 10) * 10);
        if (!Number.isFinite(min)) min = signed ? -big : 0;
        if (!Number.isFinite(max)) max = big;
      }
    }
    if (v < min) min = Math.floor(v / step) * step;
    if (v > max) max = Math.ceil(v / step) * step;
    if (max <= min) max = min + step;
    return [min, max];
  }

  function convert(el) {
    if (el.__ddSlider || el.dataset.ddNoSlider !== undefined || el.readOnly) return;
    const raw = el.value;
    const v0 = Number(raw);
    const label = labelText(el);
    const unit = guessUnit(el, label);
    const stepAttr = Number(el.getAttribute('step'));
    // Límites que el campo declara como validación (se capturan antes de ampliar el recorrido). Con data-dd-soft son solo el recorrido del deslizador.
    const declared = name => el.dataset.ddSoft === undefined && el.getAttribute(name) ? Number(el.getAttribute(name)) : NaN;
    const hardMin = declared('min'), hardMax = declared('max');
    const step = Number.isFinite(stepAttr) && stepAttr > 0 ? stepAttr : (isAngle(el, unit) ? 5 : (unit === '%' ? 5 : 0.5));
    const d = Math.max(decimals(step), 0);
    // Los límites de un mismo control no cambian al re-dibujarse el panel: se recuerdan y solo se amplían si un valor guardado queda fuera.
    const sig = [el.id, tagOf(el), label, unit].join('|');
    let [min, max] = ranges(el, Number.isFinite(v0) ? v0 : 0, step, unit, label);
    const known = LIMITS.get(sig);
    if (known) { min = Math.min(min, known[0]); max = Math.max(max, known[1]); }
    LIMITS.set(sig, [min, max]);
    const state = { min, max, step, d, unit, label, sig, hardMin, hardMax, signed: min < 0 || isSigned(el, label) };
    el.__ddSlider = state;
    el.setAttribute('min', String(min)); el.setAttribute('max', String(max)); el.setAttribute('step', 'any');
    el.removeAttribute('inputmode'); el.removeAttribute('lang');
    el.type = 'range';
    el.classList.add('dd-slider');
    el.dataset.ddStep = String(step); el.dataset.ddUnit = unit;
    if (!el.getAttribute('aria-label') && label) el.setAttribute('aria-label', label);
    // Valor: el exacto guardado, sin recortes. Si el campo estaba vacío se usa el mínimo.
    nativeValue.set.call(el, Number.isFinite(v0) && raw !== '' ? String(v0) : String(min));
    // Cualquier asignación posterior (los editores reescriben `.value`) amplía el rango en lugar de recortar.
    Object.defineProperty(el, 'value', {
      configurable: true,
      get() { return nativeValue.get.call(this); },
      set(val) {
        const n = Number(val);
        if (val === '' || !Number.isFinite(n)) { return; }
        const s = this.__ddSlider;
        if (n < s.min) { s.min = n; this.setAttribute('min', String(n)); }
        if (n > s.max) { s.max = n; this.setAttribute('max', String(n)); }
        nativeValue.set.call(this, String(n));
        refresh(this);
      }
    });
    build(el, state);
    refresh(el);
  }

  const inputEvent = () => Object.assign(new Event('input', { bubbles: true }), { __ddSynthetic: true });

  function note(el, text) {
    const out = el.__ddUi?.querySelector('.dd-sl-note'); if (!out) return;
    clearTimeout(out.__ddTimer);
    out.textContent = text; out.hidden = !text;
    if (text) out.__ddTimer = setTimeout(() => { out.textContent = ''; out.hidden = true; }, NOTE_MS);
  }

  // La aplicación conserva sus propias reglas (p. ej. aberturas a 0,1 mm): si lo guardado no es lo escrito, se dice.
  function verify(el, wanted, previous) {
    const { sig, unit } = el.__ddSlider;
    setTimeout(() => {
      const now = el.isConnected ? el : [...document.querySelectorAll('input.dd-slider')].find(x => x.__ddSlider?.sig === sig);
      if (!now) return;
      const got = Number(nativeValue.get.call(now));
      if (Math.abs(got - wanted) < 1e-9) return;
      const text = (Math.abs(got - previous) < 1e-9 ? 'No se aplicó: se mantiene ' : 'Se ajustó a ') + got + ' ' + unit + '.';
      NOTES.set(sig, { text, value: got, until: Date.now() + NOTE_MS });
      note(now, text);
    }, 60);
  }

  // Aplica un valor exacto (escrito, botones o signo): sin ajustarlo a la rejilla del deslizador.
  function commit(el, n) {
    const s = el.__ddSlider, previous = Number(nativeValue.get.call(el));
    NOTES.delete(s.sig); note(el, '');
    if (n < s.hardMin || n > s.hardMax) {
      const range = Number.isFinite(s.hardMin) && Number.isFinite(s.hardMax) ? 'entre ' + s.hardMin + ' y ' + s.hardMax : (n < s.hardMin ? 'de al menos ' + s.hardMin : 'de como máximo ' + s.hardMax);
      note(el, 'No se aplicó: el valor debe estar ' + range + ' ' + s.unit + '.');
      return refresh(el);
    }
    PENDING.delete(s.sig);
    const serial = pendingSerial();
    el.value = n; // amplía el recorrido si hace falta y refresca el campo
    el.dispatchEvent(inputEvent());
    el.dispatchEvent(new Event('change', { bubbles: true }));
    if (pendingSerial() !== serial) {
      PENDING.set(s.sig, n);
      nativeValue.set.call(el, String(previous)); // el proyecto no cambió: el deslizador vuelve a su valor
      return refresh(el);
    }
    verify(el, n, previous);
  }

  function build(el, s) {
    const ui = document.createElement('div');
    ui.className = 'dd-slider-ui';
    ui.innerHTML = '<button type="button" class="dd-sl-btn" data-dir="-1">−</button>' +
      '<span class="dd-sl-val"><input type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" class="dd-sl-field"><em></em>' +
      (s.signed ? '<button type="button" class="dd-sl-sign" aria-label="Cambiar el signo">±</button>' : '') + '</span>' +
      '<button type="button" class="dd-sl-btn" data-dir="1">＋</button>' +
      '<small class="dd-sl-note" role="status" hidden></small>' +
      '<small class="dd-sl-lim"><span class="dd-sl-min"></span><span class="dd-sl-stp"></span><span class="dd-sl-max"></span></small>';
    el.insertAdjacentElement('afterend', ui);
    el.__ddUi = ui;
    // Accesibilidad: los botones se alcanzan con teclado y dicen qué hacen.
    ui.querySelector('[data-dir="-1"]').setAttribute('aria-label', 'Disminuir ' + (s.label || 'valor') + ' en ' + fmt(s.step, s.d) + ' ' + s.unit);
    ui.querySelector('[data-dir="1"]').setAttribute('aria-label', 'Aumentar ' + (s.label || 'valor') + ' en ' + fmt(s.step, s.d) + ' ' + s.unit);
    const field = ui.querySelector('.dd-sl-field');
    field.setAttribute('aria-label', (s.label || 'Valor') + ': valor exacto en ' + s.unit);
    ui.querySelector('em').textContent = s.unit;
    // El deslizador solo toca el valor que el usuario mueve y lo ajusta al paso.
    el.addEventListener('input', ev => {
      if (ev.__ddSynthetic) return;
      const sl = el.__ddSlider, n = Number(nativeValue.get.call(el));
      const snapped = clean(sl.min + Math.round((n - sl.min) / sl.step) * sl.step, sl.d + 2);
      const next = within(el, Math.min(sl.max, Math.max(sl.min, snapped)), el.__ddLast);
      if (Math.abs(next - n) > 1e-9) nativeValue.set.call(el, String(next));
      PENDING.delete(sl.sig);
      NOTES.delete(sl.sig); note(el, '');
      refresh(el);
    }, true);
    // El campo escrito no llega a los manejadores de la aplicación: ellos siguen escuchando al deslizador.
    const enter = () => {
      if (!field.__ddDirty) return;
      field.__ddDirty = false;
      const raw = field.value.trim();
      if (!NUMBER.test(raw)) { NOTES.delete(s.sig); note(el, 'Escriba un número.'); return refresh(el); }
      commit(el, Number(raw.replace(',', '.')));
    };
    field.addEventListener('input', ev => { ev.stopPropagation(); field.__ddDirty = true; });
    field.addEventListener('change', ev => { ev.stopPropagation(); enter(); });
    field.addEventListener('blur', enter);
    field.addEventListener('focus', () => field.select());
    field.addEventListener('keydown', ev => {
      ev.stopPropagation();
      if (ev.key === 'Enter') { ev.preventDefault(); field.blur(); }
      if (ev.key === 'Escape') { field.__ddDirty = false; refresh(el); field.blur(); }
    });
    ui.addEventListener('click', ev => {
      const sl = el.__ddSlider, cur = Number(nativeValue.get.call(el));
      if (ev.target.closest('.dd-sl-sign')) { ev.preventDefault(); return commit(el, cur ? -cur : 0); }
      const b = ev.target.closest('.dd-sl-btn'); if (!b) return;
      ev.preventDefault();
      PENDING.delete(sl.sig);
      const dir = Number(b.dataset.dir), wanted = cur + dir * sl.step;
      const next = Math.min(sl.max, Math.max(sl.min, within(el, wanted, cur)));
      el.__ddApply(next);
      el.dispatchEvent(new Event('change', { bubbles: true }));
      if (Math.abs(next - wanted) > 1e-9) limitReached(el, dir);
    });
    el.__ddApply = value => {
      const sl = el.__ddSlider;
      field.__ddDirty = false;
      NOTES.delete(sl.sig); note(el, '');
      nativeValue.set.call(el, String(Math.min(sl.max, Math.max(sl.min, clean(value, 6)))));
      refresh(el);
      el.dispatchEvent(inputEvent());
    };
    const pending = NOTES.get(s.sig);
    if (pending && pending.until > Date.now() && Math.abs(Number(nativeValue.get.call(el)) - pending.value) < 1e-9) note(el, pending.text);
  }

  // El botón se detuvo en un límite: se avisa (recovery.js explica cuál) sobre el control que siga en pantalla.
  function limitReached(el, dir) {
    const { sig } = el.__ddSlider;
    setTimeout(() => {
      const now = el.isConnected ? el : [...document.querySelectorAll('input.dd-slider')].find(x => x.__ddSlider?.sig === sig);
      now?.dispatchEvent(new CustomEvent('dd-limit', { bubbles: true, detail: { dir } }));
    }, 80);
  }

  function refresh(el) {
    const s = el.__ddSlider, ui = el.__ddUi; if (!s || !ui) return;
    const v = Number(nativeValue.get.call(el));
    const field = ui.querySelector('.dd-sl-field');
    el.__ddLast = v;
    const held = PENDING.has(s.sig), was = field.classList.contains('dd-pending');
    // Mientras se está escribiendo no se pisa el texto.
    if (!(document.activeElement === field && field.__ddDirty)) { field.value = String(held ? PENDING.get(s.sig) : v); field.__ddDirty = false; }
    field.classList.toggle('dd-pending', held);
    if (held) { const out = ui.querySelector('.dd-sl-note'); clearTimeout(out.__ddTimer); out.textContent = 'Pendiente: no aplicado ni guardado; se pierde al recargar o cerrar.'; out.hidden = false; }
    else if (was) note(el, '');
    const lo = bound(el, 'ddLo'), hi = bound(el, 'ddHi');
    ui.querySelector('.dd-sl-min').textContent = 'mín ' + (Number.isFinite(lo) ? Number(lo.toFixed(2)) : fmt(s.min, s.d)) + ' ' + s.unit;
    ui.querySelector('.dd-sl-max').textContent = 'máx ' + (Number.isFinite(hi) ? Number(hi.toFixed(2)) : fmt(s.max, s.d)) + ' ' + s.unit;
    ui.querySelector('.dd-sl-stp').textContent = 'paso ' + fmt(s.step, s.d) + ' ' + s.unit;
    el.setAttribute('aria-valuetext', v + ' ' + s.unit);
    const dis = el.disabled;
    field.disabled = dis;
    ui.querySelectorAll('button').forEach(b => { b.disabled = dis; });
  }

  function sweep(node) {
    if (!node || node.nodeType !== 1) return;
    if (node.matches && node.matches(SELECTOR)) convert(node);
    if (node.querySelectorAll) node.querySelectorAll(SELECTOR).forEach(convert);
  }

  function start() {
    sweep(document.body);
    // Al abrirse el teclado del móvil cambia el alto: el campo que se está escribiendo se mantiene a la vista.
    root.addEventListener('resize', () => { const f = document.activeElement; if (f?.classList.contains('dd-sl-field')) setTimeout(() => f.scrollIntoView({ block: 'nearest' }), 250); });
    new MutationObserver(muts => {
      for (const m of muts) {
        if (m.type === 'attributes') { sweep(m.target); continue; }
        m.addedNodes.forEach(sweep);
      }
      document.querySelectorAll('.dd-slider-ui').forEach(ui => { if (!ui.previousElementSibling?.__ddSlider) ui.remove(); });
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['type'] });
    // Los elementos desactivados o cambiados por código se refrescan al volver a mostrarse.
    document.addEventListener('change', ev => { if (ev.target?.__ddSlider) refresh(ev.target); }, true);
  }

  root.DDSliders = {
    isNumeric: el => !!el && (el.type === 'number' || (el.type === 'range' && !!el.__ddSlider)),
    convert, sweep, refresh,
    note,
    dropPending(el) { if (el?.__ddSlider) PENDING.delete(el.__ddSlider.sig); },
    clearPending() { if (!PENDING.size) return; PENDING.clear(); document.querySelectorAll('input.dd-slider').forEach(refresh); },
    // Nombre visible y paso de los botones − / + de un control ya creado.
    describe(el, name, step) {
      const s = el?.__ddSlider, ui = el?.__ddUi; if (!s || !ui) return;
      s.label = name; if (step) { s.step = step; s.d = decimals(step); el.dataset.ddStep = String(step); }
      ui.querySelector('[data-dir="-1"]').setAttribute('aria-label', 'Disminuir ' + name + ' en ' + fmt(s.step, s.d) + ' ' + s.unit);
      ui.querySelector('[data-dir="1"]').setAttribute('aria-label', 'Aumentar ' + name + ' en ' + fmt(s.step, s.d) + ' ' + s.unit);
      ui.querySelector('.dd-sl-field').setAttribute('aria-label', name + ': valor exacto en ' + s.unit);
      el.setAttribute('aria-label', name);
    },
    set(el, value) { if (el?.__ddApply) { el.__ddApply(Number(value)); el.dispatchEvent(new Event('change', { bubbles: true })); } },
    info: el => el?.__ddSlider || null
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})(window);
