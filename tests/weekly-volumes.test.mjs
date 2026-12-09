import { workbookMonths, monthlyRecord, combinedPlan } from '../print/production-data.js';
import { catalogFiles, discoverPlans } from '../production-catalog.js';
import { planFilePeriod } from '../print/plan-file.js';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { normalizeDesignLines } from '../print/design-lines.js';
import { buildMonthlyPlan, expandFlexiblePlan } from '../print/mining-geometry.js';
import { prismVertices, createWeeklyVolumes, weeklyAnchors } from '../print/weekly-volumes.js';
const THREE = createRequire(import.meta.url)('../vendor/three.min.js');
const origin = new THREE.Vector3(428800, 2984000, 1790);
const lines = normalizeDesignLines({ version: 1, lineas: [{ nombre: 'Rampa', ancho: 4, alto: 3, vertices: [origin.toArray(), [428820, 2984000, 1790], [428820, 2984020, 1790]] }] });
const periods = [ { month: 12, yearOffset: 0, startDay: 2, endDay: 8, advances: [{ name: 'Rampa', metres: 15 }] }, { month: 12, yearOffset: 0, startDay: 9, endDay: 15, advances: [{ name: 'Rampa', metres: 15 }] } ];
const values = expandFlexiblePlan(periods, 2026), plan = buildMonthlyPlan(values.days, lines, '2026-12', values.periods);
assert.equal(plan.shown, 30); assert.equal(plan.segments.length, 3);
assert.equal(plan.legend[0].text, '02/12/2026 - 08/12/2026');
const vertices = prismVertices(THREE, plan.segments[0], origin);
assert.equal(vertices.length, 108); assert(vertices.every(Number.isFinite));
const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3)); geometry.computeBoundingBox();
assert.deepEqual(geometry.boundingBox.min.toArray(), [0, 0, -2]); assert.deepEqual(geometry.boundingBox.max.toArray(), [15, 3, 2]);
const volume = createWeeklyVolumes(THREE); volume.rebuild(plan, origin, 'floor');
assert.equal(volume.group.children.length, 2); assert(volume.group.children.every(m => m.material.transparent && !m.material.depthWrite));
assert.equal(weeklyAnchors(THREE, plan, origin).length, 2);
const anchor = weeklyAnchors(THREE, plan, origin)[1]; assert.deepEqual(anchor.point.toArray(), [20, 1.5, -2.5]);
volume.clear(); assert.equal(volume.group.children.length, 0);
assert.throws(() => normalizeDesignLines({ lineas: [{ nombre: 'x', vertices: [[0, 0, 0], [null, 1, 2]] }] }));
console.log('PASS: JSON WCS, avance 3D en orden original, volúmenes por semana y fechas reales.');

const empty = buildMonthlyPlan(values.days, normalizeDesignLines({ lineas: [] }), '2026-12', values.periods);
assert.equal(empty.warnings.length, 1); assert.match(empty.warnings[0], /JSON|json/); assert.equal(empty.shown, 0);
const mismatch = buildMonthlyPlan(values.days, [{ ...lines[0], name: 'Otra obra' }], '2026-12', values.periods);
assert.match(mismatch.warnings[0], /JSON cargado/);
console.log('PASS: JSON vacío y nombres no coincidentes tienen mensajes diferentes.');

assert.equal(planFilePeriod('Plan_Mensual_2026-12.xlsx'), '2026-12');
assert.throws(() => planFilePeriod('plan_mensual_2026-13.xlsx'));
assert.throws(() => planFilePeriod('plan_mensual.xlsx'));

const flexible = { format: 'flexible', weeks: [...periods, {month:1,yearOffset:1,startDay:2,endDay:8,advances:[{name:'Rampa',metres:8}]}] };
const months = workbookMonths(flexible, 'plan_mensual_2026-12.xlsx');
assert.deepEqual(months.map(m=>m.period),['2026-12','2027-01']);
assert.deepEqual(catalogFiles(['plan_mensual_2027-01.xlsx','x.xlsx','plan_mensual_2026-12.xlsx'],'plan_mensual_2026-12.xlsx'),['plan_mensual_2026-12.xlsx','plan_mensual_2027-01.xlsx']);
const records = months.map(m=>monthlyRecord(flexible,'plan_mensual_2026-12.xlsx',m,lines,'Proy_Diseno_Semanal.json'));
records[0].enabled=true; records[1].enabled=true; records[1].labels=true;
const combined=combinedPlan(records); assert.equal(combined.shown,38); assert.equal(combined.labelPlans.length,1); assert.equal(combined.works.length,1);
records[0].enabled=false; assert.equal(combinedPlan(records).shown,8); records[1].enabled=false; assert.equal(combinedPlan(records),null);
console.log('PASS: años detectados, catálogo de archivos y controles independientes por mes.');

const fallback = await discoverPlans({path:'Santa-María/',planMensual:['plan_mensual_2026-12.xlsx']},async()=>({ok:false,status:403}));
assert.deepEqual(fallback.files,['plan_mensual_2026-12.xlsx']); assert(fallback.notice);
