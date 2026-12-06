try {
  await import('./engine-adapter-manifold.mjs');
  await import('./studio.js');
} catch (error) {
  console.error('[DD Keychain Studio] No se pudo inicializar el motor local.', error);
  const status = document.querySelector('[data-status]') || document.querySelector('#status');
  if (status) status.dataset.level = 'error';
  if (status) status.textContent = `No se pudo iniciar el motor geométrico local: ${error.message}`;
  document.documentElement.dataset.engineError = 'true';
  const stage = document.querySelector('#stage-state');
  if (stage) {
    stage.hidden = false;
    stage.dataset.state = 'error';
    stage.textContent = "No se pudo iniciar el motor local: " + error.message;
  }
  document.querySelectorAll('#btn-download, #btn-quote, [data-export]').forEach((button) => { button.disabled = true; });
}
