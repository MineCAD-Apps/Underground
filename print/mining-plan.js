import { weeklyGrayPalette } from './weekly-grayscale.js';
import { projectMiningPlan, drawMiningPlan, PRINT_PLAN_OPACITY } from './mining-geometry.js';
import { layoutWorkMarkers, drawWorkMarkers, dateLabelObstacles } from './work-markers.js';
import { createWeeklyVolumes, weeklyAnchors, drawWeeklyDates, WEEK_DATE_STYLE } from './weekly-volumes.js';
import { combinedPlan } from './production-data.js';

// Read-only rendering: all selections come from the repository tree in the parent.
export function createMiningPlan({ THREE, getOrigin, invalidate, occludeVolumes = false }) {
  let drawing = '', records = [], current = null;
  const volumes = createWeeklyVolumes(THREE, { occlude: occludeVolumes });
  function update() { current = combinedPlan(records); volumes.rebuild(current, getOrigin(), 'floor'); invalidate(); }
  return {
    volumes,
    setDrawing(value) { if (value !== drawing) { drawing = value; records = []; update(); } },
    clearLines() { records = []; update(); },
    importState(value) { if (value?.drawing !== drawing) return; records = value.plans || []; update(); },
    snapshot() { return current; },
    drawDates(ctx, camera, width, height, matrix = null) {
      for (const record of records) if (record.enabled && record.labels) drawWeeklyDates(ctx, weeklyAnchors(THREE, record.plan, getOrigin()), camera, width, height, false, false, matrix);
    },
    draw(view, ctx, light = false, monochrome = false) {
      if (!current) return;
      const projected = projectMiningPlan(THREE, current.segments, view.camera, getOrigin(), view.width, view.height, 'floor', view.id);
      drawMiningPlan(ctx, projected, monochrome, weeklyGrayPalette(current.legend), PRINT_PLAN_OPACITY);
      for (const record of records) if (record.enabled && record.labels) drawWeeklyDates(ctx, weeklyAnchors(THREE, record.plan, getOrigin()), view.camera, view.width, view.height, light, monochrome);
      ctx.save(); ctx.font = WEEK_DATE_STYLE.pixels + 'px Arial';
      const dateObstacles = dateLabelObstacles(records.filter(r => r.enabled && r.labels).flatMap(r => weeklyAnchors(THREE, r.plan, getOrigin())), view.camera, view.width, view.height, text => ctx.measureText(text).width, WEEK_DATE_STYLE.pixels, WEEK_DATE_STYLE.offset);
      ctx.restore();
      drawWorkMarkers(ctx, layoutWorkMarkers(THREE, current.works, view.camera, getOrigin(), view.width, view.height, { measureText: text => { ctx.save(); ctx.font = 'bold 10px Arial'; const w = ctx.measureText(text).width; ctx.restore(); return w; }, elevation: 'floor', viewId: view.id, obstacles: [...projected.flatMap(g => g.polygons), ...dateObstacles] }), light, monochrome);
    },
    bounds() {
      const box = new THREE.Box3(), origin = getOrigin(); if (!current) return box;
      for (const segment of current.segments) for (const end of [segment.a, segment.b]) {
        const radius = Math.max(segment.width, segment.height);
        for (const x of [-radius, radius]) for (const y of [-radius, radius]) for (const z of [-radius, radius]) {
          const p = new THREE.Vector3(end[0]+x,end[1]+y,end[2]+z).sub(origin); p.set(p.x,p.z,-p.y); box.expandByPoint(p);
        }
      }
      return box;
    }
  };
}
