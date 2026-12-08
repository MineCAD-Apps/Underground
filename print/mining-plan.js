import { buildMonthlyPlan, expandFlexiblePlan, monthTitle, projectMiningPlan, drawMiningPlan } from './mining-geometry.js';
import { workLegendEntries, layoutWorkMarkers, drawWorkMarkers } from './work-markers.js';
import { createWeeklyVolumes, weeklyAnchors, drawWeeklyDates } from './weekly-volumes.js';

export function createMiningPlan({ THREE, bridge, getOrigin, invalidate, fit, setStatus, onChange = () => {} }) {
  const el = id => document.getElementById(id), dialog = el('mining-dialog');
  let drawing = '', workbook = null, lines = [], current = buildMonthlyPlan([], [], ''), enabled = false;
  let yearError = '';
  const volumes = createWeeklyVolumes(THREE);
  let external = false;
  const state = () => ({ drawing, workbook, lines, enabled, year: el('mining-year').value, month: el('mining-month').value, elevation: el('mining-elevation').value, labels: el('mining-labels').checked });
  function data() {
    return workbook?.format === 'flexible' ? expandFlexiblePlan(workbook.weeks, Number(el('mining-year').value)) : { days: workbook?.days || [], periods: [] };
  }
  function populateMonths(selected = el('mining-month').value) {
    el('mining-month').replaceChildren(); yearError = '';
    let values;
    try { values = data(); } catch (error) { yearError = error.message; return; }
    const months = [...new Set(values.periods.length ? values.periods.map(p => p.month) : values.days.map(day => day.date.slice(0, 7)))].sort();
    for (const month of months) { const option = document.createElement('option'); option.value = month; option.textContent = monthTitle(month); el('mining-month').append(option); }
    const now = new Date(), thisMonth = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
    el('mining-month').value = months.includes(selected) ? selected : months.includes(thisMonth) ? thisMonth : months[0] || '';
  }
  function update() {
    let values = { days: [], periods: [] };
    try { values = data(); yearError = ''; } catch (error) { yearError = error.message; }
    current = buildMonthlyPlan(values.days, lines, el('mining-month').value, values.periods);
    current.calendarNote = workbook?.format === 'flexible' ? 'Plan flexible: cada período completo pertenece al mes de su encabezado.' : 'Plan: solo días del mes indicado; semanas de lunes a domingo.';
    const show = enabled && workbook && !yearError;
    el('mining-enabled').checked = enabled && !!workbook;
    el('mining-year-label').hidden = workbook?.format !== 'flexible';
    el('mining-summary').textContent = workbook
      ? yearError || current.title + ' · ' + current.matched + ' obras · ' + current.shown.toFixed(2) + ' / ' + current.requested.toFixed(2) + ' m representados'
      : 'Carga el formato flexible de avance semanal. Solo avances en metros.';
    el('mining-notes').textContent = workbook ? current.calendarNote + ' Líneas desde su inicio actual; no se acumulan meses anteriores. ' + workbook.omittedTonnes + ' registros/filas en otras unidades omitidos.' : '';
    el('mining-warnings').replaceChildren();
    for (const text of current.warnings) { const item = document.createElement('li'); item.textContent = text; el('mining-warnings').append(item); }
    el('mining-weeks').replaceChildren();
    for (const item of current.legend) {
      const row = document.createElement('div'), color = document.createElement('span');
      color.className = 'mining-swatch'; color.style.color = '#' + item.color.toString(16).padStart(6, '0');
      row.append(color, document.createTextNode(item.text)); el('mining-weeks').append(row);
    }
    for (const item of workLegendEntries(current.works)) {
      const row = document.createElement('div'), circle = document.createElement('span');
      circle.className = 'work-number'; circle.textContent = item.number;
      row.append(circle, document.createTextNode(item.text)); el('mining-weeks').append(row);
    }
    el('mining-design-status').textContent = lines.length ? lines.length + ' líneas de diseño disponibles.' : 'No hay líneas de diseño disponibles: el JSON está vacío o todavía no se ha cargado.';
    el('mining-badge').textContent = show ? current.title : '';
    volumes.rebuild(show ? current : null, getOrigin(), el('mining-elevation').value);
    invalidate();
    if (!external) onChange(state());
  }
  el('mining').addEventListener('click', () => { update(); dialog.showModal(); });
  el('mining-close').addEventListener('click', () => dialog.close());
  el('mining-load').addEventListener('click', () => {
    if (!bridge) { setStatus('Carga el Excel desde la paleta de AutoCAD.'); return; }
    setStatus('Selecciona el archivo Excel del plan.'); bridge.postMessage({ type: 'load-mining-plan' });
  });
  el('mining-month').addEventListener('change', update);
  el('mining-year').addEventListener('change', () => { populateMonths(); update(); });
  el('mining-elevation').addEventListener('change', update);
  el('mining-labels').addEventListener('change', update);
  el('mining-enabled').addEventListener('change', () => { enabled = el('mining-enabled').checked; update(); });
  el('mining-fit').addEventListener('click', () => { dialog.close(); fit(); });
  return {
    volumes,
    exportState: state,
    importState(value) {
      if (!value || value.drawing !== drawing) return;
      external = true;
      try {
        workbook = value.workbook; lines = value.lines || []; enabled = !!value.enabled;
        el('mining-year').value = value.year || ''; populateMonths(value.month);
        el('mining-elevation').value = value.elevation === 'center' ? 'center' : 'floor';
        el('mining-labels').checked = !!value.labels; el('mining-file').textContent = workbook?.filename || ''; update();
      } finally { external = false; }
    },
    setDrawing(value) {
      if (drawing !== value) { workbook = null; lines = []; enabled = false; el('mining-month').replaceChildren(); el('mining-year').value = ''; el('mining-file').textContent = ''; }
      drawing = value; update();
    },
    clearLines() { lines = []; update(); },
    setLines(value) {
      if (!Array.isArray(value) || value.some(line => typeof line.name !== 'string' || typeof line.visible !== 'boolean' || !Array.isArray(line.points))) throw Error('Líneas de diseño inválidas.');
      lines = value; update();
    },
    receive(message) {
      if (message.type === 'mining-plan-error') { setStatus('No se pudo cargar el plan: ' + message.text); return true; }
      if (message.type !== 'mining-plan') return false;
      if (message.drawing !== drawing) return true;
      const plan = message.plan;
      if (!plan || !Array.isArray(plan.days) || plan.days.some(day => !/^\d{4}-\d{2}-\d{2}$/.test(day.date) || !/^\d{4}-\d{2}-\d{2}$/.test(day.week) || typeof day.name !== 'string' || !Number.isFinite(day.metres) || day.metres < 0)) throw Error('Datos de planeación inválidos.');
      if (plan.format === 'flexible' && (!Array.isArray(plan.weeks) || plan.weeks.some(w => !Number.isInteger(w.month) || w.month < 1 || w.month > 12 || !Number.isInteger(w.yearOffset) || !Number.isInteger(w.startDay) || !Number.isInteger(w.endDay) || !Array.isArray(w.advances) || w.advances.some(a => typeof a.name !== 'string' || !Number.isFinite(a.metres) || a.metres < 0)))) throw Error('Períodos del plan flexible inválidos.');
      const selected = message.period || el('mining-month').value;
      workbook = plan; enabled = true; el('mining-year').value = message.period ? message.period.slice(0, 4) : ''; populateMonths(selected);
      el('mining-file').textContent = plan.filename; update(); fit();
      setStatus(message.period ? 'Plan del repositorio cargado: ' + plan.filename : plan.format === 'flexible' ? 'Plan flexible cargado. Indica el año inicial y selecciona el mes en Plan de minado.' : 'Plan cargado. Selecciona el mes y revisa las correspondencias en Plan de minado.'); return true;
    },
    snapshot() { return enabled && workbook ? { ...current, blocked: yearError, labels: el('mining-labels').checked, elevation: el('mining-elevation').value } : null; },
    drawDates(ctx, camera, width, height, matrix = null) {
      if (enabled && workbook && !yearError && el('mining-labels').checked) drawWeeklyDates(ctx, weeklyAnchors(THREE, current, getOrigin(), el('mining-elevation').value), camera, width, height, false, false, matrix);
    },
    draw(view, ctx, light = false, monochrome = false) {
      if (enabled && workbook && !yearError) {
        const elevation = el('mining-elevation').value;
        const projected = projectMiningPlan(THREE, current.segments, view.camera, getOrigin(), view.width, view.height, elevation);
        if (monochrome) drawMiningPlan(ctx, projected, true);
        if (el('mining-labels').checked) drawWeeklyDates(ctx, weeklyAnchors(THREE, current, getOrigin(), elevation), view.camera, view.width, view.height, light, monochrome);
        drawWorkMarkers(ctx, layoutWorkMarkers(THREE, current.works, view.camera, getOrigin(), view.width, view.height, { elevation, viewId: view.id, obstacles: projected.flatMap(group => group.polygons) }), light, monochrome);
      }
    },
    bounds() {
      const box = new THREE.Box3();
      if (!enabled || !workbook) return box;
      const origin = getOrigin();
      for (const segment of current.segments) for (const end of [segment.a, segment.b]) {
        const radius = Math.max(segment.width, segment.height);
        for (const x of [-radius, radius]) for (const y of [-radius, radius]) for (const z of [-radius, radius]) {
          const p = new THREE.Vector3(end[0] + x, end[1] + y, end[2] + z).sub(origin); p.set(p.x, p.z, -p.y); box.expandByPoint(p);
        }
      }
      return box;
    }
  };
}
