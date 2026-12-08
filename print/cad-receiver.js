// Transport protocol: metadata and centered triangle chunks; no geometry files.
export function createCadReceiver(callbacks) {
  let session = null;
  const pending = new Map();
  return function receive(message) {
    if (!message || typeof message.type !== 'string') throw Error('Mensaje CAD inválido');
    if (message.type === 'begin') {
      if (typeof message.session !== 'string' || !Array.isArray(message.origin) || message.origin.length !== 3 || !message.origin.every(Number.isFinite)) throw Error('Origen WCS inválido');
      session = message.session;
      pending.clear();
      callbacks.begin(message);
      return;
    }
    if (message.type === 'drawing-changed' || message.type === 'transfer-error') {
      session = null; pending.clear(); callbacks.reset(message); return;
    }
    if (message.type === 'status') { callbacks.status(message.text); return; }
    if (message.type === 'cad-point') {
      if (Array.isArray(message.point) && message.point.length === 3 && message.point.every(Number.isFinite)) callbacks.point(message.point);
      return;
    }
    if (!session || message.session !== session) return;
    if (message.type === 'cad-section') {
      if (!Array.isArray(message.point) || message.point.length !== 3 || !message.point.every(Number.isFinite) || !Number.isFinite(message.azimuth)) throw Error('Plano de sección inválido');
      callbacks.section(message.point, message.azimuth); return;
    }
    if (message.type === 'model-begin') {
      if (typeof message.id !== 'string' || typeof message.layer !== 'string' || !Number.isInteger(message.color) || message.color < 0 || message.color > 0xffffff || typeof message.visible !== 'boolean') throw Error('Metadatos de sólido inválidos');
      pending.set(message.id, { ...message, parts: [], length: 0 });
    } else if (message.type === 'mesh-chunk') {
      const model = pending.get(message.id), data = message.positions;
      if (!model || !Array.isArray(data) || data.length % 9 !== 0 || !data.every(Number.isFinite)) throw Error('Triángulos CAD inválidos');
      const part = new Float32Array(data);
      if (!part.every(Number.isFinite)) throw Error('Coordenadas fuera de rango');
      model.parts.push(part); model.length += part.length;
    } else if (message.type === 'model-end') {
      const model = pending.get(message.id);
      if (!model || model.length === 0 || model.length / 9 !== message.triangles) throw Error('Sólido incompleto');
      const positions = new Float32Array(model.length);
      let offset = 0;
      for (const part of model.parts) { positions.set(part, offset); offset += part.length; }
      callbacks.model(model, positions);
      pending.delete(message.id);
    } else if (message.type === 'styles') {
      if (!Array.isArray(message.models) || message.models.some(m => typeof m.id !== 'string' || typeof m.layer !== 'string' || !Number.isInteger(m.color) || m.color < 0 || m.color > 0xffffff || typeof m.visible !== 'boolean')) throw Error('Estado de layers inválido');
      callbacks.styles(message.models);
    } else if (message.type === 'model-error') pending.delete(message.id);
    else if (message.type === 'end') {
      if (pending.size) throw Error('La transferencia terminó con sólidos incompletos');
      callbacks.end(message);
    }
  };
}
