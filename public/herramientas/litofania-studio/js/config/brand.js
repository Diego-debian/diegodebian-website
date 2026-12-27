// Identidad y destino comercial de DiegoDebian. Único lugar donde se configura.
// El número está verificado en src/data/commercial.ts del sitio y en https://diegodebian.online (2026-12-26).
// Si se deja vacío, la interfaz avisa de que falta configurarlo y no abre WhatsApp.
export const BRAND = Object.freeze({
  name: 'DiegoDebian',
  whatsapp: document.querySelector('.app')?.dataset.whatsapp ?? '',          // solo dígitos, con indicativo de país
  whatsappDisplay: '+57 311 2449753'
});
