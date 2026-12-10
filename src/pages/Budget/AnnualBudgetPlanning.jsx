import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  BarChart3,
  CalendarDays,
  Coins,
  Download,
  FileSpreadsheet,
  FileText,
  Info,
  MessageSquare,
  Paperclip,
  Pencil,
  Plus,
  Save,
  Send,
  Trash2,
  Upload,
  Wallet,
  X,
} from "lucide-react";
import Select from "../../components/common/Select";
import ErrorState from "../../components/common/ErrorState";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import ApprovalWorkflowCard from "../../components/budget/ApprovalWorkflowCard";
import { HeadForm } from "../MasterData/BudgetHead";
import { api, isNoChanges, notifySaved } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { useFinancialYears } from "../../lib/useFinancialYears";
import { taka, takaDigits, takaShort } from "../../lib/money";
import { methodPercents, monthAmounts, round2 } from "../../lib/budgetMath";
import annualBudgetData from "../../data/Budget/annualBudgetData";

const DOC_TYPE = "ANNUAL_BUDGET";
const ATTACHMENT_MIME = ["application/pdf", "image/jpeg", "image/png", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"];
const today = () => new Date().toLocaleDateString("en-CA");

const boxClass = (error) =>
  `h-10 w-full rounded-md border bg-white px-3 text-sm outline-none focus:border-emerald-600 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600 ${error ? "border-red-500" : "border-slate-300"}`;
const readOnlyBox = "flex h-10 w-full items-center rounded-md border border-slate-200 bg-slate-100 px-3 text-sm text-slate-600";
const EMPTY = { budgetName: "", financialYear: "", estate: "", category: "BOTH", preparationDate: today(), remarks: "" };
// Add Budget Head starts empty: every dropdown on its "Select …" choice.
const EMPTY_LINE = { head: "", department: "", costCenter: "", annualAmount: "", allocationMethod: "" };

const FieldError = ({ message }) => (message ? <p className='mt-1 text-xs text-red-500'>{message}</p> : null);

const Field = ({ label, required, error, children }) => (
  <div>
    <label className='mb-1 block text-xs font-semibold text-slate-700'>
      {label} {required && <span className='text-red-500'>*</span>}
    </label>
    {children}
    <FieldError message={error} />
  </div>
);

const Card = ({ id, icon: Icon, title, action, children, className = "", bodyClass = "p-4", titleClass = "text-base" }) => (
  <section id={id} className={`scroll-mt-4 rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>
    <div className='flex flex-wrap items-center justify-between gap-2 rounded-t-xl bg-emerald-50/70 px-4 py-2.5'>
      <h3 className={`flex items-center gap-2 font-bold text-slate-900 ${titleClass}`}>
        <Icon className='h-5 w-5 shrink-0 text-emerald-700' />
        {title}
      </h3>
      {action}
    </div>
    <div className={bodyClass}>{children}</div>
  </section>
);

const AnnualBudgetPlanning = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [savedId, setSavedId] = useState(searchParams.get("id"));

  const [form, setForm] = useState(EMPTY);
  const [lines, setLines] = useState([]);
  const [selected, setSelected] = useState(0); // the line shown in Monthly Allocation
  const [attachments, setAttachments] = useState([]); // kept files: { id, url, name }
  const [newFiles, setNewFiles] = useState([]);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(""); // "draft" | "submit" | "import"
  const [lineModal, setLineModal] = useState(null); // { index | null, values }
  // RP1-297 changing Estate / Financial Year / Category once heads are added: confirm, then drop the lines that no
  // longer fit. { key, value } waiting for the confirm; prune = check the lines once the new lists are in.
  const [scopeChange, setScopeChange] = useState(null);
  const [prune, setPrune] = useState(false);
  const [lineErrors, setLineErrors] = useState({});
  const [removing, setRemoving] = useState(null); // line index
  const [importing, setImporting] = useState(null); // the picked file, waiting for Add / Replace
  const [workflowKey, setWorkflowKey] = useState(0);
  // Edit Details on an Approved budget (RP1-281); the list's Edit icon opens the page with it on (?edit=details).
  const [detailsMode, setDetailsMode] = useState(searchParams.get("edit") === "details");
  const loadedFor = useRef(null);
  const fileInput = useRef(null);
  const importInput = useRef(null);

  // =========================================================
  // DATA
  // =========================================================

  const options = useApi(() => api.get("/budgets/filter-options"), []);
  // No year is pre-selected: the user picks one of the estate's years; a year the new estate lacks is cleared.
  const years = useFinancialYears(form.estate, { requireEstate: true, year: form.financialYear, setYear: (value) => setForm((current) => ({ ...current, financialYear: value })), mode: "filter", enabled: !savedId });
  const estates = useApi(() => api.get("/options/estates"), []);
  const departments = useApi(() => api.get("/options/budget-departments"), []);
  // RP1-300 one common head list (Master Data → Budget Head); Category narrows it below.
  const heads = useApi(() => api.get("/options/budget-heads"), []);
  // The + next to Budget Head in the popup: a new head in Master Data → Budget Head without leaving the page.
  const [newHeadOpen, setNewHeadOpen] = useState(false);
  const headOptions = useApi(() => (newHeadOpen ? api.get("/budget-heads/filter-options") : Promise.resolve(null)), [newHeadOpen]);
  const headList = heads.data ?? [];
  const headsReady = Boolean(heads.data);
  // Tagged with their estate, so a list of the previous estate is never used.
  const costCenterAnswer = useApi(() => (form.estate ? api.get("/options/budget-cost-centers", { estate: form.estate }) : Promise.resolve([])).then((list) => ({ estate: form.estate, list })), [form.estate]);
  const costCentersReady = !costCenterAnswer.loading && costCenterAnswer.data?.estate === form.estate;
  const costCenters = { data: costCentersReady ? costCenterAnswer.data.list : [] };
  const me = useApi(() => api.get("/auth/me"), []);
  const saved = useApi(() => (savedId ? api.get(`/budgets/${savedId}`) : Promise.resolve(null)), [savedId]);
  const nextCode = useApi(() => (savedId || !form.financialYear ? Promise.resolve(null) : api.get("/budgets/next-code", { financialYear: form.financialYear })), [savedId, form.financialYear]);

  const opts = options.data ?? {};
  const record = saved.data;
  const editable = !record || record.editable !== false;
  // An Approved budget: only the name, remarks and new attachments can change, and that goes for approval.
  const pendingRequest = record?.pendingRequest ?? null;
  const canEditDetails = Boolean(record && !editable && record.detailsEditable && !pendingRequest);
  const detailsOpen = detailsMode && canEditDetails;
  const seasonal = opts.seasonalPercents;

  // A new budget starts on "Select Estate"; the Financial Year then follows the estate picked.

  // A saved budget fills the form once.
  useEffect(() => {
    if (!record || loadedFor.current === record.id + record.updatedAt) return;
    loadedFor.current = record.id + record.updatedAt;
    setForm({
      budgetName: record.budgetName ?? "",
      financialYear: record.financialYear ?? "",
      estate: record.estate ?? "",
      category: record.category ?? "BOTH",
      preparationDate: String(record.preparationDate ?? "").slice(0, 10),
      remarks: record.remarks ?? "",
    });
    setLines(
      (record.lines ?? []).map((line) => ({
        head: line.head,
        department: line.department,
        costCenter: line.costCenter,
        annualAmount: String(line.annualAmount ?? ""),
        allocationMethod: line.allocationMethod,
        monthPercents: (line.monthPercents ?? []).map(Number),
      })),
    );
    setAttachments((record.attachments ?? []).map((id, index) => ({ id, url: record.attachmentsUrl?.[index] ?? null, name: record.attachmentsName?.[index] ?? `File ${index + 1}` })));
    setNewFiles([]);
    setSelected(0);
  }, [record]);

  // =========================================================
  // LABELS AND TOTALS
  // =========================================================

  const labelOf = (list, value) => (list ?? []).find((item) => item.value === value)?.label;
  const headInfo = (value) => headList.find((item) => item.value === value);
  const costCenterLabel = (value) => labelOf(costCenters.data, value) ?? record?.lines?.find((line) => line.costCenter === value)?.costCenterLabel ?? value;
  const headChoices = headList.filter((item) => form.category === "BOTH" || item.category === form.category);
  // Department: only the departments the chosen head allows.
  const modalHead = lineModal ? headInfo(lineModal.values.head) : null;
  const departmentChoices = modalHead?.departments ? (departments.data ?? []).filter((item) => modalHead.departments.includes(item.value)) : departments.data;
  const lineFits = (line, category = form.category) => {
    const info = headInfo(line.head);
    if (!info || (category !== "BOTH" && info.category !== category)) return false;
    if (info.departments && !info.departments.includes(line.department)) return false;
    return !line.costCenter || (costCenters.data ?? []).some((item) => item.value === line.costCenter);
  };

  const summary = useMemo(() => {
    const amount = (line) => Number(line.annualAmount) || 0;
    const sum = (category) => lines.filter((line) => !category || headInfo(line.head)?.category === category).reduce((total, line) => total + amount(line), 0);
    return {
      total: sum(),
      opex: sum("OPEX"),
      capex: sum("CAPEX"),
      heads: lines.length,
      departments: new Set(lines.map((line) => line.department)).size,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, headList]);

  const current = lines[selected];
  const currentPercents = current ? (current.allocationMethod === "MANUAL" && current.monthPercents?.length === 12 ? current.monthPercents : methodPercents(current.allocationMethod, seasonal)) : [];
  const currentAmounts = current ? monthAmounts(Number(current.annualAmount) || 0, currentPercents.map(Number)) : [];
  const percentTotal = round2(currentPercents.reduce((sum, value) => sum + (Number(value) || 0), 0));

  // =========================================================
  // EDITING
  // =========================================================

  const set = (key, value) => {
    setForm((currentForm) => ({ ...currentForm, [key]: value }));
    setErrors((currentErrors) => (currentErrors[key] ? { ...currentErrors, [key]: undefined } : currentErrors));
  };

  // Estate / Category: once heads are added, ask first (the year does not touch the lines: heads are common).
  const changeScope = (key, value) => {
    if (value === form[key]) return;
    if (lines.length > 0 && key !== "financialYear") return setScopeChange({ key, value });
    set(key, value);
  };
  const confirmScope = () => {
    const { key, value } = scopeChange;
    setScopeChange(null);
    if (key === "category") {
      const kept = lines.filter((line) => lineFits(line, value));
      if (kept.length < lines.length) toast.success(`${lines.length - kept.length} budget head(s) removed: they do not fit the new Budget Category.`);
      setLines(kept);
      setSelected(0);
      set("category", value);
      return;
    }
    // The year stays when the new estate has it, else it is cleared (the year list follows the estate).
    setForm((currentForm) => ({ ...currentForm, [key]: value }));
    setPrune(true);
  };
  // Once the new estate's cost centers are in, the lines whose Division / Cost Center it lacks go.
  useEffect(() => {
    if (!prune || !form.estate || !costCentersReady || !headsReady) return;
    const kept = lines.filter((line) => lineFits(line));
    if (kept.length < lines.length) toast.success(`${lines.length - kept.length} budget head(s) removed: their Division / Cost Center is not in the new Estate.`);
    setLines(kept);
    setSelected(0);
    setPrune(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prune, form.estate, headsReady, costCentersReady]);

  const clearLineErrors = (index) =>
    setErrors((currentErrors) => Object.fromEntries(Object.entries(currentErrors).filter(([key]) => !key.startsWith(`lines.${index}.`))));

  const openLine = (index = null) => {
    setLineErrors({});
    setLineModal({ index, values: index === null ? { ...EMPTY_LINE } : { ...lines[index] } });
  };

  // Add / Edit Budget Head popup: Budget Category is read-only, the Budget Information's; the Budget Head list follows
  // it (OPEX heads, CAPEX heads, or all for Both).
  const categoryLabel = (value) => (opts.categories ?? []).find((item) => item.value === value)?.label ?? value;

  const saveLine = () => {
    const values = lineModal.values;
    const problems = {};
    if (!values.head) problems.head = "Budget Head is required";
    if (!values.department) problems.department = "Department is required";
    if (!values.costCenter) problems.costCenter = "Division / Cost Center is required";
    if (!(Number(values.annualAmount) > 0)) problems.annualAmount = "Must be more than 0.";
    if (!values.allocationMethod) problems.allocationMethod = "Allocation Method is required";
    if (Object.keys(problems).length) {
      setLineErrors(problems);
      return toast.error("Please correct the highlighted fields.");
    }
    const before = lineModal.index === null ? null : lines[lineModal.index];
    // Equal / Seasonal take their %; Manual keeps the % it had (Equal to start with).
    const monthPercents = values.allocationMethod === "MANUAL" ? (before?.allocationMethod === "MANUAL" && before.monthPercents?.length === 12 ? before.monthPercents : methodPercents("EQUAL")) : methodPercents(values.allocationMethod, seasonal);
    const line = { ...values, monthPercents };
    if (lineModal.index === null) {
      setLines((currentLines) => [...currentLines, line]);
      setSelected(lines.length);
    } else {
      setLines((currentLines) => currentLines.map((item, i) => (i === lineModal.index ? line : item)));
      clearLineErrors(lineModal.index);
      setSelected(lineModal.index);
    }
    // The head is only on the page until Save Draft or Submit.
    const name = headInfo(values.head)?.label ?? "Budget head";
    toast.success(lineModal.index === null ? `${name} added to Budget Detail.` : `${name} updated.`);
    setLineModal(null);
  };

  const removeLine = () => {
    setLines((currentLines) => currentLines.filter((_, i) => i !== removing));
    toast.success("Budget head removed.");
    setSelected(0);
    setErrors({});
    setRemoving(null);
  };

  const setMethod = (method) => {
    setLines((currentLines) =>
      currentLines.map((line, i) =>
        i === selected ? { ...line, allocationMethod: method, monthPercents: method === "MANUAL" ? currentPercents.map(Number) : methodPercents(method, seasonal) } : line,
      ),
    );
    clearLineErrors(selected);
  };

  const setPercent = (month, value) => {
    setLines((currentLines) =>
      currentLines.map((line, i) => {
        if (i !== selected) return line;
        const percents = [...currentPercents];
        percents[month] = value;
        return { ...line, monthPercents: percents };
      }),
    );
    clearLineErrors(selected);
  };

  // =========================================================
  // ATTACHMENTS
  // =========================================================

  const maxFiles = opts.maxAttachments ?? 10;
  const maxMb = opts.maxAttachmentMb ?? 10;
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
    setNewFiles((currentFiles) => [...currentFiles, ...accepted]);
    setErrors((currentErrors) => ({ ...currentErrors, attachments: undefined }));
  };

  // =========================================================
  // SAVE / SUBMIT / IMPORT
  // =========================================================

  // Field errors go under their fields (`lines.<i>.<field>` on the table); the message is shown as a toast.
  const showError = (error) => {
    const fields = error?.fields ?? {};
    setErrors(fields);
    const firstLine = Object.keys(fields).find((key) => key.startsWith("lines."));
    if (firstLine) setSelected(Number(firstLine.split(".")[1]) || 0);
    const offForm = fields.status ?? fields.submit;
    toast.error(offForm ?? error?.message ?? "Something went wrong");
  };

  // Saves the draft (new or changed) and answers its id; the form stays as it is.
  const persist = async () => {
    const uploaded = [];
    for (const file of newFiles) uploaded.push((await api.upload(file)).id);
    const body = {
      ...form,
      remarks: form.remarks.trim(),
      attachments: [...attachments.map((file) => file.id), ...uploaded],
      lines: lines.map((line) => ({
        head: line.head,
        department: line.department,
        costCenter: line.costCenter,
        annualAmount: Number(line.annualAmount),
        allocationMethod: line.allocationMethod,
        monthPercents: (line.allocationMethod === "MANUAL" && line.monthPercents?.length === 12 ? line.monthPercents : methodPercents(line.allocationMethod, seasonal)).map((value) => (value === "" ? null : Number(value))),
      })),
    };
    // An unchanged saved draft is already saved (the backend refuses an edit that changes nothing).
    const result = savedId ? await api.put(`/budgets/${savedId}`, body).catch((error) => (isNoChanges(error) ? null : Promise.reject(error))) : await api.post("/budgets", body);
    const id = result?.id ?? savedId;
    if (uploaded.length) {
      setNewFiles([]);
      setAttachments((currentFiles) => [...currentFiles, ...uploaded.map((fileId, index) => ({ id: fileId, url: null, name: newFiles[index]?.name ?? "File" }))]);
    }
    return id;
  };

  const saveDraft = async () => {
    setBusy("draft");
    try {
      await persist();
      toast.success("Budget saved as draft!");
      navigate(annualBudgetData.listPath);
    } catch (error) {
      showError(error);
    } finally {
      setBusy("");
    }
  };

  const submit = async () => {
    // Nothing to approve without a budget head: say so and show the table, without saving.
    if (lines.length === 0) {
      toast.error("Add at least one budget head before submitting.");
      document.getElementById("budget-detail")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    setBusy("submit");
    let id = savedId;
    try {
      id = await persist();
      await api.post(`/budget-workflow/${DOC_TYPE}/${id}/submit`, {});
      toast.success("Budget submitted for approval!");
      navigate(annualBudgetData.listPath);
    } catch (error) {
      // Saved but not submitted (e.g. no budget head yet): keep working on the saved draft.
      if (id && id !== savedId) {
        setSavedId(id);
        navigate(`${annualBudgetData.formPath}?id=${id}`, { replace: true });
      }
      showError(error);
    } finally {
      setBusy("");
    }
  };

  // Edit Details: only Budget Name, Remarks and Attachments (existing ones are kept) go to PUT /budgets/:id/details.
  const cancelDetails = () => {
    setForm((currentForm) => ({ ...currentForm, budgetName: record?.budgetName ?? "", remarks: record?.remarks ?? "" }));
    setNewFiles([]);
    setErrors({});
    setDetailsMode(false);
  };

  const saveDetails = async () => {
    const problems = {};
    if (!form.budgetName.trim()) problems.budgetName = "Budget Name is required.";
    if (Object.keys(problems).length) {
      setErrors(problems);
      return toast.error(problems.budgetName);
    }
    setBusy("details");
    try {
      const uploaded = [];
      for (const file of newFiles) uploaded.push((await api.upload(file)).id);
      const result = await api.put(`/budgets/${savedId}/details`, {
        budgetName: form.budgetName.trim(),
        remarks: form.remarks.trim(),
        attachments: [...attachments.map((file) => file.id), ...uploaded],
      });
      notifySaved(result, "Budget details updated.");
      setNewFiles([]);
      setErrors({});
      setDetailsMode(false);
      loadedFor.current = null;
      saved.reload();
    } catch (error) {
      if (isNoChanges(error)) toast.error("There are no changes to save.");
      else showError(error);
    } finally {
      setBusy("");
    }
  };

  const download = async (path, fileName) => {
    try {
      const blob = await api.download(path);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(link.href);
    } catch (error) {
      toast.error(error.message);
    }
  };

  const pickImport = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name)) return toast.error("Upload the filled template (.xlsx).");
    setImporting(file);
  };

  // Import saves the draft first (the server adds the rows to the saved budget), then reads the budget again.
  const runImport = async (replace) => {
    const file = importing;
    setImporting(null);
    setBusy("import");
    try {
      const id = await persist();
      const uploaded = await api.upload(file);
      const result = await api.post(`/budgets/${id}/import`, { file: uploaded.id, replace });
      toast.success(`${result?.imported ?? 0} budget heads imported.`);
      setErrors({});
      loadedFor.current = null;
      if (id !== savedId) {
        setSavedId(id);
        navigate(`${annualBudgetData.formPath}?id=${id}`, { replace: true });
      } else saved.reload();
      setWorkflowKey((key) => key + 1);
    } catch (error) {
      const rows = Object.entries(error?.fields ?? {}).filter(([key]) => key.startsWith("rows."));
      if (rows.length) {
        toast.error(
          `${error.message}\n${rows
            .slice(0, 4)
            .map(([key, message]) => `Row ${key.split(".")[1]}: ${message}`)
            .join("\n")}${rows.length > 4 ? `\n…and ${rows.length - 4} more` : ""}`,
          { duration: 8000 },
        );
      } else showError(error);
    } finally {
      setBusy("");
    }
  };

  // =========================================================
  // RENDER
  // =========================================================

  if (savedId && saved.error && !record) return <ErrorState message={saved.error.message} onRetry={saved.reload} />;
  if (savedId && !record) return <div className='h-96 animate-pulse rounded-xl bg-slate-100' />;

  const status = record?.status ?? "DRAFT";
  const statusText = record?.statusLabel ?? "Draft";
  const lineError = (index) => Object.entries(errors).find(([key]) => key.startsWith(`lines.${index}.`))?.[1];
  const disabled = !editable || Boolean(busy);
  const optionList = (items, valueKey = "value") =>
    (items ?? []).map((item) => (
      <option key={String(item[valueKey])} value={String(item[valueKey])}>
        {item.label}
      </option>
    ));

  return (
    <div className='w-full space-y-4'>
      {/* =====================================================
          HEADER BANNER
      ====================================================== */}

      <div className='flex flex-col gap-3 rounded-xl border border-blue-100 bg-gradient-to-r from-blue-50 via-white to-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between'>
        <div className='flex items-center gap-3'>
          <span className='flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600'>
            <Coins className='h-7 w-7' />
          </span>
          <div>
            <h2 className='text-xl font-bold text-blue-900'>{annualBudgetData.title}</h2>
            <p className='text-sm text-slate-600'>{annualBudgetData.subtitle}</p>
          </div>
        </div>
        <div className='flex flex-col gap-2 sm:flex-row'>
          <button
            type='button'
            onClick={() => navigate(annualBudgetData.listPath)}
            className='flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50'
          >
            <ArrowLeft className='h-4 w-4' />
            Back to List
          </button>
          {pendingRequest && (
            <span title={`Edit waiting for approval (${pendingRequest.requestNo})`} className='self-center whitespace-nowrap rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700'>
              Pending approval · {pendingRequest.requestNo}
            </span>
          )}
          {record?.status === "APPROVED" && !detailsOpen && (
            <button
              type='button'
              onClick={() => setDetailsMode(true)}
              disabled={!canEditDetails}
              title={pendingRequest ? "An edit is waiting for approval." : canEditDetails ? "Change the name, remarks and attachments (needs approval)" : "Details cannot be edited now."}
              className='flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50'
            >
              <Pencil className='h-4 w-4' />
              Edit Details
            </button>
          )}
          {detailsOpen && (
            <>
              <button
                type='button'
                onClick={cancelDetails}
                disabled={Boolean(busy)}
                className='flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60'
              >
                <X className='h-4 w-4' />
                Cancel
              </button>
              <button
                type='button'
                onClick={saveDetails}
                disabled={Boolean(busy)}
                className='flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60'
              >
                <Save className='h-4 w-4' />
                {busy === "details" ? "Saving..." : "Save Details"}
              </button>
            </>
          )}
          {editable && (
            <>
              <button
                type='button'
                onClick={saveDraft}
                disabled={disabled}
                className='flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60'
              >
                <Save className='h-4 w-4' />
                {busy === "draft" ? "Saving..." : "Save Draft"}
              </button>
              <button
                type='button'
                onClick={submit}
                disabled={disabled}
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
          {status === "APPROVED"
            ? detailsOpen
              ? "Edit Details: change the Budget Name, Remarks or add attachments, then press Save Details. The change is sent for approval; everything else stays locked."
              : "This budget is Approved: amounts change through Budget Revision or Budget Transfer. The name, remarks and attachments can be changed with Edit Details (needs approval)."
            : `This budget is ${statusText}: it can only be viewed here.`}
        </p>
      )}

      {/* =====================================================
          ROW 1: BUDGET INFORMATION / BUDGET SUMMARY
      ====================================================== */}

      <div className='grid grid-cols-1 gap-4 xl:grid-cols-[1.55fr_1fr]'>
        <Card icon={Info} title='Budget Information'>
          <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3'>
            {/* RP1-297 order: Estate → Budget Name → Financial Year (the estate's) → Budget Code → Budget Category. */}
            <Field label='Estate' required error={errors.estate}>
              <Select value={form.estate} disabled={disabled} onChange={(event) => changeScope("estate", event.target.value)} className={`${boxClass(errors.estate)} cursor-pointer`}>
                <option value=''>Select Estate</option>
                {optionList(estates.data)}
              </Select>
            </Field>
            <Field label='Budget Name' required error={errors.budgetName}>
              <input type='text' maxLength={150} value={form.budgetName} disabled={detailsOpen ? Boolean(busy) : disabled} onChange={(event) => set("budgetName", event.target.value)} placeholder='e.g. Annual Operating & Capital Budget' className={boxClass(errors.budgetName)} />
            </Field>
            <Field label='Financial Year' required error={errors.financialYear}>
              <Select value={form.financialYear} disabled={disabled || !form.estate} onChange={(event) => changeScope("financialYear", event.target.value)} className={`${boxClass(errors.financialYear)} cursor-pointer`}>
                <option value=''>{form.estate ? "Select Financial Year" : "Select an estate first"}</option>
                {optionList(years.formYears(form.financialYear))}
              </Select>
            </Field>
            <Field label='Budget Code'>
              <div className={readOnlyBox}>{record?.budgetCode ?? nextCode.data?.budgetCode ?? "-"}</div>
            </Field>
            <Field label='Budget Category' required error={errors.category}>
              <Select value={form.category} disabled={disabled} onChange={(event) => changeScope("category", event.target.value)} className={`${boxClass(errors.category)} cursor-pointer`}>
                {optionList(opts.categories)}
              </Select>
            </Field>
            <Field label='Prepared By'>
              <div className={readOnlyBox}>{record?.createdByName ?? me.data?.user?.name ?? "-"}</div>
            </Field>
            <Field label='Preparation Date' required error={errors.preparationDate}>
              <div className='relative'>
                <CalendarDays className='pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400' />
                <input type='date' value={form.preparationDate} disabled={disabled} onChange={(event) => set("preparationDate", event.target.value)} className={`${boxClass(errors.preparationDate)} pl-9`} />
              </div>
            </Field>
            <Field label='Status'>
              <div className={readOnlyBox}>
                <span className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-sm font-semibold ${annualBudgetData.statusBadge[status]}`}>
                  <span className={`h-2 w-2 rounded-full ${annualBudgetData.statusDot[status]}`} />
                  {statusText}
                </span>
              </div>
            </Field>
          </div>
        </Card>

        <Card icon={BarChart3} title='Budget Summary'>
          <div className='grid grid-cols-1 gap-2 sm:grid-cols-3'>
            {[
              { label: "Total Budget", value: summary.total, icon: Coins, tint: "bg-blue-50 border-blue-100", text: "text-blue-800", badge: "text-blue-600" },
              { label: "OPEX (Operational)", value: summary.opex, icon: Wallet, tint: "bg-emerald-50 border-emerald-100", text: "text-emerald-800", badge: "text-emerald-600" },
              { label: "CAPEX (Capital)", value: summary.capex, icon: BarChart3, tint: "bg-violet-50 border-violet-100", text: "text-violet-800", badge: "text-violet-600" },
            ].map((item) => (
              <div key={item.label} className={`flex items-center gap-2.5 rounded-lg border p-3 ${item.tint}`}>
                <span className='flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/70'>
                  <item.icon className={`h-6 w-6 ${item.badge}`} />
                </span>
                <div className='min-w-0'>
                  <p className='text-[11px] font-semibold leading-tight text-slate-700'>{item.label}</p>
                  <p className={`text-base font-bold leading-tight ${item.text}`}>{takaShort(item.value)}</p>
                </div>
              </div>
            ))}
          </div>
          <ul className='mt-3 divide-y divide-slate-100 text-sm text-slate-800'>
            {[
              ["Total Budget Heads", summary.heads],
              ["Departments / Divisions", summary.departments],
              ["Monthly Allocation", "12 Months"],
            ].map(([label, value]) => (
              <li key={label} className='grid grid-cols-[1fr_auto_5rem] gap-2 py-2'>
                <span className='before:mr-2 before:content-["•"]'>{label}</span>
                <span>:</span>
                <span className='font-semibold'>{value}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {/* =====================================================
          ROW 2: BUDGET DETAIL / MONTHLY ALLOCATION / WORKFLOW
      ====================================================== */}

      {/* Large screens: Budget Detail and Monthly Allocation side by side at the same height; Approval Workflow,
          Attachments and Remarks under them (the workflow full width, the other two half each). Smaller screens: one card per row. */}
      <div className='grid grid-cols-1 gap-4 lg:grid-cols-[1.8fr_1fr] xl:grid-cols-[2.2fr_1fr]'>
        <Card
          id='budget-detail'
          className='min-w-0'
          icon={BarChart3}
          title='Budget Detail (Budget Heads)'
          bodyClass='p-0'
          action={
            <div className='flex flex-wrap gap-2'>
              <button
                type='button'
                onClick={() => openLine()}
                disabled={disabled || !form.estate || !form.financialYear || !form.category}
                title={!form.estate || !form.financialYear || !form.category ? "Select the Estate, Financial Year and Budget Category first" : "Add Budget Head"}
                className='flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50'
              >
                <Plus className='h-3.5 w-3.5' />
                Add Budget Head
              </button>
              <button
                type='button'
                onClick={() => importInput.current?.click()}
                disabled={disabled}
                title='Add budget heads from the filled template. The draft is saved first.'
                className='flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-emerald-300 bg-white px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50'
              >
                <FileSpreadsheet className='h-3.5 w-3.5' />
                {busy === "import" ? "Importing..." : "Import (Excel)"}
              </button>
              <input ref={importInput} type='file' accept='.xlsx' className='hidden' onChange={pickImport} />
              <button
                type='button'
                onClick={() => download("/budgets/import-template", "budget-heads-template.xlsx")}
                className='flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50'
              >
                <FileText className='h-3.5 w-3.5' />
                Template
              </button>
            </div>
          }
        >
          <div className='max-h-none overflow-x-auto overflow-y-hidden! [scrollbar-gutter:auto]!'>
            <table className='w-full min-w-max text-sm xl:text-xs [&_td]:whitespace-nowrap [&_th]:whitespace-nowrap [&_td]:text-left! [&_th]:text-left! [&_.num]:text-right! [&_.mid]:text-center! [&_tfoot_td]:bg-emerald-50!'>
              <thead>
                <tr className='border-b border-slate-300 bg-slate-50 text-xs font-bold text-slate-800'>
                  <th className='px-3 py-2.5 xl:px-2 xl:py-2'>#</th>
                  <th className='px-3 py-2.5 xl:px-2 xl:py-2'>Budget Head</th>
                  <th className='px-3 py-2.5 xl:px-2 xl:py-2'>Category</th>
                  <th className='px-3 py-2.5 xl:px-2 xl:py-2'>Department</th>
                  <th className='px-3 py-2.5 xl:px-2 xl:py-2'>Division / Cost Center</th>
                  <th className='num px-3 py-2.5 xl:px-2 xl:py-2'>Annual Amount (৳)</th>
                  {editable && <th className='mid px-3 py-2.5 xl:px-2 xl:py-2'>Action</th>}
                </tr>
              </thead>
              <tbody>
                {lines.length === 0 ? (
                  <tr>
                    <td colSpan={editable ? 7 : 6} className='mid px-3 py-10 text-sm text-slate-500'>
                      No budget heads yet. Use Add Budget Head or Import (Excel).
                    </td>
                  </tr>
                ) : (
                  lines.map((line, index) => {
                    const info = headInfo(line.head);
                    const problem = lineError(index);
                    return (
                      <tr key={index} onClick={() => setSelected(index)} className={`cursor-pointer border-b border-slate-300 ${selected === index ? "bg-emerald-100" : "hover:bg-slate-50"} ${problem ? "bg-red-50/60" : ""}`}>
                        <td className='px-3 py-2.5 xl:px-2 xl:py-2'>{index + 1}</td>
                        <td className='px-3 py-2.5 xl:px-2 xl:py-2 font-medium text-slate-900'>
                          {info?.label ?? line.head}
                          {problem && <p className='text-xs font-normal text-red-600'>{problem}</p>}
                        </td>
                        <td className='px-3 py-2.5 xl:px-2 xl:py-2'>
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${annualBudgetData.categoryPill[info?.category] ?? "bg-slate-100 text-slate-600"}`}>{info?.category ?? "-"}</span>
                        </td>
                        <td className='px-3 py-2.5 xl:px-2 xl:py-2'>{labelOf(departments.data, line.department) ?? line.department}</td>
                        <td className='px-3 py-2.5 xl:px-2 xl:py-2'>{costCenterLabel(line.costCenter)}</td>
                        <td className='num px-3 py-2.5 font-semibold xl:px-2 xl:py-2'>{takaDigits(line.annualAmount)}</td>
                        {editable && (
                          <td className='px-3 py-2.5 xl:px-2 xl:py-2'>
                            <div className='flex justify-center gap-1.5'>
                              <button
                                type='button'
                                title='Edit'
                                disabled={disabled}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  openLine(index);
                                }}
                                className='cursor-pointer text-blue-600 hover:text-blue-800 disabled:opacity-40'
                              >
                                <Pencil className='h-4 w-4' />
                              </button>
                              <button
                                type='button'
                                title='Remove'
                                disabled={disabled}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setRemoving(index);
                                }}
                                className='cursor-pointer text-red-500 hover:text-red-700 disabled:opacity-40'
                              >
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
                    Total Annual Budget
                  </td>
                  <td className='num px-3 py-3'>{takaDigits(summary.total)}</td>
                  {editable && <td />}
                </tr>
              </tfoot>
            </table>
          </div>
          <FieldError message={errors.lines} />
        </Card>

        <Card icon={CalendarDays} title='Monthly Allocation (Selected Head)' titleClass='text-sm' className='min-w-0' bodyClass='p-3'>
          {!current ? (
            <p className='py-8 text-center text-sm text-slate-500'>Add a budget head to see its monthly allocation.</p>
          ) : (
            <>
              {/* As in the design: small labels and lists, the amount, then all 12 months in one compact table (no scroll
                  box; index.css makes table headers and totals sticky and cells centered, so those are overridden here). */}
              <label className='block text-[11px] font-bold text-slate-800'>
                Budget Head
                <Select value={String(selected)} onChange={(event) => setSelected(Number(event.target.value))} className={`${boxClass(false)} mt-0.5 h-8! cursor-pointer px-2! text-xs! font-normal`}>
                  {lines.map((line, index) => (
                    <option key={index} value={String(index)}>
                      {headInfo(line.head)?.label ?? line.head}
                      {lines.filter((other) => other.head === line.head).length > 1 ? ` – ${labelOf(departments.data, line.department) ?? line.department}` : ""}
                    </option>
                  ))}
                </Select>
              </label>
              <label className='mt-1.5 block text-[11px] font-bold text-slate-800'>
                Allocation Method
                <Select value={current.allocationMethod} disabled={disabled} onChange={(event) => setMethod(event.target.value)} className={`${boxClass(errors[`lines.${selected}.allocationMethod`])} mt-0.5 h-8! cursor-pointer px-2! text-xs! font-normal`}>
                  {optionList(opts.allocationMethods)}
                </Select>
              </label>
              <FieldError message={errors[`lines.${selected}.allocationMethod`]} />
              <p className='mt-2 text-[11px] font-bold text-slate-800'>
                Annual Amount: <span className='ml-1 text-slate-900'>{taka(current.annualAmount)}</span>
              </p>
              <div className='mt-1.5'>
              <table data-all-rows className='w-full text-xs [&_td]:static! [&_th]:static!'>
                <thead>
                  <tr className='text-slate-800 [&_th]:bg-slate-100!'>
                    <th className='h-7 px-2 py-1 text-left! text-[11px] font-bold'>Month</th>
                    <th className='h-7 px-2 py-1 text-center! text-[11px] font-bold'>Allocation %</th>
                    <th className='h-7 px-2 py-1 text-right! text-[11px] font-bold'>Amount (৳)</th>
                  </tr>
                </thead>
                <tbody className='text-slate-700'>
                  {annualBudgetData.monthNames.map((month, index) => (
                    <tr key={month}>
                      <td className='px-2 py-1 text-left!'>{month}</td>
                      <td className='px-2 py-1 text-center!'>
                        {current.allocationMethod === "MANUAL" && !disabled ? (
                          <input
                            type='number'
                            min='0'
                            max='100'
                            step='0.01'
                            aria-label={`${month} %`}
                            value={currentPercents[index] ?? ""}
                            onChange={(event) => setPercent(index, event.target.value)}
                            className='h-6 w-full max-w-16 rounded border border-slate-300 px-1 text-center text-xs outline-none focus:border-emerald-600'
                          />
                        ) : (
                          `${Number(currentPercents[index] ?? 0).toFixed(1)}%`
                        )}
                      </td>
                      <td className='px-2 py-1 text-right!'>{takaDigits(currentAmounts[index])}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className={`font-bold ${Math.abs(percentTotal - 100) > 0.01 ? "text-red-700 [&_td]:bg-red-50!" : "text-slate-900 [&_td]:bg-emerald-100!"}`}>
                    <td className='h-8 px-2 py-1.5 text-left! text-[13px]'>Total</td>
                    <td className='h-8 px-2 py-1.5 text-center! text-[13px]'>{percentTotal.toFixed(1)}%</td>
                    <td className='h-8 px-2 py-1.5 text-right! text-[13px]'>{takaDigits(currentAmounts.reduce((sum, value) => sum + value, 0))}</td>
                  </tr>
                </tfoot>
              </table>
              </div>
              <FieldError message={errors[`lines.${selected}.monthPercents`] ?? (current.allocationMethod === "MANUAL" && Math.abs(percentTotal - 100) > 0.01 ? `The 12 monthly % must add up to 100 (now ${percentTotal}).` : null)} />
            </>
          )}
        </Card>

        <div className='grid grid-cols-1 gap-4 md:grid-cols-2 lg:col-span-2'>
          <div className='md:col-span-2'>
            <ApprovalWorkflowCard docType={DOC_TYPE} id={savedId} reloadKey={workflowKey} row />
          </div>

          <Card icon={Paperclip} title='Attachments'>
            <div className='space-y-2'>
              {attachments.map((file) => (
                <div key={file.id} className='flex items-center gap-2.5 rounded-md border border-slate-200 px-3 py-2 text-sm'>
                  <span className='flex h-8 w-8 shrink-0 items-center justify-center rounded bg-red-50'>
                    <FileText className='h-5 w-5 text-red-600' />
                  </span>
                  <span className='min-w-0 flex-1'>
                    <span className='block truncate text-xs font-medium text-slate-900'>{file.name}</span>
                    {file.size ? <span className='text-[11px] text-slate-500'>{(file.size / 1024 / 1024).toFixed(1)} MB</span> : null}
                  </span>
                  {file.url && (
                    <a href={file.url} target='_blank' rel='noreferrer' title='Download' className='text-slate-500 hover:text-emerald-700'>
                      <Download className='h-4 w-4' />
                    </a>
                  )}
                  {editable && (
                    <button type='button' title='Remove' disabled={disabled} onClick={() => setAttachments((currentFiles) => currentFiles.filter((item) => item.id !== file.id))} className='cursor-pointer text-red-500 hover:text-red-700'>
                      <Trash2 className='h-4 w-4' />
                    </button>
                  )}
                </div>
              ))}
              {newFiles.map((file, index) => (
                <div key={`${file.name}-${index}`} className='flex items-center gap-2 rounded-md border border-dashed border-emerald-300 px-3 py-2 text-sm'>
                  <Upload className='h-4 w-4 shrink-0 text-emerald-600' />
                  <span className='min-w-0 flex-1 truncate'>{file.name}</span>
                  <span className='text-xs text-slate-500'>{(file.size / 1024 / 1024).toFixed(1)} MB</span>
                  <button type='button' title='Remove' disabled={Boolean(busy)} onClick={() => setNewFiles((currentFiles) => currentFiles.filter((_, i) => i !== index))} className='cursor-pointer text-red-500 hover:text-red-700'>
                    <X className='h-4 w-4' />
                  </button>
                </div>
              ))}
              {attachments.length + newFiles.length === 0 && !editable && !detailsOpen && <p className='text-sm text-slate-500'>No attachments.</p>}
              {(editable || detailsOpen) && (
                <>
                  <button
                    type='button'
                    disabled={(detailsOpen ? Boolean(busy) : disabled) || attachments.length + newFiles.length >= maxFiles}
                    onClick={() => fileInput.current?.click()}
                    className='flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50'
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

          <Card icon={MessageSquare} title='Remarks'>
            <textarea
              rows={3}
              maxLength={2000}
              value={form.remarks}
              disabled={detailsOpen ? Boolean(busy) : disabled}
              onChange={(event) => set("remarks", event.target.value)}
              placeholder='Enter remarks or justification for the budget...'
              className={`w-full rounded-md border px-3 py-2 text-sm outline-none focus:border-emerald-600 disabled:bg-slate-100 ${errors.remarks ? "border-red-500" : "border-slate-300"}`}
            />
            <FieldError message={errors.remarks} />
          </Card>
        </div>
      </div>

      {/* =====================================================
          ADD / EDIT BUDGET HEAD POPUP
      ====================================================== */}

      {lineModal && (
        <div className='fixed inset-0 z-[9999] flex items-start justify-center overflow-y-auto bg-black/40 px-4 py-6' onMouseDown={(event) => event.target === event.currentTarget && setLineModal(null)}>
          <div role='dialog' aria-modal='true' className='w-full max-w-lg overflow-hidden rounded-xl bg-white shadow-2xl'>
            <div className='flex items-center justify-between bg-emerald-800 px-5 py-3.5 text-white'>
              <h2 className='text-lg font-bold'>{lineModal.index === null ? "Add Budget Head" : "Edit Budget Head"}</h2>
              <button type='button' onClick={() => setLineModal(null)} aria-label='Close' title='Close' className='flex h-8 w-8 cursor-pointer items-center justify-center rounded-md hover:bg-white/15'>
                <X className='h-5 w-5' />
              </button>
            </div>
            <div className='grid grid-cols-1 gap-3 p-5 sm:grid-cols-2'>
              {[
                ["head", "Budget Head", headChoices],
                ["category"],
                ["department", "Department", departmentChoices],
                ["costCenter", "Division / Cost Center", costCenters.data],
                ["allocationMethod", "Allocation Method", opts.allocationMethods],
              ].map(([key, label, list]) =>
                key === "category" ? (
                  <Field key={key} label='Budget Category'>
                    <div className={readOnlyBox}>{form.category ? categoryLabel(form.category) : "-"}</div>
                  </Field>
                ) : (
                <Field
                  key={key}
                  label={
                    key === "head" ? (
                      // The label is a link: it opens the Master Data Budget Head form to add a new head.
                      <button type='button' title='Add a new budget head' onClick={() => setNewHeadOpen(true)} className='cursor-pointer text-blue-600 underline underline-offset-2 hover:text-blue-800'>
                        {label}
                      </button>
                    ) : (
                      label
                    )
                  }
                  required
                  error={lineErrors[key]}
                >
                  <Select
                    value={lineModal.values[key]}
                    onChange={(event) => {
                      const value = event.target.value;
                      // A new head keeps the department only when the head allows it.
                      setLineModal((currentModal) => {
                        const allowed = key === "head" ? headInfo(value)?.departments : null;
                        const department = allowed && !allowed.includes(currentModal.values.department) ? "" : currentModal.values.department;
                        return { ...currentModal, values: { ...currentModal.values, [key]: value, ...(key === "head" ? { department } : {}) } };
                      });
                      setLineErrors((currentErrors) => ({ ...currentErrors, [key]: undefined }));
                    }}
                    className={`${boxClass(lineErrors[key])} cursor-pointer`}
                  >
                    <option value=''>Select {label}</option>
                    {optionList(list)}
                  </Select>
                </Field>
                ),
              )}
              <div>
                <Field label='Annual Amount (৳)' required error={lineErrors.annualAmount}>
                  <input
                    type='number'
                    min='0'
                    step='any'
                    value={lineModal.values.annualAmount}
                    onChange={(event) => {
                      const value = event.target.value;
                      setLineModal((currentModal) => ({ ...currentModal, values: { ...currentModal.values, annualAmount: value } }));
                      setLineErrors((currentErrors) => ({ ...currentErrors, annualAmount: undefined }));
                    }}
                    placeholder='e.g. 50000000'
                    className={boxClass(lineErrors.annualAmount)}
                  />
                  {Number(lineModal.values.annualAmount) > 0 && <p className='mt-1 text-xs text-slate-500'>{taka(lineModal.values.annualAmount)} ({takaShort(lineModal.values.annualAmount)})</p>}
                </Field>
              </div>
              {form.category !== "BOTH" && <p className='text-xs text-slate-500 sm:col-span-2'>Only {form.category} budget heads are listed, because the budget category is {form.category}.</p>}
            </div>
            <div className='flex flex-col-reverse gap-2 border-t border-slate-200 px-5 py-4 sm:flex-row sm:justify-end'>
              <button type='button' onClick={() => setLineModal(null)} className='flex h-11 cursor-pointer items-center justify-center rounded-md border border-slate-300 px-6 text-sm font-semibold text-slate-700 hover:bg-slate-50'>
                Cancel
              </button>
              <button type='button' onClick={saveLine} className='flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md bg-emerald-700 px-6 text-sm font-semibold text-white hover:bg-emerald-800'>
                <Save className='h-4 w-4' />
                {lineModal.index === null ? "Add" : "Update"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================
          IMPORT: ADD OR REPLACE
      ====================================================== */}

      {importing && (
        <div className='fixed inset-0 z-[10000] flex items-center justify-center bg-black/40 p-4' onMouseDown={() => setImporting(null)}>
          <div role='alertdialog' aria-modal='true' className='w-full max-w-md rounded-2xl bg-white p-5 shadow-xl' onMouseDown={(event) => event.stopPropagation()}>
            <h3 className='text-base font-semibold text-slate-800'>Import {importing.name}?</h3>
            <p className='mt-2 text-sm text-slate-600'>The draft is saved first. Then the file's budget heads are added to the current ones, or replace them all.</p>
            <div className='mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end'>
              <button type='button' onClick={() => setImporting(null)} className='cursor-pointer rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50'>
                Cancel
              </button>
              <button type='button' onClick={() => runImport(true)} className='cursor-pointer rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50'>
                Replace All
              </button>
              <button type='button' onClick={() => runImport(false)} className='cursor-pointer rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800'>
                Add to Current
              </button>
            </div>
          </div>
        </div>
      )}

      {newHeadOpen && headOptions.data && (
        <HeadForm
          editing={null}
          options={headOptions.data}
          initialCategory={form.category === "BOTH" ? "" : form.category}
          onClose={() => setNewHeadOpen(false)}
          onSaved={(_created, result) => {
            setNewHeadOpen(false);
            heads.reload();
            // Saved now (not waiting for approval): pick it in the popup.
            if (result?.code && !result.pending) setLineModal((currentModal) => (currentModal ? { ...currentModal, values: { ...currentModal.values, head: result.code } } : currentModal));
          }}
        />
      )}

      <ConfirmDialog
        open={removing !== null}
        title='Remove this budget head?'
        message='It is removed from the table; the change is kept when you save.'
        confirmLabel='Remove'
        onConfirm={removeLine}
        onCancel={() => setRemoving(null)}
      />
      <ConfirmDialog
        open={scopeChange !== null}
        title={`Change the ${scopeChange?.key === "estate" ? "Estate" : "Budget Category"}?`}
        message='The budget heads that do not fit the new choice are removed from Budget Detail. The change is kept when you save.'
        confirmLabel='Change'
        onConfirm={confirmScope}
        onCancel={() => setScopeChange(null)}
      />
    </div>
  );
};

export default AnnualBudgetPlanning;
