// Department Budget (RP1-250): labels and colours only. Every number and list comes from the API.
const departmentBudgetData = {
  title: "Department Budget",
  subtitle: "Plan, allocate and manage budget department-wise with budget heads and monthly distribution.",
  listPath: "/budget-department",
  newPath: "/budget-department/new",
  entryPath: "/budget-entry", // View / Edit of a saved department budget (RP1-247 form)

  form: {
    title: "Add Department Budget",
    subtitle: "Create a new budget allocation for a department with annual amount and monthly distribution.",
  },

  monthShort: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  monthNames: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],

  // Donut colour per department, as in the design.
  departmentColor: {
    AGRICULTURE: "#16a34a",
    FACTORY: "#2563eb",
    HR_LABOUR: "#facc15",
    ENGINEERING: "#8b5cf6",
    ADMINISTRATION: "#f472b6",
    ESTATE_OPERATIONS: "#9ca3af",
  },
  fallbackColors: ["#0ea5e9", "#f97316", "#14b8a6", "#e11d48"],
  opexColor: "#22c55e",
  capexColor: "#c084fc",

  categoryPill: {
    OPEX: "bg-emerald-100 text-emerald-700",
    CAPEX: "bg-violet-100 text-violet-700",
  },
  statusBadge: {
    DRAFT: "bg-blue-50 text-blue-700",
    PENDING: "bg-amber-100 text-amber-700",
    RETURNED: "bg-orange-100 text-orange-700",
    APPROVED: "bg-emerald-100 text-emerald-700",
    REJECTED: "bg-red-100 text-red-700",
  },
};

export default departmentBudgetData;
