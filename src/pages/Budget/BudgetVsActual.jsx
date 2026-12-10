import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Bar, Cell, ComposedChart, CartesianGrid, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, Building2, CalendarDays, ChartNoAxesColumn, CheckCircle2, CircleCheck, Coins, Download, Handshake, Info, Layers, Lightbulb, PieChart as PieIcon, Search, Wallet, Calculator, ClipboardCheck } from "lucide-react";
import Select from "../../components/common/Select";
import ErrorState from "../../components/common/ErrorState";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { useFinancialYears } from "../../lib/useFinancialYears";
import { useBudgetPairs } from "../../lib/useBudgetPairs";
import { takaShort } from "../../lib/money";
import budgetDashboardData from "../../data/Budget/budgetDashboardData";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const filterBox = "h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm outline-none focus:border-emerald-600";
const COLORS = { budget: "#2563eb", actual: "#22c55e", utilization: "#f59e0b", commitment: "#a855f7", remaining: "#e2e8f0" };
const CATEGORY_LABEL = { OPEX: "OPEX", CAPEX: "CAPEX", TOTAL: "Total" };

// "3.00 Cr" / "45.00 Lakh" / "12,000" (the table headers carry ৳).
const short = (value) => (value === null || value === undefined ? "-" : takaShort(value).replace("৳", ""));
const pct = (value) => `${Number(value ?? 0).toFixed(1)}%`;

const yearMonths = (first) => {
  if (!/^\d{4}-\d{2}$/.test(first ?? "")) return [];
  const [year, month] = first.split("-").map(Number);
  return Array.from({ length: 12 }, (_, index) => {
    const date = new Date(year, month - 1 + index, 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  });
};
const monthText = (value) => `${MONTHS[Number(value.slice(5)) - 1]} ${value.slice(0, 4)}`;
// Period choices after Year to Date: the whole year, its quarters and its months.
const periodChoices = (months) => {
  if (months.length !== 12) return [];
  const range = (from, to, prefix = "") => ({ value: `${from}|${to}`, label: `${prefix}${from === to ? monthText(from) : `${monthText(from)} – ${monthText(to)}`}` });
  return [range(months[0], months[11], "Full Year: "), ...[0, 3, 6, 9].map((start, index) => range(months[start], months[start + 2], `Q${index + 1}: `)), ...months.map((month) => range(month, month))];
};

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

const BudgetVsActual = () => {
  const [draft, setDraft] = useState({ estate: "", financialYear: "", department: "", category: "ALL", period: "" });
  const [applied, setApplied] = useState(null);
  const [view, setView] = useState("DEPARTMENT");
  const [firstMonth, setFirstMonth] = useState({});
  const [exporting, setExporting] = useState(false);

  const estates = useApi(() => api.get("/options/estates"), []);
  // RP1-292 the estate's own years; a year the estate does not have is cleared.
  const years = useFinancialYears(draft.estate, { requireEstate: true, year: draft.financialYear, setYear: (value) => setDraft((current) => ({ ...current, financialYear: value, period: "" })), mode: "filter" });
  // Only the estates and years with an Approved annual budget (the report compares one).
  const approved = useBudgetPairs({ status: "APPROVED" });
  const estateList = approved.estates(estates.data);
  const yearList = draft.estate ? approved.years(years.data?.financialYears, draft.estate) : [];
  const departments = useApi(() => api.get("/options/budget-departments"), []);

  // The page starts on "Select Estate" and "Select Financial Year"; the report loads on Apply. A year the newly
  // picked estate has no approved budget for is cleared.
  useEffect(() => {
    if (!approved.data || !years.data || !draft.financialYear) return;
    if (!yearList.some((item) => item.value === draft.financialYear)) setDraft((current) => ({ ...current, financialYear: "", period: "" }));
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
        ...(applied.period ? { from: applied.period.split("|")[0], to: applied.period.split("|")[1] } : {}),
        view,
      }
    : null;
  const report = useApi(() => (query ? api.get("/budget/budget-vs-actual", query) : Promise.resolve(null)), [JSON.stringify(query)]);
  const data = report.data;

  // Year to Date starts at the year's first month: learn it for the Period list.
  useEffect(() => {
    const filters = data?.filters;
    if (filters?.from && !applied?.period) setFirstMonth((current) => ({ ...current, [filters.financialYear]: filters.from }));
  }, [data, applied?.period]);
  const periods = periodChoices(yearMonths(firstMonth[draft.financialYear]));
  const ytdLabel = !applied?.period && data?.filters?.periodLabel && applied?.financialYear === draft.financialYear ? `Year to Date (${data.filters.periodLabel})` : "Year to Date";

  const set = (key) => (event) => setDraft((current) => ({ ...current, [key]: event.target.value, ...(key === "financialYear" ? { period: "" } : {}) }));

  const exportAs = async (format) => {
    if (!query) return;
    setExporting(true);
    try {
      const blob = await api.download("/budget/budget-vs-actual/export", { ...query, format });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `budget-vs-actual-${new Date().toISOString().slice(0, 10)}.${format}`;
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
  const ytd = data?.ytd;
  const big = Number(cards?.totalBudget) >= 1e7;
  const unit = big ? { label: "Cr", size: 1e7 } : { label: "Lakh", size: 1e5 };
  const trend = (data?.monthlyTrend ?? []).map((month) => ({ label: month.label, budget: +(Number(month.budget) / unit.size).toFixed(2), actual: +(Number(month.actual) / unit.size).toFixed(2), utilization: Number(month.utilization) || 0 }));
  const donut = ytd
    ? [
        { key: "actual", label: "Actual Expense", amount: ytd.actual?.amount, percent: ytd.actual?.percent, color: COLORS.actual },
        { key: "commitment", label: "Commitment", amount: ytd.commitment?.amount, percent: ytd.commitment?.percent, color: COLORS.commitment },
        { key: "remaining", label: "Remaining", amount: ytd.remaining?.amount, percent: ytd.remaining?.percent, color: COLORS.remaining },
      ]
    : [];
  const donutSlices = donut.filter((item) => Number(item.amount) > 0);
  const rows = data?.table?.rows ?? [];
  const total = data?.table?.total;
  const nameHeader = view === "HEAD" ? "Budget Head" : "Department";

  const cardList = [
    { label: "Total Budget", value: cards?.totalBudget, icon: Coins, tone: "border-blue-100 bg-blue-50", iconTone: "bg-blue-100 text-blue-600", text: "text-blue-800" },
    { label: "Actual Expense", value: cards?.actual, percent: cards?.actualPercent, icon: Wallet, tone: "border-emerald-100 bg-emerald-50", iconTone: "bg-emerald-100 text-emerald-700", text: "text-emerald-800", pill: "bg-emerald-100 text-emerald-800" },
    { label: "Commitment", value: cards?.commitment, percent: cards?.commitmentPercent, icon: Handshake, tone: "border-violet-100 bg-violet-50", iconTone: "bg-violet-100 text-violet-600", text: "text-violet-800", pill: "bg-violet-100 text-violet-800" },
    { label: "Total Utilization", sub: "(Actual + Commitment)", value: cards?.totalUtilization, percent: cards?.totalUtilizationPercent, icon: PieIcon, tone: "border-amber-100 bg-amber-50", iconTone: "bg-amber-100 text-amber-600", text: "text-amber-700", pill: "bg-amber-100 text-amber-800" },
    { label: "Remaining Budget", value: cards?.remaining, percent: cards?.remainingPercent, icon: Calculator, tone: "border-sky-100 bg-sky-50", iconTone: "bg-sky-100 text-sky-600", text: "text-blue-800", pill: "bg-sky-100 text-sky-800" },
  ];

  return (
    <div className='w-full space-y-4'>
      {/* HEADER */}

      <div className='flex min-w-0 items-start gap-3 rounded-xl border border-emerald-100 bg-emerald-50/50 p-4'>
        <span className='flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white text-blue-600 shadow-sm'>
          <ChartNoAxesColumn className='h-6 w-6' />
        </span>
        <div className='min-w-0'>
          <h1 className='text-xl font-bold text-blue-900'>Budget vs Actual</h1>
          <p className='text-sm text-blue-800'>Compare approved budget with actual expense, commitment and remaining budget by department, budget head and period.</p>
        </div>
      </div>

      {/* FILTERS */}

      <div className='grid grid-cols-1 items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-[1fr_1fr_1fr_1fr_1.3fr_auto]'>
        {[
          ["Estate", "estate", estateList, estateHint, true],
          ["Financial Year", "financialYear", yearList, yearHint, true],
          ["Department", "department", departments.data, "All Departments"],
          ["Budget Category", "category", budgetDashboardData.categories, null],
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
        <label className='block min-w-0'>
          <span className='mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700'>
            <CalendarDays className='h-3.5 w-3.5' />
            Period
          </span>
          <Select value={draft.period} onChange={set("period")} className={`${filterBox} ${fields.period ? "border-red-500" : ""}`}>
            <option value=''>{ytdLabel}</option>
            {periods.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </Select>
          {fields.period && <span className='mt-1 block text-xs text-red-500'>{fields.period}</span>}
        </label>
        <button type='button' onClick={() => setApplied(draft)} disabled={!draft.estate || !draft.financialYear} className='flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md bg-emerald-700 px-6 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60 sm:col-span-2 lg:col-span-1'>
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
                  <p className={`break-words text-2xl font-bold leading-tight ${card.text}`}>{cards ? takaShort(card.value) : "…"}</p>
                  {card.pill && cards && <span className={`mt-1 inline-block rounded-md px-2.5 py-0.5 text-xs font-semibold ${card.pill}`}>{pct(card.percent)} of Budget</span>}
                </div>
              </div>
            ))}
          </div>

          {/* ROW: Trend | YTD donut | Summary */}

          <div className='grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-[1.15fr_1fr_1.15fr]'>
            <Panel icon={BarChart3} title='Budget vs Actual Trend (Monthly)' bodyClass='p-3'>
              <div className='h-64'>
                <ResponsiveContainer width='100%' height='100%'>
                  <ComposedChart data={trend} margin={{ top: 4, right: 0, left: -6, bottom: 0 }}>
                    <CartesianGrid strokeDasharray='3 3' vertical={false} stroke='#e2e8f0' />
                    <XAxis dataKey='label' tick={{ fontSize: 10 }} interval={0} />
                    <YAxis yAxisId='amount' tick={{ fontSize: 10 }} label={{ value: `Amount (${unit.label})`, angle: -90, position: "insideLeft", style: { fontSize: 10 } }} />
                    <YAxis yAxisId='percent' orientation='right' tick={{ fontSize: 10 }} tickFormatter={(value) => `${value}%`} />
                    <Tooltip formatter={(value, name) => (name === "Utilization %" ? `${Number(value).toFixed(1)}%` : `৳${value} ${unit.label}`)} />
                    <Legend iconType='square' wrapperStyle={{ fontSize: 11 }} />
                    <Bar yAxisId='amount' dataKey='budget' name='Budget' fill={COLORS.budget} radius={[2, 2, 0, 0]} />
                    <Bar yAxisId='amount' dataKey='actual' name='Actual' fill={COLORS.actual} radius={[2, 2, 0, 0]} />
                    <Line yAxisId='percent' type='monotone' dataKey='utilization' name='Utilization %' stroke={COLORS.utilization} strokeWidth={2} dot={{ r: 3, fill: "#fff", stroke: COLORS.utilization }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel icon={ClipboardCheck} title='Budget Utilization (YTD)' bodyClass='flex items-center p-4'>
              <div className='grid w-full grid-cols-1 items-center gap-4 sm:grid-cols-[11rem_1fr]'>
                <div className='relative mx-auto h-44 w-44'>
                  <ResponsiveContainer width='100%' height='100%'>
                    <PieChart>
                      <Pie data={donutSlices} dataKey='amount' nameKey='label' innerRadius='74%' outerRadius='95%' startAngle={90} endAngle={-270} stroke={donutSlices.length > 1 ? "#fff" : "none"} isAnimationActive={false}>
                        {donutSlices.map((item) => (
                          <Cell key={item.key} fill={item.color} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value) => takaShort(value)} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className='pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center'>
                    <span className='whitespace-nowrap text-sm font-bold text-slate-900'>{takaShort(ytd?.utilized)}</span>
                    <span className='text-xs text-slate-600'>Utilized</span>
                    <span className='text-xs text-slate-600'>({pct(ytd?.utilizedPercent)})</span>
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

            <Panel icon={CircleCheck} title='Summary (OPEX vs CAPEX)' bodyClass='p-3' className='lg:col-span-2 2xl:col-span-1'>
              <div className='overflow-x-auto'>
                <table data-all-rows className='w-full min-w-[480px] text-sm [&_td]:static!'>
                  <thead>
                    <tr className='bg-slate-50 text-xs text-slate-800'>
                      <th className='px-2 py-2 text-left! font-bold'>Category</th>
                      <th className='px-2 py-2 text-right! font-bold'>Budget (৳)</th>
                      <th className='px-2 py-2 text-right! font-bold'>Actual (৳)</th>
                      <th className='px-2 py-2 text-right! font-bold'>Commit. (৳)</th>
                      <th className='px-2 py-2 font-bold'>Utilization</th>
                      <th className='px-2 py-2 text-right! font-bold'>Remaining (৳)</th>
                    </tr>
                  </thead>
                  <tbody className='divide-y divide-slate-100'>
                    {(data?.summary ?? []).map((row) => {
                      const isTotal = row.category === "TOTAL";
                      const cell = `whitespace-nowrap px-2 py-2.5 ${isTotal ? "bg-emerald-100! font-bold text-slate-900" : ""}`;
                      return (
                        <tr key={row.category}>
                          <td className={`${cell} text-left! font-semibold`}>{CATEGORY_LABEL[row.category] ?? row.category}</td>
                          <td className={`${cell} text-right!`}>{takaShort(row.budget)}</td>
                          <td className={`${cell} text-right!`}>{takaShort(row.actual)}</td>
                          <td className={`${cell} text-right!`}>{takaShort(row.commitment)}</td>
                          <td className={cell}>
                            <span className={`rounded px-2 py-0.5 font-semibold ${isTotal ? "" : (budgetDashboardData.levelPill[row.level] ?? budgetDashboardData.levelPill.OK)}`}>{pct(row.utilization)}</span>
                          </td>
                          <td className={`${cell} text-right! ${Number(row.remaining) < 0 ? "text-red-600" : ""}`}>{takaShort(row.remaining)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>

          {/* ROW: Table | Department Utilization + Insights */}

          <div className='grid grid-cols-1 gap-4 2xl:grid-cols-[1fr_26rem]'>
            <Panel
              icon={Building2}
              title={`Budget vs Actual by ${nameHeader}`}
              bodyClass='p-3'
              action={
                <div className='flex flex-wrap items-center gap-2'>
                  <span className='text-sm font-semibold text-slate-700'>View By:</span>
                  <div className='flex overflow-hidden rounded-md border border-slate-300'>
                    {[
                      ["DEPARTMENT", "Department", Building2],
                      ["HEAD", "Budget Head", Layers],
                    ].map(([value, label, Icon]) => (
                      <button
                        key={value}
                        type='button'
                        onClick={() => setView(value)}
                        aria-pressed={view === value}
                        className={`flex h-9 cursor-pointer items-center gap-1.5 px-3 text-sm font-semibold ${view === value ? "bg-emerald-700 text-white" : "bg-white text-slate-700 hover:bg-slate-50"}`}
                      >
                        <Icon className='h-4 w-4' />
                        {label}
                      </button>
                    ))}
                  </div>
                  <button type='button' onClick={() => exportAs("xlsx")} disabled={exporting || !data} className='flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60'>
                    <Download className='h-4 w-4' />
                    {exporting ? "Exporting..." : "Export"}
                  </button>
                  <button type='button' title='Export as CSV' onClick={() => exportAs("csv")} disabled={exporting || !data} className='h-9 cursor-pointer rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60'>
                    CSV
                  </button>
                </div>
              }
            >
              <div className='overflow-x-auto'>
                <table className='w-full min-w-[900px] text-sm [&_td]:static! [&_th]:static! [&_tfoot_td]:bg-emerald-100!'>
                  <thead>
                    <tr className='bg-slate-50 text-xs text-slate-800 [&_th]:bg-slate-50!'>
                      <th rowSpan={2} className='w-8 px-2 py-2 font-bold'>
                        #
                      </th>
                      <th rowSpan={2} className='px-2 py-2 text-left! font-bold'>
                        {nameHeader}
                      </th>
                      <th colSpan={3} className='border-b border-slate-200 px-2 py-1.5 font-bold'>
                        Budget (৳)
                      </th>
                      <th rowSpan={2} className='px-2 py-2 font-bold'>
                        Actual Expense (৳)
                      </th>
                      <th rowSpan={2} className='px-2 py-2 font-bold'>
                        Commitment (৳)
                      </th>
                      <th rowSpan={2} className='px-2 py-2 font-bold'>
                        Utilization %
                      </th>
                      <th rowSpan={2} className='px-2 py-2 font-bold'>
                        Remaining (৳)
                      </th>
                    </tr>
                    <tr className='bg-slate-50 text-xs text-slate-800 [&_th]:bg-slate-50!'>
                      <th className='px-2 py-1.5 font-bold'>OPEX</th>
                      <th className='px-2 py-1.5 font-bold'>CAPEX</th>
                      <th className='px-2 py-1.5 font-bold'>Total</th>
                    </tr>
                  </thead>
                  <tbody className='divide-y divide-slate-100'>
                    {rows.length === 0 ? (
                      <tr>
                        <td colSpan={9} className='px-2 py-6 text-slate-500'>
                          Nothing to show for these filters.
                        </td>
                      </tr>
                    ) : (
                      rows.map((row) => (
                        <tr key={row.key ?? row.sl}>
                          <td className='px-2 py-2.5'>{row.sl}</td>
                          <td className='px-2 py-2.5 text-left!'>{row.label}</td>
                          <td className='whitespace-nowrap px-2 py-2.5'>{short(row.opexBudget)}</td>
                          <td className='whitespace-nowrap px-2 py-2.5'>{short(row.capexBudget)}</td>
                          <td className='whitespace-nowrap px-2 py-2.5 font-bold'>{short(row.totalBudget)}</td>
                          <td className='whitespace-nowrap px-2 py-2.5'>{short(row.actual)}</td>
                          <td className='whitespace-nowrap px-2 py-2.5'>{short(row.commitment)}</td>
                          <td className='px-2 py-2.5'>
                            <span className={`inline-block rounded px-2.5 py-0.5 font-bold ${budgetDashboardData.levelPill[row.level] ?? budgetDashboardData.levelPill.OK}`} title={row.levelLabel}>
                              {pct(row.utilization)}
                            </span>
                          </td>
                          <td className={`whitespace-nowrap px-2 py-2.5 ${Number(row.remaining) < 0 ? "text-red-600" : ""}`}>{short(row.remaining)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {total && rows.length > 0 && (
                    <tfoot>
                      <tr className='text-base font-bold text-slate-900'>
                        <td colSpan={2} className='px-2 py-2.5 text-left!'>
                          {total.label ?? "Total"}
                        </td>
                        <td className='whitespace-nowrap px-2 py-2.5'>{short(total.opexBudget)}</td>
                        <td className='whitespace-nowrap px-2 py-2.5'>{short(total.capexBudget)}</td>
                        <td className='whitespace-nowrap px-2 py-2.5'>{short(total.totalBudget)}</td>
                        <td className='whitespace-nowrap px-2 py-2.5'>{short(total.actual)}</td>
                        <td className='whitespace-nowrap px-2 py-2.5'>{short(total.commitment)}</td>
                        <td className='px-2 py-2.5'>{pct(total.utilization)}</td>
                        <td className={`whitespace-nowrap px-2 py-2.5 ${Number(total.remaining) < 0 ? "text-red-600" : ""}`}>{short(total.remaining)}</td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </Panel>

            <div className='grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-1'>
              <Panel icon={Building2} title='Department Utilization (%)'>
                {(data?.departmentUtilization ?? []).length === 0 ? (
                  <p className='py-6 text-center text-sm text-slate-500'>No departments.</p>
                ) : (
                  <ul className='space-y-2.5 text-sm'>
                    {data.departmentUtilization.map((item) => (
                      <li key={item.department} className='grid grid-cols-[minmax(0,9rem)_1fr_3.5rem] items-center gap-2'>
                        <span className='truncate text-slate-700' title={item.label}>
                          {item.label}
                        </span>
                        <span className='h-3 overflow-hidden rounded-full bg-slate-100'>
                          <span className={`block h-full rounded-full ${budgetDashboardData.levelBar[item.level] ?? budgetDashboardData.levelBar.OK}`} style={{ width: `${Math.min(Number(item.utilization) || 0, 100)}%` }} />
                        </span>
                        <span className='text-right font-semibold text-slate-900'>{pct(item.utilization)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>

              <Panel icon={Lightbulb} title='Key Insights'>
                {(data?.insights ?? []).length === 0 ? (
                  <p className='text-sm text-slate-500'>-</p>
                ) : (
                  <ul className='space-y-2 text-sm text-slate-800'>
                    {data.insights.map((text) => (
                      <li key={text} className='flex items-start gap-2'>
                        <CheckCircle2 className='mt-0.5 h-4 w-4 shrink-0 text-emerald-600' />
                        <span>{text}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </div>
          </div>

          {data?.note && (
            <p className='flex items-start gap-2 rounded-lg border border-blue-100 bg-blue-50 px-4 py-2.5 text-sm text-slate-700'>
              <Info className='mt-0.5 h-4 w-4 shrink-0 text-blue-600' />
              <span>
                <span className='font-semibold'>Note:</span> {data.note}
              </span>
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export default BudgetVsActual;
