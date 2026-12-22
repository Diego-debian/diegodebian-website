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
COMMERCE-UX-01: mejora visual y funcional integral, controlada y reversible. Objetivo de ejecución 1-2 días como estimación, no compromiso; evitar auditorías repetidas y refactorizaciones no solicitadas.

## Última acción ejecutada
Integrados desde `DiegoDebian_Agent_Handoff.zip` los documentos `ROADMAP.md`, `AGENTS.md` y `STATUS.md` en la rama `integration/body-studio-1-beta`, partiendo de HEAD `461b41a2d0ba248171683ab5fec5a18264a00ab4`. No se cambió de rama, no se modificó código ni se desplegó. El commit documental local de esta operación queda como HEAD actual; `qa/` y `.wrangler/` se preservaron.

## Para completar al finalizar próxima sesión
- Fecha y agente:
- Rama/HEAD inicial:
- Rama/HEAD final:
- Archivos cambiados:
- Pruebas y evidencias:
- Decisiones del propietario:
- Pendientes/bloqueos:
- Despliegue (debe ser NO salvo autorización):
- Próximo paso exacto:
