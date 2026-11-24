CREATE TABLE `conflict_check` (
	`id` text PRIMARY KEY NOT NULL,
	`lead_id` text,
	`matter_id` text,
	`names` text NOT NULL,
	`hit_count` integer NOT NULL,
	`hits` text NOT NULL,
	`decision` text NOT NULL,
	`note` text,
	`run_by_id` text NOT NULL,
	`approved_by_id` text,
	`approved_at` integer,
	`approval_note` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`lead_id`) REFERENCES `lead`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`matter_id`) REFERENCES `matter`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`run_by_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`approved_by_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `conflict_check_lead_idx` ON `conflict_check` (`lead_id`);--> statement-breakpoint
CREATE INDEX `conflict_check_matter_idx` ON `conflict_check` (`matter_id`);--> statement-breakpoint
ALTER TABLE `lead` ADD `converted_matter_id` text;