CREATE TABLE "issue_lifecycle_gates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"issue_id" uuid NOT NULL,
	"gate_type" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"gate_config" jsonb,
	"checked_at" timestamp with time zone,
	"checked_by_agent_id" uuid,
	"checked_by_user_id" text,
	"result_detail" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "issue_relations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"source_issue_id" uuid NOT NULL,
	"target_issue_id" uuid NOT NULL,
	"relation_type" text NOT NULL,
	"created_by_agent_id" uuid,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "issue_relations_no_self" CHECK ("issue_relations"."source_issue_id" != "issue_relations"."target_issue_id")
);
--> statement-breakpoint
ALTER TABLE "agent_memories" ADD COLUMN "scope" text DEFAULT 'private' NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_memories" ADD COLUMN "project_id" uuid;--> statement-breakpoint
ALTER TABLE "agent_memories" ADD COLUMN "issue_id" uuid;--> statement-breakpoint
ALTER TABLE "agent_memories" ADD COLUMN "expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "issue_lifecycle_gates" ADD CONSTRAINT "issue_lifecycle_gates_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issue_lifecycle_gates" ADD CONSTRAINT "issue_lifecycle_gates_issue_id_issues_id_fk" FOREIGN KEY ("issue_id") REFERENCES "public"."issues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issue_lifecycle_gates" ADD CONSTRAINT "issue_lifecycle_gates_checked_by_agent_id_agents_id_fk" FOREIGN KEY ("checked_by_agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issue_relations" ADD CONSTRAINT "issue_relations_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issue_relations" ADD CONSTRAINT "issue_relations_source_issue_id_issues_id_fk" FOREIGN KEY ("source_issue_id") REFERENCES "public"."issues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issue_relations" ADD CONSTRAINT "issue_relations_target_issue_id_issues_id_fk" FOREIGN KEY ("target_issue_id") REFERENCES "public"."issues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issue_relations" ADD CONSTRAINT "issue_relations_created_by_agent_id_agents_id_fk" FOREIGN KEY ("created_by_agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "issue_lifecycle_gates_issue_gate_type_idx" ON "issue_lifecycle_gates" USING btree ("issue_id","gate_type");--> statement-breakpoint
CREATE INDEX "issue_lifecycle_gates_company_idx" ON "issue_lifecycle_gates" USING btree ("company_id");--> statement-breakpoint
CREATE UNIQUE INDEX "issue_relations_source_target_type_idx" ON "issue_relations" USING btree ("source_issue_id","target_issue_id","relation_type");--> statement-breakpoint
CREATE INDEX "issue_relations_target_type_idx" ON "issue_relations" USING btree ("target_issue_id","relation_type");--> statement-breakpoint
CREATE INDEX "issue_relations_company_idx" ON "issue_relations" USING btree ("company_id");--> statement-breakpoint
ALTER TABLE "agent_memories" ADD CONSTRAINT "agent_memories_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_memories" ADD CONSTRAINT "agent_memories_issue_id_issues_id_fk" FOREIGN KEY ("issue_id") REFERENCES "public"."issues"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_memories_scope_idx" ON "agent_memories" USING btree ("scope");--> statement-breakpoint
CREATE INDEX "agent_memories_project_id_idx" ON "agent_memories" USING btree ("project_id") WHERE project_id IS NOT NULL;--> statement-breakpoint
CREATE INDEX "agent_memories_issue_id_idx" ON "agent_memories" USING btree ("issue_id") WHERE issue_id IS NOT NULL;