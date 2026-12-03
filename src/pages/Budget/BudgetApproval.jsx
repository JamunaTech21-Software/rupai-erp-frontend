import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  ArrowLeftRight,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  Eye,
  FileClock,
  FileText,
  GitBranch,
  Info,
  Layers,
  List,
  MessageSquare,
  Paperclip,
  PieChart as PieIcon,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import Select from "../../components/common/Select";
import ErrorState from "../../components/common/ErrorState";
import TableSkeleton from "../../components/common/TableSkeleton";
import WorkflowSteps from "../../components/budget/WorkflowSteps";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { useFinancialYears } from "../../lib/useFinancialYears";
import { taka, takaDigits } from "../../lib/money";
import budgetApprovalData from "../../data/Budget/budgetApprovalData";

const boxClass = "h-10 w-full cursor-pointer rounded-md border border-slate-300 bg-white px-3 text-sm outline-none focus:border-emerald-600";
const pageButton = "flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";

const day = (value) => {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};
const fileSize = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round((bytes ?? 0) / 1024))} KB`);
const TYPE_ICON = { BUDGET: Layers, REVISION: RefreshCw, TRANSFER: ArrowLeftRight, ALLOCATION: FileClock };

// A flex column: the body fills the card, so a stretched card can spread its content over the whole height.
const Panel = ({ icon: Icon, title, action, children, className = "", bodyClass = "" }) => (
  <section className={`flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>
    <div className='flex items-center justify-between gap-2 rounded-t-xl bg-emerald-50/70 px-4 py-2.5'>
      <h3 className='flex items-center gap-2 text-base font-bold text-slate-900'>
        <Icon className='h-5 w-5 text-emerald-700' />
        {title}
      </h3>
      {action}
    </div>
    <div className={`flex-1 p-4 ${bodyClass}`}>{children}</div>
  </section>
);

// A collapsible part of the Request Details column (Revision Details, Justification).
const Fold = ({ icon: Icon, title, open, onToggle, children }) => (
  <section className='rounded-xl border border-slate-200 bg-white shadow-sm'>
    <button type='button' onClick={onToggle} className='flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl bg-emerald-50/70 px-4 py-2.5 text-left'>
      <span className='flex items-center gap-2 text-base font-bold text-slate-900'>
        <Icon className='h-5 w-5 text-emerald-700' />
        {title}
      </span>
      <ChevronDown className={`h-5 w-5 text-slate-600 transition-transform ${open ? "rotate-180" : ""}`} />
    </button>
    {open && <div className='p-4'>{children}</div>}
  </section>
);

const TypePill = ({ type, label }) => {
  const Icon = TYPE_ICON[type] ?? Layers;
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ${budgetApprovalData.typePill[type] ?? "bg-slate-100 text-slate-600"}`}>
      <Icon className='h-3.5 w-3.5' />
      {label}
    </span>
  );
};

const BudgetApproval = () => {
  const [tab, setTab] = useState("PENDING");
  const [draft, setDraft] = useState({ type: "", estate: "", department: "", financialYear: "", search: "" });
  const [applied, setApplied] = useState(draft);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null); // { docType, id } in Request Details
  const [ticked, setTicked] = useState([]); // rows ticked for bulk approve
  const [open, setOpen] = useState({ lines: false, justification: true });
  const [dialog, setDialog] = useState(null); // { action, bulk }
  const [viewOpen, setViewOpen] = useState(false); // the eye icon's popup: the details of one request
  const [dialogRow, setDialogRow] = useState(null); // the row whose Approve / Reject button opened the dialog
  const [text, setText] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const detailRef = useRef(null);

  // =========================================================
  // DATA
  // =========================================================

  const options = useApi(() => api.get("/budget-approvals/filter-options"), []);
  // RP1-292 the estate's own years; the year follows the estate.
  const years = useFinancialYears(draft.estate, { year: draft.financialYear, setYear: (value) => setDraft((current) => ({ ...current, financialYear: value })), mode: "filter" });
  const estates = useApi(() => api.get("/options/estates"), []);
  const list = useApi(
    () => api.get("/budget-approvals", { tab, ...Object.fromEntries(Object.entries(applied).filter(([, value]) => value)), page, perPage: budgetApprovalData.perPage }),
    [tab, applied, page, reloadKey],
  );
  const detail = useApi(() => (selected ? api.get(`/budget-approvals/${selected.docType}/${selected.id}`) : Promise.resolve(null)), [selected?.docType, selected?.id, reloadKey]);

  const data = list.data;
  const rows = data?.data ?? [];
  const totalPages = Math.max(data?.meta?.totalPages ?? 1, 1);
  const request = detail.data;

  // The financial year starts on the current year (Master Data → Financial Year).
  useEffect(() => {
    const fy = years.data?.defaultFinancialYear;
    if (!fy) return;
    setDraft((current) => (current.financialYear ? current : { ...current, financialYear: fy }));
    setApplied((current) => (current.financialYear ? current : { ...current, financialYear: fy }));
  }, [years.data]);

  // Request Details shows the first row until another one is picked; a row that left the list is dropped.
  useEffect(() => {
    if (list.loading || !data) return;
    if (!rows.length) return setSelected(null);
    if (!selected || !rows.some((row) => row.id === selected.id)) setSelected({ docType: rows[0].docType, id: rows[0].id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, list.loading]);

  useEffect(() => {
    if (!list.loading && data && rows.length === 0 && page > 1) setPage(page - 1);
  }, [list.loading, data, rows.length, page]);

  const apply = () => {
    setApplied({ ...draft, search: draft.search.trim() });
    setPage(1);
    setTicked([]);
  };

  const changeTab = (value) => {
    setTab(value);
    setPage(1);
    setTicked([]);
  };

  const view = (row) => {
    setSelected({ docType: row.docType, id: row.id });
    // Below 2xl the details are under the table.
    if (window.innerWidth < 1536) setTimeout(() => detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  // =========================================================
  // ACTIONS
  // =========================================================

  const tickable = rows.filter((row) => row.canAct);
  const allTicked = tickable.length > 0 && tickable.every((row) => ticked.some((item) => item.id === row.id));
  const toggleTick = (row) => setTicked((current) => (current.some((item) => item.id === row.id) ? current.filter((item) => item.id !== row.id) : [...current, { docType: row.docType, id: row.id }]));
  const toggleAll = () => setTicked(allTicked ? [] : tickable.map((row) => ({ docType: row.docType, id: row.id })));

  // Approve / Reject straight from a row's Status cell: the row becomes the selected request first.
  const rowAct = (row, action) => {
    setSelected({ docType: row.docType, id: row.id });
    setDialogRow(row);
    openDialog(action);
  };

  const openDialog = (action, bulk = false) => {
    setDialog({ action, bulk });
    setText("");
    setFieldError("");
  };

  const refresh = () => setReloadKey((key) => key + 1);

  // Which workflow level an approval cleared (from the answer's log) and what comes next, e.g.
  // "BUD-2026-0001: Department Head Review approved (step 2 of 5). Next: Finance Approval."
  const approvedMessage = (workflow, fallbackCode) => {
    const code = workflow?.code ?? fallbackCode ?? "Request";
    const steps = workflow?.steps ?? [];
    const last = [...(workflow?.log ?? [])].reverse().find((item) => item.action === "APPROVED");
    const position = steps.findIndex((step) => step.key === last?.levelKey) + 1;
    const level = last?.levelName ?? steps[position - 1]?.name ?? "This level";
    const stepText = position > 0 && steps.length ? ` (step ${position} of ${steps.length})` : "";
    if (workflow?.status === "APPROVED") return `${code}: ${level} approved${stepText}. All levels are done: the request is fully approved.`;
    return `${code}: ${level} approved${stepText}.${workflow?.currentLevel?.name ? ` Next: ${workflow.currentLevel.name}.` : ""}`;
  };

  const act = async () => {
    const spec = budgetApprovalData.actions[dialog.action];
    if (spec.required && !text.trim()) return setFieldError(`${spec.field === "reason" ? "Reason" : "Comment"} is required`);
    setBusy(true);
    try {
      if (dialog.bulk) {
        const result = await api.post("/budget-approvals/bulk-approve", { items: ticked, ...(text.trim() ? { comment: text.trim() } : {}) });
        // One line per approved request: fully approved, or the level it waits on next.
        const done = (result.results ?? []).filter((value) => value.ok);
        if (done.length)
          toast.success(
            [`${done.length} request(s) approved:`, ...done.slice(0, 6).map((item) => `${item.code}: ${item.status === "APPROVED" ? "fully approved" : `next ${item.currentLevel?.name ?? "level"}`}`), ...(done.length > 6 ? [`…and ${done.length - 6} more`] : [])].join("\n"),
            { duration: 6000, style: { whiteSpace: "pre-line" } },
          );
        for (const item of (result.results ?? []).filter((value) => !value.ok)) toast.error(`${item.code ?? "A request"}: ${item.error}`);
        setTicked([]);
      } else {
        const workflow = await api.post(`/budget-workflow/${selected.docType}/${selected.id}/${dialog.action}`, text.trim() ? { [spec.field]: text.trim() } : {});
        if (dialog.action === "approve") toast.success(approvedMessage(workflow, dialogRow?.code ?? selected.code), { duration: 6000 });
        else toast.success(spec.success);
        setTicked((current) => current.filter((item) => item.id !== selected.id));
      }
      setDialog(null);
      setViewOpen(false);
      refresh();
    } catch (error) {
      const message = error?.fields?.[spec.field] ?? error?.fields?.items;
      if (message) setFieldError(message);
      else {
        toast.error(error?.message ?? "Something went wrong");
        // Someone acted first (409): show the current state.
        if (error?.status === 409) {
          setDialog(null);
          refresh();
        }
      }
    } finally {
      setBusy(false);
    }
  };

  // =========================================================
  // RENDER
  // =========================================================

  if (list.error && !data) return <ErrorState message={list.error.message} onRetry={list.reload} />;

  const cards = data?.cards ?? {};
  const counts = data?.counts ?? {};
  const fyLabel = data?.financialYearLabel ?? "";
  const cardList = [
    { label: "Pending Approval", value: cards.pendingApproval, icon: FileClock, tone: "border-orange-200 bg-orange-50 text-orange-600" },
    { label: "Approved", note: "(This FY)", value: cards.approvedThisFy, icon: CheckCircle2, tone: "border-emerald-200 bg-emerald-50 text-emerald-600" },
    { label: "Rejected", note: "(This FY)", value: cards.rejectedThisFy, icon: XCircle, tone: "border-red-200 bg-red-50 text-red-600" },
    { label: "Total Requests", value: cards.totalRequests, icon: Layers, tone: "border-blue-200 bg-blue-50 text-blue-600" },
  ];
  const tabIcon = { PENDING: FileClock, APPROVED: CheckCircle2, REJECTED: XCircle, ALL: List };
  const summary = data?.summaryByType ?? [];
  const summaryTotal = summary.reduce((sum, item) => sum + item.count, 0);
  const optionList = (items) =>
    (items ?? []).map((item) => (
      <option key={String(item.value)} value={String(item.value)}>
        {item.label}
      </option>
    ));

  const detailRows = request
    ? [
        ["Request Type", <TypePill key='type' type={request.requestType} label={request.requestTypeLabel} />],
        ["Request Code", request.requestCode],
        [request.requestType === "REVISION" ? "Revision Title" : request.requestType === "TRANSFER" ? "Transfer Title" : "Title", request.title],
        ["Estate", request.estateName],
        ["Financial Year", request.financialYearLabel],
        ["Department", request.departmentLabel ?? (request.departments?.length ? request.departments.join(", ") : null)],
        ["Budget Category", request.budgetCategoryLabel ?? request.budgetCategory],
        ["Annual Budget", request.annualBudgetCode ?? request.originalBudgetCode ?? request.budgetCode],
        ["Revision No.", request.revisionNo],
        ["Revision Type", request.revisionTypeLabel],
        ["Transfer Type", request.transferTypeLabel],
        ["Allocation Method", request.allocationMethod],
        request.revisionAmount !== undefined && ["Revision Amount", taka(request.revisionAmount)],
        request.revisedBudget !== undefined && [
          "Revised Budget",
          <span key='revised' className='flex flex-wrap items-center gap-2'>
            {taka(request.revisedBudget)}
            <span className={`rounded px-1.5 text-xs font-bold ${request.changePercent < 0 ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"}`}>
              ({request.changePercent > 0 ? "+" : ""}
              {request.changePercent}%)
            </span>
          </span>,
        ],
        request.amount !== undefined && ["Amount", taka(request.amount)],
        request.opex !== undefined && ["OPEX / CAPEX", `${taka(request.opex)} / ${taka(request.capex)}`],
        request.totalBudgetHeads !== undefined && ["Total Budget Heads", request.totalBudgetHeads],
        request.totalLines !== undefined && ["Total Lines", request.totalLines],
        request.annualBudget !== undefined && ["Annual Budget Amount", taka(request.annualBudget)],
        request.allocated !== undefined && ["Allocated", `${taka(request.allocated)} (${request.allocationStatus}%)`],
        ["Reference", request.reference],
        ["Request Date", request.requestDate ? day(request.requestDate) : null],
        ["Requested By", request.requestedByName],
        ["Status", <span key='status' className={`rounded px-2 py-0.5 text-xs font-semibold ${budgetApprovalData.statusBadge[request.status] ?? ""}`}>{request.statusLabel}</span>],
      ].filter((item) => item && item[1] !== null && item[1] !== undefined && item[1] !== "")
    : [];
  const lineTitle = request?.requestType === "TRANSFER" ? "Transfer Details" : "Revision Details";
  const canAct = Boolean(request?.canAct);

  return (
    <div className='w-full space-y-4 pb-24'>
      {/* =====================================================
          HEADER BANNER
      ====================================================== */}

      <div className='flex items-center gap-3 rounded-xl border border-blue-100 bg-gradient-to-r from-blue-50 via-white to-white p-4 shadow-sm'>
        <span className='flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600'>
          <ShieldCheck className='h-7 w-7' />
        </span>
        <div>
          <h2 className='text-xl font-bold text-blue-900'>{budgetApprovalData.title}</h2>
          <p className='text-sm text-slate-600'>{budgetApprovalData.subtitle}</p>
        </div>
      </div>

      <div className='grid grid-cols-1 gap-4 2xl:grid-cols-[1fr_26rem]'>
        {/* =====================================================
            LEFT: CARDS / TABS / FILTERS / TABLE / CHARTS
        ====================================================== */}

        {/* Both columns are flex columns whose last card fills the rest, so they end on one line (side by side from 2xl). */}
        <div className='flex min-w-0 flex-col gap-4'>
          <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4'>
            {cardList.map((card) => (
              <div key={card.label} className={`flex items-center gap-3 rounded-xl border p-4 shadow-sm ${card.tone}`}>
                <card.icon className='h-10 w-10 shrink-0' />
                <div className='min-w-0'>
                  <p className='text-sm font-semibold text-slate-800'>
                    {card.label} {card.note && <span className='text-xs font-normal text-slate-600'>{card.note}</span>}
                  </p>
                  <p className='text-2xl font-bold'>{card.value ?? (list.loading ? "…" : 0)}</p>
                </div>
              </div>
            ))}
          </div>

          <div className='flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm'>
            {(options.data?.tabs ?? []).map((item) => {
              const Icon = tabIcon[item.value] ?? List;
              const active = tab === item.value;
              return (
                <button
                  key={item.value}
                  type='button'
                  onClick={() => changeTab(item.value)}
                  className={`flex flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold ${active ? "bg-emerald-700 text-white" : "text-slate-700 hover:bg-slate-50"}`}
                >
                  <Icon className='h-4 w-4' />
                  {item.label} ({counts[budgetApprovalData.tabCount[item.value]] ?? 0})
                </button>
              );
            })}
          </div>

          <div className='grid grid-cols-1 items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_1.2fr_auto]'>
            <label className='text-xs font-semibold text-slate-700'>
              Request Type
              <Select value={draft.type} onChange={(event) => setDraft({ ...draft, type: event.target.value })} className={`${boxClass} mt-1`}>
                <option value=''>All Types</option>
                {optionList(options.data?.requestTypes)}
              </Select>
            </label>
            <label className='text-xs font-semibold text-slate-700'>
              Estate
              <Select value={draft.estate} onChange={(event) => setDraft({ ...draft, estate: event.target.value })} className={`${boxClass} mt-1`}>
                <option value=''>All Estates</option>
                {optionList(estates.data)}
              </Select>
            </label>
            <label className='text-xs font-semibold text-slate-700'>
              Department
              <Select value={draft.department} onChange={(event) => setDraft({ ...draft, department: event.target.value })} className={`${boxClass} mt-1`}>
                <option value=''>All Departments</option>
                {optionList(options.data?.departments)}
              </Select>
            </label>
            <label className='text-xs font-semibold text-slate-700'>
              Financial Year
              <Select value={draft.financialYear} onChange={(event) => setDraft({ ...draft, financialYear: event.target.value })} className={`${boxClass} mt-1`}>
                {optionList(years.data?.financialYears)}
              </Select>
            </label>
            <label className='text-xs font-semibold text-slate-700'>
              Search
              <span className='relative mt-1 block'>
                <Search className='pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400' />
                <input
                  type='text'
                  value={draft.search}
                  onChange={(event) => setDraft({ ...draft, search: event.target.value })}
                  onKeyDown={(event) => event.key === "Enter" && apply()}
                  placeholder='Code or title'
                  className='h-10 w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 text-sm font-normal outline-none focus:border-emerald-600'
                />
              </span>
            </label>
            <button type='button' onClick={apply} className='flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800'>
              <Search className='h-4 w-4' />
              Apply
            </button>
          </div>

          <section className='rounded-xl border border-slate-200 bg-white shadow-sm'>
            {ticked.length > 0 && (
              <div className='flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-emerald-50/60 px-4 py-2.5'>
                <p className='text-sm font-semibold text-slate-800'>{ticked.length} request(s) ticked</p>
                <div className='flex gap-2'>
                  <button type='button' onClick={() => setTicked([])} className='h-9 cursor-pointer rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50'>
                    Clear
                  </button>
                  <button type='button' onClick={() => openDialog("approve", true)} className='flex h-9 cursor-pointer items-center gap-1.5 rounded-md bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800'>
                    <Check className='h-4 w-4' />
                    Approve Selected
                  </button>
                </div>
              </div>
            )}
            <div className='overflow-x-auto'>
              <table className='w-full min-w-[1060px] text-left text-sm min-[1800px]:min-w-[1140px]'>
                <thead>
                  <tr className='bg-slate-50 text-xs font-bold text-slate-800'>
                    <th className='w-10 px-3 py-3'>
                      <input type='checkbox' aria-label='Tick all pending' checked={allTicked} disabled={!tickable.length} onChange={toggleAll} className='h-4 w-4 cursor-pointer accent-emerald-700' />
                    </th>
                    <th className='px-2 py-3'>#</th>
                    <th className='px-2 py-3'>Request Type</th>
                    <th className='px-2 py-3'>Request Code</th>
                    <th className='px-2 py-3'>Title / Particulars</th>
                    <th className='px-2 py-3'>Department</th>
                    <th className='min-w-32 whitespace-nowrap px-2 py-3 text-right'>Amount (৳)</th>
                    <th className='px-2 py-3'>Requested By</th>
                    <th className='px-2 py-3'>Request Date</th>
                    <th className='px-2 py-3'>Status</th>
                    <th className='w-10 px-2 py-3' />
                  </tr>
                </thead>
                {list.loading && !data ? (
                  <tbody>
                    <TableSkeleton rows={5} columns={11} />
                  </tbody>
                ) : (
                  <tbody className='divide-y divide-slate-100'>
                    {rows.length === 0 ? (
                      <tr>
                        <td colSpan={11} className='px-3 py-10 text-center text-sm text-slate-500'>
                          No requests here for {fyLabel || "this financial year"}.
                        </td>
                      </tr>
                    ) : (
                      rows.map((row) => {
                        const isSelected = selected?.id === row.id;
                        return (
                          <tr key={row.id} onClick={() => view(row)} className={`cursor-pointer ${isSelected ? "bg-emerald-50/70" : "hover:bg-slate-50"}`}>
                            <td className='px-3 py-3' onClick={(event) => event.stopPropagation()}>
                              <input
                                type='checkbox'
                                aria-label={`Tick ${row.code}`}
                                checked={ticked.some((item) => item.id === row.id)}
                                disabled={!row.canAct}
                                onChange={() => toggleTick(row)}
                                className='h-4 w-4 cursor-pointer accent-emerald-700 disabled:cursor-not-allowed'
                              />
                            </td>
                            <td className='px-2 py-3'>{row.sl}</td>
                            <td className='px-2 py-3'>
                              <TypePill type={row.requestType} label={row.requestTypeLabel} />
                            </td>
                            <td className='whitespace-nowrap px-2 py-3 font-medium text-slate-900'>{row.code}</td>
                            {/* Wide enough for a short title on one line; a long one wraps to at most 2 lines (full text on hover). */}
                            <td className='w-72 min-w-64 max-w-80 px-2 py-3 text-slate-800'>
                              <span title={row.title} className='line-clamp-2 leading-5'>
                                {row.title}
                              </span>
                            </td>
                            <td className='px-2 py-3'>{row.departmentLabel ?? "-"}</td>
                            <td className='min-w-32 whitespace-nowrap px-2 py-3 text-right font-semibold'>{takaDigits(row.amount)}</td>
                            <td className='px-2 py-3'>{row.requestedByName ?? "-"}</td>
                            <td className='whitespace-nowrap px-2 py-3'>{day(row.requestDate)}</td>
                            <td className='px-2 py-3'>
                              <div className='flex flex-nowrap items-center gap-1.5'>
                                <span className={`whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold ${budgetApprovalData.statusBadge[row.status] ?? ""}`}>{row.statusLabel}</span>
                                {row.canAct && (
                                  <>
                                    <button
                                      type='button'
                                      title='Approve'
                                      aria-label={`Approve ${row.code}`}
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        rowAct(row, "approve");
                                      }}
                                      className='flex h-7 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md bg-emerald-700 px-1.5 text-[11px] font-semibold text-white hover:bg-emerald-800 min-[1800px]:px-2'
                                    >
                                      <Check className='h-3.5 w-3.5' />
                                      <span className='hidden min-[1800px]:inline'>Approve</span>
                                    </button>
                                    <button
                                      type='button'
                                      title='Reject'
                                      aria-label={`Reject ${row.code}`}
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        rowAct(row, "reject");
                                      }}
                                      className='flex h-7 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border border-red-300 bg-red-50 px-1.5 text-[11px] font-semibold text-red-600 hover:bg-red-100 min-[1800px]:px-2'
                                    >
                                      <X className='h-3.5 w-3.5' />
                                      <span className='hidden min-[1800px]:inline'>Reject</span>
                                    </button>
                                  </>
                                )}
                              </div>
                              {row.infoRequested && <p className='mt-0.5 whitespace-nowrap text-[11px] font-semibold text-blue-700'>Info requested</p>}
                            </td>
                            <td className='px-2 py-3'>
                              <button
                                type='button'
                                title='View'
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setSelected({ docType: row.docType, id: row.id });
                                  setViewOpen(true);
                                }}
                                className='cursor-pointer text-slate-600 hover:text-emerald-700'
                              >
                                <Eye className='h-5 w-5' />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                )}
              </table>
            </div>
            {totalPages > 1 && (
              <div className='flex items-center justify-end gap-1.5 border-t border-slate-100 px-4 py-3 text-sm'>
                <button type='button' aria-label='First page' disabled={page <= 1} onClick={() => setPage(1)} className={pageButton}>
                  <ChevronsLeft className='h-4 w-4' />
                </button>
                <button type='button' aria-label='Previous page' disabled={page <= 1} onClick={() => setPage((current) => current - 1)} className={pageButton}>
                  <ChevronLeft className='h-4 w-4' />
                </button>
                <span className='px-2 text-slate-700'>
                  Page {page} of {totalPages}
                </span>
                <button type='button' aria-label='Next page' disabled={page >= totalPages} onClick={() => setPage((current) => current + 1)} className={pageButton}>
                  <ChevronRight className='h-4 w-4' />
                </button>
                <button type='button' aria-label='Last page' disabled={page >= totalPages} onClick={() => setPage(totalPages)} className={pageButton}>
                  <ChevronsRight className='h-4 w-4' />
                </button>
              </div>
            )}
          </section>

          <div className='grid flex-1 grid-cols-1 gap-4 lg:grid-cols-[0.9fr_1.1fr]'>
            <Panel icon={PieIcon} title={`Request Summary by Type${fyLabel ? ` (${fyLabel})` : ""}`} bodyClass='flex flex-col justify-center'>
              {summaryTotal === 0 ? (
                <p className='py-10 text-center text-sm text-slate-500'>No requests in this financial year yet.</p>
              ) : (
                <div className='grid grid-cols-1 items-center gap-4 sm:grid-cols-[11rem_1fr] 2xl:grid-cols-[13rem_1fr]'>
                  <div className='relative mx-auto h-44 w-44 2xl:h-52 2xl:w-52'>
                    <ResponsiveContainer width='100%' height='100%'>
                      <PieChart>
                        <Pie data={summary.filter((item) => item.count)} dataKey='count' nameKey='label' innerRadius='55%' outerRadius='95%' isAnimationActive={false}>
                          {summary
                            .filter((item) => item.count)
                            .map((item) => (
                              <Cell key={item.type} fill={budgetApprovalData.typeColor[item.type]} />
                            ))}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                    <div className='pointer-events-none absolute inset-0 flex flex-col items-center justify-center'>
                      <span className='text-2xl font-bold text-slate-900'>{summaryTotal}</span>
                      <span className='text-xs text-slate-600'>Requests</span>
                    </div>
                  </div>
                  <ul className='space-y-3 text-sm'>
                    {summary.map((item) => (
                      <li key={item.type} className='flex items-center justify-between gap-2'>
                        <span className='flex items-center gap-2 text-slate-700'>
                          <span className='h-3 w-3 rounded-sm' style={{ backgroundColor: budgetApprovalData.typeColor[item.type] }} />
                          {item.label}
                        </span>
                        <span className='font-semibold text-slate-900'>
                          {item.count} ({item.percent}%)
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Panel>

            <Panel
              icon={BarChart3}
              title='Monthly Approval Trend'
              action={data?.monthlyTrendRange?.label && <span className='text-xs font-semibold text-slate-600'>{data.monthlyTrendRange.label}</span>}
              bodyClass='flex flex-col'
            >
              <div className='min-h-56 flex-1'>
                <ResponsiveContainer width='100%' height='100%'>
                  <BarChart data={data?.monthlyTrend ?? []} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray='3 3' vertical={false} stroke='#e2e8f0' />
                    <XAxis dataKey='label' tick={{ fontSize: 10 }} interval='preserveStartEnd' minTickGap={4} tickFormatter={(label) => String(label).replace(/^(\w{3}) \d{2}(\d{2})$/, "$1 '$2")} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend verticalAlign='top' height={28} iconType='square' wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey='approved' name='Approved' stackId='a' fill={budgetApprovalData.trendColors.approved} />
                    <Bar dataKey='pending' name='Pending' stackId='a' fill={budgetApprovalData.trendColors.pending} />
                    <Bar dataKey='rejected' name='Rejected' stackId='a' fill={budgetApprovalData.trendColors.rejected} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>
        </div>

        {/* =====================================================
            RIGHT: REQUEST DETAILS
        ====================================================== */}

        <div ref={detailRef} className='flex min-w-0 scroll-mt-4 flex-col gap-4'>
          <Panel icon={FileText} title='Request Details' className={request ? "" : "flex-1"}>
            {!selected ? (
              <p className='py-6 text-center text-sm text-slate-500'>Pick a request in the table to see its details.</p>
            ) : detail.error ? (
              <p className='text-sm text-red-600'>{detail.error.message}</p>
            ) : !request ? (
              <div className='h-48 animate-pulse rounded-md bg-slate-100' />
            ) : (
              <dl className='divide-y divide-slate-100 text-sm'>
                {detailRows.map(([label, value]) => (
                  <div key={label} className='grid grid-cols-[8.5rem_1fr] gap-2 py-1.5'>
                    <dt className='text-slate-600'>{label}</dt>
                    <dd className='min-w-0 break-words font-medium text-slate-900'>{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </Panel>

          {request?.lines?.length > 0 && (
            <Fold icon={Layers} title={lineTitle} open={open.lines} onToggle={() => setOpen({ ...open, lines: !open.lines })}>
              <table data-all-rows className='w-full text-sm'>
                <thead>
                  <tr className='text-left text-xs font-bold text-slate-700'>
                    <th className='py-1'>{request.requestType === "TRANSFER" ? "From → To" : "Budget Head"}</th>
                    <th className='py-1 text-right'>Amount (৳)</th>
                  </tr>
                </thead>
                <tbody className='divide-y divide-slate-100'>
                  {request.lines.map((line, index) => (
                    <tr key={index}>
                      <td className='py-1.5'>
                        {line.headLabel ?? `${line.fromHeadLabel} → ${line.toHeadLabel}`}
                        {line.remarks && <p className='text-xs text-slate-500'>{line.remarks}</p>}
                      </td>
                      <td className='py-1.5 text-right font-semibold'>{takaDigits(line.revisionAmount ?? line.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Fold>
          )}

          {request && (
            <Fold icon={FileText} title='Justification' open={open.justification} onToggle={() => setOpen({ ...open, justification: !open.justification })}>
              <p className='whitespace-pre-line text-sm text-slate-700'>{request.justification || "No justification given."}</p>
              {request.remarks && <p className='mt-2 text-sm text-slate-600'>Remarks: {request.remarks}</p>}
            </Fold>
          )}

          {request && (
            <Panel icon={Paperclip} title={`Attachments (${request.attachments?.length ?? 0})`}>
              {(request.attachments ?? []).length === 0 ? (
                <p className='text-sm text-slate-500'>No attachments.</p>
              ) : (
                <ul className='space-y-2'>
                  {request.attachments.map((file) => (
                    <li key={file.id ?? file.url} className='flex items-center gap-3 text-sm'>
                      <FileText className={`h-8 w-8 shrink-0 ${file.type?.includes("pdf") ? "text-red-500" : "text-emerald-600"}`} />
                      <div className='min-w-0 flex-1'>
                        <p className='truncate font-medium text-slate-900'>{file.name}</p>
                        <p className='text-xs text-slate-500'>{fileSize(file.size)}</p>
                      </div>
                      <a href={file.url} target='_blank' rel='noreferrer' title='Download' className='text-slate-600 hover:text-emerald-700'>
                        <Download className='h-5 w-5' />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}

          {request && (
            <Panel icon={GitBranch} title='Approval Workflow' className='flex-1'>
              <div className='overflow-x-auto'>
                <div className='min-w-[22rem]'>
                  <WorkflowSteps workflow={request.workflow} requestDate={request.requestDate} requestedByName={request.requestedByName} />
                </div>
              </div>
            </Panel>
          )}
        </div>
      </div>

      {/* =====================================================
          ACTION BAR
      ====================================================== */}

      <div className='flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm lg:flex-row lg:items-center lg:justify-between'>
        <p className='flex items-start gap-2 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-sm text-slate-700'>
          <Info className='mt-0.5 h-4 w-4 shrink-0 text-blue-600' />
          <span>
            <span className='font-semibold'>Note:</span> {budgetApprovalData.note}
          </span>
        </p>
        <div className='grid grid-cols-2 gap-2 sm:flex'>
          <button type='button' disabled={!canAct} onClick={() => openDialog("return")} className='flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50'>
            <RotateCcw className='h-4 w-4' />
            Return
          </button>
          <button type='button' disabled={!canAct} onClick={() => openDialog("reject")} className='flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-red-300 bg-red-50 px-5 text-sm font-semibold text-red-600 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50'>
            <X className='h-4 w-4' />
            Reject
          </button>
          <button type='button' disabled={!canAct} onClick={() => openDialog("request-info")} className='flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50'>
            <MessageSquare className='h-4 w-4' />
            Request Info
          </button>
          <button type='button' disabled={!canAct} onClick={() => openDialog("approve")} className='flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md bg-emerald-700 px-6 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50'>
            <Check className='h-4 w-4' />
            Approve
          </button>
        </div>
      </div>

      {/* =====================================================
          VIEW POPUP (eye icon): one request, approve it without ticking
      ====================================================== */}

      {viewOpen && selected && (
        <div className='fixed inset-0 z-[9998] flex items-start justify-center overflow-y-auto bg-black/40 px-3 py-6 sm:px-4' onMouseDown={(event) => event.target === event.currentTarget && setViewOpen(false)}>
          <div role='dialog' aria-modal='true' className='w-full max-w-2xl overflow-hidden rounded-xl bg-white shadow-2xl'>
            <div className='flex items-center justify-between gap-2 bg-emerald-800 px-5 py-3.5 text-white'>
              <h2 className='min-w-0 truncate text-lg font-bold'>{request ? request.requestCode + " – " + request.title : "Request Details"}</h2>
              <button type='button' onClick={() => setViewOpen(false)} aria-label='Close' title='Close' className='flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-white/15'>
                <X className='h-5 w-5' />
              </button>
            </div>
            <div className='max-h-[calc(100vh-12rem)] space-y-4 overflow-y-auto p-5'>
              {detail.error ? (
                <p className='text-sm text-red-600'>{detail.error.message}</p>
              ) : !request || request.id !== selected.id ? (
                <div className='h-48 animate-pulse rounded-md bg-slate-100' />
              ) : (
                <>
                  <dl className='divide-y divide-slate-100 text-sm'>
                    {detailRows.map(([label, value]) => (
                      <div key={label} className='grid grid-cols-[8.5rem_1fr] gap-2 py-1.5'>
                        <dt className='text-slate-600'>{label}</dt>
                        <dd className='min-w-0 break-words font-medium text-slate-900'>{value}</dd>
                      </div>
                    ))}
                  </dl>
                  {request.lines?.length > 0 && (
                    <div>
                      <p className='mb-1 text-sm font-bold text-slate-900'>{lineTitle}</p>
                      <ul className='divide-y divide-slate-100 rounded-md border border-slate-200 text-sm'>
                        {request.lines.map((line, index) => (
                          <li key={index} className='flex justify-between gap-3 px-3 py-1.5'>
                            <span>{line.headLabel ?? line.fromHeadLabel + " → " + line.toHeadLabel}</span>
                            <span className='font-semibold'>{takaDigits(line.revisionAmount ?? line.amount)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div>
                    <p className='mb-1 text-sm font-bold text-slate-900'>Justification</p>
                    <p className='whitespace-pre-line text-sm text-slate-700'>{request.justification || "No justification given."}</p>
                  </div>
                  {(request.attachments ?? []).length > 0 && (
                    <div>
                      <p className='mb-1 text-sm font-bold text-slate-900'>Attachments ({request.attachments.length})</p>
                      <ul className='space-y-1.5'>
                        {request.attachments.map((file) => (
                          <li key={file.id ?? file.url} className='flex items-center gap-2 text-sm'>
                            <FileText className='h-5 w-5 shrink-0 text-red-500' />
                            <span className='min-w-0 flex-1 truncate'>{file.name}</span>
                            <a href={file.url} target='_blank' rel='noreferrer' title='Download' className='text-slate-600 hover:text-emerald-700'>
                              <Download className='h-4 w-4' />
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div>
                    <p className='mb-2 text-sm font-bold text-slate-900'>Approval Workflow</p>
                    <div className='overflow-x-auto'>
                      <div className='min-w-[26rem]'>
                        <WorkflowSteps workflow={request.workflow} requestDate={request.requestDate} requestedByName={request.requestedByName} />
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
            {/* Close, and Approve while the request is pending (Reject, Return and Request Info stay in the row and the action bar). */}
            <div className='flex justify-end gap-2 border-t border-slate-100 p-4'>
              <button type='button' onClick={() => setViewOpen(false)} className='h-10 cursor-pointer rounded-md border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50'>
                Close
              </button>
              {canAct && request?.id === selected.id && (
                <button type='button' onClick={() => openDialog("approve")} className='flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800'>
                  <Check className='h-4 w-4' />
                  Approve
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================
          ACTION POPUP
      ====================================================== */}

      {dialog && (
        <div className='fixed inset-0 z-[9999] flex items-start justify-center overflow-y-auto bg-black/40 px-4 py-10' onMouseDown={(event) => event.target === event.currentTarget && !busy && setDialog(null)}>
          <div role='dialog' aria-modal='true' className='w-full max-w-md overflow-hidden rounded-xl bg-white shadow-2xl'>
            <div className='flex items-center justify-between bg-emerald-800 px-5 py-3.5 text-white'>
              <h2 className='text-lg font-bold'>{dialog.bulk ? `Approve ${ticked.length} request(s)?` : budgetApprovalData.actions[dialog.action].title}</h2>
              <button type='button' disabled={busy} onClick={() => setDialog(null)} aria-label='Close' title='Close' className='flex h-8 w-8 cursor-pointer items-center justify-center rounded-md hover:bg-white/15'>
                <X className='h-5 w-5' />
              </button>
            </div>
            <div className='space-y-3 p-5'>
              {!dialog.bulk && (request?.id === selected?.id || dialogRow) && (
                <p className='text-sm text-slate-700'>
                  <span className='font-semibold'>{request?.id === selected?.id ? request.requestCode : dialogRow.code}</span> – {request?.id === selected?.id ? request.title : dialogRow.title}
                  {request?.id === selected?.id && request.workflow?.currentLevel?.name && <span className='block text-xs text-slate-500'>Step: {request.workflow.currentLevel.name}</span>}
                </p>
              )}
              <label className='block text-xs font-semibold text-slate-700'>
                {budgetApprovalData.actions[dialog.action].field === "reason" ? "Reason" : "Comment"} {budgetApprovalData.actions[dialog.action].required ? <span className='text-red-500'>*</span> : <span className='font-normal text-slate-500'>(Optional)</span>}
                <textarea
                  rows={4}
                  maxLength={1000}
                  autoFocus
                  value={text}
                  onChange={(event) => {
                    setText(event.target.value);
                    setFieldError("");
                  }}
                  placeholder={budgetApprovalData.actions[dialog.action].placeholder}
                  className={`mt-1 w-full rounded-md border px-3 py-2 text-sm font-normal outline-none focus:border-emerald-600 ${fieldError ? "border-red-500" : "border-slate-300"}`}
                />
              </label>
              {fieldError && <p className='text-xs text-red-500'>{fieldError}</p>}
              <div className='flex justify-end gap-2 pt-1'>
                <button type='button' disabled={busy} onClick={() => setDialog(null)} className='h-10 cursor-pointer rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50'>
                  Cancel
                </button>
                <button
                  type='button'
                  disabled={busy}
                  onClick={act}
                  className={`h-10 cursor-pointer rounded-md px-5 text-sm font-semibold text-white disabled:opacity-60 ${dialog.action === "reject" ? "bg-red-600 hover:bg-red-700" : "bg-emerald-700 hover:bg-emerald-800"}`}
                >
                  {busy ? "Saving..." : budgetApprovalData.actions[dialog.action].label}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BudgetApproval;
