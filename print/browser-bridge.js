import { readMiningWorkbook } from './xlsx-reader.js';

import { normalizeDesignLines } from './design-lines.js';
export { normalizeDesignLines } from './design-lines.js';
const listeners = [], designs = new Map(); let session = '', drawing = '', drawingKey = '';
const emit = data => listeners.forEach(fn => fn({ data }));
const status = text => emit({ type: 'status', text });
async function choose(accept, load) {
  const input = document.createElement('input'); input.type = 'file'; input.accept = accept;
  input.addEventListener('change', async () => { try { if (input.files[0]) await load(input.files[0]); } catch (error) { status(error.message); } }); input.click();
}
function postMessage(message) {
  if (message.type === 'ready') parent.postMessage({ type: 'minecad-print-ready' }, location.origin);
  if (message.type === 'refresh') parent.postMessage({ type: 'minecad-print-refresh' }, location.origin);
  if (message.type === 'load-mining-plan') { const key = drawingKey; choose('.xlsx', async file => { status('Leyendo ' + file.name + '…'); try { const plan = await readMiningWorkbook(file); if (key === drawingKey) emit({ type: 'mining-plan', drawing: key, plan }); } catch (error) { if (key === drawingKey) emit({ type: 'mining-plan-error', text: error.message }); } }); }
  if (message.type === 'export-pdf') {
    const data = Uint8Array.from(atob(message.base64), c => c.charCodeAt(0)), url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
    const link = document.createElement('a'); link.href = url; link.download = message.filename; link.click(); setTimeout(() => URL.revokeObjectURL(url), 30000); status('PDF preparado para descargar.');
  }
}
window.chrome = window.chrome || {}; window.chrome.webview = { postMessage, addEventListener(type, fn) { if (type === 'message') listeners.push(fn); } };
window.addEventListener('message', event => {
  if (event.origin !== location.origin || event.source !== parent || event.data?.type !== 'minecad-print-message') return;
  const data = event.data.data;
  if (data.type === 'begin') { session = data.session; drawing = data.drawing; drawingKey = data.drawingKey || drawing; }
  if (data.type === 'end' && designs.has(drawingKey)) emit({ type: 'design-lines', session, lines: designs.get(drawingKey) });
  emit(data);
});
document.getElementById('load-design').addEventListener('click', () => choose('.json', async file => {
  if (!session) throw Error('Espera a que termine de cargar la mina.');
  const key = drawingKey, lines = normalizeDesignLines(JSON.parse(await file.text())); if (key !== drawingKey) return; designs.set(key, lines); emit({ type: 'design-lines', session, lines }); status(lines.length + ' líneas de diseño cargadas de ' + file.name + '.');
}));
document.getElementById('close-print').addEventListener('click', () => parent.postMessage({ type: 'minecad-print-close' }, location.origin));
