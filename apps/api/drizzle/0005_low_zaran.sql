CREATE TABLE "matching_candidates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"matching_run_id" uuid NOT NULL,
	"repair_request_id" uuid NOT NULL,
	"technician_id" uuid NOT NULL,
	"organization_id" uuid,
	"status" varchar(32) NOT NULL,
	"match_tier" integer DEFAULT 1 NOT NULL,
	"rank_position" integer,
	"excluded_reason" varchar(64),
	"decline_reason_code" varchar(64),
	"decline_notes" varchar(240),
	"offered_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone,
	"responded_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "matching_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"repair_request_id" uuid NOT NULL,
	"wave_number" integer DEFAULT 1 NOT NULL,
	"total_evaluated" integer DEFAULT 0 NOT NULL,
	"total_offered" integer DEFAULT 0 NOT NULL,
	"executed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "repair_request_attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"repair_request_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "repair_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(24) NOT NULL,
	"customer_id" uuid NOT NULL,
	"address_id" uuid,
	"service_id" uuid NOT NULL,
	"title" varchar(180) NOT NULL,
	"description" text NOT NULL,
	"status" varchar(32) DEFAULT 'DRAFT' NOT NULL,
	"urgency" varchar(16) DEFAULT 'STANDARD' NOT NULL,
	"preferred_date_ist" varchar(10) NOT NULL,
	"preferred_start_local" varchar(5) NOT NULL,
	"preferred_end_local" varchar(5) NOT NULL,
	"preferred_start_at" timestamp with time zone NOT NULL,
	"preferred_end_at" timestamp with time zone NOT NULL,
	"service_timezone" varchar(64) DEFAULT 'Asia/Kolkata' NOT NULL,
	"pincode_snapshot" varchar(6) NOT NULL,
	"city_snapshot" varchar(80) NOT NULL,
	"street_line_snapshot" varchar(200) NOT NULL,
	"cancel_reason" varchar(240),
	"version" integer DEFAULT 1 NOT NULL,
	"submitted_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "repair_requests_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "matching_candidates" ADD CONSTRAINT "matching_candidates_matching_run_id_matching_runs_id_fk" FOREIGN KEY ("matching_run_id") REFERENCES "public"."matching_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matching_candidates" ADD CONSTRAINT "matching_candidates_repair_request_id_repair_requests_id_fk" FOREIGN KEY ("repair_request_id") REFERENCES "public"."repair_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matching_candidates" ADD CONSTRAINT "matching_candidates_technician_id_technician_profiles_id_fk" FOREIGN KEY ("technician_id") REFERENCES "public"."technician_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matching_candidates" ADD CONSTRAINT "matching_candidates_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matching_runs" ADD CONSTRAINT "matching_runs_repair_request_id_repair_requests_id_fk" FOREIGN KEY ("repair_request_id") REFERENCES "public"."repair_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_request_attachments" ADD CONSTRAINT "repair_request_attachments_repair_request_id_repair_requests_id_fk" FOREIGN KEY ("repair_request_id") REFERENCES "public"."repair_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_request_attachments" ADD CONSTRAINT "repair_request_attachments_file_id_file_objects_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."file_objects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_requests" ADD CONSTRAINT "repair_requests_customer_id_users_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_requests" ADD CONSTRAINT "repair_requests_address_id_user_addresses_id_fk" FOREIGN KEY ("address_id") REFERENCES "public"."user_addresses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_requests" ADD CONSTRAINT "repair_requests_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "matching_candidates_req_tech_unique_idx" ON "matching_candidates" USING btree ("repair_request_id","technician_id");--> statement-breakpoint
CREATE INDEX "matching_candidates_tech_status_idx" ON "matching_candidates" USING btree ("technician_id","status","offered_at");--> statement-breakpoint
CREATE INDEX "matching_runs_req_wave_idx" ON "matching_runs" USING btree ("repair_request_id","wave_number");--> statement-breakpoint
CREATE UNIQUE INDEX "repair_req_attachments_req_file_unique_idx" ON "repair_request_attachments" USING btree ("repair_request_id","file_id");--> statement-breakpoint
CREATE INDEX "repair_requests_customer_status_idx" ON "repair_requests" USING btree ("customer_id","status","created_at");--> statement-breakpoint
CREATE INDEX "repair_requests_pincode_status_idx" ON "repair_requests" USING btree ("pincode_snapshot","status");