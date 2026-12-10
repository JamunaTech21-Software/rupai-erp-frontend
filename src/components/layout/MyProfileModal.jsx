import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, History, User, X } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import TableSkeleton from "../common/TableSkeleton";
import EmptyRow from "../common/EmptyRow";
import ErrorState from "../common/ErrorState";
import DeviceCell from "../common/DeviceCell";
import UserAvatar from "./UserAvatar";
import { RESULT_STYLE, STATUS_STYLE, dateTime, duration, or } from "../../lib/loginHistory";

// RP1-309 My Profile (header menu): who is signed in, and "My login history" from /login-history/me.
const PER_PAGE = 8;
const COLUMNS = ["Date & Time", "Result", "IP Address", "Browser", "OS", "Device", "Session", "Duration"];
const cell = "whitespace-nowrap px-3 py-2.5 text-slate-700";
const pageButton = "flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";

export default function MyProfileModal({ user, onClose }) {
  const [page, setPage] = useState(1);
  const history = useApi(() => api.get("/login-history/me", { page, perPage: PER_PAGE }), [page]);
  const rows = history.data?.data ?? [];
  const total = history.data?.meta?.total ?? 0;
  const totalPages = Math.max(history.data?.meta?.totalPages ?? 1, 1);

  useEffect(() => {
    const onKey = (event) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className='fixed inset-0 z-[9999] flex items-start justify-center overflow-y-auto bg-black/40 px-4 py-6' onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div role='dialog' aria-modal='true' aria-labelledby='my-profile-title' className='w-full max-w-5xl overflow-hidden rounded-xl bg-white shadow-2xl'>
        <div className='flex items-center justify-between bg-emerald-800 px-5 py-3.5 text-white'>
          <h2 id='my-profile-title' className='flex items-center gap-2 text-lg font-bold'>
            <User className='h-5 w-5' />
            My Profile
          </h2>
          <button type='button' onClick={onClose} aria-label='Close' title='Close' className='flex h-8 w-8 cursor-pointer items-center justify-center rounded-md hover:bg-white/15'>
            <X className='h-5 w-5' />
          </button>
        </div>

        <div className='space-y-5 p-5'>
          {/* WHO */}
          <div className='flex items-center gap-4 rounded-lg border border-slate-200 p-4'>
            <UserAvatar user={user} className='h-16 w-16' />
            <div className='min-w-0'>
              <p className='truncate text-lg font-bold text-slate-900'>{user.name || "-"}</p>
              <p className='truncate text-sm text-slate-600'>{user.username}</p>
              {user.email && <p className='truncate text-sm text-slate-500'>{user.email}</p>}
            </div>
          </div>

          {/* MY LOGIN HISTORY */}
          <div>
            <h3 className='mb-3 flex items-center gap-2 text-base font-bold text-emerald-700'>
              <History className='h-4 w-4' />
              My login history
            </h3>
            <div className='overflow-x-auto rounded-md border border-slate-200'>
              <table className='w-full min-w-[860px] text-sm'>
                <thead>
                  <tr className='bg-slate-50 text-slate-800'>
                    {COLUMNS.map((column) => (
                      <th key={column} className='whitespace-nowrap px-3 py-2.5 font-bold'>
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className='divide-y divide-slate-100'>
                  {history.loading && !history.data ? (
                    <TableSkeleton rows={4} columns={COLUMNS.length} />
                  ) : history.error ? (
                    <tr>
                      <td colSpan={COLUMNS.length} className='p-4'>
                        <ErrorState message={history.error.message} onRetry={history.reload} />
                      </td>
                    </tr>
                  ) : rows.length === 0 ? (
                    <EmptyRow columns={COLUMNS.length} message='No sign-ins yet' />
                  ) : (
                    rows.map((row) => (
                      <tr key={row.id} className={row.current ? "bg-emerald-50/50" : undefined}>
                        <td className={cell}>{dateTime(row.loginAt)}</td>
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
                          <span className={`inline-block rounded px-2.5 py-1 text-xs font-semibold ${STATUS_STYLE[row.status] ?? "bg-slate-100 text-slate-600"}`}>{row.statusLabel}</span>
                          {row.current && <p className='mt-1 text-xs font-semibold text-emerald-700'>This session</p>}
                        </td>
                        <td className={cell}>{duration(row.durationMinutes)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className='mt-3 flex items-center justify-between gap-3'>
              <p className='text-sm text-slate-600'>{total} sign-in attempts</p>
              <div className='flex items-center gap-1'>
                <button type='button' aria-label='Previous page' disabled={page <= 1} onClick={() => setPage((current) => current - 1)} className={pageButton}>
                  <ChevronLeft className='h-4 w-4' />
                </button>
                <span className='px-2 text-sm font-semibold text-slate-700'>
                  {page} / {totalPages}
                </span>
                <button type='button' aria-label='Next page' disabled={page >= totalPages} onClick={() => setPage((current) => current + 1)} className={pageButton}>
                  <ChevronRight className='h-4 w-4' />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
