CREATE TYPE "public"."draft_scope" AS ENUM('view', 'edit');--> statement-breakpoint
CREATE TYPE "public"."ticket_status" AS ENUM('open', 'answered', 'closed');--> statement-breakpoint
CREATE TABLE "delegations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"draft_id" uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"recipient_email" text NOT NULL,
	"supporter_id" uuid,
	"permission" "draft_scope" NOT NULL,
	"days" integer NOT NULL,
	"token_hash" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"invite_until" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	CONSTRAINT "delegations_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "valid_duration" CHECK ("delegations"."days" between 1 and 365),
	CONSTRAINT "valid_acceptance" CHECK (("delegations"."accepted_at" is null and "delegations"."supporter_id" is null and "delegations"."expires_at" is null) or ("delegations"."accepted_at" is not null and "delegations"."supporter_id" is not null and "delegations"."expires_at" is not null and "delegations"."token_hash" is null))
);
--> statement-breakpoint
CREATE TABLE "seller_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"alt" text DEFAULT '' NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "seller_preferences" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"simple" boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ticket_replies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ticket_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"message" text NOT NULL,
	"status" "ticket_status" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "support_tickets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"requester_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"category" text NOT NULL,
	"description" text NOT NULL,
	"status" "ticket_status" DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "audit_events" ADD COLUMN "target_id" uuid;--> statement-breakpoint
ALTER TABLE "audit_events" ADD COLUMN "target_type" text;--> statement-breakpoint
ALTER TABLE "audit_events" ADD COLUMN "before_data" jsonb;--> statement-breakpoint
ALTER TABLE "audit_events" ADD COLUMN "after_data" jsonb;--> statement-breakpoint
ALTER TABLE "audit_events" ADD COLUMN "reason" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "verified_email" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "support_agent" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "delegations" ADD CONSTRAINT "delegations_draft_id_seller_drafts_id_fk" FOREIGN KEY ("draft_id") REFERENCES "public"."seller_drafts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delegations" ADD CONSTRAINT "delegations_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delegations" ADD CONSTRAINT "delegations_supporter_id_users_id_fk" FOREIGN KEY ("supporter_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seller_drafts" ADD CONSTRAINT "seller_drafts_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seller_preferences" ADD CONSTRAINT "seller_preferences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_replies" ADD CONSTRAINT "ticket_replies_ticket_id_support_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."support_tickets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_replies" ADD CONSTRAINT "ticket_replies_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_requester_id_users_id_fk" FOREIGN KEY ("requester_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "by_draft" ON "delegations" USING btree ("draft_id","supporter_id");--> statement-breakpoint
CREATE INDEX "by_owner" ON "delegations" USING btree ("owner_id","created_at");--> statement-breakpoint
CREATE INDEX "drafts_by_store" ON "seller_drafts" USING btree ("store_id");--> statement-breakpoint
CREATE INDEX "thread" ON "ticket_replies" USING btree ("ticket_id","created_at");--> statement-breakpoint
CREATE INDEX "tickets_by_user" ON "support_tickets" USING btree ("requester_id","updated_at");--> statement-breakpoint
CREATE INDEX "audit_target" ON "audit_events" USING btree ("target_type","target_id","created_at");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_verified_email_unique" UNIQUE("verified_email");
--> statement-breakpoint
GRANT SELECT(id,verified_email,support_agent) ON users TO enab_app;
--> statement-breakpoint
GRANT SELECT ON audit_events TO enab_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON seller_preferences, seller_drafts, delegations, support_tickets, ticket_replies TO enab_app;
--> statement-breakpoint
GRANT UPDATE(simple) ON seller_preferences TO enab_app;
--> statement-breakpoint
GRANT UPDATE(name,description,alt,revision,completed_at) ON seller_drafts TO enab_app;
--> statement-breakpoint
GRANT UPDATE(supporter_id,token_hash,accepted_at,expires_at,revoked_at,completed_at) ON delegations TO enab_app;
--> statement-breakpoint
GRANT UPDATE(status,updated_at) ON support_tickets TO enab_app;
