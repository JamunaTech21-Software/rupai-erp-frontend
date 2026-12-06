import { useEffect } from "react";
import { api } from "./api";
import { useApi } from "./useApi";
import { taka } from "./money";

// Each answer carries the filters it was asked with, so a list is only trusted once it matches the current ones.
const keyed = (key, request) => request.then((list) => ({ key, list }));
const has = (list, value) => (list ?? []).some((item) => String(item.value) === String(value));

/**
 * RP1-300 heads: the common list for the department (only the planned ones once the annual budget is known).
 * RP1-284 Budget Entry lists: once the annual budget is known, the Department, Budget Category and Budget Head lists
 * show only what it planned. Without a budget the full lists are used (the `fallback*` lists).
 * `plannedOnly` (Budget Entry): no annual budget, no heads; the list shows only once the planned heads have come back.
 * The fields that stop fitting (Estate / Year / Department changed) are cleared through the `on*` callbacks.
 */
export function usePlannedBudgetLists({ budget, department, category, head, exclude, fallbackDepartments, fallbackCategories, active = true, keepCategory = false, pickFirstCategory = false, plannedOnly = false, onDepartment, onCategory, onHead }) {
  const departmentKey = budget ? `${budget}|${exclude ?? ""}` : "";
  // Categories follow the annual budget alone until a department is picked, then that department.
  const categoryKey = budget ? `${budget}|${department ?? ""}` : "";
  // RP1-300 one common head list (Master Data → Budget Head); with the annual budget, only what it planned.
  const headKey = `${budget ?? ""}|${department ?? ""}|${category ?? ""}`;

  const departments = useApi(
    () => (departmentKey ? keyed(departmentKey, api.get("/options/budget-departments", { budget, ...(exclude ? { exclude } : {}) })) : Promise.resolve(null)),
    [departmentKey],
  );
  const categories = useApi(() => (categoryKey ? keyed(categoryKey, api.get("/options/budget-categories", { budget, ...(department ? { department } : {}) })) : Promise.resolve(null)), [categoryKey]);
  const heads = useApi(
    () =>
      plannedOnly && !budget
        ? Promise.resolve({ key: headKey, list: [] })
        : keyed(headKey, api.get("/options/budget-heads", { category, ...(budget ? { budget } : {}), ...(department ? { department } : {}) })),
    [headKey],
  );

  const departmentsReady = Boolean(departmentKey) && !departments.loading && departments.data?.key === departmentKey;
  const categoriesReady = Boolean(categoryKey) && !categories.loading && categories.data?.key === categoryKey;
  const headsReady = !heads.loading && heads.data?.key === headKey;

  // A department the annual budget did not plan is cleared.
  useEffect(() => {
    if (!active || !departmentsReady || !department) return;
    if (!has(departments.data.list, department)) onDepartment?.("");
  }, [active, departmentsReady, departments.data, department]); // eslint-disable-line react-hooks/exhaustive-deps

  // The only planned category is picked; a category that is not planned is cleared.
  useEffect(() => {
    if (!active || keepCategory || !categoriesReady) return;
    const list = categories.data.list;
    // pickFirstCategory (a read-only Budget Category): a category that is not planned becomes the first planned one.
    const only = list.length === 1 && list[0].default ? list[0].value : pickFirstCategory && list.length && !has(list, category) ? list[0].value : null;
    if (only && only !== category) onCategory?.(only);
    else if (!only && category && !has(list, category)) onCategory?.("");
  }, [active, keepCategory, pickFirstCategory, categoriesReady, categories.data, category]); // eslint-disable-line react-hooks/exhaustive-deps

  // A head that is not in the list any more is cleared.
  useEffect(() => {
    if (!active || !headsReady || !head) return;
    if (!has(heads.data.list, head)) onHead?.();
  }, [active, headsReady, heads.data, head]); // eslint-disable-line react-hooks/exhaustive-deps

  // Until the planned list for the current filters arrives, the full list stays (no empty flash).
  const plannedDepartments = departments.data?.key === departmentKey ? departments.data.list.map((item) => ({ ...item, label: `${item.label} — ${taka(item.remaining)} left` })) : null;
  const plannedCategories = categories.data?.key === categoryKey ? categories.data.list : null;
  return {
    departments: (departmentKey && plannedDepartments) || fallbackDepartments || [],
    categories: (categoryKey && plannedCategories) || fallbackCategories || [],
    heads: plannedOnly ? (headsReady ? heads.data.list : []) : (heads.data?.list ?? []),
    headsLoading: heads.loading,
  };
}
