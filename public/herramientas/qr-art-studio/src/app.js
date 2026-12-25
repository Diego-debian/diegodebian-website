import { createQrEngine } from './engine.js';
import { getCommercialConfig } from './config.js';

const engine = createQrEngine(window.qrcode, window.jsQR);
const $ = (selector) => document.querySelector(selector);
const state = { step: 1, image: null, imageUrl: '', fileName: '', result: null };
const titles = ['Elige tu imagen', 'Destino del QR', 'Elige el estilo', 'Tu QR está listo'];
const kickers = ['01 · IMAGEN', '02 · DESTINO', '03 · ESTILO', '04 · RESULTADO'];

function clearMessage() {
  $('#wizard-error').textContent = '';
  $('#url-error').textContent = '';
}
function setError(message) {
  $('#wizard-error').textContent = message;
}
function showStep(step, focusHeading) {
  state.step = step;
  $('.qr-art-app').dataset.step = String(step);
  document.querySelectorAll('[data-panel]').forEach((panel) => {
    panel.classList.toggle('hidden', Number(panel.dataset.panel) !== step);
  });
  document.querySelectorAll('[data-step-label]').forEach((item) => {
    const itemStep = Number(item.dataset.stepLabel);
    item.classList.toggle('is-active', itemStep === step);
    item.classList.toggle('is-complete', itemStep < step);
    if (itemStep === step) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  });
  const progress = $('#step-progress');
  progress.setAttribute('aria-valuenow', String(step));
  progress.setAttribute('aria-valuetext', 'Paso ' + step + ' de 4: ' + titles[step - 1]);
  $('#progress-fill').style.width = ((step - 1) / 3 * 100) + '%';
  $('#step-title').textContent = titles[step - 1];
  $('#step-kicker').textContent = kickers[step - 1];
  $('#step-count').textContent = step + ' / 4';
  $('#preview-title').textContent = 'Vista previa';
  $('#back-button').disabled = step === 1;
  $('#next-button').classList.toggle('hidden', step === 4);
  $('#next-button').textContent = step === 3 ? 'Crear mi QR →' : 'Siguiente →';
  clearMessage();
  // Cada paso empieza arriba: evita quedar a media página tras pulsar un botón inferior.
  if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: 'instant' });
  if (focusHeading) {
    $('#step-title').setAttribute('tabindex', '-1');
    $('#step-title').focus({ preventScroll: true });
  }
}
function updatePreview() {
  const stage = $('#preview-stage');
  stage.replaceChildren();
  if (state.result) {
    const canvas = document.createElement('canvas');
    canvas.className = 'preview-canvas';
    canvas.width = state.result.artisticCanvas.width;
    canvas.height = state.result.artisticCanvas.height;
    canvas.getContext('2d').drawImage(state.result.artisticCanvas, 0, 0);
    stage.append(canvas);
    $('#preview-tag').textContent = state.result.verification.verified ? 'VERIFICADO' : 'REVISAR';
    $('#preview-tag').classList.toggle('is-ready', state.result.verification.verified);
  } else if (state.imageUrl) {
    const image = document.createElement('img');
    image.className = 'preview-image';
    image.src = state.imageUrl;
    image.alt = 'Vista previa de la imagen para el QR';
    stage.append(image);
    $('#preview-tag').textContent = 'IMAGEN LISTA';
    $('#preview-tag').classList.add('is-ready');
  } else {
    const placeholder = document.createElement('div');
    placeholder.className = 'preview-placeholder';
    placeholder.innerHTML = '<span class="preview-icon" aria-hidden="true">✦</span><strong>Tu diseño empieza aquí</strong><span>Avanza para crear tu código artístico</span>';
    stage.append(placeholder);
    $('#preview-tag').textContent = 'EN PROCESO';
    $('#preview-tag').classList.remove('is-ready');
  }
}
function handleImage(file) {
  clearMessage();
  if (!file) return;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
    setError('Elige un archivo JPG, PNG o WEBP.');
    return;
  }
  if (state.imageUrl) URL.revokeObjectURL(state.imageUrl);
  const imageUrl = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => {
    state.image = image;
    state.imageUrl = imageUrl;
    state.fileName = file.name;
    $('#image-preview').src = imageUrl;
    $('#destination-image-preview').src = imageUrl;
    $('#image-name').textContent = file.name;
    $('#image-selection').classList.remove('hidden');
    $('#upload-card').classList.add('hidden');
    $('#preview-title').textContent = 'Vista previa';
    state.result = null;
    updatePreview();
  };
  image.onerror = () => {
    URL.revokeObjectURL(imageUrl);
    setError('No se pudo abrir esta imagen. Prueba con otro archivo.');
  };
  image.src = imageUrl;
}
function removeImage() {
  if (state.imageUrl) URL.revokeObjectURL(state.imageUrl);
  state.image = null;
  state.imageUrl = '';
  state.fileName = '';
  state.result = null;
  $('#image-file').value = '';
  $('#destination-image-preview').removeAttribute('src');
  $('#image-selection').classList.add('hidden');
  $('#upload-card').classList.remove('hidden');
  updatePreview();
}
function selected(name) {
  return document.querySelector('input[name="' + name + '"]:checked').value;
}
function syncChoiceCards() {
  document.querySelectorAll('.choice-card').forEach((card) => {
    card.classList.toggle('selected', card.querySelector('input').checked);
  });
}
function updateVerification(result, expectedUrl) {
  const box = $('#verification');
  const verified = result.verification.verified;
  box.dataset.verification = verified ? 'verified' : 'failed';
  $('.verification-icon').textContent = verified ? '✓' : '!';
  $('#verification-title').textContent = verified ? 'QR verificado' : 'No se pudo confirmar la lectura';
  $('#verification-message').textContent = verified
    ? (result.verification.robustAtMidRes ? 'jsQR leyó el mismo destino a resolución completa y media.' : 'jsQR confirmó la dirección exacta en alta resolución.')
    : 'Prueba una fidelidad de lectura mayor o una trama con menos detalle.';
  $('#decoded-url').textContent = result.verification.decodedText ? 'Contenido leído: ' + result.verification.decodedText : '';
  $('#decoded-url').classList.toggle('hidden', !result.verification.decodedText);
  $('#download-png').disabled = !verified;
  $('#technical-summary').textContent = 'Versión ' + result.qrData.version + ' · ' + result.qrData.moduleCount + ' × ' + result.qrData.moduleCount + ' módulos · corrección H · ' + (selected('color-mode') === 'color' ? 'Color' : 'Blanco y negro') + ' · PNG ' + result.artisticCanvas.width + ' × ' + result.artisticCanvas.height + ' px';
}
function prepareCommercialLink() {
  const config = getCommercialConfig();
  const link = $('#commercial-link');
  try {
    const url = new URL(config.whatsappUrl || '');
    if (!['https:', 'http:'].includes(url.protocol)) throw new Error('URL protocol');
    url.searchParams.set('text', config.message || 'Hola, quiero solicitar una personalización de QR Art Studio.');
    link.href = url.toString();
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.classList.remove('is-disabled');
    link.removeAttribute('aria-disabled');
    link.removeAttribute('tabindex');
    $('#commercial-note').textContent = 'Se abrirá WhatsApp con un mensaje preparado. Puedes revisarlo antes de enviarlo.';
  } catch {
    link.removeAttribute('target');
    link.removeAttribute('rel');
    link.setAttribute('aria-disabled', 'true');
    link.setAttribute('tabindex', '-1');
    link.classList.add('is-disabled');
    $('#commercial-note').textContent = 'El enlace comercial se configura al integrar la herramienta en el sitio.';
  }
}
async function nextStep() {
  clearMessage();
  if (state.step === 1 && !state.image) return setError('Elige una imagen para continuar.');
  if (state.step === 2) {
    const check = engine.validateUrl($('#destination-url').value);
    if (!check.valid) {
      $('#url-error').textContent = check.message;
      $('#destination-url').setAttribute('aria-invalid', 'true');
      $('#destination-url').focus();
      return;
    }
    $('#destination-url').removeAttribute('aria-invalid');
    $('#destination-url').value = check.url;
  }
  if (state.step === 3) {
    const check = engine.validateUrl($('#destination-url').value);
    if (!check.valid) return setError(check.message);
    const button = $('#next-button');
    button.disabled = true;
    button.textContent = 'Creando…';
    try {
      state.result = engine.generate(check.url, state.image, selected('qr-style'), selected('fidelity'), selected('color-mode'));
      updatePreview();
      updateVerification(state.result, check.url);
      prepareCommercialLink();
      showStep(4, false);
      return;
    } catch (error) {
      setError(error && error.message ? error.message : 'No se pudo crear el código QR.');
    } finally {
      button.disabled = false;
      button.textContent = 'Crear mi QR →';
    }
    return;
  }
  showStep(state.step + 1, true);
}
$('#image-file').addEventListener('change', (event) => handleImage(event.target.files && event.target.files[0]));
$('#remove-image').addEventListener('click', removeImage);
$('#next-button').addEventListener('click', nextStep);
$('#back-button').addEventListener('click', () => showStep(Math.max(1, state.step - 1), true));
document.querySelectorAll('.choice-card input').forEach((input) => input.addEventListener('change', syncChoiceCards));
$('#destination-url').addEventListener('input', () => {
  $('#url-error').textContent = '';
  $('#destination-url').removeAttribute('aria-invalid');
});
$('#download-png').addEventListener('click', () => {
  if (!state.result || !state.result.verification.verified) return;
  const anchor = document.createElement('a');
  anchor.download = selected('color-mode') === 'color' ? 'qr-artistico-color.png' : 'qr-artistico.png';
  anchor.href = state.result.artisticCanvas.toDataURL('image/png');
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
});
$('#commercial-link').addEventListener('click', (event) => {
  if ($('#commercial-link').getAttribute('aria-disabled') === 'true') event.preventDefault();
});
showStep(1, false);
updatePreview();
syncChoiceCards();
