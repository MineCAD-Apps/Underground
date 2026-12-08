import { planFilePeriod } from './print/plan-file.js';
import { createMiningPlan } from './print/mining-plan.js';
import { normalizeDesignLines } from './print/design-lines.js';
import { readMiningWorkbook } from './print/xlsx-reader.js';

export function createWeeklyPlanLayer({ THREE, container, sceneGroup, cadToScene, fit, onChange }) {
  const origin = new THREE.Vector3(); let zone = null, generation = 0, manualRevision = 0;
  const button = document.createElement('button'); button.id = 'mining'; button.className = 'ctrl-btn'; button.textContent = 'Plan semanal'; button.style.cssText = 'margin:0 10px 10px;width:calc(100% - 20px)';
  document.getElementById('btn-prepare-print').after(button);
  const panel = document.createElement('div'); panel.innerHTML = "<dialog id=\"mining-dialog\"><h2>Plan mensual de minado</h2><button id=\"mining-load\" type=\"button\">Cargar Excel</button> <button id=\"load-design\" type=\"button\">Cargar líneas de diseño JSON</button><p id=\"mining-file\"></p><div class=\"mining-top\"><label id=\"mining-year-label\" hidden>Año inicial<input id=\"mining-year\" type=\"number\" min=\"1900\" max=\"2199\" step=\"1\" placeholder=\"Año\" aria-label=\"Año inicial del plan flexible\"></label><label>Mes <select id=\"mining-month\" aria-label=\"Mes del plan\"></select></label><label><span><input id=\"mining-enabled\" type=\"checkbox\"> Mostrar plan</span></label><label><span><input id=\"mining-labels\" type=\"checkbox\"> Fechas semanales</span></label><label>Línea de diseño <select id=\"mining-elevation\"><option value=\"floor\">Al piso de la obra</option><option value=\"center\">Al centro de la obra</option></select></label></div><div id=\"mining-summary\"></div><p id=\"mining-notes\"></p><div id=\"mining-weeks\"></div><ul id=\"mining-warnings\"></ul><div class=\"mining-top\"><button id=\"mining-fit\" type=\"button\">Zoom extent</button><button id=\"mining-close\" type=\"button\">Cerrar</button></div></dialog><span id=\"mining-badge\" hidden></span>"; document.body.append(panel); const designStatus = document.createElement('p'); designStatus.id = 'mining-design-status'; document.getElementById('mining-file').before(designStatus);
  const style = document.createElement('style'); style.textContent = '#mining-dialog{color:#d8dce2;background:#151c28;border:1px solid #536378;border-radius:6px;width:min(560px,94vw);max-height:90vh;overflow:auto;font:12px Arial;padding:16px}#mining-dialog::backdrop{background:#0008}#mining-dialog h2{font-size:15px}#mining-dialog button,#mining-dialog input,#mining-dialog select{font:inherit;color:inherit;background:#0e1621;border:1px solid #334053;border-radius:3px;padding:5px}#mining-dialog .mining-top{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:12px 0}#mining-dialog label{display:flex;align-items:center;gap:4px}#mining-year{width:70px}#mining-summary{margin:12px 0}#mining-weeks>div{display:flex;align-items:center;gap:8px;margin:6px 0}.mining-swatch{display:inline-block;width:28px;height:10px;background:currentColor;opacity:.65}#mining-warnings{color:#f0ba75}'; document.head.append(style);
  const canvas = document.createElement('canvas'); canvas.id = 'weekly-dates'; canvas.style.cssText = 'position:absolute;pointer-events:none;z-index:5'; const overlay = document.createElement('div'); overlay.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:5'; overlay.append(canvas); container.append(overlay);
  const setStatus = text => { document.getElementById('mining-design-status').textContent = text; };
  async function choose(accept, load) {
    const input = document.createElement('input'); input.type = 'file'; input.accept = accept;
    input.onchange = async () => { const key = generation; try { if (input.files[0]) { manualRevision++; const result = await load(input.files[0]); if (key !== generation) return; result(); } } catch (e) { if (key === generation) setStatus(e.message); } }; input.click();
  }
  const plan = createMiningPlan({ THREE, getOrigin: () => origin, invalidate: () => {}, fit, setStatus, onChange,
    bridge: { postMessage(message) { if (message.type === 'load-mining-plan') choose('.xlsx', async file => { const book = await readMiningWorkbook(file); return () => plan.receive({ type: 'mining-plan', drawing: zone?.path, plan: book }); }); } } });
  sceneGroup.add(plan.volumes.group);
  document.getElementById('load-design').onclick = () => choose('.json', async file => { const lines = normalizeDesignLines(JSON.parse(await file.text())); return () => plan.setLines(lines); });
  return { exportState: plan.exportState, importState: plan.importState,
    async setZone(value, center) {
      const token = ++generation, revision = manualRevision; zone = value; plan.volumes.clear();
      origin.copy(center || new THREE.Vector3()).applyMatrix4(cadToScene.clone().invert());
      plan.setDrawing(zone?.path || ''); plan.clearLines();
      if (!zone || !center) return;
      try {
        const url = new URL(zone.planDiseno || 'plan_diseno.json', new URL(zone.path, location.href));
        if (url.origin !== location.origin) throw Error('El plan debe estar en el repositorio de la mina.');
        const response = await fetch(url, { cache: 'no-store' });
        if (token !== generation) return;
        if (response.status === 404) { setStatus('Sube plan_diseno.json a la carpeta de esta mina.'); return; }
        if (!response.ok) throw Error('No se pudo cargar plan_diseno.json: ' + response.status);
        const lines = normalizeDesignLines(await response.json()); if (token !== generation) return;
        plan.setLines(lines); setStatus(lines.length + ' líneas de diseño cargadas automáticamente.'); onChange(plan.exportState());
      } catch (error) { if (token === generation) setStatus(error.message); }
      if (token !== generation || revision !== manualRevision) return;
      const today = new Date();
      const file = zone.planMensual || 'plan_mensual_' + today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '.xlsx';
      try {
        const period = planFilePeriod(file), url = new URL(file, new URL(zone.path, location.href));
        if (url.origin !== location.origin) throw Error('El Excel debe estar en el repositorio de la mina.');
        const response = await fetch(url, { cache: 'no-store' });
        if (response.status === 404 && !zone.planMensual) return;
        if (!response.ok) throw Error('No se pudo cargar el Excel publicado: ' + response.status);
        const workbook = await readMiningWorkbook(new File([await response.arrayBuffer()], file.split('/').at(-1)));
        if (token !== generation || revision !== manualRevision) return;
        plan.receive({ type: 'mining-plan', drawing: zone.path, plan: workbook, period });
      } catch (error) { if (token === generation && revision === manualRevision) setStatus(error.message); }
    },
    expandBounds(box) { const bounds = plan.bounds(); if (bounds.isEmpty()) return false; box.union(bounds); return true; },
    draw(camera, rect) {
      const parent = container.getBoundingClientRect(); canvas.style.left = (rect.left - parent.left) + 'px'; canvas.style.top = (rect.top - parent.top) + 'px';
      const w = Math.round(rect.width), h = Math.round(rect.height); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      const ctx = canvas.getContext('2d'); ctx.clearRect(0, 0, w, h); plan.drawDates(ctx, camera, w, h, sceneGroup.matrixWorld);
    }
  };
}
