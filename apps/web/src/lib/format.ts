const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
export const formatMoney = (n: number) => money.format(n);
export const formatPct = (r: number) => `${Math.round(r * 100)}%`;
export const formatDate = (iso: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", opts);
export const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function describeSchedule(h: { kind: string; schedule: { type: string; days?: number[]; timesPerWeek?: number }; target: number; unit: string | null }) {
  if (h.kind === "quit") return "Stay clean every day";
  const amount = h.target > 1 ? `${h.target} ${h.unit ?? ""}`.trim() + " · " : "";
  const s = h.schedule;
  if (s.type === "days") return amount + (s.days ?? []).slice().sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => WEEKDAY_NAMES[d]).join(", ");
  if (s.type === "weekly") return amount + `${s.timesPerWeek}× a week`;
  return amount + "Every day";
}
