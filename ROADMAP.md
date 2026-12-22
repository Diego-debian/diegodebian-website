# DiegoDebian — Roadmap operativo
Actualizado: 2026-12-22. Estado: plan aprobado para preparar ejecución; ningún cambio web autorizado por este documento.

## Objetivo
Generar ventas desde diegodebian.online: experiencia profesional y consistente en PC/móvil, cotización funcional por WhatsApp, catálogo preparado para fabricación 3D, instrumentación y ecommerce posterior.

## Reglas de producto
- Marca pública: DiegoDebian. Evitar nombre personal e instituciones en contenido promocional; conservar identificación legal cuando corresponda y autorías en fuentes originales.
- Referencia visual: página Servicios de escritorio. Mantener paleta, estructura clara, imágenes grandes, jerarquía comercial; no rediseñar Servicios sin aprobación.
- Mobile-first, pero PC debe mantenerse excelente. Sin desbordamiento horizontal; scroll vertical normal permitido. No prometer bloqueo de orientación del navegador.
- Productos protagonistas; banners secundarios no deben competir. Productos: propuesta de dos carruseles independientes, un artículo visible por carrusel en PC, pendiente validación final de diseño.
- Herramientas: tarjetas con estilo Servicios y capturas reales. Nebula/QUYCA: revisar arquitectura de aplicaciones sin publicar QUYCA prematuramente.
- Formularios comerciales: selección visual, mínimo de datos, CTA WhatsApp con mensaje preparado y envío voluntario. Mantener destinos existentes. Preparar ecommerce sin introducir pagos/carrito aún.
- No inventar precios, inventario, datos legales, funcionalidades ni fotos de productos como si fueran reales.

## Entregas
1. COMMERCE-UX-01 (PRIORIDAD): navegación móvil intuitiva; jerarquía de Inicio/Productos/Herramientas; tarjetas y banners; formularios comerciales; PC y móvil; regresión de enlaces y WhatsApp. Una entrega integral, sin reescritura.
2. CATALOG-01: fichas de carcasas 3D, dispositivos/sismómetros cuando estén listos, variantes, costos y precios confirmados, envío/cotización.
3. TRUST-01: marca, privacidad, contacto, textos legales basados en hechos y auditoría de enlaces internos/externos.
4. ECOMMERCE-01: evaluar pasarela, carrito, inventario, pedidos, envíos y obligaciones antes de implementar.
5. CONTENT-01: videos, manuales, YouTube, TikTok, documentación; libros, derechos de autor, ISBN y Amazon como flujo separado.

## Criterio de aceptación de COMMERCE-UX-01
- Navegación clara en teléfono y PC; rutas existentes intactas.
- Diseño coherente con Servicios; ninguna modificación visual ajena al alcance.
- Formularios comerciales reducen fricción y abren WhatsApp con contexto correcto.
- Ningún control inaccesible, superposición o desbordamiento horizontal en anchos de prueba.
- Productos y CTA comerciales visibles y dominantes sobre banners secundarios.
- Figure Studio, Body Studio, descargas y herramientas existentes funcionan.
- No publicar hasta revisión del propietario.

## Estado y siguiente paso
Pendiente: iniciar COMMERCE-UX-01 con preflight Git y snapshot de referencia, implementar en rama aislada, ejecutar pruebas y presentar capturas/diff. No mezclar con el desarrollo interno de DD_BODY_STUDIO.
