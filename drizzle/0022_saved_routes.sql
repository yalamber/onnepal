-- Routes a signed-in member saves from the map (private to the member).
-- Hand-written (drizzle-kit snapshot is stale on this repo); matches
-- savedRoutes in src/lib/db/schema.ts. Times are epoch seconds.
CREATE TABLE IF NOT EXISTS `saved_routes` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`geometry` text NOT NULL,
	`point_count` integer NOT NULL,
	`length_m` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `saved_routes_user_idx` ON `saved_routes` (`user_id`);
