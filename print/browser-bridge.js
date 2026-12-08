const listeners = [];
const emit = data => listeners.forEach(fn => fn({ data }));
const status = text => emit({ type: 'status', text });
function postMessage(message) {
  if (message.type === 'ready') parent.postMessage({ type: 'minecad-print-ready' }, location.origin);
  if (message.type === 'refresh') parent.postMessage({ type: 'minecad-print-refresh' }, location.origin);
  if (message.type === 'export-pdf') {
    const data = Uint8Array.from(atob(message.base64), c => c.charCodeAt(0)), url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
    const link = document.createElement('a'); link.href = url; link.download = message.filename; link.click(); setTimeout(() => URL.revokeObjectURL(url), 30000); status('PDF preparado para descargar.');
  }
}
window.chrome = window.chrome || {}; window.chrome.webview = { postMessage, addEventListener(type, fn) { if (type === 'message') listeners.push(fn); } };
window.addEventListener('message', event => {
  if (event.origin !== location.origin || event.source !== parent || event.data?.type !== 'minecad-print-message') return;
  emit(event.data.data);
});
document.getElementById('close-print').addEventListener('click', () => parent.postMessage({ type: 'minecad-print-close' }, location.origin));
