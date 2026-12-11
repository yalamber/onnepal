-- Posts by members on the pages for cities abroad (place, event, tip,
-- question, answer): private until an admin approves (status).
-- Hand-written (drizzle-kit snapshot is stale on this repo); matches
-- cityPosts in src/lib/db/schema.ts. Times are epoch seconds.
CREATE TABLE IF NOT EXISTS `city_posts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`city` text NOT NULL,
	`kind` text NOT NULL,
	`parent_id` text,
	`title` text DEFAULT '' NOT NULL,
	`body` text DEFAULT '' NOT NULL,
	`details` text,
	`credit_name` text NOT NULL,
	`agreed_at` integer NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` integer NOT NULL,
	`reviewed_at` integer,
	`reviewed_by` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `city_posts_user_idx` ON `city_posts` (`user_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `city_posts_city_status_idx` ON `city_posts` (`city`, `status`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `city_posts_status_idx` ON `city_posts` (`status`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `city_posts_parent_idx` ON `city_posts` (`parent_id`);
