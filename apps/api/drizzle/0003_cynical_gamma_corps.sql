CREATE TABLE "provider_services" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"service_id" uuid NOT NULL,
	"pricing_type" varchar(24) DEFAULT 'QUOTED' NOT NULL,
	"currency" char(3) DEFAULT 'INR' NOT NULL,
	"visit_fee_inr" numeric(12, 2) NOT NULL,
	"base_price_inr" numeric(12, 2),
	"warranty_days" integer DEFAULT 30 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "provider_services_amounts_chk" CHECK ("provider_services"."visit_fee_inr" >= 0 AND ("provider_services"."base_price_inr" IS NULL OR "provider_services"."base_price_inr" >= 0))
);
--> statement-breakpoint
CREATE TABLE "service_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(24) NOT NULL,
	"slug" varchar(80) NOT NULL,
	"name" varchar(120) NOT NULL,
	"description" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "service_categories_code_unique" UNIQUE("code"),
	CONSTRAINT "service_categories_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "service_skills" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"service_id" uuid NOT NULL,
	"skill_key" varchar(80) NOT NULL,
	"skill_name" varchar(120) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "services" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category_id" uuid NOT NULL,
	"code" varchar(24) NOT NULL,
	"slug" varchar(100) NOT NULL,
	"name" varchar(160) NOT NULL,
	"description" text NOT NULL,
	"pricing_model" varchar(24) DEFAULT 'QUOTE_OR_FIXED' NOT NULL,
	"currency" char(3) DEFAULT 'INR' NOT NULL,
	"default_visit_fee" numeric(12, 2) NOT NULL,
	"min_estimate_inr" numeric(12, 2) NOT NULL,
	"max_estimate_inr" numeric(12, 2) NOT NULL,
	"median_sla_minutes" integer DEFAULT 60 NOT NULL,
	"default_warranty_days" integer DEFAULT 30 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "services_code_unique" UNIQUE("code"),
	CONSTRAINT "services_slug_unique" UNIQUE("slug"),
	CONSTRAINT "services_amounts_non_negative_chk" CHECK ("services"."default_visit_fee" >= 0 AND "services"."min_estimate_inr" >= 0 AND "services"."max_estimate_inr" >= "services"."min_estimate_inr")
);
--> statement-breakpoint
CREATE TABLE "system_policies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"policy_key" varchar(80) NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"title" varchar(160) NOT NULL,
	"rules" jsonb NOT NULL,
	"is_current" boolean DEFAULT true NOT NULL,
	"effective_from" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "provider_services" ADD CONSTRAINT "provider_services_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provider_services" ADD CONSTRAINT "provider_services_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_skills" ADD CONSTRAINT "service_skills_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_category_id_service_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."service_categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "provider_services_org_service_unique_idx" ON "provider_services" USING btree ("organization_id","service_id");--> statement-breakpoint
CREATE INDEX "provider_services_service_active_idx" ON "provider_services" USING btree ("service_id","is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "service_skills_service_key_unique_idx" ON "service_skills" USING btree ("service_id","skill_key");--> statement-breakpoint
CREATE INDEX "services_category_active_idx" ON "services" USING btree ("category_id","is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "system_policies_key_version_unique_idx" ON "system_policies" USING btree ("policy_key","version");