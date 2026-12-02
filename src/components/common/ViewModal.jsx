import { useEffect } from "react";
import { Eye, Pencil, X } from "lucide-react";
import ErrorState from "./ErrorState";

// Read-only "View" popup used by the list pages: green header with a close icon, scrolling body,
// footer with Close and (optional) Edit. Escape or a click outside closes it.
export default function ViewModal({ title, icon: Icon = Eye, onClose, onEdit, editDisabled, editTitle = "Edit", loading, error, onRetry, size = "max-w-4xl", children }) {
  useEffect(() => {
    const onKey = (event) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className='fixed inset-0 z-[9999] flex items-start justify-center overflow-y-auto bg-black/40 px-3 py-4 sm:px-4 sm:py-6' onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div role='dialog' aria-modal='true' aria-label={title} className={`w-full ${size} overflow-hidden rounded-xl bg-white shadow-2xl`}>
        <div className='flex items-center justify-between gap-3 bg-green-800 px-4 py-3.5 text-white sm:px-5'>
          <h2 className='flex min-w-0 items-center gap-2 text-base font-bold sm:text-lg'>
            <Icon className='h-5 w-5 shrink-0' />
            <span className='truncate'>{title}</span>
          </h2>
          <button type='button' onClick={onClose} aria-label='Close' title='Close' className='flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-white/15'>
            <X className='h-5 w-5' />
          </button>
        </div>

        <div className='max-h-[75vh] overflow-y-auto p-4 sm:p-5'>
          {loading ? (
            <div className='space-y-3' aria-busy='true'>
              {[0, 1, 2, 3].map((line) => (
                <div key={line} className='h-10 animate-pulse rounded-md bg-gray-100' />
              ))}
            </div>
          ) : error ? (
            <ErrorState message={error.message} onRetry={onRetry} />
          ) : (
            children
          )}
        </div>

        <div className='flex flex-col-reverse gap-2 border-t border-gray-200 px-4 py-3 sm:flex-row sm:justify-end sm:px-5'>
          <button type='button' onClick={onClose} className='flex h-10 cursor-pointer items-center justify-center rounded-md border border-gray-300 px-6 text-sm font-semibold text-gray-700 hover:bg-gray-50'>
            Close
          </button>
          {onEdit && (
            <button
              type='button'
              onClick={onEdit}
              disabled={editDisabled || loading || Boolean(error)}
              title={editTitle}
              className='flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md bg-green-700 px-6 text-sm font-semibold text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50'
            >
              <Pencil className='h-4 w-4' />
              Edit
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const isEmpty = (value) => value === null || value === undefined || value === "";

// One label / value pair.
export const Detail = ({ label, children, className = "" }) => (
  <div className={`min-w-0 ${className}`}>
    <p className='text-xs font-semibold text-gray-500'>{label}</p>
    <p className='mt-0.5 break-words text-sm text-gray-800'>{isEmpty(children) ? "-" : children}</p>
  </div>
);

// A titled block inside the popup.
export const ViewSection = ({ title, children }) => (
  <section className='mt-5 first:mt-0'>
    <h3 className='mb-3 border-b border-gray-200 pb-1.5 text-sm font-semibold text-green-800'>{title}</h3>
    {children}
  </section>
);

// Small figure tiles (totals).
export const ViewStats = ({ items }) => (
  <div className='grid grid-cols-2 gap-2 sm:grid-cols-4'>
    {items.map(([label, value]) => (
      <div key={label} className='rounded-lg border border-green-100 bg-green-50 px-3 py-2 text-center'>
        <p className='text-[11px] font-medium text-gray-600'>{label}</p>
        <p className='text-base font-bold text-green-800'>{isEmpty(value) ? "-" : value}</p>
      </div>
    ))}
  </div>
);

// Read-only table. columns: [{ label, render(row, index), align }]. Scrolls sideways on small screens.
export const ViewTable = ({ columns, rows, empty = "No records" }) => (
  <div className='overflow-x-auto rounded-md border border-gray-200'>
    <table data-all-rows className='w-full min-w-max border-collapse text-sm'>
      <thead className='bg-gray-100'>
        <tr>
          {columns.map((column) => (
            <th key={column.label} className='whitespace-nowrap border-b border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700'>
              {column.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 ? (
          <tr>
            <td colSpan={columns.length} className='px-3 py-4 text-center text-sm text-gray-500'>
              {empty}
            </td>
          </tr>
        ) : (
          rows.map((row, index) => (
            <tr key={row.id ?? index} className='border-b border-gray-100 last:border-0'>
              {columns.map((column) => {
                const value = column.render(row, index);
                return (
                  <td key={column.label} className={`whitespace-nowrap px-3 py-2 text-gray-700 ${column.align === "right" ? "text-right!" : column.align === "left" ? "text-left!" : ""}`}>
                    {isEmpty(value) ? "-" : value}
                  </td>
                );
              })}
            </tr>
          ))
        )}
      </tbody>
    </table>
  </div>
);
