import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { ArrowLeft, BarChart3, CalendarDays, Download, FileText, Info, Layers, Paperclip, PencilLine, Pencil, PieChart as PieIcon, Plus, RotateCcw, Save, Send, Trash2, Upload, X } from "lucide-react";
import Select from "../../components/common/Select";
import ErrorState from "../../components/common/ErrorState";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { api, isNoChanges } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { useFinancialYears } from "../../lib/useFinancialYears";
import { useBudgetPairs } from "../../lib/useBudgetPairs";
import { taka, takaDigits } from "../../lib/money";
import { methodPercents, monthAmounts, percentTotal, round2 } from "../../lib/budgetMath";
import { plannedLine } from "../../lib/plannedLine";
import { usePlannedBudgetLists } from "../../lib/usePlannedBudgetLists";
import budgetEntryData from "../../data/Budget/budgetEntryData";

const DOC_TYPE = "DEPARTMENT_BUDGET";
const ATTACHMENT_MIME = ["application/pdf", "image/jpeg", "image/png", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"];

const boxClass = (error) =>
  `h-10 w-full rounded-md border bg-white px-3 text-sm outline-none focus:border-emerald-600 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600 ${error ? "border-red-500" : "border-slate-300"}`;
const readOnlyBox = "flex h-10 w-full items-center rounded-md border border-slate-200 bg-slate-100 px-3 text-sm text-slate-600";

const EMPTY = { budgetName: "", financialYear: "", estate: "", department: "", costCenter: "ALL_DIVISIONS", category: "OPEX", justification: "", remarks: "" };
const emptyLine = (method, seasonal) => ({ head: "", subHead: "", unit: "", annualAmount: "", allocationMethod: method, monthPercents: methodPercents(method, seasonal) });

const FieldError = ({ message }) => (message ? <p className='mt-1 text-xs text-red-500'>{message}</p> : null);

// The label fills the spare height of its grid row, so the boxes in a row line up even when a long label wraps.
const Field = ({ label, required, optional, error, children }) => (
  <div className='flex flex-col'>
    <label className='mb-1 flex flex-1 items-end text-xs font-semibold text-slate-700'>
      <span>
        {label} {required && <span className='text-red-500'>*</span>}
        {optional && <span className='font-normal text-slate-500'>(Optional)</span>}
      </span>
    </label>
    {children}
    <FieldError message={error} />
  </div>
);

const Card = ({ icon: Icon, title, action, children, className = "" }) => (
  <section className={`rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>
    <div className='flex flex-wrap items-center justify-between gap-2 rounded-t-xl bg-emerald-50/70 px-4 py-2.5'>
      <h3 className='flex items-center gap-2 text-base font-bold text-slate-900'>
        <Icon className='h-5 w-5 text-emerald-700' />
        {title}
      </h3>
      {action}
    </div>
    <div className='p-4'>{children}</div>
  </section>
);

const BudgetEntry = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const savedId = searchParams.get("id");

  const [form, setForm] = useState(EMPTY);
  const [lines, setLines] = useState([]);
  const [line, setLine] = useState(null); // the Budget Line Details inputs
  const [editingIndex, setEditingIndex] = useState(null); // the added line being changed in the inputs
  const [lineErrors, setLineErrors] = useState({});
  const [viewing, setViewing] = useState(null); // line index shown in the View Allocation popup
  const [removing, setRemoving] = useState(null);
  const [attachments, setAttachments] = useState([]);
  const [newFiles, setNewFiles] = useState([]);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState("");
  const [formKey, setFormKey] = useState(0); // a new entry after a save
  const loadedFor = useRef(null);
  const fileInput = useRef(null);

  // =========================================================
  // DATA
  // =========================================================

  const options = useApi(() => api.get("/department-budgets/filter-options"), []);
  // RP1-292 the estate's own years; the year follows the estate.
  const years = useFinancialYears(form.estate, { requireEstate: true, year: form.financialYear, setYear: (value) => setForm((current) => ({ ...current, financialYear: value })), mode: "filter", enabled: !savedId });
  const estates = useApi(() => api.get("/options/estates"), []);
  // Only estates and years with an Approved annual budget: a department budget lives inside one.
  const approvedBudgets = useBudgetPairs({ status: "APPROVED" });
  const subHeads = useApi(() => (line?.head ? api.get("/options/budget-sub-heads", { head: line.head }) : Promise.resolve([])), [line?.head]);
  const allSubHeads = useApi(() => api.get("/options/budget-sub-heads"), []);
  const costCenters = useApi(() => (form.estate ? api.get("/options/budget-cost-centers", { estate: form.estate }) : Promise.resolve([])), [form.estate]);
  const saved = useApi(() => (savedId ? api.get(`/department-budgets/${savedId}`) : Promise.resolve(null)), [savedId, formKey]);
  // The Approved annual budget of the estate and year (one per estate and year) holds this entry.
  const annual = useApi(
    () => (form.estate && form.financialYear ? api.get("/options/budgets", { estate: form.estate, financialYear: form.financialYear, status: "APPROVED" }) : Promise.resolve([])),
    [form.estate, form.financialYear],
  );
  const record = saved.data;
  const annualBudget = record ? { value: record.budget, label: record.annualBudgetCode } : annual.data?.[0];
  const code = useApi(() => (record || !annualBudget?.value ? Promise.resolve(null) : api.get("/department-budgets/next-code", { budget: annualBudget.value })), [record?.id, annualBudget?.value]);
  // The annual budget's own lines: picking a Budget Head fills Annual Amount, Unit and Allocation Method from them.
  const annualLines = useApi(
    () => (annualBudget?.value ? api.get(`/budgets/${annualBudget.value}`).then((result) => result?.lines ?? []).catch(() => []) : Promise.resolve([])),
    [annualBudget?.value],
  );

  const opts = options.data ?? {};
  const seasonal = opts.seasonalPercents;
  const defaultMethod = opts.defaultAllocationMethod ?? "EQUAL";
  const editable = !record || record.editable !== false;
  const disabled = !editable || Boolean(busy);

  // RP1-284 only what the annual budget planned can be picked; what stops fitting is cleared.
  const planned = usePlannedBudgetLists({
    budget: annualBudget?.value,
    department: form.department,
    category: form.category,
    head: line?.head,
    exclude: record?.id,
    fallbackDepartments: opts.departments,
    fallbackCategories: opts.categories,
    active: editable,
    keepCategory: lines.length > 0, // the added lines are of this category
    pickFirstCategory: true, // Budget Category is read-only: it follows what the annual budget planned
    plannedOnly: true, // only the heads the Approved annual budget planned (none until it is known)
    onDepartment: (value) => set("department", value),
    onCategory: (value) => set("category", value),
    onHead: () => setLine((current) => ({ ...current, head: "", subHead: "", unit: "" })),
  });
  const heads = { data: planned.heads };

  // A new entry: the estate is picked by the user (Select Estate); the year then follows it (RP1-292).

  useEffect(() => {
    if (!line && options.data) setLine(emptyLine(defaultMethod, seasonal));
  }, [line, options.data, defaultMethod, seasonal]);

  // A saved entry fills the form once.
  useEffect(() => {
    if (!record || loadedFor.current === record.id + record.updatedAt) return;
    loadedFor.current = record.id + record.updatedAt;
    setForm({
      budgetName: record.budgetName ?? "",
      financialYear: record.financialYear ?? "",
      estate: record.estate ?? "",
      department: record.department ?? "",
      costCenter: record.costCenter ?? "ALL_DIVISIONS",
      category: record.category ?? "OPEX",
      justification: record.justification ?? "",
      remarks: record.remarks ?? "",
    });
    setLines(
      (record.lines ?? []).map((item) => ({
        head: item.head,
        subHead: item.subHead ?? "",
        unit: item.unit ?? "",
        annualAmount: String(item.annualAmount ?? ""),
        allocationMethod: item.allocationMethod,
        monthPercents: (item.monthPercents ?? []).map(Number),
      })),
    );
    setAttachments((record.attachments ?? []).map((id, index) => ({ id, url: record.attachmentsUrl?.[index] ?? null, name: record.attachmentsName?.[index] ?? `File ${index + 1}` })));
    setNewFiles([]);
  }, [record]);

  // Budget Name is read-only: a new entry is named after the approved annual budget of the estate and year (and the
  // department once picked), e.g. "budge-26 – Agriculture". No approved annual budget: the name is empty.
  const annualName = annualBudget?.label ? annualBudget.label.split(" — ").slice(1).join(" — ") || annualBudget.label : "";
  const departmentName = (opts.departments ?? []).find((item) => String(item.value) === String(form.department))?.label ?? "";
  // While the estate / year lookup runs, the old annual budget is still on screen: wait for the new answer.
  const annualLoading = annual.loading;
  useEffect(() => {
    if (record || annualLoading) return;
    // No approved annual budget for this estate and year: the name filled in for the previous one is cleared.
    const name = annualName ? (departmentName ? `${annualName} – ${departmentName}` : annualName).slice(0, 150) : "";
    setForm((current) => (current.budgetName === name ? current : { ...current, budgetName: name }));
    setErrors((current) => (current.budgetName ? { ...current, budgetName: undefined } : current));
  }, [record, annualLoading, annualName, departmentName, formKey]);

  // =========================================================
  // LABELS AND TOTALS
  // =========================================================

  const labelOf = (list, value) => (list ?? []).find((item) => String(item.value) === String(value))?.label;
  const headLabel = (value) => labelOf(heads.data, value) ?? record?.lines?.find((item) => item.head === value)?.headLabel ?? value;
  const subHeadLabel = (value) => labelOf(allSubHeads.data, value) ?? (value || "-");
  const unitLabel = (value) => labelOf(opts.units, value) ?? (value || "-");
  const linePercents = (item) => (item.monthPercents?.length === 12 ? item.monthPercents : methodPercents(item.allocationMethod, seasonal));
  const lineAmounts = (item) => monthAmounts(Number(item.annualAmount) || 0, linePercents(item).map(Number));

  const summary = useMemo(() => {
    const annualAmount = round2(lines.reduce((sum, item) => sum + (Number(item.annualAmount) || 0), 0));
    const monthlyTotal = round2(lines.reduce((sum, item) => sum + lineAmounts(item).reduce((total, value) => total + value, 0), 0));
    return { annualAmount, monthlyTotal, allocationPercent: annualAmount > 0 ? round2((monthlyTotal / annualAmount) * 100) : 0 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, seasonal]);

  // The inputs' line, else the last added one, is the one in Monthly Allocation and the donut.
  const shown = line && (line.head || Number(line.annualAmount) > 0) ? line : (lines[lines.length - 1] ?? line);
  const shownPercents = shown ? linePercents(shown) : [];
  const shownTotal = percentTotal(shownPercents);

  // =========================================================
  // EDITING
  // =========================================================

  const set = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  const setLineValue = (key, value) => {
    setLine((current) => {
      const next = { ...current, [key]: value };
      if (key === "head") {
        next.subHead = "";
        const option = (heads.data ?? []).find((item) => item.value === value);
        next.unit = option?.defaultUnit ?? "";
        Object.assign(next, plannedLine({ head: value, department: form.department, option, annualLines: annualLines.data, seasonal }));
      }
      if (key === "allocationMethod" && value !== "MANUAL") next.monthPercents = methodPercents(value, seasonal);
      return next;
    });
    setLineErrors((current) => ({ ...current, [key]: undefined }));
  };

  // Typing a month's % keeps the method; Equal and Seasonal % can be changed by hand too (the total must be 100).
  const setPercent = (month, value) => {
    setLine((current) => {
      const percents = [...linePercents(current)];
      percents[month] = value;
      return { ...current, monthPercents: percents };
    });
    setLineErrors((current) => ({ ...current, monthPercents: undefined }));
  };

  const clearLine = () => {
    setLine(emptyLine(defaultMethod, seasonal));
    setEditingIndex(null);
    setLineErrors({});
  };

  const addLine = () => {
    const problems = {};
    if (!line.head) problems.head = "Budget Head is required";
    if (!(Number(line.annualAmount) > 0)) problems.annualAmount = "Must be more than 0.";
    if (!line.allocationMethod) problems.allocationMethod = "Allocation Method is required";
    if (Math.abs(percentTotal(linePercents(line)) - 100) > 0.01) problems.monthPercents = `The 12 monthly % must add up to 100 (now ${percentTotal(linePercents(line))}).`;
    if (Object.keys(problems).length) {
      setLineErrors(problems);
      return toast.error("Please correct the highlighted line fields.");
    }
    const item = { ...line, monthPercents: linePercents(line).map(Number) };
    const name = (heads.data ?? []).find((head) => head.value === line.head)?.label ?? "Line";
    // The line is only on the page until Save Draft or Submit.
    toast.success(editingIndex === null ? `${name} added to Budget Lines.` : `Line ${editingIndex + 1} updated.`);
    if (editingIndex === null) setLines((current) => [...current, item]);
    else {
      setLines((current) => current.map((value, index) => (index === editingIndex ? item : value)));
      setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith(`lines.${editingIndex}.`))));
    }
    clearLine();
  };

  const editLine = (index) => {
    setLine({ ...lines[index], monthPercents: linePercents(lines[index]) });
    setEditingIndex(index);
    setLineErrors({});
  };

  const removeLine = () => {
    setLines((current) => current.filter((_, index) => index !== removing));
    toast.success("Line removed.");
    if (editingIndex === removing) clearLine();
    setErrors({});
    setRemoving(null);
  };

  // =========================================================
  // ATTACHMENTS
  // =========================================================

  const maxFiles = 10;
  const maxMb = 10;
  const pickFiles = (event) => {
    const picked = [...(event.target.files ?? [])];
    event.target.value = "";
    const accepted = [];
    for (const file of picked) {
      if (!ATTACHMENT_MIME.includes(file.type)) toast.error(`${file.name}: use PDF, Excel (.xlsx), JPG or PNG.`);
      else if (file.size > maxMb * 1024 * 1024) toast.error(`${file.name}: must be ${maxMb} MB or smaller.`);
      else accepted.push(file);
    }
    if (attachments.length + newFiles.length + accepted.length > maxFiles) return toast.error(`At most ${maxFiles} attachments.`);
    setNewFiles((current) => [...current, ...accepted]);
    setErrors((current) => ({ ...current, attachments: undefined }));
  };

  // =========================================================
  // SAVE / SUBMIT
  // =========================================================

  const showError = (error) => {
    const fields = error?.fields ?? {};
    setErrors(fields);
    toast.error(fields.status ?? fields.submit ?? fields.budget ?? error?.message ?? "Something went wrong");
  };

  const persist = async () => {
    const uploaded = [];
    for (const file of newFiles) uploaded.push((await api.upload(file)).id);
    const body = {
      budgetName: form.budgetName.trim(),
      budget: annualBudget?.value ?? "",
      department: form.department,
      costCenter: form.costCenter,
      category: form.category,
      justification: form.justification.trim(),
      remarks: form.remarks.trim(),
      attachments: [...attachments.map((file) => file.id), ...uploaded],
      lines: lines.map((item) => ({
        head: item.head,
        subHead: item.subHead || null,
        unit: item.unit || null,
        annualAmount: Number(item.annualAmount),
        allocationMethod: item.allocationMethod,
        monthPercents: linePercents(item).map((value) => (value === "" ? null : Number(value))),
      })),
    };
    // An unchanged saved draft is already saved (the backend refuses an edit that changes nothing).
    const result = savedId ? await api.put(`/department-budgets/${savedId}`, body).catch((error) => (isNoChanges(error) ? null : Promise.reject(error))) : await api.post("/department-budgets", body);
    if (uploaded.length) {
      setNewFiles([]);
      setAttachments((current) => [...current, ...uploaded.map((id, index) => ({ id, url: null, name: newFiles[index]?.name ?? "File" }))]);
    }
    return result?.id ?? savedId;
  };

  // After a save: the list (once the Department Budget page exists), else a new empty entry.
  const done = () => {
    if (budgetEntryData.listReady) return navigate(budgetEntryData.listPath);
    loadedFor.current = null;
    setForm((current) => ({ ...EMPTY, financialYear: current.financialYear, estate: current.estate }));
    setLines([]);
    setAttachments([]);
    setNewFiles([]);
    setErrors({});
    clearLine();
    setFormKey((key) => key + 1);
    if (savedId) navigate(budgetEntryData.path, { replace: true });
  };

  const saveDraft = async () => {
    setBusy("draft");
    try {
      await persist();
      toast.success("Budget entry saved as draft!");
      done();
    } catch (error) {
      showError(error);
    } finally {
      setBusy("");
    }
  };

  const submit = async () => {
    // Nothing to approve without a line: say so, without saving.
    if (lines.length === 0) return toast.error("Add at least one budget line before submitting.");
    setBusy("submit");
    let id = savedId;
    try {
      id = await persist();
      await api.post(`/budget-workflow/${DOC_TYPE}/${id}/submit`, {});
      toast.success("Budget entry submitted for approval!");
      done();
    } catch (error) {
      // Saved but not submitted (e.g. over the department limit): keep working on the saved draft.
      if (id && id !== savedId) navigate(`${budgetEntryData.path}?id=${id}`, { replace: true });
      showError(error);
    } finally {
      setBusy("");
    }
  };

  // =========================================================
  // RENDER
  // =========================================================

  if (savedId && saved.error && !record) return <ErrorState message={saved.error.message} onRetry={saved.reload} />;
  if ((savedId && !record) || !line) return <div className='h-96 animate-pulse rounded-xl bg-slate-100' />;

  const noAnnual = !record && form.estate && form.financialYear && !annual.loading && !annualBudget;
  const lineError = (index) => Object.entries(errors).find(([key]) => key.startsWith(`lines.${index}.`))?.[1];
  const optionList = (items) =>
    (items ?? []).map((item) => (
      <option key={String(item.value)} value={String(item.value)}>
        {item.label}
      </option>
    ));
  // A saved entry keeps showing its value even when the annual budget no longer plans it.
  // The read-only fields fill in once the estate and year find the annual budget (a saved entry shows its own).
  const showCategory = Boolean(record || lines.length > 0 || annualBudget);
  const withCurrent = (items, value, all) => (!value || (items ?? []).some((item) => String(item.value) === String(value)) ? items : [...(items ?? []), ...(all ?? []).filter((item) => String(item.value) === String(value))]);
  const donut = shownPercents.map((value, index) => ({ name: budgetEntryData.monthShort[index], value: Number(value) || 0 }));
  const viewLine = viewing === null ? null : lines[viewing];

  return (
    <div className='w-full space-y-4'>
      {/* =====================================================
          HEADER BANNER
      ====================================================== */}

      <div className='flex flex-col gap-3 rounded-xl border border-blue-100 bg-gradient-to-r from-blue-50 via-white to-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between'>
        <div className='flex items-center gap-3'>
          <span className='flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600'>
            <PencilLine className='h-7 w-7' />
          </span>
          <div>
            <h2 className='text-xl font-bold text-blue-900'>{budgetEntryData.title}</h2>
            <p className='text-sm text-slate-600'>{budgetEntryData.subtitle}</p>
          </div>
        </div>
        <div className='flex flex-col gap-2 sm:flex-row'>
          {budgetEntryData.listReady && (
            <button
              type='button'
              onClick={() => navigate(budgetEntryData.listPath)}
              className='flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50'
            >
              <ArrowLeft className='h-4 w-4' />
              Back to List
            </button>
          )}
          {editable && (
            <>
              <button
                type='button'
                onClick={saveDraft}
                disabled={disabled || noAnnual}
                className='flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60'
              >
                <Save className='h-4 w-4' />
                {busy === "draft" ? "Saving..." : "Save Draft"}
              </button>
              <button
                type='button'
                onClick={submit}
                disabled={disabled || noAnnual}
                className='flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60'
              >
                <Send className='h-4 w-4' />
                {busy === "submit" ? "Submitting..." : "Submit for Approval"}
              </button>
            </>
          )}
        </div>
      </div>

      {!editable && (
        <p className='rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800'>
          This entry is {record?.statusLabel}: it can only be viewed here.
        </p>
      )}

      <div className='grid grid-cols-1 gap-4 xl:grid-cols-[1fr_22rem]'>
        {/* =====================================================
            LEFT: HEADER / LINE / MONTHS / LINES
        ====================================================== */}

        <div className='min-w-0 space-y-4'>
          <Card icon={Info} title='Budget Header Information'>
            <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4'>
              <Field label='Budget Code'>
                <div className={readOnlyBox}>{record?.code ?? code.data?.code ?? "-"}</div>
              </Field>
              <Field label='Estate' required error={errors.estate}>
                <Select value={form.estate} disabled={disabled || Boolean(record)} onChange={(event) => set("estate", event.target.value)} className={`${boxClass(errors.estate)} cursor-pointer`}>
                  <option value=''>Select Estate</option>
                  {optionList(approvedBudgets.estates(estates.data, form.estate))}
                </Select>
              </Field>
              <Field label='Financial Year' required error={errors.financialYear}>
                <Select value={form.financialYear} disabled={disabled || Boolean(record) || !form.estate} onChange={(event) => set("financialYear", event.target.value)} className={`${boxClass(errors.financialYear)} cursor-pointer`}>
                  <option value=''>{form.estate ? "Select Financial Year" : "Select an estate first"}</option>
                  {optionList(approvedBudgets.years(years.formYears(form.financialYear), form.estate, form.financialYear))}
                </Select>
              </Field>
              <Field label='Budget Name' required error={errors.budgetName}>
                <div title={form.budgetName || undefined} className={`${readOnlyBox} truncate ${errors.budgetName ? "border-red-500" : ""}`}>{form.budgetName || "-"}</div>
              </Field>
              {/* Read-only: the planned category of the department (fixed once a line is added). */}
              <Field label='Budget Category' required error={errors.category}>
                <div className={`${readOnlyBox} ${errors.category ? "border-red-500" : ""}`}>{showCategory ? (labelOf(planned.categories, form.category) ?? labelOf(opts.categories, form.category) ?? (form.category || "-")) : "-"}</div>
              </Field>
              <Field label='Department' required error={errors.department}>
                <Select value={form.department} disabled={disabled} onChange={(event) => set("department", event.target.value)} className={`${boxClass(errors.department)} cursor-pointer`}>
                  <option value=''>Select Department</option>
                  {optionList(withCurrent(planned.departments, form.department, opts.departments))}
                </Select>
              </Field>
              <Field label='Division / Cost Center' required error={errors.costCenter}>
                <Select value={form.costCenter} disabled={disabled} onChange={(event) => set("costCenter", event.target.value)} className={`${boxClass(errors.costCenter)} cursor-pointer`}>
                  {optionList(costCenters.data)}
                </Select>
              </Field>
            </div>
            {annualBudget && <p className='mt-3 text-xs text-slate-600'>Inside the approved annual budget {annualBudget.label}.</p>}
            {noAnnual && <p className='mt-3 rounded-md bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700'>No approved annual budget for this estate and financial year. Approve one in Annual Budget Planning first.</p>}
            {lines.length > 0 && editable && <p className='mt-2 text-xs text-slate-500'>Budget Category is fixed once a line is added (the lines are {form.category}).</p>}
            <FieldError message={errors.budget} />
          </Card>

          <Card
            icon={Layers}
            title='Budget Line Details'
            action={
              editable && (
                <div className='flex gap-2'>
                  <button type='button' onClick={addLine} disabled={disabled} className='flex h-9 cursor-pointer items-center gap-1.5 rounded-md bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50'>
                    <Plus className='h-4 w-4' />
                    {editingIndex === null ? "Add Line" : "Update Line"}
                  </button>
                  <button type='button' onClick={clearLine} disabled={disabled} className='flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50'>
                    <RotateCcw className='h-4 w-4' />
                    Clear
                  </button>
                </div>
              )
            }
          >
            <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_1.2fr_0.8fr_1fr_1.2fr]'>
              <Field label='Budget Head' required error={lineErrors.head}>
                <Select value={line.head} disabled={disabled || !annualBudget} onChange={(event) => setLineValue("head", event.target.value)} className={`${boxClass(lineErrors.head)} cursor-pointer`}>
                  <option value=''>{annualBudget ? "Select Budget Head" : "Select Estate and Financial Year first"}</option>
                  {optionList(heads.data)}
                </Select>
              </Field>
              <Field label='Sub Head' error={lineErrors.subHead}>
                <Select value={line.subHead} disabled={disabled || !line.head} onChange={(event) => setLineValue("subHead", event.target.value)} className={`${boxClass(lineErrors.subHead)} cursor-pointer`}>
                  <option value=''>Select Sub Head</option>
                  {optionList(subHeads.data)}
                </Select>
              </Field>
              <Field label='Unit' optional error={lineErrors.unit}>
                <Select value={line.unit} disabled={disabled} onChange={(event) => setLineValue("unit", event.target.value)} className={`${boxClass(lineErrors.unit)} cursor-pointer`}>
                  <option value=''>-</option>
                  {optionList(opts.units)}
                </Select>
              </Field>
              <Field label='Annual Amount (৳)' required error={lineErrors.annualAmount}>
                <input type='number' min='0' step='any' value={line.annualAmount} disabled={disabled} onChange={(event) => setLineValue("annualAmount", event.target.value)} placeholder='e.g. 1200000' className={boxClass(lineErrors.annualAmount)} />
              </Field>
              <Field label='Allocation Method' required error={lineErrors.allocationMethod}>
                <Select value={line.allocationMethod} disabled={disabled} onChange={(event) => setLineValue("allocationMethod", event.target.value)} className={`${boxClass(lineErrors.allocationMethod)} cursor-pointer`}>
                  {optionList(opts.allocationMethods)}
                </Select>
              </Field>
            </div>
            {editingIndex !== null && <p className='mt-2 text-xs font-semibold text-blue-700'>Changing line {editingIndex + 1}: press Update Line to keep the change, or Clear.</p>}
          </Card>

          <Card icon={CalendarDays} title='Monthly Allocation'>
            <div className='overflow-x-auto'>
              <table className='w-full min-w-[860px] text-sm'>
                <thead>
                  <tr className='text-xs font-semibold text-slate-700'>
                    <th className='w-24' />
                    {budgetEntryData.monthShort.map((month) => (
                      <th key={month} className='px-1 py-1.5 text-center'>
                        {month} (%)
                      </th>
                    ))}
                    <th className='px-2 py-1.5 text-center font-bold text-slate-900'>Total</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className='py-1.5 text-xs font-semibold text-slate-700'>Allocation %</td>
                    {linePercents(line).map((value, index) => (
                      <td key={index} className='px-1 py-1.5'>
                        <input
                          type='number'
                          min='0'
                          max='100'
                          step='0.01'
                          aria-label={`${budgetEntryData.monthNames[index]} %`}
                          value={value ?? ""}
                          disabled={disabled}
                          onChange={(event) => setPercent(index, event.target.value)}
                          className='h-9 w-full rounded-md border border-slate-300 px-1 text-center text-sm outline-none focus:border-emerald-600 disabled:bg-slate-100'
                        />
                      </td>
                    ))}
                    <td className={`px-2 py-1.5 text-center font-bold ${Math.abs(percentTotal(linePercents(line)) - 100) > 0.01 ? "bg-red-50 text-red-700" : "bg-emerald-50 text-slate-900"}`}>{percentTotal(linePercents(line)).toFixed(2)}%</td>
                  </tr>
                  <tr>
                    <td className='py-1.5 text-xs font-semibold text-slate-700'>Amount (৳)</td>
                    {lineAmounts(line).map((value, index) => (
                      <td key={index} className='px-1 py-1.5 text-center text-xs text-slate-700'>
                        {takaDigits(value)}
                      </td>
                    ))}
                    <td className='bg-emerald-50 px-2 py-1.5 text-center font-bold text-slate-900'>{takaDigits(lineAmounts(line).reduce((sum, value) => sum + value, 0))}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <FieldError message={lineErrors.monthPercents} />
          </Card>

          <Card icon={BarChart3} title='Budget Lines (Added)'>
            <div className='overflow-x-auto'>
              <table className='w-full min-w-[760px] text-left text-sm'>
                <thead>
                  <tr className='bg-slate-50 text-xs font-bold text-slate-800'>
                    <th className='px-3 py-2.5'>#</th>
                    <th className='px-3 py-2.5'>Budget Head</th>
                    <th className='px-3 py-2.5'>Sub Head</th>
                    <th className='px-3 py-2.5'>Category</th>
                    <th className='px-3 py-2.5'>Unit</th>
                    <th className='px-3 py-2.5 text-right'>Annual Amount (৳)</th>
                    <th className='px-3 py-2.5'>Monthly Allocation (৳)</th>
                    {editable && <th className='px-3 py-2.5 text-center'>Action</th>}
                  </tr>
                </thead>
                <tbody className='divide-y divide-slate-100'>
                  {lines.length === 0 ? (
                    <tr>
                      <td colSpan={editable ? 8 : 7} className='px-3 py-8 text-center text-sm text-slate-500'>
                        No lines yet. Fill in Budget Line Details and press Add Line.
                      </td>
                    </tr>
                  ) : (
                    lines.map((item, index) => {
                      const problem = lineError(index);
                      return (
                        <tr key={index} className={`${editingIndex === index ? "bg-blue-50/60" : ""} ${problem ? "bg-red-50/60" : ""}`}>
                          <td className='px-3 py-2.5'>{index + 1}</td>
                          <td className='px-3 py-2.5 font-medium text-slate-900'>
                            {headLabel(item.head)}
                            {problem && <p className='text-xs font-normal text-red-600'>{problem}</p>}
                          </td>
                          <td className='px-3 py-2.5'>{subHeadLabel(item.subHead)}</td>
                          <td className='px-3 py-2.5'>
                            <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${budgetEntryData.categoryPill[form.category] ?? "bg-slate-100 text-slate-600"}`}>{form.category}</span>
                          </td>
                          <td className='px-3 py-2.5'>{unitLabel(item.unit)}</td>
                          <td className='px-3 py-2.5 text-right font-semibold'>{takaDigits(item.annualAmount)}</td>
                          <td className='px-3 py-2.5'>
                            <button type='button' onClick={() => setViewing(index)} className='flex cursor-pointer items-center gap-1.5 rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100'>
                              <CalendarDays className='h-3.5 w-3.5' />
                              View Allocation
                            </button>
                          </td>
                          {editable && (
                            <td className='px-3 py-2.5'>
                              <div className='flex justify-center gap-2'>
                                <button type='button' title='Edit' disabled={disabled} onClick={() => editLine(index)} className='cursor-pointer text-blue-600 hover:text-blue-800 disabled:opacity-40'>
                                  <Pencil className='h-4 w-4' />
                                </button>
                                <button type='button' title='Remove' disabled={disabled} onClick={() => setRemoving(index)} className='cursor-pointer text-red-500 hover:text-red-700 disabled:opacity-40'>
                                  <Trash2 className='h-4 w-4' />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
                <tfoot>
                  <tr className='bg-emerald-50 font-bold text-slate-900'>
                    <td className='px-3 py-3' colSpan={5}>
                      Total Annual Amount
                    </td>
                    <td className='px-3 py-3 text-right'>{takaDigits(summary.annualAmount)}</td>
                    <td colSpan={editable ? 2 : 1} />
                  </tr>
                </tfoot>
              </table>
            </div>
            <FieldError message={errors.lines} />
          </Card>
        </div>

        {/* =====================================================
            RIGHT: SUMMARY / DONUT / JUSTIFICATION / ATTACHMENTS
        ====================================================== */}

        <div className='space-y-4'>
          <Card icon={BarChart3} title='Budget Summary (This Entry)'>
            <dl className='space-y-2 text-sm'>
              <div className='flex justify-between gap-2 rounded-md bg-slate-50 px-3 py-2'>
                <dt className='font-semibold text-slate-700'>Annual Amount</dt>
                <dd className='font-bold text-slate-900'>{taka(summary.annualAmount)}</dd>
              </div>
              <div className='flex justify-between gap-2 rounded-md bg-slate-50 px-3 py-2'>
                <dt className='font-semibold text-slate-700'>Monthly Total</dt>
                <dd className='font-bold text-slate-900'>{taka(summary.monthlyTotal)}</dd>
              </div>
              <div className='flex items-center justify-between gap-2 rounded-md bg-slate-50 px-3 py-2'>
                <dt className='font-semibold text-slate-700'>Allocation %</dt>
                <dd className={`rounded-md px-3 py-0.5 font-bold ${Math.abs(summary.allocationPercent - 100) > 0.01 && lines.length ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-800"}`}>{summary.allocationPercent.toFixed(2)}%</dd>
              </div>
            </dl>
            {record && (
              <p className='mt-3 text-xs text-slate-600'>
                Status:{" "}
                <span className={`rounded px-2 py-0.5 font-semibold ${budgetEntryData.statusBadge[record.status] ?? ""}`}>{record.statusLabel}</span>
              </p>
            )}
          </Card>

          <Card icon={PieIcon} title='Budget Allocation Overview'>
            {!shown || !(Number(shown.annualAmount) > 0) ? (
              <p className='py-8 text-center text-sm text-slate-500'>Enter an annual amount to see its monthly split.</p>
            ) : (
              <div className='grid grid-cols-[1fr_auto] items-center gap-2'>
                <div className='relative h-48'>
                  <ResponsiveContainer width='100%' height='100%'>
                    <PieChart>
                      <Pie data={donut} dataKey='value' nameKey='name' innerRadius='58%' outerRadius='95%' paddingAngle={1} isAnimationActive={false}>
                        {donut.map((item, index) => (
                          <Cell key={item.name} fill={budgetEntryData.monthColors[index]} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                  <div className='pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center'>
                    <span className='text-base font-bold text-slate-900'>{taka(shown.annualAmount)}</span>
                    <span className='max-w-24 truncate text-xs text-slate-600'>{shown.head ? headLabel(shown.head) : ""}</span>
                  </div>
                </div>
                <ul className='space-y-0.5 text-xs text-slate-700'>
                  {donut.map((item, index) => (
                    <li key={item.name} className='flex items-center gap-1.5'>
                      <span className='h-3 w-3 rounded-sm' style={{ backgroundColor: budgetEntryData.monthColors[index] }} />
                      {item.name} – {item.value.toFixed(1)}%
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {shown && Math.abs(shownTotal - 100) > 0.01 && Number(shown.annualAmount) > 0 && <p className='mt-2 text-xs text-red-600'>The 12 monthly % add up to {shownTotal}%, not 100%.</p>}
          </Card>

          <Card icon={FileText} title='Justification & Remarks'>
            <Field label='Budget Justification' error={errors.justification}>
              <textarea
                rows={3}
                maxLength={2000}
                value={form.justification}
                disabled={disabled}
                onChange={(event) => set("justification", event.target.value)}
                placeholder='Why this budget is needed...'
                className={`w-full rounded-md border px-3 py-2 text-sm outline-none focus:border-emerald-600 disabled:bg-slate-100 ${errors.justification ? "border-red-500" : "border-slate-300"}`}
              />
            </Field>
            <div className='mt-3'>
              <Field label='Remarks' optional error={errors.remarks}>
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={form.remarks}
                  disabled={disabled}
                  onChange={(event) => set("remarks", event.target.value)}
                  placeholder='Any other remarks...'
                  className={`w-full rounded-md border px-3 py-2 text-sm outline-none focus:border-emerald-600 disabled:bg-slate-100 ${errors.remarks ? "border-red-500" : "border-slate-300"}`}
                />
              </Field>
            </div>
          </Card>

          <Card icon={Paperclip} title='Attachments'>
            <div className='space-y-2'>
              {attachments.map((file) => (
                <div key={file.id} className='flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-sm'>
                  <FileText className='h-4 w-4 shrink-0 text-red-500' />
                  <span className='min-w-0 flex-1 truncate'>{file.name}</span>
                  {file.url && (
                    <a href={file.url} target='_blank' rel='noreferrer' title='Download' className='text-slate-500 hover:text-emerald-700'>
                      <Download className='h-4 w-4' />
                    </a>
                  )}
                  {editable && (
                    <button type='button' title='Remove' disabled={disabled} onClick={() => setAttachments((current) => current.filter((item) => item.id !== file.id))} className='cursor-pointer text-red-500 hover:text-red-700'>
                      <Trash2 className='h-4 w-4' />
                    </button>
                  )}
                </div>
              ))}
              {newFiles.map((file, index) => (
                <div key={`${file.name}-${index}`} className='flex items-center gap-2 rounded-md border border-dashed border-emerald-300 px-3 py-2 text-sm'>
                  <Upload className='h-4 w-4 shrink-0 text-emerald-600' />
                  <span className='min-w-0 flex-1 truncate'>{file.name}</span>
                  <button type='button' title='Remove' disabled={disabled} onClick={() => setNewFiles((current) => current.filter((_, i) => i !== index))} className='cursor-pointer text-red-500 hover:text-red-700'>
                    <X className='h-4 w-4' />
                  </button>
                </div>
              ))}
              {attachments.length + newFiles.length === 0 && !editable && <p className='text-sm text-slate-500'>No attachments.</p>}
              {editable && (
                <>
                  <button
                    type='button'
                    disabled={disabled || attachments.length + newFiles.length >= maxFiles}
                    onClick={() => fileInput.current?.click()}
                    className='flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50'
                  >
                    <Plus className='h-4 w-4' />
                    Add Attachment
                  </button>
                  <input ref={fileInput} type='file' multiple accept='.pdf,.xlsx,.jpg,.jpeg,.png' className='hidden' onChange={pickFiles} />
                  <p className='text-xs text-slate-500'>
                    PDF, XLSX, JPG or PNG, up to {maxMb} MB each, at most {maxFiles} files.
                  </p>
                </>
              )}
            </div>
            <FieldError message={errors.attachments} />
          </Card>
        </div>
      </div>

      {/* =====================================================
          VIEW ALLOCATION POPUP
      ====================================================== */}

      {viewLine && (
        <div className='fixed inset-0 z-[9999] flex items-start justify-center overflow-y-auto bg-black/40 px-4 py-6' onMouseDown={(event) => event.target === event.currentTarget && setViewing(null)}>
          <div role='dialog' aria-modal='true' className='w-full max-w-md overflow-hidden rounded-xl bg-white shadow-2xl'>
            <div className='flex items-center justify-between bg-emerald-800 px-5 py-3.5 text-white'>
              <h2 className='text-lg font-bold'>
                {headLabel(viewLine.head)}
                {viewLine.subHead ? ` – ${subHeadLabel(viewLine.subHead)}` : ""}
              </h2>
              <button type='button' onClick={() => setViewing(null)} aria-label='Close' title='Close' className='flex h-8 w-8 cursor-pointer items-center justify-center rounded-md hover:bg-white/15'>
                <X className='h-5 w-5' />
              </button>
            </div>
            <div className='p-5'>
              <p className='mb-2 text-sm text-slate-700'>
                {labelOf(opts.allocationMethods, viewLine.allocationMethod) ?? viewLine.allocationMethod} · {taka(viewLine.annualAmount)}
              </p>
              <table data-all-rows className='w-full text-sm'>
                <thead>
                  <tr className='bg-slate-50 text-xs font-bold text-slate-800'>
                    <th className='px-2 py-1.5 text-left'>Month</th>
                    <th className='px-2 py-1.5 text-right'>Allocation %</th>
                    <th className='px-2 py-1.5 text-right'>Amount (৳)</th>
                  </tr>
                </thead>
                <tbody>
                  {budgetEntryData.monthNames.map((month, index) => (
                    <tr key={month} className='border-b border-slate-100'>
                      <td className='px-2 py-1'>{month}</td>
                      <td className='px-2 py-1 text-right'>{Number(linePercents(viewLine)[index] ?? 0).toFixed(1)}%</td>
                      <td className='px-2 py-1 text-right'>{takaDigits(lineAmounts(viewLine)[index])}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className='bg-emerald-50 font-bold'>
                    <td className='px-2 py-1.5'>Total</td>
                    <td className='px-2 py-1.5 text-right'>{percentTotal(linePercents(viewLine)).toFixed(1)}%</td>
                    <td className='px-2 py-1.5 text-right'>{takaDigits(lineAmounts(viewLine).reduce((sum, value) => sum + value, 0))}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog open={removing !== null} title='Remove this line?' message='It is removed from the table; the change is kept when you save.' confirmLabel='Remove' onConfirm={removeLine} onCancel={() => setRemoving(null)} />
    </div>
  );
};

export default BudgetEntry;
