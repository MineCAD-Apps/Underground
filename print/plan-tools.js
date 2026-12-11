import { createPlanPdf, printColor } from './plan-pdf.js';
import { createAnnotationsEditor, printAnnotations } from './work-annotations.js';
import { createPdfPreview } from './pdf-preview.js';
import { createLegendEditor } from './legend-editor.js';

export function createPlanTools({ THREE, views, getModels, getOrigin, getAzimuth, getMining = () => null, getVolumeScene = () => null, getTopography = () => [], getMonochrome = () => false, setStatus, invalidate }) {
  const el = id => document.getElementById(id), dialog = el('plan-data');
  const fields = ['company', 'mine', 'drawn', 'reviewed', 'authorized', 'date'];
  const legendEditor = createLegendEditor();
  const annotationsEditor = createAnnotationsEditor(getMining);
  el('pdf-layout').addEventListener('change', () => {
    const mosaic = el('pdf-layout').value === 'mosaic';
    el('paper').disabled = mosaic; el('pdf-mosaic-note').hidden = !mosaic;
  });
  let drawing = '', busy = false, exportGeneration = 0;
  const preview = createPdfPreview({ save: savePdf, setStatus });
  function savePdf(bytes, filename) {
    const bridge = window.chrome?.webview;
    if (bridge) {
      let binary = ''; for (let i = 0; i < bytes.length; i += 16384) binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
      bridge.postMessage({ type: 'export-pdf', filename, base64: btoa(binary) });
    } else {
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })), link = document.createElement('a');
      link.href = url; link.download = filename; link.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
    setStatus('PDF preparado para guardar.');
  }
  const localDate = () => {
    const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  };
  function read() { return Object.fromEntries(fields.map(key => [key, el('data-' + key).value.trim()])); }
  function load() {
    let data = {};
    try { data = JSON.parse(window.localStorage.getItem('minecad-plan:' + drawing) || '{}'); } catch {}
    for (const key of fields) el('data-' + key).value = data[key] || (key === 'date' ? localDate() : '');
  }
  function save() {
    if (!el('plan-data-form').reportValidity()) return false;
    try { window.localStorage.setItem('minecad-plan:' + drawing, JSON.stringify(read())); } catch {}
    return true;
  }
  el('data').addEventListener('click', () => dialog.showModal());
  el('data-cancel').addEventListener('click', () => { load(); dialog.close(); });
  el('plan-data-form').addEventListener('submit', event => { event.preventDefault(); if (save()) dialog.close(); });
  dialog.addEventListener('cancel', () => load());
  el('export-pdf').addEventListener('click', async () => {
    if (busy) return;
    const mining = getMining();
    const topography = getTopography();
    if (mining?.blocked) { setStatus(mining.blocked); return; }
    if (!getModels().some(m => m.visible) && !mining?.segments.length && !topography.some(l => l.visible)) { setStatus('No hay sólidos, topografía ni avances visibles para exportar.'); return; }
    if (!read().company || !read().mine) { dialog.showModal(); setStatus('Completa Empresa y Mina antes de exportar.'); return; }
    const token = ++exportGeneration;
    busy = true; el('export-pdf').disabled = true; setStatus('Preparando vista preliminar…');
    try {
      const monochrome = getMonochrome();
      const data = read(), models = getModels(), printModels = models.map(m => ({ ...m, color: printColor(m.color, monochrome) }));
      const legend = [...(mining?.legend || []), ...legendEditor.getEntries()];
      const sources = Object.fromEntries(views.map(v => [v.id, { ...v, camera: v.camera.clone(), grid: { ...v.grid } }]));
      const doc = await createPlanPdf({ THREE, jsPDF: window.jspdf.jsPDF, data,
        options: { paper: el('paper').value, layout: el('pdf-layout').value, monochrome },
        sources, legend, mining, topography, annotations: await printAnnotations(annotationsEditor.snapshot(), monochrome), origin: getOrigin().clone(), azimuth: getAzimuth(),
        capture: async (source, rect) => {
          const scale = Math.min(rect.w * 200 / 25.4 / source.width, 2600 / source.width, 2600 / source.height);
          const w = Math.max(1, Math.round(source.width * scale)), h = Math.max(1, Math.round(source.height * scale));
          try {
            source.renderer.resize(w, h); source.renderer.draw(printModels, source.camera, 0xffffff, 2, monochrome ? null : getVolumeScene());
            return source.canvas.toDataURL('image/png');
          } finally {
            source.renderer.resize(source.width, source.height); source.renderer.draw(monochrome ? printModels : models, source.camera, getBackground(), 2, monochrome ? null : getVolumeScene());
          }
        }
      });
      const filename = (data.mine + (mining ? ' - Plan ' + mining.month : ' - Planos') + '.pdf').replace(/[<>:"/\\|?*]/g, '_');
      if (token !== exportGeneration) return;
      await preview.show(doc, filename);
    } catch (error) { setStatus('No se pudo exportar: ' + error.message); }
    finally { busy = false; el('export-pdf').disabled = false; invalidate(); }
  });
  // The canvas background selector uses stable values, so capture restoration does not depend on closure state.
  function getBackground() { return getMonochrome() || el('background').value === 'light' ? 0xffffff : 0x0d1117; }
  load();
  return { setDrawing(value) { exportGeneration++; preview.close(); drawing = value; load(); legendEditor.setDrawing(value); annotationsEditor.setDrawing(value); } };
}
