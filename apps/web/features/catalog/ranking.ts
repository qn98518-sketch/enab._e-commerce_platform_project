import type { Product } from "./model";

export function byPublication(items: Product[]) {
  return items
    .filter((p) => p.publishedAt && Number.isFinite(Date.parse(p.publishedAt)))
    .sort((a, b) => Date.parse(b.publishedAt!) - Date.parse(a.publishedAt!));
}

function validDay(value: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

// Don't compare partial reports, different periods or lifetime "sold" values.
export function salesPeriod(items: Product[]) {
  const period = items[0]?.eligibleSales;
  if (!period) return null;
  const { from, through } = period;
  if (
    !validDay(from) ||
    !validDay(through) ||
    from > through ||
    Date.parse(through + "T00:00:00+07:00") > Date.now() ||
    !items.every(
      ({ eligibleSales: s }) => s && s.from === from && s.through === through,
    ) ||
    !items.some((p) => p.eligibleSales!.units > 0)
  )
    return null;
  const date = (day: string) => day.split("-").reverse().join("/");
  return date(from) + " – " + date(through);
}

export function bySales(items: Product[]) {
  return items
    .filter((p) => (p.eligibleSales?.units ?? 0) > 0)
    .sort((a, b) => b.eligibleSales!.units - a.eligibleSales!.units);
}
