// Vistas sin scroll largo: listado filtrable y paginado según el espacio disponible, y pestañas.
// Sin JavaScript se muestran todos los elementos y todos los paneles.

export function setupPager(root: HTMLElement) {
  const grid = root.querySelector<HTMLElement>('[data-grid]');
  if (!grid) return;
  const items = Array.from(grid.querySelectorAll<HTMLElement>(':scope > [data-item]'));
  const filters = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-filter]'));
  const nav = root.querySelector<HTMLElement>('[data-pager]');
  const info = root.querySelector<HTMLElement>('[data-page-info]');
  const prev = root.querySelector<HTMLButtonElement>('[data-prev]');
  const next = root.querySelector<HTMLButtonElement>('[data-next]');
  const count = root.querySelector<HTMLElement>('[data-count]');
  const noun = root.dataset.noun || 'referencia';

  const params = new URLSearchParams(location.search);
  const slugOf = (btn: HTMLButtonElement) => btn.dataset.slug || 'todo';
  const wanted = params.get('categoria') || location.hash.slice(1);
  let active = filters.find((btn) => slugOf(btn) === wanted) || filters[0];
  const startPage = Math.max(1, Number(params.get('pagina')) || 1);
  let size = 0;
  let first = 0; // índice del primer elemento visible
  let started = false;

  const matching = () => {
    const value = active?.dataset.filter || 'all';
    return items.filter((el) => value === 'all' || el.dataset.group === value);
  };

  // La cuadrícula ocupa el espacio libre; de su alto salen las filas que caben.
  function pageSize(list: HTMLElement[]) {
    grid!.style.gridTemplateRows = '';
    if (window.innerWidth < 880 || !list.length) return 6;
    // La barra del paginador se mide presente, para no contar su espacio como libre.
    if (nav) nav.hidden = false;
    items.forEach((el) => (el.hidden = el !== list[0]));
    const style = getComputedStyle(grid!);
    const columns = style.gridTemplateColumns.split(' ').length;
    const gap = parseFloat(style.rowGap) || 0;
    const card = parseFloat(style.getPropertyValue('--card-min')) || 250;
    const rows = Math.min(3, Math.max(1, Math.floor((grid!.clientHeight + gap) / (card + gap))));
    grid!.style.gridTemplateRows = `repeat(${rows}, minmax(min-content, 1fr))`;
    return columns * rows;
  }

  function render(remember = true) {
    // Con la vista oculta (otra pestaña) no se puede medir: se recalcula al volver.
    if (!grid!.offsetParent) return;
    const list = matching();
    size = pageSize(list);
    if (!started) {
      first = (startPage - 1) * size;
      started = true;
    }
    const pages = Math.max(1, Math.ceil(list.length / size));
    const page = Math.min(pages, Math.floor(first / size) + 1);
    const visible = new Set(list.slice((page - 1) * size, page * size));
    items.forEach((el) => (el.hidden = !visible.has(el)));

    filters.forEach((btn) => btn.setAttribute('aria-pressed', String(btn === active)));
    if (count) count.textContent = `${list.length} ${list.length === 1 ? noun : `${noun}s`}`;
    if (info) info.textContent = `Página ${page} de ${pages}`;
    if (nav) nav.hidden = pages <= 1;
    if (prev) prev.disabled = page <= 1;
    if (next) next.disabled = page >= pages;

    if (!remember) return;
    const url = new URL(location.href);
    url.hash = '';
    if (active && active !== filters[0]) url.searchParams.set('categoria', slugOf(active));
    else url.searchParams.delete('categoria');
    if (page > 1) url.searchParams.set('pagina', String(page));
    else url.searchParams.delete('pagina');
    history.replaceState(null, '', url);
  }

  filters.forEach((btn) =>
    btn.addEventListener('click', () => {
      active = btn;
      first = 0;
      render();
    }),
  );
  prev?.addEventListener('click', () => {
    first = Math.max(0, (Math.floor(first / size) - 1) * size);
    render();
  });
  next?.addEventListener('click', () => {
    first = (Math.floor(first / size) + 1) * size;
    render();
  });
  let timer = 0;
  window.addEventListener('resize', () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => render(false), 120);
  });
  root.addEventListener('view:shown', () => render(false));

  render(false);
  // La fuente web cambia alturas: se recalcula cuando termina de cargar.
  document.fonts?.ready.then(() => render(false));
}

export function setupTabs(root: HTMLElement) {
  const list = root.querySelector<HTMLElement>(':scope > [data-tablist], :scope > * > [data-tablist], :scope > * > * > [data-tablist]');
  if (!list) return;
  const tabs = Array.from(list.querySelectorAll<HTMLButtonElement>('[data-tab]'));
  const panels = tabs.map((tab) => document.getElementById(tab.dataset.tab || ''));

  function select(index: number) {
    tabs.forEach((tab, i) => {
      const on = i === index;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      if (panels[i]) panels[i]!.hidden = !on;
    });
    panels[index]?.querySelectorAll('[data-pager-root]').forEach((el) => el.dispatchEvent(new CustomEvent('view:shown')));
  }

  list.setAttribute('role', 'tablist');
  tabs.forEach((tab, i) => {
    tab.id = `${tab.dataset.tab}-tab`;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', tab.dataset.tab || '');
    panels[i]?.setAttribute('role', 'tabpanel');
    panels[i]?.setAttribute('aria-labelledby', tab.id);
    tab.addEventListener('click', () => select(i));
    tab.addEventListener('keydown', (event) => {
      const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      event.preventDefault();
      const target = (i + step + tabs.length) % tabs.length;
      select(target);
      tabs[target]?.focus();
    });
  });

  const indexOf = (hash: string) => tabs.findIndex((tab) => tab.dataset.tab === hash.slice(1));
  window.addEventListener('hashchange', () => {
    if (indexOf(location.hash) >= 0) select(indexOf(location.hash));
  });
  // Un enlace a la pestaña actual de la URL no dispara hashchange: se atiende el clic.
  document.addEventListener('click', (event) => {
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href^="#"]') : null;
    if (link && indexOf(link.hash) >= 0) select(indexOf(link.hash));
  });
  root.classList.add('is-ready');
  select(Math.max(0, indexOf(location.hash)));
}
