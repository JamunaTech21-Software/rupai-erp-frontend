// Budget Entry (RP1-247): labels only. Every number and list comes from the API.
const budgetEntryData = {
  title: "Budget Entry",
  subtitle: "Add or edit budget head with annual amount and monthly allocation.",
  path: "/budget-entry",
  // Back to List is the Department Budget page (RP1-250). Until that page is built the button stays hidden and a
  // save starts a new entry instead of going to the list.
  listPath: "/budget-department",
  listReady: false,

  monthShort: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  monthNames: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  // Twelve greens and accents for the donut, January first (as in the design).
  monthColors: ["#16a34a", "#facc15", "#86efac", "#60a5fa", "#c084fc", "#f472b6", "#2563eb", "#22c55e", "#d6b36a", "#166534", "#d8b4fe", "#a855f7"],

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

export default budgetEntryData;
