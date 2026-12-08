-- Daily time series for open data (gold, air, veg:<staple>), one row per
-- dataset key per Kathmandu civil day. Written by /api/cron/refresh.
-- Hand-written (drizzle-kit snapshot is stale on this repo); matches
-- dataHistory in src/lib/db/schema.ts.
CREATE TABLE IF NOT EXISTS `data_history` (
	`key` text NOT NULL,
	`day` text NOT NULL,
	`payload` text NOT NULL,
	PRIMARY KEY(`key`, `day`)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `data_history_key_idx` ON `data_history` (`key`);
