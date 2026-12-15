import { savedScenarioWorkbook } from './saved-scenario.js?v=61';
const decoder = new TextDecoder();
const local = (root, name) => [...root.getElementsByTagNameNS('*', name)];
const column = cell => (cell.getAttribute('r') || '').replace(/\d+$/, '');
const iso = date => date.toISOString().slice(0, 10);

export async function readZip(buffer) {
  const data = new Uint8Array(buffer), view = new DataView(buffer), files = new Map();
  let end = data.length - 22; const minimum = Math.max(0, data.length - 65557);
  while (end >= minimum && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < minimum || data.length < 22) throw Error('El archivo no es un libro XLSX válido.');
  const entries = view.getUint16(end + 10, true); let position = view.getUint32(end + 16, true), total = 0;
  if (entries > 5000) throw Error('El libro contiene demasiados archivos.');
  for (let i = 0; i < entries; i++) {
    if (position + 46 > data.length || view.getUint32(position, true) !== 0x02014b50) throw Error('Directorio XLSX inválido.');
    const method = view.getUint16(position + 10, true), size = view.getUint32(position + 24, true), compressed = view.getUint32(position + 20, true);
    const nameLength = view.getUint16(position + 28, true), extra = view.getUint16(position + 30, true), comment = view.getUint16(position + 32, true), offset = view.getUint32(position + 42, true);
    const name = decoder.decode(data.subarray(position + 46, position + 46 + nameLength)); position += 46 + nameLength + extra + comment;
    total += size; if (size > 40_000_000 || total > 100_000_000) throw Error('El Excel excede el tamaño admitido.');
    files.set(name, async () => {
      if (offset + 30 > data.length || view.getUint32(offset, true) !== 0x04034b50) throw Error('Entrada XLSX inválida.');
      const start = offset + 30 + view.getUint16(offset + 26, true) + view.getUint16(offset + 28, true);
      if (start + compressed > data.length) throw Error('Archivo XLSX incompleto.');
      let result = data.subarray(start, start + compressed);
      if (method === 8) {
        let stream; try { stream = new Blob([result]).stream().pipeThrough(new DecompressionStream('deflate-raw')); } catch { throw Error('Actualiza el navegador para leer XLSX, o usa Chrome/Edge actual.'); }
        const reader = stream.getReader(), chunks = []; let length = 0;
        for (;;) { const { done, value } = await reader.read(); if (done) break; length += value.length; if (length > 40_000_000) { await reader.cancel(); throw Error('Hoja descomprimida demasiado grande.'); } chunks.push(value); }
        result = new Uint8Array(length); let cursor = 0; for (const chunk of chunks) { result.set(chunk, cursor); cursor += chunk.length; }
      } else if (method !== 0) throw Error('Compresión XLSX no admitida.');
      if (result.length !== size) throw Error('Tamaño XLSX inconsistente.'); return decoder.decode(result);
    });
  }
  return files;
}
export async function readMiningWorkbook(file, options = {}) {
  const files = await readZip(await file.arrayBuffer());
  async function xml(path) {
    if (!files.has(path)) throw Error('Falta ' + path + ' en el Excel.');
    const text = await files.get(path)(); if (/<!DOCTYPE/i.test(text)) throw Error('XML de Excel no permitido.');
    const doc = new DOMParser().parseFromString(text, 'application/xml'); if (local(doc, 'parsererror').length) throw Error('XML de Excel inválido.'); return doc;
  }
  const book = await xml('xl/workbook.xml'), relationships = local(await xml('xl/_rels/workbook.xml.rels'), 'Relationship');
  const strings = files.has('xl/sharedStrings.xml') ? local(await xml('xl/sharedStrings.xml'), 'si').map(si => local(si, 't').map(t => t.textContent).join('')) : [];
  const value = cell => {
    if (!cell) return ''; const type = cell.getAttribute('t'), v = local(cell, 'v')[0]?.textContent;
    if (type === 'e') throw Error('Error Excel en ' + cell.getAttribute('r') + ': ' + v);
    if (type === 's') return strings[Number(v)] || '';
    if (type === 'inlineStr') return local(cell, 't').map(t => t.textContent).join('');
    if (local(cell, 'f').length && v == null) throw Error('Recalcula y guarda el Excel: falta el resultado de una fórmula.');
    return v || '';
  };
  const readRows = async sheet => {
    const id = sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    const target = relationships.find(r => r.getAttribute('Id') === id)?.getAttribute('Target'); if (!target) throw Error('Hoja sin relación XLSX.');
    const path = new URL(target, 'https://xlsx.local/xl/workbook.xml').pathname.slice(1);
    return local(await xml(path), 'row').map(row => ({ number: Number(row.getAttribute('r')), cells: new Map(local(row, 'c').map(c => [column(c), c])) }));
  };
  const number = (text, cell) => { const n = Number(text); if (!text.trim() || !Number.isFinite(n) || n < 0) throw Error('Metros inválidos en ' + cell); return n; };
  const sheets = local(book, 'sheet'), daily = sheets.find(s => s.getAttribute('name').trim().toLowerCase() === 'detalle diario');
  let activities = null;
  const date1904 = ['1', 'true'].includes(local(book, 'workbookPr')[0]?.getAttribute('date1904'));
  const excelDate = raw => {
    if (!raw) return null;
    const date = /^\d+(\.\d+)?$/.test(raw) ? new Date(Date.UTC(1899,11,30)+(Number(raw)+(date1904?1462:0))*86400000) : new Date(raw);
    if (!Number.isFinite(date.getTime())) throw Error('Fecha inválida: '+raw);
    return iso(date);
  };
  if (options.annual && !sheets.some(s=>s.getAttribute('name').trim().toLowerCase()==='programa')) {
    const saved=sheets.find(s=>s.getAttribute('name').trim().toLowerCase()==='planes guardados');
    if(!saved)throw Error('El plan anual requiere Programa y Detalle diario, o la base con Planes guardados.');
    if(!options.scenario)throw Error('Define planAnualEscenario en models.json para seleccionar el escenario del Excel.');
    const rows=await readRows(saved),header=rows.find(r=>['ID','Mina','Nombre','Datos internos 1'].every(label=>[...r.cells.values()].some(c=>value(c).trim()===label)));
    if(!header)throw Error('No se encontró el encabezado de Planes guardados.');
    const cols=new Map([...header.cells].map(([col,c])=>[value(c).trim(),col]));
    const matches=rows.filter(r=>r.number>header.number&&(value(r.cells.get(cols.get('ID'))).trim()===options.scenario||value(r.cells.get(cols.get('Nombre'))).trim()===options.scenario));
    if(matches.length!==1)throw Error('No se encontró un único escenario: '+options.scenario);
    const chunks=[...cols].filter(([label])=>/^Datos internos \d+$/.test(label)).sort(([a],[b])=>Number(a.match(/\d+$/)[0])-Number(b.match(/\d+$/)[0]));
    let scenario;try{scenario=JSON.parse(chunks.map(([,col])=>value(matches[0].cells.get(col))).join(''));}catch{throw Error('Los datos guardados del escenario están incompletos o no son JSON válido.');}
    const normalized=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/^proyecto\s+/,'').replace(/\s+/g,'-');
    const project=sheets.find(s=>normalized(s.getAttribute('name'))===scenario.mineId);
    if(!project)throw Error('Falta el catálogo de obras de la mina del escenario.');
    const catalog=await readRows(project),workHeader=catalog.find(r=>['ID','Obra','Tipo','Unidad'].every(label=>[...r.cells.values()].some(c=>value(c).trim()===label)));
    if(!workHeader)throw Error('El proyecto necesita ID, Obra, Tipo y Unidad.');
    const workCols=new Map([...workHeader.cells].map(([col,c])=>[value(c).trim(),col]));
    const works=catalog.filter(r=>r.number>workHeader.number&&value(r.cells.get(workCols.get('ID'))).trim()).map(r=>{const get=label=>value(r.cells.get(workCols.get(label))).trim(),method=(get('Método de minado')||get('Comentarios de origen')).toUpperCase();return {id:get('ID'),name:get('Obra'),type:get('Tipo'),method:['CR','BL'].includes(method)?method:'',unit:get('Unidad').toLowerCase()};});
    return savedScenarioWorkbook(scenario,works,file.name);
  }
  if (options.annual) {
    const program = sheets.find(s => s.getAttribute('name').trim().toLowerCase() === 'programa');
    if (!program || !daily) throw Error('El plan anual requiere las hojas Programa y Detalle diario.');
    const rows = await readRows(program), header = rows.find(r => ['ID','Obra','Unidad','Inicio','Fin','Predecesoras y regla'].every(label => [...r.cells.values()].some(c => value(c).trim() === label)));
    if (!header) throw Error('Faltan las columnas ID, Obra, Unidad, Inicio, Fin y Predecesoras y regla en Programa.');
    const cols = Object.fromEntries([...header.cells].map(([key,c]) => [value(c).trim(),key])); activities = [];
    for (const row of rows.filter(r => r.number > header.number)) {
      const get = label => value(row.cells.get(cols[label])).trim(), id = get('ID'), name = get('Obra');
      if (!id || !name || (!get('Unidad') && !get('Inicio') && !get('Fin')) || /^TOTAL(?:\s|$)/i.test(id)) continue;
      activities.push({id,name,unit:get('Unidad').toLowerCase(),type:get('Tipo'),quantity:get('Cantidad')?number(get('Cantidad'),row.number):undefined,start:excelDate(get('Inicio')),end:excelDate(get('Fin')),rule:get('Predecesoras y regla')});
    }
  }
  if (daily) {
    const rows = await readRows(daily), header = rows.find(r => ['Fecha', 'Obra', 'Unidad', 'Cantidad'].every(label => [...r.cells.values()].some(c => value(c).trim() === label)));
    if (!header) throw Error('Faltan columnas de Detalle diario.');
    const cols = Object.fromEntries([...header.cells].map(([key, cell]) => [value(cell).trim(), key])); const days = [], quantities = []; let omittedTonnes = 0;
    const date1904 = ['1', 'true'].includes(local(book, 'workbookPr')[0]?.getAttribute('date1904'));
    for (const row of rows.filter(r => r.number > header.number)) {
      const get = key => value(row.cells.get(cols[key])).trim(), name = get('Obra'), raw = get('Fecha'); if (!name || !raw) continue;
      const unit=get('Unidad').toLowerCase();
      if (unit !== 'm') { omittedTonnes++; if(!options.annual)continue; }
      const metres = number(get('Cantidad'), row.number); if (!metres) continue;
      const date = /^\d+(\.\d+)?$/.test(raw) ? new Date(Date.UTC(1899, 11, 30) + (Number(raw) + (date1904 ? 1462 : 0)) * 86400000) : new Date(raw);
      if (!Number.isFinite(date.getTime())) throw Error('Fecha inválida en fila ' + row.number);
      const monday = new Date(date); monday.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
      const record={date:iso(date),week:iso(monday),id:get('ID'),name};
      if(unit==='m')days.push({...record,metres});else quantities.push({...record,unit,quantity:metres});
    }
    return { filename: file.name, days, quantities, omittedTonnes, format: 'daily', ...(activities ? {activities} : {}) };
  }
  const candidates = [], months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  for (const sheet of sheets) {
    const rows = await readRows(sheet), header = rows.find(r => [...r.cells.values()].some(c => value(c).trim().toLowerCase() === 'obra')); if (!header) continue;
    const nameColumn = [...header.cells].find(([, c]) => value(c).trim().toLowerCase() === 'obra')[0];
    const monthRow = rows.find(r => r.number === header.number - 2), dateRow = rows.find(r => r.number === header.number - 1); if (!monthRow || !dateRow) continue;
    const columns = [], weeks = []; let previousMonth = 0, previousDay = 0, yearOffset = 0;
    for (const [col, cell] of [...monthRow.cells].sort(([a], [b]) => a.length - b.length || a.localeCompare(b))) {
      const month = months.findIndex(m => value(cell).trim().toLowerCase().startsWith(m)) + 1; if (!month) continue;
      const match = value(dateRow.cells.get(col)).trim().match(/^(\d{1,2})\s+al\s+(\d{1,2})$/i); if (!match) throw Error('Período semanal inválido en columna ' + col);
      const startDay = Number(match[1]), endDay = Number(match[2]); if (startDay < 1 || startDay > 31 || endDay < 1 || endDay > 31) throw Error('Día semanal inválido.');
      if (month < previousMonth) yearOffset++; if (month === previousMonth && startDay <= previousDay) throw Error('Semanas repetidas o fuera de orden.');
      weeks.push({ month, yearOffset, startDay, endDay, advances: [] }); columns.push(col); previousMonth = month; previousDay = startDay;
    }
    if (!weeks.length) continue; let omittedTonnes = 0;
    for (const row of rows.filter(r => r.number > header.number)) {
      const get = col => value(row.cells.get(col)).trim(), name = get(nameColumn);
      if (columns.some(col => /^(ton|toneladas|t)$/i.test(get(col)))) { omittedTonnes = rows.filter(r => r.number > row.number && value(r.cells.get(nameColumn)).trim()).length; break; }
      if (!name || /^TOTAL(?:\s|$)/i.test(name)) continue;
      columns.forEach((col, i) => { const raw = get(col); if (raw) weeks[i].advances.push({ id: 'fila-' + row.number, name, metres: number(raw, col + row.number) }); });
    }
    candidates.push({ filename: file.name, days: [], omittedTonnes, format: 'flexible', weeks });
  }
  if (candidates.length !== 1) throw Error(candidates.length ? 'Usa un archivo de plan flexible con una sola mina.' : 'No se encontró el formato flexible Obra / Mes / inicio al fin.');
  return candidates[0];
}
