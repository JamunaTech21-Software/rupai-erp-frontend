import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, Bell, CalendarDays, ChartNoAxesColumn, ChevronDown, ChevronRight, CircleGauge, Coins, Handshake, Plus, Search, Table2, Target, TrendingUp, Wallet } from "lucide-react";
import Select from "../../components/common/Select";
import ErrorState from "../../components/common/ErrorState";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { useFinancialYears } from "../../lib/useFinancialYears";
import { takaShort } from "../../lib/money";
import budgetDashboardData from "../../data/Budget/budgetDashboardData";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const filterBox = "h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm outline-none focus:border-emerald-600";

// The 12 months of a financial year from its first month ("2026-01"), as "YYYY-MM".
const yearMonths = (first) => {
  if (!/^\d{4}-\d{2}$/.test(first ?? "")) return [];
  const [year, month] = first.split("-").map(Number);
  return Array.from({ length: 12 }, (_, index) => {
    const date = new Date(year, month - 1 + index, 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  });
};
const monthText = (value) => `${MONTHS[Number(value.slice(5)) - 1]} ${value.slice(0, 4)}`;
// Period choices: the whole year, its quarters and its months.
const periodChoices = (months) => {
  if (months.length !== 12) return [];
  const range = (from, to) => ({ value: `${from}|${to}`, label: from === to ? monthText(from) : `${monthText(from)} – ${monthText(to)}` });
  return [range(months[0], months[11]), ...[0, 3, 6, 9].map((start, index) => ({ ...range(months[start], months[start + 2]), label: `Q${index + 1}: ${range(months[start], months[start + 2]).label}` })), ...months.map((month) => range(month, month))];
};

// Tables and charts use crores when the budget reaches a crore, else lakhs.
const unitFor = (total) => (Number(total) >= 1e7 ? { label: "Cr", size: 1e7 } : { label: "Lakh", size: 1e5 });
const inUnit = (value, unit) => (value === null || value === undefined ? "-" : (Number(value) / unit.size).toFixed(2));

const Panel = ({ icon: Icon, title, action, children, className = "", bodyClass = "p-4" }) => (
  <section className={`flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>
    <div className='flex flex-wrap items-center justify-between gap-2 px-4 pt-3'>
      <h3 className='flex items-center gap-2 text-base font-bold text-slate-900'>
        <Icon className='h-5 w-5 shrink-0 text-emerald-700' />
        {title}
      </h3>
      {action}
    </div>
    <div className={`flex-1 ${bodyClass}`}>{children}</div>
  </section>
);

const UtilBar = ({ value, level }) => (
  <div className='flex items-center gap-2'>
    <span className='w-14 shrink-0 text-right font-semibold'>{Number(value ?? 0).toFixed(1)}%</span>
    <span className='h-2 min-w-16 flex-1 overflow-hidden rounded-full bg-slate-200'>
      <span className={`block h-full rounded-full ${budgetDashboardData.levelBar[level] ?? budgetDashboardData.levelBar.OK}`} style={{ width: `${Math.min(Number(value) || 0, 100)}%` }} />
    </span>
  </div>
);

const BudgetDashboard = () => {
  const navigate = useNavigate();
  const [draft, setDraft] = useState({ estate: "", financialYear: "", department: "", division: "", category: "ALL", period: "" });
  const [applied, setApplied] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [firstMonth, setFirstMonth] = useState({}); // financial year → its first month, learned from the answer

  const estates = useApi(() => api.get("/options/estates"), []);
  // RP1-292 the estate's own years; the year follows the estate.
  const years = useFinancialYears(draft.estate || estates.data?.[0]?.value, { requireEstate: true, year: draft.financialYear, setYear: (value) => setDraft((current) => ({ ...current, financialYear: value })) });
  const departments = useApi(() => api.get("/options/budget-departments"), []);
  const divisions = useApi(() => (draft.estate ? api.get("/options/budget-cost-centers", { estate: draft.estate }) : Promise.resolve([])), [draft.estate]);

  // First load: the first estate and the default financial year, whole year.
  useEffect(() => {
    if (applied || !estates.data?.length || !years.data) return;
    const start = { ...draft, estate: draft.estate || estates.data[0].value, financialYear: draft.financialYear || years.data.defaultFinancialYear || "" };
    setDraft(start);
    setApplied(start);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estates.data, years.data, applied]);

  const query = applied
    ? {
        estate: applied.estate,
        financialYear: applied.financialYear,
        department: applied.department,
        division: applied.division,
        category: applied.category,
        ...(applied.period ? { from: applied.period.split("|")[0], to: applied.period.split("|")[1] } : {}),
      }
    : null;
  const dashboard = useApi(() => (query ? api.get("/budget/dashboard", query) : Promise.resolve(null)), [JSON.stringify(query)]);
  const data = dashboard.data;

  // The whole-year answer tells where the year starts (for the Period list).
  useEffect(() => {
    const filters = data?.filters;
    if (filters && !applied?.period && filters.from) setFirstMonth((current) => ({ ...current, [filters.financialYear]: filters.from }));
  }, [data, applied?.period]);
  const periods = periodChoices(yearMonths(firstMonth[draft.financialYear]));

  const set = (key) => (event) => setDraft((current) => ({ ...current, [key]: event.target.value, ...(key === "estate" ? { division: "" } : {}), ...(key === "financialYear" ? { period: "" } : {}) }));
  const apply = () => setApplied(draft);

  const fields = dashboard.error?.fields ?? {};
  const cards = data?.cards;
  const unit = unitFor(cards?.approvedBudget);
  const monthly = (data?.budgetVsActualMonthly ?? []).map((month) => ({ label: month.label, budget: Number(inUnit(month.budget, unit)), actual: Number(inUnit(month.actual, unit)) }));
  const departmentsShare = (data?.budgetByDepartment ?? []).filter((item) => Number(item.amount) > 0);
  const trend = (data?.utilizationTrend ?? []).map((month) => ({ label: month.label, utilization: Number(month.utilization) || 0 }));
  const yearLabel = data?.filters?.financialYearLabel ?? years.data?.financialYears?.find((item) => item.value === draft.financialYear)?.label ?? "";

  const cardList = [
    { label: "Total Approved Budget", value: takaShort(cards?.approvedBudget), icon: Coins, tone: "border-blue-100 bg-blue-50", iconTone: "bg-blue-100 text-blue-600", text: "text-blue-800" },
    { label: "Actual Expense", value: takaShort(cards?.actual), icon: Wallet, tone: "border-emerald-100 bg-emerald-50", iconTone: "bg-emerald-100 text-emerald-700", text: "text-emerald-800" },
    { label: "Committed (PO/PR)", value: takaShort(cards?.committed), icon: Handshake, tone: "border-amber-100 bg-amber-50", iconTone: "bg-amber-100 text-amber-600", text: "text-amber-700" },
    { label: "Remaining Budget", value: takaShort(cards?.remaining), icon: CircleGauge, tone: "border-violet-100 bg-violet-50", iconTone: "bg-violet-100 text-violet-600", text: "text-violet-800" },
  ];

  return (
    <div className='w-full space-y-4'>
      {/* HEADER */}

      <div className='flex flex-col gap-3 rounded-xl border border-emerald-100 bg-emerald-50/50 p-4 sm:flex-row sm:items-center sm:justify-between'>
        <div className='flex min-w-0 items-start gap-3'>
          <span className='flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white text-emerald-600 shadow-sm'>
            <Coins className='h-6 w-6' />
          </span>
          <div className='min-w-0'>
            <h1 className='text-xl font-bold text-blue-900'>{budgetDashboardData.title}</h1>
            <p className='text-sm text-blue-800'>Overview of budget, actual expense, commitment and utilization{yearLabel ? ` for Financial Year ${yearLabel}` : ""}.</p>
          </div>
        </div>
        <div className='relative shrink-0'>
          {menuOpen && <button type='button' aria-hidden='true' tabIndex={-1} onClick={() => setMenuOpen(false)} className='fixed inset-0 z-10 cursor-default' />}
          <button
            type='button'
            onClick={() => setMenuOpen((open) => !open)}
            aria-haspopup='menu'
            aria-expanded={menuOpen}
            className='flex h-11 w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800'
          >
            <Plus className='h-4 w-4' />
            Create Budget
            <ChevronDown className={`h-4 w-4 transition-transform ${menuOpen ? "rotate-180" : ""}`} />
          </button>
          {menuOpen && (
            <div role='menu' className='absolute right-0 z-20 mt-1 w-full min-w-56 overflow-hidden rounded-md border border-slate-200 bg-white shadow-lg'>
              {budgetDashboardData.createLinks.map((link) => (
                <Link key={link.path} role='menuitem' to={link.path} className='block px-4 py-2.5 text-sm text-slate-800 hover:bg-emerald-50'>
                  {link.label}
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* FILTERS */}

      <div className='grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-[1fr_1fr_1fr_1fr_1fr_1.2fr_auto]'>
        {[
          ["Estate", "estate", estates.data, null],
          ["Financial Year", "financialYear", years.data?.financialYears, null],
          ["Department", "department", departments.data, "All Departments"],
          ["Division", "division", (divisions.data ?? []).filter((item) => item.value !== "ALL_DIVISIONS"), "All Divisions"],
          ["Budget Category", "category", budgetDashboardData.categories, null],
        ].map(([label, key, items, allLabel]) => (
          <label key={key} className='block min-w-0'>
            <span className='mb-1 block text-xs font-semibold text-slate-700'>{label}</span>
            <Select value={draft[key]} onChange={set(key)} className={`${filterBox} ${fields[key] ? "border-red-500" : ""}`}>
              {allLabel && <option value=''>{allLabel}</option>}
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
          <Select value={draft.period} onChange={set("period")} disabled={!periods.length} className={`${filterBox} ${fields.period ? "border-red-500" : ""}`}>
            {periods.length ? (
              periods.map((item, index) => (
                <option key={item.value} value={index === 0 ? "" : item.value}>
                  {item.label}
                </option>
              ))
            ) : (
              <option value=''>{data?.filters?.periodLabel ?? "Whole year"}</option>
            )}
          </Select>
          {fields.period && <span className='mt-1 block text-xs text-red-500'>{fields.period}</span>}
        </label>
        <button type='button' onClick={apply} disabled={!draft.estate || !draft.financialYear} className='flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md bg-emerald-700 px-6 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60 sm:col-span-2 lg:col-span-3 2xl:col-span-1'>
          <Search className='h-4 w-4' />
          Apply
        </button>
      </div>

      {dashboard.error && !Object.keys(fields).length ? (
        <ErrorState message={dashboard.error.message} onRetry={dashboard.reload} />
      ) : data && !data.budget ? (
        <div className='rounded-xl border border-slate-200 bg-white p-10 text-center shadow-sm'>
          <p className='text-base font-semibold text-slate-800'>No approved budget for this estate and year.</p>
          {data.notApproved && (
            <p className='mt-1 text-sm text-slate-600'>
              {data.notApproved.budgetCode} is {data.notApproved.statusLabel ?? data.notApproved.status}: it shows here once it is approved.
            </p>
          )}
          <button type='button' onClick={() => navigate("/budget-planning/form")} className='mt-4 inline-flex h-10 cursor-pointer items-center gap-2 rounded-md bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800'>
            <Plus className='h-4 w-4' />
            Create Budget
          </button>
        </div>
      ) : (
        <div className={`space-y-4 ${dashboard.loading ? "opacity-60" : ""}`}>
          {/* CARDS */}

          <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5'>
            {cardList.map((card) => (
              <div key={card.label} className={`flex min-w-0 items-center gap-3 rounded-xl border p-4 ${card.tone}`}>
                <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${card.iconTone}`}>
                  <card.icon className='h-6 w-6' />
                </span>
                <div className='min-w-0'>
                  <p className='text-sm font-semibold text-slate-800'>{card.label}</p>
                  <p className={`break-words text-2xl font-bold leading-tight ${card.text}`}>{cards ? card.value : "…"}</p>
                </div>
              </div>
            ))}
            <div className='flex min-w-0 items-center gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4 sm:col-span-2 lg:col-span-1'>
              <span className='flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600'>
                <ChartNoAxesColumn className='h-6 w-6' />
              </span>
              <div className='min-w-0 flex-1'>
                <p className='text-sm font-semibold text-slate-800'>Budget Utilization</p>
                <p className='text-2xl font-bold leading-tight text-blue-900'>{cards ? `${Number(cards.utilization ?? 0).toFixed(1)}%` : "…"}</p>
                <span className='mt-1.5 block h-2 overflow-hidden rounded-full bg-slate-200'>
                  <span className='block h-full rounded-full bg-emerald-500' style={{ width: `${Math.min(Number(cards?.utilization) || 0, 100)}%` }} />
                </span>
              </div>
            </div>
          </div>

          {/* ROW: Budget vs Actual | Budget by Department */}

          <div className='grid grid-cols-1 gap-4 xl:grid-cols-[1.25fr_1fr]'>
            <Panel icon={BarChart3} title='Budget vs Actual Expense – Monthly'>
              <div className='h-64'>
                <ResponsiveContainer width='100%' height='100%'>
                  <BarChart data={monthly} margin={{ top: 4, right: 4, left: -4, bottom: 0 }}>
                    <CartesianGrid strokeDasharray='3 3' vertical={false} stroke='#e2e8f0' />
                    <XAxis dataKey='label' tick={{ fontSize: 11 }} interval={0} />
                    <YAxis tick={{ fontSize: 11 }} label={{ value: `Amount (${unit.label})`, angle: -90, position: "insideLeft", style: { fontSize: 11 } }} />
                    <Tooltip formatter={(value) => `৳${value} ${unit.label}`} />
                    <Legend verticalAlign='top' align='right' height={28} iconType='square' wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey='budget' name='Budget' fill={budgetDashboardData.budgetColor} radius={[2, 2, 0, 0]} />
                    <Bar dataKey='actual' name='Actual' fill={budgetDashboardData.actualColor} radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel icon={Target} title='Budget by Department' bodyClass='flex items-center p-4'>
              {departmentsShare.length === 0 ? (
                <p className='w-full py-10 text-center text-sm text-slate-500'>No department budget yet.</p>
              ) : (
                <div className='grid w-full grid-cols-1 items-center gap-4 sm:grid-cols-[13rem_1fr]'>
                  <div className='relative mx-auto h-52 w-52'>
                    <ResponsiveContainer width='100%' height='100%'>
                      <PieChart>
                        <Pie data={departmentsShare} dataKey='amount' nameKey='label' innerRadius='55%' outerRadius='95%' isAnimationActive={false}>
                          {departmentsShare.map((item, index) => (
                            <Cell key={item.department ?? item.label} fill={budgetDashboardData.departmentColors[index % budgetDashboardData.departmentColors.length]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value) => takaShort(value)} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className='pointer-events-none absolute inset-0 flex flex-col items-center justify-center'>
                      <span className='text-lg font-bold text-slate-900'>{takaShort(data?.budgetByDepartmentTotal)}</span>
                      <span className='text-xs text-slate-600'>Total Budget</span>
                    </div>
                  </div>
                  <ul className='min-w-0 space-y-2.5 text-sm'>
                    {departmentsShare.map((item, index) => (
                      <li key={item.department ?? item.label} className='grid grid-cols-[auto_1fr_auto_auto] items-center gap-2'>
                        <span className='h-3 w-3 rounded-sm' style={{ backgroundColor: budgetDashboardData.departmentColors[index % budgetDashboardData.departmentColors.length] }} />
                        <span className='min-w-0 truncate text-slate-700' title={item.label}>
                          {item.label}
                        </span>
                        <span className='whitespace-nowrap font-semibold text-slate-900'>{takaShort(item.amount)}</span>
                        <span className='whitespace-nowrap text-slate-600'>({Number(item.percent ?? 0).toFixed(1)}%)</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Panel>
          </div>

          {/* ROW: Top 5 heads | Utilization Trend */}

          <div className='grid grid-cols-1 gap-4 xl:grid-cols-[1.1fr_1fr]'>
            <Panel icon={Target} title='Budget Utilization by Budget Head (Top 5)' bodyClass='p-3'>
              <div className='overflow-x-auto'>
                <table data-all-rows className='w-full min-w-[620px] text-sm [&_td]:static!'>
                  <thead>
                    <tr className='bg-slate-50 text-xs text-slate-800'>
                      <th className='w-8 px-2 py-2 font-bold'>#</th>
                      <th className='px-2 py-2 text-left! font-bold'>Budget Head</th>
                      <th className='px-2 py-2 text-right! font-bold'>Budget ({unit.label})</th>
                      <th className='px-2 py-2 text-right! font-bold'>Actual ({unit.label})</th>
                      <th className='px-2 py-2 text-right! font-bold'>Commitment ({unit.label})</th>
                      <th className='px-2 py-2 text-left! font-bold'>Utilization</th>
                    </tr>
                  </thead>
                  <tbody className='divide-y divide-slate-100'>
                    {(data?.topHeads ?? []).length === 0 ? (
                      <tr>
                        <td colSpan={6} className='px-2 py-6 text-slate-500'>
                          No budget heads.
                        </td>
                      </tr>
                    ) : (
                      data.topHeads.map((row, index) => (
                        <tr key={row.head}>
                          <td className='px-2 py-2'>{row.sl ?? index + 1}</td>
                          <td className='px-2 py-2 text-left!'>{row.headLabel}</td>
                          <td className='px-2 py-2 text-right!'>{inUnit(row.budget, unit)}</td>
                          <td className='px-2 py-2 text-right!'>{inUnit(row.actual, unit)}</td>
                          <td className='px-2 py-2 text-right!'>{inUnit(row.commitment, unit)}</td>
                          <td className='w-48 px-2 py-2 text-left!'>
                            <UtilBar value={row.utilization} level={row.level} />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Panel>

            <Panel icon={TrendingUp} title='Budget Utilization Trend'>
              <div className='h-64'>
                <ResponsiveContainer width='100%' height='100%'>
                  <AreaChart data={trend} margin={{ top: 16, right: 12, left: -4, bottom: 0 }}>
                    <defs>
                      <linearGradient id='utilizationFill' x1='0' y1='0' x2='0' y2='1'>
                        <stop offset='0%' stopColor={budgetDashboardData.trendColor} stopOpacity={0.25} />
                        <stop offset='100%' stopColor={budgetDashboardData.trendColor} stopOpacity={0.03} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray='3 3' vertical={false} stroke='#e2e8f0' />
                    <XAxis dataKey='label' tick={{ fontSize: 11 }} interval={0} />
                    <YAxis tick={{ fontSize: 11 }} label={{ value: "Utilization (%)", angle: -90, position: "insideLeft", style: { fontSize: 11 } }} />
                    <Tooltip formatter={(value) => `${Number(value).toFixed(1)}%`} />
                    <Area type='monotone' dataKey='utilization' name='Utilization' stroke={budgetDashboardData.trendColor} strokeWidth={2.5} fill='url(#utilizationFill)' dot={{ r: 4, fill: budgetDashboardData.trendColor }} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>

          {/* ROW: Alerts | Budget Summary */}

          <div className='grid grid-cols-1 gap-4 xl:grid-cols-[1fr_1.3fr]'>
            <Panel icon={Bell} title='Alerts & Notifications' bodyClass='p-3'>
              {(data?.alerts ?? []).length === 0 ? (
                <p className='py-6 text-center text-sm text-slate-500'>No alerts. Every budget head is within its limits.</p>
              ) : (
                <ul className='divide-y divide-slate-100'>
                  {data.alerts.map((alert, index) => (
                    <li key={index}>
                      <button type='button' onClick={() => alert.link && navigate(alert.link)} disabled={!alert.link} className='flex w-full cursor-pointer items-center gap-3 px-2 py-2.5 text-left text-sm hover:bg-slate-50 disabled:cursor-default'>
                        <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${budgetDashboardData.alertDot[alert.severity] ?? budgetDashboardData.alertDot.info}`}>{alert.severity === "info" ? "i" : "!"}</span>
                        <span className='min-w-0 flex-1 text-slate-800'>{alert.message}</span>
                        {alert.link && <ChevronRight className='h-4 w-4 shrink-0 text-slate-500' />}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel icon={Table2} title='Budget Summary' bodyClass='p-3'>
              <div className='overflow-x-auto'>
                <table data-all-rows className='w-full min-w-[620px] text-sm [&_td]:static!'>
                  <thead>
                    <tr className='bg-slate-50 text-xs text-slate-800'>
                      <th className='px-2 py-2 text-left! font-bold'>Category</th>
                      <th className='px-2 py-2 text-right! font-bold'>Budget ({unit.label})</th>
                      <th className='px-2 py-2 text-right! font-bold'>Actual ({unit.label})</th>
                      <th className='px-2 py-2 text-right! font-bold'>Commitment ({unit.label})</th>
                      <th className='px-2 py-2 text-right! font-bold'>Remaining ({unit.label})</th>
                      <th className='px-2 py-2 text-right! font-bold'>Utilization</th>
                    </tr>
                  </thead>
                  <tbody className='divide-y divide-slate-100'>
                    {(data?.budgetSummary ?? []).map((row) => {
                      const total = row.category === "TOTAL";
                      const cell = `px-2 py-2.5 ${total ? "bg-emerald-100! text-base font-bold text-slate-900" : ""}`;
                      return (
                        <tr key={row.category}>
                          <td className={`${cell} text-left!`}>{row.label}</td>
                          <td className={`${cell} text-right!`}>{inUnit(row.budget, unit)}</td>
                          <td className={`${cell} text-right!`}>{inUnit(row.actual, unit)}</td>
                          <td className={`${cell} text-right!`}>{inUnit(row.commitment, unit)}</td>
                          <td className={`${cell} text-right! ${Number(row.remaining) < 0 ? "text-red-600" : ""}`}>{inUnit(row.remaining, unit)}</td>
                          <td className={`${cell} text-right!`}>
                            <span className={`rounded px-2 py-0.5 font-semibold ${total ? "" : (budgetDashboardData.levelPill[row.level] ?? budgetDashboardData.levelPill.OK)}`}>{Number(row.utilization ?? 0).toFixed(1)}%</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
};

export default BudgetDashboard;
