-- Treks shared by members: private until an admin approves (status).
-- Hand-written (drizzle-kit snapshot is stale on this repo); matches
-- trekSuggestions in src/lib/db/schema.ts. Times are epoch seconds.
CREATE TABLE IF NOT EXISTS `trek_suggestions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`note` text,
	`credit_name` text NOT NULL,
	`agreed_at` integer NOT NULL,
	`geometry` text NOT NULL,
	`point_count` integer NOT NULL,
	`length_m` integer NOT NULL,
	`stats` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` integer NOT NULL,
	`reviewed_at` integer,
	`reviewed_by` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `trek_suggestions_slug_unique` ON `trek_suggestions` (`slug`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `trek_suggestions_user_idx` ON `trek_suggestions` (`user_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `trek_suggestions_status_idx` ON `trek_suggestions` (`status`);
