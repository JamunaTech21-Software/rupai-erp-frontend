// Budget Dashboard (RP1-268, design 1): labels and colours only. Every number and list comes from the API (RP1-267).
const budgetDashboardData = {
  title: "Budget Dashboard",
  path: "/budget-dashboard",

  // Create Budget menu.
  createLinks: [
    { label: "Annual Budget Planning", path: "/budget-planning/form" },
    { label: "Budget Entry", path: "/budget-entry" },
    { label: "Add Department Budget", path: "/budget-department/new" },
  ],
  categories: [
    { value: "ALL", label: "All (OPEX & CAPEX)" },
    { value: "OPEX", label: "OPEX" },
    { value: "CAPEX", label: "CAPEX" },
  ],

  budgetColor: "#22c55e",
  actualColor: "#2563eb",
  trendColor: "#16a34a",
  departmentColors: ["#16a34a", "#2563eb", "#facc15", "#a855f7", "#f472b6", "#cbd5e1", "#0ea5e9", "#f97316"],

  // Utilization bar colour by level.
  levelBar: {
    OK: "bg-emerald-500",
    WARNING: "bg-amber-400",
    CRITICAL: "bg-orange-500",
    OVER_BUDGET: "bg-red-500",
    NO_BUDGET: "bg-slate-300",
  },
  levelPill: {
    OK: "bg-emerald-100 text-emerald-700",
    WARNING: "bg-amber-100 text-amber-700",
    CRITICAL: "bg-orange-100 text-orange-700",
    OVER_BUDGET: "bg-red-100 text-red-700",
    NO_BUDGET: "bg-slate-100 text-slate-600",
  },
  alertDot: {
    danger: "bg-red-500",
    warning: "bg-orange-500",
    caution: "bg-amber-400",
    info: "bg-blue-500",
  },
};

export default budgetDashboardData;
