import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  FileSpreadsheet,
  Globe,
  LogIn,
  LogOut,
  MonitorSmartphone,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Users,
} from "lucide-react";
import Select from "../../components/common/Select";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import TableSkeleton from "../../components/common/TableSkeleton";
import EmptyRow from "../../components/common/EmptyRow";
import ErrorState from "../../components/common/ErrorState";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import DeviceCell from "../../components/common/DeviceCell";
import { RESULT_STYLE, STATUS_STYLE, dateTime, duration, or } from "../../lib/loginHistory";

// RP1-309 Login History (no design: the Master Data theme). Every sign-in attempt with IP and device (RP1-308),
// and the Active Sessions tab, where another user's session can be ended at once (Force Logout).
// A browser cannot give a MAC address, serial number or device name, and there is no IP-to-location lookup.
const PER_PAGE = 10;
const MIN_SPIN_MS = 600; // a fast answer still shows that Refresh did something
const AUTO_REFRESH_MS = 30_000; // Active Sessions, while that tab is open
const EMPTY_FILTERS = { search: "", user: "", result: "", status: "", deviceType: "", ip: "", dateFrom: "", dateTo: "" };
const HISTORY_COLUMNS = ["SL", "Date & Time", "User", "Result", "IP Address", "Browser", "OS", "Device", "Session", "Duration", "Action"];
const ACTIVE_COLUMNS = ["SL", "User", "Login Time", "Last Activity", "IP Address", "Browser", "OS", "Device", "Signed In For", "Action"];

const useDebounced = (value, delay = 300) => {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
};

const control = "h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm outline-none focus:border-emerald-600";
const pageButton = "flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";
const cell = "whitespace-nowrap px-3 py-3 text-slate-700";

const StatusBadge = ({ row }) => (
  <span className={`inline-block whitespace-nowrap rounded px-2.5 py-1 text-xs font-semibold ${STATUS_STYLE[row.status] ?? "bg-slate-100 text-slate-600"}`}>{row.statusLabel ?? row.status}</span>
);

const UserCell = ({ row }) => (
  <div className='leading-tight'>
    <p className='font-semibold text-slate-800'>{row.userName ?? "Unknown user"}</p>
    <p className='text-xs text-slate-500'>{row.username}</p>
  </div>
);

// Ends another user's active session; the own session is only marked, and an ended one has nothing to end.
const SessionAction = ({ row, onEnd }) => {
  if (row.current) return <span className='inline-block rounded bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700'>This session</span>;
  if (!row.canForceLogout) return <span className='text-slate-400'>-</span>;
  return (
    <button type='button' onClick={() => onEnd(row)} className='inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50'>
      <LogOut className='h-3.5 w-3.5' />
      Force Logout
    </button>
  );
};

const RefreshButton = ({ busy, updatedAt, onClick }) => (
  <div className='flex flex-wrap items-center gap-3'>
    <span className='text-xs text-slate-500'>Last refreshed: {updatedAt.toLocaleTimeString("en-US", { timeZone: "Asia/Dhaka" })}</span>
    <button
      type='button'
      onClick={onClick}
      disabled={busy}
      className='flex h-10 cursor-pointer items-center gap-2 rounded-md border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60'
    >
      <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />
      {busy ? "Refreshing..." : "Refresh"}
    </button>
  </div>
);

export default function LoginHistory() {
  const [tab, setTab] = useState("history");
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(() => new Date());
  const [ending, setEnding] = useState(null);
  const [endBusy, setEndBusy] = useState(false);
  const search = useDebounced(filters.search.trim());
  const ip = useDebounced(filters.ip.trim());

  const params = {
    search,
    ip,
    user: filters.user,
    result: filters.result,
    status: filters.status,
    deviceType: filters.deviceType,
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
  };
  // "Last refreshed" follows every successful read: the button, the 30-second look and coming back to the tab.
  const stamp = (result) => {
    setUpdatedAt(new Date());
    return result;
  };
  const options = useApi(() => api.get("/login-history/filter-options"), []);
  const summary = useApi(() => api.get("/login-history/summary"), []);
  const list = useApi(
    () => api.get("/login-history", { ...params, page, perPage: PER_PAGE }).then(stamp),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [search, ip, filters.user, filters.result, filters.status, filters.deviceType, filters.dateFrom, filters.dateTo, page],
  );
  const active = useApi(() => api.get("/login-history/active").then(stamp), []);

  // Active Sessions looks again by itself (quietly: no loading state, no message) while its tab is open and the
  // browser tab is in view. Signing out when idle follows mouse and keyboard use, so this does not hold it off.
  const refreshActive = active.refresh;
  const refreshSummary = summary.refresh;
  useEffect(() => {
    if (tab !== "active") return undefined;
    const look = () => {
      if (document.visibilityState === "hidden") return;
      refreshActive();
      refreshSummary();
    };
    look();
    const timer = setInterval(look, AUTO_REFRESH_MS);
    return () => clearInterval(timer);
  }, [tab, refreshActive, refreshSummary]);

  const rows = list.data?.data ?? [];
  const total = list.data?.meta?.total ?? 0;
  const totalPages = Math.max(list.data?.meta?.totalPages ?? 1, 1);
  const from = rows.length ? (page - 1) * PER_PAGE + 1 : 0;
  const to = (page - 1) * PER_PAGE + rows.length;
  const sessions = active.data ?? [];
  const hasFilters = Object.values(filters).some(Boolean);
  const stats = summary.data;

  const setFilter = (key) => (event) => {
    setFilters((current) => ({ ...current, [key]: event.target.value }));
    setPage(1);
  };
  const resetFilters = () => {
    setFilters(EMPTY_FILTERS);
    setPage(1);
  };

  // Reads everything on the page again. reload() answers the data, or nothing when the call failed.
  const refreshAll = async () => {
    setRefreshing(true);
    const [results] = await Promise.all([Promise.all([active.reload(), summary.reload(), list.reload()]), new Promise((done) => setTimeout(done, MIN_SPIN_MS))]);
    setRefreshing(false);
    if (results.every(Boolean)) toast.success("Login history refreshed");
    else toast.error("Could not refresh. Please try again.");
  };

  const exportList = async () => {
    setExporting(true);
    try {
      const blob = await api.download("/login-history/export", { ...params, format: "xlsx" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `login-history-${new Date().toISOString().slice(0, 10)}.xlsx`;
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

  const forceLogout = async () => {
    setEndBusy(true);
    try {
      await api.post(`/login-history/${ending.id}/force-logout`);
      toast.success(`${ending.userName ?? ending.username} was logged out`);
      setEnding(null);
      active.reload();
      summary.reload();
      list.reload();
    } catch (error) {
      toast.error(error.fields?.id ?? error.message);
      setEnding(null);
      active.reload();
    } finally {
      setEndBusy(false);
    }
  };

  const cards = [
    { key: "loginsToday", label: "Logins Today", icon: LogIn, tint: "from-emerald-50 to-white border-emerald-100", badge: "bg-emerald-100 text-emerald-600" },
    { key: "failedToday", label: "Failed Today", icon: ShieldAlert, tint: "from-red-50 to-white border-red-100", badge: "bg-red-100 text-red-500" },
    { key: "activeSessions", label: "Active Sessions", icon: Users, tint: "from-blue-50 to-white border-blue-100", badge: "bg-blue-100 text-blue-600" },
    { key: "distinctIpsToday", label: "IP Addresses Today", icon: Globe, tint: "from-amber-50 to-white border-amber-100", badge: "bg-amber-100 text-amber-600" },
  ];
  const tabs = [
    { id: "history", label: "Login History", count: list.data ? total : null },
    { id: "active", label: "Active Sessions", count: active.data ? sessions.length : null },
  ];

  return (
    <div className='w-full space-y-4'>
      {/* SUMMARY CARDS */}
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
                <p className='text-3xl font-bold text-slate-900'>{stats ? stats[card.key] : <span className='inline-block h-8 w-12 animate-pulse rounded bg-slate-200 align-middle' />}</p>
              </div>
            </div>
          );
        })}
      </div>

      <div className='rounded-lg bg-white p-4 shadow-sm'>
        {/* TABS */}
        <div className='mb-4 flex border-b border-slate-200 sm:gap-2'>
          {tabs.map((item) => (
            <button
              key={item.id}
              type='button'
              onClick={() => setTab(item.id)}
              className={`-mb-px flex flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap border-b-2 px-1 py-2.5 text-xs font-semibold transition sm:flex-none sm:gap-2 sm:px-4 sm:text-sm ${
                tab === item.id ? "border-emerald-700 text-emerald-800" : "border-transparent text-slate-500 hover:text-slate-700"
              }`}
            >
              {item.label}
              {item.count !== null && (
                <span className={`rounded-full px-1.5 py-0.5 text-[11px] sm:px-2 sm:text-xs ${tab === item.id ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{item.count}</span>
              )}
            </button>
          ))}
        </div>

        {tab === "history" ? (
          <>
            {/* FILTERS */}
            <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4'>
              <div className='relative sm:col-span-2'>
                <Search className='pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400' />
                <input type='text' value={filters.search} onChange={setFilter("search")} placeholder='Search user, IP, browser, OS...' className={`${control} pl-9`} />
              </div>
              <Select value={filters.user} onChange={setFilter("user")} className={control}>
                <option value=''>All Users</option>
                {(options.data?.users ?? []).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
              <Select value={filters.result} onChange={setFilter("result")} className={control}>
                <option value=''>All Results</option>
                {(options.data?.results ?? []).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
              <Select value={filters.status} onChange={setFilter("status")} className={control}>
                <option value=''>All Sessions</option>
                {(options.data?.statuses ?? []).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
              <Select value={filters.deviceType} onChange={setFilter("deviceType")} className={control}>
                <option value=''>All Devices</option>
                {(options.data?.deviceTypes ?? []).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
              <input type='text' value={filters.ip} onChange={setFilter("ip")} placeholder='IP address' className={control} />
              <div className='grid grid-cols-2 gap-2'>
                <input type='date' value={filters.dateFrom} max={filters.dateTo || undefined} onChange={setFilter("dateFrom")} aria-label='From date' title='From date' className={control} />
                <input type='date' value={filters.dateTo} min={filters.dateFrom || undefined} onChange={setFilter("dateTo")} aria-label='To date' title='To date' className={control} />
              </div>
            </div>
            <div className='mt-3 flex flex-wrap justify-end gap-2'>
              <RefreshButton busy={refreshing} updatedAt={updatedAt} onClick={refreshAll} />
              <button
                type='button'
                onClick={resetFilters}
                disabled={!hasFilters}
                className='flex h-10 cursor-pointer items-center gap-2 rounded-md border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50'
              >
                <RotateCcw className='h-4 w-4' />
                Reset
              </button>
              <button
                type='button'
                onClick={exportList}
                disabled={exporting}
                className='flex h-10 cursor-pointer items-center gap-2 rounded-md border border-emerald-600 bg-white px-5 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60'
              >
                <FileSpreadsheet className='h-4 w-4' />
                {exporting ? "Exporting..." : "Export"}
              </button>
            </div>

            {/* HISTORY TABLE */}
            <div className={`mt-4 overflow-x-auto transition-opacity ${refreshing ? "opacity-50" : ""}`}>
              <table className='w-full min-w-[1100px] text-sm'>
                <thead>
                  <tr className='border-b border-slate-300 bg-slate-50 text-slate-800'>
                    {HISTORY_COLUMNS.map((column) => (
                      <th key={column} className='whitespace-nowrap px-3 py-3 font-bold'>
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {list.loading && !list.data ? (
                    <TableSkeleton rows={6} columns={HISTORY_COLUMNS.length} />
                  ) : list.error ? (
                    <tr>
                      <td colSpan={HISTORY_COLUMNS.length} className='p-4'>
                        <ErrorState message={list.error.message} onRetry={list.reload} />
                      </td>
                    </tr>
                  ) : rows.length === 0 ? (
                    <EmptyRow columns={HISTORY_COLUMNS.length} message='No login attempts found' />
                  ) : (
                    rows.map((row, index) => (
                      <tr key={row.id} className='border-b border-slate-300 hover:bg-slate-50/60'>
                        <td className={cell}>{(page - 1) * PER_PAGE + index + 1}</td>
                        <td className={cell}>{dateTime(row.loginAt)}</td>
                        <td className={cell}>
                          <UserCell row={row} />
                        </td>
                        <td className={cell}>
                          <p className={`font-semibold ${RESULT_STYLE[row.result] ?? ""}`}>{row.resultLabel}</p>
                          {row.failureReasonLabel && <p className='text-xs text-slate-500'>{row.failureReasonLabel}</p>}
                        </td>
                        <td className={cell}>{or(row.ip)}</td>
                        <td className={cell} title={row.userAgent ?? undefined}>
                          {or(row.browser)}
                        </td>
                        <td className={cell}>{or(row.os)}</td>
                        <td className={cell}>
                          <DeviceCell row={row} />
                        </td>
                        <td className={cell}>
                          <StatusBadge row={row} />
                        </td>
                        <td className={cell}>{row.status === "ACTIVE" ? `${duration(row.durationMinutes)} (active)` : duration(row.durationMinutes)}</td>
                        <td className={cell}>
                          <SessionAction row={row} onEnd={setEnding} />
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
          </>
        ) : (
          <>
            {/* ACTIVE SESSIONS */}
            <div className='mb-3 flex flex-wrap items-center justify-between gap-2'>
              <p className='flex items-center gap-2 text-sm text-slate-600'>
                <MonitorSmartphone className='h-4 w-4 text-emerald-700' />
                Everyone signed in right now, updated every 30 seconds. Force Logout ends a session at once; the user has to sign in again.
              </p>
              <RefreshButton busy={refreshing} updatedAt={updatedAt} onClick={refreshAll} />
            </div>
            <div className={`overflow-x-auto transition-opacity ${refreshing ? "opacity-50" : ""}`}>
              <table className='w-full min-w-[1100px] text-sm'>
                <thead>
                  <tr className='border-b border-slate-300 bg-slate-50 text-slate-800'>
                    {ACTIVE_COLUMNS.map((column) => (
                      <th key={column} className='whitespace-nowrap px-3 py-3 font-bold'>
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {active.loading && !active.data ? (
                    <TableSkeleton rows={4} columns={ACTIVE_COLUMNS.length} />
                  ) : active.error ? (
                    <tr>
                      <td colSpan={ACTIVE_COLUMNS.length} className='p-4'>
                        <ErrorState message={active.error.message} onRetry={active.reload} />
                      </td>
                    </tr>
                  ) : sessions.length === 0 ? (
                    <EmptyRow columns={ACTIVE_COLUMNS.length} message='No active sessions' />
                  ) : (
                    sessions.map((row, index) => (
                      <tr key={row.id} className={`border-b border-slate-300 ${row.current ? "bg-emerald-50/50" : "hover:bg-slate-50/60"}`}>
                        <td className={cell}>{index + 1}</td>
                        <td className={cell}>
                          <UserCell row={row} />
                        </td>
                        <td className={cell}>{dateTime(row.loginAt)}</td>
                        <td className={cell}>{dateTime(row.lastActivityAt)}</td>
                        <td className={cell}>{or(row.ip)}</td>
                        <td className={cell} title={row.userAgent ?? undefined}>
                          {or(row.browser)}
                        </td>
                        <td className={cell}>{or(row.os)}</td>
                        <td className={cell}>
                          <DeviceCell row={row} />
                        </td>
                        <td className={cell}>{duration(row.durationMinutes)}</td>
                        <td className={cell}>
                          <SessionAction row={row} onEnd={setEnding} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(ending)}
        title={`Log out ${ending?.userName ?? ending?.username ?? "this user"}?`}
        message={`The session from ${ending?.ip ?? "an unknown IP"} (${ending?.browser ?? "unknown browser"}) ends at once and they have to sign in again.`}
        confirmLabel='Force Logout'
        loading={endBusy}
        onConfirm={forceLogout}
        onCancel={() => setEnding(null)}
      />
    </div>
  );
}
