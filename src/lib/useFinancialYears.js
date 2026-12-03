import { useMemo } from "react";
import { api } from "./api";
import { useApi } from "./useApi";

/**
 * RP1-289 the Financial Year dropdowns of the budget pages, from Master Data → Financial Year
 * (`/options/financial-years`, latest first; value = code, label = name).
 *
 * `data` has the same shape the pages used before:
 *  - financialYears: every year (filters and reports);
 *  - openFinancialYears: the Open years (forms);
 *  - defaultFinancialYear: the current year's code (pre-selected).
 * `formYears(saved)` = the Open years, plus the saved record's year when it is Closed (so it still shows).
 */
export function useFinancialYears() {
  const years = useApi(() => api.get("/options/financial-years"), []);
  const data = useMemo(() => {
    if (!years.data) return null;
    const financialYears = years.data;
    return {
      financialYears,
      openFinancialYears: financialYears.filter((year) => year.status === "OPEN"),
      defaultFinancialYear: financialYears.find((year) => year.isCurrent)?.value ?? "",
    };
  }, [years.data]);
  const formYears = (saved) => {
    const open = data?.openFinancialYears ?? [];
    if (!saved || open.some((year) => year.value === saved)) return open;
    return [...open, ...(data?.financialYears ?? []).filter((year) => year.value === saved)];
  };
  return { ...years, data, formYears };
}
