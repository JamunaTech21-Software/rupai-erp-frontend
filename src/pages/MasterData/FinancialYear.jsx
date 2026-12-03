import { useEffect, useState } from "react";
import { useForm } from "../../lib/useForm";
import toast from "react-hot-toast";
import {
  CalendarCheck2,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Eye,
  FileSpreadsheet,
  Lock,
  LockOpen,
  Pencil,
  Plus,
  Save,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import MasterDataTabs from "./MasterDataTabs";
import Select from "../../components/common/Select";
import { api, notifySaved } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import TableSkeleton from "../../components/common/TableSkeleton";
import EmptyRow from "../../components/common/EmptyRow";
import ErrorState from "../../components/common/ErrorState";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import PendingBadge from "../../components/common/PendingBadge";
import ViewModal, { Detail, ViewSection, ViewStats } from "../../components/common/ViewModal";
import { waitingTitle } from "../../lib/waitingTitle";

// RP1-288 Master Data → Financial Year (no design: the theme of the other Master Data pages, Association Setup).
// Code (YYYY-YYYY) is what the budget records store; custom start / end dates; Open / Closed; one Current year.
// Status and Current change only through Set Current / Close / Reopen. Code and dates lock once a budget uses the year.
// RP1-292: every year belongs to an estate (own dates, Open / Closed, own Current year); the estate locks with the code.
const PATH = "/financial-years";
const PER_PAGE = 10;
const EMPTY_FORM = { estate: "", code: "", name: "", startDate: "", endDate: "", remarks: "" };
const FORM_KEYS = Object.keys(EMPTY_FORM);
const COLUMNS = ["SL", "Estate", "Code", "Name", "Start Date", "End Date", "Duration (Months)", "Status", "Action"];
const CENTERED = ["Duration (Months)", "Status", "Action"];
const USAGE = [
  ["budgets", "Annual Budgets"],
  ["departmentBudgets", "Department Budgets"],
  ["allocations", "Monthly Allocations"],
  ["expenses", "Expenses"],
  ["revisions", "Budget Revisions"],
  ["transfers", "Budget Transfers"],
];
// Set Current / Close / Reopen: what the confirm dialog says and the API path.
const ACTIONS = {
  setCurrent: { path: "set-current", label: "Set Current", done: "set as the current year", confirmClass: "bg-emerald-700 hover:bg-emerald-800" },
  close: { path: "close", label: "Close", done: "closed", confirmClass: "bg-red-600 hover:bg-red-700" },
  reopen: { path: "reopen", label: "Reopen", done: "reopened", confirmClass: "bg-emerald-700 hover:bg-emerald-800" },
};
const ACTION_TEXT = {
  setCurrent: (row) => `${row.code} becomes the current financial year of ${row.estateName ?? "its estate"} (its budget forms pre-select it). With approval on, the change is sent for approval first.`,
  close: (row) => `${row.code} is closed: budget forms stop offering it. With approval on, the change is sent for approval first.`,
  reopen: (row) => `${row.code} is open again for budget entries. With approval on, the change is sent for approval first.`,
};

const labelClass = "mb-1.5 block text-sm font-semibold text-slate-700";
const boxClass = (error, locked) =>
  `h-11 w-full rounded-md border px-3 text-sm outline-none focus:border-emerald-600 ${locked ? "cursor-not-allowed bg-slate-100 text-slate-500" : "bg-white"} ${error ? "border-red-500" : "border-slate-300"}`;
const dmy = (iso) => (iso ? String(iso).slice(0, 10).split("-").reverse().join("/") : "-");
const dmyStamp = (stamp) => (stamp ? new Date(stamp).toLocaleDateString("en-GB") : "-");

const useDebounced = (value, delay = 300) => {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
};

const FinancialYear = () => {
  const [formOpen, setFormOpen] = useState(false); // the Add / Edit popup
  const [editing, setEditing] = useState(null); // the year in the popup; none = a new one
  const [viewing, setViewing] = useState(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [estate, setEstate] = useState("");
  const [page, setPage] = useState(1);
  const [deleting, setDeleting] = useState(null);
  const [acting, setActing] = useState(null); // { type: "setCurrent" | "close" | "reopen", row }
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);

  const searchText = useDebounced(search.trim());

  // =========================================================
  // DATA
  // =========================================================

  const options = useApi(() => api.get(`${PATH}/filter-options`), []);
  const estates = useApi(() => api.get("/options/estates"), []);
  const params = { search: searchText, status, estate };
  const summary = useApi(() => api.get(`${PATH}/summary`, params), [searchText, status, estate]);
  const list = useApi(() => api.get(PATH, { ...params, page, perPage: PER_PAGE }), [searchText, status, estate, page]);
  const rows = list.data?.data ?? [];
  const total = list.data?.meta?.total ?? 0;
  const totalPages = Math.max(list.data?.meta?.totalPages ?? 1, 1);
  const from = rows.length > 0 ? (page - 1) * PER_PAGE + 1 : 0;
  const to = (page - 1) * PER_PAGE + rows.length;
  const statuses = options.data?.statuses ?? [];

  // The cards follow the list: a change approved elsewhere shows in both.
  useEffect(() => {
    if (list.data) summary.reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.data]);

  // A page that no longer exists (after a delete or a filter) steps back.
  useEffect(() => {
    if (!list.loading && list.data && rows.length === 0 && page > 1) setPage(page - 1);
  }, [list.loading, list.data, rows.length, page]);

  // =========================================================
  // FORM
  // =========================================================

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: EMPTY_FORM });

  const openNew = () => {
    setEditing(null);
    reset(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEdit = (row) => {
    setViewing(null);
    setEditing(row);
    reset({ estate: row.estate ?? "", code: row.code ?? "", name: row.name ?? "", startDate: String(row.startDate ?? "").slice(0, 10), endDate: String(row.endDate ?? "").slice(0, 10), remarks: row.remarks ?? "" });
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
    reset(EMPTY_FORM);
  };

  const onSubmit = async (values) => {
    const remarks = values.remarks.trim();
    // A locked estate is shown as text: the saved one goes back unchanged.
    const body = { estate: locked ? editing.estate : values.estate, code: values.code.trim(), name: values.name.trim(), startDate: values.startDate, endDate: values.endDate, remarks: remarks === "" ? null : remarks };
    try {
      const result = editing ? await api.put(`${PATH}/${editing.id}`, body) : await api.post(PATH, body);
      notifySaved(result, editing ? "Financial year updated successfully!" : "Financial year saved successfully!");
      closeForm();
      if (!editing) setPage(1);
      list.reload();
    } catch (error) {
      const fields = error.fields ?? {};
      let unplaced = false;
      for (const [key, message] of Object.entries(fields)) {
        if (FORM_KEYS.includes(key)) setError(key, { message });
        else unplaced = true;
      }
      // e.g. "There are no changes to save."
      if (unplaced || Object.keys(fields).length === 0) toast.error(error.message);
    }
  };

  // =========================================================
  // EXPORT / DELETE / SET CURRENT / CLOSE / REOPEN
  // =========================================================

  // The export needs the token, so it is fetched and saved as a file here.
  const exportList = async () => {
    setExporting(true);
    try {
      const blob = await api.download(`${PATH}/export`, { ...params, format: "xlsx" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `financial-years-${new Date().toISOString().slice(0, 10)}.xlsx`;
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
    setBusy(true);
    try {
      const result = await api.del(`${PATH}/${deleting.id}`);
      notifySaved(result, "Financial year deleted successfully!");
      setDeleting(null);
      list.reload();
    } catch (error) {
      // e.g. "2026-2027 is used by 4 budget records."
      toast.error(error.message);
      setDeleting(null);
    } finally {
      setBusy(false);
    }
  };

  const confirmAction = async () => {
    const { type, row } = acting;
    setBusy(true);
    try {
      const result = await api.post(`${PATH}/${row.id}/${ACTIONS[type].path}`, {});
      notifySaved(result, `${row.code} ${ACTIONS[type].done}.`);
      setActing(null);
      setViewing(null);
      list.reload();
    } catch (error) {
      // e.g. "2026-2027 is the current year: set another year as current before closing it."
      toast.error(error.fields?.status ?? error.message);
      setActing(null);
    } finally {
      setBusy(false);
    }
  };

  // Why an action is not offered (the server checks again).
  const reason = {
    setCurrent: (row) => (row.isCurrent ? "Already the current year" : row.status === "CLOSED" ? "Reopen it before making it current" : null),
    close: (row) => (row.isCurrent ? "The current year cannot be closed: set another year as current first" : null),
    delete: (row) => (row.isCurrent ? "The current year cannot be deleted" : row.inUse ? `Used by ${row.usage?.total ?? 0} budget record(s)` : null),
  };
  const titleOf = (row, label, why) => (row.pendingRequest ? waitingTitle(row, label) : why ?? label);

  const waiting = editing ? (rows.find((item) => item.id === editing.id)?.pendingRequest ?? editing.pendingRequest) : null;
  const locked = Boolean(editing?.locked);
  const pageButton = "flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";
  const iconButton = "cursor-pointer rounded-md border p-2 disabled:cursor-not-allowed disabled:opacity-40";
  const stats = summary.data;
  const cards = [
    { key: "totalYears", label: "Total Years", icon: CalendarRange, tint: "from-blue-50 to-white border-blue-100", badge: "bg-blue-100 text-blue-600" },
    { key: "openYears", label: "Open", icon: CheckCircle2, tint: "from-emerald-50 to-white border-emerald-100", badge: "bg-emerald-100 text-emerald-600" },
    { key: "closedYears", label: "Closed", icon: Lock, tint: "from-slate-50 to-white border-slate-200", badge: "bg-slate-100 text-slate-500" },
    { key: "currentYear", label: "Current Year", icon: CalendarCheck2, tint: "from-amber-50 to-white border-amber-100", badge: "bg-amber-100 text-amber-600" },
  ];
  const viewRow = viewing ? (rows.find((item) => item.id === viewing.id) ?? viewing) : null;

  return (
    <div className='w-full space-y-4'>
      <MasterDataTabs />

      {/* =====================================================
          SUMMARY CARDS
      ====================================================== */}

      <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4'>
        {cards.map((card) => {
          const Icon = card.icon;
          const value = card.key === "currentYear" ? (stats?.currentYear?.code ?? "-") : stats?.[card.key];
          return (
            <div key={card.key} className={`flex items-center gap-4 rounded-xl border bg-gradient-to-r p-5 shadow-sm ${card.tint}`}>
              <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full ${card.badge}`}>
                <Icon className='h-7 w-7' />
              </div>
              <div className='min-w-0'>
                <p className='text-sm font-semibold text-slate-700'>{card.label}</p>
                <p className={`truncate font-bold text-slate-900 ${card.key === "currentYear" ? "text-2xl" : "text-3xl"}`}>{stats ? value : <span className='inline-block h-8 w-12 animate-pulse rounded bg-slate-200 align-middle' />}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* =====================================================
          TOOLBAR + TABLE
      ====================================================== */}

      <div className='rounded-lg bg-white p-4 shadow-sm'>
        <div className='flex flex-col gap-3 lg:flex-row lg:items-center'>
          <div className='relative flex-1'>
            <Search className='pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400' />
            <input
              type='text'
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder='Search by Code or Name...'
              className='h-11 w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 text-sm outline-none focus:border-emerald-600'
            />
          </div>

          <Select
            value={estate}
            onChange={(event) => {
              setEstate(event.target.value);
              setPage(1);
            }}
            className='h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm lg:w-56'
          >
            <option value=''>All Estates</option>
            {(estates.data ?? []).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>

          <Select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            className='h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm lg:w-48'
          >
            <option value=''>All Status</option>
            {statuses.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>

          <button
            type='button'
            onClick={exportList}
            disabled={exporting}
            className='flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-emerald-600 bg-white px-6 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60'
          >
            <FileSpreadsheet className='h-4 w-4' />
            {exporting ? "Exporting..." : "Export"}
          </button>

          <button type='button' onClick={openNew} className='flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md bg-emerald-800 px-6 text-sm font-semibold text-white hover:bg-emerald-900'>
            <Plus className='h-4 w-4' />
            Add New Financial Year
          </button>
        </div>

        <div className='mt-4 overflow-x-auto'>
          <table className='w-full min-w-[960px] text-left text-sm'>
            <thead>
              <tr className='bg-slate-50 text-slate-800'>
                {COLUMNS.map((column) => (
                  <th key={column} className={`whitespace-nowrap px-3 py-3 font-bold ${CENTERED.includes(column) ? "text-center" : "text-left!"}`}>
                    {column}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className='divide-y divide-slate-100'>
              {list.loading && !list.data ? (
                <TableSkeleton rows={6} columns={COLUMNS.length} />
              ) : list.error ? (
                <tr>
                  <td colSpan={COLUMNS.length} className='p-4'>
                    <ErrorState message={list.error.message} onRetry={list.reload} />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <EmptyRow columns={COLUMNS.length} message='No financial years found' />
              ) : (
                rows.map((row, index) => {
                  const pending = Boolean(row.pendingRequest);
                  return (
                    <tr key={row.id} className='hover:bg-slate-50/60'>
                      <td className='px-3 py-3 text-left!'>{(page - 1) * PER_PAGE + index + 1}</td>
                      <td className='whitespace-nowrap px-3 py-3 text-left! text-slate-700'>{row.estateName ?? "-"}</td>
                      <td className='whitespace-nowrap px-3 py-3 text-left! font-semibold text-slate-700'>
                        {row.code}
                        {row.isCurrent && <span className='ml-2 rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-700'>Current</span>}
                      </td>
                      <td className='whitespace-nowrap px-3 py-3 text-left! font-semibold text-slate-900'>{row.name}</td>
                      <td className='whitespace-nowrap px-3 py-3 text-left! text-slate-600'>{dmy(row.startDate)}</td>
                      <td className='whitespace-nowrap px-3 py-3 text-left! text-slate-600'>{dmy(row.endDate)}</td>
                      <td className='px-3 py-3 text-center'>{row.durationMonths ?? "-"}</td>
                      <td className='whitespace-nowrap px-3 py-3 text-center'>
                        <PendingBadge row={row} />
                        <span className={`inline-block rounded px-3 py-1 text-xs font-semibold ${row.status === "OPEN" ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{row.statusLabel}</span>
                      </td>
                      <td className='px-3 py-3'>
                        <div className='flex justify-center gap-2'>
                          <button type='button' title='View' onClick={() => setViewing(row)} className={`${iconButton} border-blue-200 text-blue-600 hover:bg-blue-50`}>
                            <Eye className='h-4 w-4' />
                          </button>
                          <button type='button' title={waitingTitle(row, "Edit")} disabled={pending} onClick={() => openEdit(row)} className={`${iconButton} border-emerald-200 text-emerald-700 hover:bg-emerald-50`}>
                            <Pencil className='h-4 w-4' />
                          </button>
                          <button
                            type='button'
                            title={titleOf(row, "Set Current", reason.setCurrent(row))}
                            disabled={pending || !row.canSetCurrent}
                            onClick={() => setActing({ type: "setCurrent", row })}
                            className={`${iconButton} border-amber-200 text-amber-600 hover:bg-amber-50`}
                          >
                            <Star className='h-4 w-4' />
                          </button>
                          {row.status === "CLOSED" ? (
                            <button type='button' title={titleOf(row, "Reopen")} disabled={pending || !row.canReopen} onClick={() => setActing({ type: "reopen", row })} className={`${iconButton} border-emerald-200 text-emerald-700 hover:bg-emerald-50`}>
                              <LockOpen className='h-4 w-4' />
                            </button>
                          ) : (
                            <button type='button' title={titleOf(row, "Close", reason.close(row))} disabled={pending || !row.canClose} onClick={() => setActing({ type: "close", row })} className={`${iconButton} border-slate-300 text-slate-600 hover:bg-slate-50`}>
                              <Lock className='h-4 w-4' />
                            </button>
                          )}
                          <button type='button' title={titleOf(row, "Delete", reason.delete(row))} disabled={pending || !row.canDelete} onClick={() => setDeleting(row)} className={`${iconButton} border-red-200 text-red-500 hover:bg-red-50`}>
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
            Showing {from} to {to} of {total} entries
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

      {/* =====================================================
          ADD / EDIT POPUP
      ====================================================== */}

      {formOpen && (
        <div className='fixed inset-0 z-[9999] flex items-start justify-center overflow-y-auto bg-black/40 px-4 py-6' onMouseDown={(event) => event.target === event.currentTarget && closeForm()}>
          <form onSubmit={handleSubmit(onSubmit)} role='dialog' aria-modal='true' className='w-full max-w-xl overflow-hidden rounded-xl bg-white shadow-2xl'>
            <div className='flex items-center justify-between bg-emerald-800 px-5 py-3.5 text-white'>
              <h2 className='flex items-center gap-2 text-lg font-bold'>
                <CalendarDays className='h-5 w-5' />
                {editing ? "Edit Financial Year" : "Add New Financial Year"}
              </h2>
              <button type='button' onClick={closeForm} aria-label='Close' title='Close' className='flex h-8 w-8 cursor-pointer items-center justify-center rounded-md hover:bg-white/15'>
                <X className='h-5 w-5' />
              </button>
            </div>

            <div className='max-h-[75vh] overflow-y-auto p-5'>
              {waiting && (
                <p role='status' className='mb-4 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-700'>
                  Waiting for approval ({waiting.requestNo}). This financial year cannot be saved until the request is decided.
                </p>
              )}
              {locked && (
                <p className='mb-4 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600'>
                  {editing.code} is used by {editing.usage?.total ?? 0} budget record(s): its Estate, Code and dates cannot change. Name and Remarks can.
                </p>
              )}

              <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
                <div className='sm:col-span-2'>
                  <label className={labelClass}>
                    Estate <span className='text-red-500'>*</span>
                  </label>
                  {locked ? (
                    <input type='text' readOnly value={editing.estateName ?? ""} className={boxClass(errors.estate, true)} />
                  ) : (
                    <Select {...register("estate", { required: "Estate is required" })} className={`${boxClass(errors.estate)} cursor-pointer`}>
                      <option value=''>Select Estate</option>
                      {(estates.data ?? []).map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </Select>
                  )}
                  {errors.estate && <p className='mt-1 text-xs text-red-500'>{errors.estate.message}</p>}
                </div>
                <div>
                  <label className={labelClass}>
                    Code <span className='text-red-500'>*</span>
                  </label>
                  <input
                    type='text'
                    maxLength={9}
                    readOnly={locked}
                    placeholder='e.g. 2026-2027'
                    {...register("code", { required: "Code is required", pattern: { value: /^\d{4}-\d{4}$/, message: "Use the format YYYY-YYYY, e.g. 2026-2027." } })}
                    className={boxClass(errors.code, locked)}
                  />
                  {errors.code && <p className='mt-1 text-xs text-red-500'>{errors.code.message}</p>}
                </div>
                <div>
                  <label className={labelClass}>
                    Name <span className='text-red-500'>*</span>
                  </label>
                  <input type='text' maxLength={60} placeholder='e.g. FY 2026–27' {...register("name", { required: "Name is required" })} className={boxClass(errors.name)} />
                  {errors.name && <p className='mt-1 text-xs text-red-500'>{errors.name.message}</p>}
                </div>
                <div>
                  <label className={labelClass}>
                    Start Date <span className='text-red-500'>*</span>
                  </label>
                  <input type='date' readOnly={locked} {...register("startDate", { required: "Start Date is required" })} className={boxClass(errors.startDate, locked)} />
                  {errors.startDate && <p className='mt-1 text-xs text-red-500'>{errors.startDate.message}</p>}
                </div>
                <div>
                  <label className={labelClass}>
                    End Date <span className='text-red-500'>*</span>
                  </label>
                  <input type='date' readOnly={locked} {...register("endDate", { required: "End Date is required" })} className={boxClass(errors.endDate, locked)} />
                  {errors.endDate && <p className='mt-1 text-xs text-red-500'>{errors.endDate.message}</p>}
                </div>
                <div className='sm:col-span-2'>
                  <label className={labelClass}>Remarks</label>
                  <textarea
                    rows={3}
                    maxLength={500}
                    placeholder='Optional'
                    {...register("remarks")}
                    className={`w-full rounded-md border bg-white px-3 py-2 text-sm outline-none focus:border-emerald-600 ${errors.remarks ? "border-red-500" : "border-slate-300"}`}
                  />
                  {errors.remarks && <p className='mt-1 text-xs text-red-500'>{errors.remarks.message}</p>}
                </div>
              </div>
              {!editing && <p className='mt-3 text-xs text-slate-500'>A new year starts Open (the estate's first year becomes its current one). Use Set Current and Close / Reopen in the list to change it.</p>}
            </div>

            <div className='flex flex-col-reverse gap-2 border-t border-slate-200 px-5 py-4 sm:flex-row sm:justify-end'>
              <button type='button' onClick={closeForm} className='flex h-11 cursor-pointer items-center justify-center rounded-md border border-slate-300 px-7 text-sm font-semibold text-slate-700 hover:bg-slate-50'>
                Cancel
              </button>
              <button
                type='submit'
                disabled={isSubmitting || Boolean(waiting)}
                className='flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md bg-emerald-800 px-7 text-sm font-semibold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-60'
              >
                <Save className='h-4 w-4' />
                {isSubmitting ? "Saving..." : editing ? "Update Financial Year" : "Save Financial Year"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================
          VIEW POPUP
      ====================================================== */}

      {viewRow && (
        <ViewModal
          title='Financial Year Details'
          icon={CalendarDays}
          size='max-w-3xl'
          onClose={() => setViewing(null)}
          onEdit={() => openEdit(viewRow)}
          editDisabled={Boolean(viewRow.pendingRequest)}
          editTitle={waitingTitle(viewRow, "Edit")}
        >
          <div className='mb-4 flex flex-wrap items-center gap-2'>
            <h3 className='text-base font-bold text-gray-900'>{viewRow.name}</h3>
            <span className='rounded bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-600'>{viewRow.code}</span>
            <span className='rounded bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700'>{viewRow.estateName}</span>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${viewRow.status === "OPEN" ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{viewRow.statusLabel}</span>
            {viewRow.isCurrent && <span className='rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700'>Current</span>}
            {viewRow.pendingRequest && <span className='rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700'>Pending approval · {viewRow.pendingRequest.requestNo}</span>}
          </div>

          <ViewStats
            items={[
              ["Start Date", dmy(viewRow.startDate)],
              ["End Date", dmy(viewRow.endDate)],
              ["Duration", `${viewRow.durationMonths ?? "-"} months (${viewRow.durationDays ?? "-"} days)`],
              ["Budget Records", viewRow.usage?.total ?? 0],
            ]}
          />

          <ViewSection title='Used By'>
            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3'>
              {USAGE.map(([key, label]) => (
                <Detail key={key} label={label}>
                  {viewRow.usage?.[key] ?? 0}
                </Detail>
              ))}
            </div>
            {viewRow.locked && <p className='mt-3 text-xs text-slate-500'>Used by budget records: the Estate, Code and dates are locked.</p>}
          </ViewSection>

          <ViewSection title='Remarks'>
            <p className='text-sm text-gray-700'>{viewRow.remarks || "-"}</p>
          </ViewSection>

          <p className='mt-5 text-xs text-gray-500'>
            Created by {viewRow.createdByName ?? "-"} on {dmyStamp(viewRow.createdAt)}
            {viewRow.updatedAt && ` · Last updated by ${viewRow.updatedByName ?? "-"} on ${dmyStamp(viewRow.updatedAt)}`}
          </p>
        </ViewModal>
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        title={`Delete ${deleting?.code ?? "financial year"}?`}
        message='With approval on, the deletion is sent for approval first.'
        loading={busy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
      <ConfirmDialog
        open={Boolean(acting)}
        title={acting ? `${ACTIONS[acting.type].label} ${acting.row.code}?` : ""}
        message={acting ? ACTION_TEXT[acting.type](acting.row) : ""}
        confirmLabel={acting ? ACTIONS[acting.type].label : ""}
        confirmClass={acting ? ACTIONS[acting.type].confirmClass : undefined}
        loading={busy}
        onConfirm={confirmAction}
        onCancel={() => setActing(null)}
      />
    </div>
  );
};

export default FinancialYear;
