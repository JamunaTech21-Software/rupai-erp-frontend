import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  Calculator,
  ClipboardPen,
  Download,
  FileText,
  GitBranch,
  Info,
  Layers,
  Paperclip,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Scale,
  Send,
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
import budgetTransferData from "../../data/Budget/budgetTransferData";

const DOC_TYPE = budgetTransferData.docType;
const ATTACHMENT_MIME = ["application/pdf", "image/jpeg", "image/png", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"];
const MAX_FILES = 10;
const MAX_MB = 10;
const today = () => new Date().toLocaleDateString("en-CA");
const EMPTY = { transferDate: today(), financialYear: "", estate: "", department: "", transferType: "WITHIN_DEPARTMENT", title: "", remarks: "", justification: "" };
const EMPTY_PAIR = { fromHead: "", fromSubHead: "", toHead: "", toSubHead: "", amount: "", remarks: "" };

const boxClass = (error) =>
  `h-10 w-full rounded-md border bg-white px-3 text-sm outline-none focus:border-emerald-600 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600 ${error ? "border-red-500" : "border-slate-300"}`;
const readOnlyBox = "flex h-10 w-full items-center rounded-md border border-slate-200 bg-slate-100 px-3 text-sm text-slate-600";
const iconButton = "cursor-pointer rounded p-1 disabled:cursor-not-allowed disabled:opacity-40";
const signed = (value) => `${Number(value) > 0 ? "+" : ""}${takaDigits(value)}`;

const FieldError = ({ message }) => (message ? <p className='mt-1 text-xs text-red-500'>{message}</p> : null);

// The label fills the spare height of its grid row, so the boxes in a row line up even when a long label wraps.
const Field = ({ label, required, optional, error, className = "", children }) => (
  <div className={`flex min-w-0 flex-col ${className}`}>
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

const Card = ({ icon: Icon, title, action, children, className = "", bodyClass = "p-4" }) => (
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

const optionList = (items) =>
  (items ?? []).map((item) => (
    <option key={item.value} value={item.value}>
      {item.label}
    </option>
  ));

// Approved Budget / Actual / Committed / Available of the picked head (From or To box).
const PositionRow = ({ position }) => (
  // mt-auto keeps the figures at the bottom of the box, so the From and To rows line up when one box shows a warning.
  // Large screens: the four figures stay on one line with no wrapping (the row scrolls sideways if the box is too narrow).
  <dl className='mt-auto grid grid-cols-2 pt-3 gap-2 text-center sm:grid-cols-4 lg:flex lg:gap-1 lg:overflow-x-auto'>
    {[
      ["Approved Budget", position?.budget],
      ["Actual Expense", position?.actual],
      ["Committed", position?.committed],
      ["Available", position?.available],
    ].map(([label, value], index) => (
      <div key={label} className={`min-w-0 rounded-md px-1 py-1.5 lg:min-w-max lg:flex-1 ${index === 3 ? "bg-emerald-100" : ""}`}>
        <dt className='text-[11px] text-slate-600 lg:whitespace-nowrap'>{label}</dt>
        <dd className={`whitespace-nowrap text-sm font-semibold ${index === 3 ? "text-emerald-800" : "text-slate-900"}`}>{position ? taka(value) : "-"}</dd>
      </div>
    ))}
  </dl>
);

const BudgetTransfer = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [savedId, setSavedId] = useState(searchParams.get("id"));

  const [form, setForm] = useState(EMPTY);
  const [lines, setLines] = useState([]); // { fromHead, fromSubHead, toHead, toSubHead, amount, remarks }
  const [pair, setPair] = useState(EMPTY_PAIR); // the From / To boxes
  const [pairErrors, setPairErrors] = useState({});
  const [editingIndex, setEditingIndex] = useState(null);
  const [attachments, setAttachments] = useState([]);
  const [newFiles, setNewFiles] = useState([]);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(""); // "draft" | "submit"
  const fileInput = useRef(null);
  const loadedFor = useRef(null);

  // ---- lists ------------------------------------------------------------------------------------------------------
  const options = useApi(() => api.get("/budget-transfers/filter-options"), []);
  const formDepartments = useBudgetDepartments(form.department, options.data?.departments);
  // RP1-292 the estate's own years; the year follows the estate.
  const years = useFinancialYears(form.estate, { requireEstate: true, year: form.financialYear, setYear: (value) => setForm((current) => ({ ...current, financialYear: value })), mode: "filter", enabled: !savedId });
  const estates = useApi(() => api.get("/options/estates"), []);
  // Only the estates and years with an Approved annual budget (a transfer moves money inside one).
  const approvedBudgets = useBudgetPairs({ status: "APPROVED" });
  // RP1-300 the common head list (Master Data → Budget Head) and each head's sub heads.
  const heads = useApi(() => api.get("/options/budget-heads"), []);
  const fromSubs = useApi(() => (pair.fromHead ? api.get("/options/budget-sub-heads", { head: pair.fromHead }) : Promise.resolve([])), [pair.fromHead]);
  const toSubs = useApi(() => (pair.toHead ? api.get("/options/budget-sub-heads", { head: pair.toHead }) : Promise.resolve([])), [pair.toHead]);
  const nextCode = useApi(() => (!savedId && form.financialYear ? api.get("/budget-transfers/next-code", { financialYear: form.financialYear }) : Promise.resolve(null)), [savedId, form.financialYear]);
  const settings = useApi(() => (savedId ? Promise.resolve(null) : api.get("/budget-settings")), [savedId]);
  const liveWorkflow = useApi(() => (savedId ? api.get(`/budget-workflow/${DOC_TYPE}/${savedId}`) : Promise.resolve(null)), [savedId]);

  const scope = form.estate && form.financialYear && form.department ? { estate: form.estate, financialYear: form.financialYear, department: form.department } : null;
  const scopeKey = scope ? JSON.stringify(scope) : "";
  // Every head of the department with a budget (the From list), and the picked heads' boxes.
  const deptPosition = useApi(() => (scope ? api.get("/budget-transfers/position", scope) : Promise.resolve(null)), [scopeKey]);
  const fromPosition = useApi(() => (scope && pair.fromHead ? api.get("/budget-transfers/position", { ...scope, head: pair.fromHead }) : Promise.resolve(null)), [scopeKey, pair.fromHead]);
  const toPosition = useApi(() => (scope && pair.toHead ? api.get("/budget-transfers/position", { ...scope, head: pair.toHead }) : Promise.resolve(null)), [scopeKey, pair.toHead]);

  // A new transfer starts on "Select Estate" and "Select Financial Year": both are picked by the user.

  // ---- a saved transfer -------------------------------------------------------------------------------------------
  const saved = useApi(() => (savedId ? api.get(`/budget-transfers/${savedId}`) : Promise.resolve(null)), [savedId]);
  const record = saved.data;
  const editable = !savedId || Boolean(record?.editable);
  const disabled = !editable || Boolean(busy);

  useEffect(() => {
    if (!record || loadedFor.current === record.id) return;
    loadedFor.current = record.id;
    setForm({
      transferDate: record.transferDate ?? today(),
      financialYear: record.financialYear ?? "",
      estate: record.estate ?? "",
      department: record.department ?? "",
      transferType: record.transferType ?? "WITHIN_DEPARTMENT",
      title: record.title ?? "",
      remarks: record.remarks ?? "",
      justification: record.justification ?? "",
    });
    setLines(
      (record.lines ?? []).map((line) => ({
        fromHead: line.fromHead,
        fromSubHead: line.fromSubHead ?? "",
        toHead: line.toHead,
        toSubHead: line.toSubHead ?? "",
        amount: Number(line.amount) || 0,
        remarks: line.remarks ?? "",
      })),
    );
    setAttachments((record.attachments ?? []).map((id, index) => ({ id, url: record.attachmentsUrl?.[index] ?? null, name: record.attachmentsName?.[index] ?? `File ${index + 1}` })));
  }, [record]);

  // ---- figures: preview while editing, the saved impact when locked ---------------------------------------------------
  const [previewKey, setPreviewKey] = useState("");
  useEffect(() => {
    const key =
      scope && editable && lines.length
        ? JSON.stringify({
            ...scope,
            lines: lines.map((line) => ({ fromHead: line.fromHead, fromSubHead: line.fromSubHead || null, toHead: line.toHead, toSubHead: line.toSubHead || null, amount: Number(line.amount), remarks: line.remarks || null })),
          })
        : "";
    const timer = setTimeout(() => setPreviewKey(key), 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeKey, editable, lines]);
  const preview = useApi(() => (previewKey ? api.post("/budget-transfers/preview", JSON.parse(previewKey), { quiet: true }) : Promise.resolve(null)), [previewKey]);
  const savedImpact = useApi(() => (savedId && record && !record.editable ? api.get(`/budget-transfers/${savedId}/impact`) : Promise.resolve(null)), [savedId, record?.editable]);
  const impact = editable ? (previewKey ? preview.data : null) : savedImpact.data;
  const problems = editable ? (impact?.problems ?? {}) : {};
  const scopeError = deptPosition.error?.fields?.financialYear ?? deptPosition.error?.fields?.department ?? preview.error?.fields?.financialYear;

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
  const setPairValue = (key, value) => {
    setPair((current) => ({
      ...current,
      [key]: value,
      ...(key === "fromHead" ? { fromSubHead: "" } : {}),
      ...(key === "toHead" ? { toSubHead: "" } : {}),
    }));
    setPairErrors((current) => ({ ...current, [key]: undefined }));
  };

  const headList = heads.data ?? [];
  const deptHeads = deptPosition.data?.heads ?? [];
  const fromCategory = headList.find((item) => item.value === pair.fromHead)?.category;
  // To: another head of the same category (it may be new in the department).
  const toChoices = headList.filter((item) => item.value !== pair.fromHead && (!fromCategory || item.category === fromCategory));
  const fromBox = fromPosition.data?.heads?.[0];
  const toBox = toPosition.data?.heads?.[0];

  const clearLineErrors = () => setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith("lines"))));

  // Add Line: the From / To pair with its amount goes into Transfer Lines (Update Line when a line is being changed).
  const addLine = () => {
    if (!scope) return toast.error("Select the financial year, estate and department first.");
    const problem = {};
    if (!pair.fromHead) problem.fromHead = "Select the head to transfer from.";
    if (!pair.toHead) problem.toHead = "Select the head to transfer to.";
    else if (pair.toHead === pair.fromHead) problem.toHead = "Pick a different budget head.";
    if (!(Number(pair.amount) > 0)) problem.amount = "Enter an amount above 0.";
    else if (fromBox && Number(pair.amount) > fromBox.available) problem.amount = `Only ${taka(fromBox.available)} is available in ${fromBox.headLabel}.`;
    if (Object.keys(problem).length) {
      setPairErrors(problem);
      return toast.error(Object.values(problem)[0]);
    }
    const line = { ...pair, amount: Number(pair.amount), remarks: pair.remarks.trim() };
    setLines((current) => (editingIndex === null ? [...current, line] : current.map((item, index) => (index === editingIndex ? line : item))));
    toast.success(editingIndex === null ? "Transfer line added." : "Transfer line updated.");
    setEditingIndex(null);
    setPair((current) => ({ ...EMPTY_PAIR, fromHead: current.fromHead, toHead: current.toHead }));
    setPairErrors({});
    clearLineErrors();
  };
  const editLine = (index) => {
    const line = lines[index];
    setEditingIndex(index);
    setPair({ ...line, amount: String(line.amount) });
    setPairErrors({});
    document.getElementById("transfer-details")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const cancelEdit = () => {
    setEditingIndex(null);
    setPair(EMPTY_PAIR);
    setPairErrors({});
  };
  const removeLine = (index) => {
    setLines((current) => current.filter((_, i) => i !== index));
    if (editingIndex === index) cancelEdit();
    clearLineErrors();
    toast.success("Transfer line removed.");
  };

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

  // ---- save / submit ----------------------------------------------------------------------------------------------
  const showError = (error) => {
    const fields = error?.fields ?? {};
    setErrors(fields);
    toast.error(fields.status ?? fields.financialYear ?? fields.department ?? fields.lines ?? error?.message ?? "Something went wrong");
  };

  const persist = async () => {
    const uploaded = [];
    for (const file of newFiles) uploaded.push((await api.upload(file)).id);
    const body = {
      transferDate: form.transferDate,
      financialYear: form.financialYear,
      estate: form.estate,
      department: form.department,
      transferType: form.transferType,
      title: form.title.trim(),
      remarks: form.remarks.trim(),
      justification: form.justification.trim(),
      attachments: [...attachments.map((file) => file.id), ...uploaded],
      lines: lines.map((line) => ({ fromHead: line.fromHead, fromSubHead: line.fromSubHead || null, toHead: line.toHead, toSubHead: line.toSubHead || null, amount: Number(line.amount), remarks: line.remarks?.trim() || null })),
    };
    // An unchanged saved draft is already saved (the backend refuses an edit that changes nothing).
    const result = savedId ? await api.put(`/budget-transfers/${savedId}`, body).catch((error) => (isNoChanges(error) ? null : Promise.reject(error))) : await api.post("/budget-transfers", body);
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
      toast.success("Transfer saved as draft!");
      navigate(budgetTransferData.listPath);
    } catch (error) {
      showError(error);
    } finally {
      setBusy("");
    }
  };

  const submit = async () => {
    if (lines.length === 0) {
      toast.error("Add at least one transfer line before submitting.");
      document.getElementById("transfer-details")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    setBusy("submit");
    let id = savedId;
    try {
      id = await persist();
      await api.post(`/budget-workflow/${DOC_TYPE}/${id}/submit`, {});
      toast.success("Transfer submitted for approval!");
      navigate(budgetTransferData.listPath);
    } catch (error) {
      // Saved but not submitted: keep working on the saved draft.
      if (id && id !== savedId) {
        loadedFor.current = id;
        setSavedId(id);
        navigate(`${budgetTransferData.formPath}?id=${id}`, { replace: true });
      }
      showError(error);
    } finally {
      setBusy("");
    }
  };

  // Clear empties the form (estate and financial year stay picked).
  const clearForm = () => {
    setForm((current) => ({ ...EMPTY, estate: current.estate, financialYear: current.financialYear }));
    setLines([]);
    setPair(EMPTY_PAIR);
    setPairErrors({});
    setEditingIndex(null);
    setAttachments([]);
    setNewFiles([]);
    setErrors({});
    toast.success("Form cleared.");
  };

  // ---- view -------------------------------------------------------------------------------------------------------
  if (savedId && saved.error) return <ErrorState message={saved.error.message} onRetry={saved.reload} />;

  const departmentLabel = options.data?.departments?.find((item) => item.value === form.department)?.label;
  const positionRows = impact?.position?.length ? impact.position : [fromBox, toBox].filter(Boolean);
  const summary = impact?.summary;
  const after = impact?.afterTransfer ?? [];
  const totalAmount = lines.reduce((total, line) => total + (Number(line.amount) || 0), 0);
  const lineError = (index) =>
    ["fromHead", "fromSubHead", "toHead", "toSubHead", "amount"].map((key) => errors[`lines.${index}.${key}`] ?? problems[`lines.${index}.${key}`]).find(Boolean);
  const generalLineProblem = errors.lines;

  return (
    <div className='w-full space-y-4'>
      {/* HEADER */}

      <div className='flex flex-col gap-3 rounded-xl border border-emerald-100 bg-emerald-50/50 p-4 sm:flex-row sm:items-center sm:justify-between'>
        <div className='flex min-w-0 items-start gap-3'>
          <span className='flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white text-blue-600 shadow-sm'>
            <ArrowLeftRight className='h-6 w-6' />
          </span>
          <div className='min-w-0'>
            <h1 className='text-xl font-bold text-blue-900'>
              {budgetTransferData.title}
              {record && <span className={`ml-2 inline-block rounded px-2.5 py-0.5 align-middle text-xs font-semibold ${budgetTransferData.statusBadge[record.status] ?? budgetTransferData.statusBadge.DRAFT}`}>{record.statusLabel}</span>}
            </h1>
            <p className='text-sm text-blue-800'>{budgetTransferData.subtitle}</p>
          </div>
        </div>
        <button type='button' onClick={() => navigate(budgetTransferData.listPath)} className='flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50'>
          <ArrowLeft className='h-4 w-4' />
          Back to Transfer List
        </button>
      </div>

      {savedId && record && !record.editable && (
        <p className='rounded-md border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800'>This transfer is {record.statusLabel}: it can be viewed but not changed (only a Draft or Returned transfer can be edited).</p>
      )}
      {scopeError && <p className='rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700'>{scopeError}</p>}

      {/* ROW 1: Transfer Information | Budget Position */}

      <div className='grid grid-cols-1 gap-4 2xl:grid-cols-[1fr_29rem]'>
        <Card icon={Info} title='Transfer Information'>
          <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3'>
            <Field label='Transfer Code'>
              <div className={readOnlyBox}>{record?.code ?? nextCode.data?.code ?? "Auto"}</div>
            </Field>
            <Field label='Transfer Date' required error={errors.transferDate}>
              <input type='date' value={form.transferDate} max={today()} disabled={disabled} onChange={(event) => set("transferDate", event.target.value)} className={boxClass(errors.transferDate)} />
            </Field>
            <Field label='Estate' required error={errors.estate}>
              <Select value={form.estate} onChange={(event) => set("estate", event.target.value)} disabled={disabled} className={boxClass(errors.estate)}>
                <option value=''>Select Estate</option>
                {optionList(approvedBudgets.estates(estates.data, form.estate))}
              </Select>
            </Field>
            <Field label='Financial Year' required error={errors.financialYear}>
              <Select value={form.financialYear} onChange={(event) => set("financialYear", event.target.value)} disabled={disabled || !form.estate} className={boxClass(errors.financialYear)}>
                <option value=''>{form.estate ? "Select Financial Year" : "Select an estate first"}</option>
                {optionList(approvedBudgets.years(years.formYears(form.financialYear), form.estate, form.financialYear))}
              </Select>
            </Field>
            <Field label='Department' required error={errors.department}>
              <Select value={form.department} onChange={(event) => set("department", event.target.value)} disabled={disabled} className={boxClass(errors.department)}>
                <option value=''>Select Department</option>
                {optionList(formDepartments)}
              </Select>
            </Field>
            <Field label='Transfer Type' required error={errors.transferType}>
              <Select value={form.transferType} onChange={(event) => set("transferType", event.target.value)} disabled={disabled} className={boxClass(errors.transferType)}>
                {optionList(options.data?.transferTypes)}
              </Select>
            </Field>
            <Field label='Transfer Title' required error={errors.title} className='sm:col-span-2 lg:col-span-2'>
              <input type='text' maxLength={150} value={form.title} disabled={disabled} onChange={(event) => set("title", event.target.value)} placeholder='e.g. Transfer from Fertilizer to Maintenance' className={boxClass(errors.title)} />
            </Field>
            <Field label='Remarks' optional error={errors.remarks}>
              <input type='text' maxLength={2000} value={form.remarks} disabled={disabled} onChange={(event) => set("remarks", event.target.value)} placeholder='Enter remarks...' className={boxClass(errors.remarks)} />
            </Field>
          </div>
        </Card>

        <Card icon={BarChart3} title={`Budget Position${departmentLabel ? ` (Department: ${departmentLabel.replace(/ \(.*\)$/, "")})` : ""}`} bodyClass='p-3'>
          <div className='overflow-x-auto'>
            <table data-all-rows className='w-full min-w-[380px] text-sm [&_td]:static!'>
              <thead>
                <tr className='bg-slate-50 text-xs text-slate-800'>
                  <th className='px-2 py-2 text-left! font-bold'>Particulars</th>
                  <th className='px-2 py-2 text-right! font-bold'>Budget (৳)</th>
                  <th className='px-2 py-2 text-right! font-bold'>Actual (৳)</th>
                  <th className='px-2 py-2 text-right! font-bold'>Committed (৳)</th>
                  <th className='px-2 py-2 text-right! font-bold'>Available (৳)</th>
                </tr>
              </thead>
              <tbody className='divide-y divide-slate-100'>
                {positionRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className='px-2 py-6 text-slate-500'>
                      Pick the From and To budget heads to see their position.
                    </td>
                  </tr>
                ) : (
                  positionRows.map((row) => (
                    <tr key={row.head}>
                      <td className='px-2 py-2 text-left!'>{row.headLabel}</td>
                      <td className='whitespace-nowrap px-2 py-2 text-right!'>{takaDigits(row.budget)}</td>
                      <td className='whitespace-nowrap px-2 py-2 text-right!'>{takaDigits(row.actual)}</td>
                      <td className='whitespace-nowrap px-2 py-2 text-right!'>{takaDigits(row.committed)}</td>
                      <td className='whitespace-nowrap px-2 py-2 text-right!'>
                        <span className='rounded-md bg-emerald-100 px-2 py-0.5 font-bold text-emerald-800'>{takaDigits(row.available)}</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* ROW 2: Transfer Details (From / To) | Transfer Summary */}

      <div className='grid grid-cols-1 gap-4 2xl:grid-cols-[1fr_29rem]'>
        <div id='transfer-details' className='min-w-0 scroll-mt-4'>
          <Card icon={ArrowLeftRight} title='Transfer Details' className='h-full'>
            <div className='grid grid-cols-1 gap-4 xl:grid-cols-2'>
              <div className='flex min-w-0 flex-col rounded-lg border border-red-100 p-3'>
                <h4 className='mb-2 flex items-center gap-1.5 rounded-md bg-red-50 px-2 py-1.5 text-sm font-bold'>
                  <ArrowUpRight className='h-4 w-4 text-red-600' />
                  <span className='text-red-600'>From (Debit)</span>
                  <span className='text-blue-900'>– Source Budget</span>
                </h4>
                <div className='grid grid-cols-1 items-start gap-3 sm:grid-cols-2'>
                  <Field label='Budget Head' required error={pairErrors.fromHead}>
                    <Select value={pair.fromHead} onChange={(event) => setPairValue("fromHead", event.target.value)} disabled={disabled || !scope} className={boxClass(pairErrors.fromHead)}>
                      <option value=''>{!scope ? "Select department first" : deptPosition.loading ? "Loading..." : deptHeads.length ? "Select Budget Head" : "No budget heads"}</option>
                      {deptHeads.map((item) => (
                        <option key={item.head} value={item.head}>
                          {item.headLabel}
                        </option>
                      ))}
                    </Select>
                    {!scope && editable && <p className='mt-1 text-xs text-slate-500'>Pick the financial year, estate and department above to load the heads.</p>}
                    {scope && !deptPosition.loading && !deptPosition.error && !deptHeads.length && (
                      <p className='mt-1 text-xs text-amber-700'>
                        {departmentLabel || "This department"} has no budget heads in {deptPosition.data?.budget?.budgetCode ?? "this budget"}. Add heads to it in Budget Entry, or pick another department.
                      </p>
                    )}
                  </Field>
                  <Field label='Sub Head' optional>
                    <Select value={pair.fromSubHead} onChange={(event) => setPairValue("fromSubHead", event.target.value)} disabled={disabled || !pair.fromHead || !fromSubs.data?.length} className={boxClass()}>
                      <option value=''>{pair.fromHead && !fromSubs.loading && !fromSubs.data?.length ? "No sub heads" : "Select Sub Head"}</option>
                      {optionList(fromSubs.data)}
                    </Select>
                  </Field>
                </div>
                <PositionRow position={fromBox} />
              </div>

              <div className='flex min-w-0 flex-col rounded-lg border border-emerald-100 p-3'>
                <h4 className='mb-2 flex items-center gap-1.5 rounded-md bg-emerald-50 px-2 py-1.5 text-sm font-bold text-emerald-800'>
                  <ArrowDown className='h-4 w-4' />
                  To (Credit) – Target Budget
                </h4>
                <div className='grid grid-cols-1 items-start gap-3 sm:grid-cols-2'>
                  <Field label='Budget Head' required error={pairErrors.toHead}>
                    <Select value={pair.toHead} onChange={(event) => setPairValue("toHead", event.target.value)} disabled={disabled || !scope} className={boxClass(pairErrors.toHead)}>
                      <option value=''>{scope ? "Select Budget Head" : "Select department first"}</option>
                      {optionList(toChoices)}
                    </Select>
                  </Field>
                  <Field label='Sub Head' optional>
                    <Select value={pair.toSubHead} onChange={(event) => setPairValue("toSubHead", event.target.value)} disabled={disabled || !pair.toHead || !toSubs.data?.length} className={boxClass()}>
                      <option value=''>{pair.toHead && !toSubs.loading && !toSubs.data?.length ? "No sub heads" : "Select Sub Head"}</option>
                      {optionList(toSubs.data)}
                    </Select>
                  </Field>
                </div>
                <PositionRow position={toBox} />
              </div>
            </div>

            <div className='mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[14rem_1fr_auto] lg:items-start'>
              <Field label='Transfer Amount (৳)' required error={pairErrors.amount}>
                <input type='number' min='0' step='0.01' inputMode='decimal' value={pair.amount} disabled={disabled} onChange={(event) => setPairValue("amount", event.target.value)} placeholder='0' className={`${boxClass(pairErrors.amount)} text-right`} />
              </Field>
              <Field label='Line Remarks' optional>
                <input type='text' maxLength={250} value={pair.remarks} disabled={disabled} onChange={(event) => setPairValue("remarks", event.target.value)} placeholder='e.g. Reallocation' className={boxClass()} />
              </Field>
              <div className='flex gap-2 sm:col-span-2 lg:col-span-1 lg:mt-5'>
                {editingIndex !== null && (
                  <button type='button' onClick={cancelEdit} className='h-10 flex-1 cursor-pointer whitespace-nowrap rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 lg:flex-none'>
                    Cancel
                  </button>
                )}
                <button type='button' onClick={addLine} disabled={disabled} className='flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50 lg:flex-none'>
                  <Plus className='h-4 w-4' />
                  {editingIndex === null ? "Add Line" : "Update Line"}
                </button>
              </div>
            </div>
            {editingIndex !== null && <p className='mt-2 text-xs font-semibold text-blue-700'>Changing line {editingIndex + 1}: press Update Line to keep the change, or Cancel.</p>}
          </Card>
        </div>

        <Card icon={Calculator} title='Transfer Summary'>
          <dl className='space-y-2.5 text-sm'>
            {[
              ["Total Transfer Amount", taka(summary?.totalTransferAmount ?? totalAmount)],
              ["From Budget Head", summary?.fromHeads || "-"],
              ["To Budget Head", summary?.toHeads || "-"],
            ].map(([label, value]) => (
              <div key={label} className='flex justify-between gap-3'>
                <dt className='text-slate-700'>{label}</dt>
                <dd className='text-right font-semibold text-slate-900'>{value}</dd>
              </div>
            ))}
            <div className='flex items-center justify-between gap-3'>
              <dt className='text-slate-700'>Net Impact on Department</dt>
              <dd className='rounded-md bg-emerald-100 px-3 py-1 text-right font-bold text-emerald-800'>{summary?.netImpactLabel ?? "No Change (৳ 0)"}</dd>
            </div>
          </dl>
        </Card>
      </div>

      {/* ROW 3: Transfer Lines | Justification */}

      <div className='grid grid-cols-1 gap-4 2xl:grid-cols-[1fr_29rem]'>
        <Card
          icon={Layers}
          title='Transfer Lines'
          bodyClass='p-3'
          action={
            <button
              type='button'
              onClick={() => document.getElementById("transfer-details")?.scrollIntoView({ behavior: "smooth", block: "start" })}
              disabled={disabled}
              className='flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-md bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50'
            >
              <Plus className='h-4 w-4' />
              Add Line
            </button>
          }
        >
          <div className='overflow-x-auto'>
            <table className='w-full min-w-[820px] text-sm [&_td]:static! [&_tfoot_td]:bg-emerald-50!'>
              <thead>
                <tr className='whitespace-nowrap border-b border-slate-300 bg-slate-50 text-xs text-slate-800'>
                  <th className='w-8 px-2 py-2.5 font-bold'>#</th>
                  <th className='px-2 py-2.5 text-left! font-bold'>From Budget Head</th>
                  <th className='px-2 py-2.5 text-left! font-bold'>To Budget Head</th>
                  <th className='whitespace-nowrap px-2 py-2.5 text-right! font-bold'>Transfer Amount (৳)</th>
                  <th className='whitespace-nowrap px-2 py-2.5 text-right! font-bold'>From Available (৳)</th>
                  <th className='whitespace-nowrap px-2 py-2.5 text-right! font-bold'>To Available (৳)</th>
                  <th className='px-2 py-2.5 text-left! font-bold'>Remarks</th>
                  <th className='px-2 py-2.5 font-bold'>Action</th>
                </tr>
              </thead>
              <tbody>
                {lines.length === 0 ? (
                  <tr>
                    <td colSpan={8} className='px-3 py-6 text-slate-500'>
                      No transfer lines yet. Pick From and To in Transfer Details, enter the amount, then Add Line.
                    </td>
                  </tr>
                ) : (
                  lines.map((line, index) => {
                    const figures = impact?.lines?.[index]?.fromHead === line.fromHead && impact.lines[index].toHead === line.toHead ? impact.lines[index] : null;
                    const label = (head) => headList.find((item) => item.value === head)?.label ?? head;
                    const problem = lineError(index);
                    return (
                      <tr key={`${line.fromHead}-${line.toHead}-${index}`} className={`whitespace-nowrap border-b border-slate-300 ${problem ? "bg-red-50/60" : editingIndex === index ? "bg-blue-50/60" : ""}`}>
                        <td className='px-2 py-2.5'>{index + 1}</td>
                        <td className='px-2 py-2.5 text-left!'>
                          <p className='font-medium text-slate-900'>{figures?.fromHeadLabel ?? label(line.fromHead)}</p>
                          {figures?.fromSubHeadLabel && <p className='text-xs text-slate-500'>{figures.fromSubHeadLabel}</p>}
                          {problem && <p className='mt-0.5 whitespace-normal text-xs text-red-600'>{problem}</p>}
                        </td>
                        <td className='px-2 py-2.5 text-left!'>
                          <p className='font-medium text-slate-900'>{figures?.toHeadLabel ?? label(line.toHead)}</p>
                          {figures?.toSubHeadLabel && <p className='text-xs text-slate-500'>{figures.toSubHeadLabel}</p>}
                        </td>
                        <td className='whitespace-nowrap px-2 py-2.5 text-right! font-semibold'>{takaDigits(line.amount)}</td>
                        <td className='whitespace-nowrap px-2 py-2.5 text-right!'>{figures ? takaDigits(figures.fromAvailable) : "-"}</td>
                        <td className='whitespace-nowrap px-2 py-2.5 text-right!'>{figures ? takaDigits(figures.toAvailable) : "-"}</td>
                        <td className='max-w-48 px-2 py-2.5 text-left! text-xs text-slate-700'>
                          <span title={line.remarks || undefined} className='block truncate'>
                            {line.remarks || "-"}
                          </span>
                        </td>
                        <td className='px-2 py-2.5'>
                          <div className='flex justify-center gap-1'>
                            <button type='button' title='Edit' disabled={disabled} onClick={() => editLine(index)} className={`${iconButton} text-blue-600 hover:bg-blue-50`}>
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
              {lines.length > 0 && (
                <tfoot>
                  <tr className='font-bold text-slate-900'>
                    <td className='px-2 py-2.5 text-left!' colSpan={3}>
                      Total Transfer Amount
                    </td>
                    <td className='whitespace-nowrap px-2 py-2.5 text-right!'>{takaDigits(totalAmount)}</td>
                    <td colSpan={4} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          {generalLineProblem && <p className='mt-2 rounded-md bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800'>{generalLineProblem}</p>}
        </Card>

        <Card icon={ClipboardPen} title={<span>Transfer Justification <span className='text-red-500'>*</span></span>}>
          <textarea
            rows={4}
            maxLength={5000}
            value={form.justification}
            disabled={disabled}
            onChange={(event) => set("justification", event.target.value)}
            placeholder='Why is this transfer needed?'
            className={`w-full rounded-md border px-3 py-2 text-sm outline-none focus:border-emerald-600 disabled:bg-slate-100 ${errors.justification ? "border-red-500" : "border-slate-300"}`}
          />
          <FieldError message={errors.justification} />
        </Card>
      </div>

      {/* ROW 4: Budget After Transfer | Approval Workflow | Attachments */}

      <div className='grid grid-cols-1 gap-4 2xl:grid-cols-[1fr_29rem]'>
        <div className='grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2'>
          <Card icon={Scale} title='Budget After Transfer (Impact)' bodyClass='p-3'>
            <div className='overflow-x-auto'>
              <table data-all-rows className='w-full min-w-[360px] text-sm [&_td]:static!'>
                <thead>
                  <tr className='bg-slate-50 text-xs text-slate-800 lg:whitespace-nowrap'>
                    <th className='px-2 py-2 text-left! font-bold'>Budget Head</th>
                    <th className='px-2 py-2 text-right! font-bold'>Current Budget (৳)</th>
                    <th className='px-2 py-2 text-right! font-bold'>Transfer (৳)</th>
                    <th className='px-2 py-2 text-right! font-bold'>Revised Budget (৳)</th>
                  </tr>
                </thead>
                <tbody className='divide-y divide-slate-100'>
                  {after.length === 0 ? (
                    <tr>
                      <td colSpan={4} className='px-2 py-6 text-slate-500'>
                        Add a transfer line to see the impact.
                      </td>
                    </tr>
                  ) : (
                    after.map((row) => (
                      <tr key={row.head}>
                        <td className='px-2 py-2 text-left! lg:whitespace-nowrap'>{row.headLabel}</td>
                        <td className='whitespace-nowrap px-2 py-2 text-right!'>{takaDigits(row.currentBudget)}</td>
                        <td className='whitespace-nowrap px-2 py-2 text-right!'>
                          <span className={`rounded px-2 py-0.5 font-semibold ${row.transfer < 0 ? "text-red-600" : "bg-emerald-100 text-emerald-700"}`}>{signed(row.transfer)}</span>
                        </td>
                        <td className='whitespace-nowrap px-2 py-2 text-right! font-semibold'>{takaDigits(row.revisedBudget)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          <Card icon={GitBranch} title='Approval Workflow'>
            {workflow?.steps?.length ? (
              <div className='overflow-x-auto'>
                <div className='min-w-[22rem]'>
                  <WorkflowSteps workflow={workflow} />
                </div>
              </div>
            ) : (
              <p className='text-sm text-slate-500'>{liveWorkflow.loading || settings.loading ? "Loading..." : "No approval levels are set in Budget Settings."}</p>
            )}
          </Card>
        </div>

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
    </div>
  );
};

export default BudgetTransfer;
