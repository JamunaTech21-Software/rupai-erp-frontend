// Budget Revision (RP1-259, design 9): labels and colours only. Every number and list comes from the API (RP1-258).
const budgetRevisionData = {
  title: "Budget Revision",
  listTitle: "Budget Revisions",
  subtitle: "Request and manage revision (increase, decrease or reallocation) of an approved budget.",
  listPath: "/budget-revision",
  formPath: "/budget-revision/form",
  docType: "REVISION",

  listColumns: [
    { key: "sl", label: "SL" },
    { key: "code", label: "Revision Code" },
    { key: "no", label: "Revision No." },
    { key: "budget", label: "Budget" },
    { key: "fy", label: "Financial Year" },
    { key: "department", label: "Department", left: true },
    { key: "type", label: "Type" },
    { key: "title", label: "Title", left: true },
    { key: "date", label: "Revision Date" },
    { key: "change", label: "Change (৳)", right: true },
    { key: "status", label: "Status" },
    { key: "actions", label: "Actions" },
  ],

  originalColor: "#2563eb",
  revisedColor: "#22c55e",

  categoryPill: {
    OPEX: "bg-emerald-100 text-emerald-700",
    CAPEX: "bg-violet-100 text-violet-700",
  },
  typePill: {
    INCREASE: "bg-emerald-100 text-emerald-700",
    DECREASE: "bg-red-100 text-red-700",
    REALLOCATION: "bg-blue-50 text-blue-700",
  },
  statusBadge: {
    DRAFT: "bg-blue-50 text-blue-700",
    PENDING: "bg-amber-100 text-amber-700",
    RETURNED: "bg-orange-100 text-orange-700",
    APPROVED: "bg-emerald-100 text-emerald-700",
    REJECTED: "bg-red-100 text-red-700",
  },
  // Draft, Returned and Rejected revisions can be deleted; Pending and Approved cannot.
  deletable: ["DRAFT", "RETURNED", "REJECTED"],
};

export default budgetRevisionData;
