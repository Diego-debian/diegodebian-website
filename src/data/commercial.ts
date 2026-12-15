export type ServiceId = "reparacion" | "impresion-3d" | "software" | "formacion";
export type ProductStatus = "available" | "made-to-order" | "example";

export interface ServiceStep { title: string; description: string }
export interface Service {
  id: ServiceId;
  title: string;
  need: string;
  short: string;
  lead: string;
  summary: string;
  diagram: "telefono" | "pieza" | "sistema" | "plano";
  includes: string[];
  prepare: string[];
  tools: string[];
  limit: string;
  steps: ServiceStep[];
}
export interface Product {
  id: string;
  name: string;
  category: string;
  catalogTypes?: string[];
  status: ProductStatus;
  statusLabel: string;
  summary: string;
  material: string;
  quoteNeeds: string[];
  diagram: string;
  tintable?: boolean;
}

export const services: Service[] = [
  {
    id: "reparacion", title: "Reparación y mantenimiento", need: "Reparar un dispositivo",
    short: "Celulares, computadores y electrónica", lead: "Primero se revisa la falla; después se decide.",
    summary: "Diagnóstico, reparación y mantenimiento de celulares, computadores y circuitos electrónicos.", diagram: "telefono",
    includes: ["Pantallas y cambios de componentes en celulares", "Mantenimiento físico y de software en computadores", "Soldadura y revisión de placas electrónicas", "Fallas de encendido, carga o conexión"],
    prepare: ["Marca y modelo", "Descripción de la falla", "Si hubo golpe, humedad o reparaciones anteriores", "Copia de tus datos, si el equipo lo permite"],
    tools: ["Microscopio para inspección de placas", "Estación de soldadura", "Fuente de alimentación", "Plancha para retirar pantallas", "Herramientas de mantenimiento de computadores"],
    limit: "No toda falla tiene arreglo rentable. Si no conviene repararlo, te lo digo antes de cobrar una reparación.",
    steps: [
      { title: "Describes la falla", description: "Equipo, modelo, qué ocurre y desde cuándo. Una foto ayuda." },
      { title: "Se revisa el equipo", description: "Inspección y pruebas para ubicar el origen del problema." },
      { title: "Recibes la cotización", description: "Conoces el trabajo y su valor antes de autorizar una intervención." },
      { title: "Se repara y se prueba", description: "El trabajo empieza con tu aprobación y se comprueba al terminar." },
      { title: "Se coordina la entrega", description: "Acordamos por mensaje cómo recibes el equipo." },
    ],
  },
  {
    id: "impresion-3d", title: "Diseño e impresión 3D", need: "Diseñar y fabricar",
    short: "Repuestos, soportes y piezas a medida", lead: "De una medida o una idea a una pieza que encaje.",
    summary: "Modelado de piezas e impresión en PLA para repuestos, soportes, cajas y objetos personalizados.", diagram: "pieza",
    includes: ["Piezas de reemplazo que ya no se consiguen", "Soportes y organizadores a tu medida", "Cajas para proyectos electrónicos", "Objetos personalizados con nombre o forma propia"],
    prepare: ["Para qué sirve la pieza", "Medidas en milímetros o una foto con regla", "Cantidad", "Color preferido"],
    tools: ["Impresión 3D", "Filamentos PLA sujetos a disponibilidad"],
    limit: "El PLA no soporta calor alto ni todos los esfuerzos. Antes de imprimir revisamos si el material sirve para el uso.",
    steps: [
      { title: "Envías la referencia", description: "Foto, medidas, boceto o archivo del modelo." },
      { title: "Se diseña la pieza", description: "Modelado y revisión de medidas contigo." },
      { title: "Recibes la cotización", description: "Se calcula según diseño, tamaño, material y cantidad." },
      { title: "Se imprime y se ajusta", description: "Fabricación y comprobación de encaje." },
    ],
  },
  {
    id: "software", title: "Software, automatización e IA", need: "Crear soluciones digitales",
    short: "Web, aplicaciones y procesos", lead: "Software para una tarea concreta y que se pueda mantener.",
    summary: "Sitios y aplicaciones web, aplicaciones móviles, integraciones, automatización y uso justificado de IA.", diagram: "sistema",
    includes: ["Sitios web y aplicaciones", "Aplicaciones Android y multiplataforma", "Automatización de tareas", "Integración de APIs e inteligencia artificial cuando tenga sentido"],
    prepare: ["El problema en pocas líneas", "Herramientas que ya usas", "Quién lo va a usar", "Fechas relevantes, si las hay"],
    tools: ["Desarrollo web", "Flutter y Dart", "Python y n8n", "APIs REST"],
    limit: "Si una herramienta existente resuelve el caso, conviene usarla antes que programar una nueva.",
    steps: [
      { title: "Explicas la necesidad", description: "Qué haces hoy, qué te cuesta tiempo y qué resultado esperas." },
      { title: "Se define el alcance", description: "Qué entra en la primera versión y qué queda para después." },
      { title: "Recibes la propuesta", description: "Alcance y valor antes de empezar." },
      { title: "Se construye por partes", description: "Avances revisables, pruebas y documentación." },
    ],
  },
  {
    id: "formacion", title: "Clases y formación tecnológica", need: "Aprender y experimentar",
    short: "Física, programación y tecnología", lead: "Clases a partir de lo que ya sabes y lo que quieres lograr.",
    summary: "Clases particulares y formación en física, programación y tecnología.", diagram: "plano",
    includes: ["Apoyo en física", "Programación desde cero", "Electrónica básica con ESP32 y sensores", "Diseño e impresión 3D para principiantes"],
    prepare: ["Tema", "Nivel actual", "Horarios posibles", "Edad del estudiante si es menor y acudiente responsable"],
    tools: ["Sensores, ESP32 y pantallas OLED", "Impresión 3D", "Material de práctica por confirmar"],
    limit: "La formación acompaña el estudio; no incluye hacer tareas o evaluaciones por el estudiante.",
    steps: [
      { title: "Cuentas tu objetivo", description: "Qué quieres aprender, tu nivel y tu disponibilidad." },
      { title: "Se propone un plan", description: "Temas, número de sesiones y modalidad por acordar." },
      { title: "Recibes la cotización", description: "Se acuerdan valor y horario antes de iniciar." },
      { title: "Practicas y se ajusta", description: "Cada sesión deja ejercicios y se revisa el rumbo." },
    ],
  },
];

export interface RepairCategory {
  id: string;
  title: string;
  need: string;
  /** Frase comercial de la tarjeta. */
  pitch: string;
  items: string[];
  prepare: string;
  /** false: pendiente de aprobación del propietario; no se muestra en la web. */
  published: boolean;
}

export const repairCategories: RepairCategory[] = [
  { id: "celulares", title: "Celulares", need: "Mi celular está fallando", pitch: "Pantalla, carga, encendido o cambio de componentes.", items: ["Pantallas y cambios de componentes", "Fallas de encendido, carga o conexión"], prepare: "Marca, modelo, referencia y qué ocurre. Avisa si hubo golpe o humedad.", published: true },
  { id: "computadores", title: "Computadores", need: "Mi computador necesita revisión", pitch: "Mantenimiento físico y de software, fallas de encendido o conexión.", items: ["Mantenimiento físico y de software", "Fallas de encendido, carga o conexión"], prepare: "Marca, modelo, sistema operativo y la falla. Haz copia de tus datos si es posible.", published: true },
  { id: "electronica", title: "Electrónica", need: "Una placa o circuito no funciona", pitch: "Soldadura y revisión. Primero se diagnostica si tiene arreglo.", items: ["Soldadura y revisión de placas electrónicas", "Diagnóstico antes de saber si hay reparación posible"], prepare: "Qué equipo es, para qué se usa, la falla y fotos.", published: true },
  { id: "consolas", title: "Consolas Xbox y PlayStation", need: "Mi consola falla", pitch: "Pendiente de aprobación.", items: [], prepare: "Consola, modelo exacto y qué ocurre.", published: false },
  { id: "controles", title: "Controles de videojuegos", need: "Mi control falla", pitch: "Pendiente de aprobación.", items: [], prepare: "Marca, modelo y qué control falla.", published: false },
];

export const deliveryTerms = "Domicilios en Bogotá y envíos nacionales sujetos a coordinación y cotización. El transporte no está incluido.";

export const productCategories =["Accesorios", "Piezas a medida", "Fabricación propia"] as const;

export const products: Product[] = [
  { id: "carcasa", name: "Carcasa impresa en 3D", category: "Piezas a medida", status: "example", statusLabel: "Referencia de ejemplo", summary: "Carcasa diseñada y fabricada por encargo para tu modelo. Es distinta de las fundas comerciales.", material: "Por confirmar según referencia", quoteNeeds: ["Marca y modelo exacto", "Color preferido"], diagram: "carcasa", tintable: true },
  { id: "soporte-celular", name: "Soporte de escritorio para celular", category: "Piezas a medida", status: "made-to-order", statusLabel: "Por encargo", summary: "Base impresa según el tamaño del equipo y la inclinación que prefieras.", material: "PLA, sujeto a disponibilidad", quoteNeeds: ["Modelo del teléfono", "Si lo usas con carcasa", "Color preferido"], diagram: "soporte", tintable: true },
  { id: "repuesto", name: "Pieza de reemplazo a medida", category: "Piezas a medida", status: "made-to-order", statusLabel: "Por encargo", summary: "Perillas, clips, tapas y uniones modeladas a partir de una referencia.", material: "PLA, si el uso lo permite", quoteNeeds: ["Foto con regla", "Dónde va instalada", "Si recibe calor o fuerza"], diagram: "repuesto" },
  { id: "caja-electronica", name: "Caja para ESP32 con pantalla", category: "Piezas a medida", catalogTypes: ["Tecnología"], status: "made-to-order", statusLabel: "Por encargo", summary: "Caja ajustada a la placa, pantalla OLED y puntos de conexión del proyecto.", material: "PLA, sujeto a disponibilidad", quoteNeeds: ["Modelo de la placa", "Medida de la pantalla", "Salidas de cables"], diagram: "caja", tintable: true },
  { id: "llavero", name: "Llavero con nombre", category: "Piezas a medida", catalogTypes: ["Llaveros"], status: "made-to-order", statusLabel: "Por encargo", summary: "Llavero o placa impresa con el texto que indiques.", material: "PLA, sujeto a disponibilidad", quoteNeeds: ["Texto exacto", "Cantidad", "Colores preferidos"], diagram: "llavero", tintable: true },
  { id: "resina", name: "Objetos en resina con molde", category: "Fabricación propia", status: "example", statusLabel: "En preparación", summary: "Esta línea todavía no tiene referencias confirmadas para cotizar.", material: "Por confirmar", quoteNeeds: ["Qué tipo de objeto te interesa"], diagram: "resina" },
];

export const nebula = {
  summary: "Aplicación Android para reproducir archivos MP3 y escuchar emisoras de radio por Internet, desarrollada con Flutter y Dart.",
  screenshots: [
    { src: "/images/nebula-d/nebula-inicio.jpg", title: "Inicio", alt: "Pantalla de inicio de Nebula con acceso a música y radio.", caption: "Inicio de Nebula." },
    { src: "/images/nebula-d/nebula-sintonia.jpg", title: "Sintonía", alt: "Sintonizador de Nebula Radio.", caption: "Sintonía de emisoras." },
    { src: "/images/nebula-d/nebula-ajustes.jpg", title: "Ajustes", alt: "Pantalla de ajustes de Nebula.", caption: "Ajustes de la aplicación." },
  ],
  playUrl: "https://play.google.com/store/apps/details?id=com.diegodebian.nebulasync",
};

export const contact = {
  email: "diegodebian.online@gmail.com",
  whatsappDisplay: "+57 311 2449753",
  whatsappUrl: "https://wa.me/573112449753",
  instagramUrl: "https://www.instagram.com/diegodebian.online/",
  instagramHandle: "@diegodebian.online",
};

export const profile = {
  name: "DiegoDebian",
  summary: "Desarrollador de software con formación en Física y Educación.",
  statement: "La Física ayuda a separar un problema en partes y comprobar cada una. La Educación aporta herramientas para explicar lo que se hace. El software, la electrónica y la fabricación digital conectan esas formas de trabajo.",
  education: "Formación en Física y Educación. Instituciones, títulos y periodos detallados por confirmar.",
  experience: "Desarrollo de software y formación. Cargos y periodos detallados por confirmar.",
  publications: "Libros y publicaciones: información por confirmar antes de publicar referencias.",
};

export const businessMode = `Atención coordinada por mensaje. ${deliveryTerms}`;
