---
name: diegodebian-commerce
description: >
  Guía oficial para evolucionar DiegoDebian.online hacia una plataforma de
  comercio electrónico y servicios técnicos conservando estrictamente DESIGN.md,
  la arquitectura Astro y los editores 3D existentes.
---

# DiegoDebian Commerce

## 1. Identidad visual y preservación estricta
- Conservar **DESIGN.md** y la hoja de diseño vigente (`public/design-d/tokens.css`, `base.css`, `styles.css`, `astro-adaptations.css`):
  - **Colores oficiales:** Grafito `#101820`, Marfil `#F5F4EF`, Carmesí `#E90045`, Verde medida/confirmación `#157D70` / `#10695E`, Cian `#00C8E0`, Violeta `#A020C0`.
  - **Tipografías:** `Archivo D` (títulos y botones) y `Source Sans D` (cuerpo).
  - **Navegación:** Encabezado horizontal institucional con logotipo oficial. Prohibido convertir el sitio en panel administrativo o añadir barras laterales permanentes.
- **No modificar los editores existentes:** Preservar intactos `Figure Studio` (incluyendo commit `83913fc`), `Keychain Studio`, `Christmas Studio` y sus motores geométricos.

## 2. Orientación comercial y diferenciación de acciones
Toda tarjeta, ficha o sección debe dejar clara la acción principal del usuario:
1. **Comprar:** Productos o accesorios con disponibilidad confirmada (vía WhatsApp inicialmente; preparados para carrito futuro).
2. **Solicitar fabricación:** Piezas 3D, llaveros, adornos y figuras personalizadas bajo pedido.
3. **Cotizar:** Servicios técnicos (reparación electrónica, software/automatización e IA, formación tecnológica).
4. **Utilizar herramienta gratuita:** Aplicaciones web sin registro que atraen usuarios y enlazan a *Solicitar fabricación*.

- **Canal comercial inicial:** **WhatsApp** es el canal principal para cerrar compras, pedidos de fabricación y cotizaciones, prellenando el tema, producto o variante seleccionada.

## 3. Reglas de datos, precios y veracidad
- **Cero invenciones:** Prohibido inventar existencias, precios, descuentos, reseñas, testimonios o fotografías falsas.
- **Precios en COP:** Mostrar precios en pesos colombianos (`COP`) **solo cuando estén confirmados** en los archivos de datos; de lo contrario, mostrar modalidad explícita (*Consultar por WhatsApp* o *Se cotiza según medidas y material*).
- **Fotografías protagonistas:** Priorizar fotografías reales optimizadas (`.webp`/`.png`) sobre diagramas cuando existan; mantener diagramas `.dg` únicamente como apoyo técnico o cuando no haya foto aprobada.

## 4. Arquitectura de catálogo escalable
- **Fuente única de datos (`src/data/`):** Todos los productos, accesorios, servicios y herramientas deben vivir en módulos de datos tipados (`catalog.ts`, `commercial.ts`, `accessories.ts`, `tools.ts`).
- **Listados y categorías (criterio Baymard / Electronilab adaptado):**
  - Agrupar variantes (color, material, acabado) dentro de una misma tarjeta/ficha en lugar de duplicar tarjetas.
  - Mostrar por tarjeta: fotografía protagonista, etiqueta de estado/acción, nombre, descripción breve, precio en COP (si existe) o modalidad, y CTA directo.
  - Activar filtros por categoría y paginación progresiva conforme crezca el inventario (sin mostrar controles vacíos cuando hay pocos ítems).
- **Fichas individuales (`src/pages/productos/[id].astro`):**
  - Mostrar galería/fotografía, especificaciones técnicas (categoría, dimensiones, material, estado), selector de personalización/variantes, precio en COP o cotización, y CTA directo a WhatsApp.
- **Preparación futura (sin implementar aún):** Mantener identificadores estables (`id`, `sku`, `category`, `priceCop`, `inStock`, `customizable`) para conectar carrito, inventario y pasarela de pagos en una fase posterior sin rehacer el frontend.

## 5. Composición responsive, escritorio 1366×768 y accesibilidad
- **Mobile-first:** Diseñar primero para lectura y compra cómoda en celular (`360px–430px`), con desplazamiento vertical natural en fichas y listados largos.
- **Escritorio (`1366×768` al 100 %):** Evitar tarjetas sobredimensionadas y espacios vacíos innecesarios; usar cuadrículas compactas de 3 o 4 columnas para mostrar vistas principales completas y reducir la altura del pie de página.
- **Accesibilidad:** Conservar `<main>`, saltos de foco visibles (`:focus-visible`), contraste AA, `alt` descriptivo, `width`/`height` explícitos y `prefers-reduced-motion`.
