// Render the same PDF bytes that will be downloaded, including all mosaic pages.
let library;
async function pdfLibrary() {
  if (!library) library = import('./vendor/pdfjs/pdf.mjs').then(pdf => {
    pdf.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.mjs', import.meta.url).href;
    return pdf;
  });
  return library;
}
export function previewZoomPercent(current, deltaY, deltaMode = 0) {
  const delta = deltaY * (deltaMode === 1 ? 16 : deltaMode === 2 ? 800 : 1);
  return Math.round(Math.max(5, Math.min(500, current * Math.exp(-Math.max(-600, Math.min(600, delta)) * .0015))) * 10) / 10;
}
export function createPdfPreview({ save, setStatus }) {
  const el = id => window.document.getElementById(id), dialog = el('pdf-preview'), body = el('pdf-preview-body'), canvas = el('pdf-preview-canvas');
  let pdfDocument = null, loading = null, renderTask = null, source = null, pageNumber = 1, generation = 0, renderGeneration = 0, currentPercent = 100, dragging = null;
  let printing = false, printFrame = null;
  async function print() {
    if (!pdfDocument || printing) return;
    const doc = pdfDocument, token = generation;
    printing = true; el('pdf-preview-print').disabled = true;
    printFrame?.remove();
    const frame = window.document.createElement('iframe'); printFrame = frame;
    frame.id = 'pdf-print-frame'; frame.title = 'Documento para imprimir';
    frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:1px;height:1px;border:0';
    window.document.body.append(frame);
    const target = frame.contentDocument, style = target.createElement('style');
    target.title = source.filename;
    style.textContent = 'html,body{margin:0;padding:0}canvas{display:block;break-after:page}canvas:last-child{break-after:auto}';
    target.head.append(style);
    try {
      for (let number = 1; number <= doc.numPages; number++) {
        el('pdf-preview-status').textContent = 'Preparando impresión: ' + number + ' / ' + doc.numPages;
        const page = await doc.getPage(number);
        if (token !== generation) return;
        const natural = page.getViewport({scale:1}), scale = Math.min(150/72, Math.sqrt(20000000/(natural.width*natural.height)));
        const view = page.getViewport({scale}), sheet = target.createElement('canvas');
        sheet.width = Math.ceil(view.width); sheet.height = Math.ceil(view.height);
        sheet.style.cssText = 'page:sheet' + number + ';width:' + natural.width/72 + 'in;height:' + natural.height/72 + 'in';
        style.textContent += '@page sheet' + number + '{size:' + natural.width/72 + 'in ' + natural.height/72 + 'in;margin:0}';
        target.body.append(sheet);
        await page.render({canvasContext:sheet.getContext('2d'),viewport:view,background:'#ffffff',intent:'print'}).promise;
        if (token !== generation) return;
      }
      frame.contentWindow.addEventListener('afterprint', () => { frame.remove(); if (printFrame === frame) printFrame = null; }, {once:true});
      frame.contentWindow.focus(); frame.contentWindow.print();
      el('pdf-preview-status').textContent = 'Impresión preparada. Selecciona el papel y escala 100 % en el diálogo de impresión.';
    } catch (error) { frame.remove(); if (token === generation) report(error); }
    finally { printing = false; if (token === generation) el('pdf-preview-print').disabled = !pdfDocument; }
  }
  function buttons() {
    el('pdf-preview-prev').disabled = !pdfDocument || pageNumber <= 1;
    el('pdf-preview-next').disabled = !pdfDocument || pageNumber >= pdfDocument.numPages;
    el('pdf-preview-pages').textContent = pdfDocument ? pageNumber + ' / ' + pdfDocument.numPages : '…';
  }
  async function render(anchor = null) {
    if (!pdfDocument) return;
    const token = ++renderGeneration, doc = pdfDocument, number = pageNumber;
    if (renderTask) { const previous = renderTask; previous.cancel(); renderTask = null; await previous.promise.catch(() => {}); }
    el('pdf-preview-status').textContent = 'Preparando página…';
    const page = await doc.getPage(number); if (token !== renderGeneration || doc !== pdfDocument) return;
    const natural = page.getViewport({ scale: 1 }), zoom = el('pdf-preview-zoom').value;
    const fit = Math.min((body.clientWidth - 32) / natural.width, (body.clientHeight - 24) / natural.height);
    const scale = Math.max(.01, zoom === 'fit' ? fit : Number(zoom) / 100 * 96 / 72);
    const view = page.getViewport({ scale }), pixelRatio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(12000000 / (view.width * view.height)));
    canvas.width = Math.ceil(view.width * pixelRatio); canvas.height = Math.ceil(view.height * pixelRatio);
    canvas.style.width = view.width + 'px'; canvas.style.height = view.height + 'px';
    currentPercent = scale * 72 / 96 * 100;
    if (anchor) {
      const rect = canvas.getBoundingClientRect();
      body.scrollLeft += rect.left + anchor.u * rect.width - anchor.x;
      body.scrollTop += rect.top + anchor.v * rect.height - anchor.y;
    }
    const task = page.render({ canvasContext: canvas.getContext('2d'), viewport: view, transform: pixelRatio === 1 ? undefined : [pixelRatio, 0, 0, pixelRatio, 0, 0], background: '#ffffff' });
    renderTask = task;
    try {
      await task.promise;
      if (token !== renderGeneration || doc !== pdfDocument) return;
      el('pdf-preview-status').textContent = 'Página ' + number + ' de ' + doc.numPages + ' · ' + Number((scale * 72 / 96 * 100).toFixed(1)) + '%';
      canvas.hidden = false; el('pdf-preview-download').disabled = false; el('pdf-preview-print').disabled = printing; setStatus('Vista preliminar lista para revisar.');
    } catch (error) { if (error.name !== 'RenderingCancelledException' && token === renderGeneration) throw error; }
    finally { if (renderTask === task) renderTask = null; }
  }
  function report(error) { if (dialog.open) { el('pdf-preview-status').textContent = 'No se pudo mostrar la página: ' + error.message; setStatus('No se pudo preparar la vista preliminar.'); } }
  function dispose() {
    generation++; renderGeneration++; source = null; clearTimeout(timer);
    printFrame?.remove(); printFrame = null;
    if (dragging && body.hasPointerCapture(dragging.id)) body.releasePointerCapture(dragging.id);
    dragging = null; body.classList.remove('dragging');
    if (renderTask) { renderTask.cancel(); renderTask = null; }
    const task = loading; loading = null; pdfDocument = null; task?.destroy().catch(() => {});
    canvas.width = canvas.height = 1; canvas.hidden = true; buttons();
    el('pdf-preview-download').disabled = true;
    el('pdf-preview-print').disabled = true;
  }
  function close() { dispose(); if (dialog.open) dialog.close(); }
  dialog.addEventListener('close', () => { if (!dialog.open) dispose(); });
  el('pdf-preview-back').onclick = close;
  el('pdf-preview-prev').onclick = () => { if (pageNumber > 1) { pageNumber--; buttons(); body.scrollTop = body.scrollLeft = 0; render().catch(report); } };
  el('pdf-preview-next').onclick = () => { if (pdfDocument && pageNumber < pdfDocument.numPages) { pageNumber++; buttons(); body.scrollTop = body.scrollLeft = 0; render().catch(report); } };
  el('pdf-preview-zoom').onchange = () => render().catch(report);
  function changeZoom(delta, mode = 0, x = null, y = null) {
    if (!pdfDocument || canvas.hidden) return;
    const viewport = body.getBoundingClientRect(), rect = canvas.getBoundingClientRect();
    x ??= viewport.left + body.clientWidth / 2; y ??= viewport.top + body.clientHeight / 2;
    const anchor = { x, y, u: Math.max(0,Math.min(1,(x-rect.left)/rect.width)), v: Math.max(0,Math.min(1,(y-rect.top)/rect.height)) };
    const select = el('pdf-preview-zoom'), current = select.value === 'fit' ? currentPercent : Number(select.value), percent = previewZoomPercent(current,delta,mode);
    if (percent === current) return;
    const value = String(percent);let option = [...select.options].find(o => o.value === value);
    if (!option) { select.querySelector('[data-custom]')?.remove(); option = window.document.createElement('option'); option.dataset.custom = 'true'; option.value = value; option.textContent = value + ' %'; select.append(option); }
    select.value = value;render(anchor).catch(report);
  }
  body.addEventListener('wheel', event => { if (!pdfDocument || canvas.hidden) return; event.preventDefault(); changeZoom(event.deltaY,event.deltaMode,event.clientX,event.clientY); }, { passive:false });
  el('pdf-preview-zoom-in').onclick = () => changeZoom(-120);
  el('pdf-preview-zoom-out').onclick = () => changeZoom(120);
  body.addEventListener('pointerdown', event => {
    if (!pdfDocument || canvas.hidden || ![0,1].includes(event.button)) return;
    event.preventDefault();dragging = {id:event.pointerId,x:event.clientX,y:event.clientY,left:body.scrollLeft,top:body.scrollTop};body.setPointerCapture(event.pointerId);body.classList.add('dragging');
  });
  body.addEventListener('pointermove', event => { if (dragging?.id === event.pointerId) { body.scrollLeft = dragging.left + dragging.x - event.clientX;body.scrollTop = dragging.top + dragging.y - event.clientY; } });
  for (const name of ['pointerup','pointercancel','lostpointercapture']) body.addEventListener(name,event=>{ if (dragging?.id === event.pointerId) { if (body.hasPointerCapture(event.pointerId)) body.releasePointerCapture(event.pointerId);dragging=null;body.classList.remove('dragging'); } });
  el('pdf-preview-download').onclick = () => { if (source) save(source.bytes, source.filename); };
  el('pdf-preview-print').onclick = print;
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
