import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Eye, FileSpreadsheet, Pencil, Plus, RotateCcw, Search, Trash2 } from "lucide-react";
import Select from "../../components/common/Select";
import TableSkeleton from "../../components/common/TableSkeleton";
import EmptyRow from "../../components/common/EmptyRow";
import ErrorState from "../../components/common/ErrorState";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { api, notifySaved } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { useFinancialYears } from "../../lib/useFinancialYears";
import { useBudgetPairs } from "../../lib/useBudgetPairs";
import { taka } from "../../lib/money";
import annualBudgetData from "../../data/Budget/annualBudgetData";

const PER_PAGE = 10;
const filterBox = "h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm outline-none focus:border-emerald-600";
const iconButton = "cursor-pointer rounded-md border p-1.5 disabled:cursor-not-allowed disabled:opacity-40";
// Draft, Returned and Rejected budgets can be deleted; Pending and Approved cannot.
const DELETABLE = ["DRAFT", "RETURNED", "REJECTED"];

const useDebounced = (value, delay = 300) => {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
};

const AnnualBudgetList = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [estate, setEstate] = useState("");
  const [financialYear, setFinancialYear] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [exporting, setExporting] = useState(false);

  const searchText = useDebounced(search.trim());

  const options = useApi(() => api.get("/budgets/filter-options"), []);
  // RP1-292 the estate's own years; the year follows the estate.
  const years = useFinancialYears(estate, { year: financialYear, setYear: setFinancialYear, mode: "filter" });
  const estates = useApi(() => api.get("/options/estates"), []);
  const params = { search: searchText, estate, financialYear, category, status };
  const list = useApi(() => api.get("/budgets", { ...params, page, perPage: PER_PAGE }), [searchText, estate, financialYear, category, status, page]);
  const rows = list.data?.data ?? [];

  // The Estate and Financial Year filters list only what has a budget (read again after the list changes, e.g. a delete).
  const budgeted = useBudgetPairs({ deps: [list.data] });
  const estateChoices = budgeted.estates(estates.data, estate);
  const yearChoices = budgeted.years(years.data?.financialYears, estate, financialYear);
  const total = list.data?.meta?.total ?? 0;
  const totalPages = Math.max(list.data?.meta?.totalPages ?? 1, 1);
  const from = rows.length > 0 ? (page - 1) * PER_PAGE + 1 : 0;
  const to = (page - 1) * PER_PAGE + rows.length;
  const filtered = Boolean(search || estate || financialYear || category || status);

  // A page that no longer exists (after a delete or a filter) steps back.
  useEffect(() => {
    if (!list.loading && list.data && rows.length === 0 && page > 1) setPage(page - 1);
  }, [list.loading, list.data, rows.length, page]);

  const change = (setter) => (event) => {
    setter(event.target.value);
    setPage(1);
  };

  const reset = () => {
    setSearch("");
    setEstate("");
    setFinancialYear("");
    setCategory("");
    setStatus("");
    setPage(1);
  };

  const exportList = async () => {
    setExporting(true);
    try {
      const blob = await api.download("/budgets/export", { ...params, format: "xlsx" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `annual-budgets-${new Date().toISOString().slice(0, 10)}.xlsx`;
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
      const result = await api.del(`/budgets/${deleting.id}`);
      notifySaved(result, "Budget deleted successfully!");
      setDeleting(null);
      list.reload();
    } catch (error) {
      toast.error(error.message);
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  const columns = annualBudgetData.columns;
  const pageButton = "flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";
  const optionList = (items) =>
    (items ?? []).map((item) => (
      <option key={item.value} value={item.value}>
        {item.label}
      </option>
    ));

  return (
    <div className='w-full space-y-4'>
      <div className='rounded-lg bg-white p-4 shadow-sm'>
        <div className='mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
          <h2 className='text-lg font-bold text-slate-900'>{annualBudgetData.listTitle}</h2>
          <div className='flex flex-col gap-3 sm:flex-row'>
            <button
              type='button'
              onClick={exportList}
              disabled={exporting}
              className='flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-emerald-600 bg-white px-6 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60'
            >
              <FileSpreadsheet className='h-4 w-4' />
              {exporting ? "Exporting..." : "Export"}
            </button>
            <Link to={annualBudgetData.formPath} className='flex h-11 items-center justify-center gap-2 rounded-md bg-emerald-800 px-6 text-sm font-semibold text-white hover:bg-emerald-900'>
              <Plus className='h-4 w-4' />
              Create Budget
            </Link>
          </div>
        </div>

        {/* FILTERS */}

        <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[1.4fr_1fr_1fr_1fr_1fr_auto]'>
          <div className='relative sm:col-span-2 lg:col-span-3 xl:col-span-1'>
            <Search className='pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400' />
            <input type='text' value={search} onChange={change(setSearch)} placeholder='Search by code, name or estate...' className={`${filterBox} pl-9`} />
          </div>
          <Select value={estate} onChange={change(setEstate)} className={filterBox}>
            <option value=''>All Estates</option>
            {optionList(estateChoices)}
          </Select>
          <Select value={financialYear} onChange={change(setFinancialYear)} className={filterBox}>
            <option value=''>All Financial Years</option>
            {optionList(yearChoices)}
          </Select>
          <Select value={category} onChange={change(setCategory)} className={filterBox}>
            <option value=''>All Categories</option>
            {optionList(options.data?.categories)}
          </Select>
          <Select value={status} onChange={change(setStatus)} className={filterBox}>
            <option value=''>All Status</option>
            {optionList(options.data?.statuses)}
          </Select>
          <button
            type='button'
            onClick={reset}
            disabled={!filtered}
            className='flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50'
          >
            <RotateCcw className='h-4 w-4' />
            Reset
          </button>
        </div>

        {/* TABLE */}

        <div className='mt-4 overflow-x-auto'>
          <table className='w-full text-left text-sm'>
            <thead>
              <tr className='border-b border-slate-300 bg-slate-50 text-slate-800'>
                {columns.map((column) => (
                  <th key={column.key} className={`whitespace-nowrap px-2.5 py-3 font-bold ${column.center ? "text-center" : column.right ? "text-right" : ""}`}>
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.loading && !list.data ? (
                <TableSkeleton rows={6} columns={columns.length} />
              ) : list.error ? (
                <tr>
                  <td colSpan={columns.length} className='p-4'>
                    <ErrorState message={list.error.message} onRetry={list.reload} />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <EmptyRow columns={columns.length} message='No budgets found' />
              ) : (
                rows.map((row, index) => (
                  <tr key={row.id} className='border-b border-slate-300 hover:bg-slate-50/60'>
                    <td className='px-2.5 py-3'>{(page - 1) * PER_PAGE + index + 1}</td>
                    <td className='whitespace-nowrap px-2.5 py-3 font-semibold text-slate-900'>{row.budgetCode}</td>
                    <td className='px-2.5 py-3'>{row.budgetName}</td>
                    <td className='whitespace-nowrap px-2.5 py-3'>{row.financialYearLabel ?? row.financialYear}</td>
                    <td className='px-2.5 py-3'>{row.estateName ?? "-"}</td>
                    <td className='px-2.5 py-3'>{row.categoryLabel ?? "-"}</td>
                    <td className='whitespace-nowrap px-2.5 py-3 text-right font-semibold'>{taka(row.totalBudget)}</td>
                    <td className='px-2.5 py-3 text-center'>
                      <span className={`inline-block whitespace-nowrap rounded px-2.5 py-1 text-xs font-semibold ${annualBudgetData.statusBadge[row.status] ?? annualBudgetData.statusBadge.DRAFT}`}>{row.statusLabel}</span>
                    </td>
                    <td className='px-2.5 py-3'>
                      <div className='flex justify-center gap-1.5'>
                        {row.editable ? (
                          <button type='button' title='Edit' onClick={() => navigate(`${annualBudgetData.formPath}?id=${row.id}`)} className={`${iconButton} border-emerald-200 text-emerald-700 hover:bg-emerald-50`}>
                            <Pencil className='h-4 w-4' />
                          </button>
                        ) : (
                          <>
                            <button type='button' title='View' onClick={() => navigate(`${annualBudgetData.formPath}?id=${row.id}`)} className={`${iconButton} border-blue-200 text-blue-600 hover:bg-blue-50`}>
                              <Eye className='h-4 w-4' />
                            </button>
                            {/* An Approved budget: only the name, remarks and attachments change (Edit Details, needs approval). */}
                            <button
                              type='button'
                              title={
                                row.pendingRequest
                                  ? `Waiting for approval (${row.pendingRequest.requestNo})`
                                  : row.detailsEditable
                                    ? "Edit Details (name, remarks, attachments)"
                                    : `A ${row.statusLabel} budget cannot be edited`
                              }
                              disabled={!row.detailsEditable || Boolean(row.pendingRequest)}
                              onClick={() => navigate(`${annualBudgetData.formPath}?id=${row.id}&edit=details`)}
                              className={`${iconButton} border-emerald-200 text-emerald-700 hover:bg-emerald-50`}
                            >
                              <Pencil className='h-4 w-4' />
                            </button>
                          </>
                        )}
                        <button
                          type='button'
                          title={DELETABLE.includes(row.status) ? "Delete" : `A ${row.statusLabel} budget cannot be deleted`}
                          disabled={!DELETABLE.includes(row.status)}
                          onClick={() => setDeleting(row)}
                          className={`${iconButton} border-red-200 text-red-500 hover:bg-red-50`}
                        >
                          <Trash2 className='h-4 w-4' />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}

        <div className='mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
          <p className='text-sm font-semibold text-slate-700'>
            Showing {from} to {to} of {total} budgets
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

      <ConfirmDialog
        open={Boolean(deleting)}
        title={`Delete ${deleting?.budgetCode ?? "this budget"}?`}
        message='The budget and its budget heads are deleted.'
        loading={deleteBusy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
};

export default AnnualBudgetList;
