// Categorías del catálogo. Para añadir una (electrónica, digital, educativa) se agrega aquí
// con sus elementos y su sección en productos/index.astro. Las vacías no se muestran.
import { accessories, accessoriesTitle } from './accessories';
import { products } from './commercial';

export const catalogSections = [
  { id: 'accesorios', title: accessoriesTitle, count: accessories.length },
  { id: 'fabricacion-3d', title: 'Diseño y fabricación 3D', count: products.length },
].filter((section) => section.count > 0);
