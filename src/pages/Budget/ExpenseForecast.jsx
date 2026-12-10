import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Cell, CartesianGrid, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, Building2, Calculator, CheckCircle2, CircleCheck, ClipboardList, Coins, Download, Handshake, Info, Layers, LineChart as LineIcon, List, RefreshCw, Search, Target, TrendingUp, Wallet, Lightbulb } from "lucide-react";
import Select from "../../components/common/Select";
import ErrorState from "../../components/common/ErrorState";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { useFinancialYears } from "../../lib/useFinancialYears";
import { useBudgetPairs } from "../../lib/useBudgetPairs";
import { takaDigits, takaShort } from "../../lib/money";
import budgetDashboardData from "../../data/Budget/budgetDashboardData";

// Expense Forecast (RP1-277, design 5). Every number comes from GET /budget/expense-forecast (RP1-276).
const filterBox = "h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm outline-none focus:border-emerald-600";
const COLORS = { actual: "#16a34a", forecast: "#2563eb", budget: "#f59e0b", commitment: "#a855f7" };
const LEVEL_PILL = { OK: "bg-emerald-100 text-emerald-800", WARNING: "bg-amber-100 text-amber-800", CRITICAL: "bg-orange-200 text-orange-800", OVER_BUDGET: "bg-red-100 text-red-700", NO_BUDGET: "bg-slate-100 text-slate-600" };

const short = (value) => (value === null || value === undefined ? "-" : takaShort(value).replace("৳", "").trim());
const pct = (value) => `${Number(value ?? 0).toFixed(1)}%`;
// "Dec – Dec" (one month left) reads as "Dec".
const period = (text) => (text ?? "").replace(/^(\S+) – \1$/, "$1");

const Panel = ({ icon: Icon, title, action, children, className = "", bodyClass = "p-4" }) => (
  <section className={`flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>
    <div className='flex flex-wrap items-center justify-between gap-2 rounded-t-xl bg-emerald-50/70 px-4 py-2.5'>
      <h3 className='flex items-center gap-2 text-base font-bold text-slate-900'>
        <Icon className='h-5 w-5 shrink-0 text-emerald-700' />
        {title}
      </h3>
      {action}
    </div>
    <div className={`flex-1 ${bodyClass}`}>{children}</div>
  </section>
);

const ExpenseForecast = () => {
  const [draft, setDraft] = useState({ estate: "", financialYear: "", department: "", category: "ALL", method: "" });
  const [applied, setApplied] = useState(null);
  const [view, setView] = useState("DEPARTMENT"); // View Details = HEAD
  const [exporting, setExporting] = useState(false);

  const estates = useApi(() => api.get("/options/estates"), []);
  // RP1-292 the estate's own years; a year the estate does not have is cleared.
  const years = useFinancialYears(draft.estate, { requireEstate: true, year: draft.financialYear, setYear: (value) => setDraft((current) => ({ ...current, financialYear: value })), mode: "filter" });
  // Only the estates and years with an Approved annual budget (the report compares one).
  const approved = useBudgetPairs({ status: "APPROVED" });
  const estateList = approved.estates(estates.data);
  const yearList = draft.estate ? approved.years(years.data?.financialYears, draft.estate) : [];
  const departments = useApi(() => api.get("/options/budget-departments"), []);
  // The forecast methods, so one can be picked before the first report.
  const choices = useApi(() => api.get("/budget-settings/filter-options"), []);

  // The page starts on "Select Estate" and "Select Financial Year"; the report loads on Apply. A year the newly
  // picked estate has no approved budget for is cleared.
  useEffect(() => {
    if (!approved.data || !years.data || !draft.financialYear) return;
    if (!yearList.some((item) => item.value === draft.financialYear)) setDraft((current) => ({ ...current, financialYear: "" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [approved.data, years.data, draft.estate, draft.financialYear]);
  const listError = estates.error ?? approved.error ?? years.error;
  const reloadLists = () => [estates, approved, years].forEach((item) => item.error && item.reload());
  const estateHint = estates.loading || approved.loading ? "Loading..." : estateList.length ? "Select Estate" : "No approved budget";
  const yearHint = !draft.estate || yearList.length ? "Select Financial Year" : years.loading || approved.loading ? "Loading..." : "No approved budget";

  const query = applied
    ? {
        estate: applied.estate,
        financialYear: applied.financialYear,
        department: applied.department,
        category: applied.category,
        ...(applied.method ? { method: applied.method } : {}),
        view,
      }
    : null;
  const report = useApi(() => (query ? api.get("/budget/expense-forecast", query) : Promise.resolve(null)), [JSON.stringify(query)]);
  const data = report.data;
  const filters = data?.filters;

  // The method box shows the one the server used when left on the Settings default.
  useEffect(() => {
    if (filters?.method && !draft.method && !applied?.method) setDraft((current) => ({ ...current, method: filters.method }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters?.method]);

  const set = (key) => (event) => setDraft((current) => ({ ...current, [key]: event.target.value }));

  const recalculate = async () => {
    if (JSON.stringify(draft) !== JSON.stringify(applied)) return setApplied(draft);
    // reload() answers the data, or nothing when the call failed (the error then shows on the page).
    if (await report.reload()) toast.success("Forecast recalculated.");
  };

  const exportExcel = async () => {
    if (!query) return;
    setExporting(true);
    try {
      const blob = await api.download("/budget/expense-forecast/export", { ...query, format: "xlsx" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `expense-forecast-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(link.href);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setExporting(false);
    }
  };

  const fields = report.error?.fields ?? {};
  const cards = data?.cards;
  const over = cards?.varianceDirection === "OVER";
  const actualPeriod = period(filters?.actualPeriod ?? cards?.actualPeriod);
  const forecastPeriod = period(filters?.forecastPeriod);
  const big = Number(cards?.approvedBudget) >= 1e7;
  const unit = big ? { label: "Cr", size: 1e7 } : { label: "Lakh", size: 1e5 };
  const toUnit = (value) => (value === null || value === undefined ? null : +(Number(value) / unit.size).toFixed(2));
  const trend = (data?.trend ?? []).map((month) => ({ label: month.forecastMonth ? `${month.label} (F)` : month.label, budget: toUnit(month.budget), actual: toUnit(month.actual), forecast: toUnit(month.forecast) }));
  const breakdown = data?.breakdown;
  const donut = breakdown
    ? [
        { key: "actual", label: "Actual (YTD)", amount: breakdown.actual?.amount, percent: breakdown.actual?.percent, color: COLORS.actual },
        { key: "projected", label: "Remaining Forecast", amount: breakdown.projected?.amount, percent: breakdown.projected?.percent, color: COLORS.forecast },
        { key: "commitment", label: "Commitment", amount: breakdown.commitment?.amount, percent: breakdown.commitment?.percent, color: COLORS.commitment },
      ]
    : [];
  const donutSlices = donut.filter((item) => Number(item.amount) > 0);
  const rows = data?.table?.rows ?? [];
  const total = data?.table?.total;
  const byHead = view === "HEAD";

  const cardList = [
    { label: "Approved Budget", value: takaShort(cards?.approvedBudget), icon: Coins, tone: "border-blue-100 bg-blue-50", iconTone: "bg-blue-100 text-blue-600", text: "text-blue-800" },
    { label: "Actual (YTD)", note: actualPeriod ? `(${actualPeriod})` : null, value: takaShort(cards?.actual), pill: `${pct(cards?.actualPercent)} of Budget`, icon: Wallet, tone: "border-emerald-100 bg-emerald-50", iconTone: "bg-emerald-100 text-emerald-700", text: "text-emerald-800", pillTone: "bg-emerald-100 text-emerald-800" },
    { label: "Commitment", value: takaShort(cards?.commitment), pill: `${pct(cards?.commitmentPercent)} of Budget`, icon: Handshake, tone: "border-violet-100 bg-violet-50", iconTone: "bg-violet-100 text-violet-600", text: "text-violet-800", pillTone: "bg-violet-100 text-violet-800" },
    { label: "Forecasted Expense", sub: "(Year-end)", value: takaShort(cards?.forecast), pill: `${pct(cards?.forecastPercent)} of Budget`, icon: Target, tone: "border-amber-100 bg-amber-50", iconTone: "bg-amber-100 text-amber-600", text: "text-orange-600", pillTone: "bg-amber-100 text-amber-800" },
    {
      label: "Variance",
      sub: "(Budget – Forecast)",
      value: takaShort(Math.abs(Number(cards?.variance ?? 0))),
      pill: cards?.varianceLabel,
      icon: Calculator,
      tone: over ? "border-red-100 bg-red-50" : "border-sky-100 bg-sky-50",
      iconTone: over ? "bg-red-100 text-red-600" : "bg-sky-100 text-sky-600",
      text: over ? "text-red-700" : "text-blue-800",
      pillTone: over ? "bg-red-100 text-red-700" : "bg-sky-100 text-sky-800",
    },
  ];

  return (
    <div className='w-full space-y-4'>
      {/* HEADER */}

      <div className='flex min-w-0 items-start gap-3 rounded-xl border border-blue-100 bg-blue-50/60 p-4'>
        <span className='flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white text-blue-600 shadow-sm'>
          <TrendingUp className='h-6 w-6' />
        </span>
        <div className='min-w-0'>
          <h1 className='text-xl font-bold text-blue-900'>Expense Forecast</h1>
          <p className='text-sm text-blue-800'>Forecast year-end expenses based on actual spending, commitments and trend analysis.</p>
        </div>
      </div>

      {/* FILTERS */}

      <div className='grid grid-cols-1 items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-[1fr_1fr_1fr_1fr_1.2fr_auto]'>
        {[
          ["Estate", "estate", estateList, estateHint, true],
          ["Financial Year", "financialYear", yearList, yearHint, true],
          ["Department", "department", departments.data, "All Departments"],
          ["Budget Category", "category", budgetDashboardData.categories, null],
          ["Forecast Method", "method", data?.methods ?? choices.data?.forecastMethods, draft.method ? null : "Default (Budget Settings)"],
        ].map(([label, key, items, emptyLabel, required]) => (
          <label key={key} className='block min-w-0'>
            <span className='mb-1 block text-xs font-semibold text-slate-700'>
              {label} {required && <span className='text-red-500'>*</span>}
            </span>
            <Select value={draft[key]} onChange={set(key)} className={`${filterBox} ${fields[key] ? "border-red-500" : ""}`}>
              {emptyLabel && <option value=''>{emptyLabel}</option>}
              {(items ?? []).map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
            {fields[key] && <span className='mt-1 block text-xs text-red-500'>{fields[key]}</span>}
          </label>
        ))}
        <button type='button' onClick={() => setApplied(draft)} disabled={!draft.estate || !draft.financialYear} className='flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md bg-emerald-700 px-6 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60 lg:col-span-1'>
          <Search className='h-4 w-4' />
          Apply
        </button>
      </div>

      {listError && !applied ? (
        <ErrorState message={listError.message} onRetry={reloadLists} />
      ) : !applied ? (
        <div className='rounded-xl border border-slate-200 bg-white p-10 text-center shadow-sm'>
          <p className='text-base font-semibold text-slate-800'>Select an estate and a financial year, then press Apply.</p>
          <p className='mt-1 text-sm text-slate-600'>Only estates and years with an approved budget are listed.</p>
        </div>
      ) : report.error && !Object.keys(fields).length ? (
        <ErrorState message={report.error.message} onRetry={report.reload} />
      ) : data && !data.budget ? (
        <div className='rounded-xl border border-slate-200 bg-white p-10 text-center shadow-sm'>
          <p className='text-base font-semibold text-slate-800'>No approved budget for this estate and year.</p>
          {data.notApproved && (
            <p className='mt-1 text-sm text-slate-600'>
              {data.notApproved.budgetCode} is {data.notApproved.statusLabel ?? data.notApproved.status}: it shows here once it is approved.
            </p>
          )}
        </div>
      ) : (
        <div className={`space-y-4 ${report.loading ? "opacity-60" : ""}`}>
          {/* CARDS */}

          <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5'>
            {cardList.map((card) => (
              <div key={card.label} className={`flex min-w-0 items-center gap-3 rounded-xl border p-4 ${card.tone}`}>
                <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${card.iconTone}`}>
                  <card.icon className='h-6 w-6' />
                </span>
                <div className='min-w-0'>
                  <p className='text-sm font-semibold leading-tight text-slate-800'>{card.label}</p>
                  {card.sub && <p className='text-xs text-slate-600'>{card.sub}</p>}
                  <p className={`break-words text-2xl font-bold leading-tight ${card.text}`}>{cards ? card.value : "…"}</p>
                  {card.note && <p className='text-xs text-slate-600'>{card.note}</p>}
                  {card.pill && cards && <span className={`mt-1 inline-block rounded-md px-2.5 py-0.5 text-xs font-semibold ${card.pillTone}`}>{card.pill}</span>}
                </div>
              </div>
            ))}
          </div>

          {/* ROW: Trend | Breakdown | Summary */}

          <div className='grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-[1.3fr_1fr_1fr]'>
            <Panel icon={LineIcon} title='Expense Forecast Trend (Cumulative)' bodyClass='p-3'>
              <div className='relative h-64'>
                <ResponsiveContainer width='100%' height='100%'>
                  <LineChart data={trend} margin={{ top: 8, right: 24, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray='3 3' vertical={false} stroke='#e2e8f0' />
                    <XAxis dataKey='label' tick={{ fontSize: 10 }} interval={0} />
                    <YAxis tick={{ fontSize: 10 }} label={{ value: `Amount (${unit.label})`, angle: -90, position: "insideLeft", offset: 10, style: { fontSize: 10, textAnchor: "middle" } }} />
                    <Tooltip formatter={(value) => (value === null ? "-" : `৳${value} ${unit.label}`)} />
                    <Legend iconType='plainline' wrapperStyle={{ fontSize: 11 }} />
                    <Line type='monotone' dataKey='actual' name='Actual (Cumulative)' stroke={COLORS.actual} strokeWidth={2.5} dot={{ r: 3, fill: COLORS.actual }} connectNulls={false} />
                    <Line type='monotone' dataKey='forecast' name='Forecast (Cumulative)' stroke={COLORS.forecast} strokeWidth={2} strokeDasharray='5 4' dot={{ r: 3, fill: "#fff", stroke: COLORS.forecast }} connectNulls={false} />
                    <Line type='monotone' dataKey='budget' name='Budget (Cumulative)' stroke={COLORS.budget} strokeWidth={2} strokeDasharray='5 4' dot={{ r: 3, fill: "#fff", stroke: COLORS.budget }} />
                  </LineChart>
                </ResponsiveContainer>
                {cards && (
                  <div className='pointer-events-none absolute bottom-16 right-4 rounded-md border border-emerald-300 bg-white/95 px-3 py-1.5 text-center text-xs font-semibold text-slate-800 shadow-sm'>
                    Forecast: {takaShort(cards.forecast)}
                    <br />({pct(cards.forecastPercent)} of Budget)
                  </div>
                )}
              </div>
            </Panel>

            <Panel icon={CircleCheck} title='Forecast Breakdown' bodyClass='flex items-center p-4'>
              <div className='grid w-full grid-cols-1 items-center gap-4 sm:grid-cols-[11rem_1fr]'>
                <div className='relative mx-auto h-44 w-44'>
                  <ResponsiveContainer width='100%' height='100%'>
                    <PieChart>
                      <Pie data={donutSlices.length ? donutSlices : [{ key: "empty", amount: 1 }]} dataKey='amount' nameKey='label' innerRadius='74%' outerRadius='95%' startAngle={90} endAngle={-270} stroke={donutSlices.length > 1 ? "#fff" : "none"} isAnimationActive={false}>
                        {(donutSlices.length ? donutSlices : [{ key: "empty", color: "#e2e8f0" }]).map((item) => (
                          <Cell key={item.key} fill={item.color} />
                        ))}
                      </Pie>
                      {donutSlices.length > 0 && <Tooltip formatter={(value) => takaShort(value)} />}
                    </PieChart>
                  </ResponsiveContainer>
                  <div className='pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center'>
                    <span className='whitespace-nowrap text-sm font-bold text-slate-900'>{takaShort(breakdown?.forecast)}</span>
                    <span className='text-xs leading-tight text-slate-600'>Forecasted</span>
                    <span className='text-xs leading-tight text-slate-600'>Expense</span>
                  </div>
                </div>
                <ul className='min-w-0 space-y-3 text-sm'>
                  {donut.map((item) => (
                    <li key={item.key} className='flex items-start gap-2'>
                      <span className='mt-1 h-3 w-3 shrink-0 rounded-sm' style={{ backgroundColor: item.color }} />
                      <span className='min-w-0'>
                        <span className='block font-semibold text-slate-800'>{item.label}</span>
                        <span className='block text-slate-600'>
                          {takaShort(item.amount)} ({pct(item.percent)})
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </Panel>

            <Panel icon={ClipboardList} title='Forecast Summary' bodyClass='p-3' className='lg:col-span-2 2xl:col-span-1'>
              <table data-all-rows className='w-full text-sm [&_td]:static!'>
                <thead>
                  <tr className='bg-slate-50 text-xs text-slate-800'>
                    <th className='px-2 py-2 text-left! font-bold'>Particulars</th>
                    <th className='px-2 py-2 text-right! font-bold'>Amount (৳)</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.summary ?? []).map((row) => {
                    const strong = row.key === "FORECAST";
                    const rowOver = row.direction === "OVER";
                    return (
                      <tr key={row.key} className={strong ? "[&_td]:bg-emerald-100! font-bold text-slate-900" : ""}>
                        <td className='px-2 py-1.5 text-left!'>{period(row.label)}</td>
                        <td className={`whitespace-nowrap px-2 py-1.5 text-right! ${row.key === "VARIANCE" && Number(row.amount) < 0 ? "text-red-600" : ""}`}>
                          {row.key === "VARIANCE_PERCENT" ? (
                            <span className={`inline-block rounded-md px-3 py-0.5 font-bold ${rowOver ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-800"}`}>
                              {pct(row.percent)} ({rowOver ? "Over" : "Under"})
                            </span>
                          ) : (
                            takaDigits(row.amount)
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Panel>
          </div>

          {/* ROW: Table | Insights */}

          <div className='grid grid-cols-1 gap-4 2xl:grid-cols-[1fr_26rem]'>
            <Panel
              icon={byHead ? Layers : Building2}
              title={byHead ? "Budget Head-wise Expense Forecast" : "Department-wise Expense Forecast"}
              bodyClass='p-3'
              action={
                byHead && (
                  <button type='button' onClick={() => setView("DEPARTMENT")} className='flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50'>
                    <Building2 className='h-4 w-4' />
                    By Department
                  </button>
                )
              }
            >
              <div className='overflow-x-auto'>
                <table className={`w-full text-sm [&_td]:static! [&_th]:static! [&_tfoot_td]:bg-emerald-100! ${byHead ? "min-w-[1080px]" : "min-w-[960px]"}`}>
                  <thead>
                    <tr className='bg-slate-50 text-xs text-slate-800'>
                      <th className='w-8 px-2 py-2 font-bold'>#</th>
                      <th className='px-2 py-2 text-left! font-bold'>{byHead ? "Budget Head" : "Department"}</th>
                      {byHead && <th className='px-2 py-2 text-left! font-bold'>Department</th>}
                      <th className='px-2 py-2 text-right! font-bold'>Budget (৳)</th>
                      <th className='px-2 py-2 text-right! font-bold'>
                        Actual
                        <br />
                        {actualPeriod ? `(${actualPeriod}) ` : ""}(৳)
                      </th>
                      <th className='px-2 py-2 text-right! font-bold'>
                        Commitment
                        <br />
                        (৳)
                      </th>
                      <th className='px-2 py-2 text-right! font-bold'>
                        Forecast
                        <br />
                        {forecastPeriod ? `(${forecastPeriod}) ` : ""}(৳)
                      </th>
                      <th className='px-2 py-2 text-right! font-bold'>
                        Forecasted
                        <br />
                        Expense (৳)
                      </th>
                      <th className='px-2 py-2 font-bold'>
                        Utilization
                        <br />% (Forecast)
                      </th>
                      <th className='px-2 py-2 text-right! font-bold'>Variance (৳)</th>
                    </tr>
                  </thead>
                  <tbody className='divide-y divide-slate-100'>
                    {rows.length === 0 ? (
                      <tr>
                        <td colSpan={byHead ? 10 : 9} className='px-2 py-6 text-slate-500'>
                          Nothing to show for these filters.
                        </td>
                      </tr>
                    ) : (
                      rows.map((row) => (
                        <tr key={row.key ?? row.sl}>
                          <td className='px-2 py-2.5'>{row.sl}</td>
                          <td className='px-2 py-2.5 text-left! lg:whitespace-nowrap'>{row.label}</td>
                          {byHead && <td className='px-2 py-2.5 text-left! lg:whitespace-nowrap'>{row.departmentLabel}</td>}
                          <td className='whitespace-nowrap px-2 py-2.5 text-right!'>{short(row.budget)}</td>
                          <td className='whitespace-nowrap px-2 py-2.5 text-right!'>{short(row.actual)}</td>
                          <td className='whitespace-nowrap px-2 py-2.5 text-right!'>{short(row.commitment)}</td>
                          <td className='whitespace-nowrap px-2 py-2.5 text-right!'>{short(row.projected)}</td>
                          <td className='whitespace-nowrap px-2 py-2.5 text-right!'>{short(row.forecast)}</td>
                          <td className='px-2 py-2.5'>
                            <span className={`inline-block rounded px-2.5 py-0.5 font-bold ${LEVEL_PILL[row.level] ?? LEVEL_PILL.OK}`}>{pct(row.utilization)}</span>
                          </td>
                          <td className={`whitespace-nowrap px-2 py-2.5 text-right! ${Number(row.variance) < 0 ? "text-red-600" : ""}`}>{short(row.variance)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {total && rows.length > 0 && (
                    <tfoot>
                      <tr className='text-base font-bold text-slate-900'>
                        <td colSpan={byHead ? 3 : 2} className='px-2 py-2.5 text-left!'>
                          {total.label ?? "Total"}
                        </td>
                        <td className='whitespace-nowrap px-2 py-2.5 text-right!'>{short(total.budget)}</td>
                        <td className='whitespace-nowrap px-2 py-2.5 text-right!'>{short(total.actual)}</td>
                        <td className='whitespace-nowrap px-2 py-2.5 text-right!'>{short(total.commitment)}</td>
                        <td className='whitespace-nowrap px-2 py-2.5 text-right!'>{short(total.projected)}</td>
                        <td className='whitespace-nowrap px-2 py-2.5 text-right!'>{short(total.forecast)}</td>
                        <td className='px-2 py-2.5'>{pct(total.utilization)}</td>
                        <td className={`whitespace-nowrap px-2 py-2.5 text-right! ${Number(total.variance) < 0 ? "text-red-600" : ""}`}>{short(total.variance)}</td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </Panel>

            <Panel icon={Lightbulb} title='Insights & Alerts'>
              {(data?.insights ?? []).length === 0 ? (
                <p className='text-sm text-slate-500'>-</p>
              ) : (
                <ul className='space-y-3 text-sm text-slate-800'>
                  {data.insights.map((item) => (
                    <li key={item.message} className='flex items-start gap-2'>
                      {item.type === "WARNING" ? <AlertTriangle className='mt-0.5 h-5 w-5 shrink-0 text-amber-500' /> : <CheckCircle2 className='mt-0.5 h-5 w-5 shrink-0 text-emerald-600' />}
                      <span>{item.message}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          {/* ROW: Note | Export / View Details / Recalculate */}

          <div className='flex flex-col gap-3 xl:flex-row xl:items-center'>
            {data?.note && (
              <p className='flex min-w-0 flex-1 items-start gap-2 rounded-lg border border-blue-100 bg-blue-50 px-4 py-2.5 text-sm text-slate-700'>
                <Info className='mt-0.5 h-4 w-4 shrink-0 text-blue-600' />
                <span>
                  <span className='font-semibold'>Note:</span> {data.note}
                </span>
              </p>
            )}
            <div className='flex flex-col gap-2 sm:flex-row xl:shrink-0'>
              <button type='button' onClick={exportExcel} disabled={exporting || !data} className='flex h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60'>
                <Download className='h-4 w-4' />
                {exporting ? "Exporting..." : "Export (Excel)"}
              </button>
              <button
                type='button'
                onClick={() => setView(byHead ? "DEPARTMENT" : "HEAD")}
                aria-pressed={byHead}
                className={`flex h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md border px-5 text-sm font-semibold ${byHead ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}
              >
                <List className='h-4 w-4' />
                {byHead ? "Hide Details" : "View Details"}
              </button>
              <button type='button' onClick={recalculate} disabled={report.loading || !applied} className='flex h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60'>
                <RefreshCw className={`h-4 w-4 ${report.loading ? "animate-spin" : ""}`} />
                Recalculate Forecast
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ExpenseForecast;
