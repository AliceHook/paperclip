-- Full-text search for agent_memories
-- Adds a tsvector column with GIN index and auto-update trigger

ALTER TABLE "agent_memories" ADD COLUMN "search_vector" tsvector;
--> statement-breakpoint
CREATE INDEX "agent_memories_search_idx" ON "agent_memories" USING GIN ("search_vector");
--> statement-breakpoint
-- Trigger function to auto-update search_vector on insert/update
CREATE OR REPLACE FUNCTION agent_memories_search_vector_update() RETURNS trigger AS $$
BEGIN
  NEW.search_vector :=
    setweight(to_tsvector('english', coalesce(NEW.summary, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(NEW.content, '')), 'B');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER agent_memories_search_vector_trigger
  BEFORE INSERT OR UPDATE OF content, summary ON "agent_memories"
  FOR EACH ROW
  EXECUTE FUNCTION agent_memories_search_vector_update();
--> statement-breakpoint
-- Backfill existing rows
UPDATE "agent_memories" SET search_vector =
  setweight(to_tsvector('english', coalesce(summary, '')), 'A') ||
  setweight(to_tsvector('english', coalesce(content, '')), 'B');
