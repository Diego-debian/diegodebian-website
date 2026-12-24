export function getCommercialConfig() {
  return window.DD_QR_STUDIO_CONFIG || {
    whatsappUrl: '',
    message: 'Hola, quiero solicitar una personalización de QR Art Studio.',
  };
}
