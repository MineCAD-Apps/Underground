// WCS metres; vertex order is the direction of monthly advance.
export function normalizeDesignLines(data) {
  const items = Array.isArray(data) ? data : data?.lineas || data?.obras || data?.lines;
  if (!Array.isArray(items)) throw Error('El JSON debe contener lineas de diseño.');
  return items.map((item, i) => {
    const points = item.vertices || item.points, name = item.nombre || item.name;
    if (typeof name !== 'string' || !name.trim() || !Array.isArray(points) || points.length < 2 || points.some(p => !Array.isArray(p) || p.length !== 3 || !p.every(Number.isFinite))) throw Error('Obra o vértices inválidos en registro ' + (i + 1));
    const closed = Boolean(item.cerrada || item.closed) || (points.length > 2 && points[0].every((v, k) => Math.abs(v - points.at(-1)[k]) < 1e-6));
    return { id: String(item.id || i), type: String(item.tipo || item.type || '').trim().toUpperCase(), category: item.categoria || item.category || '', geology: String(item.geologia || item.geology || ''), structure: String(item.estructura || item.structure || ''), notes: String(item.notas || item.notes || ''), workId: item.idObra || item.id_obra || item.workId || null, name, layer: item.layer || name, width: Number(item.ancho ?? item.width), height: Number(item.alto ?? item.height), points, closed, visible: item.visible !== false };
  });
}
