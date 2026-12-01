// Budget Transfer (RP1-262, design 7): labels and colours only. Every number and list comes from the API (RP1-261).
const budgetTransferData = {
  title: "Budget Transfer",
  listTitle: "Budget Transfers",
  subtitle: "Transfer approved budget from one budget head to another within the same financial year, estate and department.",
  listPath: "/budget-transfer",
  formPath: "/budget-transfer/form",
  docType: "TRANSFER",

  listColumns: [
    { key: "sl", label: "SL" },
    { key: "code", label: "Transfer Code" },
    { key: "date", label: "Transfer Date" },
    { key: "fy", label: "Financial Year" },
    { key: "estate", label: "Estate", left: true },
    { key: "department", label: "Department", left: true },
    { key: "title", label: "Title", left: true },
    { key: "from", label: "From", left: true },
    { key: "to", label: "To", left: true },
    { key: "amount", label: "Amount (৳)", right: true },
    { key: "status", label: "Status" },
    { key: "actions", label: "Actions" },
  ],

  statusBadge: {
    DRAFT: "bg-blue-50 text-blue-700",
    PENDING: "bg-amber-100 text-amber-700",
    RETURNED: "bg-orange-100 text-orange-700",
    APPROVED: "bg-emerald-100 text-emerald-700",
    REJECTED: "bg-red-100 text-red-700",
  },
  // Draft, Returned and Rejected transfers can be deleted; Pending and Approved cannot.
  deletable: ["DRAFT", "RETURNED", "REJECTED"],
};

export default budgetTransferData;
