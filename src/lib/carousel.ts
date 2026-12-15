// Carrusel sobre scroll nativo (deslizamiento táctil incluido). Sin JavaScript se desplaza a mano.
export function setupCarousel(root: HTMLElement) {
  const track = root.querySelector<HTMLElement>('[data-track]');
  const prev = root.querySelector<HTMLButtonElement>('[data-prev]');
  const next = root.querySelector<HTMLButtonElement>('[data-next]');
  const dots = root.querySelector<HTMLElement>('[data-dots]');
  if (!track || !prev || !next || !dots) return;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const counter = dots.hasAttribute('data-counter');
  let step = 1;
  let pages = 1;
  let index = 0;
  let hovering = false;
  let focused = false;
  let holdUntil = 0;

  const maxScroll = () => Math.max(0, track.scrollWidth - track.clientWidth);

  function mark() {
    const left = track!.scrollLeft;
    index = left >= maxScroll() - 2 ? pages - 1 : Math.min(pages - 1, Math.round(left / step));
    if (counter) dots!.textContent = `${index + 1} de ${pages}`;
    else Array.from(dots!.children).forEach((dot, i) => dot.setAttribute('aria-current', String(i === index)));
  }

  function measure() {
    const item = track!.firstElementChild as HTMLElement | null;
    if (!item || !track!.clientWidth) return;
    const gap = parseFloat(getComputedStyle(track!).columnGap) || 0;
    const width = item.getBoundingClientRect().width + gap;
    step = width * Math.max(1, Math.floor((track!.clientWidth + gap + 1) / width));
    pages = maxScroll() > 2 ? Math.ceil((maxScroll() - 2) / step) + 1 : 1;
    if (!counter && dots!.children.length !== pages) {
      dots!.replaceChildren(
        ...Array.from({ length: pages }, (_, i) => {
          const dot = document.createElement('button');
          dot.type = 'button';
          dot.setAttribute('aria-label', `Ir a la posición ${i + 1} de ${pages}`);
          dot.addEventListener('click', () => go(i));
          return dot;
        }),
      );
    }
    // Sin más elementos que mostrar no hay nada que controlar.
    prev!.hidden = next!.hidden = dots!.hidden = pages < 2;
    mark();
  }

  function go(target: number) {
    const i = (target + pages) % pages;
    track!.scrollTo({ left: Math.min(i * step, maxScroll()), behavior: reduced.matches ? 'auto' : 'smooth' });
    holdUntil = Date.now() + 8000;
  }

  prev.addEventListener('click', () => go(index - 1));
  next.addEventListener('click', () => go(index + 1));
  track.addEventListener('scroll', mark, { passive: true });
  root.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hovering = true; });
  root.addEventListener('pointerleave', () => { hovering = false; });
  root.addEventListener('focusin', () => { focused = true; });
  root.addEventListener('focusout', () => { focused = false; });
  for (const type of ['pointerdown', 'touchstart', 'wheel']) {
    root.addEventListener(type, () => { holdUntil = Date.now() + 8000; }, { passive: true });
  }

  window.setInterval(() => {
    if (reduced.matches || pages < 2 || hovering || focused || document.hidden) return;
    if (Date.now() < holdUntil || !track.clientWidth) return;
    track.scrollTo({ left: Math.min(((index + 1) % pages) * step, maxScroll()), behavior: 'smooth' });
  }, 5000);

  new ResizeObserver(measure).observe(track);
}
