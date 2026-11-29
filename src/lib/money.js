// Taka amounts the way the budget designs show them.

const isBlank = (value) => value === null || value === undefined || value === "" || Number.isNaN(Number(value));

// "5,00,00,000": lakh / crore grouping, whole taka.
export const takaDigits = (value) => (isBlank(value) ? "-" : Math.round(Number(value)).toLocaleString("en-IN"));

// "৳5,00,00,000".
export const taka = (value) => (isBlank(value) ? "-" : `৳${takaDigits(value)}`);

// "৳12.50 Cr", "৳45.00 Lakh", else the full amount.
export const takaShort = (value) => {
  if (isBlank(value)) return "-";
  const amount = Number(value);
  const size = Math.abs(amount);
  if (size >= 1e7) return `৳${(amount / 1e7).toFixed(2)} Cr`;
  if (size >= 1e5) return `৳${(amount / 1e5).toFixed(2)} Lakh`;
  return taka(amount);
};

// "3.50 Cr": crores without the sign, for tables whose header already says (৳).
export const crore = (value) => (isBlank(value) ? "-" : `${(Number(value) / 1e7).toFixed(2)} Cr`);
