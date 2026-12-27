// Entrega de un archivo al usuario.
export function downloadBytes(bytes, filename, type) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  // Liberar más tarde: una liberación inmediata puede cancelar descargas grandes.
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
