import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  boolean,
  index,
  pgEnum,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { users, stores } from "./core.schema";
const id = () => uuid("id").defaultRandom().primaryKey();
const actor = (name: string) =>
  uuid(name)
    .notNull()
    .references(() => users.id);
const store = () =>
  uuid("store_id")
    .notNull()
    .references(() => stores.id);
const time = (name: string) => timestamp(name, { withTimezone: true });
const created = () => time("created_at").defaultNow().notNull();

export const preferences = pgTable("seller_preferences", {
  userId: actor("user_id").primaryKey(),
  simple: boolean("simple").notNull(),
});
export const drafts = pgTable(
  "seller_drafts",
  {
    id: id(),
    storeId: store(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    alt: text("alt").notNull().default(""),
    revision: integer("revision").default(1).notNull(),
    createdAt: created(),
    completedAt: time("completed_at"),
  },
  (t) => [index("drafts_by_store").on(t.storeId)],
);
export const scope = pgEnum("draft_scope", ["view", "edit"]);
// A delegation has exactly one invitation and one scope. State derives from timestamps.
export const delegations = pgTable(
  "delegations",
  {
    id: id(),
    draftId: uuid("draft_id")
      .notNull()
      .references(() => drafts.id),
    ownerId: actor("owner_id"),
    email: text("recipient_email").notNull(),
    supporterId: uuid("supporter_id").references(() => users.id),
    permission: scope("permission").notNull(),
    days: integer("days").notNull(),
    tokenHash: text("token_hash").unique(),
    createdAt: created(),
    inviteUntil: time("invite_until").notNull(),
    acceptedAt: time("accepted_at"),
    expiresAt: time("expires_at"),
    revokedAt: time("revoked_at"),
    completedAt: time("completed_at"),
  },
  (t) => [
    index("by_draft").on(t.draftId, t.supporterId),
    index("by_owner").on(t.ownerId, t.createdAt),
    check("valid_duration", sql`${t.days} between 1 and 365`),
    check(
      "valid_acceptance",
      sql`(${t.acceptedAt} is null and ${t.supporterId} is null and ${t.expiresAt} is null) or (${t.acceptedAt} is not null and ${t.supporterId} is not null and ${t.expiresAt} is not null and ${t.tokenHash} is null)`,
    ),
  ],
);
export const ticketStatus = pgEnum("ticket_status", [
  "open",
  "answered",
  "closed",
]);
export const tickets = pgTable(
  "support_tickets",
  {
    id: id(),
    requesterId: actor("requester_id"),
    storeId: store(),
    category: text("category").notNull(),
    description: text("description").notNull(),
    status: ticketStatus("status").notNull().default("open"),
    createdAt: created(),
    updatedAt: time("updated_at").defaultNow().notNull(),
  },
  (t) => [index("tickets_by_user").on(t.requesterId, t.updatedAt)],
);
export const replies = pgTable(
  "ticket_replies",
  {
    id: id(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => tickets.id),
    authorId: actor("author_id"),
    message: text("message").notNull(),
    status: ticketStatus("status").notNull(),
    createdAt: created(),
  },
  (t) => [index("thread").on(t.ticketId, t.createdAt)],
);
