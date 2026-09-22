CREATE TABLE probe_observation (
  id TEXT PRIMARY KEY,
  source_key TEXT NOT NULL,
  revision INTEGER NOT NULL,
  value TEXT NOT NULL,
  supersedes_id TEXT REFERENCES probe_observation(id),
  UNIQUE(source_key, revision)
);
--> statement-breakpoint
CREATE TABLE probe_snapshot (
  id TEXT PRIMARY KEY,
  observation_id TEXT NOT NULL REFERENCES probe_observation(id)
);
