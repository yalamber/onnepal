-- Links to news reports about election candidates, sent by members: private until an admin approves
-- (status). Hand-written (drizzle-kit snapshot is stale on this repo); matches candidateNews in
-- src/lib/db/schema.ts. Times are epoch seconds.
CREATE TABLE IF NOT EXISTS `candidate_news` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`subject` text NOT NULL,
	`url` text NOT NULL,
	`title` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`site` text NOT NULL,
	`credit_name` text NOT NULL,
	`agreed_at` integer NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` integer NOT NULL,
	`reviewed_at` integer,
	`reviewed_by` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `candidate_news_user_idx` ON `candidate_news` (`user_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `candidate_news_subject_status_idx` ON `candidate_news` (`subject`, `status`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `candidate_news_status_idx` ON `candidate_news` (`status`);
