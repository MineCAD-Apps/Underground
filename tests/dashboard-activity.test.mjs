import assert from 'node:assert/strict';
import {locateDailyActivity} from '../dashboard-activity.js';
const line={name:'Frente 1898-272 Ote',points:[[0,0,0],[2,0,0],[2,8,0]]};
let result=locateDailyActivity([{name:'FTE 1898 - 272 OTE'}],[line]);
assert.deepEqual(result[0].point,[2,3,0],'Anchor is the midpoint along the 3D line, not the STL or vertex average');
result=locateDailyActivity([{name:'FTE 1930-430',matchKeys:['frente 1930-430','frente 1930-435']}],[{...line,name:'Frente 1930-435'}]);assert(result[0].point);
assert.equal(locateDailyActivity([{name:'Missing'}],[line])[0].reason,'Sin línea semanal correspondiente');
assert.equal(locateDailyActivity([{name:line.name}],[line,line])[0].reason,'Nombre ambiguo');
console.log('PASS: weekly line anchors, explicit aliases, missing lines and ambiguous names.');
