# Integración del Estudio de litofanías

## Reconstrucción para publicación — 2026-12-27

La primera integración se preparó sobre `main` (`48fcb4e1f5454a006bcdaad4f19de16bcfd6b5b8`), pero esa base no contenía la publicación más reciente de QR Art Studio. El registro de `STATUS.md` y la comprobación del sitio público identificaron `e532f702c57235d40455fb852ee7683be33bdd6a` en `integration/qr-art-studio-01` como la base que corresponde a la versión desplegada: ese commit contiene la corrección de QR y las páginas actuales de Inicio, Herramientas y Body Studio.

Se creó un worktree de publicación separado, rama local `feature/lithophane-studio-production-base`, y se aplicaron allí los dos commits de Litofanía Studio (`3e0897ba167c10896484d91d92ee6e7bed015620` y `d2d3832358001d4390afdcff05446c340b2e367d`). El resultado local es `faca9be`. El diff desde `e532f70` queda en la integración de Litofanía, el enlace de catálogo, las cabeceras de sus recursos y documentación/evidencias; no cambia archivos de QR Art Studio, Body Studio, Inicio ni el diseño de navegación.

### Verificación sobre la base reconstruida

- `npm.cmd test`: Astro check PASS (66 archivos, 0 errores/avisos/hints) y build PASS (49 páginas; incluye QR y las dos rutas de Litofanía).
- Suite del motor en el origen `feature/cierre-cautivo` (`node --test tests/*.test.mjs`): 63/63 PASS.
- Edge headless sobre el preview reconstruido: cargó un PNG local de demostración, recorrió espesores, colores, huecos, LED y USB-C, comprobó el destino comercial sin abrir WhatsApp, cambió el producto, reinició y volvió a edición; cero errores JavaScript.
- Descargas reales del preview: el ZIP de litofanía contiene 1 3MF y sus miniaturas `Metadata/thumbnail.png` y `Metadata/object_1.png`; el ZIP de lámpara de la muestra sin huecos opcionales contiene 4 3MF, una guía y medidas, con las dos miniaturas embebidas en cada 3MF. Al agregar huecos USB-C se incluyen las piezas opcionales correspondientes.
- Edge headless, DPR 1, 1440×900 y 390×844: Inicio, Herramientas, ficha y editor locales respondieron HTTP 200. Producción respondió HTTP 200 para Inicio, Herramientas, QR Art Studio y Body Studio; ambas rutas públicas de Litofanía todavía responden 404.
- Comparación visual de Inicio: la única diferencia visible es la tarjeta nueva de Litofanía en el bloque de herramientas. Las tarjetas de QR y Body, encabezado, catálogo, paleta y distribución restante coinciden. El carrusel inicial de Herramientas se conserva; Litofanía aparece en su página siguiente.
- Capturas comparables (Edge headless, DPR 1): `%TEMP%/lithophane-production-base-comparison-20261227/`. Los archivos `prod-*` son capturas públicas y `local-*` son del build de `faca9be`; móvil significa viewport responsive emulado, no dispositivo físico.
- La suite extensa `tests/e2e-studio.mjs` del origen no completó ni produjo resultados en esta ejecución, por lo que no se marca como PASS. El recorrido funcional integrado acotado y las dos descargas del preview sí pasaron en la rama reconstruida; queda pendiente repetir la matriz extensa de huecos y viewports de esa suite.

### Publicación

La integración se publicó mediante push normal a `integration/qr-art-studio-01`, referencia remota `a99ac5d32af009472e5e8b691e8c42ee362cc78f`, descendiente de `e532f70`. Sin force push. La publicación pública no se completó: después de 37 segundos ambas rutas de Litofanía seguían HTTP 404, mientras Inicio, Herramientas, QR Art Studio y Body Studio respondían HTTP 200. No se ejecutó Wrangler manual. El repositorio no contiene la configuración de Cloudflare Workers Builds para identificar por qué el push no activó el despliegue. El commit anterior de producción es `e532f702c57235d40455fb852ee7683be33bdd6a`. Para revertir la integración en la rama remota, revertir en orden inverso `a99ac5d`, `faca9be` y `61013c6`, y hacer push normal del commit de reversión.

Fecha: 2026-12-27. Rama aislada `feature/lithophane-studio-integration`, creada desde `main` (`48fcb4e1f5454a006bcdaad4f19de16bcfd6b5b8`). El checkout `integration/qr-art-studio-01` no se usó para editar ni fue cambiado de rama. Esta herramienta no depende de los cambios locales de QR Art Studio.

## Rutas

- Ficha pública propuesta: `/herramientas/litofania-studio/`.
- Editor Astro: `/herramientas/litofania-studio/editor/`.
- Recursos locales: `public/herramientas/litofania-studio/`.

La ficha usa `BaseLayout` y la tarjeta de herramientas existente. El editor conserva `studio.css`, las vistas de móvil/tablet/PC, el visor Three.js y el motor de geometría. El número de WhatsApp se toma de `src/data/commercial.ts`; la configuración local solo lee ese valor y no mantiene otro número. No se agregaron paquetes ni se cambió `package-lock.json`.

## Dependencias y licencias revisadas

| Componente | Versión incluida | Licencia registrada en origen |
|---|---|---|
| Three.js | r128 / 0.128.0 | MIT |
| manifold-3d | 4.0.0 | Apache-2.0 |
| Bricolage Grotesque (subconjunto latino) | archivos locales en `vendor/fonts/` | SIL OFL 1.1 |
| Atkinson Hyperlegible (subconjunto latino) | archivos locales en `vendor/fonts/` | SIL OFL 1.1 |
| Logotipo y favicon | recursos de `assets/brand/` | DiegoDebian; origen y hashes en `assets/brand/ORIGEN.md` |

Se conservan los avisos/licencias incluidos junto al vendor. Three.js r128 es una versión antigua según la guía de origen; actualizar dependencias no forma parte de esta integración. No se hizo un escaneo de vulnerabilidades actualizado.
## Origen

Se integró el estado de `lithoponias-diegodebian-final`, rama `feature/cierre-cautivo`, commit `fcef60cbfd1595a65c307211f5acb8f3f9d1e5d9`. Se confirmó que `6e860c902f27fab9bd7faf20780341a63ff7b7f4` es ancestro, que el cierre cautivo está en el commit final y que este incluye la simplificación móvil (`bbb820f`). No se usó `feature/mobile-simplification` como punta final.

Se copiaron CSS, módulos activos, vendor y marca. No se incorporaron `taller.html`, herramientas técnicas antiguas, pruebas, documentación de origen, fotografías personales ni paquetes de muestra. Los archivos de runtime no cargan dependencias desde CDN.

## Comportamiento integrado

Las fotografías se validan y procesan en el navegador; no se suben ni se guardan en el servidor. El diseño se conserva localmente sin incluir el contenido de la foto. La acción «Te lo imprimimos» abre el destino comercial verificado con un mensaje preparado. El botón principal de descarga ahora exporta la lámpara o la litofanía sola según la selección actual; el ZIP contiene 3MF y miniaturas. «Crear una nueva» y «Volver a editar» conservan el flujo de la aplicación fuente.

`public/_headers` define CSP local, `nosniff`, `no-referrer`, restricciones de permisos y el MIME `application/wasm` para Manifold. `taller.html` no está en la salida construida ni en la navegación.

## Evidencias y pruebas

Capturas: ficha integrada `reports/lithophane-studio-integration/ficha-pc.png` y `ficha-mobile.png`; editor `editor-pc.png`, `editor-tablet.png` y `editor-mobile.png`; paso final `editor-finish-pc.png`. La captura PC de 1280×800 se usa como preview real de la tarjeta; muestra la imagen de ejemplo incluida, no una foto de cliente.

- Astro check: PASS, 62 archivos, cero errores, avisos o hints.
- Astro build: PASS, 48 rutas estáticas.
- Pruebas Node del origen: PASS, 63/63; incluyen validación de imágenes, saneado, privacidad, ZIP/3MF y geometría del cierre cautivo.
- Preview en Edge a 1280×800, 768×1024 y 390×844: rutas de ficha/editor 200, sin overflow horizontal ni errores JS. Las solicitudes de runtime fueron locales; al subir un archivo, DevTools vio su URL `blob:` local, sin destinos externos.
- Recorrido integrado: PASS para carga local de PNG, selección de espesor, paleta, editor de huecos, pestaña de parámetros USB-C, ajuste de filas LED, selector de producto, «Crear una nueva» y «Volver a editar». La foto de prueba no apareció en `localStorage`.
- Descarga integrada real previa: «Solo litofanía» generó un ZIP con 1 archivo 3MF; «Lámpara» generó un ZIP con 5 archivos 3MF en la configuración con huecos opcionales. Las miniaturas están dentro de cada 3MF (`Metadata/thumbnail.png` y `Metadata/object_1.png`), no como PNG al nivel raíz del ZIP. Los ZIP pasaron la lectura de directorio central.
- La URL de cotización apunta a `wa.me/573112449753`; la prueba no abrió WhatsApp ni envió mensajes.
- La suite CDP completa del origen se inició, pero no entregó salida ni resultados mientras Edge arrancó; se interrumpió y no se considera PASS. La prueba integrada específica sí recorrió la subida local, color, hueco USB-C, ambos productos, sus ZIP reales, reinicio y edición.

## Límites pendientes

Las capturas son de Edge emulado en escritorio con viewports responsive, no de teléfonos físicos. No se hizo prueba física de impresión, encaje, retén, iluminación, USB-C, calor ni laminado. El preview local de Astro no aplica por sí mismo las cabeceras de `_headers`; se comprobó su contenido en el artefacto. No se desplegó ni se verificó el comportamiento de cabeceras en Cloudflare activo.

## Vista previa local

Desde este worktree, con el junction local `node_modules` disponible:

```powershell
node node_modules\astro\bin\astro.mjs preview --host 127.0.0.1 --port 4322
```

Abrir `http://127.0.0.1:4322/herramientas/litofania-studio/` o añadir `editor/` para abrir el asistente.

## Reversión

La integración está en una rama local separada de `main`. Para descartarla, cerrar el preview, conservar o copiar antes cualquier evidencia que se quiera guardar y quitar el worktree con `git worktree remove C:\Users\sysadmin\Documents\2026\proyectostecnologicos\diegodebian_web_lithophane_studio`; después puede borrarse la rama `feature/lithophane-studio-integration` cuando ya no esté asociada a un worktree. No se requiere tocar ni limpiar `integration/qr-art-studio-01`.

No se hizo push, merge ni despliegue.
