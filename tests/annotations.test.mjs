import assert from 'node:assert/strict';
import {workClassification,workAnnotations} from '../print/work-annotations.js';
import {annotationColumns,groupAnnotationWorks} from '../print/pdf-annotations.js';
import {normalizeDesignLines} from '../print/design-lines.js';
import {buildMonthlyPlan} from '../print/mining-geometry.js';
assert.deepEqual(workClassification('D'),{activity:'Desarrollo',material:'Mineral'});
assert.deepEqual(workClassification('P'),{activity:'Preparación',material:'Tepetate'});
assert.deepEqual(workClassification('T'),{activity:'Tumbe',material:'Tepetate'});
assert.deepEqual(workClassification(''),{activity:'Sin clasificar',material:'Sin clasificar'});
const lines=normalizeDesignLines({lineas:[{nombre:'Rampa',tipo:'R',categoria:'D',ancho:3.5,alto:3,geologia:'Veta',estructura:'Falla',vertices:[[0,0,0],[30,0,0]]}]});
const plan=buildMonthlyPlan([{name:'Rampa',date:'2026-12-01',week:'2026-12-01',metres:20}],lines,'2026-12');
assert.equal(plan.works[0].width,3.5);assert.equal(plan.works[0].category,'D');
const cards=workAnnotations(plan.works,{works:{rampa:{notes:'Revisar frente'}}});
assert.equal(cards[0].material,'Mineral');assert.equal(cards[0].geology,'Veta');assert.equal(cards[0].structure,'Falla');assert.equal(cards[0].notes,'Revisar frente');
assert.equal(workAnnotations(plan.works,{works:{rampa:{include:false}}}).length,0);
assert.equal(groupAnnotationWorks([...cards,{...cards[0],name:'Otra'}]).length,1);
assert.equal(groupAnnotationWorks([...cards,{...cards[0],name:'Otra',structure:'Distinta'}]).length,2);
assert.equal(groupAnnotationWorks([...cards,{...cards[0],name:'Pozo',type:'CP'}]).length,2);
for(const width of [279.4,431.8,900]) {
 const area={x:13,y:16,w:width-26,h:200},layout=annotationColumns(area,width);
 assert(layout.center.w>0);assert(layout.center.x>layout.columns[0].x+layout.columns[0].w);
 assert(layout.center.x+layout.center.w<layout.columns[1].x);
 assert.equal(layout.center.w+2*(layout.columns[0].w+4),area.w);
}
console.log('PASS: clasificación D/P/T y material acordado, datos de Xdata hasta las fichas, complementos opcionales, agrupación y espacio lateral separado de la mina.');
