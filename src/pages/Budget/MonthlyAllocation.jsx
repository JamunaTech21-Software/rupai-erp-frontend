import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, CalendarDays, CheckCircle2, ChevronDown, Coins, Download, FileSpreadsheet, FileText, Layers, Plus, RotateCcw, Save, Search, Send, Settings2, Target, Users, Wallet, AlertTriangle } from "lucide-react";
import Select from "../../components/common/Select";
import ErrorState from "../../components/common/ErrorState";
import { api, isNoChanges } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { useFinancialYears } from "../../lib/useFinancialYears";
import { useBudgetPairs } from "../../lib/useBudgetPairs";
import { takaDigits, takaShort } from "../../lib/money";
import monthlyAllocationData from "../../data/Budget/monthlyAllocationData";

const boxClass = (error) => `h-10 w-full cursor-pointer rounded-md border bg-white px-3 text-sm outline-none focus:border-emerald-600 disabled:cursor-not-allowed disabled:bg-slate-100 ${error ? "border-red-500" : "border-slate-300"}`;
// The global table CSS centres every cell and makes headers / totals sticky; this grid follows the design instead.
const gridTable = "w-full text-xs [&_td]:static! [&_th]:static! [&_td]:text-center! [&_th]:text-center! [&_.left]:text-left! [&_.num]:text-right!";

// "15L", "12.5L", "1.20Cr" as in the design's month cells.
const short = (value) => {
  const amount = Number(value) || 0;
  if (Math.abs(amount) >= 1e7) return `${(amount / 1e7).toFixed(2)}Cr`;
  if (Math.abs(amount) >= 1e5) return `${Number((amount / 1e5).toFixed(2))}L`;
  if (amount === 0) return "0";
  return takaDigits(amount);
};
const toLakh = (value) => Math.round((Number(value) || 0) / 1000) / 100;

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

const MonthlyAllocation = () => {
  const [draft, setDraft] = useState({ budget: "", estate: "", financialYear: "", department: "", category: "ALL" });
  const [applied, setApplied] = useState(null); // the filters of the shown grid
  const [view, setView] = useState("DEPARTMENT");
  const [method, setMethod] = useState("");
  const [page, setPage] = useState(null); // the last answer of the API: the page state
  const [saved, setSaved] = useState(null); // { id, code, status, statusLabel, editable } of the opened allocation
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [busy, setBusy] = useState("");
  const [errors, setErrors] = useState({});
  const [cell, setCell] = useState(null); // { key, month, value } being typed
  const [exportOpen, setExportOpen] = useState(false);
  const importInput = useRef(null);

  // =========================================================
  // OPTIONS
  // =========================================================

  const options = useApi(() => api.get("/budget-allocations/filter-options"), []);
  // RP1-292 the estate's own years. Nothing is pre-selected: the user picks the estate, then the year.
  const years = useFinancialYears(draft.estate, { requireEstate: true, year: draft.financialYear, setYear: (value) => setDraft((current) => ({ ...current, financialYear: value, budget: "" })), mode: "filter" });
  const estates = useApi(() => api.get("/options/estates"), []);
  // Only the estates and years with an Approved annual budget (an allocation splits one).
  const approved = useBudgetPairs({ status: "APPROVED" });
  const pairs = approved.data ?? [];
  const estateList = (estates.data ?? []).filter((item) => pairs.some((pair) => pair.estate === item.value));
  const yearList = years.formYears(draft.financialYear).filter((item) => pairs.some((pair) => pair.estate === draft.estate && pair.financialYear === item.value));
  const budgets = useApi(
    () => (draft.estate && draft.financialYear ? api.get("/options/budgets", { estate: draft.estate, financialYear: draft.financialYear, status: "APPROVED" }) : Promise.resolve([])),
    [draft.estate, draft.financialYear],
  );
  const opts = options.data ?? {};

  // The page starts on "Select Estate" and "Select Financial Year". A year the newly picked estate has no approved
  // budget for is cleared; the budget follows the estate and year's approved budget.
  const listsReady = Boolean(estates.data && approved.data);
  useEffect(() => {
    if (!listsReady || !years.data || !draft.financialYear) return;
    if (!yearList.some((item) => item.value === draft.financialYear)) setDraft((current) => ({ ...current, financialYear: "", budget: "" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listsReady, years.data, approved.data, draft.estate, draft.financialYear]);
  useEffect(() => {
    const list = budgets.data ?? [];
    setDraft((current) => (list.some((item) => item.value === current.budget) ? current : { ...current, budget: list[0]?.value ?? "" }));
  }, [budgets.data]);

  // =========================================================
  // LOADING THE GRID
  // =========================================================

  const filterParams = (filters, gridView) => ({ view: gridView, category: filters.category || "ALL", ...(filters.department ? { department: filters.department } : {}) });

  // A budget opens with its latest allocation still in progress (Draft / Returned / Pending), else as a new one.
  const load = async (filters, gridView = view, { fresh = false } = {}) => {
    if (!filters?.budget) return;
    setLoading(true);
    setLoadError(null);
    setErrors({});
    setCell(null);
    try {
      let open = null;
      if (!fresh) {
        const list = await api.get("/budget-allocations", { budget: filters.budget, perPage: 1 });
        const latest = (list?.data ?? list ?? [])[0];
        if (latest && monthlyAllocationData.openStatuses.includes(latest.status)) open = latest;
      }
      const answer = await api.get(`/budgets/${filters.budget}/allocation`, { ...filterParams(filters, gridView), ...(open ? { allocation: open.id } : {}) });
      setPage(answer);
      setSaved(answer.allocation ?? null);
      setMethod(answer.allocationMethod ?? opts.defaultAllocationMethod ?? "EQUAL");
      setNotes(answer.notes ?? "");
      return true;
    } catch (error) {
      setLoadError(error);
      setErrors(error?.fields ?? {});
      return false;
    } finally {
      setLoading(false);
    }
  };

  // Add Monthly Allocation: a fresh allocation from the budget's current split, said so and shown (nothing is saved yet).
  const startNew = async () => {
    if (!(await load(applied, view, { fresh: true }))) return;
    toast.success("New allocation started (not saved yet). Change the split, then Save Draft.");
    document.getElementById("allocation-grid")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  useEffect(() => {
    if (!applied && draft.budget) {
      setApplied(draft);
      load(draft);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.budget]);

  const apply = () => {
    if (!draft.budget) return toast.error("Select an approved budget.");
    setApplied(draft);
    load(draft);
  };

  const lineState = () => (page?.lines ?? []).map((line) => ({ budgetLine: line.budgetLine, monthAmounts: line.monthAmounts.map(Number) }));

  // Recalculate, a typed cell and a view change all go through the preview: nothing is saved.
  const preview = async (extra, gridView = view) => {
    setBusy("preview");
    try {
      const answer = await api.post("/budget-allocations/preview", { budget: applied.budget, ...filterParams(applied, gridView), lines: lineState(), ...extra });
      setPage({ ...answer, allocation: page?.allocation });
      if (answer.allocationMethod) setMethod(answer.allocationMethod);
      setErrors({});
      return true;
    } catch (error) {
      setErrors(error?.fields ?? {});
      toast.error(error?.message ?? "Could not recalculate.");
      return false;
    } finally {
      setBusy("");
    }
  };

  const recalculate = async () => {
    if (method === "MANUAL") return toast("Manual Allocation: type the month amounts in the grid.", { icon: "✏️" });
    if (await preview({ method })) toast.success(`Recalculated with ${(opts.allocationMethods ?? []).find((item) => item.value === method)?.label ?? method}.`);
  };

  const changeView = (value) => {
    setView(value);
    if (page) preview({}, value);
  };

  const commitCell = async () => {
    const editing = cell;
    setCell(null);
    if (!editing) return;
    const row = [...(page?.opex?.rows ?? []), ...(page?.capex?.rows ?? [])].find((item) => item.key === editing.key);
    if (!row) return;
    const value = editing.value === "" ? 0 : Number(editing.value);
    if (!(value >= 0)) return toast.error("Enter 0 or more.");
    if (value === Number(row.monthAmounts[editing.month])) return;
    const monthAmounts = row.monthAmounts.map((amount, index) => (index === editing.month ? value : Number(amount)));
    if (await preview({ rows: [{ key: row.key, monthAmounts }] })) setMethod("MANUAL");
  };

  // =========================================================
  // SAVE / SUBMIT
  // =========================================================

  const editable = !saved || saved.editable !== false;
  const locked = !editable || Boolean(busy) || loading;

  const persist = async () => {
    const body = { budget: applied.budget, allocationMethod: method, notes: notes.trim(), lines: lineState() };
    const result = saved?.id ? await api.put(`/budget-allocations/${saved.id}`, body).catch((error) => (isNoChanges(error) ? null : Promise.reject(error))) : await api.post("/budget-allocations", body);
    return result?.id ?? saved?.id;
  };

  const showError = (error) => {
    const fields = error?.fields ?? {};
    setErrors(fields);
    toast.error(fields.submit ?? fields.status ?? fields.lines ?? fields.budget ?? error?.message ?? "Something went wrong");
  };

  const reopen = async (id) => {
    const answer = await api.get(`/budgets/${applied.budget}/allocation`, { ...filterParams(applied, view), allocation: id });
    setPage(answer);
    setSaved(answer.allocation ?? null);
    setNotes(answer.notes ?? "");
  };

  const saveDraft = async () => {
    setBusy("draft");
    try {
      const id = await persist();
      toast.success("Monthly allocation saved as draft!");
      if (id) await reopen(id);
    } catch (error) {
      showError(error);
    } finally {
      setBusy("");
    }
  };

  const submit = async () => {
    if (page?.status && !page.status.complete) return toast.error("Every line must add up to its annual amount before submitting.");
    setBusy("submit");
    let id = saved?.id;
    try {
      id = await persist();
      await api.post(`/budget-workflow/${monthlyAllocationData.docType}/${id}/submit`, {});
      toast.success("Monthly allocation submitted for approval!");
      await reopen(id);
    } catch (error) {
      if (id) await reopen(id).catch(() => {});
      showError(error);
    } finally {
      setBusy("");
    }
  };

  // =========================================================
  // IMPORT / EXPORT
  // =========================================================

  const exportAs = async (format) => {
    setExportOpen(false);
    try {
      const blob = await api.download(`/budgets/${applied.budget}/allocation/export`, { ...filterParams(applied, view), ...(saved?.id ? { allocation: saved.id } : {}), format });
      downloadBlob(blob, `monthly-allocation-${page?.budget?.budgetCode ?? ""}.${format}`);
    } catch (error) {
      toast.error(error.message);
    }
  };

  const template = async () => {
    if (!draft.budget) return toast.error("Select an approved budget first.");
    try {
      downloadBlob(await api.download("/budget-allocations/import-template", { budget: draft.budget }), "monthly-allocation-template.xlsx");
    } catch (error) {
      toast.error(error.message);
    }
  };

  const pickImport = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name)) return toast.error("Upload the filled template (.xlsx).");
    if (!applied?.budget) return toast.error("Select an approved budget and press Apply first.");
    setBusy("import");
    try {
      const uploaded = await api.upload(file);
      const answer = await api.post("/budget-allocations/import", { budget: applied.budget, file: uploaded.id, ...filterParams(applied, view) });
      setPage({ ...answer, allocation: page?.allocation });
      setMethod("MANUAL");
      toast.success(`${answer?.importedLines ?? 0} line(s) imported. Check the grid, then Save Draft.`);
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
  const cards = page?.cards ?? {};
  const cardList = [
    { label: "Annual Budget", value: takaShort(cards.annualBudget), icon: Coins, tone: "bg-blue-50 border-blue-100", iconTone: "text-blue-600 bg-blue-100", text: "text-blue-900" },
    { label: "Allocated (Monthly Total)", value: takaShort(cards.allocated), icon: CalendarDays, tone: "bg-emerald-50 border-emerald-100", iconTone: "text-emerald-600 bg-emerald-100", text: "text-emerald-800" },
    { label: "OPEX Allocation", value: takaShort(cards.opexAllocation), icon: BarChart3, tone: "bg-violet-50 border-violet-100", iconTone: "text-violet-600 bg-violet-100", text: "text-violet-800" },
    { label: "CAPEX Allocation", value: takaShort(cards.capexAllocation), icon: Wallet, tone: "bg-amber-50 border-amber-100", iconTone: "text-amber-600 bg-amber-100", text: "text-amber-700" },
    { label: "Allocation Status", value: `${Number(cards.allocationStatus ?? 0).toFixed(2)}%`, icon: Target, tone: "bg-sky-50 border-sky-100", iconTone: "text-sky-600 bg-sky-100", text: "text-emerald-700" },
  ];
  const nameHeader = view === "HEAD" ? "Budget Head" : "Department";
  const canType = editable && !locked && opts.allowManualAllocation !== false;

  const monthCell = (row, month) => {
    const isEditing = cell && cell.key === row.key && cell.month === month;
    if (isEditing)
      return (
        <input
          type='number'
          min='0'
          step='any'
          autoFocus
          aria-label={`${row.label} ${monthlyAllocationData.monthShort[month]}`}
          value={cell.value}
          onChange={(event) => setCell({ ...cell, value: event.target.value })}
          onBlur={commitCell}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
            if (event.key === "Escape") setCell(null);
          }}
          className='h-7 w-20 rounded border border-emerald-500 px-1 text-right text-xs outline-none'
        />
      );
    if (!canType) return short(row.monthAmounts[month]);
    return (
      <button
        type='button'
        title={`৳${takaDigits(row.monthAmounts[month])}: click to change`}
        onClick={() => setCell({ key: row.key, month, value: String(row.monthAmounts[month] ?? 0) })}
        className='w-full cursor-text rounded px-0.5 py-0.5 hover:bg-emerald-50 hover:ring-1 hover:ring-emerald-300'
      >
        {short(row.monthAmounts[month])}
      </button>
    );
  };

  const dataRow = (row) => (
    <tr key={row.key} className={row.balanced === false ? "bg-red-50/70" : "hover:bg-slate-50"}>
      <td className='px-2 py-2'>{row.sl}</td>
      <td className='left px-2 py-2 font-medium text-slate-900 lg:whitespace-nowrap'>{row.label}</td>
      <td className='px-2 py-2'>
        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${monthlyAllocationData.categoryPill[row.category] ?? "bg-slate-100 text-slate-600"}`}>{row.categoryLabel ?? row.category}</span>
      </td>
      <td className='num whitespace-nowrap px-2 py-2'>{takaDigits(row.annualAmount)}</td>
      {monthlyAllocationData.monthShort.map((month, index) => (
        <td key={month} className='px-1 py-2'>
          {monthCell(row, index)}
        </td>
      ))}
      <td className='num px-2 py-2 font-semibold'>
        {takaDigits(row.total)}
        {row.balanced === false && <span className='block text-[10px] font-semibold text-red-600'>{row.difference > 0 ? "+" : ""}{takaDigits(row.difference)} off</span>}
      </td>
    </tr>
  );

  const totalRow = (total, tone) =>
    total && (
      <tr className={`font-bold text-slate-900 ${tone}`}>
        <td className='left px-2 py-2.5' colSpan={3}>
          {total.label}
        </td>
        <td className='num whitespace-nowrap px-2 py-2.5'>{takaDigits(total.annualAmount)}</td>
        {(total.monthAmounts ?? []).map((value, index) => (
          <td key={index} className='px-1 py-2.5'>
            {short(value)}
          </td>
        ))}
        <td className='num px-2 py-2.5'>{takaDigits(total.total)}</td>
      </tr>
    );

  const overview = page?.overview;
  const donut = overview ? [{ name: "OPEX", value: overview.opex?.amount ?? 0, color: monthlyAllocationData.opexColor }, { name: "CAPEX", value: overview.capex?.amount ?? 0, color: monthlyAllocationData.capexColor }].filter((item) => item.value > 0) : [];
  const trend = (page?.trend ?? []).map((item) => ({ label: item.label, opex: toLakh(item.opex), capex: toLakh(item.capex) }));
  const status = page?.status;
  const noBudgets = draft.estate && draft.financialYear && !budgets.loading && (budgets.data ?? []).length === 0;

  return (
    <div className='w-full space-y-4'>
      {/* =====================================================
          HEADER BANNER
      ====================================================== */}

      <div className='flex flex-col gap-3 rounded-xl border border-blue-100 bg-gradient-to-r from-blue-50 via-white to-white p-4 shadow-sm xl:flex-row xl:items-center xl:justify-between'>
        <div className='flex min-w-0 items-center gap-3'>
          <span className='flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600'>
            <CalendarDays className='h-7 w-7' />
          </span>
          <div>
            <h2 className='text-lg font-bold text-blue-900 sm:text-xl'>{monthlyAllocationData.title}</h2>
            <p className='text-sm text-slate-600'>{monthlyAllocationData.subtitle}</p>
          </div>
        </div>
        <div className='grid shrink-0 grid-cols-2 gap-2 sm:flex sm:flex-wrap lg:flex-nowrap lg:justify-end [&_button]:whitespace-nowrap'>
          <button
            type='button'
            disabled={busy === "import" || locked}
            onClick={() => importInput.current?.click()}
            title='Fill the grid from the filled template (not saved until Save Draft).'
            className='flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60'
          >
            <FileSpreadsheet className='h-4 w-4' />
            {busy === "import" ? "Importing..." : "Import (Excel)"}
          </button>
          <input ref={importInput} type='file' accept='.xlsx' className='hidden' onChange={pickImport} />
          <button type='button' onClick={template} title='Download the import template of the selected budget' className='flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50'>
            <Download className='h-4 w-4' />
            Template
          </button>
          <div className='relative'>
            <button type='button' disabled={!page} onClick={() => setExportOpen((open) => !open)} className='flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60'>
              <Download className='h-4 w-4' />
              Export
              <ChevronDown className='h-4 w-4' />
            </button>
            {exportOpen && (
              <div className='absolute left-0 top-full z-30 mt-1 w-40 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 text-sm shadow-lg sm:left-auto sm:right-0'>
                <button type='button' onClick={() => exportAs("xlsx")} className='block w-full cursor-pointer px-3 py-2 text-left hover:bg-slate-50'>
                  Excel (.xlsx)
                </button>
                <button type='button' onClick={() => exportAs("csv")} className='block w-full cursor-pointer px-3 py-2 text-left hover:bg-slate-50'>
                  CSV (.csv)
                </button>
              </div>
            )}
          </div>
          <button
            type='button'
            disabled={!applied?.budget || Boolean(busy) || loading}
            onClick={startNew}
            title='Start a new allocation from the budget’s current monthly split'
            className='flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60'
          >
            <Plus className='h-4 w-4' />
            Add Monthly Allocation
          </button>
        </div>
      </div>

      {/* =====================================================
          FILTERS
      ====================================================== */}

      <div className='grid grid-cols-1 items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-[1.4fr_1fr_1fr_1fr_1fr_auto]'>
        <label className='text-xs font-semibold text-slate-700'>
          Budget
          <Select value={draft.budget} onChange={(event) => setDraft({ ...draft, budget: event.target.value })} className={`${boxClass(errors.budget)} mt-1`}>
            <option value=''>{noBudgets ? "No approved budget" : "Select Budget"}</option>
            {optionList(budgets.data)}
          </Select>
          {errors.budget && <span className='mt-1 block font-normal text-red-500'>{errors.budget}</span>}
        </label>
        <label className='text-xs font-semibold text-slate-700'>
          Estate <span className='text-red-500'>*</span>
          <Select value={draft.estate} onChange={(event) => setDraft({ ...draft, estate: event.target.value, budget: "" })} className={`${boxClass(errors.estate)} mt-1`}>
            <option value=''>{approved.loading ? "Loading..." : estateList.length ? "Select Estate" : "No approved budget"}</option>
            {optionList(estateList)}
          </Select>
        </label>
        <label className='text-xs font-semibold text-slate-700'>
          Financial Year <span className='text-red-500'>*</span>
          <Select value={draft.financialYear} onChange={(event) => setDraft({ ...draft, financialYear: event.target.value, budget: "" })} className={`${boxClass(errors.financialYear)} mt-1`}>
            <option value=''>{!draft.estate || yearList.length ? "Select Financial Year" : approved.loading || years.loading ? "Loading..." : "No approved budget"}</option>
            {optionList(yearList)}
          </Select>
        </label>
        <label className='text-xs font-semibold text-slate-700'>
          Department
          <Select value={draft.department} onChange={(event) => setDraft({ ...draft, department: event.target.value })} className={`${boxClass(errors.department)} mt-1`}>
            <option value=''>All Departments</option>
            {optionList(opts.departments)}
          </Select>
          {errors.department && <span className='mt-1 block font-normal text-red-500'>{errors.department}</span>}
        </label>
        <label className='text-xs font-semibold text-slate-700'>
          Budget Category
          <Select value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })} className={`${boxClass(errors.category)} mt-1`}>
            {optionList(opts.categories)}
          </Select>
          {errors.category && <span className='mt-1 block font-normal text-red-500'>{errors.category}</span>}
        </label>
        <button type='button' onClick={apply} disabled={loading} className='flex h-10 cursor-pointer items-center justify-center gap-2 self-end rounded-md bg-emerald-700 px-6 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 sm:col-span-2 lg:col-span-1'>
          <Search className='h-4 w-4' />
          Apply
        </button>
      </div>

      {noBudgets && !page ? (
        <div className='rounded-xl border border-slate-200 bg-white px-4 py-16 text-center shadow-sm'>
          <p className='text-base font-semibold text-slate-800'>No approved annual budget for this estate and year</p>
          <p className='mt-1 text-sm text-slate-500'>Approve one in Budget Approval first; its monthly split is planned here.</p>
        </div>
      ) : loadError && !page ? (
        <ErrorState message={loadError.message} onRetry={() => load(applied)} />
      ) : !page ? (
        <div className='h-96 animate-pulse rounded-xl bg-slate-100' />
      ) : (
        <>
          {/* =====================================================
              CARDS
          ====================================================== */}

          <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5'>
            {cardList.map((card) => (
              <div key={card.label} className={`flex min-w-0 items-center gap-3 rounded-xl border p-3 shadow-sm sm:p-4 ${card.tone}`}>
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full sm:h-12 sm:w-12 ${card.iconTone}`}>
                  <card.icon className='h-6 w-6' />
                </span>
                <div className='min-w-0'>
                  <p className='text-sm font-semibold text-slate-800'>{card.label}</p>
                  <p className={`break-words text-xl font-bold leading-tight sm:text-2xl ${card.text}`}>{card.value}</p>
                </div>
              </div>
            ))}
          </div>

          {!saved && (
            <p className='rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800'>
              <span className='mr-1.5 rounded bg-emerald-600 px-2 py-0.5 text-xs font-semibold text-white'>New</span>
              A new allocation from the budget's current monthly split. It is not saved yet: change the split, then Save Draft or Submit for Approval.
            </p>
          )}
          {saved && (
            <p className={`rounded-lg border px-4 py-2.5 text-sm ${editable ? "border-blue-100 bg-blue-50 text-blue-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
              Showing allocation <span className='font-semibold'>{saved.code}</span>{" "}
              <span className={`rounded px-2 py-0.5 text-xs font-semibold ${monthlyAllocationData.statusBadge[saved.status] ?? ""}`}>{saved.statusLabel}</span>
              {editable ? "." : ": it can only be viewed until it is approved, returned or rejected."}
            </p>
          )}

          {/* =====================================================
              GRID / OVERVIEW / TREND / STATUS
          ====================================================== */}

          <div id='allocation-grid' className='grid scroll-mt-4 grid-cols-1 gap-4 2xl:grid-cols-[1fr_24rem]'>
            <Panel
              icon={Layers}
              title='Monthly Allocation Details'
              bodyClass='p-0'
              action={
                <div className='flex flex-wrap items-center gap-2'>
                  <div className='flex rounded-lg border border-slate-200 bg-white p-0.5'>
                    {(opts.views ?? []).map((item) => (
                      <button
                        key={item.value}
                        type='button'
                        disabled={Boolean(busy)}
                        onClick={() => changeView(item.value)}
                        className={`flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${view === item.value ? "bg-emerald-700 text-white" : "text-slate-700 hover:bg-slate-50"}`}
                      >
                        {item.value === "HEAD" ? <Layers className='h-3.5 w-3.5' /> : <Users className='h-3.5 w-3.5' />}
                        {item.label}
                      </button>
                    ))}
                  </div>
                  <label className='flex items-center gap-2 text-xs font-semibold text-slate-700'>
                    <span className='hidden sm:inline'>Allocation Method:</span>
                    <Select value={method} disabled={locked} onChange={(event) => setMethod(event.target.value)} aria-label='Allocation Method' className='h-8 w-44 cursor-pointer rounded-md border border-slate-300 bg-white px-2 text-xs outline-none'>
                      {optionList((opts.allocationMethods ?? []).filter((item) => item.value !== "MANUAL" || opts.allowManualAllocation !== false))}
                    </Select>
                  </label>
                  <button type='button' onClick={recalculate} disabled={locked} className='flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-blue-200 bg-white px-3 text-xs font-semibold text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50'>
                    <Settings2 className={`h-3.5 w-3.5 ${busy === "preview" ? "animate-spin" : ""}`} />
                    Recalculate
                  </button>
                </div>
              }
            >
              <div className={`max-h-none overflow-x-auto overflow-y-hidden! [scrollbar-gutter:auto]! ${busy === "preview" || loading ? "opacity-60" : ""}`}>
                <table data-all-rows className={`${gridTable} min-w-[1100px]`}>
                  <thead>
                    <tr className='font-bold text-slate-800 [&_th]:bg-slate-50!'>
                      <th rowSpan={2} className='px-2 py-2'>
                        #
                      </th>
                      <th rowSpan={2} className='left px-2 py-2 lg:whitespace-nowrap'>
                        {nameHeader}
                      </th>
                      <th rowSpan={2} className='px-2 py-2'>
                        Category
                      </th>
                      <th rowSpan={2} className='num px-2 py-2 lg:whitespace-nowrap'>
                        Annual Amount (৳)
                      </th>
                      <th colSpan={12} className='border-b border-slate-200 px-2 py-1.5'>
                        Monthly Allocation Amount (৳)
                      </th>
                      <th rowSpan={2} className='num px-2 py-2'>
                        Total (৳)
                      </th>
                    </tr>
                    <tr className='font-semibold text-slate-700 [&_th]:bg-slate-50!'>
                      {monthlyAllocationData.monthShort.map((month) => (
                        <th key={month} className='px-1 py-1.5'>
                          {month}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className='divide-y divide-slate-100'>
                    {(page.opex?.rows ?? []).length + (page.capex?.rows ?? []).length === 0 ? (
                      <tr>
                        <td colSpan={17} className='px-3 py-10 text-slate-500'>
                          No budget lines for these filters.
                        </td>
                      </tr>
                    ) : (
                      <>
                        {(page.opex?.rows ?? []).map(dataRow)}
                        {(page.opex?.rows ?? []).length > 0 && totalRow(page.opex.total, "[&_td]:bg-emerald-50!")}
                        {(page.capex?.rows ?? []).map(dataRow)}
                        {(page.capex?.rows ?? []).length > 0 && totalRow(page.capex.total, "[&_td]:bg-violet-50!")}
                        {totalRow(page.grandTotal, "text-sm [&_td]:bg-emerald-100!")}
                      </>
                    )}
                  </tbody>
                </table>
              </div>
              {canType && <p className='px-4 py-2 text-[11px] text-slate-500'>Click a month amount to change it (the row is spread over its budget lines); Recalculate applies Equal or Seasonal to every row shown.</p>}
              {(errors.lines || Object.keys(errors).some((key) => key.startsWith("lines."))) && (
                <p className='px-4 pb-2 text-xs text-red-600'>{errors.lines ?? "Some lines do not add up to their annual amount."}</p>
              )}
            </Panel>

            <div className='grid grid-cols-1 gap-4 lg:grid-cols-3 2xl:grid-cols-1'>
              <Panel icon={BarChart3} title='Monthly Allocation Overview'>
                {donut.length === 0 ? (
                  <p className='py-10 text-center text-sm text-slate-500'>Nothing allocated yet.</p>
                ) : (
                  <div className='grid grid-cols-[10rem_1fr] items-center gap-3'>
                    <div className='relative h-40 w-40'>
                      <ResponsiveContainer width='100%' height='100%'>
                        <PieChart>
                          <Pie data={donut} dataKey='value' nameKey='name' innerRadius='64%' outerRadius='98%' stroke={donut.length > 1 ? "#fff" : "none"} isAnimationActive={false}>
                            {donut.map((item) => (
                              <Cell key={item.name} fill={item.color} />
                            ))}
                          </Pie>
                        </PieChart>
                      </ResponsiveContainer>
                      <div className='pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center'>
                        <span className='max-w-[58%] text-sm font-bold leading-tight text-slate-900'>{takaShort(overview.total)}</span>
                        <span className='mt-0.5 text-[11px] text-slate-600'>Annual Budget</span>
                      </div>
                    </div>
                    <ul className='space-y-3 text-sm'>
                      {[
                        { name: "OPEX", data: overview.opex, color: monthlyAllocationData.opexColor },
                        { name: "CAPEX", data: overview.capex, color: monthlyAllocationData.capexColor },
                      ].map((item) => (
                        <li key={item.name} className='flex gap-2'>
                          <span className='mt-1 h-3.5 w-3.5 shrink-0 rounded-sm' style={{ backgroundColor: item.color }} />
                          <span>
                            <span className='block font-semibold text-slate-800'>{item.name}</span>
                            <span className='block font-bold text-slate-900'>{takaShort(item.data?.amount)}</span>
                            <span className='text-xs text-slate-600'>({Number(item.data?.percent ?? 0).toFixed(1)}%)</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </Panel>

              <Panel icon={CalendarDays} title='Monthly Trend (Total Allocation)'>
                <div className='h-52'>
                  <ResponsiveContainer width='100%' height='100%'>
                    <BarChart data={trend} margin={{ top: 4, right: 4, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray='3 3' vertical={false} stroke='#e2e8f0' />
                      <XAxis dataKey='label' tick={{ fontSize: 10 }} interval={0} />
                      <YAxis tick={{ fontSize: 10 }} label={{ value: "Amount (Lakh)", angle: -90, position: "insideLeft", style: { fontSize: 10 } }} />
                      <Tooltip formatter={(value) => `৳${value} Lakh`} />
                      <Legend verticalAlign='top' align='right' height={24} iconType='square' wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey='opex' name='OPEX' stackId='a' fill={monthlyAllocationData.opexColor} />
                      <Bar dataKey='capex' name='CAPEX' stackId='a' fill={monthlyAllocationData.capexColor} radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Panel>

              <Panel
                icon={CheckCircle2}
                title='Allocation Status'
                action={
                  saved ? (
                    <span className={`rounded px-2 py-0.5 text-xs font-semibold ${monthlyAllocationData.statusBadge[saved.status] ?? ""}`}>{saved.statusLabel}</span>
                  ) : (
                    <span className='rounded bg-emerald-600 px-2 py-0.5 text-xs font-semibold text-white'>New – not saved</span>
                  )
                }
              >
                {status ? (
                  <div className='flex items-start gap-3'>
                    {status.complete ? <CheckCircle2 className='h-7 w-7 shrink-0 text-emerald-600' /> : <AlertTriangle className='h-7 w-7 shrink-0 text-amber-500' />}
                    <div className='text-sm text-slate-800'>
                      <p>{status.message}</p>
                      <p className='mt-0.5'>
                        Total Allocated: <span className='font-semibold'>{takaDigits(status.totalAllocated) === "-" ? "-" : `৳${takaDigits(status.totalAllocated)}`}</span>
                      </p>
                      {status.unbalancedLines > 0 && <p className='mt-1 text-xs font-semibold text-red-600'>{status.unbalancedLines} line(s) do not add up to their annual amount.</p>}
                    </div>
                  </div>
                ) : (
                  <p className='text-sm text-slate-500'>-</p>
                )}
              </Panel>
            </div>
          </div>

          {/* =====================================================
              NOTES / ACTIONS
          ====================================================== */}

          <div className='grid grid-cols-1 gap-4 lg:grid-cols-[1fr_auto] lg:items-center'>
            <Panel icon={FileText} title='Notes'>
              <ul className='list-disc space-y-1 pl-5 text-sm text-slate-700'>
                {(opts.notes ?? []).map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
              <textarea
                rows={2}
                maxLength={2000}
                value={notes}
                disabled={locked}
                onChange={(event) => setNotes(event.target.value)}
                placeholder='Notes for this allocation (optional)...'
                className={`mt-3 w-full rounded-md border px-3 py-2 text-sm outline-none focus:border-emerald-600 disabled:bg-slate-100 ${errors.notes ? "border-red-500" : "border-slate-300"}`}
              />
              {errors.notes && <p className='mt-1 text-xs text-red-500'>{errors.notes}</p>}
            </Panel>
            <div className='grid grid-cols-1 gap-2 sm:grid-cols-3 lg:flex'>
              <button type='button' onClick={() => load(applied)} disabled={Boolean(busy) || loading} className='flex h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60'>
                <RotateCcw className='h-4 w-4' />
                Reset
              </button>
              <button type='button' onClick={saveDraft} disabled={locked} className='flex h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60'>
                <Save className='h-4 w-4' />
                {busy === "draft" ? "Saving..." : "Save Draft"}
              </button>
              <button type='button' onClick={submit} disabled={locked} className='flex h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md bg-emerald-700 px-6 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60'>
                <Send className='h-4 w-4' />
                {busy === "submit" ? "Submitting..." : "Submit for Approval"}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default MonthlyAllocation;
