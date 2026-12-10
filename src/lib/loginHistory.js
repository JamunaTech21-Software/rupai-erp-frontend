// RP1-309 helpers shared by the Login History page and My Profile → My login history.

// "09/12/2026, 12:43 PM" in Dhaka time; "-" when empty.
export const dateTime = (iso) =>
  iso
    ? new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Dhaka", day: "2-digit", month: "2-digit", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true })
    : "-";

// Minutes → "45 min", "2 h 5 min", "1 d 3 h".
export const duration = (minutes) => {
  if (minutes === null || minutes === undefined) return "-";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
  return hours % 24 ? `${Math.floor(hours / 24)} d ${hours % 24} h` : `${Math.floor(hours / 24)} d`;
};

export const STATUS_STYLE = {
  ACTIVE: "bg-emerald-100 text-emerald-700",
  LOGOUT: "bg-slate-100 text-slate-600",
  EXPIRED: "bg-amber-100 text-amber-700",
  FORCED: "bg-orange-100 text-orange-700",
  FAILED: "bg-red-100 text-red-600",
};

export const RESULT_STYLE = {
  SUCCESS: "text-emerald-700",
  FAILED: "text-red-600",
};

export const or = (value) => (value === null || value === undefined || value === "" ? "-" : value);
