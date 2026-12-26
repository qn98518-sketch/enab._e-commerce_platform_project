import { includeReviews } from "./reviews";
import type { Pool, PoolClient } from "pg";
import { identity } from "./identity";
import { catalog } from "./catalog";
import { fulfilment } from "./fulfilment";
import { finance } from "./finance";
import { businessViews } from "./business";
import { academy } from "./academy";
import { community } from "./community";
import { monitoring } from "./monitoring";
import spec from "./spec.json";
export type Row = {
  id: string;
  values: string[];
  revision: number;
  review?: number;
  source: string;
  details?: Record<string, string | null>;
};
export type Source = { sql: string; commands?: Record<string, string> };
export const sources: Record<string, Source> = {
  ...catalog,
  ...fulfilment,
  ...finance,
  ...businessViews,
  ...academy,
  ...community,
  ...monitoring,
  ...identity,
};
export const system = new Set([
  "roles",
  "permissions",
  "role-assignments",
  "audit",
  "access-log",
  "sessions",
  "channel-preview",
]);
export async function read(db: Pool | PoolClient, id: string): Promise<Row[]> {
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
    return (
      await db.query("select * from admin_ops.roles order by name")
    ).rows.map((r) => {
      const group = spec.groups.find((g) => g.role === r.name)!;
      return {
        ...format([
          r.name,
          group.label,
          group.id,
          group.label,
          r.active ? "Đang hoạt động" : "Tạm khóa",
        ]),
        source: r.name === "system" ? "system" : "operations",
        id: r.id,
        revision: r.version,
      };
    });
  if (id === "role-assignments")
    return (await read(db, "staff")).map((r) => ({
      ...r,
      values: [
        r.id,
        r.values[1],
        r.values[2],
        r.values[3],
        r.values[4] === "Tạm khóa" ? "Đã thu hồi" : r.values[4],
      ],
    }));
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
        "SELECT public_id as id,actor,staff_id,expires,revoked FROM admin_ops.sessions ORDER BY id DESC LIMIT 500",
      )
    ).rows.map((r) =>
      format([
        String(r.id),
        r.staff_id || r.actor,
        r.actor,
        "Local",
        r.expires.toISOString(),
        r.revoked && r.staff_id
          ? "Đã thu hồi"
          : r.expires > Date.now()
            ? "Đang hoạt động"
            : "Hết hạn",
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
      const details =
        result.fields.at(-2)?.name === "record_details" ? r.pop() : undefined;
      const values = r.map((v) =>
        v == null ? "—" : v instanceof Date ? v.toISOString() : String(v),
      );
      rows.push({ id: values[0], values, revision, details, source: "enab" });
    }
  }
  return includeReviews(db, id, rows);
}
