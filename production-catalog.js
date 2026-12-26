import { planFilePeriod } from './print/plan-file.js';

export function catalogFiles(names, declared) {
  const files = new Set([...names, ...(Array.isArray(declared) ? declared : declared ? [declared] : [])]);
  const periods = new Map();
  for (const file of files) {
    let period; try { period = planFilePeriod(file); } catch { continue; }
    // A protected plan replaces its XLSX counterpart; do not load both or
    // silently fall back to plaintext when authentication fails.
    if (!periods.has(period) || /\.mcd$/i.test(file)) periods.set(period, file);
  }
  return [...periods.values()].sort();
}
export async function discoverPlans(zone, fetcher = fetch) {
  // The manifest remains the fallback if GitHub's public catalog is unavailable.
  const declared = zone.planMensual, names = [], designs = new Set(); let notice = '';
  try {
    const path = zone.path.replace(/^\.\//, '').replace(/\/$/, '').split('/').map(encodeURIComponent).join('/');
    const response = await fetcher('https://api.github.com/repos/MineCAD-Apps/Underground/contents/' + path + '?ref=main', { cache: 'no-store' });
    if (!response.ok) throw Error('Catálogo HTTP ' + response.status);
    const entries = await response.json();
    if (!Array.isArray(entries)) throw Error('Catálogo inválido');
    for (const item of entries) if (item.type === 'file') { names.push(item.name); if (/^Proy_Diseno_Semanal_\d{4}-\d{2}\.json$/i.test(item.name)) designs.add(item.name.toLowerCase()); }
  } catch { notice = 'No se pudo consultar el catálogo completo; se muestran los archivos declarados en models.json.'; }
  return { files: catalogFiles(names, declared), designs, notice };
}
