type HistoryEntry = {
  details: {
    revision?: number;
    previous?: { id?: string; revision?: number; details?: unknown };
    evidenceIds?: string[];
  };
};

const labels = {
  name: "Tên chủ thể",
  representative: "Người đại diện",
  scope: "Phạm vi",
  expires: "Hạn ủy quyền",
  description: "Mô tả",
  priority: "Đề nghị ưu tiên",
};

const value = (v: unknown) =>
  typeof v === "boolean"
    ? v
      ? "Có"
      : "Không"
    : typeof v === "string" && v.trim()
      ? v === "sell"
        ? "Bán hàng"
        : v
      : "—";

export function sellerChanges(
  id: string,
  revision: number,
  current: object,
  events: HistoryEntry[],
) {
  const snapshots = events
    .map((e) => e.details.previous)
    .filter(
      (p) =>
        p?.id === id &&
        p.details &&
        typeof p.details === "object" &&
        Number.isInteger(p.revision) &&
        p.revision! < revision,
    )
    .sort((a, b) => b!.revision! - a!.revision!);
  const previous = snapshots[0];
  const submissions = events
    .map((e) => e.details)
    .filter(
      (d) =>
        Array.isArray(d.evidenceIds) &&
        Number.isInteger(d.revision) &&
        d.revision! <= revision,
    )
    .sort((a, b) => b.revision! - a.revision!);
  const [latest, older] = submissions;
  const changes = previous
    ? Object.entries(labels).flatMap(([key, label]) => {
        const before = value(
          (previous.details as Record<string, unknown>)[key],
        );
        const after = value((current as Record<string, unknown>)[key]);
        return before === after ? [] : [{ label, before, after }];
      })
    : [];
  const evidence =
    latest && older
      ? {
          added: latest.evidenceIds!.filter(
            (x) => !older.evidenceIds!.includes(x),
          ).length,
          removed: older.evidenceIds!.filter(
            (x) => !latest.evidenceIds!.includes(x),
          ).length,
        }
      : undefined;
  return { previous: previous?.revision, changes, evidence };
}
