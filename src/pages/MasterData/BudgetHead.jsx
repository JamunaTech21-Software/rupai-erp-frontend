import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Eye,
  FileSpreadsheet,
  GripVertical,
  Layers,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  TrendingUp,
  Wallet,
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
import ViewModal, { ViewSection, ViewStats } from "../../components/common/ViewModal";
import { waitingTitle } from "../../lib/waitingTitle";
import { saveListOrder, usePendingOrder, useRowDrag } from "../../lib/useRowDrag";

// RP1-296 / RP1-300 Master Data → Budget Head (no design: the theme of the Financial Year page). One common list of
// heads for every estate and financial year (RP1-299), with their sub heads. A used head cannot be deleted (make it
// Inactive) and its Code and Category lock. RP1-304: the order is set by dragging the rows, not typed.
const PATH = "/budget-heads";
const PER_PAGE = 10;
const ALL_ROWS = 100; // the most the server sends in one page
const EMPTY_FORM = { code: "", name: "", category: "", departments: [], unit: "", status: "ACTIVE", description: "", subHeads: [] };
const EMPTY_SUB = { code: "", name: "", unit: "", status: "ACTIVE" };
const COLUMNS = ["SL", "Code", "Head Name", "Category", "Departments", "Unit", "Sub Heads", "Status", "Action"];
const CENTERED = ["Category", "Unit", "Sub Heads", "Status", "Action"];
const CODE = /^[A-Z0-9_]+$/;
const CODE_MESSAGE = "Use capital letters, digits and _ only, e.g. FERTILIZER.";

const labelClass = "mb-1.5 block text-sm font-semibold text-slate-700";
const boxClass = (error, locked) =>
  `h-11 w-full rounded-md border px-3 text-sm outline-none focus:border-emerald-600 ${locked ? "cursor-not-allowed bg-slate-100 text-slate-500" : "bg-white"} ${error ? "border-red-500" : "border-slate-300"}`;
const categoryPill = (category) => (category === "CAPEX" ? "bg-violet-100 text-violet-700" : "bg-sky-100 text-sky-700");
const dmyStamp = (stamp) => (stamp ? new Date(stamp).toLocaleDateString("en-GB") : "-");
const FieldError = ({ message }) => (message ? <p className='mt-1 text-xs text-red-500'>{message}</p> : null);
const optionList = (list) =>
  (list ?? []).map((option) => (
    <option key={option.value} value={option.value}>
      {option.label}
    </option>
  ));

const useDebounced = (value, delay = 300) => {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
};

// Server messages go next to their field; the rest (e.g. "There are no changes to save.") become a toast.
const placeErrors = (error, keys, setErrors) => {
  const fields = error.fields ?? {};
  const placed = {};
  let unplaced = false;
  for (const [key, message] of Object.entries(fields)) {
    const top = key.split(".")[0];
    if (keys.includes(top)) placed[top] = placed[top] ?? message;
    else unplaced = true;
  }
  setErrors(placed);
  if (unplaced || Object.keys(fields).length === 0) toast.error(error.message);
};

// =========================================================
// ADD / EDIT POPUP (its own component: the year list starts fresh each time it opens)
// =========================================================

// Also opened from Annual Budget Planning's Add Budget Head popup (the + next to Budget Head), with its category.
export const HeadForm = ({ editing, options, initialCategory = "", onClose, onSaved }) => {
  const [form, setForm] = useState(() => ({ ...EMPTY_FORM, category: initialCategory }));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const detail = useApi(() => (editing ? api.get(`${PATH}/${editing.id}`) : Promise.resolve(null)), [editing?.id]);
  const loaded = !editing || Boolean(detail.data);
  // RP1-306: the Active departments of Master Data → Department; one the head already has stays shown even if Inactive now.
  const activeDepartments = useApi(() => api.get("/options/budget-departments"), []);
  const departmentChoices = [
    ...(activeDepartments.data ?? []),
    ...form.departments.filter((code) => !(activeDepartments.data ?? []).some((item) => item.value === code)).map((code) => ({ value: code, label: `${(options.departments ?? []).find((item) => item.value === code)?.label ?? code} (Inactive)` })),
  ];

  // An edit starts from the saved head with its sub heads.
  useEffect(() => {
    const row = detail.data;
    if (!row) return;
    setForm({
      code: row.code ?? "",
      name: row.name ?? "",
      category: row.category ?? "",
      departments: row.departments ?? [],
      unit: row.unit ?? "",
      status: row.status ?? "ACTIVE",
      description: row.description ?? "",
      subHeads: (row.subHeads ?? []).map((sub) => ({ code: sub.code ?? "", name: sub.name ?? "", unit: sub.unit ?? "", status: sub.status ?? "ACTIVE" })),
    });
  }, [detail.data]);

  const locked = Boolean(editing?.locked);
  const waiting = editing?.pendingRequest ?? null;
  const set = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };
  const toggleDepartment = (value) => set("departments", form.departments.includes(value) ? form.departments.filter((item) => item !== value) : [...form.departments, value]);
  const setSub = (index, key, value) => {
    setForm((current) => ({ ...current, subHeads: current.subHeads.map((sub, at) => (at === index ? { ...sub, [key]: key === "code" ? value.toUpperCase() : value } : sub)) }));
    setErrors((current) => ({ ...current, subHeads: undefined }));
  };

  const validate = () => {
    const found = {};
    if (!form.code.trim()) found.code = "Head Code is required";
    else if (!CODE.test(form.code.trim())) found.code = CODE_MESSAGE;
    if (!form.name.trim()) found.name = "Head Name is required";
    if (!form.category) found.category = "Category is required";
    if (form.departments.length === 0) found.departments = "Select at least one department.";
    const subProblem = form.subHeads.findIndex((sub) => !sub.code.trim() || !sub.name.trim() || !CODE.test(sub.code.trim()));
    if (subProblem >= 0) found.subHeads = `Sub head row ${subProblem + 1}: a Code (${CODE_MESSAGE.toLowerCase()}) and a Name are needed.`;
    setErrors(found);
    return Object.keys(found).length === 0;
  };

  const save = async (event) => {
    event.preventDefault();
    if (!validate()) return;
    const description = form.description.trim();
    const body = {
      code: form.code.trim(),
      name: form.name.trim(),
      category: form.category,
      departments: form.departments,
      unit: form.unit || null,
      status: form.status,
      description: description === "" ? null : description,
      subHeads: form.subHeads.map((sub) => ({ code: sub.code.trim(), name: sub.name.trim(), unit: sub.unit || null, status: sub.status })),
    };
    setSaving(true);
    try {
      const result = editing ? await api.put(`${PATH}/${editing.id}`, body) : await api.post(PATH, body);
      notifySaved(result, editing ? "Budget head updated successfully!" : "Budget head saved successfully!");
      onSaved(!editing, result);
    } catch (error) {
      placeErrors(error, Object.keys(EMPTY_FORM), setErrors);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className='fixed inset-0 z-[9999] flex items-start justify-center overflow-y-auto bg-black/40 px-4 py-6' onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <form onSubmit={save} role='dialog' aria-modal='true' className='w-full max-w-3xl overflow-hidden rounded-xl bg-white shadow-2xl'>
        <div className='flex items-center justify-between bg-emerald-800 px-5 py-3.5 text-white'>
          <h2 className='flex items-center gap-2 text-lg font-bold'>
            <Wallet className='h-5 w-5' />
            {editing ? "Edit Budget Head" : "Add New Budget Head"}
          </h2>
          <button type='button' onClick={onClose} aria-label='Close' title='Close' className='flex h-8 w-8 cursor-pointer items-center justify-center rounded-md hover:bg-white/15'>
            <X className='h-5 w-5' />
          </button>
        </div>

        <div className='max-h-[75vh] overflow-y-auto p-5'>
          {detail.error ? (
            <ErrorState message={detail.error.message} onRetry={detail.reload} />
          ) : !loaded ? (
            <p className='py-10 text-center text-sm text-slate-500'>Loading...</p>
          ) : (
            <>
              {waiting && (
                <p role='status' className='mb-4 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-700'>
                  Waiting for approval ({waiting.requestNo}). This budget head cannot be saved until the request is decided.
                </p>
              )}
              {locked && (
                <p className='mb-4 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600'>
                  {editing.code} is used by {editing.usageCount ?? 0} budget record(s): its Code and Category cannot change, and used sub heads must stay (make them Inactive instead).
                </p>
              )}

              <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
                <div>
                  <label className={labelClass}>
                    Head Code <span className='text-red-500'>*</span>
                  </label>
                  <input type='text' maxLength={40} readOnly={locked} placeholder='e.g. FERTILIZER' value={form.code} onChange={(event) => set("code", event.target.value.toUpperCase())} className={boxClass(errors.code, locked)} />
                  <FieldError message={errors.code} />
                </div>
                <div>
                  <label className={labelClass}>
                    Head Name <span className='text-red-500'>*</span>
                  </label>
                  <input type='text' maxLength={120} placeholder='e.g. Fertilizer' value={form.name} onChange={(event) => set("name", event.target.value)} className={boxClass(errors.name)} />
                  <FieldError message={errors.name} />
                </div>
                <div className='sm:col-span-2'>
                  <label className={labelClass}>
                    Category <span className='text-red-500'>*</span>
                  </label>
                  <Select value={form.category} disabled={locked} onChange={(event) => set("category", event.target.value)} className={`${boxClass(errors.category, locked)} ${locked ? "" : "cursor-pointer"}`}>
                    <option value=''>Select Category</option>
                    {optionList(options.categories)}
                  </Select>
                  <FieldError message={errors.category} />
                </div>
                <div className='sm:col-span-2'>
                  <label className={labelClass}>
                    Departments <span className='text-red-500'>*</span>
                  </label>
                  <div className={`grid grid-cols-1 gap-2 rounded-md border p-3 sm:grid-cols-2 lg:grid-cols-3 ${errors.departments ? "border-red-500" : "border-slate-300"}`}>
                    {activeDepartments.loading && !activeDepartments.data && <p className='text-sm text-slate-500'>Loading...</p>}
                    {departmentChoices.map((option) => (
                      <label key={option.value} className='flex cursor-pointer items-center gap-2 text-sm text-slate-700'>
                        <input type='checkbox' checked={form.departments.includes(option.value)} onChange={() => toggleDepartment(option.value)} className='h-4 w-4 cursor-pointer accent-emerald-700' />
                        <span className='truncate'>{option.label}</span>
                      </label>
                    ))}
                  </div>
                  <FieldError message={errors.departments} />
                </div>
                <div>
                  <label className={labelClass}>Default Unit</label>
                  <Select value={form.unit} onChange={(event) => set("unit", event.target.value)} className={`${boxClass(errors.unit)} cursor-pointer`}>
                    <option value=''>No unit</option>
                    {optionList(options.units)}
                  </Select>
                  <FieldError message={errors.unit} />
                </div>
                <div>
                  <label className={labelClass}>
                    Status <span className='text-red-500'>*</span>
                  </label>
                  <Select value={form.status} onChange={(event) => set("status", event.target.value)} className={`${boxClass(errors.status)} cursor-pointer`}>
                    {optionList(options.statuses)}
                  </Select>
                  <FieldError message={errors.status} />
                </div>
                <div className='sm:col-span-2'>
                  <label className={labelClass}>Description</label>
                  <textarea
                    rows={2}
                    maxLength={500}
                    placeholder='Optional'
                    value={form.description}
                    onChange={(event) => set("description", event.target.value)}
                    className={`w-full rounded-md border bg-white px-3 py-2 text-sm outline-none focus:border-emerald-600 ${errors.description ? "border-red-500" : "border-slate-300"}`}
                  />
                  <FieldError message={errors.description} />
                </div>
              </div>

              {/* SUB HEADS */}
              <div className='mt-5'>
                <div className='mb-2 flex items-center justify-between gap-2'>
                  <h3 className='text-sm font-bold text-slate-800'>Sub Heads</h3>
                  <button
                    type='button'
                    onClick={() => setForm((current) => ({ ...current, subHeads: [...current.subHeads, { ...EMPTY_SUB }] }))}
                    className='flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-emerald-600 px-3 text-sm font-semibold text-emerald-700 hover:bg-emerald-50'
                  >
                    <Plus className='h-4 w-4' />
                    Add Sub Head
                  </button>
                </div>
                <div className='overflow-x-auto rounded-md border border-slate-200'>
                  <table className='w-full min-w-[620px] text-sm [&_td]:text-left! [&_th]:text-left!'>
                    <thead>
                      <tr className='bg-slate-50 text-slate-800'>
                        <th className='w-10 px-3 py-2 font-bold'>#</th>
                        <th className='px-3 py-2 font-bold'>Code</th>
                        <th className='px-3 py-2 font-bold'>Name</th>
                        <th className='w-32 px-3 py-2 font-bold'>Unit</th>
                        <th className='w-32 px-3 py-2 font-bold'>Status</th>
                        <th className='w-12 px-3 py-2' />
                      </tr>
                    </thead>
                    <tbody className='divide-y divide-slate-100'>
                      {form.subHeads.length === 0 ? (
                        <tr>
                          <td colSpan={6} className='px-3 py-5 text-center! text-sm text-slate-500'>
                            No sub heads. Use Add Sub Head to add one.
                          </td>
                        </tr>
                      ) : (
                        form.subHeads.map((sub, index) => (
                          <tr key={index}>
                            <td className='px-3 py-2 text-slate-600'>{index + 1}</td>
                            <td className='px-3 py-2'>
                              <input type='text' maxLength={60} placeholder='e.g. FERTILIZER_UREA' value={sub.code} onChange={(event) => setSub(index, "code", event.target.value)} className='h-9 w-full rounded-md border border-slate-300 px-2 text-sm outline-none focus:border-emerald-600' />
                            </td>
                            <td className='px-3 py-2'>
                              <input type='text' maxLength={120} placeholder='e.g. Urea' value={sub.name} onChange={(event) => setSub(index, "name", event.target.value)} className='h-9 w-full rounded-md border border-slate-300 px-2 text-sm outline-none focus:border-emerald-600' />
                            </td>
                            <td className='px-3 py-2'>
                              <Select value={sub.unit} onChange={(event) => setSub(index, "unit", event.target.value)} className='h-9 w-full cursor-pointer rounded-md border border-slate-300 px-2 text-sm'>
                                <option value=''>-</option>
                                {optionList(options.units)}
                              </Select>
                            </td>
                            <td className='px-3 py-2'>
                              <Select value={sub.status} onChange={(event) => setSub(index, "status", event.target.value)} className='h-9 w-full cursor-pointer rounded-md border border-slate-300 px-2 text-sm'>
                                {optionList(options.statuses)}
                              </Select>
                            </td>
                            <td className='px-3 py-2'>
                              <button
                                type='button'
                                title='Remove'
                                onClick={() => setForm((current) => ({ ...current, subHeads: current.subHeads.filter((_, at) => at !== index) }))}
                                className='flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-red-500 hover:bg-red-50'
                              >
                                <Trash2 className='h-4 w-4' />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <FieldError message={errors.subHeads} />
              </div>
            </>
          )}
        </div>

        <div className='flex flex-col-reverse gap-2 border-t border-slate-200 px-5 py-4 sm:flex-row sm:justify-end'>
          <button type='button' onClick={onClose} className='flex h-11 cursor-pointer items-center justify-center rounded-md border border-slate-300 px-7 text-sm font-semibold text-slate-700 hover:bg-slate-50'>
            Cancel
          </button>
          <button
            type='submit'
            disabled={saving || !loaded || Boolean(waiting)}
            className='flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md bg-emerald-800 px-7 text-sm font-semibold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-60'
          >
            <Save className='h-4 w-4' />
            {saving ? "Saving..." : editing ? "Update Budget Head" : "Save Budget Head"}
          </button>
        </div>
      </form>
    </div>
  );
};

// =========================================================
// PAGE
// =========================================================

const BudgetHead = () => {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null); // the head in the popup; none = a new one
  const [viewing, setViewing] = useState(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [department, setDepartment] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);

  const searchText = useDebounced(search.trim());

  // =========================================================
  // DATA
  // =========================================================

  const options = useApi(() => api.get(`${PATH}/filter-options`), []);
  const params = { search: searchText, category, department, status };
  const deps = [searchText, category, department, status];
  const summary = useApi(() => api.get(`${PATH}/summary`, params), deps);
  // No search and no filter: the whole list on one page (up to 100), so a row can be dragged anywhere.
  const plainList = !search.trim() && !searchText && !category && !department && !status;
  const perPage = plainList ? ALL_ROWS : PER_PAGE;
  const atPage = plainList ? 1 : page;
  const list = useApi(() => api.get(PATH, { ...params, page: atPage, perPage }), [...deps, atPage, perPage]);
  const rows = list.data?.data ?? [];
  const total = list.data?.meta?.total ?? 0;
  const totalPages = Math.max(list.data?.meta?.totalPages ?? 1, 1);
  const from = rows.length > 0 ? (atPage - 1) * perPage + 1 : 0;
  const to = (atPage - 1) * perPage + rows.length;
  const opts = options.data ?? {};

  // RP1-304 drag and drop order: only on the whole list in its saved order (no search, no filter).
  const order = usePendingOrder("budgetHead", "Budget Head", [list.data]);
  const drag = useRowDrag(rows, {
    enabled: plainList && rows.length > 1 && !list.loading && !order.pending,
    onDrop: async (ids) => {
      try {
        const result = await saveListOrder(api, PATH, ids, (atPage - 1) * perPage);
        notifySaved(result, "Budget head order saved.");
        list.reload();
        order.reload();
      } catch (error) {
        toast.error(error.message);
        list.reload();
        throw error;
      }
    },
  });
  const dragHint = order.pending ? `Waiting for approval (${order.pending.requestNo})` : plainList ? "Drag to change the order" : "Clear the search and filters to change the order";

  // The cards follow the list: a change approved elsewhere shows in both.
  useEffect(() => {
    if (list.data) summary.reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.data]);

  // A page that no longer exists (after a delete or a filter) steps back.
  useEffect(() => {
    if (!list.loading && list.data && rows.length === 0 && atPage > 1) setPage(atPage - 1);
  }, [list.loading, list.data, rows.length, atPage]);

  const filter = (setter) => (event) => {
    setter(event.target.value);
    setPage(1);
  };

  const openNew = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (row) => {
    setViewing(null);
    setEditing(row);
    setFormOpen(true);
  };
  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
  };

  // =========================================================
  // EXPORT / DELETE
  // =========================================================

  // The export needs the token, so it is fetched and saved as a file here.
  const exportList = async () => {
    setExporting(true);
    try {
      const blob = await api.download(`${PATH}/export`, { ...params, format: "xlsx" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `budget-heads-${new Date().toISOString().slice(0, 10)}.xlsx`;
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
      notifySaved(result, "Budget head deleted successfully!");
      setDeleting(null);
      list.reload();
    } catch (error) {
      // e.g. "FERTILIZER is used by 4 budget records: make it Inactive instead."
      toast.error(error.message);
      setDeleting(null);
    } finally {
      setBusy(false);
    }
  };

  const pageButton = "flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";
  const iconButton = "cursor-pointer rounded-md border p-2 disabled:cursor-not-allowed disabled:opacity-40";
  const filterClass = "h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm";
  const stats = summary.data;
  const cards = [
    { key: "totalHeads", label: "Total Heads", icon: Layers, tint: "from-blue-50 to-white border-blue-100", badge: "bg-blue-100 text-blue-600" },
    { key: "opexHeads", label: "OPEX Heads", icon: Wallet, tint: "from-sky-50 to-white border-sky-100", badge: "bg-sky-100 text-sky-600" },
    { key: "capexHeads", label: "CAPEX Heads", icon: TrendingUp, tint: "from-violet-50 to-white border-violet-100", badge: "bg-violet-100 text-violet-600" },
    { key: "activeHeads", label: "Active", icon: CheckCircle2, tint: "from-emerald-50 to-white border-emerald-100", badge: "bg-emerald-100 text-emerald-600" },
  ];
  const viewRow = viewing ? (rows.find((item) => item.id === viewing.id) ?? viewing) : null;
  const viewDetail = useApi(() => (viewing ? api.get(`${PATH}/${viewing.id}`) : Promise.resolve(null)), [viewing?.id]);

  return (
    <div className='w-full space-y-4'>
      <MasterDataTabs />

      {/* =====================================================
          SUMMARY CARDS
      ====================================================== */}

      <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4'>
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.key} className={`flex items-center gap-4 rounded-xl border bg-gradient-to-r p-5 shadow-sm ${card.tint}`}>
              <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full ${card.badge}`}>
                <Icon className='h-7 w-7' />
              </div>
              <div className='min-w-0'>
                <p className='text-sm font-semibold text-slate-700'>{card.label}</p>
                <p className='truncate text-3xl font-bold text-slate-900'>{stats ? (stats[card.key] ?? 0) : <span className='inline-block h-8 w-12 animate-pulse rounded bg-slate-200 align-middle' />}</p>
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
              onChange={filter(setSearch)}
              placeholder='Search by Code, Name or Sub Head...'
              className='h-11 w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 text-sm outline-none focus:border-emerald-600'
            />
          </div>
          <div className='flex flex-col gap-3 sm:flex-row'>
            <button
              type='button'
              onClick={exportList}
              disabled={exporting}
              className='flex h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md border border-emerald-600 bg-white px-5 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60'
            >
              <FileSpreadsheet className='h-4 w-4' />
              {exporting ? "Exporting..." : "Export"}
            </button>
            <button type='button' onClick={openNew} className='flex h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md bg-emerald-800 px-5 text-sm font-semibold text-white hover:bg-emerald-900'>
              <Plus className='h-4 w-4' />
              Add New Budget Head
            </button>
          </div>
        </div>

        <div className='mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3'>
          <Select value={category} onChange={filter(setCategory)} className={filterClass}>
            <option value=''>All Categories</option>
            {optionList(opts.categories)}
          </Select>
          <Select value={department} onChange={filter(setDepartment)} className={filterClass}>
            <option value=''>All Departments</option>
            {optionList(opts.departments)}
          </Select>
          <Select value={status} onChange={filter(setStatus)} className={filterClass}>
            <option value=''>All Status</option>
            {optionList(opts.statuses)}
          </Select>
        </div>

        <p className={`mt-3 flex items-center gap-1.5 text-xs ${order.pending ? "rounded-md bg-amber-50 px-3 py-2 font-semibold text-amber-700" : "text-slate-500"}`}>
          <GripVertical className='h-3.5 w-3.5' />
          {order.pending
            ? `A new order is waiting for approval (${order.pending.requestNo}). Dragging is off until it is approved or rejected in Approvals.`
            : plainList
              ? "Drag a row by its handle to move it anywhere in the list."
              : "Clear the search and filters to change the order."}
        </p>

        <div className='mt-2 overflow-x-auto'>
          <table className='w-full min-w-max text-left text-sm'>
            <thead>
              <tr className='border-b border-slate-300 bg-slate-50 text-slate-800'>
                {COLUMNS.map((column) => (
                  <th key={column} className={`whitespace-nowrap px-3 py-3 font-bold ${CENTERED.includes(column) ? "text-center" : "text-left!"}`}>
                    {column}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody ref={drag.bodyRef} className={drag.dragId ? "select-none" : ""}>
              {list.loading && !list.data ? (
                <TableSkeleton rows={6} columns={COLUMNS.length} />
              ) : list.error ? (
                <tr>
                  <td colSpan={COLUMNS.length} className='p-4'>
                    <ErrorState message={list.error.message} onRetry={list.reload} />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <EmptyRow columns={COLUMNS.length} message='No budget heads found' />
              ) : (
                drag.rows.map((row, index) => {
                  const pending = Boolean(row.pendingRequest);
                  const departments = row.departmentLabels ?? [];
                  return (
                    <tr key={row.id} {...drag.rowProps(row)} className={`border-b border-slate-300 ${drag.rowClass(row, "hover:bg-slate-50/60")}`}>
                      <td className='whitespace-nowrap px-3 py-3 text-left!'>
                        <div className='flex items-center gap-1.5'>
                          <button
                            type='button'
                            title={dragHint}
                            aria-label={dragHint}
                            {...drag.handleProps(row)}
                            className={`-ml-1 rounded p-1 text-slate-400 ${drag.dragId === row.id ? "cursor-grabbing text-emerald-700" : "cursor-grab hover:bg-slate-100 hover:text-slate-600"} disabled:cursor-not-allowed disabled:opacity-40`}
                          >
                            <GripVertical className='h-4 w-4' />
                          </button>
                          {(atPage - 1) * perPage + index + 1}
                        </div>
                      </td>
                      <td className='whitespace-nowrap px-3 py-3 text-left! font-semibold text-slate-700'>{row.code}</td>
                      <td className='whitespace-nowrap px-3 py-3 text-left! font-semibold text-slate-900'>{row.name}</td>
                      <td className='whitespace-nowrap px-3 py-3 text-center'>
                        <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${categoryPill(row.category)}`}>{row.category}</span>
                      </td>
                      <td className='max-w-[260px] px-3 py-3 text-left! text-slate-600' title={departments.join(", ")}>
                        <span className='block truncate'>{departments.length === (opts.departments ?? []).length && departments.length > 0 ? "All departments" : departments.join(", ") || "-"}</span>
                      </td>
                      <td className='whitespace-nowrap px-3 py-3 text-center text-slate-600'>{row.unitLabel ?? "-"}</td>
                      <td className='px-3 py-3 text-center'>{row.subHeadCount ?? 0}</td>
                      <td className='whitespace-nowrap px-3 py-3 text-center'>
                        <PendingBadge row={row} />
                        <span className={`inline-block rounded px-3 py-1 text-xs font-semibold ${row.status === "ACTIVE" ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{row.statusLabel}</span>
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
                            title={pending ? waitingTitle(row, "Delete") : row.canDelete ? "Delete" : `Used by ${row.usageCount ?? 0} budget record(s): make it Inactive instead`}
                            disabled={pending || !row.canDelete}
                            onClick={() => setDeleting(row)}
                            className={`${iconButton} border-red-200 text-red-500 hover:bg-red-50`}
                          >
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
            <button type='button' aria-label='First page' disabled={atPage <= 1} onClick={() => setPage(1)} className={pageButton}>
              <ChevronsLeft className='h-4 w-4' />
            </button>
            <button type='button' aria-label='Previous page' disabled={atPage <= 1} onClick={() => setPage((current) => current - 1)} className={pageButton}>
              <ChevronLeft className='h-4 w-4' />
            </button>
            <span className='flex h-9 min-w-9 items-center justify-center rounded-md bg-emerald-800 px-3 text-sm font-semibold text-white'>{atPage}</span>
            <button type='button' aria-label='Next page' disabled={atPage >= totalPages} onClick={() => setPage((current) => current + 1)} className={pageButton}>
              <ChevronRight className='h-4 w-4' />
            </button>
            <button type='button' aria-label='Last page' disabled={atPage >= totalPages} onClick={() => setPage(totalPages)} className={pageButton}>
              <ChevronsRight className='h-4 w-4' />
            </button>
          </div>
        </div>
      </div>

      {formOpen && (
        <HeadForm
          editing={editing}
          options={opts}
          onClose={closeForm}
          onSaved={(created) => {
            closeForm();
            if (created) setPage(1);
            list.reload();
          }}
        />
      )}

      {/* =====================================================
          VIEW POPUP
      ====================================================== */}

      {viewRow && (
        <ViewModal
          title='Budget Head Details'
          icon={Wallet}
          size='max-w-3xl'
          onClose={() => setViewing(null)}
          onEdit={() => openEdit(viewRow)}
          editDisabled={Boolean(viewRow.pendingRequest)}
          editTitle={waitingTitle(viewRow, "Edit")}
        >
          <div className='mb-4 flex flex-wrap items-center gap-2'>
            <h3 className='text-base font-bold text-gray-900'>{viewRow.name}</h3>
            <span className='rounded bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-600'>{viewRow.code}</span>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${categoryPill(viewRow.category)}`}>{viewRow.categoryLabel}</span>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${viewRow.status === "ACTIVE" ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{viewRow.statusLabel}</span>
            {viewRow.pendingRequest && <span className='rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700'>Pending approval · {viewRow.pendingRequest.requestNo}</span>}
          </div>

          <ViewStats
            items={[
              ["Category", viewRow.categoryLabel ?? "-"],
              ["Default Unit", viewRow.unitLabel ?? "-"],
              ["Sub Heads", viewRow.subHeadCount ?? 0],
              ["Budget Records", viewRow.usageCount ?? 0],
            ]}
          />

          <ViewSection title='Departments'>
            <div className='flex flex-wrap gap-2'>
              {(viewRow.departmentLabels ?? []).map((label) => (
                <span key={label} className='rounded bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700'>
                  {label}
                </span>
              ))}
            </div>
          </ViewSection>

          <ViewSection title={`Sub Heads (${viewRow.subHeadCount ?? 0})`}>
            {viewDetail.loading && !viewDetail.data ? (
              <p className='text-sm text-slate-500'>Loading...</p>
            ) : (viewDetail.data?.subHeads ?? []).length === 0 ? (
              <p className='text-sm text-slate-500'>No sub heads.</p>
            ) : (
              <div className='overflow-x-auto'>
                <table className='w-full min-w-max text-sm [&_td]:text-left! [&_th]:text-left!'>
                  <thead>
                    <tr className='bg-slate-50 text-slate-800'>
                      <th className='px-3 py-2 font-bold'>#</th>
                      <th className='px-3 py-2 font-bold'>Code</th>
                      <th className='px-3 py-2 font-bold'>Name</th>
                      <th className='px-3 py-2 font-bold'>Unit</th>
                      <th className='px-3 py-2 font-bold'>Status</th>
                    </tr>
                  </thead>
                  <tbody className='divide-y divide-slate-100'>
                    {viewDetail.data.subHeads.map((sub, index) => (
                      <tr key={sub.id ?? index}>
                        <td className='px-3 py-2'>{index + 1}</td>
                        <td className='px-3 py-2 font-semibold text-slate-700'>{sub.code}</td>
                        <td className='px-3 py-2'>{sub.name}</td>
                        <td className='px-3 py-2'>{(opts.units ?? []).find((unit) => unit.value === sub.unit)?.label ?? "-"}</td>
                        <td className='px-3 py-2'>{(opts.statuses ?? []).find((item) => item.value === sub.status)?.label ?? sub.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </ViewSection>

          <ViewSection title='Description'>
            <p className='text-sm text-gray-700'>{viewRow.description || "-"}</p>
            {viewRow.locked && <p className='mt-3 text-xs text-slate-500'>Used by budget records: the Code and Category are locked.</p>}
          </ViewSection>


          <p className='mt-5 text-xs text-gray-500'>
            Created by {viewRow.createdByName ?? "-"} on {dmyStamp(viewRow.createdAt)}
            {viewRow.updatedAt && ` · Last updated by ${viewRow.updatedByName ?? "-"} on ${dmyStamp(viewRow.updatedAt)}`}
          </p>
        </ViewModal>
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        title={`Delete ${deleting?.code ?? "budget head"}?`}
        message='Its sub heads go with it. With approval on, the deletion is sent for approval first.'
        loading={busy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
};

export default BudgetHead;
