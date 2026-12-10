import { RefreshCw, TriangleAlert } from "lucide-react";
import { useRouteError } from "react-router-dom";
import { isMissingPageFile } from "../../lib/pageFiles";

// Shown in place of React Router's developer screen when a page cannot open.
export default function PageError() {
  const missingFile = isMissingPageFile(useRouteError());
  const Icon = missingFile ? RefreshCw : TriangleAlert;

  return (
    <div className='flex min-h-screen items-center justify-center bg-slate-50 p-4'>
      <div role='alert' className='w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8'>
        <span className='mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-primary'>
          <Icon size={26} />
        </span>
        <h1 className='mt-4 text-xl font-bold text-slate-900'>
          {missingFile ? "A new version is available" : "Something went wrong"}
        </h1>
        <p className='mt-2 text-sm text-slate-600'>
          {missingFile
            ? "Please reload the page to continue. If this message stays, check your internet connection and try again."
            : "This page could not be shown. Please reload it, or go back to the dashboard."}
        </p>
        <div className='mt-6 flex flex-col justify-center gap-3 sm:flex-row'>
          <button
            type='button'
            onClick={() => window.location.reload()}
            className='inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md bg-primary px-5 text-sm font-semibold text-white hover:bg-primary-dark'>
            <RefreshCw size={16} /> Reload
          </button>
          {!missingFile && (
            <a
              href='/'
              className='inline-flex h-10 items-center justify-center rounded-md border border-slate-300 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50'>
              Go to Dashboard
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
