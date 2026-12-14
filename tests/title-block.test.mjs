import assert from 'node:assert/strict';
import {titleBlockLayout,TITLE_BLOCK_HEIGHT,legendLayout,PAPER} from '../print/plan-pdf.js';
import {annotationPanel} from '../print/pdf-annotations.js';
const doc={setFont(){},setFontSize(){},splitTextToSize(text,width){const n=Math.max(1,Math.floor(width/.95));return String(text).match(new RegExp('.{1,'+n+'}','g'))||[''];}};
assert.equal(TITLE_BLOCK_HEIGHT,24);
for(const [width,height] of Object.values(PAPER)) {
 for(const count of [5,6]) {
  const legend=Array.from({length:count},(_,i)=>({text:'01/12/26 - 07/12/26',color:0}));
  const pack=legendLayout(doc,legend,width),layout=titleBlockLayout(width,height,pack.legendWidth);
  assert(!pack.overflow);assert.equal(pack.entries.length,count);
  assert.equal(layout.x+layout.legendWidth,layout.centerX);assert.equal(layout.centerX+layout.centerWidth,layout.rightX);assert.equal(layout.rightX+layout.rightWidth,layout.x+layout.w);
  assert(layout.centerWidth>0&&layout.rightWidth>0);assert.equal(layout.y+layout.h,height-10);
  assert.equal(8+layout.plotHeight+6,layout.y);
  assert.equal(annotationPanel(width,height,layout.plotHeight).panel.h,layout.plotHeight);
  assert(pack.entries.every(e=>7+e.y+e.lines.length*2.22<TITLE_BLOCK_HEIGHT));
 }
}
console.log('PASS: cuadro de 24 mm con tres bloques al mismo nivel, responsables a la derecha, leyenda de 5/6 semanas y espacio recuperado para las vistas.');
