CREATE TABLE "fraud_flags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rule_key" varchar(64) NOT NULL,
	"severity" varchar(16) DEFAULT 'MEDIUM' NOT NULL,
	"subject_user_id" uuid NOT NULL,
	"evidence_summary" text NOT NULL,
	"metrics" jsonb NOT NULL,
	"status" varchar(24) DEFAULT 'OPEN' NOT NULL,
	"reviewed_by_user_id" uuid,
	"decision_note" text,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fraud_flags" ADD CONSTRAINT "fraud_flags_subject_user_id_users_id_fk" FOREIGN KEY ("subject_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fraud_flags" ADD CONSTRAINT "fraud_flags_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "fraud_flags_open_rule_user_unique_idx" ON "fraud_flags" USING btree ("rule_key","subject_user_id") WHERE "fraud_flags"."status" = 'OPEN';--> statement-breakpoint
CREATE INDEX "fraud_flags_status_created_idx" ON "fraud_flags" USING btree ("status","created_at");