// Annual Budget Planning (RP1-244): labels only. Every number and list comes from the API.
const annualBudgetData = {
  title: "Annual Budget Planning",
  listTitle: "Annual Budgets",
  subtitle: "Create and manage annual budget (OPEX & CAPEX) for estate, department and division with monthly allocation.",
  listPath: "/budget-planning",
  formPath: "/budget-planning/form",

  columns: [
    { key: "sl", label: "SL" },
    { key: "code", label: "Budget Code" },
    { key: "name", label: "Budget Name" },
    { key: "fy", label: "Financial Year" },
    { key: "estate", label: "Estate" },
    { key: "category", label: "Category" },
    { key: "total", label: "Total Budget (৳)", right: true },
    { key: "status", label: "Status", center: true },
    { key: "actions", label: "Actions", center: true },
  ],

  statusBadge: {
    DRAFT: "bg-blue-50 text-blue-700",
    PENDING: "bg-amber-100 text-amber-700",
    RETURNED: "bg-orange-100 text-orange-700",
    APPROVED: "bg-emerald-100 text-emerald-700",
    REJECTED: "bg-red-100 text-red-700",
  },
  statusDot: {
    DRAFT: "bg-blue-600",
    PENDING: "bg-amber-500",
    RETURNED: "bg-orange-500",
    APPROVED: "bg-emerald-600",
    REJECTED: "bg-red-600",
  },
  categoryPill: {
    OPEX: "bg-emerald-100 text-emerald-700",
    CAPEX: "bg-violet-100 text-violet-700",
  },

  monthNames: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};

export default annualBudgetData;
