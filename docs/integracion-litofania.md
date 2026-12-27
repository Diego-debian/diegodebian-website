# Integración del Estudio de litofanías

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
- Descarga integrada real: «Solo litofanía» generó un ZIP de 783 549 bytes con 1 archivo 3MF y 2 PNG; «Lámpara» generó un ZIP de 175 719 bytes con 5 archivos 3MF y 10 PNG. Ambos ZIP pasaron la lectura de directorio central.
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