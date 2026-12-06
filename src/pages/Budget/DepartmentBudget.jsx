import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, Building2, CalendarDays, ChevronDown, Coins, Download, Eye, FileSpreadsheet, GitBranch, Leaf, Network, Pencil, PieChart as PieIcon, Plus, Search, Trash2, Users, Wallet, X } from "lucide-react";
import Select from "../../components/common/Select";
import ErrorState from "../../components/common/ErrorState";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import WorkflowSteps from "../../components/budget/WorkflowSteps";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { useFinancialYears } from "../../lib/useFinancialYears";
import { crore, takaDigits, takaShort } from "../../lib/money";
import departmentBudgetData from "../../data/Budget/departmentBudgetData";

const boxClass = (error) => `h-10 w-full cursor-pointer rounded-md border bg-white px-3 text-sm outline-none focus:border-emerald-600 ${error ? "border-red-500" : "border-slate-300"}`;
// The global table CSS centres every cell and makes headers / totals sticky; these tables follow the design instead.
const tableClass = "w-full text-sm [&_td]:static! [&_th]:static! [&_td]:text-left! [&_th]:text-left! [&_.num]:text-right! [&_.mid]:text-center!";

const pct = (value) => `${Number(value ?? 0).toFixed(1)}%`;
const lakh = (value) => Math.round((Number(value) || 0) / 1000) / 100; // ৳ → Lakh with 2 decimals, for the bar chart
const utilColor = (value) => (value >= 90 ? "bg-red-500" : value >= 75 ? "bg-amber-400" : "bg-emerald-500");

const Panel = ({ icon: Icon, title, action, children, className = "", bodyClass = "p-4" }) => (
  <section className={`min-w-0 rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>
    <div className='flex flex-wrap items-center justify-between gap-2 rounded-t-xl bg-emerald-50/70 px-4 py-2.5'>
      <h3 className='flex min-w-0 items-center gap-2 text-sm font-bold text-slate-900 sm:text-base'>
        <Icon className='h-5 w-5 shrink-0 text-emerald-700' />
        {title}
      </h3>
      {action}
    </div>
    <div className={bodyClass}>{children}</div>
  </section>
);

const downloadBlob = (blob, fileName) => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
};

const DepartmentBudget = () => {
  const navigate = useNavigate();
  const [draft, setDraft] = useState({ estate: "", financialYear: "", department: "", category: "ALL" });
  const [applied, setApplied] = useState(null); // null until the defaults are known
  const [picking, setPicking] = useState(null); // { department, action } when a row has several department budgets
  const [deleting, setDeleting] = useState(null);
  const [allocation, setAllocation] = useState(null); // head shown in the View Allocation popup
  const [exportOpen, setExportOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const importInput = useRef(null);

  // =========================================================
  // DATA
  // =========================================================

  const estates = useApi(() => api.get("/options/estates"), []);
  // RP1-292 the estate's own years; the year follows the estate.
  const years = useFinancialYears(draft.estate || estates.data?.[0]?.value, { requireEstate: true, year: draft.financialYear, setYear: (value) => setDraft((current) => ({ ...current, financialYear: value })) });
  const settingsOptions = useApi(() => api.get("/budget-settings/filter-options"), []);
  const departments = useApi(() => api.get("/options/budget-departments"), []);
  const overview = useApi(
    () => (applied ? api.get("/budget/department-overview", Object.fromEntries(Object.entries(applied).filter(([, value]) => value))) : Promise.resolve(null)),
    [applied],
  );

  // The first estate and the default financial year to start with.
  useEffect(() => {
    if (applied) return;
    const estate = estates.data?.[0]?.value;
    const financialYear = years.data?.defaultFinancialYear;
    if (!estate || !financialYear) return;
    const start = { estate, financialYear, department: "", category: "ALL" };
    setDraft(start);
    setApplied(start);
  }, [applied, estates.data, years.data]);

  const data = overview.data;
  const fields = overview.error?.fields ?? {};
  const rows = data?.departments ?? [];
  const selected = data?.selectedDepartment;

  const apply = () => setApplied({ ...draft });
  const selectDepartment = (department) => {
    setDraft((current) => ({ ...current, department }));
    setApplied((current) => ({ ...current, department }));
  };

  // =========================================================
  // ROW ACTIONS / EXPORT / IMPORT
  // =========================================================

  const openBudget = (budget, action) => {
    if (action === "delete") return setDeleting(budget);
    navigate(`${departmentBudgetData.entryPath}?id=${budget.id}`);
  };

  // A department can hold several department budgets: one opens straight away, several ask which one.
  const rowAction = (row, action) => {
    const list = row.departmentBudgets ?? [];
    if (list.length === 0) {
      if (action === "edit") return navigate(`${departmentBudgetData.newPath}?department=${row.department}`);
      return toast.error(`No department budget saved for ${row.departmentLabel} yet.`);
    }
    if (list.length === 1) return openBudget(list[0], action);
    setPicking({ row, action });
  };

  const remove = async () => {
    setBusy("delete");
    try {
      await api.del(`/department-budgets/${deleting.id}`);
      toast.success("Department budget deleted.");
      setDeleting(null);
      setPicking(null);
      overview.reload();
    } catch (error) {
      toast.error(error?.message ?? "Could not delete.");
    } finally {
      setBusy("");
    }
  };

  const exportAs = async (format) => {
    setExportOpen(false);
    try {
      const blob = await api.download("/budget/department-overview/export", { ...Object.fromEntries(Object.entries(applied ?? {}).filter(([, value]) => value)), format });
      downloadBlob(blob, `department-budget-${applied?.financialYear ?? ""}.${format}`);
    } catch (error) {
      toast.error(error.message);
    }
  };

  const template = async () => {
    try {
      downloadBlob(await api.download("/department-budgets/import-template"), "department-budget-template.xlsx");
    } catch (error) {
      toast.error(error.message);
    }
  };

  const pickImport = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name)) return toast.error("Upload the filled template (.xlsx).");
    if (data?.annualBudget?.status !== "APPROVED") return toast.error("Import needs an approved annual budget for this estate and year.");
    setBusy("import");
    try {
      const uploaded = await api.upload(file);
      const result = await api.post("/department-budgets/import", { budget: data.annualBudget.id, file: uploaded.id });
      toast.success(`${result?.created ?? 0} department budget(s) imported as draft.`);
      overview.reload();
    } catch (error) {
      const problems = Object.entries(error?.fields ?? {}).filter(([key]) => key.startsWith("rows."));
      toast.error(
        problems.length
          ? `${error.message}\n${problems
              .slice(0, 5)
              .map(([key, message]) => `Row ${key.split(".")[1]}: ${message}`)
              .join("\n")}${problems.length > 5 ? `\n…and ${problems.length - 5} more` : ""}`
          : (error?.message ?? "Import failed."),
        { duration: 8000 },
      );
    } finally {
      setBusy("");
    }
  };

  // =========================================================
  // RENDER
  // =========================================================

  const optionList = (items) =>
    (items ?? []).map((item) => (
      <option key={String(item.value)} value={String(item.value)}>
        {item.label}
      </option>
    ));
  const colorOf = (department, index) => departmentBudgetData.departmentColor[department] ?? departmentBudgetData.fallbackColors[index % departmentBudgetData.fallbackColors.length];
  const cards = data?.cards ?? {};
  const cardList = [
    { label: "Total Department Budget", value: takaShort(cards.totalDepartmentBudget), icon: Coins, tone: "bg-blue-50 border-blue-100", iconTone: "text-blue-600 bg-blue-100", text: "text-blue-900" },
    { label: "OPEX Budget", value: takaShort(cards.opexBudget), icon: Wallet, tone: "bg-emerald-50 border-emerald-100", iconTone: "text-emerald-600 bg-emerald-100", text: "text-emerald-800" },
    { label: "CAPEX Budget", value: takaShort(cards.capexBudget), icon: BarChart3, tone: "bg-violet-50 border-violet-100", iconTone: "text-violet-600 bg-violet-100", text: "text-violet-800" },
    { label: "Total Departments", value: cards.totalDepartments ?? 0, icon: Building2, tone: "bg-amber-50 border-amber-100", iconTone: "text-amber-600 bg-amber-100", text: "text-amber-700" },
    { label: "Total Budget Heads", value: cards.totalBudgetHeads ?? 0, icon: Users, tone: "bg-sky-50 border-sky-100", iconTone: "text-sky-600 bg-sky-100", text: "text-sky-800" },
  ];
  const share = (data?.share ?? []).filter((item) => item.amount > 0);
  const shareTotal = share.reduce((sum, item) => sum + item.amount, 0);
  const heads = data?.departmentHeads ?? [];
  const monthly = (data?.monthlyAllocation ?? []).map((item) => ({ label: departmentBudgetData.monthShort[(item.month ?? 1) - 1], opex: lakh(item.opex), capex: lakh(item.capex) }));
  const summary = data?.departmentSummary;
  const selectedLabel = data?.selectedDepartmentLabel ?? "";
  const noBudget = data && !data.annualBudget;

  return (
    <div className='w-full space-y-4'>
      {/* =====================================================
          HEADER BANNER
      ====================================================== */}

      <div className='flex flex-col gap-3 rounded-xl border border-blue-100 bg-gradient-to-r from-blue-50 via-white to-white p-4 shadow-sm xl:flex-row xl:items-center xl:justify-between'>
        <div className='flex min-w-0 items-center gap-3'>
          <span className='flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600'>
            <Network className='h-7 w-7' />
          </span>
          <div>
            <h2 className='text-lg font-bold text-blue-900 sm:text-xl'>{departmentBudgetData.title}</h2>
            <p className='text-sm text-slate-600'>{departmentBudgetData.subtitle}</p>
          </div>
        </div>
        <div className='grid shrink-0 grid-cols-2 gap-2 sm:flex sm:flex-wrap lg:flex-nowrap lg:justify-end [&_button]:whitespace-nowrap'>
          <button
            type='button'
            disabled={busy === "import"}
            onClick={() => importInput.current?.click()}
            title='Add department budgets from the filled template (saved as draft).'
            className='flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60'
          >
            <FileSpreadsheet className='h-4 w-4' />
            {busy === "import" ? "Importing..." : "Import (Excel)"}
          </button>
          <input ref={importInput} type='file' accept='.xlsx' className='hidden' onChange={pickImport} />
          <button type='button' onClick={template} title='Download the import template' className='flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50'>
            <Download className='h-4 w-4' />
            Template
          </button>
          <div className='relative'>
            <button type='button' disabled={!data} onClick={() => setExportOpen((open) => !open)} className='flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60'>
              <Download className='h-4 w-4' />
              Export
              <ChevronDown className='h-4 w-4' />
            </button>
            {exportOpen && (
              <div className='absolute left-0 top-full z-30 mt-1 w-40 sm:left-auto sm:right-0 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 text-sm shadow-lg'>
                <button type='button' onClick={() => exportAs("xlsx")} className='block w-full cursor-pointer px-3 py-2 text-left hover:bg-slate-50'>
                  Excel (.xlsx)
                </button>
                <button type='button' onClick={() => exportAs("csv")} className='block w-full cursor-pointer px-3 py-2 text-left hover:bg-slate-50'>
                  CSV (.csv)
                </button>
              </div>
            )}
          </div>
          <button type='button' onClick={() => navigate(departmentBudgetData.newPath)} className='flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800'>
            <Plus className='h-4 w-4' />
            Add Department Budget
          </button>
        </div>
      </div>

      {/* =====================================================
          FILTERS
      ====================================================== */}

      <div className='grid grid-cols-1 items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_auto]'>
        <label className='text-xs font-semibold text-slate-700'>
          Estate
          <Select value={draft.estate} onChange={(event) => setDraft({ ...draft, estate: event.target.value })} className={`${boxClass(fields.estate)} mt-1`}>
            {optionList(estates.data)}
          </Select>
          {fields.estate && <span className='mt-1 block font-normal text-red-500'>{fields.estate}</span>}
        </label>
        <label className='text-xs font-semibold text-slate-700'>
          Financial Year
          <Select value={draft.financialYear} onChange={(event) => setDraft({ ...draft, financialYear: event.target.value })} className={`${boxClass(fields.financialYear)} mt-1`}>
            {optionList(years.data?.financialYears)}
          </Select>
          {fields.financialYear && <span className='mt-1 block font-normal text-red-500'>{fields.financialYear}</span>}
        </label>
        <label className='text-xs font-semibold text-slate-700'>
          Department
          <Select value={draft.department} onChange={(event) => setDraft({ ...draft, department: event.target.value })} className={`${boxClass(fields.department)} mt-1`}>
            <option value=''>All Departments</option>
            {optionList(departments.data)}
          </Select>
          {fields.department && <span className='mt-1 block font-normal text-red-500'>{fields.department}</span>}
        </label>
        <label className='text-xs font-semibold text-slate-700'>
          Budget Category
          <Select value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })} className={`${boxClass(fields.category)} mt-1`}>
            {optionList(settingsOptions.data?.categories)}
          </Select>
          {fields.category && <span className='mt-1 block font-normal text-red-500'>{fields.category}</span>}
        </label>
        <button type='button' onClick={apply} className='flex h-10 cursor-pointer items-center justify-center gap-2 self-end rounded-md bg-emerald-700 px-6 sm:col-span-2 lg:col-span-1 text-sm font-semibold text-white hover:bg-emerald-800'>
          <Search className='h-4 w-4' />
          Apply
        </button>
      </div>

      {overview.error && !data && !Object.keys(fields).length ? (
        <ErrorState message={overview.error.message} onRetry={overview.reload} />
      ) : !data ? (
        <div className='h-96 animate-pulse rounded-xl bg-slate-100' />
      ) : noBudget ? (
        <div className='rounded-xl border border-slate-200 bg-white px-4 py-16 text-center shadow-sm'>
          <p className='text-base font-semibold text-slate-800'>No annual budget for this estate and year</p>
          <p className='mt-1 text-sm text-slate-500'>Create and approve one in Annual Budget Planning; its budget heads are shown here department-wise.</p>
        </div>
      ) : (
        <>
          {data.annualBudget.status !== "APPROVED" && (
            <p className='rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800'>
              Annual budget {data.annualBudget.budgetCode} is{" "}
              <span className={`rounded px-2 py-0.5 text-xs font-semibold ${departmentBudgetData.statusBadge[data.annualBudget.status] ?? ""}`}>{data.annualBudget.statusLabel}</span>. These figures become final when it is approved.
            </p>
          )}

          {/* =====================================================
              CARDS
          ====================================================== */}

          <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5'>
            {cardList.map((card) => (
              <div key={card.label} className={`flex min-w-0 items-center gap-3 rounded-xl border p-3 shadow-sm sm:p-4 ${card.tone}`}>
                <span className={`flex h-10 w-10 shrink-0 sm:h-12 sm:w-12 items-center justify-center rounded-full ${card.iconTone}`}>
                  <card.icon className='h-6 w-6' />
                </span>
                <div className='min-w-0'>
                  <p className='text-sm font-semibold text-slate-800'>{card.label}</p>
                  <p className={`break-words text-xl font-bold leading-tight sm:text-2xl ${card.text}`}>{card.value}</p>
                </div>
              </div>
            ))}
          </div>

          {/* =====================================================
              DEPARTMENT-WISE BUDGET / SHARE
          ====================================================== */}

          <div className='grid grid-cols-1 gap-4 2xl:grid-cols-[1.45fr_1fr]'>
            <Panel icon={BarChart3} title='Department-wise Budget' bodyClass='p-0'>
              <div className='max-h-none overflow-x-auto overflow-y-hidden! [scrollbar-gutter:auto]!'>
                <table data-all-rows className={`${tableClass} min-w-[760px]`}>
                  <thead>
                    <tr className='text-xs font-bold text-slate-800 [&_th]:bg-slate-50!'>
                      <th className='px-3 py-2.5'>#</th>
                      <th className='px-3 py-2.5'>Department</th>
                      <th className='num px-3 py-2.5'>OPEX (৳)</th>
                      <th className='num px-3 py-2.5'>CAPEX (৳)</th>
                      <th className='num px-3 py-2.5'>Total Budget (৳)</th>
                      <th className='num px-3 py-2.5'>% of Total</th>
                      <th className='px-3 py-2.5'>Utilization (Actual)</th>
                      <th className='mid px-3 py-2.5'>Action</th>
                    </tr>
                  </thead>
                  <tbody className='divide-y divide-slate-100'>
                    {rows.length === 0 ? (
                      <tr>
                        <td colSpan={8} className='mid px-3 py-10 text-slate-500'>
                          No budget heads in this annual budget yet.
                        </td>
                      </tr>
                    ) : (
                      rows.map((row, index) => (
                        <tr key={row.department} onClick={() => selectDepartment(row.department)} className={`cursor-pointer ${selected === row.department ? "bg-emerald-50/70" : "hover:bg-slate-50"}`}>
                          <td className='px-3 py-2.5'>{index + 1}</td>
                          <td className='px-3 py-2.5 font-medium text-slate-900'>
                            {row.departmentLabel}
                            {row.departmentBudgets?.length > 0 && <span className='ml-1.5 text-xs font-normal text-slate-500'>({row.departmentBudgets.length})</span>}
                          </td>
                          <td className='num px-3 py-2.5'>{crore(row.opex)}</td>
                          <td className='num px-3 py-2.5'>{crore(row.capex)}</td>
                          <td className='num px-3 py-2.5 font-semibold'>{crore(row.total)}</td>
                          <td className='num px-3 py-2.5'>{pct(row.percentOfTotal)}</td>
                          <td className='px-3 py-2.5'>
                            <div className='flex items-center gap-2'>
                              <span className='w-12 shrink-0 text-xs'>{pct(row.utilization)}</span>
                              <span className='h-2 w-full min-w-12 overflow-hidden rounded-full bg-slate-100'>
                                <span className={`block h-full rounded-full ${utilColor(row.utilization)}`} style={{ width: `${Math.min(100, row.utilization ?? 0)}%` }} />
                              </span>
                            </div>
                          </td>
                          <td className='px-3 py-2.5' onClick={(event) => event.stopPropagation()}>
                            <div className='flex justify-center gap-2'>
                              <button type='button' title='View' onClick={() => rowAction(row, "view")} className='cursor-pointer text-blue-600 hover:text-blue-800'>
                                <Eye className='h-4 w-4' />
                              </button>
                              <button type='button' title={row.departmentBudgets?.length ? "Edit" : "Add a department budget"} onClick={() => rowAction(row, "edit")} className='cursor-pointer text-blue-600 hover:text-blue-800'>
                                <Pencil className='h-4 w-4' />
                              </button>
                              <button type='button' title='Delete' disabled={!row.departmentBudgets?.length} onClick={() => rowAction(row, "delete")} className='cursor-pointer text-red-500 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-30'>
                                <Trash2 className='h-4 w-4' />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {rows.length > 0 && (
                    <tfoot>
                      <tr className='font-bold text-slate-900 [&_td]:bg-emerald-50!'>
                        <td className='px-3 py-3' colSpan={2}>
                          Total
                        </td>
                        <td className='num px-3 py-3'>{crore(data.totals?.opex)}</td>
                        <td className='num px-3 py-3'>{crore(data.totals?.capex)}</td>
                        <td className='num px-3 py-3'>{crore(data.totals?.total)}</td>
                        <td className='num px-3 py-3'>{pct(data.totals?.percentOfTotal)}</td>
                        <td className='px-3 py-3'>{pct(data.totals?.utilization)}</td>
                        <td />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </Panel>

            <Panel icon={PieIcon} title='Budget by Department (Share)'>
              {share.length === 0 ? (
                <p className='py-12 text-center text-sm text-slate-500'>No department amounts yet.</p>
              ) : (
                <div className='grid grid-cols-1 items-center gap-4 sm:grid-cols-[13rem_1fr]'>
                  <div className='relative mx-auto h-48 w-48 sm:h-52 sm:w-52'>
                    <ResponsiveContainer width='100%' height='100%'>
                      <PieChart>
                        <Pie data={share} dataKey='amount' nameKey='label' innerRadius='64%' outerRadius='98%' stroke={share.length > 1 ? "#fff" : "none"} isAnimationActive={false}>
                          {share.map((item, index) => (
                            <Cell key={item.department} fill={colorOf(item.department, index)} />
                          ))}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                    <div className='pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center'>
                      <span className='max-w-[58%] text-sm font-bold leading-tight text-slate-900 sm:text-base'>{takaShort(shareTotal)}</span>
                      <span className='mt-0.5 text-[11px] text-slate-600 sm:text-xs'>Total Budget</span>
                    </div>
                  </div>
                  <ul className='space-y-2.5 text-sm'>
                    {share.map((item, index) => (
                      <li key={item.department} className='grid grid-cols-[auto_1fr_auto] items-center gap-x-2 gap-y-0.5 min-[420px]:grid-cols-[auto_1fr_auto_auto]'>
                        <span className='h-3.5 w-3.5 rounded-sm' style={{ backgroundColor: colorOf(item.department, index) }} />
                        <span className='truncate text-slate-800'>{item.label}</span>
                        <span className='text-slate-700'>{takaShort(item.amount)}</span>
                        <span className='col-start-3 w-14 text-right text-slate-600 min-[420px]:col-start-auto'>({pct(item.percent)})</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Panel>
          </div>

          {/* =====================================================
              SELECTED DEPARTMENT: HEADS / MONTHLY ALLOCATION
          ====================================================== */}

          {selected && (
            <div className='grid grid-cols-1 gap-4 2xl:grid-cols-2'>
              <Panel icon={Leaf} title={`Department Budget Details – ${selectedLabel}`} bodyClass='p-0'>
                <div className='max-h-none overflow-x-auto overflow-y-hidden! [scrollbar-gutter:auto]!'>
                  <table data-all-rows className={`${tableClass} min-w-[600px]`}>
                    <thead>
                      <tr className='text-xs font-bold text-slate-800 [&_th]:bg-slate-50!'>
                        <th className='px-3 py-2.5'>#</th>
                        <th className='px-3 py-2.5'>Budget Head</th>
                        <th className='mid px-3 py-2.5'>Category</th>
                        <th className='num px-3 py-2.5'>Annual Amount (৳)</th>
                        <th className='mid px-3 py-2.5'>Monthly Allocation (৳)</th>
                        <th className='num px-3 py-2.5'>% of Dept.</th>
                      </tr>
                    </thead>
                    <tbody className='divide-y divide-slate-100'>
                      {heads.length === 0 ? (
                        <tr>
                          <td colSpan={6} className='mid px-3 py-8 text-slate-500'>
                            No budget heads for {selectedLabel}.
                          </td>
                        </tr>
                      ) : (
                        heads.map((head, index) => (
                          <tr key={`${head.head}-${index}`}>
                            <td className='px-3 py-2.5'>{index + 1}</td>
                            <td className='px-3 py-2.5 text-slate-900'>{head.headLabel}</td>
                            <td className='mid px-3 py-2.5'>
                              <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${departmentBudgetData.categoryPill[head.category] ?? "bg-slate-100 text-slate-600"}`}>{head.category}</span>
                            </td>
                            <td className='num px-3 py-2.5'>{takaDigits(head.annualAmount)}</td>
                            <td className='mid px-3 py-2.5'>
                              <button type='button' onClick={() => setAllocation(head)} className='inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100'>
                                <CalendarDays className='h-3.5 w-3.5' />
                                View Allocation
                              </button>
                            </td>
                            <td className='num px-3 py-2.5'>{pct(head.percentOfDepartment)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    {heads.length > 0 && (
                      <tfoot>
                        <tr className='font-bold text-slate-900 [&_td]:bg-emerald-50!'>
                          <td className='px-3 py-3' colSpan={3}>
                            Total – {selectedLabel}
                          </td>
                          <td className='num px-3 py-3'>{takaDigits(data.departmentHeadsTotal)}</td>
                          <td />
                          <td className='num px-3 py-3'>100.0%</td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </Panel>

              <Panel icon={CalendarDays} title={`Monthly Allocation – ${selectedLabel} (${takaShort(summary?.total)})`}>
                <div className='h-60 sm:h-72'>
                  <ResponsiveContainer width='100%' height='100%'>
                    <BarChart data={monthly} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray='3 3' vertical={false} stroke='#e2e8f0' />
                      <XAxis dataKey='label' tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} label={{ value: "Amount (Lakh)", angle: -90, position: "insideLeft", style: { fontSize: 11 } }} />
                      <Tooltip formatter={(value) => `৳${value} Lakh`} />
                      <Legend verticalAlign='top' align='right' height={28} iconType='square' wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey='opex' name='OPEX' stackId='a' fill={departmentBudgetData.opexColor} />
                      <Bar dataKey='capex' name='CAPEX' stackId='a' fill={departmentBudgetData.capexColor} radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Panel>
            </div>
          )}

          {/* =====================================================
              SUMMARY / APPROVAL WORKFLOW
          ====================================================== */}

          <div className='grid grid-cols-1 gap-4 2xl:grid-cols-[1.2fr_1fr]'>
            <Panel icon={Leaf} title={`Budget Summary${selectedLabel ? ` (${selectedLabel})` : ""}`} bodyClass='p-0'>
              <div className='max-h-none overflow-x-auto overflow-y-hidden! [scrollbar-gutter:auto]!'>
                <table data-all-rows className={`${tableClass} min-w-[640px]`}>
                  <thead>
                    <tr className='text-xs font-bold text-slate-800 [&_th]:bg-slate-50!'>
                      <th className='px-3 py-2.5'>Department</th>
                      <th className='num px-3 py-2.5'>OPEX (৳)</th>
                      <th className='num px-3 py-2.5'>CAPEX (৳)</th>
                      <th className='num px-3 py-2.5'>Total (৳)</th>
                      <th className='num px-3 py-2.5'>Actual (৳)</th>
                      <th className='num px-3 py-2.5'>Commitment (৳)</th>
                      <th className='num px-3 py-2.5'>Remaining (৳)</th>
                      <th className='mid px-3 py-2.5'>Utilization</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary ? (
                      <tr>
                        <td className='px-3 py-3 text-slate-900'>{summary.departmentLabel}</td>
                        <td className='num px-3 py-3'>{crore(summary.opex)}</td>
                        <td className='num px-3 py-3'>{crore(summary.capex)}</td>
                        <td className='num px-3 py-3'>{crore(summary.total)}</td>
                        <td className='num px-3 py-3'>{crore(summary.actual)}</td>
                        <td className='num px-3 py-3'>{crore(summary.commitment)}</td>
                        <td className='num px-3 py-3'>{crore(summary.remaining)}</td>
                        <td className='mid px-3 py-3'>
                          <span className='rounded-md bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700'>{pct(summary.utilization)}</span>
                        </td>
                      </tr>
                    ) : (
                      <tr>
                        <td colSpan={8} className='mid px-3 py-8 text-slate-500'>
                          Pick a department in the table above.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              {data.spendingSource && <p className='px-4 py-2 text-[11px] text-slate-500'>Actual and Commitment come from Expense Entry; they stay 0 until it is in use.</p>}
            </Panel>

            <Panel icon={GitBranch} title='Approval Workflow'>
              <p className='mb-3 text-xs text-slate-600'>
                Annual budget {data.annualBudget.budgetCode}{" "}
                <span className={`rounded px-2 py-0.5 font-semibold ${departmentBudgetData.statusBadge[data.annualBudget.status] ?? ""}`}>{data.annualBudget.statusLabel}</span>
              </p>
              <div className='overflow-x-auto'>
                <div className='min-w-[26rem]'>
                  <WorkflowSteps workflow={data.workflow} />
                </div>
              </div>
            </Panel>
          </div>
        </>
      )}

      {/* =====================================================
          POPUPS
      ====================================================== */}

      {allocation && (
        <div className='fixed inset-0 z-[9999] flex items-start justify-center overflow-y-auto bg-black/40 px-4 py-6' onMouseDown={(event) => event.target === event.currentTarget && setAllocation(null)}>
          <div role='dialog' aria-modal='true' className='w-full max-w-md overflow-hidden rounded-xl bg-white shadow-2xl'>
            <div className='flex items-center justify-between bg-emerald-800 px-5 py-3.5 text-white'>
              <h2 className='text-lg font-bold'>
                {allocation.headLabel} – {selectedLabel}
              </h2>
              <button type='button' onClick={() => setAllocation(null)} aria-label='Close' title='Close' className='flex h-8 w-8 cursor-pointer items-center justify-center rounded-md hover:bg-white/15'>
                <X className='h-5 w-5' />
              </button>
            </div>
            <div className='p-5'>
              <table data-all-rows className={tableClass}>
                <thead>
                  <tr className='text-xs font-bold text-slate-800 [&_th]:bg-slate-50!'>
                    <th className='px-2 py-1.5'>Month</th>
                    <th className='num px-2 py-1.5'>Amount (৳)</th>
                    <th className='num px-2 py-1.5'>%</th>
                  </tr>
                </thead>
                <tbody>
                  {departmentBudgetData.monthNames.map((month, index) => {
                    const amount = allocation.monthAmounts?.[index] ?? 0;
                    return (
                      <tr key={month} className='border-b border-slate-100'>
                        <td className='px-2 py-1'>{month}</td>
                        <td className='num px-2 py-1'>{takaDigits(amount)}</td>
                        <td className='num px-2 py-1'>{allocation.annualAmount ? pct((amount / allocation.annualAmount) * 100) : "-"}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className='font-bold [&_td]:bg-emerald-50!'>
                    <td className='px-2 py-1.5'>Total</td>
                    <td className='num px-2 py-1.5'>{takaDigits(allocation.annualAmount)}</td>
                    <td className='num px-2 py-1.5'>100.0%</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}

      {picking && (
        <div className='fixed inset-0 z-[9999] flex items-start justify-center overflow-y-auto bg-black/40 px-4 py-10' onMouseDown={(event) => event.target === event.currentTarget && setPicking(null)}>
          <div role='dialog' aria-modal='true' className='w-full max-w-lg overflow-hidden rounded-xl bg-white shadow-2xl'>
            <div className='flex items-center justify-between bg-emerald-800 px-5 py-3.5 text-white'>
              <h2 className='text-lg font-bold'>Department budgets – {picking.row.departmentLabel}</h2>
              <button type='button' onClick={() => setPicking(null)} aria-label='Close' title='Close' className='flex h-8 w-8 cursor-pointer items-center justify-center rounded-md hover:bg-white/15'>
                <X className='h-5 w-5' />
              </button>
            </div>
            <ul className='divide-y divide-slate-100 p-2'>
              {picking.row.departmentBudgets.map((budget) => (
                <li key={budget.id} className='flex items-center gap-3 px-3 py-2.5 text-sm'>
                  <div className='min-w-0 flex-1'>
                    <p className='font-semibold text-slate-900'>{budget.code}</p>
                    <p className='truncate text-xs text-slate-600'>
                      {budget.budgetName} · {budget.category} · {takaShort(budget.annualAmount)}
                    </p>
                  </div>
                  <span className='rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700'>{budget.statusLabel}</span>
                  <button type='button' title='View' onClick={() => openBudget(budget, "view")} className='cursor-pointer text-blue-600 hover:text-blue-800'>
                    <Eye className='h-4 w-4' />
                  </button>
                  <button type='button' title='Edit' onClick={() => openBudget(budget, "edit")} className='cursor-pointer text-blue-600 hover:text-blue-800'>
                    <Pencil className='h-4 w-4' />
                  </button>
                  <button type='button' title='Delete' onClick={() => openBudget(budget, "delete")} className='cursor-pointer text-red-500 hover:text-red-700'>
                    <Trash2 className='h-4 w-4' />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        title='Delete this department budget?'
        message={deleting ? `${deleting.code} – ${deleting.budgetName} will be deleted.` : ""}
        confirmLabel='Delete'
        confirmClass='bg-red-600 hover:bg-red-700'
        loading={busy === "delete"}
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
};

export default DepartmentBudget;
