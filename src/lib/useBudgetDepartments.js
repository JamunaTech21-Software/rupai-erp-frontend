import { api } from "./api";
import { useApi } from "./useApi";

// RP1-306: the department dropdown of a budget form lists the Active departments of Master Data → Department.
// A saved record whose department is Inactive now keeps it in the list (labelled from `all`, e.g. filter-options).
export function useBudgetDepartments(current, all) {
  const active = useApi(() => api.get("/options/budget-departments"), []);
  const list = active.data ?? [];
  if (!current || list.some((item) => item.value === current)) return list;
  const label = (all ?? []).find((item) => item.value === current)?.label ?? current;
  return [...list, { value: current, label: `${label} (Inactive)` }];
}
