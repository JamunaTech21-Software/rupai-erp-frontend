import { api } from "./api";
import { useApi } from "./useApi";

// The estate and financial year of every annual budget (all pages of `/budgets`), so the Estate and Financial Year
// dropdowns can list only what has a budget. `status` narrows it (e.g. "APPROVED"); `deps` read it again.
export function useBudgetPairs({ status, deps = [] } = {}) {
  const answer = useApi(async () => {
    const pairs = [];
    for (let page = 1; ; page += 1) {
      const result = await api.get("/budgets", { page, perPage: 100, ...(status ? { status } : {}) });
      pairs.push(...(result?.data ?? []).map((row) => ({ estate: row.estate, financialYear: row.financialYear })));
      if (page >= (result?.meta?.totalPages ?? 1)) break;
    }
    return pairs;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, ...deps]);
  const pairs = answer.data ?? [];
  return {
    ...answer,
    // The estates with a budget, plus the chosen one so it never disappears.
    estates: (list, chosen) => (list ?? []).filter((item) => item.value === chosen || pairs.some((pair) => pair.estate === item.value)),
    // The years with a budget (in `estate` when given), plus the chosen one.
    years: (list, estate, chosen) =>
      (list ?? []).filter((item) => item.value === chosen || pairs.some((pair) => pair.financialYear === item.value && (!estate || pair.estate === estate))),
  };
}
