import { readMiningWorkbook } from './xlsx-reader.js';

export function normalizeDesignLines(data) {
  const items = Array.isArray(data) ? data : data.obras || data.lines;
  if (!Array.isArray(items)) throw Error('El JSON debe contener una lista de obras de LXF-EXPORT.');
  return items.map((item, i) => {
    const points = item.vertices || item.points, name = item.nombre || item.name;
    if (typeof name !== 'string' || !Array.isArray(points) || points.length < 2 || points.some(p => !Array.isArray(p) || p.length !== 3 || !p.every(Number.isFinite))) throw Error('Obra o vértices inválidos en registro ' + (i + 1));
    const closed = Boolean(item.cerrada || item.closed) || (points.length > 2 && points[0].every((v, k) => Math.abs(v - points.at(-1)[k]) < 1e-6));
    return { id: String(item.id || i), name, layer: item.layer || name, width: Number(item.ancho ?? item.width), height: Number(item.alto ?? item.height), points, closed, visible: item.visible !== false };
  });
}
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
  if (message.type === 'load-mining-plan') choose('.xlsx', async file => { status('Leyendo ' + file.name + '…'); try { emit({ type: 'mining-plan', drawing: drawingKey, plan: await readMiningWorkbook(file) }); } catch (error) { emit({ type: 'mining-plan-error', text: error.message }); } });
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
  const lines = normalizeDesignLines(JSON.parse(await file.text())); designs.set(drawingKey, lines); emit({ type: 'design-lines', session, lines }); status(lines.length + ' líneas de diseño cargadas de ' + file.name + '.');
}));
document.getElementById('close-print').addEventListener('click', () => parent.postMessage({ type: 'minecad-print-close' }, location.origin));
