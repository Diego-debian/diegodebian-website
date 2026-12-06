/* Comportamientos reutilizables del sistema (sin dependencias ni conocimiento del producto). */
'use strict';

window.DDUI = (() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? '' : v);
    }
    node.append(...children.filter(Boolean));
    return node;
  }

  const PATHS = {
    ok: 'M4 12.5l5 5L20 6.5',
    warn: 'M12 3.5L22 20H2zM12 10v4.5M12 17.4v.1',
    error: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM8.5 8.5l7 7M15.5 8.5l-7 7',
    info: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 11v6M12 7.5v.1',
  };
  function icon(name) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'dd-icon');
    svg.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', PATHS[name] || PATHS.info);
    svg.append(p);
    return svg;
  }

  /* Control numérico: <div class="dd-num" data-num="clave" data-label="..." data-unit="mm" data-help="..."> */
  function numberControl(host, [min, max, step], onChange) {
    const key = host.dataset.num;
    const id = `num-${key}`;
    const helpId = host.dataset.help ? `${id}-help` : null;
    const label = el('label', { for: id, text: host.dataset.label });
    const input = el('input', { id, type: 'number', min, max, step: 'any', inputmode: 'decimal', 'aria-describedby': helpId });
    const range = el('input', { type: 'range', min, max, step, 'aria-label': `${host.dataset.label}, deslizador` });
    host.classList.add('dd-num');
    host.append(label, el('div', { class: 'dd-num-box' }, input, el('span', { text: host.dataset.unit || '' })), range);
    if (helpId) host.append(el('p', { class: 'dd-help', id: helpId, text: host.dataset.help }));

    range.addEventListener('input', () => { input.value = range.value; onChange(key, Number(range.value)); });
    input.addEventListener('input', () => {
      const v = input.valueAsNumber;
      if (Number.isFinite(v) && v >= min && v <= max) { range.value = v; onChange(key, v); }
    });
    /* Fuera de rango o vacío: se ajusta al límite al salir del campo. */
    input.addEventListener('change', () => {
      let v = input.valueAsNumber;
      if (!Number.isFinite(v)) v = Number(range.value);
      const clamped = Math.min(max, Math.max(min, v));
      if (clamped !== input.valueAsNumber) { input.value = clamped; range.value = clamped; onChange(key, clamped); }
    });

    return {
      set(value) {
        if (document.activeElement !== input) input.value = Math.round(value * 100) / 100;
        if (document.activeElement !== range) range.value = value;
        range.setAttribute('aria-valuetext', `${value} ${host.dataset.unit || ''}`);
      },
      disable(flag) { input.disabled = flag; range.disabled = flag; host.dataset.disabled = String(flag); },
    };
  }

  /* Pestañas con flechas, Inicio y Fin. */
  function tabs(list, onSelect) {
    const all = () => $$('[role="tab"]', list).filter((t) => t.checkVisibility());
    function select(tab, focus) {
      for (const t of $$('[role="tab"]', list)) {
        const active = t === tab;
        t.setAttribute('aria-selected', String(active));
        t.tabIndex = active ? 0 : -1;
        const panel = document.getElementById(t.getAttribute('aria-controls'));
        if (panel) panel.hidden = !active;
      }
      if (focus) tab.focus();
      onSelect?.(tab);
    }
    list.addEventListener('click', (e) => { const t = e.target.closest('[role="tab"]'); if (t) select(t); });
    list.addEventListener('keydown', (e) => {
      const items = all();
      const i = items.indexOf(document.activeElement);
      if (i < 0) return;
      const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: items.length - 1 }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      select(items[(next + items.length) % items.length], true);
    });
    return { select, current: () => $('[role="tab"][aria-selected="true"]', list) };
  }

  function toast(message, level = 'ok') {
    const host = $('#dd-toasts');
    const node = el('div', { class: 'dd-toast', 'data-level': level, text: message });
    host.append(node);
    while (host.children.length > 2) host.firstElementChild.remove();
    setTimeout(() => node.remove(), level === 'error' ? 6000 : 3500);
  }

  function dialog(node) {
    node.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) node.close(); });
    return { open: () => node.showModal(), close: () => node.close() };
  }

  const store = {
    get(key) { try { return localStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch { /* sin almacenamiento */ } },
  };

  return { $, $$, el, icon, numberControl, tabs, toast, dialog, store };
})();
