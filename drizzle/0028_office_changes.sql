-- Changes to who holds an office after an election (someone left it, or someone took it), suggested by members
-- with a source and private until an admin approves them (status). Hand-written (drizzle-kit snapshot is stale on
-- this repo); matches officeChanges in src/lib/db/schema.ts. Times are epoch seconds; `date` is the day it
-- happened, YYYY-MM-DD.
CREATE TABLE IF NOT EXISTS `office_changes` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`office` text NOT NULL,
	`kind` text NOT NULL,
	`reason` text NOT NULL,
	`person_en` text DEFAULT '' NOT NULL,
	`person_ne` text DEFAULT '' NOT NULL,
	`party` text DEFAULT '' NOT NULL,
	`date` text NOT NULL,
	`source_url` text NOT NULL,
	`source_site` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`credit_name` text NOT NULL,
	`agreed_at` integer NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` integer NOT NULL,
	`reviewed_at` integer,
	`reviewed_by` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `office_changes_user_idx` ON `office_changes` (`user_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `office_changes_office_status_idx` ON `office_changes` (`office`, `status`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `office_changes_status_idx` ON `office_changes` (`status`);
