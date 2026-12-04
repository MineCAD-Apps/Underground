function samePoint(a, b) {
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}

export function parseSurface(buffer, matrix, suppliedOrigin) {
  const text = typeof buffer === 'string' ? buffer : new TextDecoder().decode(buffer);
  const data = JSON.parse(text.replace(/^\uFEFF/, ''));
  if (!Array.isArray(data?.capas)) throw new Error('Superficie requiere una lista de capas.');
  const names = new Set();
  const minimum = [Infinity, Infinity, Infinity];
  const maximum = [-Infinity, -Infinity, -Infinity];
  let totalPoints = 0;
  const layers = data.capas.map(layer => {
    if (typeof layer?.nombre !== 'string' || !layer.nombre.trim() || names.has(layer.nombre) ||
        !Array.isArray(layer.curvas)) throw new Error('Nombre de capa inválido, repetido o sin curvas.');
    names.add(layer.nombre);
    let segments = 0;
    let points = 0;
    for (const curve of layer.curvas) {
      if (!Array.isArray(curve?.vertices) || curve.vertices.length < 2) {
        throw new Error('Cada curva requiere al menos dos vértices.');
      }
      if (curve.cerrada !== undefined && typeof curve.cerrada !== 'boolean') {
        throw new Error('El indicador cerrada debe ser true o false.');
      }
      const vertices = curve.vertices;
      for (let i = 0; i < vertices.length; i++) {
        const p = vertices[i];
        if (!Array.isArray(p) || p.length !== 3 || !p.every(Number.isFinite)) {
          throw new Error('Vértice inválido en ' + layer.nombre + '.');
        }
        points++;
        if (i && !samePoint(p, vertices[i - 1])) segments++;
        if (!suppliedOrigin) {
          for (let axis = 0; axis < 3; axis++) {
            const value = matrix[axis] * p[0] + matrix[axis + 4] * p[1] +
              matrix[axis + 8] * p[2] + matrix[axis + 12];
            minimum[axis] = Math.min(minimum[axis], value);
            maximum[axis] = Math.max(maximum[axis], value);
          }
        }
      }
      if (curve.cerrada && !samePoint(vertices[0], vertices.at(-1))) segments++;
    }
    totalPoints += points;
    return { nombre: layer.nombre, curvas: layer.curvas.length, puntos: points, segments, source: layer.curvas };
  });
  const origin = suppliedOrigin || minimum.map((value, axis) =>
    totalPoints ? (value + maximum[axis]) / 2 : 0
  );
  for (const layer of layers) {
    const positions = new Float32Array(layer.segments * 6);
    let offset = 0;
    function addPoint(p) {
      for (let axis = 0; axis < 3; axis++) {
        // Subtract in double precision before storing UTM coordinates in GPU floats.
        positions[offset++] = matrix[axis] * p[0] + matrix[axis + 4] * p[1] +
          matrix[axis + 8] * p[2] + matrix[axis + 12] - origin[axis];
      }
    }
    for (const curve of layer.source) {
      const vertices = curve.vertices;
      for (let i = 1; i < vertices.length; i++) {
        if (samePoint(vertices[i - 1], vertices[i])) continue;
        addPoint(vertices[i - 1]);
        addPoint(vertices[i]);
      }
      if (curve.cerrada && !samePoint(vertices[0], vertices.at(-1))) {
        addPoint(vertices.at(-1));
        addPoint(vertices[0]);
      }
    }
    layer.positions = positions;
    delete layer.source;
    delete layer.segments;
  }
  return { layers, origin, totalPoints };
}

if (typeof self !== 'undefined' && typeof document === 'undefined') {
  self.onmessage = event => {
    try {
      const result = parseSurface(event.data.buffer, event.data.matrix, event.data.origin);
      self.postMessage({ result }, result.layers.map(layer => layer.positions.buffer));
    } catch (error) {
      self.postMessage({ error: error.message });
    }
  };
}
