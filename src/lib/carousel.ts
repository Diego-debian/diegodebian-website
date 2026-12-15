// Carrusel basado en scroll nativo: conserva el gesto táctil y el snap horizontal.
export function setupCarousel(root: HTMLElement) {
  const track = root.querySelector<HTMLElement>('[data-track]');
  const prev = root.querySelector<HTMLButtonElement>('[data-prev]');
  const next = root.querySelector<HTMLButtonElement>('[data-next]');
  const dots = root.querySelector<HTMLElement>('[data-dots]');
  if (!track || !prev || !next || !dots) return;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const counterMode = dots.hasAttribute('data-counter');
  const counterQuery = window.matchMedia('(max-width: 879px)');
  let step = 1;
  let pages = 1;
  let index = 0;
  let hovering = false;
  let focused = false;
  let controlsActive = false;
  let holdUntil = 0;

  const maxScroll = () => Math.max(0, track.scrollWidth - track.clientWidth);
  function mark() {
    const left = track!.scrollLeft;
    index = left >= maxScroll() - 2 ? pages - 1 : Math.min(pages - 1, Math.round(left / step));
    if (counterMode && counterQuery.matches) dots!.textContent = `${index + 1} de ${pages}`;
    else Array.from(dots!.children).forEach((dot, i) => dot.setAttribute('aria-current', String(i === index)));
  }
  function go(target: number) {
    const i = (target + pages) % pages;
    track!.scrollTo({ left: Math.min(i * step, maxScroll()), behavior: reduced.matches ? 'auto' : 'smooth' });
    holdUntil = Date.now() + 8000;
  }
  function makeDots() {
    dots!.replaceChildren(...Array.from({ length: pages }, (_, i) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.setAttribute('aria-label', `Ir a la posición ${i + 1} de ${pages}`);
      dot.addEventListener('click', () => go(i));
      return dot;
    }));
  }
  function measure() {
    const item = Array.from(track!.children).find((child) => !(child as HTMLElement).hidden) as HTMLElement | undefined;
    if (!item || !track!.clientWidth) {
      pages = 1;
      prev!.hidden = next!.hidden = dots!.hidden = true;
      dots!.replaceChildren();
      return;
    }
    const gap = parseFloat(getComputedStyle(track!).columnGap) || 0;
    const width = item.getBoundingClientRect().width + gap;
    step = width * Math.max(1, Math.floor((track!.clientWidth + gap + 1) / width));
    pages = maxScroll() > 2 ? Math.ceil((maxScroll() - 2) / step) + 1 : 1;
    if (!counterMode || (counterMode && !counterQuery.matches)) makeDots();
    else dots!.replaceChildren();
    prev!.hidden = next!.hidden = dots!.hidden = pages < 2;
    mark();
  }

  prev.addEventListener('click', () => go(index - 1));
  next.addEventListener('click', () => go(index + 1));
  track.addEventListener('scroll', mark, { passive: true });
  root.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hovering = true; });
  root.addEventListener('pointerleave', () => { hovering = false; });
  root.addEventListener('focusin', () => { focused = true; });
  root.addEventListener('focusout', (event) => { if (!root.contains(event.relatedTarget as Node | null)) focused = false; });
  root.addEventListener('carousel:interaction-start', () => { controlsActive = true; });
  root.addEventListener('carousel:interaction-end', () => { controlsActive = false; });
  if (root.hasAttribute('data-keyboard')) root.addEventListener('keydown', (event) => {
    const target = event.target as HTMLElement;
    if (target.closest('input, select, textarea, [contenteditable="true"]')) return;
    if (event.key === 'ArrowLeft') { event.preventDefault(); go(index - 1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); go(index + 1); }
  });
  for (const type of ['pointerdown', 'touchstart', 'wheel']) root.addEventListener(type, () => { holdUntil = Date.now() + 8000; }, { passive: true });
  root.addEventListener('carousel:pause', () => { holdUntil = Date.now() + 8000; });
  root.addEventListener('carousel:refresh', () => { track!.scrollTo({ left: 0, behavior: 'auto' }); measure(); });

  window.setInterval(() => {
    if (reduced.matches || pages < 2 || hovering || focused || controlsActive || document.hidden || Date.now() < holdUntil || !track.clientWidth) return;
    track.scrollTo({ left: Math.min(((index + 1) % pages) * step, maxScroll()), behavior: 'smooth' });
  }, 5000);
  new ResizeObserver(measure).observe(track);
  counterQuery.addEventListener('change', measure);
  measure();
}
