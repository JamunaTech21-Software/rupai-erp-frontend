import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ClipboardList,
  Download,
  FileSpreadsheet,
  FileText,
  Hourglass,
  Paperclip,
  Pencil,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  Wallet,
  X,
} from "lucide-react";
import Select from "../../components/common/Select";
import TableSkeleton from "../../components/common/TableSkeleton";
import EmptyRow from "../../components/common/EmptyRow";
import ErrorState from "../../components/common/ErrorState";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import PendingBadge from "../../components/common/PendingBadge";
import { api, isNoChanges, notifySaved } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { useBudgetDepartments } from "../../lib/useBudgetDepartments";
import { useFinancialYears } from "../../lib/useFinancialYears";
import { taka, takaShort } from "../../lib/money";
import expenseEntryData from "../../data/Budget/expenseEntryData";

const PER_PAGE = 10;
const ATTACHMENT_MIME = ["application/pdf", "image/jpeg", "image/png", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"];
const MAX_FILES = 10;
const MAX_MB = 10;
const filterBox = "h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm outline-none focus:border-emerald-600";
const iconButton = "cursor-pointer rounded-md border p-1.5 disabled:cursor-not-allowed disabled:opacity-40";
const pageButton = "flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";

// Today in the browser's time zone, as YYYY-MM-DD (expenses cannot be dated in the future).
const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};
// RP1-297 category narrows the head list only (the server takes the category from the head).
const CATEGORIES = [
  { value: "OPEX", label: "OPEX (Operational)" },
  { value: "CAPEX", label: "CAPEX (Capital)" },
];
const EMPTY = { expenseDate: "", estate: "", department: "", costCenter: "ALL_DIVISIONS", category: "", head: "", subHead: "", type: "ACTUAL", referenceNo: "", amount: "", description: "" };

const useDebounced = (value, delay = 300) => {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
};

const FieldError = ({ message }) => (message ? <p className='mt-1 text-xs text-red-500'>{message}</p> : null);

// The label fills the spare height of its grid row, so the boxes in a row line up even when a long label wraps.
const Field = ({ label, required, optional, error, className = "", children }) => (
  <div className={`flex flex-col ${className}`}>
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

const box = (error) => `h-11 w-full rounded-md border bg-white px-3 text-sm outline-none focus:border-emerald-600 disabled:bg-slate-100 ${error ? "border-red-500" : "border-slate-300"}`;

const optionList = (items) =>
  (items ?? []).map((item) => (
    <option key={item.value} value={item.value}>
      {item.label}
    </option>
  ));

const StatCard = ({ icon: Icon, label, value, note, tone }) => (
  <div className='flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm'>
    <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${tone}`}>
      <Icon className='h-5 w-5' />
    </span>
    <div className='min-w-0'>
      <p className='text-xs font-semibold text-slate-500'>{label}</p>
      <p className='text-lg font-bold text-slate-900'>{value}</p>
      {note && <p className='text-xs text-slate-500'>{note}</p>}
    </div>
  </div>
);

const ExpenseEntry = () => {
  // ---- list -------------------------------------------------------------------------------------------------------
  const [search, setSearch] = useState("");
  const [estate, setEstate] = useState("");
  const [financialYear, setFinancialYear] = useState("");
  const [department, setDepartment] = useState("");
  const [head, setHead] = useState("");
  const [type, setType] = useState("");
  const [month, setMonth] = useState("");
  const [page, setPage] = useState(1);
  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const searchText = useDebounced(search.trim());
  const options = useApi(() => api.get("/budget-expenses/filter-options"), []);
  // RP1-292 the estate's own years; the year follows the estate.
  const years = useFinancialYears(estate, { year: financialYear, setYear: setFinancialYear, mode: "filter" });
  const estates = useApi(() => api.get("/options/estates"), []);
  // List filter: the common head list.
  const heads = useApi(() => api.get("/options/budget-heads"), []);

  const params = { search: searchText, estate, financialYear, department, head, type, month };
  const deps = [searchText, estate, financialYear, department, head, type, month];
  const list = useApi(() => api.get("/budget-expenses", { ...params, page, perPage: PER_PAGE }), [...deps, page]);
  const summary = useApi(() => api.get("/budget-expenses/summary", params), deps);
  const rows = list.data?.data ?? [];
  const total = list.data?.meta?.total ?? 0;
  const totalPages = Math.max(list.data?.meta?.totalPages ?? 1, 1);
  const from = rows.length > 0 ? (page - 1) * PER_PAGE + 1 : 0;
  const to = (page - 1) * PER_PAGE + rows.length;
  const filtered = Boolean(search || estate || financialYear || department || head || type || month);
  const reload = () => {
    list.reload();
    summary.reload();
  };

  // A page that no longer exists (after a delete or a filter) steps back.
  useEffect(() => {
    if (!list.loading && list.data && rows.length === 0 && page > 1) setPage(page - 1);
  }, [list.loading, list.data, rows.length, page]);

  const change = (setter) => (event) => {
    setter(event.target.value);
    setPage(1);
  };
  const resetFilters = () => {
    setSearch("");
    setEstate("");
    setFinancialYear("");
    setDepartment("");
    setHead("");
    setType("");
    setMonth("");
    setPage(1);
  };

  const exportList = async (format) => {
    setExportOpen(false);
    setExporting(true);
    try {
      const blob = await api.download("/budget-expenses/export", { ...params, format });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `budget-expenses-${today()}.${format}`;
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

  const confirmDelete = async () => {
    setDeleteBusy(true);
    try {
      const result = await api.del(`/budget-expenses/${deleting.id}`);
      notifySaved(result, "Expense deleted successfully!");
      setDeleting(null);
      reload();
    } catch (error) {
      toast.error(error.message);
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  // ---- Add / Edit popup -------------------------------------------------------------------------------------------
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null); // the saved expense being edited
  const [form, setForm] = useState(EMPTY);
  const formDepartments = useBudgetDepartments(form.department, options.data?.departments);
  const [errors, setErrors] = useState({});
  const [attachments, setAttachments] = useState([]);
  const [newFiles, setNewFiles] = useState([]);
  const [saving, setSaving] = useState(false);
  const [loadingRecord, setLoadingRecord] = useState(false);
  const fileInput = useRef(null);

  const costCenters = useApi(() => (formOpen && form.estate ? api.get("/options/budget-cost-centers", { estate: form.estate }) : Promise.resolve([])), [formOpen, form.estate]);
  // RP1-289 the financial year holding the Expense Date (Master Data → Financial Year), with a message when the
  // date is in no year or in a Closed one.
  // RP1-292 the estate's own year: it needs the estate as well.
  const dateYear = useApi(
    () => (formOpen && form.estate && /^\d{4}-\d{2}-\d{2}$/.test(form.expenseDate) ? api.get("/financial-years/of-date", { estate: form.estate, date: form.expenseDate }) : Promise.resolve(null)),
    [formOpen, form.estate, form.expenseDate],
  );
  // RP1-297 / RP1-300 Budget Head: only the heads the estate's Approved budget for the date's year planned for the
  // department and category. An expense being edited keeps its own head even when the budget no longer plans it.
  const formYear = dateYear.data?.financialYear?.code ?? "";
  const headsKey = formOpen && form.estate && formYear && form.department && form.category ? [form.estate, formYear, form.department, form.category].join("|") : "";
  const formHeads = useApi(
    () =>
      headsKey
        ? api.get("/options/budget-heads", { estate: form.estate, financialYear: formYear, department: form.department, category: form.category }).then((list) => ({ key: headsKey, list }))
        : Promise.resolve({ key: "", list: [] }),
    [headsKey],
  );
  const headChoices = formHeads.data?.key === headsKey ? formHeads.data.list.filter((item) => item.planned || (editing && item.value === editing.head)) : [];
  const headsReady = Boolean(headsKey) && !formHeads.loading && formHeads.data?.key === headsKey;
  const subHeads = useApi(
    () => (formOpen && form.head ? api.get("/options/budget-sub-heads", { head: form.head }) : Promise.resolve([])),
    [formOpen, form.head],
  );
  // A head that does not fit the Estate / Date / Department / Category any more is cleared.
  useEffect(() => {
    if (!headsReady || !form.head) return;
    if (!headChoices.some((item) => item.value === form.head)) setForm((current) => ({ ...current, head: "", subHead: "" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [headsReady, formHeads.data]);
  // Editing: the category starts on the saved head's.
  const editHeads = useApi(
    () => (formOpen && editing && !form.category ? api.get("/options/budget-heads") : Promise.resolve(null)),
    [formOpen, editing?.id, form.category],
  );
  useEffect(() => {
    const category = editHeads.data?.find((item) => item.value === form.head)?.category;
    if (category && !form.category) setForm((current) => ({ ...current, category }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editHeads.data]);
  const nextCode = useApi(() => (formOpen && !editing && form.expenseDate ? api.get("/budget-expenses/next-code", { date: form.expenseDate }) : Promise.resolve(null)), [formOpen, editing, form.expenseDate]);

  // Budget Check: asked again (debounced) whenever estate, date, department, head, amount or type change.
  const checkInput = useDebounced(
    formOpen && form.estate && form.expenseDate && form.department && form.head
      ? JSON.stringify({ estate: form.estate, date: form.expenseDate, department: form.department, head: form.head, amount: Number(form.amount) > 0 ? Number(form.amount) : 0, type: form.type, exclude: editing?.id })
      : "",
    400,
  );
  const check = useApi(() => (checkInput ? api.get("/budget-expenses/budget-check", JSON.parse(checkInput)) : Promise.resolve(null)), [checkInput]);
  const checkData = checkInput ? check.data : null;

  const set = (key, value) => {
    setForm((current) => ({ ...current, [key]: value, ...(key === "head" ? { subHead: "" } : {}), ...(key === "estate" ? { costCenter: "ALL_DIVISIONS" } : {}), ...(key === "category" || key === "department" || key === "estate" ? { head: "", subHead: "" } : {}) }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const openAdd = () => {
    setEditing(null);
    setForm({ ...EMPTY, expenseDate: today(), estate: estate || estates.data?.[0]?.value || "", department });
    setErrors({});
    setAttachments([]);
    setNewFiles([]);
    setFormOpen(true);
  };

  const openEdit = async (row) => {
    setLoadingRecord(true);
    try {
      const record = await api.get(`/budget-expenses/${row.id}`);
      setEditing(record);
      setForm({
        expenseDate: record.expenseDate ?? "",
        estate: record.estate ?? "",
        department: record.department ?? "",
        category: "", // filled from the saved head once the heads are in
        costCenter: record.costCenter ?? "ALL_DIVISIONS",
        head: record.head ?? "",
        subHead: record.subHead ?? "",
        type: record.type ?? "ACTUAL",
        referenceNo: record.referenceNo ?? "",
        amount: record.amount ?? "",
        description: record.description ?? "",
      });
      setAttachments((record.attachments ?? []).map((id, index) => ({ id, url: record.attachmentsUrl?.[index] ?? null, name: record.attachmentsName?.[index] ?? `File ${index + 1}` })));
      setNewFiles([]);
      setErrors({});
      setFormOpen(true);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoadingRecord(false);
    }
  };

  const closeForm = () => {
    if (saving) return;
    setFormOpen(false);
    setEditing(null);
    setForm(EMPTY);
    setErrors({});
    setAttachments([]);
    setNewFiles([]);
  };

  useEffect(() => {
    if (!formOpen) return undefined;
    const onKey = (event) => event.key === "Escape" && closeForm();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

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

  const save = async (event) => {
    event.preventDefault();
    if (saving) return;
    // RP1-297 the category only narrows the head list; it is still asked for.
    if (!form.category) {
      setErrors((current) => ({ ...current, category: "Category is required" }));
      return toast.error("Please correct the highlighted fields.");
    }
    setSaving(true);
    try {
      const uploaded = [];
      for (const file of newFiles) uploaded.push((await api.upload(file)).id);
      const body = {
        expenseDate: form.expenseDate,
        estate: form.estate,
        department: form.department,
        costCenter: form.costCenter || "ALL_DIVISIONS",
        head: form.head,
        subHead: form.subHead || null,
        type: form.type,
        referenceNo: form.referenceNo.trim() || null,
        amount: form.amount === "" ? "" : Number(form.amount),
        description: form.description.trim(),
        attachments: [...attachments.map((file) => file.id), ...uploaded],
      };
      const result = editing ? await api.put(`/budget-expenses/${editing.id}`, body) : await api.post("/budget-expenses", body);
      notifySaved(result, editing ? "Expense updated successfully!" : "Expense saved successfully!");
      setSaving(false);
      closeForm();
      reload();
      return;
    } catch (error) {
      if (isNoChanges(error)) {
        toast.success("Nothing changed: the expense is already saved.");
        setSaving(false);
        closeForm();
        return;
      }
      setErrors(error?.fields ?? {});
      toast.error(error?.message ?? "Something went wrong");
    }
    setSaving(false);
  };

  // ---- Mark Paid popup --------------------------------------------------------------------------------------------
  const [paying, setPaying] = useState(null);
  const [paidForm, setPaidForm] = useState({ paidDate: "", referenceNo: "" });
  const [paidErrors, setPaidErrors] = useState({});
  const [paidBusy, setPaidBusy] = useState(false);

  const openPaid = (row) => {
    setPaying(row);
    setPaidForm({ paidDate: today(), referenceNo: row.referenceNo ?? "" });
    setPaidErrors({});
  };
  const closePaid = () => !paidBusy && setPaying(null);
  const markPaid = async (event) => {
    event.preventDefault();
    setPaidBusy(true);
    try {
      const result = await api.post(`/budget-expenses/${paying.id}/mark-paid`, { paidDate: paidForm.paidDate, referenceNo: paidForm.referenceNo.trim() || undefined });
      notifySaved(result, `${paying.code} marked Paid.`);
      setPaidBusy(false);
      setPaying(null);
      reload();
      return;
    } catch (error) {
      setPaidErrors(error?.fields ?? {});
      toast.error(error?.fields?.paidDate ?? error?.fields?.amount ?? error?.message ?? "Something went wrong");
    }
    setPaidBusy(false);
  };

  // ---- view -------------------------------------------------------------------------------------------------------
  const columns = expenseEntryData.columns;
  const stats = summary.data ?? {};
  const level = expenseEntryData.level[checkData?.level] ?? expenseEntryData.level.NO_BUDGET;
  const blocked = Boolean(checkData && !checkData.allowed);
  const needs = !form.estate ? "Select an estate first" : !formYear ? "Needs a financial year for the date" : !form.department ? "Select a department first" : !form.category ? "Select a category first" : "";

  return (
    <div className='w-full space-y-4'>
      {/* HEADER */}

      <div className='flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between'>
        <div className='min-w-0'>
          <h1 className='text-xl font-bold text-slate-900'>{expenseEntryData.title}</h1>
          <p className='text-sm text-slate-500'>{expenseEntryData.subtitle}</p>
        </div>
        <div className='flex flex-col gap-3 sm:flex-row lg:shrink-0'>
          <div className='relative'>
            <button
              type='button'
              onClick={() => setExportOpen((open) => !open)}
              disabled={exporting}
              aria-haspopup='menu'
              aria-expanded={exportOpen}
              className='flex h-11 w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md border border-emerald-600 bg-white px-6 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60'
            >
              <FileSpreadsheet className='h-4 w-4' />
              {exporting ? "Exporting..." : "Export"}
            </button>
            {exportOpen && <button type='button' aria-hidden='true' tabIndex={-1} onClick={() => setExportOpen(false)} className='fixed inset-0 z-10 cursor-default' />}
            {exportOpen && (
              <div role='menu' className='absolute right-0 z-20 mt-1 w-full min-w-40 overflow-hidden rounded-md border border-slate-200 bg-white shadow-lg'>
                <button type='button' role='menuitem' onClick={() => exportList("xlsx")} className='block w-full cursor-pointer px-4 py-2.5 text-left text-sm hover:bg-emerald-50'>
                  Excel (.xlsx)
                </button>
                <button type='button' role='menuitem' onClick={() => exportList("csv")} className='block w-full cursor-pointer px-4 py-2.5 text-left text-sm hover:bg-emerald-50'>
                  CSV (.csv)
                </button>
              </div>
            )}
          </div>
          <button type='button' onClick={openAdd} className='flex h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md bg-emerald-800 px-6 text-sm font-semibold text-white hover:bg-emerald-900'>
            <Plus className='h-4 w-4' />
            Add Expense
          </button>
        </div>
      </div>

      {/* CARDS */}

      <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4'>
        <StatCard icon={ClipboardList} label='Total Entries' value={summary.loading && !summary.data ? "…" : (stats.totalEntries ?? 0)} tone='bg-blue-50 text-blue-600' />
        <StatCard icon={Receipt} label='Actual Expense' value={summary.loading && !summary.data ? "…" : takaShort(stats.actualExpense ?? 0)} tone='bg-emerald-50 text-emerald-700' />
        <StatCard
          icon={Hourglass}
          label='Open Commitment'
          value={summary.loading && !summary.data ? "…" : takaShort(stats.openCommitment ?? 0)}
          note={`${stats.openCommitments ?? 0} open PO / PR`}
          tone='bg-amber-50 text-amber-600'
        />
        <StatCard icon={Wallet} label='Total (Actual + Commitment)' value={summary.loading && !summary.data ? "…" : takaShort(stats.total ?? 0)} tone='bg-violet-50 text-violet-600' />
      </div>

      <div className='rounded-lg bg-white p-4 shadow-sm'>
        {/* FILTERS */}

        <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-[1.4fr_1fr_1fr_1fr_1fr_1fr_1fr_auto]'>
          <div className='relative sm:col-span-2 lg:col-span-4 2xl:col-span-1'>
            <Search className='pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400' />
            <input type='text' value={search} onChange={change(setSearch)} placeholder='Search by code, reference or description...' className={`${filterBox} pl-9`} />
          </div>
          <Select value={estate} onChange={change(setEstate)} className={filterBox}>
            <option value=''>All Estates</option>
            {optionList(estates.data)}
          </Select>
          <Select value={financialYear} onChange={change(setFinancialYear)} className={filterBox}>
            <option value=''>All Financial Years</option>
            {optionList(years.data?.financialYears)}
          </Select>
          <Select value={department} onChange={change(setDepartment)} className={filterBox}>
            <option value=''>All Departments</option>
            {optionList(options.data?.departments)}
          </Select>
          <Select value={head} onChange={change(setHead)} className={filterBox}>
            <option value=''>All Budget Heads</option>
            {optionList(heads.data)}
          </Select>
          <Select value={type} onChange={change(setType)} className={filterBox}>
            <option value=''>All Types</option>
            {optionList(options.data?.types)}
          </Select>
          <input type='month' value={month} onChange={change(setMonth)} aria-label='Month' title='Month' className={filterBox} />
          <button
            type='button'
            onClick={resetFilters}
            disabled={!filtered}
            className='flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 sm:col-span-2 lg:col-span-1'
          >
            <RotateCcw className='h-4 w-4' />
            Reset
          </button>
        </div>

        {/* TABLE */}

        <div className='mt-4 overflow-x-auto'>
          <table className='w-full min-w-[1100px] text-sm'>
            <thead>
              <tr className='bg-slate-50 text-slate-800'>
                {columns.map((column) => (
                  <th key={column.key} className={`whitespace-nowrap px-2.5 py-3 font-bold ${column.left ? "text-left!" : column.right ? "text-right!" : ""}`}>
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className='divide-y divide-slate-100'>
              {list.loading && !list.data ? (
                <TableSkeleton rows={6} columns={columns.length} />
              ) : list.error ? (
                <tr>
                  <td colSpan={columns.length} className='p-4'>
                    <ErrorState message={list.error.message} onRetry={list.reload} />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <EmptyRow columns={columns.length} message='No expenses found' />
              ) : (
                rows.map((row, index) => {
                  const locked = Boolean(row.pendingRequest);
                  return (
                    <tr key={row.id} className='hover:bg-slate-50/60'>
                      <td className='px-2.5 py-3'>{(page - 1) * PER_PAGE + index + 1}</td>
                      <td className='whitespace-nowrap px-2.5 py-3 font-semibold text-slate-900'>{row.code}</td>
                      <td className='whitespace-nowrap px-2.5 py-3'>{row.expenseDate}</td>
                      <td className='px-2.5 py-3 text-left!'>{row.departmentLabel ?? "-"}</td>
                      <td className='px-2.5 py-3 text-left!'>
                        <p className='font-medium text-slate-900'>{row.headLabel ?? "-"}</p>
                        {row.subHeadLabel && <p className='text-xs text-slate-500'>{row.subHeadLabel}</p>}
                      </td>
                      <td className='px-2.5 py-3'>{row.costCenterLabel ?? "-"}</td>
                      <td className='px-2.5 py-3'>
                        <span className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold ${expenseEntryData.typePill[row.type] ?? expenseEntryData.typePill.ACTUAL}`}>{row.typeLabel}</span>
                      </td>
                      <td className='whitespace-nowrap px-2.5 py-3'>{row.referenceNo || "-"}</td>
                      <td className='whitespace-nowrap px-2.5 py-3 text-right! font-semibold'>{taka(row.amount)}</td>
                      <td className='px-2.5 py-3'>
                        <PendingBadge row={row} />
                        <span className={`inline-block whitespace-nowrap rounded px-2.5 py-1 text-xs font-semibold ${expenseEntryData.statusBadge[row.status] ?? expenseEntryData.statusBadge.ACTUAL}`}>{row.statusLabel}</span>
                        {row.paidDate && <p className='mt-0.5 text-[11px] text-slate-500'>Paid {row.paidDate}</p>}
                      </td>
                      <td className='px-2.5 py-3'>
                        <div className='flex justify-center gap-1.5'>
                          <button
                            type='button'
                            title={locked ? "A change is waiting for approval" : "Edit"}
                            disabled={locked || loadingRecord}
                            onClick={() => openEdit(row)}
                            className={`${iconButton} border-emerald-200 text-emerald-700 hover:bg-emerald-50`}
                          >
                            <Pencil className='h-4 w-4' />
                          </button>
                          {row.canMarkPaid && (
                            <button type='button' title={locked ? "A change is waiting for approval" : "Mark Paid"} disabled={locked} onClick={() => openPaid(row)} className={`${iconButton} border-blue-200 text-blue-600 hover:bg-blue-50`}>
                              <CalendarCheck className='h-4 w-4' />
                            </button>
                          )}
                          <button type='button' title={locked ? "A change is waiting for approval" : "Delete"} disabled={locked} onClick={() => setDeleting(row)} className={`${iconButton} border-red-200 text-red-500 hover:bg-red-50`}>
                            <Trash2 className='h-4 w-4' />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}

        <div className='mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
          <p className='text-sm font-semibold text-slate-700'>
            Showing {from} to {to} of {total} expenses
          </p>
          <div className='flex items-center gap-1'>
            <button type='button' aria-label='First page' disabled={page <= 1} onClick={() => setPage(1)} className={pageButton}>
              <ChevronsLeft className='h-4 w-4' />
            </button>
            <button type='button' aria-label='Previous page' disabled={page <= 1} onClick={() => setPage((current) => current - 1)} className={pageButton}>
              <ChevronLeft className='h-4 w-4' />
            </button>
            <span className='flex h-9 min-w-9 items-center justify-center rounded-md bg-emerald-800 px-3 text-sm font-semibold text-white'>{page}</span>
            <button type='button' aria-label='Next page' disabled={page >= totalPages} onClick={() => setPage((current) => current + 1)} className={pageButton}>
              <ChevronRight className='h-4 w-4' />
            </button>
            <button type='button' aria-label='Last page' disabled={page >= totalPages} onClick={() => setPage(totalPages)} className={pageButton}>
              <ChevronsRight className='h-4 w-4' />
            </button>
          </div>
        </div>
      </div>

      {/* ADD / EDIT POPUP */}

      {formOpen && (
        <div className='fixed inset-0 z-[9999] flex items-start justify-center overflow-y-auto bg-black/40 px-3 py-6 sm:px-4' onMouseDown={(event) => event.target === event.currentTarget && closeForm()}>
          <form onSubmit={save} role='dialog' aria-modal='true' aria-label={editing ? "Edit Expense" : "Add Expense"} className='w-full max-w-6xl rounded-lg bg-white shadow-xl'>
            <div className='flex items-center gap-3 border-b border-slate-100 px-4 py-3 sm:px-5'>
              <h2 className='mr-auto text-base font-bold text-emerald-800'>{editing ? `Edit Expense ${editing.code}` : "Add Expense"}</h2>
              <button type='button' aria-label='Close' onClick={closeForm} className='cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-slate-100'>
                <X className='h-5 w-5' />
              </button>
            </div>

            <div className='grid grid-cols-1 gap-4 p-4 sm:p-5 xl:grid-cols-[1fr_22rem]'>
              <div className='min-w-0 space-y-4'>
                <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3'>
                  <Field label='Expense Code'>
                    <input type='text' readOnly value={editing?.code ?? nextCode.data?.code ?? ""} placeholder='Auto' title='Given automatically when saved' className={`${box()} bg-slate-100! text-slate-500`} />
                  </Field>
                  {/* RP1-297 order: each field loads from the ones before it. */}
                  <Field label='Estate' required error={errors.estate}>
                    <Select value={form.estate} onChange={(event) => set("estate", event.target.value)} className={box(errors.estate)}>
                      <option value=''>Select Estate</option>
                      {optionList(estates.data)}
                    </Select>
                  </Field>
                  <Field label='Financial Year'>
                    <input
                      type='text'
                      readOnly
                      value={dateYear.data?.financialYear ? `${dateYear.data.financialYear.name} (${dateYear.data.financialYear.code})` : ""}
                      placeholder={!form.estate ? "Select an estate" : dateYear.loading && form.expenseDate ? "Loading..." : "From the expense date"}
                      title='From Master Data → Financial Year'
                      className={`${box()} bg-slate-100! text-slate-500 ${dateYear.data?.message ? "border-amber-400!" : ""}`}
                    />
                    {dateYear.data?.message && <p className='mt-1 rounded bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-700'>{dateYear.data.message}</p>}
                  </Field>
                  <Field label='Expense Date' required error={errors.expenseDate}>
                    <input type='date' value={form.expenseDate} max={today()} onChange={(event) => set("expenseDate", event.target.value)} className={box(errors.expenseDate)} />
                  </Field>
                  <Field label='Department' required error={errors.department}>
                    <Select value={form.department} onChange={(event) => set("department", event.target.value)} className={box(errors.department)}>
                      <option value=''>Select Department</option>
                      {optionList(formDepartments)}
                    </Select>
                  </Field>
                  <Field label='Division / Cost Center' error={errors.costCenter}>
                    <Select value={form.costCenter} onChange={(event) => set("costCenter", event.target.value)} disabled={!form.estate} className={box(errors.costCenter)}>
                      {optionList(costCenters.data)}
                      {!costCenters.data?.some((item) => item.value === form.costCenter) && <option value={form.costCenter}>{editing?.costCenterLabel ?? "All Divisions"}</option>}
                    </Select>
                  </Field>
                  <Field label='Category' required error={errors.category}>
                    <Select value={form.category} onChange={(event) => set("category", event.target.value)} className={box(errors.category)}>
                      <option value=''>Select Category</option>
                      {optionList(CATEGORIES)}
                    </Select>
                  </Field>
                  <Field label='Budget Head' required error={errors.head}>
                    <Select value={form.head} onChange={(event) => set("head", event.target.value)} disabled={Boolean(needs)} title={needs || undefined} className={box(errors.head)}>
                      <option value=''>{needs || (formHeads.loading ? "Loading..." : headChoices.length ? "Select Budget Head" : "No approved budget heads")}</option>
                      {headChoices.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label='Sub Head' optional error={errors.subHead}>
                    <Select value={form.subHead} onChange={(event) => set("subHead", event.target.value)} disabled={!form.head || !subHeads.data?.length} className={box(errors.subHead)}>
                      <option value=''>{form.head && !subHeads.loading && !subHeads.data?.length ? "No sub heads" : "Select Sub Head"}</option>
                      {optionList(subHeads.data)}
                    </Select>
                  </Field>
                  <Field label='Expense Type' required error={errors.type}>
                    <Select value={form.type} onChange={(event) => set("type", event.target.value)} disabled={Boolean(editing?.paidDate)} className={box(errors.type)}>
                      {optionList(options.data?.types)}
                    </Select>
                  </Field>
                  <Field label={form.type === "COMMITMENT" ? "PO / PR No." : "Reference No. (Invoice / Voucher)"} optional error={errors.referenceNo}>
                    <input type='text' value={form.referenceNo} maxLength={60} onChange={(event) => set("referenceNo", event.target.value)} placeholder='e.g. INV-2026-118' className={box(errors.referenceNo)} />
                  </Field>
                  <Field label='Amount (৳)' required error={errors.amount}>
                    <input type='number' min='0' step='0.01' inputMode='decimal' value={form.amount} onChange={(event) => set("amount", event.target.value)} placeholder='0.00' className={`${box(errors.amount)} text-right`} />
                  </Field>
                  <div className='flex items-end'>
                    <p className='pb-3 text-sm font-semibold text-slate-700'>{Number(form.amount) > 0 ? takaShort(form.amount) : ""}</p>
                  </div>
                  <Field label='Description' optional error={errors.description} className='sm:col-span-2 lg:col-span-3'>
                    <textarea
                      rows={3}
                      value={form.description}
                      onChange={(event) => set("description", event.target.value)}
                      placeholder='What was bought or paid for...'
                      className={`w-full rounded-md border px-3 py-2 text-sm outline-none focus:border-emerald-600 ${errors.description ? "border-red-500" : "border-slate-300"}`}
                    />
                  </Field>
                </div>

                {/* ATTACHMENTS */}

                <section className='rounded-xl border border-slate-200'>
                  <h3 className='flex items-center gap-2 rounded-t-xl bg-emerald-50/70 px-4 py-2.5 text-sm font-bold text-slate-900'>
                    <Paperclip className='h-4 w-4 text-emerald-700' />
                    Attachments
                  </h3>
                  <div className='space-y-2 p-4'>
                    <div className='grid grid-cols-1 gap-2 md:grid-cols-2'>
                      {attachments.map((file) => (
                        <div key={file.id} className='flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-sm'>
                          <FileText className='h-4 w-4 shrink-0 text-red-500' />
                          <span className='min-w-0 flex-1 truncate'>{file.name}</span>
                          {file.url && (
                            <a href={file.url} target='_blank' rel='noreferrer' title='Download' className='text-slate-500 hover:text-emerald-700'>
                              <Download className='h-4 w-4' />
                            </a>
                          )}
                          <button type='button' title='Remove' onClick={() => setAttachments((current) => current.filter((item) => item.id !== file.id))} className='cursor-pointer text-red-500 hover:text-red-700'>
                            <Trash2 className='h-4 w-4' />
                          </button>
                        </div>
                      ))}
                      {newFiles.map((file, index) => (
                        <div key={`${file.name}-${index}`} className='flex items-center gap-2 rounded-md border border-dashed border-emerald-300 px-3 py-2 text-sm'>
                          <Upload className='h-4 w-4 shrink-0 text-emerald-600' />
                          <span className='min-w-0 flex-1 truncate'>{file.name}</span>
                          <button type='button' title='Remove' onClick={() => setNewFiles((current) => current.filter((_, i) => i !== index))} className='cursor-pointer text-red-500 hover:text-red-700'>
                            <X className='h-4 w-4' />
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className='flex flex-col gap-2 sm:flex-row sm:items-center'>
                      <button
                        type='button'
                        disabled={attachments.length + newFiles.length >= MAX_FILES}
                        onClick={() => fileInput.current?.click()}
                        className='flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50'
                      >
                        <Plus className='h-4 w-4' />
                        Add Attachment
                      </button>
                      <input ref={fileInput} type='file' multiple accept='.pdf,.xlsx,.jpg,.jpeg,.png' className='hidden' onChange={pickFiles} />
                      <p className='text-xs text-slate-500'>
                        PDF, XLSX, JPG or PNG, up to {MAX_MB} MB each, at most {MAX_FILES} files.
                      </p>
                    </div>
                    <FieldError message={errors.attachments} />
                  </div>
                </section>
              </div>

              {/* BUDGET CHECK */}

              <aside className={`h-fit rounded-xl border p-4 ${checkData ? level.box : "border-slate-200 bg-slate-50"}`}>
                <h3 className='mb-3 flex items-center gap-2 text-sm font-bold text-slate-900'>
                  <ShieldCheck className='h-4 w-4 text-emerald-700' />
                  Budget Check
                  {checkData && <span className={`ml-auto rounded-full bg-white px-2.5 py-0.5 text-xs font-bold ${level.text}`}>{checkData.levelLabel}</span>}
                </h3>
                {!checkInput ? (
                  <p className='text-sm text-slate-500'>Pick the estate, date, department and budget head to see the remaining budget.</p>
                ) : check.error ? (
                  <p className='text-sm text-red-600'>{check.error.message}</p>
                ) : !checkData ? (
                  <p className='text-sm text-slate-500'>Checking...</p>
                ) : (
                  <div className='space-y-3 text-sm'>
                    <div className='flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs text-slate-600'>
                      <span>FY {checkData.financialYearLabel}</span>
                      <span className='font-semibold'>{checkData.budget ? `${checkData.budget.budgetCode} (${checkData.budget.statusLabel})` : "No budget"}</span>
                    </div>
                    <dl className='space-y-1.5'>
                      {[
                        ["Head Budget", checkData.headBudget],
                        ["Actual Expense", checkData.actual],
                        [checkData.includeCommitment ? "Commitment (counted)" : "Commitment (not counted)", checkData.commitment],
                        ["Used", checkData.used],
                        ["Remaining", checkData.remaining],
                        [checkData.counted ? "This Entry" : "This Entry (not counted)", checkData.thisEntry],
                        ["After This Entry", checkData.afterThisEntry],
                      ].map(([label, value]) => (
                        <div key={label} className='flex justify-between gap-3'>
                          <dt className='text-slate-600'>{label}</dt>
                          <dd className='whitespace-nowrap font-semibold text-slate-900'>{taka(value)}</dd>
                        </div>
                      ))}
                      <div className='flex justify-between gap-3 border-t border-slate-200 pt-1.5'>
                        <dt className='font-semibold text-slate-700'>Remaining After</dt>
                        <dd className={`whitespace-nowrap font-bold ${checkData.remainingAfter < 0 ? "text-red-600" : "text-emerald-700"}`}>{taka(checkData.remainingAfter)}</dd>
                      </div>
                    </dl>
                    <div>
                      <div className='mb-1 flex justify-between text-xs font-semibold text-slate-600'>
                        <span>Utilization</span>
                        <span className={level.text}>{checkData.utilization}%</span>
                      </div>
                      <div className='h-2.5 overflow-hidden rounded-full bg-white'>
                        <div className={`h-full rounded-full ${level.bar}`} style={{ width: `${Math.min(checkData.utilization, 100)}%` }} />
                      </div>
                    </div>
                    {checkData.problem && <p className='rounded-md bg-white px-3 py-2 text-xs font-semibold text-red-600'>{checkData.problem.message}</p>}
                    {checkData.overspending && <p className='rounded-md bg-white px-3 py-2 text-xs font-semibold text-orange-600'>Over the head budget, within the overspending limit allowed in Budget Settings.</p>}
                  </div>
                )}
              </aside>
            </div>

            <div className='flex flex-col-reverse gap-2 border-t border-slate-100 px-4 py-3 sm:flex-row sm:justify-end sm:px-5'>
              <button type='button' onClick={closeForm} disabled={saving} className='h-11 cursor-pointer rounded-md border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60'>
                Cancel
              </button>
              <button
                type='submit'
                disabled={saving || blocked}
                title={blocked ? checkData.problem?.message : undefined}
                className='h-11 cursor-pointer rounded-md bg-emerald-800 px-8 text-sm font-semibold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50'
              >
                {saving ? "Saving..." : editing ? "Update Expense" : "Save Expense"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MARK PAID POPUP */}

      {paying && (
        <div className='fixed inset-0 z-[9999] flex items-start justify-center overflow-y-auto bg-black/40 px-3 py-6 sm:px-4' onMouseDown={(event) => event.target === event.currentTarget && closePaid()}>
          <form onSubmit={markPaid} role='dialog' aria-modal='true' aria-label='Mark Paid' className='w-full max-w-md rounded-lg bg-white shadow-xl'>
            <div className='flex items-center gap-3 border-b border-slate-100 px-5 py-3'>
              <h2 className='mr-auto text-base font-bold text-emerald-800'>Mark Paid: {paying.code}</h2>
              <button type='button' aria-label='Close' onClick={closePaid} className='cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-slate-100'>
                <X className='h-5 w-5' />
              </button>
            </div>
            <div className='space-y-3 p-5'>
              <p className='text-sm text-slate-600'>
                The commitment of <span className='font-semibold text-slate-900'>{taka(paying.amount)}</span> ({paying.headLabel}) becomes an actual expense.
              </p>
              <Field label='Paid Date' required error={paidErrors.paidDate}>
                <input
                  type='date'
                  value={paidForm.paidDate}
                  min={paying.expenseDate}
                  max={today()}
                  onChange={(event) => setPaidForm((current) => ({ ...current, paidDate: event.target.value }))}
                  className={box(paidErrors.paidDate)}
                />
              </Field>
              <Field label='Reference No. (Invoice / Voucher)' optional error={paidErrors.referenceNo}>
                <input type='text' maxLength={60} value={paidForm.referenceNo} onChange={(event) => setPaidForm((current) => ({ ...current, referenceNo: event.target.value }))} className={box(paidErrors.referenceNo)} />
              </Field>
              <FieldError message={paidErrors.amount ?? paidErrors.type} />
            </div>
            <div className='flex flex-col-reverse gap-2 border-t border-slate-100 px-5 py-3 sm:flex-row sm:justify-end'>
              <button type='button' onClick={closePaid} disabled={paidBusy} className='h-11 cursor-pointer rounded-md border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60'>
                Cancel
              </button>
              <button type='submit' disabled={paidBusy || !paidForm.paidDate} className='h-11 cursor-pointer rounded-md bg-emerald-800 px-6 text-sm font-semibold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50'>
                {paidBusy ? "Saving..." : "Mark Paid"}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        title={`Delete ${deleting?.code ?? "this expense"}?`}
        message='The expense is removed from the budget figures.'
        loading={deleteBusy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
};

export default ExpenseEntry;
