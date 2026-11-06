const inr = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function rupeesToPaise(value) {
  if (value === null || value === undefined || value === "") return 0;
  const clean = String(value).replace(/[₹,\s]/g, "");
  const n = Number(clean);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

export function paiseToRupees(paise) {
  return (Number(paise) || 0) / 100;
}

export function money(paise) {
  return inr.format(paiseToRupees(paise));
}

export function inrMoney(paise) {
  return `₹${money(paise)}`;
}

export function paiseInput(paise) {
  return paiseToRupees(paise).toFixed(2);
}

export function percentOf(paise, percent) {
  return Math.round((Number(paise) || 0) * (Number(percent) || 0) / 100);
}
