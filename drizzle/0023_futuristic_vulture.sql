CREATE TABLE `time_entry` (
	`id` text PRIMARY KEY NOT NULL,
	`matter_id` text NOT NULL,
	`user_id` text NOT NULL,
	`date` text NOT NULL,
	`tenths` integer DEFAULT 0 NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`billable` integer DEFAULT true NOT NULL,
	`source` text NOT NULL,
	`started_at` integer,
	`ended_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`matter_id`) REFERENCES `matter`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `time_entry_matter_idx` ON `time_entry` (`matter_id`);--> statement-breakpoint
CREATE INDEX `time_entry_user_idx` ON `time_entry` (`user_id`);