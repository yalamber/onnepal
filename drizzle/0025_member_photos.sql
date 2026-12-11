-- Photos shared by members: private until an admin publishes them (status).
-- private_key: where the two private copies are (R2, never served publicly).
-- public_key: where the published copies are, set only while published.
-- Hand-written (drizzle-kit snapshot is stale on this repo); matches
-- memberPhotos in src/lib/db/schema.ts. Times are epoch seconds.
CREATE TABLE IF NOT EXISTS `member_photos` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`place` text,
	`caption` text NOT NULL,
	`taken_on` text,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`private_key` text NOT NULL,
	`public_key` text,
	`credit_name` text NOT NULL,
	`agreed_at` integer NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`featured` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`reviewed_at` integer,
	`reviewed_by` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `member_photos_user_idx` ON `member_photos` (`user_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `member_photos_status_idx` ON `member_photos` (`status`, `reviewed_at`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `member_photos_place_idx` ON `member_photos` (`place`, `status`);
