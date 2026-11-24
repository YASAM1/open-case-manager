CREATE TABLE `ad_spend` (
	`id` text PRIMARY KEY NOT NULL,
	`month` text NOT NULL,
	`channel` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`source` text DEFAULT 'manual' NOT NULL,
	`created_by_id` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`created_by_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ad_spend_month_channel_idx` ON `ad_spend` (`month`,`channel`);