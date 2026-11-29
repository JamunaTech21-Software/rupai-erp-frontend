// Budget Settings (RP1-240): labels only. Every value and dropdown list comes from the API.
const budgetSettingsData = {
  title: "Budget Settings",
  subtitle: "Configure budget control rules, approval workflow, thresholds, forecast methods and allocation settings.",

  // The tabs of the design, in its order; each one scrolls to its section.
  tabs: [
    { id: "general", label: "General", icon: "Settings" },
    { id: "control", label: "Budget Control", icon: "Shield" },
    { id: "approval", label: "Approval Workflow", icon: "Network" },
    { id: "threshold", label: "Threshold & Alerts", icon: "Bell" },
    { id: "forecast", label: "Forecast", icon: "BarChart3" },
    { id: "allocation", label: "Allocation", icon: "Layers" },
    { id: "numbering", label: "Numbering", icon: "Hash" },
    { id: "integration", label: "Integration", icon: "Link2" },
  ],

  controlToggles: [
    { key: "enforceBudgetLimit", label: "Enforce budget limit (block expense if exceeds)" },
    { key: "includeCommitment", label: "Include commitment in budget utilization" },
    { key: "requireBudgetCheck", label: "Require budget check for PR / PO / Expense" },
    { key: "approvedBudgetOnly", label: "Allow only approved budget for expense posting" },
    { key: "allowOverspending", label: "Allow temporary overspending (with approval)" },
  ],

  forecastToggles: [
    { key: "forecastIncludeCommitment", label: "Include commitment in forecast" },
    { key: "considerSeasonal", label: "Consider seasonal variation (if defined)" },
    { key: "allowManualForecast", label: "Allow manual forecast adjustment" },
  ],

  allocationToggles: [
    { key: "allowManualAllocation", label: "Allow manual adjustment of monthly allocation" },
    { key: "carryForward", label: "Carry forward unutilized monthly allocation", hint: "An unused part of a month's allocation moves to the next month." },
    { key: "autoRedistribute", label: "Auto redistribute remaining allocation" },
  ],

  // Left column of Integration & Options: not connected to anything yet (the API says so in integrationStatus).
  integrationToggles: [
    { key: "integratePurchaseRequisition", label: "Integrate with Purchase Requisition (PR)" },
    { key: "integratePurchaseOrder", label: "Integrate with Purchase Order (PO)" },
    { key: "integrateAccountsPayable", label: "Integrate with Expense / Accounts Payable" },
    { key: "syncAccountingGl", label: "Sync approved budget to accounting (GL)" },
  ],
  optionToggles: [
    { key: "auditTrail", label: "Maintain budget audit trail (all changes)", always: true },
    { key: "allowRevisionAfterPartial", label: "Allow budget revision after partial utilization" },
    { key: "lockApprovedBudget", label: "Lock approved budget (no edit, only revision)" },
    { key: "emailNotifications", label: "Send email notification for approvals and alerts", integration: true },
  ],

  resetTitle: "Reset to default?",
  resetMessage: "Every budget setting goes back to its default value. When approval is on, the reset waits for approval.",
};

export default budgetSettingsData;
