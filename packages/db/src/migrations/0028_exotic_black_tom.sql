CREATE TABLE "agent_memories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"agent_id" uuid NOT NULL,
	"content" text NOT NULL,
	"summary" text,
	"source" varchar(50) DEFAULT 'manual' NOT NULL,
	"source_id" uuid,
	"token_count" integer,
	"metadata" jsonb,
	"archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agent_skills" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agent_id" uuid NOT NULL,
	"skill_name" varchar(100) NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_skills_agent_skill_unique" UNIQUE("agent_id","skill_name")
);
--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "instructions_md" text;--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "language" varchar(10) DEFAULT 'en';--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "domain" varchar(100);--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "tone" varchar(200);--> statement-breakpoint
ALTER TABLE "agent_memories" ADD CONSTRAINT "agent_memories_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_memories" ADD CONSTRAINT "agent_memories_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_skills" ADD CONSTRAINT "agent_skills_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_memories_company_agent_idx" ON "agent_memories" USING btree ("company_id","agent_id");--> statement-breakpoint
CREATE INDEX "agent_memories_agent_id_idx" ON "agent_memories" USING btree ("agent_id");--> statement-breakpoint
CREATE INDEX "agent_memories_source_idx" ON "agent_memories" USING btree ("source");--> statement-breakpoint
CREATE INDEX "agent_memories_archived_idx" ON "agent_memories" USING btree ("archived");--> statement-breakpoint
CREATE INDEX "agent_memories_created_at_idx" ON "agent_memories" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "agent_skills_agent_id_idx" ON "agent_skills" USING btree ("agent_id");--> statement-breakpoint
CREATE INDEX "agent_skills_enabled_idx" ON "agent_skills" USING btree ("enabled");