import { methodPercents, round2 } from "./budgetMath";

/**
 * What the Approved annual budget planned for a head (in a department): `{ annualAmount, allocationMethod, monthPercents }`,
 * each only when known. `annualLines` are the annual budget's lines, `option` the picked head from
 * `/options/budget-heads?budget=` (its `plannedAmount`). Several planned lines: their amounts add up; one method stays,
 * mixed methods become Manual with the % weighted by amount. Used by Budget Entry and Add Department Budget.
 */
export function plannedLine({ head, department, option, annualLines, seasonal }) {
  if (!head) return {};
  const plan = (annualLines ?? []).filter((item) => item.head === head && (!department || item.department === department));
  const total = round2(plan.reduce((sum, item) => sum + (Number(item.annualAmount) || 0), 0));
  const amount = Number(option?.plannedAmount) > 0 ? Number(option.plannedAmount) : total;
  const out = amount > 0 ? { annualAmount: String(amount) } : {};
  if (!plan.length) return out;
  const percentsOf = (item) => (item.monthPercents?.length === 12 ? item.monthPercents.map(Number) : methodPercents(item.allocationMethod, seasonal));
  if (plan.length === 1 || total <= 0) return { ...out, allocationMethod: plan[0].allocationMethod, monthPercents: percentsOf(plan[0]) };
  const weighted = Array.from({ length: 12 }, (_, month) => round2(plan.reduce((sum, item) => sum + (Number(item.annualAmount) || 0) * percentsOf(item)[month], 0) / total));
  weighted[11] = round2(100 - weighted.slice(0, 11).reduce((sum, percent) => sum + percent, 0));
  const sameMethod = new Set(plan.map((item) => item.allocationMethod)).size === 1;
  const sameSplit = plan.every((item) => percentsOf(item).every((percent, month) => percent === percentsOf(plan[0])[month]));
  return { ...out, allocationMethod: sameMethod && sameSplit ? plan[0].allocationMethod : "MANUAL", monthPercents: weighted };
}
