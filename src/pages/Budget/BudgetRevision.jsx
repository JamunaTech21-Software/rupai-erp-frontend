import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  ArrowLeft,
  BarChart3,
  CalendarDays,
  Download,
  FileSpreadsheet,
  FileText,
  GitBranch,
  Info,
  Layers,
  MessageSquare,
  Paperclip,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Scale,
  Send,
  SquarePen,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import Select from "../../components/common/Select";
import ErrorState from "../../components/common/ErrorState";
import WorkflowSteps from "../../components/budget/WorkflowSteps";
import { api, isNoChanges } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { useBudgetDepartments } from "../../lib/useBudgetDepartments";
import { useFinancialYears } from "../../lib/useFinancialYears";
import { useBudgetPairs } from "../../lib/useBudgetPairs";
import { taka, takaDigits } from "../../lib/money";
import budgetRevisionData from "../../data/Budget/budgetRevisionData";

const DOC_TYPE = budgetRevisionData.docType;
const ATTACHMENT_MIME = ["application/pdf", "image/jpeg", "image/png", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"];
const MAX_FILES = 10;
const MAX_MB = 10;
const today = () => new Date().toLocaleDateString("en-CA");
const EMPTY = { estate: "", financialYear: "", budget: "", department: "", category: "OPEX", revisionType: "INCREASE", title: "", revisionDate: today(), justification: "", remarks: "" };

const boxClass = (error) =>
  `h-10 w-full rounded-md border bg-white px-3 text-sm outline-none focus:border-emerald-600 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600 ${error ? "border-red-500" : "border-slate-300"}`;
const readOnlyBox = "flex h-10 w-full items-center rounded-md border border-slate-200 bg-slate-100 px-3 text-sm text-slate-600";
const iconButton = "cursor-pointer rounded p-1 disabled:cursor-not-allowed disabled:opacity-40";

// Increase lines are 0 or more, Decrease lines 0 or less; a Reallocation line keeps its own sign (to / from).
const signFor = (type, amount, direction) => {
  const size = Math.abs(Number(amount) || 0);
  if (type === "INCREASE") return size;
  if (type === "DECREASE") return -size;
  return direction === "-" ? -size : size;
};
const percentText = (value) => {
  const number = Number(value) || 0;
  return `${number > 0 ? "+" : ""}${number.toFixed(2)}%`;
};
const percentPill = (value) => (Number(value) > 0 ? "bg-emerald-100 text-emerald-700" : Number(value) < 0 ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-600");
const lakh = (value) => Math.round((Number(value) || 0) / 1000) / 100;

const FieldError = ({ message }) => (message ? <p className='mt-1 text-xs text-red-500'>{message}</p> : null);

// The label fills the spare height of its grid row, so the boxes in a row line up even when a long label wraps.
const Field = ({ label, required, error, className = "", children }) => (
  <div className={`flex flex-col ${className}`}>
    <label className='mb-1 flex flex-1 items-end text-xs font-semibold text-slate-700'>
      <span>
        {label} {required && <span className='text-red-500'>*</span>}
      </span>
    </label>
    {children}
    <FieldError message={error} />
  </div>
);

const Card = ({ icon: Icon, title, action, children, className = "", bodyClass = "p-4" }) => (
  <section className={`min-w-0 rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>
    <div className='flex flex-wrap items-center justify-between gap-2 rounded-t-xl bg-emerald-50/70 px-4 py-2.5'>
      <h3 className='flex items-center gap-2 text-base font-bold text-slate-900'>
        <Icon className='h-5 w-5 shrink-0 text-emerald-700' />
        {title}
      </h3>
      {action}
    </div>
    <div className={bodyClass}>{children}</div>
  </section>
);

const optionList = (items) =>
  (items ?? []).map((item) => (
    <option key={item.value} value={item.value}>
      {item.label}
    </option>
  ));

const BudgetRevision = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [savedId, setSavedId] = useState(searchParams.get("id"));

  const [form, setForm] = useState(EMPTY);
  const [lines, setLines] = useState([]); // { head, revisionAmount (signed), remarks }
  const [lineDialog, setLineDialog] = useState(null); // { index, head, amount, direction, remarks }
  const [attachments, setAttachments] = useState([]);
  const [newFiles, setNewFiles] = useState([]);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(""); // "draft" | "submit" | "import"
  const fileInput = useRef(null);
  const importInput = useRef(null);
  const loadedFor = useRef(null);

  // ---- lists ------------------------------------------------------------------------------------------------------
  const options = useApi(() => api.get("/budget-revisions/filter-options"), []);
  const formDepartments = useBudgetDepartments(form.department, options.data?.departments);
  // RP1-292 the estate's own years; the year follows the estate.
  const years = useFinancialYears(form.estate, { year: form.financialYear, setYear: (value) => setForm((current) => ({ ...current, financialYear: value, budget: "" })), mode: "filter", enabled: !savedId });
  const estates = useApi(() => api.get("/options/estates"), []);
  // Only the estates and years with an Approved annual budget (a revision changes one).
  const approvedBudgets = useBudgetPairs({ status: "APPROVED" });
  const budgets = useApi(() => api.get("/options/budgets", { status: "APPROVED", estate: form.estate, financialYear: form.financialYear }), [form.estate, form.financialYear]);
  // RP1-300 the common head list (Master Data → Budget Head), for the category.
  const heads = useApi(() => api.get("/options/budget-heads", { category: form.category }), [form.category]);
  const deptHeads = useApi(
    () => (form.budget && form.department ? api.get("/budget-revisions/department-heads", { budget: form.budget, department: form.department, category: form.category }) : Promise.resolve(null)),
    [form.budget, form.department, form.category],
  );
  const nextCode = useApi(() => (!savedId && form.budget ? api.get("/budget-revisions/next-code", { budget: form.budget }) : Promise.resolve(null)), [savedId, form.budget]);
  const settings = useApi(() => (savedId ? Promise.resolve(null) : api.get("/budget-settings")), [savedId]);
  const liveWorkflow = useApi(() => (savedId ? api.get(`/budget-workflow/${DOC_TYPE}/${savedId}`) : Promise.resolve(null)), [savedId]);

  // ---- a saved revision -------------------------------------------------------------------------------------------
  const saved = useApi(() => (savedId ? api.get(`/budget-revisions/${savedId}`) : Promise.resolve(null)), [savedId]);
  const record = saved.data;
  const editable = !savedId || Boolean(record?.editable);
  const disabled = !editable || Boolean(busy);

  useEffect(() => {
    if (!record || loadedFor.current === record.id) return;
    loadedFor.current = record.id;
    setForm({
      estate: record.estate ?? "",
      financialYear: record.financialYear ?? "",
      budget: record.budget ?? "",
      department: record.department ?? "",
      category: record.category ?? "OPEX",
      revisionType: record.revisionType ?? "INCREASE",
      title: record.title ?? "",
      revisionDate: record.revisionDate ?? today(),
      justification: record.justification ?? "",
      remarks: record.remarks ?? "",
    });
    setLines((record.lines ?? []).map((line) => ({ head: line.head, revisionAmount: Number(line.revisionAmount) || 0, remarks: line.remarks ?? "" })));
    setAttachments((record.attachments ?? []).map((id, index) => ({ id, url: record.attachmentsUrl?.[index] ?? null, name: record.attachmentsName?.[index] ?? `File ${index + 1}` })));
  }, [record]);

  // ---- figures: preview while editing, the saved impact when locked ---------------------------------------------------
  const ready = Boolean(form.budget && form.department && form.category && form.revisionType);
  const [previewKey, setPreviewKey] = useState("");
  useEffect(() => {
    const key =
      ready && editable
        ? JSON.stringify({
            budget: form.budget,
            department: form.department,
            category: form.category,
            revisionType: form.revisionType,
            lines: lines.map((line) => ({ head: line.head, revisionAmount: Number(line.revisionAmount) || 0, remarks: line.remarks || null })),
            ...(savedId ? { exclude: savedId } : {}),
          })
        : "";
    const timer = setTimeout(() => setPreviewKey(key), 350);
    return () => clearTimeout(timer);
  }, [ready, editable, form.budget, form.department, form.category, form.revisionType, lines, savedId]);
  const preview = useApi(() => (previewKey ? api.post("/budget-revisions/preview", JSON.parse(previewKey), { quiet: true }) : Promise.resolve(null)), [previewKey]);
  const savedImpact = useApi(() => (savedId && record && !record.editable ? api.get(`/budget-revisions/${savedId}/impact`) : Promise.resolve(null)), [savedId, record?.editable]);
  const impact = editable ? (previewKey ? preview.data : null) : savedImpact.data;
  const problems = editable ? (impact?.problems ?? {}) : {};

  const rows = lines.map((line, index) => {
    const figures = impact?.lines?.[index]?.head === line.head ? impact.lines[index] : null;
    return { ...line, ...(figures ?? {}), revisionAmount: Number(line.revisionAmount) || 0, remarks: line.remarks };
  });
  const totals = impact?.totals;
  const comparison = impact?.comparison;
  const months = impact?.monthlyImpact ?? [];
  const monthsTotal = impact?.monthlyImpactTotal;
  const trend = (impact?.trend ?? []).map((month) => ({ label: month.label, original: lakh(month.original), revised: lakh(month.revised) }));
  const typeLabel = options.data?.revisionTypes?.find((item) => item.value === form.revisionType)?.label ?? "";

  const workflow = savedId
    ? liveWorkflow.data
    : {
        status: "DRAFT",
        steps: (settings.data?.approvalLevels ?? [])
          .filter((level) => level.required)
          .map((level, index) => ({ position: index + 1, key: level.key, name: level.name, state: "pending", stateLabel: "Pending" })),
      };

  // ---- form changes -----------------------------------------------------------------------------------------------
  const set = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  // Picking a budget fills its estate and financial year.
  const pickBudget = async (value) => {
    set("budget", value);
    if (!value) return;
    try {
      const budget = await api.get(`/budgets/${value}`);
      setForm((current) => (current.budget === value ? { ...current, estate: budget.estate ?? current.estate, financialYear: budget.financialYear ?? current.financialYear } : current));
    } catch {
      // The estate / year boxes simply stay as they are.
    }
  };

  // A new type keeps the amounts and gives them the type's sign.
  const pickType = (value) => {
    set("revisionType", value);
    setLines((current) => current.map((line) => ({ ...line, revisionAmount: signFor(value, line.revisionAmount, Number(line.revisionAmount) < 0 ? "-" : "+") })));
  };

  const clearErrorsOfLines = () => setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith("lines"))));

  // ---- line popup -------------------------------------------------------------------------------------------------
  const openLine = (index = null) => {
    if (!form.budget || !form.department) {
      toast.error("Select the original budget and department first.");
      return;
    }
    const line = index === null ? null : lines[index];
    setLineDialog({
      index,
      head: line?.head ?? "",
      amount: line ? String(Math.abs(Number(line.revisionAmount) || 0)) : "",
      direction: line && Number(line.revisionAmount) < 0 ? "-" : form.revisionType === "DECREASE" ? "-" : "+",
      remarks: line?.remarks ?? "",
      error: {},
    });
  };
  const closeLine = () => setLineDialog(null);
  const saveLine = (event) => {
    event.preventDefault();
    const draft = lineDialog;
    const problem = {};
    if (!draft.head) problem.head = "Select a budget head.";
    else if (lines.some((line, index) => line.head === draft.head && index !== draft.index)) problem.head = "This budget head is already in the list.";
    if (draft.amount === "" || Number.isNaN(Number(draft.amount)) || Number(draft.amount) < 0) problem.amount = "Enter 0 or more.";
    if (Object.keys(problem).length) return setLineDialog({ ...draft, error: problem });
    const line = { head: draft.head, revisionAmount: signFor(form.revisionType, draft.amount, draft.direction), remarks: draft.remarks.trim() };
    setLines((current) => (draft.index === null ? [...current, line] : current.map((item, index) => (index === draft.index ? line : item))));
    clearErrorsOfLines();
    toast.success(draft.index === null ? "Budget line added." : "Budget line updated.");
    closeLine();
  };
  const removeLine = (index) => {
    setLines((current) => current.filter((_, i) => i !== index));
    clearErrorsOfLines();
    toast.success("Budget line removed.");
  };

  useEffect(() => {
    if (!lineDialog) return undefined;
    const onKey = (event) => event.key === "Escape" && setLineDialog(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [lineDialog]);

  const deptHeadList = deptHeads.data?.heads ?? [];
  const originalOf = (head) => deptHeadList.find((item) => item.head === head)?.amount;
  const otherHeads = (heads.data ?? []).filter((item) => !deptHeadList.some((dept) => dept.head === item.value));
  const usedHeads = (exceptIndex) => lines.filter((_, index) => index !== exceptIndex).map((line) => line.head);

  // ---- attachments ------------------------------------------------------------------------------------------------
  const pickFiles = (event) => {
    const picked = [...(event.target.files ?? [])];
    event.target.value = "";
    const accepted = [];
    for (const file of picked) {
      if (!ATTACHMENT_MIME.includes(file.type)) toast.error(`${file.name}: use PDF, Excel (.xlsx), JPG or PNG.`);
      else if (file.size > MAX_MB * 1024 * 1024) toast.error(`${file.name}: must be ${MAX_MB} MB or smaller.`);
      else accepted.push(file);
    }
    if (attachments.length + newFiles.length + accepted.length > MAX_FILES) return toast.error(`At most ${MAX_FILES} attachments.`);
    setNewFiles((current) => [...current, ...accepted]);
    setErrors((current) => ({ ...current, attachments: undefined }));
  };

  // ---- import -----------------------------------------------------------------------------------------------------
  const downloadTemplate = async () => {
    try {
      const blob = await api.download("/budget-revisions/import-template", { budget: form.budget, department: form.department, category: form.category });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "budget-revision-lines.xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(link.href);
    } catch (error) {
      toast.error(error.message);
    }
  };

  // The file's lines go into the table (a head already there is replaced); nothing is saved until Save Draft.
  const runImport = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name)) return toast.error("Upload the filled template (.xlsx).");
    setBusy("import");
    try {
      const uploaded = await api.upload(file);
      const answer = await api.post("/budget-revisions/import", { file: uploaded.id });
      const read = (answer?.lines ?? []).map((line) => ({ head: line.head, revisionAmount: signFor(form.revisionType, line.revisionAmount, Number(line.revisionAmount) < 0 ? "-" : "+"), remarks: line.remarks ?? "" }));
      setLines((current) => [...current.filter((line) => !read.some((item) => item.head === line.head)), ...read]);
      clearErrorsOfLines();
      toast.success(`${read.length} line(s) imported. Check the table, then Save Draft.`);
    } catch (error) {
      const fileRows = Object.entries(error?.fields ?? {}).filter(([key]) => key.startsWith("rows."));
      if (fileRows.length) {
        toast.error(
          `${error.message}\n${fileRows
            .slice(0, 4)
            .map(([key, message]) => `Row ${key.split(".")[1]}: ${message}`)
            .join("\n")}${fileRows.length > 4 ? `\n…and ${fileRows.length - 4} more` : ""}`,
          { duration: 8000 },
        );
      } else toast.error(error?.fields?.file ?? error?.message ?? "Something went wrong");
    } finally {
      setBusy("");
    }
  };

  // ---- save / submit ----------------------------------------------------------------------------------------------
  const showError = (error) => {
    const fields = error?.fields ?? {};
    setErrors(fields);
    toast.error(fields.status ?? fields.budget ?? fields.lines ?? error?.message ?? "Something went wrong");
  };

  const persist = async () => {
    const uploaded = [];
    for (const file of newFiles) uploaded.push((await api.upload(file)).id);
    const body = {
      budget: form.budget,
      department: form.department,
      category: form.category,
      revisionType: form.revisionType,
      title: form.title.trim(),
      revisionDate: form.revisionDate,
      justification: form.justification.trim(),
      remarks: form.remarks.trim(),
      attachments: [...attachments.map((file) => file.id), ...uploaded],
      lines: lines.map((line) => ({ head: line.head, revisionAmount: Number(line.revisionAmount) || 0, remarks: line.remarks?.trim() || null })),
    };
    // An unchanged saved draft is already saved (the backend refuses an edit that changes nothing).
    const result = savedId ? await api.put(`/budget-revisions/${savedId}`, body).catch((error) => (isNoChanges(error) ? null : Promise.reject(error))) : await api.post("/budget-revisions", body);
    if (uploaded.length) {
      setNewFiles([]);
      setAttachments((current) => [...current, ...uploaded.map((id, index) => ({ id, url: null, name: newFiles[index]?.name ?? "File" }))]);
    }
    return result?.id ?? savedId;
  };

  const saveDraft = async () => {
    setBusy("draft");
    try {
      await persist();
      toast.success("Revision saved as draft!");
      navigate(budgetRevisionData.listPath);
    } catch (error) {
      showError(error);
    } finally {
      setBusy("");
    }
  };

  const submit = async () => {
    if (lines.length === 0) {
      toast.error("Add at least one budget line before submitting.");
      document.getElementById("revision-lines")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    setBusy("submit");
    let id = savedId;
    try {
      id = await persist();
      await api.post(`/budget-workflow/${DOC_TYPE}/${id}/submit`, {});
      toast.success("Revision submitted for approval!");
      navigate(budgetRevisionData.listPath);
    } catch (error) {
      // Saved but not submitted: keep working on the saved draft.
      if (id && id !== savedId) {
        loadedFor.current = id;
        setSavedId(id);
        navigate(`${budgetRevisionData.formPath}?id=${id}`, { replace: true });
      }
      showError(error);
    } finally {
      setBusy("");
    }
  };

  // Clear empties the form (a saved revision keeps its budget, which cannot change).
  const clearForm = () => {
    setForm((current) => (savedId ? { ...EMPTY, estate: current.estate, financialYear: current.financialYear, budget: current.budget } : EMPTY));
    setLines([]);
    setAttachments([]);
    setNewFiles([]);
    setErrors({});
    toast.success("Form cleared.");
  };

  // ---- view -------------------------------------------------------------------------------------------------------
  if (savedId && saved.error) return <ErrorState message={saved.error.message} onRetry={saved.reload} />;

  const budgetChoices = budgets.data ?? [];
  const budgetMissing = form.budget && !budgetChoices.some((item) => item.value === form.budget);
  const lineError = (index) => errors[`lines.${index}.head`] ?? errors[`lines.${index}.revisionAmount`] ?? problems[`lines.${index}.head`] ?? problems[`lines.${index}.revisionAmount`];
  const generalLineProblem = errors.lines ?? (lines.length ? problems.lines : null);
  const draft = lineDialog;
  const draftOriginal = draft?.head ? (originalOf(draft.head) ?? 0) : null;
  const draftSigned = draft ? signFor(form.revisionType, draft.amount, draft.direction) : 0;

  return (
    <div className='w-full space-y-4'>
      {/* HEADER */}

      <div className='flex flex-col gap-3 rounded-xl border border-emerald-100 bg-emerald-50/50 p-4 sm:flex-row sm:items-center sm:justify-between'>
        <div className='flex min-w-0 items-start gap-3'>
          <span className='flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white text-blue-600 shadow-sm'>
            <SquarePen className='h-6 w-6' />
          </span>
          <div className='min-w-0'>
            <h1 className='text-xl font-bold text-blue-900'>
              {budgetRevisionData.title}
              {record && <span className={`ml-2 inline-block rounded px-2.5 py-0.5 align-middle text-xs font-semibold ${budgetRevisionData.statusBadge[record.status] ?? budgetRevisionData.statusBadge.DRAFT}`}>{record.statusLabel}</span>}
            </h1>
            <p className='text-sm text-blue-800'>{budgetRevisionData.subtitle}</p>
          </div>
        </div>
        <button type='button' onClick={() => navigate(budgetRevisionData.listPath)} className='flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50'>
          <ArrowLeft className='h-4 w-4' />
          Back to List
        </button>
      </div>

      {savedId && record && !record.editable && (
        <p className='rounded-md border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800'>This revision is {record.statusLabel}: it can be viewed but not changed (only a Draft or Returned revision can be edited).</p>
      )}

      {/* ROW 1: Revision Information | Budget Comparison */}

      <div className='grid grid-cols-1 gap-4 2xl:grid-cols-[1fr_26rem]'>
        <Card icon={Info} title='Revision Information'>
          <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4'>
            <Field label='Revision Code'>
              <div className={readOnlyBox}>{record?.code ?? nextCode.data?.code ?? "Auto"}</div>
            </Field>
            <Field label='Original Budget Code' required error={errors.budget ?? problems.budget}>
              <Select value={form.budget} onChange={(event) => pickBudget(event.target.value)} disabled={disabled || Boolean(savedId)} className={boxClass(errors.budget ?? problems.budget)}>
                <option value=''>{budgets.loading && !budgets.data ? "Loading..." : budgetChoices.length ? "Select approved budget" : "No approved budget"}</option>
                {budgetMissing && <option value={form.budget}>{record?.budgetCode ?? form.budget}</option>}
                {optionList(budgetChoices)}
              </Select>
            </Field>
            <Field label='Revision No.'>
              <div className={readOnlyBox}>{record?.revisionNo ?? nextCode.data?.revisionNo ?? "Auto"}</div>
            </Field>
            <Field label='Revision Type' required error={errors.revisionType}>
              <Select value={form.revisionType} onChange={(event) => pickType(event.target.value)} disabled={disabled} className={boxClass(errors.revisionType)}>
                {optionList(options.data?.revisionTypes)}
              </Select>
            </Field>
            <Field label='Estate' required>
              <Select value={form.estate} onChange={(event) => setForm((current) => ({ ...current, estate: event.target.value, budget: "" }))} disabled={disabled || Boolean(savedId)} className={boxClass()}>
                <option value=''>Select Estate</option>
                {optionList(approvedBudgets.estates(estates.data, form.estate))}
              </Select>
            </Field>
            <Field label='Financial Year'>
              <Select value={form.financialYear} onChange={(event) => setForm((current) => ({ ...current, financialYear: event.target.value, budget: "" }))} disabled={disabled || Boolean(savedId)} className={boxClass()}>
                <option value=''>Select Financial Year</option>
                {optionList(approvedBudgets.years(years.formYears(form.financialYear), form.estate, form.financialYear))}
              </Select>
            </Field>
            <Field label='Department' required error={errors.department}>
              <Select value={form.department} onChange={(event) => set("department", event.target.value)} disabled={disabled} className={boxClass(errors.department)}>
                <option value=''>Select Department</option>
                {optionList(formDepartments)}
              </Select>
            </Field>
            <Field label='Budget Category' required error={errors.category}>
              <Select value={form.category} onChange={(event) => set("category", event.target.value)} disabled={disabled} className={boxClass(errors.category)}>
                {optionList(options.data?.categories)}
              </Select>
            </Field>
            <Field label='Revision Title' required error={errors.title} className='sm:col-span-2 lg:col-span-3'>
              <input type='text' maxLength={150} value={form.title} disabled={disabled} onChange={(event) => set("title", event.target.value)} placeholder='e.g. Additional Budget for Fertilizer and Pesticide' className={boxClass(errors.title)} />
            </Field>
            <Field label='Revision Date' required error={errors.revisionDate}>
              <input type='date' value={form.revisionDate} disabled={disabled} onChange={(event) => set("revisionDate", event.target.value)} className={boxClass(errors.revisionDate)} />
            </Field>
          </div>
        </Card>

        <Card icon={Scale} title='Budget Comparison (This Department)' bodyClass='p-3'>
          <table data-all-rows className='w-full text-sm [&_td]:static!'>
            <thead>
              <tr className='bg-slate-50 text-slate-800'>
                <th className='px-3 py-2 text-left! font-bold'>Particulars</th>
                <th className='px-3 py-2 text-right! font-bold'>Amount (৳)</th>
              </tr>
            </thead>
            <tbody>
              {[
                ["Original Approved Budget", comparison?.originalApprovedBudget],
                ["Total Previous Revision", comparison?.totalPreviousRevision],
                [`Current Revision${typeLabel ? ` (${typeLabel})` : ""}`, comparison?.currentRevision],
              ].map(([label, value]) => (
                <tr key={label}>
                  <td className='px-3 py-2 text-left!'>{label}</td>
                  <td className={`px-3 py-2 text-right! ${Number(value) < 0 ? "text-red-600" : ""}`}>{comparison ? takaDigits(value) : "-"}</td>
                </tr>
              ))}
              <tr>
                <td className='rounded-l-md bg-emerald-100! px-3 py-2 text-left! font-bold text-slate-900'>Revised Budget (New)</td>
                <td className='rounded-r-md bg-emerald-100! px-3 py-2 text-right! font-bold text-slate-900'>{comparison ? takaDigits(comparison.revisedBudget) : "-"}</td>
              </tr>
              <tr>
                <td className='px-3 py-2 text-left!'>Change %</td>
                <td className='px-3 py-2 text-right!'>{comparison ? <span className={`inline-block rounded-full px-3 py-0.5 text-sm font-bold ${percentPill(comparison.changePercent)}`}>{percentText(comparison.changePercent)}</span> : "-"}</td>
              </tr>
            </tbody>
          </table>
          {!ready && <p className='mt-2 px-1 text-xs text-slate-500'>Select the budget, department and category to compare.</p>}
        </Card>
      </div>

      {/* ROW 2: Budget Lines | Justification + Attachments */}

      <div className='grid grid-cols-1 gap-4 2xl:grid-cols-[1fr_26rem]'>
        <div id='revision-lines' className='min-w-0 scroll-mt-4'>
          <Card
            icon={Layers}
            title='Revision Details – Budget Lines'
            className='h-full'
            action={
              <div className='flex flex-wrap gap-2'>
                <button type='button' onClick={() => openLine()} disabled={disabled} className='flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-md bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50'>
                  <Plus className='h-4 w-4' />
                  Add Line
                </button>
                <button type='button' onClick={() => importInput.current?.click()} disabled={disabled} className='flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50'>
                  <FileSpreadsheet className='h-4 w-4' />
                  {busy === "import" ? "Importing..." : "Import (Excel)"}
                </button>
                <button type='button' title='Download the Excel template for this budget and department' onClick={downloadTemplate} disabled={!form.budget} className='flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50'>
                  <Download className='h-4 w-4' />
                  Template
                </button>
                <input ref={importInput} type='file' accept='.xlsx' className='hidden' onChange={runImport} />
              </div>
            }
            bodyClass='p-3'
          >
            <div className='overflow-x-auto'>
              <table className='w-full min-w-[860px] text-sm [&_td]:static! [&_tfoot_td]:bg-emerald-50!'>
                <thead>
                  <tr className='border-b border-slate-300 bg-slate-50 text-xs text-slate-800'>
                    <th className='w-8 px-2 py-2.5 font-bold'>#</th>
                    <th className='px-2 py-2.5 text-left! font-bold'>Budget Head</th>
                    <th className='px-2 py-2.5 font-bold'>Category</th>
                    <th className='whitespace-nowrap px-2 py-2.5 text-right! font-bold'>Original Budget (৳)</th>
                    <th className='whitespace-nowrap px-2 py-2.5 text-right! font-bold'>Revision Amount (৳)</th>
                    <th className='whitespace-nowrap px-2 py-2.5 text-right! font-bold'>Revised Budget (৳)</th>
                    <th className='whitespace-nowrap px-2 py-2.5 font-bold'>Change %</th>
                    <th className='px-2 py-2.5 text-left! font-bold'>Remarks</th>
                    <th className='px-2 py-2.5 font-bold'>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className='px-3 py-6 text-slate-500'>
                        No budget lines yet. Use Add Line or Import (Excel).
                      </td>
                    </tr>
                  ) : (
                    rows.map((row, index) => {
                      const headInfo = heads.data?.find((item) => item.value === row.head);
                      const category = row.category ?? headInfo?.category ?? form.category;
                      const problem = lineError(index);
                      return (
                        <tr key={`${row.head}-${index}`} className={`border-b border-slate-300 ${problem ? "bg-red-50/60" : ""}`}>
                          <td className='px-2 py-2.5'>{index + 1}</td>
                          <td className='px-2 py-2.5 text-left!'>
                            <p className='font-medium text-slate-900'>{row.headLabel ?? headInfo?.label ?? row.head}</p>
                            {row.newHead && <span className='mt-0.5 inline-block rounded bg-blue-50 px-1.5 text-[11px] font-semibold text-blue-700'>New head</span>}
                            {problem && <p className='mt-0.5 text-xs text-red-600'>{problem}</p>}
                          </td>
                          <td className='px-2 py-2.5'>
                            <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${budgetRevisionData.categoryPill[category] ?? budgetRevisionData.categoryPill.OPEX}`}>{category}</span>
                          </td>
                          <td className='whitespace-nowrap px-2 py-2.5 text-right!'>{row.originalAmount === undefined ? "-" : takaDigits(row.originalAmount)}</td>
                          <td className={`whitespace-nowrap px-2 py-2.5 text-right! font-semibold ${row.revisionAmount < 0 ? "text-red-600" : "text-slate-900"}`}>{takaDigits(row.revisionAmount)}</td>
                          <td className='whitespace-nowrap px-2 py-2.5 text-right! font-semibold'>{row.revisedAmount === undefined ? "-" : takaDigits(row.revisedAmount)}</td>
                          <td className='px-2 py-2.5'>{row.changePercent === undefined ? "-" : <span className={`inline-block rounded px-2 py-0.5 text-xs font-bold ${percentPill(row.changePercent)}`}>{percentText(row.changePercent)}</span>}</td>
                          <td className='max-w-48 px-2 py-2.5 text-left! text-xs text-slate-700'>
                            <span title={row.remarks || undefined} className='line-clamp-2'>
                              {row.remarks || "-"}
                            </span>
                          </td>
                          <td className='px-2 py-2.5'>
                            <div className='flex justify-center gap-1'>
                              <button type='button' title='Edit' disabled={disabled} onClick={() => openLine(index)} className={`${iconButton} text-blue-600 hover:bg-blue-50`}>
                                <Pencil className='h-4 w-4' />
                              </button>
                              <button type='button' title='Remove' disabled={disabled} onClick={() => removeLine(index)} className={`${iconButton} text-red-500 hover:bg-red-50`}>
                                <Trash2 className='h-4 w-4' />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {rows.length > 0 && (
                  <tfoot>
                    <tr className='font-bold text-slate-900'>
                      <td className='px-2 py-2.5 text-left!' colSpan={3}>
                        Total
                      </td>
                      <td className='whitespace-nowrap px-2 py-2.5 text-right!'>{totals ? takaDigits(totals.originalAmount) : "-"}</td>
                      <td className={`whitespace-nowrap px-2 py-2.5 text-right! ${Number(totals?.revisionAmount) < 0 ? "text-red-600" : ""}`}>{takaDigits(totals?.revisionAmount ?? rows.reduce((total, row) => total + row.revisionAmount, 0))}</td>
                      <td className='whitespace-nowrap px-2 py-2.5 text-right!'>{totals ? takaDigits(totals.revisedAmount) : "-"}</td>
                      <td className='px-2 py-2.5'>{totals ? percentText(totals.changePercent) : "-"}</td>
                      <td colSpan={2} />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
            {generalLineProblem && <p className='mt-2 rounded-md bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800'>{generalLineProblem}</p>}
            {form.revisionType === "REALLOCATION" && <p className='mt-2 text-xs text-slate-500'>Reallocation: minus amounts (red) are taken from a head, plus amounts are given to a head; the lines must add up to 0.</p>}
          </Card>
        </div>

        <div className='grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-1'>
          <Card icon={FileText} title='Revision Justification'>
            <textarea
              rows={4}
              maxLength={2000}
              value={form.justification}
              disabled={disabled}
              onChange={(event) => set("justification", event.target.value)}
              placeholder='Why is this revision needed?'
              className={`w-full rounded-md border px-3 py-2 text-sm outline-none focus:border-emerald-600 disabled:bg-slate-100 ${errors.justification ? "border-red-500" : "border-slate-300"}`}
            />
            <FieldError message={errors.justification} />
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
                    disabled={disabled || attachments.length + newFiles.length >= MAX_FILES}
                    onClick={() => fileInput.current?.click()}
                    className='flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 text-sm font-semibold text-emerald-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50'
                  >
                    <Plus className='h-4 w-4' />
                    Add Attachment
                  </button>
                  <input ref={fileInput} type='file' multiple accept='.pdf,.xlsx,.jpg,.jpeg,.png' className='hidden' onChange={pickFiles} />
                  <p className='text-xs text-slate-500'>
                    PDF, XLSX, JPG or PNG, up to {MAX_MB} MB each, at most {MAX_FILES} files.
                  </p>
                </>
              )}
              <FieldError message={errors.attachments} />
            </div>
          </Card>
        </div>
      </div>

      {/* ROW 3: Monthly Impact | Trend + Workflow | Remarks */}

      <div className='grid grid-cols-1 gap-4 2xl:grid-cols-[1fr_26rem]'>
        <div className='grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]'>
          <Card icon={CalendarDays} title='Monthly Impact (Revised Allocation)' bodyClass='p-3'>
            <div className='overflow-x-auto'>
              <table data-all-rows className='w-full min-w-[340px] text-xs [&_td]:static! [&_tfoot_td]:bg-emerald-50!'>
                <thead>
                  <tr className='bg-slate-50 text-slate-800'>
                    <th className='px-2 py-2 text-left! font-bold'>Month</th>
                    <th className='px-2 py-2 text-right! font-bold'>Original (৳)</th>
                    <th className='px-2 py-2 text-right! font-bold'>Revision (৳)</th>
                    <th className='px-2 py-2 text-right! font-bold'>Revised (৳)</th>
                  </tr>
                </thead>
                <tbody className='divide-y divide-slate-100'>
                  {(months.length ? months : Array.from({ length: 12 }, (_, index) => ({ month: index + 1, label: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][index] }))).map((month) => (
                    <tr key={month.month}>
                      <td className='px-2 py-1.5 text-left!'>{month.label}</td>
                      <td className='whitespace-nowrap px-2 py-1.5 text-right!'>{month.original === undefined ? "-" : takaDigits(month.original)}</td>
                      <td className={`whitespace-nowrap px-2 py-1.5 text-right! ${Number(month.revision) < 0 ? "text-red-600" : ""}`}>{month.revision === undefined ? "-" : takaDigits(month.revision)}</td>
                      <td className='whitespace-nowrap px-2 py-1.5 text-right!'>{month.revised === undefined ? "-" : takaDigits(month.revised)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className='font-bold text-slate-900'>
                    <td className='px-2 py-2 text-left!'>Total</td>
                    <td className='whitespace-nowrap px-2 py-2 text-right!'>{monthsTotal ? takaDigits(monthsTotal.original) : "-"}</td>
                    <td className={`whitespace-nowrap px-2 py-2 text-right! ${Number(monthsTotal?.revision) < 0 ? "text-red-600" : ""}`}>{monthsTotal ? takaDigits(monthsTotal.revision) : "-"}</td>
                    <td className='whitespace-nowrap px-2 py-2 text-right!'>{monthsTotal ? takaDigits(monthsTotal.revised) : "-"}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>

          <div className='grid min-w-0 grid-cols-1 gap-4'>
            <Card icon={BarChart3} title='Budget Trend – Original vs Revised' bodyClass='p-3'>
              <div className='h-64'>
                {trend.length ? (
                  <ResponsiveContainer width='100%' height='100%'>
                    <BarChart data={trend} margin={{ top: 4, right: 4, left: -8, bottom: 0 }}>
                      <CartesianGrid strokeDasharray='3 3' vertical={false} />
                      <XAxis dataKey='label' tick={{ fontSize: 10 }} interval={0} />
                      <YAxis tick={{ fontSize: 10 }} label={{ value: "Amount (Lakh)", angle: -90, position: "insideLeft", style: { fontSize: 10 } }} />
                      <Tooltip formatter={(value) => `৳${value} Lakh`} />
                      <Legend verticalAlign='top' height={28} iconType='square' wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey='original' name='Original Budget' fill={budgetRevisionData.originalColor} radius={[2, 2, 0, 0]} />
                      <Bar dataKey='revised' name='Revised Budget' fill={budgetRevisionData.revisedColor} radius={[2, 2, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <p className='flex h-full items-center justify-center text-center text-sm text-slate-500'>Add budget lines to see the trend.</p>
                )}
              </div>
            </Card>

            <Card icon={GitBranch} title='Approval Workflow'>
              {workflow?.steps?.length ? <WorkflowSteps workflow={workflow} /> : <p className='text-sm text-slate-500'>{liveWorkflow.loading || settings.loading ? "Loading..." : "No approval levels are set in Budget Settings."}</p>}
            </Card>
          </div>
        </div>

        <Card icon={MessageSquare} title='Remarks (Optional)' className='h-fit'>
          <textarea
            rows={4}
            maxLength={2000}
            value={form.remarks}
            disabled={disabled}
            onChange={(event) => set("remarks", event.target.value)}
            placeholder='Enter any additional remarks...'
            className={`w-full rounded-md border px-3 py-2 text-sm outline-none focus:border-emerald-600 disabled:bg-slate-100 ${errors.remarks ? "border-red-500" : "border-slate-300"}`}
          />
          <FieldError message={errors.remarks} />
        </Card>
      </div>

      {/* ACTIONS */}

      <div className='grid grid-cols-1 gap-2 sm:flex sm:justify-end'>
        <button type='button' onClick={clearForm} disabled={disabled} className='flex h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60'>
          <RotateCcw className='h-4 w-4' />
          Clear
        </button>
        <button type='button' onClick={saveDraft} disabled={disabled} className='flex h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60'>
          <Save className='h-4 w-4' />
          {busy === "draft" ? "Saving..." : "Save Draft"}
        </button>
        <button type='button' onClick={submit} disabled={disabled} className='flex h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md bg-emerald-700 px-6 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60'>
          <Send className='h-4 w-4' />
          {busy === "submit" ? "Submitting..." : "Submit for Approval"}
        </button>
      </div>

      {/* ADD / EDIT LINE POPUP */}

      {draft && (
        <div className='fixed inset-0 z-[9999] flex items-start justify-center overflow-y-auto bg-black/40 px-3 py-6 sm:px-4' onMouseDown={(event) => event.target === event.currentTarget && closeLine()}>
          <form onSubmit={saveLine} role='dialog' aria-modal='true' aria-label={draft.index === null ? "Add Line" : "Edit Line"} className='w-full max-w-lg rounded-lg bg-white shadow-xl'>
            <div className='flex items-center gap-3 border-b border-slate-100 px-5 py-3'>
              <h2 className='mr-auto text-base font-bold text-emerald-800'>{draft.index === null ? "Add Budget Line" : `Edit Line ${draft.index + 1}`}</h2>
              <button type='button' aria-label='Close' onClick={closeLine} className='cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-slate-100'>
                <X className='h-5 w-5' />
              </button>
            </div>
            <div className='grid grid-cols-1 gap-3 p-5 sm:grid-cols-2'>
              <Field label='Budget Head' required error={draft.error.head} className='sm:col-span-2'>
                <Select value={draft.head} onChange={(event) => setLineDialog({ ...draft, head: event.target.value, error: {} })} className={boxClass(draft.error.head)}>
                  <option value=''>Select Budget Head</option>
                  {deptHeadList.length > 0 && (
                    <optgroup label='Heads in this department'>
                      {deptHeadList
                        .filter((item) => !usedHeads(draft.index).includes(item.head))
                        .map((item) => (
                          <option key={item.head} value={item.head}>
                            {item.headLabel} ({taka(item.amount)})
                          </option>
                        ))}
                    </optgroup>
                  )}
                  {form.revisionType !== "DECREASE" && otherHeads.length > 0 && (
                    <optgroup label='Other heads (new in this department)'>
                      {otherHeads
                        .filter((item) => !usedHeads(draft.index).includes(item.value))
                        .map((item) => (
                          <option key={item.value} value={item.value}>
                            {item.label}
                          </option>
                        ))}
                    </optgroup>
                  )}
                </Select>
              </Field>
              <Field label='Original Budget (৳)'>
                <div className={readOnlyBox}>{draftOriginal === null ? "-" : takaDigits(draftOriginal)}</div>
              </Field>
              {form.revisionType === "REALLOCATION" ? (
                <Field label='Direction' required>
                  <Select value={draft.direction} onChange={(event) => setLineDialog({ ...draft, direction: event.target.value })} className={boxClass()}>
                    <option value='+'>Add to this head (To)</option>
                    <option value='-'>Take from this head (From)</option>
                  </Select>
                </Field>
              ) : (
                <Field label='Change'>
                  <div className={`${readOnlyBox} ${form.revisionType === "DECREASE" ? "text-red-600!" : "text-emerald-700!"}`}>{form.revisionType === "DECREASE" ? "Decrease (minus)" : "Increase (plus)"}</div>
                </Field>
              )}
              <Field label='Revision Amount (৳)' required error={draft.error.amount}>
                <input type='number' min='0' step='0.01' inputMode='decimal' value={draft.amount} onChange={(event) => setLineDialog({ ...draft, amount: event.target.value, error: {} })} placeholder='0' className={`${boxClass(draft.error.amount)} text-right`} />
              </Field>
              <Field label='Revised Budget (৳)'>
                <div className={`${readOnlyBox} justify-end font-semibold`}>{draftOriginal === null ? "-" : takaDigits((draftOriginal ?? 0) + draftSigned)}</div>
              </Field>
              <Field label='Remarks' className='sm:col-span-2'>
                <input type='text' maxLength={250} value={draft.remarks} onChange={(event) => setLineDialog({ ...draft, remarks: event.target.value })} placeholder='e.g. Additional requirement due to expanded area' className={boxClass()} />
              </Field>
            </div>
            <div className='flex flex-col-reverse gap-2 border-t border-slate-100 px-5 py-3 sm:flex-row sm:justify-end'>
              <button type='button' onClick={closeLine} className='h-11 cursor-pointer rounded-md border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-700 hover:bg-slate-50'>
                Cancel
              </button>
              <button type='submit' className='h-11 cursor-pointer rounded-md bg-emerald-700 px-6 text-sm font-semibold text-white hover:bg-emerald-800'>
                {draft.index === null ? "Add Line" : "Update Line"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default BudgetRevision;
