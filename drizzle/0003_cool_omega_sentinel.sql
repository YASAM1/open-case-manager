CREATE TABLE `task` (
	`id` text PRIMARY KEY NOT NULL,
	`matter_id` text NOT NULL,
	`title` text NOT NULL,
	`owner_id` text,
	`due_date` text,
	`completed_at` integer,
	`source` text DEFAULT 'manual' NOT NULL,
	`automation_run_id` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`matter_id`) REFERENCES `matter`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`owner_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `task_matter_idx` ON `task` (`matter_id`);--> statement-breakpoint
CREATE INDEX `task_due_idx` ON `task` (`due_date`);