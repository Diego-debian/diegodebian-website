export interface ToolItem {
  id: string;
  name: string;
  category: 'Diseño 3D' | 'Electrónica' | 'Software' | 'Utilidades';
  statusLabel: string;
  badgeKind: 'free' | 'beta';
  formats: string;
  shortDescription: string;
  /** Frase corta para la tarjeta de Inicio. */
  homeDescription?: string;
  preview: {
    src: string;
    width: number;
    height: number;
    alt: string;
  };
  href: string;
  ctaLabel: string;
  fabricateHref?: string;
}

export const tools: ToolItem[] = [
  {
    id: 'qr-art-studio',
    homeDescription: 'Crea un código QR artístico con tu imagen.',
    name: 'QR Art Studio',
    category: 'Utilidades',
    statusLabel: 'Crea, verifica y descarga gratis',
    badgeKind: 'free',
    formats: 'PNG',
    shortDescription:
      'Combina una imagen con una dirección web, prueba estilos y verifica localmente el destino antes de descargar el PNG.',
    preview: {
      src: '/herramientas/qr-art-studio/preview.png',
      width: 1160,
      height: 875,
      alt: 'Vista de QR Art Studio con su asistente de cuatro pasos y vista previa.',
    },
    href: '/herramientas/qr-art-studio/',
    ctaLabel: 'Crear un QR artístico',
  },
  {
    id: 'body-studio',
    homeDescription: 'Diseña carcasas electrónicas a medida.',
    name: 'Body Studio',
    category: 'Diseño 3D',
    statusLabel: 'Aplicación interactiva · Beta',
    badgeKind: 'beta',
    formats: 'STL · 3MF · JSON',
    shortDescription:
      'Diseña una carcasa electrónica, añade componentes y exporta los archivos para continuar tu proyecto.',
    preview: {
      src: '/herramientas/body-studio/assets/brand/diegodebian-claro.png',
      width: 512,
      height: 512,
      alt: 'Identidad de DD Body Studio',
    },
    href: '/herramientas/body-studio/',
    ctaLabel: 'Abrir Body Studio',
  },
  {
    id: 'figure-studio',
    homeDescription: 'Convierte imágenes en figuras 3D.',
    name: 'Figure Studio',
    category: 'Diseño 3D',
    statusLabel: 'Diseño y descarga gratuitos',
    badgeKind: 'free',
    formats: 'STL · 3MF',
    shortDescription:
      'Convierte una imagen en una figura imprimible en 3D, personaliza colores y dimensiones y separa piezas si hace falta.',
    preview: {
      src: '/herramientas/figure-studio/editor/assets/hero.png',
      width: 916,
      height: 1200,
      alt: 'Ilustración digital multicolor de ejemplo de Figure Studio',
    },
    href: '/herramientas/figure-studio/',
    ctaLabel: 'Conocer Figure Studio',
    fabricateHref: '/contacto/?tema=producto%3Acarcasa',
  },
  {
    id: 'keychain-studio',
    homeDescription: 'Diseña llaveros personalizados.',
    name: 'Keychain Studio',
    category: 'Diseño 3D',
    statusLabel: 'Aplicación interactiva · Beta',
    badgeKind: 'beta',
    formats: 'STL · 3MF',
    shortDescription:
      'Diseña un llavero con el texto, la forma y los colores que quieras. Personalizar y descargar el modelo es gratis y no requiere registro.',
    preview: {
      src: '/herramientas/keychain-studio/previews/keychain-diegodebian.png',
      width: 1080,
      height: 660,
      alt: 'Render 3D de un llavero personalizado creado con Keychain Studio',
    },
    href: '/herramientas/keychain-studio/',
    ctaLabel: 'Abrir diseñador',
    fabricateHref: '/productos/llavero/',
  },
  {
    id: 'christmas-studio',
    homeDescription: 'Crea adornos navideños.',
    name: 'Christmas Studio',
    category: 'Diseño 3D',
    statusLabel: 'Aplicación interactiva · Beta',
    badgeKind: 'beta',
    formats: 'STL · 3MF · ZIP',
    shortDescription:
      'Diseña un adorno navideño con tu nombre a partir de composiciones listas para personalizar. El diseño y la descarga son gratuitos.',
    preview: {
      src: '/herramientas/christmas-studio/previews/villa-navidad-diegodebian-render.png',
      width: 1180,
      height: 652,
      alt: 'Render 3D de un adorno Villa navideña con el nombre diegodebian, generado por Christmas Studio',
    },
    href: '/herramientas/christmas-studio/',
    ctaLabel: 'Conocer Christmas Studio',
    fabricateHref: '/contacto/?tema=servicio%3Aimpresion-3d',
  },
  {
    id: 'lithophane-studio',
    homeDescription: 'Diseña una lámpara con tu fotografía.',
    name: 'Estudio de litofanías',
    category: 'Diseño 3D',
    statusLabel: 'Aplicación interactiva · Beta',
    badgeKind: 'beta',
    formats: '3MF · ZIP',
    shortDescription: 'Convierte una fotografía en una lámpara litofánica, ajusta su carcasa y revisa el modelo antes de descargar o pedir fabricación.',
    preview: { src: '/herramientas/litofania-studio/preview-pc.png', width: 1280, height: 800, alt: 'Editor del Estudio de litofanías con la imagen de ejemplo y los controles de encuadre' },
    href: '/herramientas/litofania-studio/',
    ctaLabel: 'Diseñar una lámpara',
    fabricateHref: '/herramientas/litofania-studio/editor/',
  },
];

export const toolCategories = Array.from(new Set(tools.map((tool) => tool.category)));
