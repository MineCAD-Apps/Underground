import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
const legacy=fs.readFileSync(path.join(root,'Exportar_stl.lsp'),'utf8');
function defun(name){
 const start=legacy.indexOf('(defun '+name+' ');if(start<0)throw Error('Missing shared Lisp function '+name);
 let level=0,string=false,comment=false,escape=false;
 for(let i=start;i<legacy.length;i++){
  const c=legacy[i];if(comment){if(c==='\n')comment=false;continue;}
  if(string){if(escape)escape=false;else if(c==='\\')escape=true;else if(c==='"')string=false;continue;}
  if(c===';'){comment=true;continue;}if(c==='"'){string=true;continue;}
  if(c==='(')level++;else if(c===')'&&!--level)return legacy.slice(start,i+1);
 }
 throw Error('Unbalanced shared function '+name);
}
const shared=['stl:curve-sample','stl:contour-points','stl:json-hex4','stl:json-string','stl:push-assoc','stl:weekly-prefix','stl:weekly-period-info','stl:design-layer-p','stl:plan-data','stl:project-data','stl:design-error','stl:design-data','c:EXPORTERRORES','stl:plan-lines','stl:plan-content'];
const header=';;; MCDJSON 1.0 - Unified MineCAD exporter (MESH + general/weekly design).\n;;; Generated from existing validated geometry and design readers.\n;;; Commands: MCDJSON, MCDJSONERRORES, MCDJSONTEST.\n;;; Read-only drawing access. Convert solids to MESH before exporting.\n;;; Output: one MineCAD.Mesh v1 JSON, ready for MineCAD Encoder -> MCD.\n';
const output=header+fs.readFileSync(path.join(root,'mcd-mesh.lsp'),'utf8')+'\n;;; Shared design readers; numbers independent of DIMZIN.\n(defun stl:coordinate (number) (mcd:num number))\n'+shared.map(defun).join('\n\n')+'\n'+fs.readFileSync(path.join(root,'mcd-unified.lsp'),'utf8')+'\n'+fs.readFileSync(path.join(root,'mcd-mesh-test.lsp'),'utf8')+'\n(princ "\\nMineCAD MCDJSON 1.0: mallas + proyectos generales + semanales por mes. Comando MCDJSON.")\n(princ)\n';
fs.writeFileSync(path.join(root,'MCDJSON.lsp'),output);
console.log('Built standalone unified MCDJSON.lsp: '+Buffer.byteLength(output)+' bytes');
