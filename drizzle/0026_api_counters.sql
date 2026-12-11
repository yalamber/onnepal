-- Small counters for capping how often the site calls an outside service
-- (the map's point forecast asks Open-Meteo, which allows a fixed number of
-- calls a day). One row per service and time window; old rows are removed
-- by the code that uses them. Hand-written; matches apiCounters in
-- src/lib/db/schema.ts. Times are epoch seconds.
CREATE TABLE IF NOT EXISTS `api_counters` (
	`key` text PRIMARY KEY NOT NULL,
	`n` integer DEFAULT 0 NOT NULL,
	`expires_at` integer NOT NULL
);
