# DD_WEB_REFINEMENT_01 — resultados locales

Fecha: 2026-12-15. Revisión en Microsoft Edge 159.0.4402.55 con Playwright Core, sin instalar dependencias. Capturas tomadas a escala 1 en viewport responsive de escritorio o móvil; no son capturas de un teléfono físico ni equivalen a aprobación visual del propietario.

## Capturas

| Vista | Archivo | Dimensiones |
| --- | --- | ---: |
| Inicio, escritorio | `inicio-escritorio.png` | 1440 × 960 |
| Servicios, móvil | `servicios-movil.png` | 390 × 844 |
| Figure Studio, encabezado móvil | `encabezado-figure.png` | 390 × 844 |
| Keychain Studio, encabezado móvil | `encabezado-keychain.png` | 390 × 844 |
| Christmas Studio, encabezado móvil | `encabezado-christmas.png` | 390 × 844 |

Las imágenes originales de esta revisión están en esta carpeta. `CAPTURAS.sha256` registra sus hashes SHA-256; `capture_and_check.mjs` reproduce las verificaciones de navegador y regenera las capturas.

## Comprobaciones

- Inicio escritorio: los carruseles conservan tarjetas grandes, con separación pareja en ambos extremos; las imágenes medidas en las tarjetas visibles tienen entre 259 y 292 px de alto. El elemento `astro-dev-toolbar` no aparece.
- Servicios móvil: vista de 390 × 844 px; alto del documento y viewport, ambos 844 px; ancho del documento y viewport, ambos 390 px; footer visible y cuatro ilustraciones presentes. La rotación automática llega a `2 de 4`; la flecha cambia a `3 de 4`; el contador se mantiene durante la pausa de interacción y con `prefers-reduced-motion`.
- Navegación de aplicaciones: desde cada presentación se abre localmente `editor/index.html`. En los tres editores, el logotipo corporativo tiene destino `/` y al pulsarlo carga la raíz local; el botón con casa carga la presentación correcta.
- Figure Studio: `beforeunload` cancela la salida cuando el proyecto está marcado como modificado; **Nuevo** abre la confirmación existente. Keychain Studio abre el diálogo existente y deja disponible **Restablecer valores iniciales**; Christmas Studio vuelve al catálogo de plantillas con **Nuevo**.
- Consola: cero errores `pageerror` en las páginas revisadas.
- `npm.cmd run check`: 57 archivos, cero errores, avisos o sugerencias. `npm.cmd run build`: compilación estática de 46 páginas. Los enlaces usan rutas absolutas desde `/` y los editores se emitieron en sus rutas explícitas `editor/index.html`; esto comprueba el artefacto estático local, no una petición al sitio productivo.
- Puerto local: `http://127.0.0.1:4321/` responde HTTP 200 y continúa escuchando en el PID 9604.
- Espacio libre en C: aproximadamente 67,2 GiB / 72,2 GB (supera el mínimo solicitado de 50 GB).

## Git y revisión

- Rama: `feature/dd-services-commercial-01`.
- Checkpoint previo a la intervención: `da1f032` (`checkpoint: preserve approved services mobile state`), que guardó la modificación de Servicios y el informe pendiente que ya existían antes de este trabajo.
- El trabajo de refinamiento y sus capturas quedan sin commit para revisión del propietario. Los archivos temporales existentes bajo `.wrangler/` se conservaron fuera de Git.
- No se publicó ni se hizo push. Se espera aprobación visual antes de continuar.
