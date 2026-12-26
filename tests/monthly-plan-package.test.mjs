import assert from 'node:assert/strict';
import { createMonthlyPlanDocument, readMonthlyPlanDocument, monthlyPlanSummary } from '../print/monthly-plan-package.js';
import { workbookMonths } from '../print/production-data.js';
import { catalogFiles, discoverPlans } from '../production-catalog.js';
import { MineCADCore } from '../minecad-core.js';
const book={filename:'Plan flexible.xlsx',format:'flexible',days:[],omittedTonnes:0,weeks:[
 {month:12,yearOffset:0,startDay:29,endDay:4,advances:[{id:'A',name:'Frente 1',metres:12.5}]},
 {month:1,yearOffset:1,startDay:5,endDay:11,advances:[{id:'A',name:'Frente 1',metres:7.5}]}
]};
const doc=createMonthlyPlanDocument(book,'2026-12');
assert.equal(doc.workbook.filename,'plan_mensual_2026-12.xlsx');
assert.equal(doc.source.filename,'Plan flexible.xlsx');
assert.deepEqual(doc.workbook.weeks,book.weeks);
const loaded=readMonthlyPlanDocument(doc,'plan_mensual_2026-12.mcd');
assert.deepEqual(workbookMonths(loaded,loaded.filename).map(m=>m.period),['2026-12','2027-01']);
assert.equal(monthlyPlanSummary(doc)[0].weeks[0].end,'2027-01-04');
assert.deepEqual(monthlyPlanSummary(doc).map(row=>row.metres),[12.5,7.5]);
assert.throws(()=>readMonthlyPlanDocument(doc,'plan_mensual_2027-12.mcd'),/no coincide/);
assert.throws(()=>readMonthlyPlanDocument({lineas:[]},'plan_mensual_2026-12.mcd'),/MineCAD.MonthlyPlan/);
assert.throws(()=>createMonthlyPlanDocument(book,'2026-13'),/periodo/);
assert.throws(()=>createMonthlyPlanDocument({...book,weeks:[{...book.weeks[0],advances:[{name:'Frente',metres:-1}]}]},'2026-12'),/metros/);
assert.throws(()=>createMonthlyPlanDocument({...book,weeks:[{...book.weeks[0],month:2,startDay:30,endDay:31}]},'2026-02'),/día inválido/);
const daily={filename:'Diario.xlsx',format:'daily',days:[{name:'Frente 2',metres:2.75,date:'2026-12-02',week:'2026-11-30'}]};
assert.equal(monthlyPlanSummary(createMonthlyPlanDocument(daily,'2026-12'))[0].metres,2.75);
assert.throws(()=>createMonthlyPlanDocument({...daily,days:[{...daily.days[0],date:'2026-02-30'}]},'2026-02'),/fecha/);
const names=['plan_mensual_2026-12.xlsx','plan_mensual_2026-12.mcd','plan_mensual_2027-01.xlsx'];
assert.deepEqual(catalogFiles(names,names[0]),names.slice(1));
const catalog=await discoverPlans({path:'Mina/',planMensual:'plan_mensual_2026-12.mcd'},async()=>({ok:false}));
assert.deepEqual(catalog.files,['plan_mensual_2026-12.mcd']);
const password='Synthetic monthly package only!';
const encrypted=await MineCADCore.pack(new TextEncoder().encode(JSON.stringify(doc)),{password,representation:'json'});
const decrypted=await MineCADCore.unpack(encrypted.data,password);
assert.deepEqual(readMonthlyPlanDocument(JSON.parse(new TextDecoder().decode(decrypted.data)),'plan_mensual_2026-12.mcd'),loaded);
console.log('PASS monthly package: names/metres, weekly dates across years, daily format, validation, MCD catalog preference and encrypted round trip');
