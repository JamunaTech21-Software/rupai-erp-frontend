// Monthly Allocation (RP1-253): labels and colours only. Every number and list comes from the API.
const monthlyAllocationData = {
  title: "Monthly Allocation",
  subtitle: "Distribute approved annual budget into monthly allocation by department and budget head.",
  path: "/budget-monthly-allocation",
  docType: "ALLOCATION",

  monthShort: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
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
  // A saved allocation in one of these states opens with the budget (a newer one replaces an approved or rejected one).
  openStatuses: ["DRAFT", "RETURNED", "PENDING"],
};

export default monthlyAllocationData;
