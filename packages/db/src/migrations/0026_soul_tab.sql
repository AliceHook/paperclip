-- Add Soul tab fields to agents table
ALTER TABLE "agents" ADD COLUMN "instructions_md" text;
ALTER TABLE "agents" ADD COLUMN "language" varchar(10) DEFAULT 'en';
ALTER TABLE "agents" ADD COLUMN "domain" varchar(100);
ALTER TABLE "agents" ADD COLUMN "tone" varchar(200);

-- Create agent_skills table for skill management
CREATE TABLE "agent_skills" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agent_id" uuid NOT NULL,
	"skill_name" varchar(100) NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_skills_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE CASCADE,
	CONSTRAINT "agent_skills_agent_skill_unique" UNIQUE("agent_id","skill_name")
);

-- Add indexes for efficient queries
CREATE INDEX "agent_skills_agent_id_idx" ON "agent_skills" USING btree ("agent_id");
CREATE INDEX "agent_skills_enabled_idx" ON "agent_skills" USING btree ("enabled");