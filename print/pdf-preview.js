// Render the same PDF bytes that will be downloaded, including all mosaic pages.
let library;
async function pdfLibrary() {
  if (!library) library = import('./vendor/pdfjs/pdf.mjs').then(pdf => {
    pdf.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.mjs', import.meta.url).href;
    return pdf;
  });
  return library;
}
export function createPdfPreview({ save, setStatus }) {
  const el = id => window.document.getElementById(id), dialog = el('pdf-preview'), body = el('pdf-preview-body'), canvas = el('pdf-preview-canvas');
  let pdfDocument = null, loading = null, renderTask = null, source = null, pageNumber = 1, generation = 0, renderGeneration = 0;
  function buttons() {
    el('pdf-preview-prev').disabled = !pdfDocument || pageNumber <= 1;
    el('pdf-preview-next').disabled = !pdfDocument || pageNumber >= pdfDocument.numPages;
    el('pdf-preview-pages').textContent = pdfDocument ? pageNumber + ' / ' + pdfDocument.numPages : '…';
  }
  async function render() {
    if (!pdfDocument) return;
    const token = ++renderGeneration, doc = pdfDocument, number = pageNumber;
    if (renderTask) { const previous = renderTask; previous.cancel(); renderTask = null; await previous.promise.catch(() => {}); }
    el('pdf-preview-status').textContent = 'Preparando página…';
    const page = await doc.getPage(number); if (token !== renderGeneration || doc !== pdfDocument) return;
    const natural = page.getViewport({ scale: 1 }), zoom = el('pdf-preview-zoom').value;
    const fit = Math.min((body.clientWidth - 32) / natural.width, (body.clientHeight - 24) / natural.height);
    const scale = Math.max(.05, zoom === 'fit' ? fit : Number(zoom) / 100 * 96 / 72);
    const view = page.getViewport({ scale }), pixelRatio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(12000000 / (view.width * view.height)));
    canvas.width = Math.ceil(view.width * pixelRatio); canvas.height = Math.ceil(view.height * pixelRatio);
    canvas.style.width = view.width + 'px'; canvas.style.height = view.height + 'px';
    const task = page.render({ canvasContext: canvas.getContext('2d'), viewport: view, transform: pixelRatio === 1 ? undefined : [pixelRatio, 0, 0, pixelRatio, 0, 0], background: '#ffffff' });
    renderTask = task;
    try {
      await task.promise;
      if (token !== renderGeneration || doc !== pdfDocument) return;
      el('pdf-preview-status').textContent = 'Página ' + number + ' de ' + doc.numPages + ' · ' + Math.round(scale * 72 / 96 * 100) + '%';
      canvas.hidden = false; el('pdf-preview-download').disabled = false; setStatus('Vista preliminar lista para revisar.');
    } catch (error) { if (error.name !== 'RenderingCancelledException' && token === renderGeneration) throw error; }
    finally { if (renderTask === task) renderTask = null; }
  }
  function report(error) { if (dialog.open) { el('pdf-preview-status').textContent = 'No se pudo mostrar la página: ' + error.message; setStatus('No se pudo preparar la vista preliminar.'); } }
  function dispose() {
    generation++; renderGeneration++; source = null; clearTimeout(timer);
    if (renderTask) { renderTask.cancel(); renderTask = null; }
    const task = loading; loading = null; pdfDocument = null; task?.destroy().catch(() => {});
    canvas.width = canvas.height = 1; canvas.hidden = true; buttons();
    el('pdf-preview-download').disabled = true;
  }
  function close() { dispose(); if (dialog.open) dialog.close(); }
  dialog.addEventListener('close', () => { if (!dialog.open) dispose(); });
  el('pdf-preview-back').onclick = close;
  el('pdf-preview-prev').onclick = () => { if (pageNumber > 1) { pageNumber--; buttons(); body.scrollTop = body.scrollLeft = 0; render().catch(report); } };
  el('pdf-preview-next').onclick = () => { if (pdfDocument && pageNumber < pdfDocument.numPages) { pageNumber++; buttons(); body.scrollTop = body.scrollLeft = 0; render().catch(report); } };
  el('pdf-preview-zoom').onchange = () => render().catch(report);
  el('pdf-preview-download').onclick = () => { if (source) save(source.bytes, source.filename); };
  let timer;
  new ResizeObserver(() => { clearTimeout(timer); if (dialog.open && pdfDocument && el('pdf-preview-zoom').value === 'fit') timer = setTimeout(() => render().catch(report), 100); }).observe(body);
  return {
    close,
    async show(doc, filename) {
      dispose(); const token = generation, bytes = new Uint8Array(doc.output('arraybuffer')); source = { bytes, filename }; pageNumber = 1;
      el('pdf-preview-name').textContent = filename; el('pdf-preview-zoom').value = 'fit';
      el('pdf-preview-status').textContent = 'Preparando vista preliminar…'; dialog.showModal();
      try {
        const pdf = await pdfLibrary(); if (token !== generation) return;
        loading = pdf.getDocument({ data: bytes.slice(), useSystemFonts: true, useWasm: false, isEvalSupported: false });
        const loaded = await loading.promise;
        if (token !== generation) return;
        pdfDocument = loaded; buttons(); await render();
      } catch (error) { if (token === generation) report(error); }
    }
  };
}
