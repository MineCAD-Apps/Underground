import { planFilePeriod } from './plan-file.js';
import { workbookMonths } from './production-data.js';

const fail = message => { throw Error('Plan mensual: ' + message); };
const validPeriod = period => /^(?:19|20|21)\d{2}-(0[1-9]|1[0-2])$/.test(period);
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value;
function advances(items) {
  if (!Array.isArray(items) || items.length > 100000) fail('lista de avances inválida.');
  for (const item of items) {
    if (!item || typeof item.name !== 'string' || !item.name.trim() || !Number.isFinite(item.metres) || item.metres < 0) fail('obra sin nombre o metros inválidos.');
  }
}
function checkedWorkbook(book, period) {
  if (!book || !['flexible', 'daily'].includes(book.format)) fail('formato del libro no reconocido.');
  if (book.format === 'flexible') {
    if (!Array.isArray(book.weeks) || !book.weeks.length || book.weeks.length > 1000) fail('faltan semanas.');
    for (const week of book.weeks) {
      if (!week || !Number.isInteger(week.month) || week.month < 1 || week.month > 12 || !Number.isInteger(week.yearOffset) || week.yearOffset < 0 || week.yearOffset > 10 || !Number.isInteger(week.startDay) || !Number.isInteger(week.endDay) || week.startDay < 1 || week.startDay > 31 || week.endDay < 1 || week.endDay > 31) fail('periodo semanal inválido.');
      advances(week.advances);
    }
  } else {
    advances(book.days);
    for (const day of book.days) if (!date(day.date) || (day.week !== undefined && !date(day.week))) fail('fecha diaria inválida.');
  }
  const filename = 'plan_mensual_' + period + '.xlsx';
  const normalized = { ...book, filename };
  const months = workbookMonths(normalized, filename);
  if (!months.some(month => month.period === period)) fail('el libro no contiene avances positivos para ' + period + '. Revisa el mes y el año seleccionados.');
  return normalized;
}
export function createMonthlyPlanDocument(workbook, period) {
  if (!validPeriod(period)) fail('indica un periodo AAAA-MM entre 1900 y 2199.');
  return { format: 'MineCAD.MonthlyPlan', version: 1, period, source: { filename: String(workbook.filename || '') }, workbook: checkedWorkbook(workbook, period) };
}
export function readMonthlyPlanDocument(data, filename) {
  if (!data || data.format !== 'MineCAD.MonthlyPlan' || data.version !== 1 || !validPeriod(data.period)) fail('se esperaba un MCD de plan mensual MineCAD.MonthlyPlan v1.');
  if (planFilePeriod(filename) !== data.period) fail('el periodo del nombre del archivo no coincide con su contenido (' + data.period + ').');
  return checkedWorkbook(data.workbook, data.period);
}
export function monthlyPlanSummary(data) {
  const book = readMonthlyPlanDocument(data, 'plan_mensual_' + data.period + '.mcd');
  return workbookMonths(book, book.filename).map(month => ({ period: month.period, metres: month.days.filter(day => (day.month || day.date.slice(0, 7)) === month.period).reduce((sum, day) => sum + day.metres, 0), weeks: month.periods }));
}
