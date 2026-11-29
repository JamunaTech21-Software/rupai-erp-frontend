import { Check, X } from "lucide-react";

// The Approval Workflow as a row of steps (Budget Approval, Department Budget designs): Prepared, then one numbered
// step per approval level. `workflow` is the shape of `/budget-workflow/:docType/:id`.

const day = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

const DOT = {
  done: "border-emerald-600 bg-emerald-600 text-white",
  current: "border-blue-600 bg-blue-600 text-white",
  rejected: "border-red-600 bg-red-600 text-white",
  pending: "border-slate-400 bg-white text-slate-600",
};

export default function WorkflowSteps({ workflow, requestDate, requestedByName }) {
  const steps = workflow?.steps ?? [];
  const prepared = workflow?.prepared;
  const submitted = workflow && workflow.status !== "DRAFT";
  const items = [
    {
      key: "prepared",
      name: "Prepared",
      state: submitted ? "done" : "current",
      sub: submitted ? [day(prepared?.at ?? requestDate), prepared?.byName ?? requestedByName].filter(Boolean) : ["(Draft)"],
    },
  ].concat(
    steps.map((step) => ({
      key: step.key ?? step.position,
      name: step.name,
      state: step.state,
      sub: [step.state === "done" && day(step.actedAt) ? day(step.actedAt) : `(${step.stateLabel})`, step.actedByName].filter(Boolean),
      comment: step.comment,
    })),
  );
  return (
    <ol className='grid gap-3' style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((item, index) => (
        <li key={item.key} className='relative flex flex-col items-center text-center'>
          {index < items.length - 1 && <span className='absolute left-[calc(50%+18px)] right-[calc(-50%+18px)] top-3.5 h-px bg-slate-300' />}
          <span className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full border-2 text-xs font-bold ${DOT[item.state] ?? DOT.pending}`}>
            {item.state === "done" ? <Check className='h-4 w-4' /> : item.state === "rejected" ? <X className='h-4 w-4' /> : index + 1}
          </span>
          <p className='mt-1.5 text-xs font-semibold leading-tight text-slate-900'>{item.name}</p>
          {item.sub.map((line) => (
            <p key={line} className='text-[11px] leading-tight text-slate-600'>
              {line}
            </p>
          ))}
          {item.comment && <p className='mt-0.5 text-[11px] italic leading-tight text-slate-500'>“{item.comment}”</p>}
        </li>
      ))}
    </ol>
  );
}
