import { Check, GitBranch, X } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";

// The Approval Workflow card of a budget document (RP1-244), shared by Annual Budget Planning, Department Budget,
// Monthly Allocation, Budget Revision and Budget Transfer. A saved document shows its live workflow
// (`/budget-workflow/:docType/:id`); a new one shows the Required levels of Budget Settings, all pending.
// `reloadKey` changes when the page wants the card read again (after a save or a workflow action).

// No date yet (null) shows nothing; new Date(null) would be 1 Jan 1970.
const when = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

const DOT = {
  done: "border-emerald-600 bg-emerald-600 text-white",
  current: "border-blue-600 bg-blue-600 text-white",
  rejected: "border-red-600 bg-red-600 text-white",
  pending: "border-slate-300 bg-white text-slate-500",
};
const STATE_TEXT = { done: "text-emerald-700", current: "text-blue-700", rejected: "text-red-600", pending: "text-slate-500" };

// `row`: from tablet width the steps sit side by side (a flex row joined by a line); on a phone they stay a column.
const Step = ({ dot, label, title, lines, last, row }) => (
  <li className={`relative flex gap-3 pb-4 last:pb-0 ${row ? "md:min-w-0 md:flex-1 md:flex-col md:items-center md:pb-0 md:text-center" : ""}`}>
    {!last && <span className={`absolute left-[13px] top-7 h-[calc(100%-1.75rem)] w-px bg-slate-200 ${row ? "md:left-[calc(50%+1.25rem)] md:top-[13px] md:h-px md:w-[calc(100%-2.5rem)]" : ""}`} />}
    <span className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold ${DOT[dot]}`}>{label}</span>
    <div className={`min-w-0 pt-0.5 ${row ? "md:px-2" : ""}`}>
      <p className='text-sm font-semibold text-slate-900'>{title}</p>
      {lines.filter(Boolean).map((line, index) => (
        <p key={index} className={`text-xs ${typeof line === "object" ? line.className : "text-slate-500"}`}>
          {typeof line === "object" ? line.text : line}
        </p>
      ))}
    </div>
  </li>
);

export default function ApprovalWorkflowCard({ docType, id, reloadKey = 0, className = "", row = false }) {
  const live = useApi(() => (id ? api.get(`/budget-workflow/${docType}/${id}`) : Promise.resolve(null)), [docType, id, reloadKey]);
  const settings = useApi(() => (id ? Promise.resolve(null) : api.get("/budget-settings")), [id]);

  const view = live.data;
  const steps = view
    ? view.steps
    : (settings.data?.approvalLevels ?? [])
        .filter((level) => level.required)
        .map((level, index) => ({ position: index + 1, key: level.key, name: level.name, role: level.role, state: "pending", stateLabel: "Pending" }));

  // The latest Return or Request Info, so the preparer sees what was asked.
  const lastNote = [...(view?.log ?? [])].reverse().find((item) => ["RETURNED", "INFO_REQUESTED", "INFO_REPLIED"].includes(item.action) && item.comment);
  const loading = (id ? live.loading && !live.data : settings.loading && !settings.data) && steps.length === 0;
  const error = id ? live.error : settings.error;

  return (
    <section className={`rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>
      <h3 className='flex items-center gap-2 rounded-t-xl bg-emerald-50/70 px-4 py-2.5 text-base font-bold text-slate-900'>
        <GitBranch className='h-5 w-5 text-emerald-700' />
        Approval Workflow
      </h3>
      <div className='p-4'>
        {error ? (
          <p className='text-sm text-red-600'>{error.message}</p>
        ) : loading ? (
          <p className='text-sm text-slate-500'>Loading...</p>
        ) : (
          <ol className={row ? "md:flex md:items-start" : ""}>
            <Step
              row={row}
              dot={view && view.status !== "DRAFT" ? "done" : "current"}
              label={view && view.status !== "DRAFT" ? <Check className='h-4 w-4' /> : "1"}
              title='Budget Preparation'
              lines={[view?.prepared?.byName, when(view?.prepared?.at) ?? (view ? (view.status === "DRAFT" ? "Draft, not submitted yet" : null) : "Not saved yet")]}
              last={steps.length === 0}
            />
            {steps.map((step, index) => (
              <Step
                row={row}
                key={step.key}
                dot={step.state}
                label={step.state === "done" ? <Check className='h-4 w-4' /> : step.state === "rejected" ? <X className='h-4 w-4' /> : index + 2}
                title={step.name}
                lines={[
                  { text: step.stateLabel, className: STATE_TEXT[step.state] },
                  step.actedByName && `${step.actedByName}${when(step.actedAt) ? `, ${when(step.actedAt)}` : ""}`,
                  step.comment && { text: `“${step.comment}”`, className: "italic text-slate-600" },
                ]}
                last={index === steps.length - 1}
              />
            ))}
          </ol>
        )}
        {view?.status === "RETURNED" && <p className='mt-3 rounded-md bg-orange-50 px-3 py-2 text-xs font-semibold text-orange-700'>Returned to the preparer: make the changes and submit again.</p>}
        {lastNote && (
          <p className='mt-3 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-700'>
            <span className='font-semibold'>
              {lastNote.actionLabel}
              {lastNote.levelName ? ` (${lastNote.levelName})` : ""}:
            </span>{" "}
            {lastNote.comment}
          </p>
        )}
      </div>
    </section>
  );
}
