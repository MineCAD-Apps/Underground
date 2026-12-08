import { expandFlexiblePlan, buildMonthlyPlan } from './mining-geometry.js';
import { planFilePeriod } from './plan-file.js';

export function workbookMonths(workbook, filename) {
  const base = planFilePeriod(filename);
  const values = workbook.format === 'flexible' ? expandFlexiblePlan(workbook.weeks, Number(base.slice(0, 4))) : { days: workbook.days, periods: [] };
  const months = [...new Set(values.days.filter(d => d.metres > 0).map(d => d.month || d.date.slice(0, 7)))].sort();
  return months.map(period => ({ period, days: values.days, periods: values.periods }));
}
export function monthlyRecord(workbook, filename, month, lines, designFile) {
  const plan = buildMonthlyPlan(month.days, lines, month.period, month.periods);
  plan.calendarNote = workbook.format === 'flexible' ? 'Períodos reales del plan flexible.' : 'Avances de los días del mes seleccionado.';
  return { period: month.period, filename, designFile, plan, enabled: false, labels: false };
}
export function combinedPlan(records) {
  const active = records.filter(r => r.enabled && r.available !== false);
  if (!active.length) return null;
  const months = active.map(r => r.period).sort();
  const segments = active.flatMap(r => r.plan.segments);
  const names = [...new Set(active.flatMap(r => r.plan.works.map(w => w.name)))].sort((a,b) => a.localeCompare(b, 'es', { numeric: true }));
  const works = names.map((name, i) => ({ ...active.flatMap(r => r.plan.works).find(w => w.name === name), number: i + 1 }));
  const legend = [...new Map(active.flatMap(r => r.plan.legend).map(w => [w.week, w])).values()].sort((a,b) => a.week.localeCompare(b.week));
  return { month: months.join('_'), title: active.length === 1 ? active[0].plan.title : 'Planes de producción · ' + months.join(', '),
    segments, works, legend, warnings: active.flatMap(r => r.plan.warnings), elevation: 'floor', labels: false,
    labelPlans: active.filter(r => r.labels).map(r => r.plan), calendarNote: 'Períodos reales de los planes publicados.',
    shown: active.reduce((n,r) => n + r.plan.shown, 0), requested: active.reduce((n,r) => n + r.plan.requested, 0) };
}
