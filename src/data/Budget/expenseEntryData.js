// Expense Entry (RP1-256): labels and colours only. Every number and list comes from the API (RP1-255).
const expenseEntryData = {
  title: "Expense Entry",
  subtitle: "Record actual expenses and commitments (PO / PR) against the approved budget.",
  path: "/budget-expenses",

  columns: [
    { key: "sl", label: "SL" },
    { key: "code", label: "Expense Code" },
    { key: "expenseDate", label: "Date" },
    { key: "department", label: "Department", left: true },
    { key: "head", label: "Budget Head", left: true },
    { key: "costCenter", label: "Division / Cost Center" },
    { key: "type", label: "Type" },
    { key: "referenceNo", label: "Reference No." },
    { key: "amount", label: "Amount (৳)", right: true },
    { key: "status", label: "Status" },
    { key: "action", label: "Action" },
  ],

  typePill: {
    ACTUAL: "bg-emerald-100 text-emerald-700",
    COMMITMENT: "bg-violet-100 text-violet-700",
  },
  statusBadge: {
    ACTUAL: "bg-emerald-100 text-emerald-700",
    OPEN: "bg-amber-100 text-amber-700",
    PAID: "bg-blue-50 text-blue-700",
  },
  // Budget Check level (green Within Budget / amber Warning / orange Critical / red Over Budget).
  level: {
    OK: { box: "border-emerald-200 bg-emerald-50", text: "text-emerald-700", bar: "bg-emerald-500" },
    WARNING: { box: "border-amber-200 bg-amber-50", text: "text-amber-700", bar: "bg-amber-500" },
    CRITICAL: { box: "border-orange-200 bg-orange-50", text: "text-orange-700", bar: "bg-orange-500" },
    OVER_BUDGET: { box: "border-red-200 bg-red-50", text: "text-red-700", bar: "bg-red-500" },
    NO_BUDGET: { box: "border-slate-200 bg-slate-50", text: "text-slate-600", bar: "bg-slate-400" },
  },
};

export default expenseEntryData;
