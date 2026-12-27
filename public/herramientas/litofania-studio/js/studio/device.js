// Las tres presentaciones. Las mismas consultas van en los <link media> de index.html (hay una prueba).
export const DEVICES = {
  movil: '(max-width: 599.98px), (max-width: 999.98px) and (max-height: 500px)',
  tablet: '(min-width: 600px) and (max-width: 999.98px) and (min-height: 500.02px), (min-width: 1000px) and (max-width: 1199.98px)',
  pc: '(min-width: 1200px)'
};

export function createDevice(onChange) {
  const queries = Object.entries(DEVICES).map(([name, q]) => [name, matchMedia(q)]);
  const current = () => queries.find(([, q]) => q.matches)?.[0] ?? 'pc';
  let name = current();
  const apply = () => { document.documentElement.dataset.device = name; };
  apply();
  for (const [, q] of queries) q.addEventListener('change', () => { const next = current(); if (next !== name) { name = next; apply(); onChange?.(); } });
  return { get name() { return name; } };
}
