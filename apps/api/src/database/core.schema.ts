import {
  pgTable,
  uuid,
  text,
  timestamp,
  primaryKey,
  index,
  pgEnum,
  boolean,
  jsonb,
} from "drizzle-orm/pg-core";
const id = () => uuid("id").defaultRandom().primaryKey();
const created = () =>
  timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
export const users = pgTable("users", {
  id: id(),
  createdAt: created(),
  verifiedEmail: text("verified_email").unique(),
  supportAgent: boolean("support_agent").notNull().default(false),
});
export const stores = pgTable("stores", {
  id: id(),
  name: text("name").notNull(),
  salesEnabled: boolean("sales_enabled").notNull().default(true),
  createdAt: created(),
});
export const role = pgEnum("store_role", ["owner", "staff"]);
export const memberships = pgTable(
  "memberships",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    storeId: uuid("store_id")
      .notNull()
      .references(() => stores.id),
    role: role("role").notNull(),
    createdAt: created(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.storeId] }),
    index("membership_store").on(t.storeId),
  ],
);
export const sessions = pgTable(
  "local_sessions",
  {
    digest: text("digest").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: created(),
  },
  (t) => [index("session_user").on(t.userId)],
);
export const audits = pgTable(
  "audit_events",
  {
    id: id(),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => users.id),
    action: text("action").notNull(),
    result: text("result").notNull().default("success"),
    targetId: uuid("target_id"),
    targetType: text("target_type"),
    before: jsonb("before_data"),
    after: jsonb("after_data"),
    reason: text("reason"),
    requestId: uuid("request_id").notNull(),
    createdAt: created(),
  },
  (t) => [
    index("audit_actor_time").on(t.actorId, t.createdAt),
    index("audit_events_request_idx").on(t.requestId),
    index("audit_target").on(t.targetType, t.targetId, t.createdAt),
  ],
);
