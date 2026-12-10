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
import { takaDigits } from "../../lib/money";
import budgetTransferData from "../../data/Budget/budgetTransferData";

const PER_PAGE = 10;
const filterBox = "h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm outline-none focus:border-emerald-600";
const iconButton = "cursor-pointer rounded-md border p-1.5 disabled:cursor-not-allowed disabled:opacity-40";
const pageButton = "flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";

const useDebounced = (value, delay = 300) => {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
};

const optionList = (items) =>
  (items ?? []).map((item) => (
    <option key={item.value} value={item.value}>
      {item.label}
    </option>
  ));

const BudgetTransferList = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [estate, setEstate] = useState("");
  const [financialYear, setFinancialYear] = useState("");
  const [department, setDepartment] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [exporting, setExporting] = useState(false);

  const searchText = useDebounced(search.trim());
  const options = useApi(() => api.get("/budget-transfers/filter-options"), []);
  // RP1-292 the estate's own years; the year follows the estate.
  const years = useFinancialYears(estate, { year: financialYear, setYear: setFinancialYear, mode: "filter" });
  const estates = useApi(() => api.get("/options/estates"), []);
  const params = { search: searchText, estate, financialYear, department, status };
  const list = useApi(() => api.get("/budget-transfers", { ...params, page, perPage: PER_PAGE }), [searchText, estate, financialYear, department, status, page]);
  const rows = list.data?.data ?? [];
  const total = list.data?.meta?.total ?? 0;
  const totalPages = Math.max(list.data?.meta?.totalPages ?? 1, 1);
  const from = rows.length > 0 ? (page - 1) * PER_PAGE + 1 : 0;
  const to = (page - 1) * PER_PAGE + rows.length;
  const filtered = Boolean(search || estate || financialYear || department || status);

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
    setDepartment("");
    setStatus("");
    setPage(1);
  };

  const exportList = async () => {
    setExporting(true);
    try {
      const blob = await api.download("/budget-transfers/export", { ...params, format: "xlsx" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `budget-transfers-${new Date().toISOString().slice(0, 10)}.xlsx`;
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
      const result = await api.del(`/budget-transfers/${deleting.id}`);
      notifySaved(result, "Transfer deleted successfully!");
      setDeleting(null);
      list.reload();
    } catch (error) {
      toast.error(error.message);
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  const columns = budgetTransferData.listColumns;

  return (
    <div className='w-full space-y-4'>
      <div className='rounded-lg bg-white p-4 shadow-sm'>
        <div className='mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
          <h2 className='text-lg font-bold text-slate-900'>{budgetTransferData.listTitle}</h2>
          <div className='flex flex-col gap-3 sm:flex-row'>
            <button
              type='button'
              onClick={exportList}
              disabled={exporting}
              className='flex h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md border border-emerald-600 bg-white px-6 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60'
            >
              <FileSpreadsheet className='h-4 w-4' />
              {exporting ? "Exporting..." : "Export"}
            </button>
            <Link to={budgetTransferData.formPath} className='flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-md bg-emerald-800 px-6 text-sm font-semibold text-white hover:bg-emerald-900'>
              <Plus className='h-4 w-4' />
              New Transfer
            </Link>
          </div>
        </div>

        {/* FILTERS */}

        <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[1.4fr_1fr_1fr_1fr_1fr_auto]'>
          <div className='relative sm:col-span-2 lg:col-span-3 xl:col-span-1'>
            <Search className='pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400' />
            <input type='text' value={search} onChange={change(setSearch)} placeholder='Search by code or title...' className={`${filterBox} pl-9`} />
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
          <table className='w-full min-w-[1300px] text-sm'>
            <thead>
              <tr className='border-b border-slate-300 bg-slate-50 text-slate-800'>
                {columns.map((column) => (
                  <th key={column.key} className={`whitespace-nowrap px-2.5 py-3 font-bold ${column.left ? "text-left!" : column.right ? "text-right!" : ""}`}>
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
                <EmptyRow columns={columns.length} message='No transfers found' />
              ) : (
                rows.map((row, index) => {
                  const deletable = budgetTransferData.deletable.includes(row.status);
                  return (
                    <tr key={row.id} className='whitespace-nowrap border-b border-slate-300 hover:bg-slate-50/60'>
                      <td className='px-2.5 py-3'>{(page - 1) * PER_PAGE + index + 1}</td>
                      <td className='whitespace-nowrap px-2.5 py-3 font-semibold text-slate-900'>{row.code}</td>
                      <td className='whitespace-nowrap px-2.5 py-3'>{row.transferDate}</td>
                      <td className='whitespace-nowrap px-2.5 py-3'>{row.financialYearLabel ?? row.financialYear}</td>
                      <td className='px-2.5 py-3 text-left!'>{row.estateName ?? "-"}</td>
                      <td className='px-2.5 py-3 text-left!'>{row.departmentLabel ?? "-"}</td>
                      <td className='max-w-72 px-2.5 py-3 text-left!'>
                        <span title={row.title} className='block truncate'>
                          {row.title}
                        </span>
                      </td>
                      <td className='px-2.5 py-3 text-left! text-red-600'>{row.fromHeads || "-"}</td>
                      <td className='px-2.5 py-3 text-left! text-emerald-700'>{row.toHeads || "-"}</td>
                      <td className='whitespace-nowrap px-2.5 py-3 text-right! font-semibold text-slate-900'>{takaDigits(row.totalTransferAmount)}</td>
                      <td className='px-2.5 py-3'>
                        <span className={`inline-block whitespace-nowrap rounded px-2.5 py-1 text-xs font-semibold ${budgetTransferData.statusBadge[row.status] ?? budgetTransferData.statusBadge.DRAFT}`}>{row.statusLabel}</span>
                      </td>
                      <td className='px-2.5 py-3'>
                        <div className='flex justify-center gap-1.5'>
                          {row.editable ? (
                            <button type='button' title='Edit' onClick={() => navigate(`${budgetTransferData.formPath}?id=${row.id}`)} className={`${iconButton} border-emerald-200 text-emerald-700 hover:bg-emerald-50`}>
                              <Pencil className='h-4 w-4' />
                            </button>
                          ) : (
                            <button type='button' title='View' onClick={() => navigate(`${budgetTransferData.formPath}?id=${row.id}`)} className={`${iconButton} border-blue-200 text-blue-600 hover:bg-blue-50`}>
                              <Eye className='h-4 w-4' />
                            </button>
                          )}
                          <button
                            type='button'
                            title={deletable ? "Delete" : `A ${row.statusLabel} transfer cannot be deleted`}
                            disabled={!deletable}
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
            Showing {from} to {to} of {total} transfers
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
        title={`Delete ${deleting?.code ?? "this transfer"}?`}
        message='The transfer and its lines are deleted.'
        loading={deleteBusy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
};

export default BudgetTransferList;
