import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { ArrowLeft, BarChart3, CalendarDays, CheckCircle2, FileText, Info, Layers, MessageSquare, Paperclip, Plus, RotateCcw, Save, Send, ShieldCheck, Target, Trash2, Upload } from "lucide-react";
import Select from "../../components/common/Select";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { useFinancialYears } from "../../lib/useFinancialYears";
import { takaDigits, takaShort } from "../../lib/money";
import { methodPercents, monthAmounts, percentTotal } from "../../lib/budgetMath";
import { plannedLine } from "../../lib/plannedLine";
import { useBudgetPairs } from "../../lib/useBudgetPairs";
import { usePlannedBudgetLists } from "../../lib/usePlannedBudgetLists";
import departmentBudgetData from "../../data/Budget/departmentBudgetData";

const DOC_TYPE = "DEPARTMENT_BUDGET";
const ATTACHMENT_MIME = ["application/pdf", "image/jpeg", "image/png", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"];
const MAX_FILES = 10;
const MAX_MB = 10;

const boxClass = (error) =>
  `h-10 w-full rounded-md border bg-white px-3 text-sm outline-none focus:border-emerald-600 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600 ${error ? "border-red-500" : "border-slate-300"}`;
const readOnlyBox = "flex h-10 w-full items-center rounded-md border border-slate-200 bg-slate-100 px-3 text-sm text-slate-600";
// The month tables follow the design, not the global centred / sticky table CSS.
const monthTable = "w-full text-sm [&_td]:static! [&_th]:static! [&_td]:text-left! [&_th]:text-left! [&_.num]:text-right! [&_.mid]:text-center!";

const EMPTY = { budgetName: "", financialYear: "", estate: "", department: "", category: "OPEX", reference: "", justification: "", remarks: "" };
const EMPTY_LINE = { head: "", subHead: "", unit: "", annualAmount: "" };

const FieldError = ({ message }) => (message ? <p className='mt-1 text-xs text-red-500'>{message}</p> : null);

// The label fills the spare height of its grid row, so the boxes in a row line up even when a long label wraps.
const Field = ({ label, required, optional, error, children, className = "" }) => (
  <div className={`flex flex-col ${className}`}>
    <label className='mb-1 flex flex-1 items-end text-sm font-semibold text-slate-800'>
      <span>
        {label} {required && <span className='text-red-500'>*</span>}
        {optional && <span className='font-normal text-slate-500'>(Optional)</span>}
      </span>
    </label>
    {children}
    <FieldError message={error} />
  </div>
);

const Card = ({ icon: Icon, title, children, bodyClass = "p-4" }) => (
  <section className='rounded-xl border border-slate-200 bg-white shadow-sm'>
    <h3 className='flex items-center gap-2 rounded-t-xl bg-emerald-50/70 px-4 py-2.5 text-base font-bold text-slate-900'>
      <Icon className='h-5 w-5 shrink-0 text-emerald-700' />
      {title}
    </h3>
    <div className={bodyClass}>{children}</div>
  </section>
);

const Row = ({ label, value, strong }) => (
  <div className={`flex items-center justify-between gap-2 rounded-md px-3 py-2 text-sm ${strong ? "bg-emerald-50 font-bold text-slate-900" : "text-slate-800"}`}>
    <span>{label}</span>
    <span className='font-semibold'>{value}</span>
  </div>
);

const AddDepartmentBudget = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [form, setForm] = useState({ ...EMPTY, department: searchParams.get("department") ?? "" });
  const [line, setLine] = useState(EMPTY_LINE);
  const [method, setMethod] = useState("");
  const [percents, setPercents] = useState(null); // the 12 % (typed for Manual, else from the method)
  const [attachments, setAttachments] = useState([]);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState("");
  const [checkAmount, setCheckAmount] = useState(0); // the amount the appropriation check was asked for (debounced)
  const fileInput = useRef(null);

  // =========================================================
  // DATA
  // =========================================================

  const options = useApi(() => api.get("/department-budgets/filter-options"), []);
  // RP1-292 the estate's own years; the year follows the estate.
  const years = useFinancialYears(form.estate, { requireEstate: true, year: form.financialYear, setYear: (value) => setForm((current) => ({ ...current, financialYear: value })), mode: "filter" });
  const estates = useApi(() => api.get("/options/estates"), []);
  // Only estates and years with an Approved annual budget: a department budget lives inside one.
  const approvedBudgets = useBudgetPairs({ status: "APPROVED" });
  const subHeads = useApi(() => (line.head ? api.get("/options/budget-sub-heads", { head: line.head }) : Promise.resolve([])), [line.head]);
  // The Approved annual budget of the estate and year (one per estate and year) holds this department budget.
  const annual = useApi(
    () => (form.estate && form.financialYear ? api.get("/options/budgets", { estate: form.estate, financialYear: form.financialYear, status: "APPROVED" }) : Promise.resolve([])),
    [form.estate, form.financialYear],
  );
  const annualBudget = annual.data?.[0];
  // The annual budget's own lines: picking a Budget Head fills the amount and the allocation method from them.
  const annualLines = useApi(
    () => (annualBudget?.value ? api.get(`/budgets/${annualBudget.value}`).then((result) => result?.lines ?? []).catch(() => []) : Promise.resolve([])),
    [annualBudget?.value],
  );
  const code = useApi(() => (annualBudget?.value ? api.get("/department-budgets/next-code", { budget: annualBudget.value }) : Promise.resolve(null)), [annualBudget?.value]);
  const check = useApi(
    () => (annualBudget?.value && form.department ? api.get("/department-budgets/appropriation-check", { budget: annualBudget.value, department: form.department, amount: checkAmount }) : Promise.resolve(null)),
    [annualBudget?.value, form.department, checkAmount],
  );

  const opts = options.data ?? {};
  const currentMethod = method || opts.defaultAllocationMethod || "SEASONAL";
  const currentPercents = percents ?? methodPercents(currentMethod, opts.seasonalPercents);
  const amount = Number(line.annualAmount) || 0;
  const amounts = monthAmounts(amount, currentPercents.map((value) => Number(value) || 0));
  const total = percentTotal(currentPercents);
  const methodDetail = (opts.allocationMethodDetails ?? []).find((item) => item.value === currentMethod);
  const disabled = Boolean(busy);
  const noAnnual = form.estate && form.financialYear && !annual.loading && !annualBudget;

  // RP1-284 only what the annual budget planned can be picked; what stops fitting is cleared.
  const planned = usePlannedBudgetLists({
    budget: annualBudget?.value,
    department: form.department,
    category: form.category,
    head: line.head,
    fallbackDepartments: opts.departments,
    fallbackCategories: opts.categories,
    plannedOnly: true, // only the heads the Approved annual budget planned (none until it is known)
    onDepartment: (value) => set("department", value),
    onCategory: (value) => changeCategory(value),
    onHead: () => setLine((current) => ({ ...current, head: "", subHead: "", unit: "" })),
  });
  const heads = { data: planned.heads };

  // A new form starts on "Select Estate" and "Select Financial Year": both are picked by the user.

  // The appropriation check follows the amount after typing stops.
  useEffect(() => {
    const timer = setTimeout(() => setCheckAmount(amount), 400);
    return () => clearTimeout(timer);
  }, [amount]);

  // =========================================================
  // EDITING
  // =========================================================

  const clearError = (key) => setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  const set = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    clearError(key);
  };
  const setLineValue = (key, value) => {
    const plan = key === "head" ? plannedLine({ head: value, department: form.department, option: (heads.data ?? []).find((item) => item.value === value), annualLines: annualLines.data, seasonal: opts.seasonalPercents }) : {};
    setLine((current) => {
      const next = { ...current, [key]: value };
      if (key === "head") {
        next.subHead = "";
        const option = (heads.data ?? []).find((item) => item.value === value);
        next.unit = option?.defaultUnit ?? "";
        if (plan.annualAmount) next.annualAmount = plan.annualAmount;
      }
      return next;
    });
    clearError(`lines.0.${key}`);
    // The head's planned allocation method and monthly % (all still editable).
    if (plan.allocationMethod) {
      setMethod(plan.allocationMethod);
      setPercents(plan.monthPercents);
      clearError("lines.0.monthPercents");
    }
    if (plan.annualAmount) clearError("lines.0.annualAmount");
  };
  const changeCategory = (value) => {
    set("category", value);
    setLine(EMPTY_LINE); // heads belong to one category
  };
  const chooseMethod = (value) => {
    setMethod(value);
    setPercents(value === "MANUAL" ? [...currentPercents] : null);
    clearError("lines.0.monthPercents");
  };
  const setPercent = (month, value) => {
    setPercents((current) => {
      const next = [...(current ?? currentPercents)];
      next[month] = value;
      return next;
    });
    clearError("lines.0.monthPercents");
  };

  const clear = () => {
    setForm((current) => ({ ...EMPTY, financialYear: current.financialYear, estate: current.estate }));
    setLine(EMPTY_LINE);
    setMethod("");
    setPercents(null);
    setAttachments([]);
    setErrors({});
  };

  const pickFiles = (event) => {
    const picked = [...(event.target.files ?? [])];
    event.target.value = "";
    const accepted = [];
    for (const file of picked) {
      if (!ATTACHMENT_MIME.includes(file.type)) toast.error(`${file.name}: use PDF, Excel (.xlsx), JPG or PNG.`);
      else if (file.size > MAX_MB * 1024 * 1024) toast.error(`${file.name}: must be ${MAX_MB} MB or smaller.`);
      else accepted.push(file);
    }
    if (attachments.length + accepted.length > MAX_FILES) return toast.error(`At most ${MAX_FILES} attachments.`);
    setAttachments((current) => [...current, ...accepted]);
  };

  // =========================================================
  // SAVE / SUBMIT
  // =========================================================

  const check100 = () => {
    if (Math.abs(total - 100) > 0.01) {
      setErrors((current) => ({ ...current, "lines.0.monthPercents": `The 12 monthly % must add up to 100 (now ${total}).` }));
      toast.error("Please correct the highlighted fields.");
      return false;
    }
    return true;
  };

  const showError = (error) => {
    const fields = error?.fields ?? {};
    setErrors(fields);
    toast.error(fields.submit ?? fields.status ?? fields.budget ?? error?.message ?? "Something went wrong");
  };

  // Saves a new draft; returns its id.
  const persist = async () => {
    const uploaded = [];
    for (const file of attachments) uploaded.push((await api.upload(file)).id);
    const body = {
      budgetName: form.budgetName.trim(),
      budget: annualBudget?.value ?? "",
      department: form.department,
      category: form.category,
      reference: form.reference.trim(),
      justification: form.justification.trim(),
      remarks: form.remarks.trim(),
      attachments: uploaded,
      lines: line.head || amount
        ? [
            {
              head: line.head,
              subHead: line.subHead || null,
              unit: line.unit || null,
              annualAmount: amount,
              allocationMethod: currentMethod,
              monthPercents: currentPercents.map((value) => (value === "" ? null : Number(value))),
            },
          ]
        : [],
    };
    const result = await api.post("/department-budgets", body);
    return result?.id;
  };

  const saveDraft = async () => {
    if (!check100()) return;
    setBusy("draft");
    try {
      await persist();
      toast.success("Department budget saved as draft!");
      navigate(departmentBudgetData.listPath);
    } catch (error) {
      showError(error);
    } finally {
      setBusy("");
    }
  };

  const submit = async () => {
    if (!line.head || !(amount > 0)) {
      setErrors((current) => ({ ...current, ...(!line.head && { "lines.0.head": "Budget Head is required" }), ...(!(amount > 0) && { "lines.0.annualAmount": "Must be more than 0." }) }));
      return toast.error("Add the budget head and annual amount before submitting.");
    }
    if (!check100()) return;
    setBusy("submit");
    let id = null;
    try {
      id = await persist();
      await api.post(`/budget-workflow/${DOC_TYPE}/${id}/submit`, {});
      toast.success("Department budget submitted for approval!");
      navigate(departmentBudgetData.listPath);
    } catch (error) {
      if (id) {
        // Saved but not submitted (e.g. over the department limit): carry on in Budget Entry with the saved draft.
        toast.error(error?.fields?.submit ?? error?.message ?? "Saved as draft, but not submitted.", { duration: 6000 });
        navigate(`${departmentBudgetData.entryPath}?id=${id}`);
      } else showError(error);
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
  const monthHalf = (start) => (
    <table data-all-rows className={monthTable}>
      <thead>
        <tr className='text-xs font-bold text-slate-800 [&_th]:bg-slate-50!'>
          <th className='px-3 py-2'>Month</th>
          <th className='mid px-3 py-2'>Allocation %</th>
          <th className='num px-3 py-2'>Allocation Amount (৳)</th>
        </tr>
      </thead>
      <tbody>
        {departmentBudgetData.monthNames.slice(start, start + 6).map((month, offset) => {
          const index = start + offset;
          return (
            <tr key={month}>
              <td className='px-3 py-1.5'>{month}</td>
              <td className='mid px-3 py-1.5'>
                {currentMethod === "MANUAL" ? (
                  <input
                    type='number'
                    min='0'
                    max='100'
                    step='0.01'
                    aria-label={`${month} %`}
                    value={currentPercents[index] ?? ""}
                    disabled={disabled}
                    onChange={(event) => setPercent(index, event.target.value)}
                    className='h-8 w-20 rounded border border-slate-300 px-1.5 text-center text-sm outline-none focus:border-emerald-600'
                  />
                ) : (
                  `${Number(currentPercents[index] ?? 0).toFixed(1)}%`
                )}
              </td>
              <td className='num px-3 py-1.5'>{takaDigits(amounts[index])}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
  const c = check.data;
  const over = c?.status === "OVER_LIMIT";

  return (
    <div className='w-full space-y-4'>
      {/* =====================================================
          HEADER BANNER
      ====================================================== */}

      <div className='flex flex-col gap-3 rounded-xl border border-blue-100 bg-gradient-to-r from-blue-50 via-white to-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between'>
        <div className='flex items-center gap-3'>
          <span className='flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600'>
            <Layers className='h-7 w-7' />
          </span>
          <div>
            <h2 className='text-xl font-bold text-blue-900'>{departmentBudgetData.form.title}</h2>
            <p className='text-sm text-slate-600'>{departmentBudgetData.form.subtitle}</p>
          </div>
        </div>
        <button type='button' onClick={() => navigate(departmentBudgetData.listPath)} className='flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50'>
          <ArrowLeft className='h-4 w-4' />
          Back to Department Budget
        </button>
      </div>

      <div className='grid grid-cols-1 gap-4 xl:grid-cols-[1fr_26rem]'>
        {/* =====================================================
            LEFT: INFORMATION / HEAD / MONTHS / JUSTIFICATION
        ====================================================== */}

        <div className='min-w-0 space-y-4'>
          <Card icon={Info} title='Budget Information'>
            <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3'>
              <Field label='Budget Code'>
                <div className={readOnlyBox}>{code.data?.code ?? "-"}</div>
              </Field>
              <Field label='Estate' required error={errors.estate}>
                <Select value={form.estate} disabled={disabled} onChange={(event) => set("estate", event.target.value)} className={`${boxClass(errors.estate)} cursor-pointer`}>
                  <option value=''>Select Estate</option>
                  {optionList(approvedBudgets.estates(estates.data, form.estate))}
                </Select>
              </Field>
              <Field label='Financial Year' required error={errors.financialYear}>
                <Select value={form.financialYear} disabled={disabled || !form.estate} onChange={(event) => set("financialYear", event.target.value)} className={`${boxClass(errors.financialYear)} cursor-pointer`}>
                  <option value=''>{form.estate ? "Select Financial Year" : "Select an estate first"}</option>
                  {optionList(approvedBudgets.years(years.formYears(form.financialYear), form.estate, form.financialYear))}
                </Select>
              </Field>
              <Field label='Department' required error={errors.department}>
                <Select value={form.department} disabled={disabled} onChange={(event) => set("department", event.target.value)} className={`${boxClass(errors.department)} cursor-pointer`}>
                  <option value=''>Select Department</option>
                  {optionList(planned.departments)}
                </Select>
              </Field>
              <Field label='Budget Category' required error={errors.category}>
                <Select value={form.category} disabled={disabled} onChange={(event) => changeCategory(event.target.value)} className={`${boxClass(errors.category)} cursor-pointer`}>
                  {!form.category && <option value=''>Select Budget Category</option>}
                  {optionList(planned.categories)}
                </Select>
              </Field>
              <Field label='Status'>
                <div className={readOnlyBox}>
                  <span className='inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-sm font-semibold text-blue-700'>
                    <span className='h-2 w-2 rounded-full bg-blue-600' />
                    Draft
                  </span>
                </div>
              </Field>
              <Field label='Budget Name' required error={errors.budgetName} className='sm:col-span-2'>
                <input type='text' maxLength={150} value={form.budgetName} disabled={disabled} onChange={(event) => set("budgetName", event.target.value)} placeholder='e.g. Agriculture – Operational Budget' className={boxClass(errors.budgetName)} />
              </Field>
              <Field label='Reference' optional error={errors.reference}>
                <input type='text' maxLength={120} value={form.reference} disabled={disabled} onChange={(event) => set("reference", event.target.value)} placeholder='e.g. Annual Budget / Memo No.' className={boxClass(errors.reference)} />
              </Field>
            </div>
            {annualBudget && <p className='mt-3 text-xs text-slate-600'>Inside the approved annual budget {annualBudget.label}.</p>}
            {noAnnual && <p className='mt-3 rounded-md bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700'>No approved annual budget for this estate and financial year. Approve one in Annual Budget Planning first.</p>}
            <FieldError message={errors.budget} />
          </Card>

          <Card icon={Layers} title='Budget Head & Amount'>
            <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_1.2fr_0.8fr_1.4fr]'>
              <Field label='Budget Head' required error={errors["lines.0.head"]}>
                <Select value={line.head} disabled={disabled || !annualBudget} onChange={(event) => setLineValue("head", event.target.value)} className={`${boxClass(errors["lines.0.head"])} cursor-pointer`}>
                  <option value=''>{annualBudget ? "Select Budget Head" : "Select Estate and Financial Year first"}</option>
                  {optionList(heads.data)}
                </Select>
              </Field>
              <Field label='Sub Head' error={errors["lines.0.subHead"]}>
                <Select value={line.subHead} disabled={disabled || !line.head} onChange={(event) => setLineValue("subHead", event.target.value)} className={`${boxClass(errors["lines.0.subHead"])} cursor-pointer`}>
                  <option value=''>Select Sub Head</option>
                  {optionList(subHeads.data)}
                </Select>
              </Field>
              <Field label='Unit' error={errors["lines.0.unit"]}>
                <Select value={line.unit} disabled={disabled} onChange={(event) => setLineValue("unit", event.target.value)} className={`${boxClass(errors["lines.0.unit"])} cursor-pointer`}>
                  <option value=''>-</option>
                  {optionList(opts.units)}
                </Select>
              </Field>
              <Field label='Annual Budget Amount (৳)' required error={errors["lines.0.annualAmount"]}>
                <input type='number' min='0' step='any' value={line.annualAmount} disabled={disabled} onChange={(event) => setLineValue("annualAmount", event.target.value)} placeholder='e.g. 1200000' className={boxClass(errors["lines.0.annualAmount"])} />
              </Field>
            </div>
            <FieldError message={errors.lines} />
          </Card>

          <Card icon={CalendarDays} title='Monthly Allocation'>
            <div className='flex flex-wrap items-center gap-x-8 gap-y-2'>
              <span className='text-sm font-semibold text-slate-800'>
                Allocation Method <span className='text-red-500'>*</span>
              </span>
              {(opts.allocationMethods ?? []).map((item) => (
                <label key={item.value} className={`flex cursor-pointer items-center gap-2 text-sm ${currentMethod === item.value ? "font-semibold text-emerald-700" : "text-slate-700"}`}>
                  <input type='radio' name='allocationMethod' value={item.value} checked={currentMethod === item.value} disabled={disabled} onChange={() => chooseMethod(item.value)} className='h-4 w-4 accent-emerald-600' />
                  {item.label}
                </label>
              ))}
            </div>
            <div className='mt-3 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 p-2 lg:grid-cols-2'>
              {monthHalf(0)}
              {monthHalf(6)}
            </div>
            <div className={`mt-2 grid grid-cols-3 items-center rounded-md px-4 py-2.5 text-base font-bold ${Math.abs(total - 100) > 0.01 ? "bg-red-50 text-red-700" : "bg-emerald-100 text-slate-900"}`}>
              <span>Total</span>
              <span className='text-center'>{total.toFixed(1)}%</span>
              <span className='text-right'>{takaDigits(amounts.reduce((sum, value) => sum + value, 0))}</span>
            </div>
            <FieldError message={errors["lines.0.monthPercents"] ?? errors["lines.0.allocationMethod"]} />
          </Card>

          <Card icon={FileText} title='Justification'>
            <textarea
              rows={3}
              maxLength={2000}
              value={form.justification}
              disabled={disabled}
              onChange={(event) => set("justification", event.target.value)}
              placeholder='Why this allocation is needed...'
              className={`w-full rounded-md border px-3 py-2 text-sm outline-none focus:border-emerald-600 ${errors.justification ? "border-red-500" : "border-slate-300"}`}
            />
            <FieldError message={errors.justification} />
          </Card>
        </div>

        {/* =====================================================
            RIGHT: SUMMARY / METHOD / CHECK / ATTACHMENTS / REMARKS
        ====================================================== */}

        <div className='space-y-4'>
          <Card icon={BarChart3} title='Budget Summary'>
            {!c ? (
              <p className='py-4 text-center text-sm text-slate-500'>{!annualBudget ? "Needs an approved annual budget." : "Select a department to see the summary."}</p>
            ) : (
              <div className='space-y-1'>
                <Row label='Estate Total Budget' value={takaShort(c.estateTotalBudget)} />
                <Row label='Allocated to Departments' value={takaShort(c.allocatedToDepartments)} />
                <Row label='This Department (New)' value={takaShort(c.thisDepartment)} strong />
                <Row label='Remaining for Allocation' value={takaShort(c.remainingForAllocation)} />
              </div>
            )}
          </Card>

          <Card icon={Target} title='Allocation Method Details'>
            <div className='flex gap-3 rounded-lg bg-emerald-50 p-3'>
              <Info className='mt-0.5 h-5 w-5 shrink-0 text-emerald-600' />
              <div>
                <p className='text-sm font-bold text-slate-900'>{methodDetail?.title ?? "Allocation"}</p>
                <p className='text-sm text-slate-700'>{methodDetail?.text ?? ""}</p>
              </div>
            </div>
          </Card>

          <Card icon={ShieldCheck} title='Budget Appropriation Check'>
            {!c ? (
              <p className='py-4 text-center text-sm text-slate-500'>Shown once the department is selected.</p>
            ) : (
              <div className='space-y-1 text-sm'>
                <Row label={<span className='flex items-center gap-2'><CheckCircle2 className='h-4 w-4 text-emerald-600' />Department Annual Limit</span>} value={takaShort(c.departmentLimit)} />
                <Row label={<span className='pl-6'>Already Allocated</span>} value={takaShort(c.alreadyAllocated)} />
                <Row label={<span className='pl-6'>After This Allocation</span>} value={takaShort(c.afterThisAllocation)} />
                <div className='flex items-center justify-between gap-2 px-3 py-2'>
                  <span className='pl-6 text-slate-800'>Status</span>
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ${over ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"}`}>
                    <CheckCircle2 className='h-4 w-4' />
                    {c.statusLabel}
                  </span>
                </div>
                {over && <p className='px-3 text-xs text-red-600'>Over the department limit: it can be saved as draft but not submitted.</p>}
              </div>
            )}
          </Card>

          <Card icon={Paperclip} title='Attachments'>
            <div className='space-y-2'>
              {attachments.map((file, index) => (
                <div key={`${file.name}-${index}`} className='flex items-center gap-2.5 rounded-md border border-slate-200 px-3 py-2 text-sm'>
                  <span className='flex h-8 w-8 shrink-0 items-center justify-center rounded bg-red-50'>
                    <Upload className='h-4 w-4 text-red-600' />
                  </span>
                  <span className='min-w-0 flex-1'>
                    <span className='block truncate text-xs font-medium text-slate-900'>{file.name}</span>
                    <span className='text-[11px] text-slate-500'>{(file.size / 1024 / 1024).toFixed(1)} MB</span>
                  </span>
                  <button type='button' title='Remove' disabled={disabled} onClick={() => setAttachments((current) => current.filter((_, i) => i !== index))} className='cursor-pointer text-red-500 hover:text-red-700'>
                    <Trash2 className='h-4 w-4' />
                  </button>
                </div>
              ))}
              <button
                type='button'
                disabled={disabled || attachments.length >= MAX_FILES}
                onClick={() => fileInput.current?.click()}
                className='flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50'
              >
                <Plus className='h-4 w-4' />
                Add Attachment
              </button>
              <input ref={fileInput} type='file' multiple accept='.pdf,.xlsx,.jpg,.jpeg,.png' className='hidden' onChange={pickFiles} />
              <p className='text-xs text-slate-500'>
                PDF, XLSX, JPG or PNG, up to {MAX_MB} MB each.
              </p>
            </div>
            <FieldError message={errors.attachments} />
          </Card>

          <Card icon={MessageSquare} title='Remarks'>
            <textarea
              rows={3}
              maxLength={2000}
              value={form.remarks}
              disabled={disabled}
              onChange={(event) => set("remarks", event.target.value)}
              placeholder='Any other remarks...'
              className={`w-full rounded-md border px-3 py-2 text-sm outline-none focus:border-emerald-600 ${errors.remarks ? "border-red-500" : "border-slate-300"}`}
            />
            <FieldError message={errors.remarks} />
          </Card>
        </div>
      </div>

      {/* =====================================================
          ACTIONS
      ====================================================== */}

      <div className='flex flex-col justify-end gap-2 sm:flex-row'>
        <button type='button' onClick={clear} disabled={disabled} className='flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60'>
          <RotateCcw className='h-4 w-4' />
          Clear
        </button>
        <button type='button' onClick={saveDraft} disabled={disabled || noAnnual} className='flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60'>
          <Save className='h-4 w-4' />
          {busy === "draft" ? "Saving..." : "Save Draft"}
        </button>
        <button type='button' onClick={submit} disabled={disabled || noAnnual} className='flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md bg-emerald-700 px-6 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60'>
          <Send className='h-4 w-4' />
          {busy === "submit" ? "Submitting..." : "Submit for Approval"}
        </button>
      </div>
    </div>
  );
};

export default AddDepartmentBudget;
