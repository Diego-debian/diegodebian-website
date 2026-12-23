# DiegoDebian — Estado y relevo entre sesiones
Última actualización documental: 2026-12-22. Este archivo es un punto de partida, no sustituye verificar Git.

## Situación conocida
- Web pública funcional, aún con problemas visuales y de conversión en móvil y PC.
- Servicios en PC es referencia estética aprobada; no rediseñarla.
- Auditoría BRAND-PRIVACY-01 solo lectura: rama integration/body-studio-1-beta, HEAD 461b41a2..., Git sin cambios rastreados; qa/ y .wrangler/ no rastreados. No se ejecutó BRAND-PRIVACY-02 (usuario decidió reconsiderar alcance).
- DD Body Studio beta publicado. Mejoras internas BODY-STABILITY-01A y 01B en repositorio separado, sin autorización de despliegue en la web. No mezclar.
- Número y enlaces de WhatsApp configurados actualmente deben preservarse. Mostrar marca DiegoDebian; reducir exposición de datos personales en la UI comercial, sin prometer anonimato en WhatsApp ni omitir datos legalmente exigidos.

## Decisiones de diseño
- Mobile-first, revisar siempre escritorio.
- Menú móvil claro y único; evitar navegación duplicada/confusa.
- Inicio: imagen y CTA de venta protagonistas, no banners secundarios.
- Productos: propuesta de dos carruseles, un producto visible en cada uno en escritorio; respetar estructura comercial futura.
- Herramientas: tarjetas con estilo Servicios, capturas reales de apps.
- Formularios: selección visual, mínimos campos, WhatsApp funcional.
- Perfil/academia: marca en primer plano; sin nombres ni instituciones en tarjetas promocionales; no alterar referencias académicas externas.
- Nebula y futura QUYCA App: arquitectura por definir; no publicar información privada de QUYCA.

## Tarea actual
COMMERCE-UX-01: catálogo de Productos implementado localmente en la rama aislada; pruebas técnicas completas y revisión visual pendiente. No desplegar ni marcar bloques como aprobados antes de la revisión del propietario.

## Última acción ejecutada
Integrados desde `DiegoDebian_Agent_Handoff.zip` los documentos `ROADMAP.md`, `AGENTS.md` y `STATUS.md` en la rama `integration/body-studio-1-beta`, partiendo de HEAD `461b41a2d0ba248171683ab5fec5a18264a00ab4`. No se cambió de rama, no se modificó código ni se desplegó. El commit documental local de esta operación queda como HEAD actual; `qa/` y `.wrangler/` se preservaron.

Inicio de COMMERCE-UX-01: rama `feature/commerce-ux-01`, creada desde `integration/body-studio-1-beta` en HEAD `b1adc8f6b484a863cbf46084b543cf727eed183c`. `qa/` y `.wrangler/` permanecen sin rastrear y preservados. Alcance inicial: encabezado y navegación móvil compartidos; Body Studio, Figure Studio y demás aplicaciones quedan fuera.

Entrega de menú móvil: modificados `src/components/design-d/Header.astro`, `src/layouts/BaseLayout.astro` y `public/design-d/shell.css`. El menú hamburguesa se habilita para todas las páginas que usan el layout; abre una lista vertical de cinco enlaces con áreas de 48 px, actualiza `aria-expanded` y el nombre accesible, cierra con Escape o al seguir un enlace. Reglas CSS limitadas a menos de 880 px; escritorio conservado. Verificación `npm.cmd test`: Astro check PASS (61 archivos, 0 errores/avisos), build PASS (46 rutas). Chrome headless en preview: anchos 320, 360, 390, 768, 880, 1024 y 1440 px; sin overflow; cinco destinos responden 200; apertura, cierre por Escape, foco y navegación por enlace PASS; consola y solicitudes fallidas sin errores. Capturas comparativas guardadas fuera del repo en `%TEMP%/commerce_ux01_before_mobile.png`, `%TEMP%/commerce_ux01_after_mobile_open.png`, `%TEMP%/commerce_ux01_before_desktop.png` y `%TEMP%/commerce_ux01_after_desktop.png`. No se modificó `src/components/Header.astro`, Body Studio, Figure Studio ni otras aplicaciones; no hubo instalaciones, cambios Cloudflare ni despliegue. Estado tras pruebas: cambios locales sin commit, HEAD base `b1adc8f6b484a863cbf46084b543cf727eed183c`.

## Para completar al finalizar próxima sesión
- Fecha y agente: 2026-12-22, Codex.
- Rama/HEAD inicial de COMMERCE-UX-01: `feature/commerce-ux-01` / `b1adc8f6b484a863cbf46084b543cf727eed183c`.
- Rama/HEAD final: `feature/commerce-ux-01` / mismo HEAD base; cambios locales aún no confirmados.
- Archivos cambiados: `src/components/design-d/Header.astro`, `src/layouts/BaseLayout.astro`, `public/design-d/shell.css`, `src/components/design-d/CatalogBrowser.astro`, `src/components/design-d/ContactForm.astro`, `src/pages/herramientas/index.astro` y `STATUS.md`.
- Pruebas y evidencias: `npm.cmd test` PASS; Chrome/Playwright PASS en 320–1440 px, flujo de menú y formulario, tarjetas y destinos comprobados; capturas `%TEMP%` descritas arriba.
- Decisiones del propietario: revisión visual pendiente para navegación móvil, tarjetas y formulario; no marcar estos bloques como aprobados.
- Pendientes/bloqueos: aprobación visual del propietario a partir de las capturas comparativas; sin bloqueos técnicos conocidos.
- Despliegue: NO.
- Próximo paso exacto (bloques anteriores): revisar capturas comparativas de móvil y escritorio; no marcar como aprobados hasta recibir revisión visual.

## Actualización 2026-12-22 — tarjetas y formularios
- Rama y base: `feature/commerce-ux-01`, HEAD `b1adc8f6b484a863cbf46084b543cf727eed183c`; cambios locales sin commit. Navegación móvil implementada y probada técnicamente; aprobación visual pendiente.
- Cambios de este bloque: `src/components/design-d/CatalogBrowser.astro` y `src/pages/herramientas/index.astro` elevan a 44 px los CTA de tarjetas en móvil, incluso en pantallas bajas. `src/components/design-d/ContactForm.astro` vuelve opcional el nombre y usa el saludo «Hola, DiegoDebian» con nombre o sin él; los campos de necesidad y descripción siguen siendo obligatorios. No se cambiaron enlaces, destinos ni datos comerciales.
- Validación: `npm.cmd test` PASS; Astro check 61 archivos, 0 errores, 0 avisos, 0 hints; build PASS, 46 rutas. Playwright local PASS en 320, 390, 768, 880 y 1440 px para `/productos/`, `/herramientas/` y `/contacto/`; CTA móviles >=44 px, sin desbordamiento, rutas 200, destino de una tarjeta 200 y flujo de formulario con saludo «Hola, DiegoDebian» con/sin nombre PASS.
- Capturas comparativas persistentes: `reports/commerce-ux-01-review/`; incluye navegación antes/después y vistas finales de productos, herramientas y contacto en móvil y escritorio.
- Estado: no se modificaron ni agregaron archivos dentro de `qa/` o `.wrangler/`; no hubo commit ni despliegue. `git diff --check` PASS.
- Pendiente: aprobación visual del propietario de navegación, tarjetas y formulario antes de continuar. La verificación de WhatsApp fue local: se comprobó el mensaje preparado, sin abrir el enlace ni enviar datos.

## Actualización 2026-12-22 — catálogo de Productos
- Rama/HEAD: `feature/commerce-ux-01` / `b1adc8f6b484a863cbf46084b543cf727eed183c`; cambios locales sin commit.
- Archivos de esta entrega: `src/components/design-d/CatalogBrowser.astro`, `src/pages/productos/index.astro` y `STATUS.md`. Se conservaron los cambios locales previos de navegación, tarjetas y formulario.
- Funciones: categorías con vistas del catálogo, búsqueda normalizada, filtro por colección, filtros combinables, estado vacío, `Cargar más` (12 iniciales, hasta los 27 actuales), parámetros compartibles `buscar`, `tipo`, `coleccion`, `pagina`, cuadrícula 1/2/3/4 columnas según ancho y reparación del destino existente `/productos/#accesorios`. Las tarjetas mantienen enlaces a las fichas; WhatsApp permanece en la ficha y no se abrió en pruebas.
- Datos pendientes: no hay precios confirmados en los artículos priorizados. El llavero se conserva por encargo con diagrama, sin foto de una unidad fabricada. Los adornos existentes son vistas digitales, no fotos de piezas hechas. La carcasa no tiene foto verificada de una unidad fabricada ni detalle específico de modelo/medidas/material/precio; conserva el estado `Referencia de ejemplo` y no se presenta como disponible. Las imágenes de accesorios conservan su aviso ilustrativo.
- Pruebas: `npm.cmd test` PASS; Astro check 61 archivos sin errores, avisos ni hints; build PASS (46 rutas). Playwright PASS en 320, 360, 390, 768, 880, 1024 y 1440 px, sin overflow; categorías, búsqueda, colección, combinación, vacío, reset, paginación, URL compartible, teclado, 27 enlaces de ficha, enlace a accesorios y presencia del CTA WhatsApp comprobados sin enviar mensajes. `git diff --check` PASS.
- Capturas persistentes: `reports/commerce-ux-01-review/products-before-mobile.png`, `products-before-desktop.png`, `products-after-mobile-390.png` y `products-after-desktop-1440.png`.
- Decisión del propietario: se conservan las promociones actuales de Nebula en Inicio y Herramientas. La indicación de mantener Nebula como presentación secundaria y reducir su protagonismo aplica exclusivamente a `/productos/`; no se deben cambiar Inicio, Herramientas ni componentes compartidos que alteren su apariencia.
- Estado: sin commit ni despliegue. No se tocaron `qa/`, `.wrangler/`, otras aplicaciones ni otras páginas, salvo el ancla de catálogo para el enlace existente.
- Siguiente paso exacto: esperar aprobación visual del catálogo por parte del propietario; no publicar ni avanzar a otra fase.

## Actualización 2026-12-22 — integración local de imágenes comerciales aprobadas
- Rama/HEAD: `feature/commerce-ux-01` / `b1adc8f6b484a863cbf46084b543cf727eed183c`; cambios locales, sin commit ni despliegue.
- Originales preservados desde `Dispositivo blanco sobre mesa de madera.zip` en `reports/commercial-images-review-01/aprobadas/`. Se generaron derivados WebP ajustados sin recorte en `public/images/products/` para el llavero y tres vistas de carcasas; los diagramas existentes siguen disponibles como respaldo.
- Correspondencias: el llavero `DiegoDebian` ilustra el servicio de llaveros y su nombre es un ejemplo. Las vistas redonda frontal/posterior y cuadrada posterior ilustran el servicio general de carcasas 3D; no implican compatibilidad con teléfonos, ESP32 u otros equipos. Todas llevan la etiqueta `Visualización ilustrativa`.
- Pendientes de asociación: `Dispositivo blanco sobre mesa de madera.png` se conserva en originales, pero no se asignó a `caja-electronica` porque la imagen no confirma que corresponda a una caja para ESP32 con pantalla. La vista frontal redonda incluye cotas de 60 mm y 40 mm impresas; no se verificaron como especificación de fabricación y la ficha aclara que pertenecen solo a ese ejemplo. El llavero también incluye cotas impresas de 106 × 18 mm, no verificadas independientemente.
- Archivos de código de esta entrega: `src/data/catalog.ts`, `src/components/design-d/CatalogBrowser.astro`, `src/pages/productos/[id].astro` y este estado. Las imágenes se muestran completas con `object-fit: contain`; el llavero y la carcasa tienen galería en sus fichas. No se alteraron precios, inventario, características comerciales, `qa/`, `.wrangler/` ni otras aplicaciones.
- Validación: `npm.cmd test` PASS (Astro check: 61 archivos, 0 errores/avisos/hints; build: 46 páginas). Playwright local PASS a 360, 390 y 1440 px: sin desbordamiento; filtro Piezas 3D, búsqueda combinada y estado vacío; 27 fichas presentes; imágenes del llavero y carcasas cargan; galería de carcasa cambia de imagen; la ficha de caja ESP32 conserva su diagrama y no recibe una imagen no confirmada. `git diff --check` sin errores; Git muestra aviso de conversión LF/CRLF en archivos existentes.
- Capturas antes/después: `reports/commercial-images-review-01/antes/catalogo-360.png`, `catalogo-390.png`, `catalogo-1440.png`; y `reports/commercial-images-review-01/despues/catalogo-360.png`, `catalogo-390.png`, `catalogo-1440.png`, `ficha-llavero-390.png` y `ficha-carcasa-390.png`.
- Siguiente paso: revisión visual del propietario, en especial la escala de las fotos dentro de las tarjetas y las cotas impresas en las imágenes. No publicar ni desplegar hasta aprobación expresa.
- Comprobación de procedencia y rutas: SHA-256 de los cinco archivos extraídos coincide con el contenido de sus entradas originales del ZIP; las 27 fichas enlazadas y los nueve derivados WebP responden HTTP 200 en preview local.

## Actualización 2026-12-22 — rediseño local de fichas de producto
- Rama/HEAD: `feature/commerce-ux-01` / `b1adc8f6b484a863cbf46084b543cf727eed183c`; cambios locales sin commit ni despliegue. Se conservaron los cambios que ya estaban en el árbol.
- Archivos nuevos o modificados para esta entrega: `src/components/design-d/ProductGallery.astro`, `src/pages/productos/[id].astro` y `STATUS.md`. Se reutiliza la ruta dinámica existente; no se editaron catálogo, filtros, categorías, precios, disponibilidad, ni datos técnicos.
- Presentación: galería reutilizable con imagen completa, `object-fit: contain`, miniaturas horizontales en móvil, cambio de imagen y visor ampliado con cierre por botón o Escape. La etiqueta `Visualización ilustrativa` queda visible sobre la imagen y las aclaraciones largas se agrupan en `Sobre esta visualización`. La ficha pone nombre, resumen y condición de cotización antes de los controles; SKU y estado quedan en segundo plano. La acción de fabricación es principal, el formulario conserva su alternativa y `Diseñar y descargar gratis` queda como enlace secundario.
- Pruebas: `npm.cmd test` PASS; Astro check 62 archivos sin errores, avisos ni hints; build PASS (46 páginas). Playwright PASS para llavero y carcasa a 320, 360, 390, 768 y 1440 px, sin overflow. Carga y proporción de imágenes, cambio de miniatura, ampliación de la imagen seleccionada, cierre del visor, nota ilustrativa, pestañas de condiciones/relacionados, selectores, cantidad, texto personalizado, URLs de WhatsApp/formulario y enlace gratuito comprobados sin enviar mensajes.
- Capturas comparativas: `reports/commercial-images-review-01/ficha-redesign/before/` y `after/`; llavero y carcasa en 390 y 1440 px. Las vistas son capturas de viewport de navegador local, no aceptación en dispositivo físico.
- Pendiente: aprobación visual del propietario. Siguiente paso: revisar las cuatro capturas `after/`; no publicar ni desplegar hasta aprobación expresa.

## Actualización 2026-12-22 — corrección UX móvil de fichas
- Rama/HEAD: `feature/commerce-ux-01` / `b1adc8f6b484a863cbf46084b543cf727eed183c`; sin commit ni despliegue. Se preservaron cambios locales previos.
- Archivos de esta fase: `src/components/design-d/ProductGallery.astro`, `src/pages/productos/[id].astro` y `STATUS.md`. Catálogo, categorías, filtros, datos, precios, imágenes originales y aplicaciones no se modificaron; no se tocó `qa/` ni `.wrangler/`.
- Ajustes móviles: galería sin marco exterior redundante ni nota larga debajo; imagen completa, miniaturas horizontales solo cuando hay varias, ampliación compacta y etiqueta ilustrativa. Título, descripción y estado aparecen juntos; el precio sin confirmar se muestra como `Precio por cotización`; SKU se oculta en la vista principal móvil y permanece en Características. Cantidad y personalización ocupan filas amplias; colores se identifican como referencias. Las pestañas secundarias se acomodan en varias filas sin recortar etiquetas. El diseño base de escritorio conserva la presentación y el texto de precio anteriores.
- Nota visual: `Sobre esta visualización` quedó dentro de Condiciones, con acceso a la aclaración de las cotas. Las cotas visibles en el render del llavero (106 × 18 mm) y la carcasa (60 mm y 40 mm) no están verificadas. Para una fase posterior se propone preparar una versión comercial sin cotas, conservando los originales, y pedir aprobación antes de integrarla.
- Validación: `npm.cmd test` PASS (Astro check 62 archivos, 0 errores/avisos/hints; build 46 páginas). Playwright PASS para llavero y carcasa en 320, 360, 390, 768 y 1440 px, sin overflow; precio/estado/SKU responsive, campos, miniaturas, ampliación de imagen seleccionada, cierre Escape, nota secundaria, condiciones de entrega, relacionados, personalización, enlaces de WhatsApp/cotización y herramienta gratuita.
- Capturas de la corrección: `reports/commercial-images-review-01/mobile-correction/after/llavero-390.png`, `carcasa-390.png` y `llavero-1440.png`. Capturas previas de comparación: `reports/commercial-images-review-01/ficha-redesign/before/`.
- Siguiente paso: esperar aprobación visual móvil. No publicar ni desplegar hasta aprobación expresa.

## Cierre COMMERCE-UX-01 — 2026-12-22
- El propietario aprobó avanzar con el diseño actual. Esta aprobación cierra la espera de revisión visual registrada arriba; no autoriza merge ni despliegue.
- Rama revisada: `feature/commerce-ux-01`. HEAD de partida del cierre: `b1adc8f6b484a863cbf46084b543cf727eed183c`, desde `integration/body-studio-1-beta`. Preparación local para integración; el commit local de cierre se registra en la entrega.
- Cambios de sitio incluidos: `public/design-d/shell.css`, `public/images/products/`, `src/components/design-d/CatalogBrowser.astro`, `ContactForm.astro`, `Header.astro`, `ProductGallery.astro`, `src/data/catalog.ts`, `src/layouts/BaseLayout.astro`, `src/pages/herramientas/index.astro`, `src/pages/productos/[id].astro` e `index.astro`. `STATUS.md` documenta el cierre. No se cambiaron dependencias ni configuraciones de Cloudflare.
- Validación: `npm.cmd test` PASS (Astro check: 62 archivos, cero errores, avisos o hints; build: 46 páginas). Playwright PASS, 41/41 comprobaciones: rutas de Inicio, Servicios, Productos, herramientas y contacto; menú móvil; búsqueda, filtros, estado vacío, cargar más y acceso HTTP 200 a las 27 fichas; llavero/carcasa, galería, ampliación, WhatsApp, formulario de cotización y enlace gratuito; catálogo sin desbordamiento a 320, 360, 390, 768 y 1440 px; sin errores de página.
- Revisión de artefactos: `dist/` contiene el sitio estático y las herramientas esperadas; no incluye `qa/`, `.wrangler/` ni `reports/`. El escaneo acotado de `src/` y `public/` no encontró patrones de credenciales o claves privadas. Los archivos locales de QA, Wrangler y revisión se preservaron y no se agregan a la integración.
- Pendiente comercial: las cotas mostradas en renders del llavero (106 × 18 mm) y carcasa (60 mm y 40 mm) no están verificadas; no se presentan como especificaciones confirmadas. Si se requiere, preparar más adelante una versión comercial sin cotas, conservar los originales y pedir aprobación antes de integrarla.
- Riesgo conocido: las imágenes de carcasas son referencias visuales ilustrativas; no acreditan compatibilidad con teléfonos, ESP32 u otros dispositivos. La imagen de caja para ESP32 continúa sin asociación comercial nueva.
- Siguiente paso: integrar esta rama mediante revisión/merge autorizado por separado. No publicar ni desplegar como parte de este cierre.

## HOME COMERCIAL 01 — 2026-12-22
- Rama: `feature/home-commercial-01`. Base y HEAD inicial: `57202c53994ba3c14de02f10f4324e515e974f9e`. Sin commit, merge, push ni despliegue.
- Alcance: cambio exclusivo en la zona comercial de `src/pages/index.astro`. Presenta llavero personalizado, carcasa/piezas 3D y adorno con imágenes del catálogo; usa CTA a fichas y al formulario existente, sin cambiar su lógica. Muestra las cuatro herramientas existentes con sus estados actuales.
- Veracidad visual: las imágenes mantienen proporciones y etiquetas ilustrativas. La tarjeta de llavero aclara que el nombre es un ejemplo y que sus cotas no están verificadas; la de carcasa aclara que medidas y compatibilidad se confirman al cotizar. Para la portada se eligió la vista posterior aprobada de la carcasa, que no muestra cotas. Catálogo y fichas no cambiaron.
- Preservación: encabezado, barra de Servicios, banner Nebula y pie siguen en el mismo lugar y su marcado no se modificó. No se tocaron Figure Studio, DD Body Studio, QUYCA, Nebula ni `qa/`, `.wrangler/` o `reports/`.
- Validación: `npm.cmd test` PASS (Astro check 62 archivos, cero errores/avisos/hints; build 46 páginas). Playwright PASS, 35/35 comprobaciones en 320, 360, 390 y 1366 px: sin overflow, imágenes cargadas sin recorte, CTAs visibles, rutas de producto/cotización/herramientas/Servicios/Nebula 200, foco y activación por teclado, sin errores de página. `git diff --check` PASS.
- Capturas sin alterar (Edge 159.0.4402.55, headless, DPR 1, preview local): `%TEMP%\DiegoDebian-HOME-COMERCIAL-01-review-20261222-183145\`. Incluye móvil 320/360/390, desktop 1366×768, vistas completas y `metadata.json`. Capturas base: `%TEMP%\DiegoDebian-HOME-COMERCIAL-01-20261222-181417\`.
- Referencia: no se encontró una maqueta comercial independiente. Para avanzar se usó provisionalmente la captura aprobada de la portada existente en `qa/DD_HOME_PAGE_FLIP_01/08_evidencias/estado-productos-izquierda-1350x580.png`. Si el propietario se refería a otra imagen, revisar el diseño contra ella antes de aprobar este bloque.
- Cambio de comportamiento visual: los carruseles y su cambio automático de página se sustituyeron por tarjetas estáticas en la zona comercial. Servicios, Nebula y el pie siguen disponibles.
- Siguiente paso: revisión visual del propietario; conservar esta rama sin commit hasta aprobación.

## HOME COMERCIAL 01 — ajuste final — 2026-12-22
- Rama/HEAD: `feature/home-commercial-01` / `57202c53994ba3c14de02f10f4324e515e974f9e`. Se preservan los cambios locales existentes; no se creó commit ni se hizo merge, push o despliegue.
- Archivos modificados para esta entrega: `src/pages/index.astro` y `STATUS.md`. La intervención permanece en la zona comercial de Inicio; no se cambiaron el encabezado, la navegación, Servicios, Nebula, el pie, catálogo, fichas ni aplicaciones. Se conservaron los cuatro enlaces de herramientas gratuitas.
- Presentación: hero comercial con llavero protagonista y CTA visibles, tres accesos compactos a llaveros, carcasas/piezas 3D y adornos. En móvil las tres imágenes se ven sin recortar; Papá Noel tiene su etiqueta fuera de la ilustración. Se conservan las identificaciones de imagen ilustrativa y la nota de cotas sin verificar. No se añadieron datos de precio, disponibilidad, compatibilidad o plazo.
- Comparación visual: se usó la captura disponible `qa/DD_HOME_PAGE_FLIP_01/08_evidencias/estado-productos-izquierda-1350x580.png`; no se encontró una maqueta comercial independiente. La captura de referencia usa dos carruseles para Productos y Herramientas. El resultado actual usa una composición de hero con imagen destacada, tres accesos de producto y una franja con las cuatro herramientas; Servicios y Nebula conservan su presentación. Esta diferencia es deliberada dentro del ajuste solicitado.
- Validación final: `npm.cmd test` PASS (Astro check: 62 archivos, 0 errores, avisos o hints; build: 46 páginas); `git diff --check` PASS. Playwright local con Edge headless, DPR 1, anchos 320, 360, 390 y 1366 px: Inicio respondió 200, sin overflow ni errores de página; CTA comerciales visibles; foto principal dentro de su contenedor; todas las imágenes cargadas; tres ofertas y cuatro herramientas presentes. Las 21 rutas internas enlazadas desde Inicio respondieron 200.
- Capturas completas de esta revisión: `%TEMP%\DiegoDebian-HOME-COMERCIAL-01-final-20261222\home-320.png`, `home-360.png`, `home-390.png`, `home-1366.png` y `metadata.json`. Son capturas del preview local, no pruebas en dispositivos físicos.
- Pendiente/riesgo: las imágenes son ilustrativas y las cotas visibles en el render del llavero no están verificadas. No se alteraron las imágenes originales. Estado final: listo para revisión visual; no publicar sin autorización separada.

## Integración HOME-COMMERCIAL-01 — 2026-12-22
- Rama integrada: `integration/body-studio-1-beta`. La rama de trabajo `feature/home-commercial-01` parte de `57202c53994ba3c14de02f10f4324e515e974f9e`; la integración se verificó como descendiente de `b1adc8f6b484a863cbf46084b543cf727eed183c` y se aplicó por fast-forward, sin usar `main`.
- Commit de portada: `3b85bc5a34bc13854a8d0fd61535a6c85e309d6e` (`feat(home): finalize approved commercial homepage`). Incluye `src/pages/index.astro` y `STATUS.md` solamente. La punta integrada es este mismo commit antes de esta nota documental.
- Validación posterior a integrar: `npm.cmd test` PASS (Astro check: 62 archivos, 0 errores/avisos/hints; build: 46 páginas); `git diff --check` PASS. Playwright local: 36/36 rutas en HTTP 200, incluidas Inicio, Productos, 27 fichas, Servicios, Herramientas, Body Studio, Figure Studio, Keychain Studio, Christmas Studio y Nebula; sin errores de página.
- Preservación: `.wrangler/`, `qa/`, `reports/` y las aplicaciones existentes permanecen intactos. No se hizo push ni despliegue.
- Riesgo pendiente: cotas impresas del render de llavero sin verificar; imágenes identificadas como ilustrativas. Siguiente paso: autorización separada si se desea publicar.
