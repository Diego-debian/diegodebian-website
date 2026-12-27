// Controles del panel. Cada control registra cómo refrescarse sin reconstruir la pantalla.
export const el = (tag, attrs = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (value === true) node.setAttribute(key, '');
    else if (value !== false && value !== undefined && value !== null) node.setAttribute(key, value);
  }
  node.append(...children.filter(c => c !== null && c !== undefined && c !== false));
  return node;
};

export const fmt = v => (+(+v).toFixed(2)).toString().replace('.', ',');

export function createFields() {
  let updaters = [];
  const track = fn => { updaters.push(fn); fn(); };
  return {
    reset() { updaters = []; },
    refresh() { for (const fn of updaters) fn(); },
    track,

    // [−] valor [+]
    number({ id, label, hint, get, set, min, max, step = 1 }) {
      const input = el('input', { id, type: 'number', inputmode: 'decimal', step: 'any', 'aria-label': label });
      const apply = v => { if (Number.isFinite(v)) set(Math.round(Math.max(min, Math.min(max, v)) * 100) / 100); input.value = get(); };
      input.addEventListener('change', () => apply(input.value === '' ? NaN : +input.value));
      const bump = dir => apply(Math.round((get() + dir * step) * 100) / 100);
      track(() => { if (document.activeElement !== input) input.value = get(); });
      return el('div', { class: 'field' },
        el('label', { for: id }, label, hint ? el('small', {}, hint) : null),
        el('span', { class: 'stepper' },
          el('button', { type: 'button', 'data-step-dir': '-1', 'data-for': id, 'aria-label': `Reducir: ${label}`, onclick: () => bump(-1) }, '−'),
          input,
          el('button', { type: 'button', 'data-step-dir': '1', 'data-for': id, 'aria-label': `Aumentar: ${label}`, onclick: () => bump(1) }, '+')));
    },

    // Botones excluyentes
    segmented({ id, label, options, get, set }) {
      const buttons = options.map(([value, text]) => el('button', { type: 'button', class: 'tool', 'data-value': value, onclick: () => set(value) }, text));
      track(() => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i][0] === get()))));
      return el('div', { id, class: 'seg', role: 'group', 'aria-label': label }, ...buttons);
    },

    check({ id, label, get, set }) {
      const input = el('input', { id, type: 'checkbox' });
      input.addEventListener('change', () => set(input.checked));
      track(() => { input.checked = !!get(); });
      return el('label', { class: 'check' }, input, el('span', {}, label));
    },

    range({ id, label, get, set, min, max, step }) {
      const input = el('input', { id, type: 'range', min, max, step });
      input.addEventListener('input', () => set(+input.value));
      track(() => { const lim = typeof max === 'function' ? max() : max; input.max = lim; input.min = typeof min === 'function' ? min() : min; input.value = get(); });
      return el('label', {}, el('span', {}, label), input);
    }
  };
}

export function tabs(names, active, onSelect) {
  return el('div', { class: 'tabs', role: 'group', 'aria-label': 'Secciones' },
    ...names.map(([id, text]) => el('button', { type: 'button', class: 'tool', 'data-tab': id, 'aria-pressed': String(id === active), onclick: () => onSelect(id) }, text)));
}
