// Budget Approval (RP1-265): labels and colours only. Every number and list comes from the API.
const budgetApprovalData = {
  title: "Budget Approval",
  subtitle: "Review and approve budget, revision and transfer requests.",
  path: "/budget-approval",
  perPage: 10,

  // Tab icon and colour per tab value (labels and counts come from the API).
  tabCount: { PENDING: "pending", APPROVED: "approved", REJECTED: "rejected", ALL: "all" },

  typePill: {
    BUDGET: "bg-blue-50 text-blue-700",
    REVISION: "bg-violet-50 text-violet-700",
    TRANSFER: "bg-emerald-50 text-emerald-700",
    ALLOCATION: "bg-amber-50 text-amber-700",
  },
  typeColor: { BUDGET: "#2563eb", REVISION: "#a855f7", TRANSFER: "#16a34a", ALLOCATION: "#f59e0b" },

  statusBadge: {
    PENDING: "bg-amber-100 text-amber-700",
    APPROVED: "bg-emerald-100 text-emerald-700",
    REJECTED: "bg-red-100 text-red-700",
    RETURNED: "bg-orange-100 text-orange-700",
    DRAFT: "bg-slate-100 text-slate-600",
  },

  trendColors: { approved: "#16a34a", pending: "#facc15", rejected: "#ef4444" },

  // The four actions: the field the API wants, whether it is required, and the dialog text.
  actions: {
    approve: { label: "Approve", field: "comment", required: false, title: "Approve this request?", placeholder: "Comment (optional)", success: "Request approved!" },
    reject: { label: "Reject", field: "reason", required: true, title: "Reject this request", placeholder: "Why is it rejected?", success: "Request rejected." },
    return: { label: "Return", field: "comment", required: true, title: "Return to the preparer", placeholder: "What should be changed?", success: "Request returned to the preparer." },
    "request-info": { label: "Request Info", field: "comment", required: true, title: "Request more information", placeholder: "What information is needed?", success: "Information requested." },
  },

  note: "Please review the request details, supporting documents and budget impact before approval.",
};

export default budgetApprovalData;
