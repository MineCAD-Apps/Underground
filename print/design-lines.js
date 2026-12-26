// WCS metres; vertex order is the direction of monthly advance.
import { miningType } from '../project-profile.js';
export function designPeriods(data) {
  if (!data || (!Object.hasOwn(data, 'meses') && data.format !== 'MineCAD.DesignPeriods')) return null;
  if (data.format !== 'MineCAD.DesignPeriods' || data.version !== 2 || !data.meses || Array.isArray(data.meses) || typeof data.meses !== 'object') throw Error('Archivo de periodos de diseño inválido.');
  const periods = Object.keys(data.meses).sort();
  if (!periods.length || periods.some(p => !/^20\d{2}-(0[1-9]|1[0-2])$/.test(p))) throw Error('Los periodos de diseño deben usar AAAA-MM.');
  return periods;
}
export function selectDesignLines(data, period) {
  const periods = designPeriods(data);
  if (!periods) return normalizeDesignLines(data);
  if (!periods.includes(period)) return null;
  const lines = normalizeDesignLines(data.meses[period]), names = new Set();
  for (const line of lines) {
    const name = line.name.trim().toUpperCase();
    if (names.has(name)) throw Error(period + ': nombre de obra duplicado: ' + line.name);
    if (line.closed || !(line.width > 0) || !(line.height > 0)) throw Error(period + ': diseño inválido: ' + line.name);
    names.add(name);
  }
  return lines;
}
export function validateDesignDocument(data) {
  const periods = designPeriods(data);
  return periods ? periods.map(period => ({ period, count: selectDesignLines(data, period).length })) : [{ period: 'Sin periodo (formato anterior)', count: normalizeDesignLines(data).length }];
}
export function normalizeDesignLines(data) {
  if (designPeriods(data)) throw Error('Selecciona el mes para leer este archivo de diseños.');
  const items = Array.isArray(data) ? data : data?.lineas || data?.obras || data?.lines;
  if (!Array.isArray(items)) throw Error('El JSON debe contener lineas de diseño.');
  return items.map((item, i) => {
    const points = item.vertices || item.points, name = item.nombre || item.name;
    if (typeof name !== 'string' || !name.trim() || !Array.isArray(points) || points.length < 2 || points.some(p => !Array.isArray(p) || p.length !== 3 || !p.every(Number.isFinite))) throw Error('Obra o vértices inválidos en registro ' + (i + 1));
    const closed = Boolean(item.cerrada || item.closed) || (points.length > 2 && points[0].every((v, k) => Math.abs(v - points.at(-1)[k]) < 1e-6));
    const type=miningType(item.tipo || item.type),rawDip=item.echado ?? item.dip;
    const dip=rawDip===null||rawDip===undefined||rawDip===''?null:Number(rawDip);
    if(['CR','BL'].includes(type)&&(!Number.isFinite(dip)||dip===null||Math.abs(dip)>90))throw Error(name+': requiere echado entre -90° y 90° en el JSON. Vuelve a exportar los Xdata con el exportador actualizado.');
    return { id: String(item.id || i), type, dip, category: item.categoria || item.category || '', geology: String(item.geologia || item.geology || ''), structure: String(item.estructura || item.structure || ''), notes: String(item.notas || item.notes || ''), workId: item.idObra || item.id_obra || item.workId || null, name, layer: item.layer || name, width: Number(item.ancho ?? item.width), height: Number(item.alto ?? item.height), points, closed, visible: item.visible !== false };
  });
}
