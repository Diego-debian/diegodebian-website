/* Configuración del sitio: lo único que el propietario debe editar para publicar.
 * No contiene datos de usuarios. Nada de esto se envía a ningún servidor por sí solo. */
(function (root) {
  'use strict';
  root.DD_SITE = Object.freeze({
    // Dirección a la que vuelve el enlace «Volver a diegodebian.online». Déjela vacía para ocultar el enlace.
    homeUrl: 'https://diegodebian.online/',
    homeLabel: 'diegodebian.online',
    // WhatsApp comercial oficial de DiegoDebian: el mismo del sitio (diegodebian_web, src/data/commercial.ts → whatsappUrl).
    // Formato internacional, SOLO dígitos, sin «+». VACÍO = el botón «Solicitar fabricación por WhatsApp» queda sin destino.
    whatsappNumber: '573112449753',
    whatsappDisplay: '+57 311 2449753'
  });
})(typeof window !== 'undefined' ? window : globalThis);
