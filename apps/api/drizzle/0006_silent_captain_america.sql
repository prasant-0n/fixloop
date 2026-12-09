CREATE TABLE "idempotency_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"idempotency_key" varchar(128) NOT NULL,
	"actor_user_id" uuid NOT NULL,
	"method_path" varchar(180) NOT NULL,
	"request_hash" varchar(64) NOT NULL,
	"status" varchar(24) NOT NULL,
	"response_status" integer,
	"response_body" jsonb,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "change_order_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"change_order_id" uuid NOT NULL,
	"item_type" varchar(24) NOT NULL,
	"description" varchar(240) NOT NULL,
	"quantity" numeric(10, 2) DEFAULT '1.00' NOT NULL,
	"unit_price_inr" numeric(12, 2) NOT NULL,
	"line_total_inr" numeric(12, 2) NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "change_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(24) NOT NULL,
	"quotation_id" uuid NOT NULL,
	"booking_id" uuid,
	"repair_request_id" uuid NOT NULL,
	"proposed_by_user_id" uuid NOT NULL,
	"status" varchar(24) DEFAULT 'PROPOSED' NOT NULL,
	"reason_code" varchar(64) DEFAULT 'SCOPE_CHANGE_ADDITIONAL_WORK' NOT NULL,
	"title" varchar(180) NOT NULL,
	"justification" text NOT NULL,
	"currency" char(3) DEFAULT 'INR' NOT NULL,
	"additional_subtotal_inr" numeric(12, 2) NOT NULL,
	"additional_tax_inr" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"additional_total_inr" numeric(12, 2) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"decision_note" varchar(300),
	"responded_by_user_id" uuid,
	"responded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "change_orders_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "quotation_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"quotation_id" uuid NOT NULL,
	"item_type" varchar(24) NOT NULL,
	"description" varchar(240) NOT NULL,
	"quantity" numeric(10, 2) DEFAULT '1.00' NOT NULL,
	"unit_price_inr" numeric(12, 2) NOT NULL,
	"line_total_inr" numeric(12, 2) NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quotations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(24) NOT NULL,
	"repair_request_id" uuid NOT NULL,
	"technician_id" uuid,
	"organization_id" uuid,
	"created_by_user_id" uuid NOT NULL,
	"parent_quotation_id" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"status" varchar(32) DEFAULT 'DRAFT' NOT NULL,
	"currency" char(3) DEFAULT 'INR' NOT NULL,
	"visit_fee_inr" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"labour_subtotal_inr" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"parts_subtotal_inr" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"discount_inr" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"tax_inr" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"total_inr" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"warranty_days" integer DEFAULT 30 NOT NULL,
	"warranty_terms" varchar(400) NOT NULL,
	"scope_notes" text NOT NULL,
	"revision_note" varchar(400),
	"decision_reason" varchar(300),
	"proposed_start_at" timestamp with time zone,
	"proposed_end_at" timestamp with time zone,
	"valid_until" timestamp with time zone NOT NULL,
	"accepted_snapshot" jsonb,
	"submitted_at" timestamp with time zone,
	"accepted_at" timestamp with time zone,
	"rejected_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quotations_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "change_order_items" ADD CONSTRAINT "change_order_items_change_order_id_change_orders_id_fk" FOREIGN KEY ("change_order_id") REFERENCES "public"."change_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "change_orders" ADD CONSTRAINT "change_orders_quotation_id_quotations_id_fk" FOREIGN KEY ("quotation_id") REFERENCES "public"."quotations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "change_orders" ADD CONSTRAINT "change_orders_repair_request_id_repair_requests_id_fk" FOREIGN KEY ("repair_request_id") REFERENCES "public"."repair_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "change_orders" ADD CONSTRAINT "change_orders_proposed_by_user_id_users_id_fk" FOREIGN KEY ("proposed_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "change_orders" ADD CONSTRAINT "change_orders_responded_by_user_id_users_id_fk" FOREIGN KEY ("responded_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotation_items" ADD CONSTRAINT "quotation_items_quotation_id_quotations_id_fk" FOREIGN KEY ("quotation_id") REFERENCES "public"."quotations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_repair_request_id_repair_requests_id_fk" FOREIGN KEY ("repair_request_id") REFERENCES "public"."repair_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_technician_id_technician_profiles_id_fk" FOREIGN KEY ("technician_id") REFERENCES "public"."technician_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "idempotency_keys_key_actor_path_unique_idx" ON "idempotency_keys" USING btree ("idempotency_key","actor_user_id","method_path");--> statement-breakpoint
CREATE INDEX "idempotency_keys_expires_idx" ON "idempotency_keys" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "change_order_items_co_sort_idx" ON "change_order_items" USING btree ("change_order_id","sort_order");--> statement-breakpoint
CREATE INDEX "change_orders_quotation_status_idx" ON "change_orders" USING btree ("quotation_id","status");--> statement-breakpoint
CREATE INDEX "change_orders_booking_status_idx" ON "change_orders" USING btree ("booking_id","status");--> statement-breakpoint
CREATE INDEX "quotation_items_quotation_sort_idx" ON "quotation_items" USING btree ("quotation_id","sort_order");--> statement-breakpoint
CREATE INDEX "quotations_req_status_idx" ON "quotations" USING btree ("repair_request_id","status");--> statement-breakpoint
CREATE INDEX "quotations_tech_status_idx" ON "quotations" USING btree ("technician_id","status");--> statement-breakpoint
CREATE INDEX "quotations_valid_status_idx" ON "quotations" USING btree ("valid_until","status");--> statement-breakpoint
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_non_negative_money_chk" CHECK ("visit_fee_inr" >= 0 AND "labour_subtotal_inr" >= 0 AND "parts_subtotal_inr" >= 0 AND "discount_inr" >= 0 AND "tax_inr" >= 0 AND "total_inr" >= 0);--> statement-breakpoint
ALTER TABLE "change_orders" ADD CONSTRAINT "change_orders_non_negative_money_chk" CHECK ("additional_subtotal_inr" >= 0 AND "additional_tax_inr" >= 0 AND "additional_total_inr" >= 0);--> statement-breakpoint
CREATE OR REPLACE FUNCTION prevent_accepted_quotation_mutation()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.status = 'ACCEPTED' THEN
    RAISE EXCEPTION 'ACCEPTED quotations are immutable and cannot be modified'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER quotations_immutable_when_accepted_trg
BEFORE UPDATE ON "quotations"
FOR EACH ROW
EXECUTE FUNCTION prevent_accepted_quotation_mutation();--> statement-breakpoint
CREATE OR REPLACE FUNCTION prevent_accepted_quotation_item_mutation()
RETURNS TRIGGER AS $$
DECLARE
  target_q_id uuid;
  q_status varchar(32);
BEGIN
  target_q_id := COALESCE(NEW.quotation_id, OLD.quotation_id);
  SELECT status INTO q_status FROM "quotations" WHERE id = target_q_id;
  IF q_status = 'ACCEPTED' THEN
    RAISE EXCEPTION 'Cannot modify line items belonging to an ACCEPTED quotation'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER quotation_items_immutable_when_accepted_trg
BEFORE INSERT OR UPDATE ON "quotation_items"
FOR EACH ROW
EXECUTE FUNCTION prevent_accepted_quotation_item_mutation();