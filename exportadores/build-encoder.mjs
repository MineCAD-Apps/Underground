// Build a self-contained offline HTML from the same parser used by the viewer.
// No runtime downloads and no separate Excel/crypto implementation.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const directory=path.dirname(fileURLToPath(import.meta.url)),root=path.dirname(directory),modules=new Map();
function bundle(relative){
 relative=relative.replace(/\?.*$/,'');if(modules.has(relative))return;
 let source=fs.readFileSync(path.join(root,relative),'utf8').replace(/\r\n/g,'\n');
 const exports=[...source.matchAll(/^export\s+(?:async\s+)?(?:function|const|let|class)\s+(\w+)/gm)].map(match=>match[1]);
 source=source.replace(/^import\s+\{([^}]+)\}\s+from\s+['"]([^'"]+)['"];?\s*$/gm,(_,names,target)=>{
  const dependency=path.posix.normalize(path.posix.join(path.posix.dirname(relative),target)).replace(/\?.*$/,'');bundle(dependency);
  return 'const {'+names+'}=modules['+JSON.stringify(dependency)+'];';
 }).replace(/^export\s+/gm,'');
 if(/^import\s|^export\s/m.test(source))throw Error('Unsupported offline module syntax: '+relative);
 modules.set(relative,'modules['+JSON.stringify(relative)+']=(()=>{\n'+source+'\nreturn {'+exports.join(',')+'};})();');
}
bundle('print/xlsx-reader.js');bundle('print/monthly-plan-package.js');bundle('design-bundle.js');
const monthly='(()=>{const modules={};\n'+[...modules.values()].join('\n')+'\nglobalThis.MineCADMonthly={...modules["print/monthly-plan-package.js"],...modules["print/plan-file.js"],...modules["design-bundle.js"],readMiningWorkbook:modules["print/xlsx-reader.js"].readMiningWorkbook};})();';
const core=fs.readFileSync(path.join(root,'minecad-core.js'),'utf8').replace(/^export const .*;\r?$/gm,'');
const script=source=>'<script>\n'+source.replace(/<\/script/gi,'<\\/script')+'\n</script>';
const template=fs.readFileSync(path.join(directory,'encoder.template.html'),'utf8');
const html=template.replace('<!-- CORE -->',script(core)).replace('<!-- MONTHLY -->',script(monthly)).replace('<!-- UI -->',script(fs.readFileSync(path.join(directory,'encoder-ui.js'),'utf8')));
fs.writeFileSync(path.join(directory,'MineCAD_Encoder_Local.html'),html);
console.log('Built offline MineCAD Encoder: '+Buffer.byteLength(html)+' bytes');
