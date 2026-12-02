// The form's dropdown texts, so the view shows "Tube Well" and not the saved code "tube-well".
// A value that is not listed (older records saved the text itself) shows as saved.
export const FIELD_PLANTING_LABELS = {
  plantingSeason: { spring: "Spring", summer: "Summer", monsoon: "Monsoon", winter: "Winter" },
  plantingMethod: { manual: "Manual", mechanical: "Mechanical", mixed: "Mixed" },
  plantSource: { "own-nursery": "Own Nursery", "central-nursery": "Central Nursery", external: "External Supplier" },
  cloneVariety: { bt1: "BT-1", bt2: "BT-2", bt3: "BT-3", tv1: "TV-1", tv23: "TV-23" },
  plantType: { seedling: "Seedling", clonal: "Clonal", grafted: "Grafted" },
  soilType: { loamy: "Loamy", clay: "Clay", sandy: "Sandy", silty: "Silty" },
  drainage: { excellent: "Excellent", good: "Good", average: "Average", poor: "Poor" },
  irrigationSource: { "tube-well": "Tube Well", river: "River", canal: "Canal", pond: "Pond", "rain-water": "Rain Water Harvesting" },
  irrigationMethod: { sprinkler: "Sprinkler", drip: "Drip Irrigation", flood: "Flood Irrigation", manual: "Manual" },
  basalFertilizer: { "npk-50": "NPK 50:50:50 - 20 Kg", "npk-40": "NPK 40:40:40 - 25 Kg", dap: "DAP - 25 Kg", urea: "Urea - 20 Kg" },
  shadeTreeSpecies: { grevillea: "Grevillea Robusta", albizia: "Albizia", acacia: "Acacia", gliricidia: "Gliricidia" },
  fieldOfficer: { faruk: "Md. Faruk Hossain", kamrul: "Md. Kamrul Hasan", rakib: "Md. Rakib Hasan", saiful: "Md. Saiful Islam" },
  assistantSupervisor: { faruk: "Md. Faruk Hossain", kamrul: "Md. Kamrul Hasan", rakib: "Md. Rakib Hasan", saiful: "Md. Saiful Islam" },
  labourSource: { local: "Local", permanent: "Permanent", seasonal: "Seasonal", contract: "Contract" },
};

// The dropdown text of a saved value ("-" when empty).
export const fieldPlantingText = (key, value) => (value === null || value === undefined || value === "" ? "-" : FIELD_PLANTING_LABELS[key]?.[value] ?? value);
