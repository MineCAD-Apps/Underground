import { normalizeDesignLines, validateDesignDocument } from './print/design-lines.js';

// Optional root metadata of MineCAD.Mesh v1. MCDB preserves this object intact.
export function validateDesignBundle(bundle) {
  if (!bundle || bundle.version !== 1 || !bundle.general || !bundle.weekly) throw Error('Paquete de diseños incompleto: requiere general y weekly, versión 1.');
  const general=normalizeDesignLines(bundle.general),names=new Set();
  for (const line of general) {
    const key=line.name.trim().toUpperCase();
    if (names.has(key)) throw Error('Proyecto general duplicado: '+line.name);
    if (line.closed || !Number.isFinite(line.width) || !Number.isFinite(line.height) || line.width<=0 || line.height<=0) throw Error('Perfil general inválido: '+line.name);
    names.add(key);
  }
  const periods=validateDesignDocument(bundle.weekly);
  return {general:general.length,periods};
}
