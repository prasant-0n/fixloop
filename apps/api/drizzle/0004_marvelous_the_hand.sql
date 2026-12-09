CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
CREATE TABLE "technician_availability_exceptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"technician_id" uuid NOT NULL,
	"exception_date" varchar(10) NOT NULL,
	"exception_type" varchar(24) DEFAULT 'HOLIDAY_OFF' NOT NULL,
	"start_time_local" varchar(5),
	"end_time_local" varchar(5),
	"reason" varchar(240),
	"service_timezone" varchar(64) DEFAULT 'Asia/Kolkata' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "technician_working_schedules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"technician_id" uuid NOT NULL,
	"day_of_week" integer NOT NULL,
	"is_enabled" boolean DEFAULT true NOT NULL,
	"start_time_local" varchar(5) NOT NULL,
	"end_time_local" varchar(5) NOT NULL,
	"break_start_local" varchar(5),
	"break_end_local" varchar(5),
	"slot_duration_minutes" integer DEFAULT 60 NOT NULL,
	"service_timezone" varchar(64) DEFAULT 'Asia/Kolkata' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tech_working_schedules_day_chk" CHECK ("technician_working_schedules"."day_of_week" >= 0 AND "technician_working_schedules"."day_of_week" <= 6),
	CONSTRAINT "tech_working_schedules_slot_duration_chk" CHECK ("technician_working_schedules"."slot_duration_minutes" >= 15 AND "technician_working_schedules"."slot_duration_minutes" <= 240)
);
--> statement-breakpoint
ALTER TABLE "technician_availability_exceptions" ADD CONSTRAINT "technician_availability_exceptions_technician_id_technician_profiles_id_fk" FOREIGN KEY ("technician_id") REFERENCES "public"."technician_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "technician_working_schedules" ADD CONSTRAINT "technician_working_schedules_technician_id_technician_profiles_id_fk" FOREIGN KEY ("technician_id") REFERENCES "public"."technician_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tech_avail_exceptions_tech_date_idx" ON "technician_availability_exceptions" USING btree ("technician_id","exception_date");--> statement-breakpoint
CREATE UNIQUE INDEX "tech_working_schedules_tech_day_unique_idx" ON "technician_working_schedules" USING btree ("technician_id","day_of_week");