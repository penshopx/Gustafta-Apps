-- Additive support for the four-step AI Builder wizard.
-- Existing series, Big Ideas, agents, knowledge bases, and Mini Apps stay intact.
ALTER TABLE series
  ADD COLUMN IF NOT EXISTS voice_prompt text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS final_rule_1 text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS final_rule_2 text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS final_rule_3 text NOT NULL DEFAULT '';

ALTER TABLE agents
  ADD COLUMN IF NOT EXISTS agent_mode text NOT NULL DEFAULT 'standalone',
  ADD COLUMN IF NOT EXISTS allowed_mini_app_ids jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE mini_apps
  ADD COLUMN IF NOT EXISTS big_idea_id integer,
  ADD COLUMN IF NOT EXISTS tool_category text NOT NULL DEFAULT 'generator';

CREATE INDEX IF NOT EXISTS mini_apps_big_idea_id_idx
  ON mini_apps(big_idea_id);

