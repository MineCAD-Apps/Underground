import assert from 'node:assert/strict';
import {proportionalViewBoxes,viewInterior,titleBlockLayout,PAPER} from '../print/plan-pdf.js';
for(const [width,height] of Object.values(PAPER))for(const heights of [[300,700],[700,300],[500,500],[80,1200]]) {
 const area={x:10,y:8,w:width-20,h:titleBlockLayout(width,height).plotHeight};
 const boxes=proportionalViewBoxes(heights.map(height=>({height})),area);
 assert(Math.abs(boxes[0].h/boxes[1].h-heights[0]/heights[1])<1e-10);
 assert.equal(boxes[0].y,area.y);assert(Math.abs(boxes[1].y-boxes[0].y-boxes[0].h-4)<1e-10);
 assert(Math.abs(boxes[1].y+boxes[1].h-area.y-area.h)<1e-10);
 for(const box of boxes){const interior=viewInterior(box);assert(interior.h>0);assert(interior.y>=box.y);assert(interior.y+interior.h<=box.y+box.h+1e-10);}
 const single=proportionalViewBoxes([{height:heights[0]}],area);assert(Math.abs(single[0].h-area.h)<1e-10);
}
assert.equal(proportionalViewBoxes([{},{}],{x:0,y:0,w:100,h:100})[0].h,48);
console.log('PASS: proporción de altura conservada en ambos sentidos, todos los papeles, panel pequeño sin altura negativa y una vista por hoja sin reducción.');
