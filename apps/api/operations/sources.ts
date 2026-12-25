import type { Pool } from "pg";
import { identity } from "./identity";
import { catalog } from "./catalog";
import { fulfilment } from "./fulfilment";
import { finance } from "./finance";
import { businessViews } from "./business";
import { academy } from "./academy";
import { community } from "./community";
import spec from "./spec.json";
export type Row = {
  id: string;
  values: string[];
  revision: number;
  source: string;
};
export type Source = { sql: string; commands?: Record<string, string> };
export const sources: Record<string, Source> = {
  ...catalog,
  ...fulfilment,
  ...finance,
  ...businessViews,
  ...academy,
  ...community,
  ...identity,
};
export const system = new Set([
  "staff",
  "roles",
  "permissions",
  "role-assignments",
  "audit",
  "access-log",
  "sessions",
  "channel-preview",
]);
export async function read(db: Pool, id: string): Promise<Row[]> {
  const format = (values: string[]): Row => ({
    id: values[0],
    values,
    revision: 0,
    source: "system",
  });
  if (id === "permissions")
    return spec.screens.map((s) =>
      format([
        s.id,
        Object.entries(s.permissions)
          .filter(([, p]) => p.length)
          .map(([r, p]) => r + " " + p.join("/"))
          .join(", "),
      ]),
    );
  if (id === "roles")
    return spec.groups.map((g) =>
      format([g.role, g.label, g.id, g.label, "Đang hoạt động"]),
    );
  if (id === "staff" || id === "role-assignments")
    return spec.groups.map((g) =>
      format([g.id, g.label, g.role, g.id, "Đang hoạt động"]),
    );
  if (id === "audit" || id === "access-log")
    return (
      await db.query(
        "SELECT * FROM admin_ops.audit WHERE access=$1 ORDER BY id DESC LIMIT 500",
        [id === "access-log"],
      )
    ).rows.map((r) =>
      format([
        r.id + " · " + r.at.toISOString(),
        r.actor,
        r.target,
        r.action + " · " + r.reason,
        r.result,
      ]),
    );
  if (id === "sessions")
    return (
      await db.query(
        "SELECT id,actor,expires FROM admin_ops.sessions ORDER BY id DESC LIMIT 500",
      )
    ).rows.map((r) =>
      format([
        String(r.id),
        r.actor,
        r.actor,
        "Local",
        r.expires.toISOString(),
        r.expires > Date.now() ? "Đang hoạt động" : "Hết hạn",
      ]),
    );
  const rows: Row[] = (
    await db.query(
      "SELECT id,cells as values,revision,'operations' as source FROM admin_ops.records WHERE screen=$1 ORDER BY updated DESC",
      [id],
    )
  ).rows;
  const source = Object.hasOwn(sources, id) ? sources[id] : undefined;
  if (source) {
    const result = await db.query({ text: source.sql, rowMode: "array" });
    for (const r of result.rows) {
      const revision =
        result.fields.at(-1)?.name === "rev" ? Number(r.pop()) : 0;
      const values = r.map((v) =>
        v == null ? "—" : v instanceof Date ? v.toISOString() : String(v),
      );
      rows.push({ id: values[0], values, revision, source: "enab" });
    }
  }
  return rows;
}
