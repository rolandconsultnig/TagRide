const currency = import.meta.env.VITE_CURRENCY || "NGN";
const locale = import.meta.env.VITE_LOCALE || "en-NG";
const currencyFormatter = new Intl.NumberFormat(locale, {
  style: "currency",
  currency,
  maximumFractionDigits: 2,
});

export function formatCurrency(amount) {
  const value = Number(amount);
  return Number.isFinite(value) ? currencyFormatter.format(value) : "—";
}
