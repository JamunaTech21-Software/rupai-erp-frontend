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

// What the login came from, read from the browser's user agent: "Windows PC", "iPhone", "Samsung SM-A525F"...
// Only some Android browsers send the model (Chrome hides it as "K"); without it: "Android Phone" / "Android Tablet".
// The device's own name ("Rahim's Laptop") is never sent by a browser.
export const deviceName = ({ userAgent, deviceType }) => {
  const ua = userAgent ?? "";
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Android/.test(ua)) {
    const part = /Android[^;)]*;\s*(?:[a-z]{2}-[a-z]{2};\s*)?([^;)]+)/i.exec(ua)?.[1] ?? "";
    const model = part.replace(/\s*Build\/.*$/, "").trim();
    if (model && !/^(K|Mobile|Tablet|wv|U|rv:.*)$/i.test(model)) return /^SM-/.test(model) ? `Samsung ${model}` : model;
    return deviceType === "TABLET" ? "Android Tablet" : "Android Phone";
  }
  if (/Windows/.test(ua)) return "Windows PC";
  if (/Macintosh/.test(ua)) return "Mac";
  if (/CrOS/.test(ua)) return "Chromebook";
  if (/Linux/.test(ua)) return "Linux PC";
  return "Unknown device";
};
