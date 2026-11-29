// The monthly split of a budget line, the same way the server works it out (rupai-backend budgets.ts), so the
// forms can show it before saving.

export const round2 = (value) => Math.round(value * 100) / 100;

// The 12 % of a method: Equal = 8.33 % a month (December the rest), Seasonal = the Budget Settings %.
export const methodPercents = (method, seasonal) => {
  if (method === "SEASONAL" && seasonal?.length === 12) return seasonal.map(Number);
  const each = Math.floor((100 / 12) * 100) / 100;
  return [...Array(11).fill(each), round2(100 - each * 11)];
};

// 12 amounts from the %: whole taka, December takes what rounding left.
export const monthAmounts = (amount, percents) => {
  const out = percents.slice(0, 11).map((percent) => Math.round((amount * (Number(percent) || 0)) / 100));
  out.push(round2(amount - out.reduce((sum, value) => sum + value, 0)));
  return out;
};

export const percentTotal = (percents) => round2(percents.reduce((sum, value) => sum + (Number(value) || 0), 0));
