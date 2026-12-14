import assert from 'node:assert/strict';
import {workClassification,workAnnotations} from '../print/work-annotations.js';
import {annotationPanel,annotationPanelLayout,drawAnnotationPanel,groupAnnotationWorks} from '../print/pdf-annotations.js';
import {scaleBarGeometry,bottomWorkLayout,titleBlockLayout,PAPER} from '../print/plan-pdf.js';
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
 const height=width*.67,layout=annotationPanel(width,height);
 assert(layout.mainWidth>0);assert.equal(10+layout.mainWidth+4,layout.panel.x);assert.equal(layout.panel.x+layout.panel.w,width-10);
 let font=4;const doc={setFont(){},setFontSize(n){font=n;},splitTextToSize(text,w){const count=Math.max(1,Math.floor(w/(font*.2)));return String(text).match(new RegExp('.{1,'+count+'}','g'))||[''];}};
 const works=Array.from({length:30},(_,i)=>({...cards[0],name:'Obra '+i,notes:'Observaciones '+i}));
 const compact=annotationPanelLayout(doc,works,layout.panel);assert.equal(compact.rows.length,30);assert(compact.height<=layout.panel.h);assert(compact.scale<=1);
}
for(const span of [100,1000,5000]) {
 const source={camera:{left:-span/2,right:span/2}},rect={w:600},box={x:10,y:8,w:700,h:250};
 const scale=scaleBarGeometry(source,rect,box);for(const value of [0,5,10])assert(scale.ticks.some(t=>t.value===value));
 for(const tick of scale.ticks)assert(Math.abs(tick.offset/rect.w*span-tick.value)<1e-8);
 if(span===5000)assert(scale.ticks.some(t=>t.value===100));
 assert(scale.width<=box.w-12);
}
console.log('PASS: clasificación y perfiles conservados, cuadro derecho sin invadir vistas, 30 fichas ajustadas a la misma hoja y escala real con 5/10/50/100 m.');

let size=4;const dimensionTexts=[],circles=[];
const dimensionDoc={setFont(){},setFontSize(n){size=n;},setTextColor(){},setDrawColor(){},setLineWidth(){},rect(){},line(){},splitTextToSize(t){return [String(t)];},getTextWidth(t){return String(t).length*size*.18;},circle(x,y,r){circles.push({x,y,r});},text(text,x,y,options={}){dimensionTexts.push({text,x,y,options,size});}};
drawAnnotationPanel(dimensionDoc,[{...cards[0],type:'CP',width:1.8,height:1.8}],annotationPanel(900,600).panel);
const vertical=dimensionTexts.find(t=>t.options.angle===90),circle=circles[0];
assert(vertical);assert.equal(vertical.options.align,undefined);assert(vertical.x-vertical.size*25.4/72>circle.x+circle.r);assert(vertical.y>circle.y);
console.log('PASS: cota vertical fuera del perfil, sin centrado previo a la rotación.');
for(const [width,height] of Object.values(PAPER)){
 const bottom=bottomWorkLayout(dimensionDoc,[cards[0]],width,height);
 const block=titleBlockLayout(width,height,(width-20-bottom.width)*.27,bottom.width,bottom.height);
 assert(block.centerWidth>0);assert.equal(block.annotationX+block.annotationWidth,block.rightX);
 assert(Math.abs(block.y+block.h-(height-10))<1e-8);assert(block.plotHeight>0);
 assert.equal(bottomWorkLayout(dimensionDoc,[cards[0],cards[0]],width,height).width,0);
}
dimensionTexts.length=circles.length=0;
const bottom=bottomWorkLayout(dimensionDoc,[{...cards[0],type:'CP'}],900,600);
drawAnnotationPanel(dimensionDoc,[{...cards[0],type:'CP'}],{x:500,y:500,w:bottom.width,h:bottom.height},{large:true});
assert(dimensionTexts.find(t=>t.options.angle===90).size>3.5*2);
assert(dimensionTexts.find(t=>Array.isArray(t.text)&&t.text.includes(cards[0].name)).x>circles[0].x+circles[0].r+5);
assert(bottom.height<45);
console.log('PASS: ficha única horizontal en el cuadro inferior, textos a la derecha, cotas grandes y altura reducida.');
