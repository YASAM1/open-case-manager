CREATE TABLE `automation_run` (
	`id` text PRIMARY KEY NOT NULL,
	`matter_id` text NOT NULL,
	`stage` text NOT NULL,
	`name` text NOT NULL,
	`trigger` text NOT NULL,
	`tasks_created` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`matter_id`) REFERENCES `matter`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `automation_run_matter_idx` ON `automation_run` (`matter_id`);