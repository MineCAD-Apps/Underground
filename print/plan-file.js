export function planFilePeriod(filename) {
  const match = String(filename).match(/(?:^|\/)plan_mensual_(\d{4})-(0[1-9]|1[0-2])\.(?:xlsx|mcd)$/i);
  if (!match || Number(match[1]) < 1900 || Number(match[1]) > 2199) throw Error('Usa el nombre plan_mensual_AAAA-MM.mcd o plan_mensual_AAAA-MM.xlsx.');
  return match[1] + '-' + match[2];
}
