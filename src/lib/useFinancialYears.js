import { useEffect, useMemo, useRef } from "react";
import { api } from "./api";
import { useApi } from "./useApi";

const has = (list, value) => (list ?? []).some((year) => year.value === value);

/**
 * RP1-289 / RP1-292 the Financial Year dropdowns of the budget pages, from Master Data → Financial Year
 * (`/options/financial-years`, latest first; value = code, label = name). Each estate has its own years.
 *
 * useFinancialYears(estate, options)
 *  - estate: the picked estate. With one, its own years and current year; without one, every code once (filters
 *    across estates) — or nothing at all with `requireEstate` (forms: the year loads after the estate).
 *  - options.year / options.setYear: the page's year; it then follows the estate:
 *      mode "current" (forms, reports): a newly picked estate pre-selects its current year (the year already
 *        chosen stays on the first load when the estate has it);
 *      mode "filter" (list filters): a year the estate does not have is cleared.
 *  - options.enabled: false while the follow-up must wait (e.g. a saved record is still loading).
 *
 * `data` (null until the years of the current estate are in):
 *  - financialYears: every year; openFinancialYears: the Open years; defaultFinancialYear: the current year's code.
 * `formYears(saved)` = the Open years, plus the saved record's year when it is Closed (so it still shows).
 */
export function useFinancialYears(estate, { requireEstate = false, year, setYear, mode = "current", enabled = true } = {}) {
  const key = estate || "";
  const years = useApi(
    () =>
      requireEstate && !key
        ? Promise.resolve({ key, list: [] })
        : api.get("/options/financial-years", key ? { estate: key } : undefined).then((list) => ({ key, list })),
    [key, requireEstate],
  );
  const ready = !years.loading && years.data?.key === key;
  const data = useMemo(() => {
    if (!ready) return null;
    const financialYears = years.data.list;
    return {
      financialYears,
      openFinancialYears: financialYears.filter((item) => item.status === "OPEN"),
      defaultFinancialYear: financialYears.find((item) => item.isCurrent)?.value ?? "",
    };
  }, [ready, years.data]);

  // The year follows the estate.
  const synced = useRef(null);
  useEffect(() => {
    if (!setYear || !enabled || !data) return;
    if (mode === "filter") {
      if (year && !has(data.financialYears, year)) setYear("");
      return;
    }
    if (synced.current === key) return;
    const first = synced.current === null;
    synced.current = key;
    if (first && year && has(data.financialYears, year)) return;
    if (year !== data.defaultFinancialYear) setYear(data.defaultFinancialYear);
  }, [data, key, enabled]); // eslint-disable-line react-hooks/exhaustive-deps

  const formYears = (saved) => {
    const open = data?.openFinancialYears ?? [];
    if (!saved || has(open, saved)) return open;
    return [...open, ...(data?.financialYears ?? []).filter((item) => item.value === saved)];
  };
  return { ...years, data, formYears };
}
