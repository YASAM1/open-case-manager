CREATE TABLE `form_submission` (
	`id` text PRIMARY KEY NOT NULL,
	`form_id` text NOT NULL,
	`lead_id` text,
	`answers` text NOT NULL,
	`files` text DEFAULT '[]' NOT NULL,
	`ip_hash` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`form_id`) REFERENCES `intake_form`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`lead_id`) REFERENCES `lead`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `form_submission_lead_idx` ON `form_submission` (`lead_id`);--> statement-breakpoint
CREATE INDEX `form_submission_ip_idx` ON `form_submission` (`ip_hash`,`created_at`);--> statement-breakpoint
ALTER TABLE `intake_form` ADD `case_type` text DEFAULT 'pi' NOT NULL;--> statement-breakpoint
ALTER TABLE `lead` ADD `channel` text DEFAULT 'manual' NOT NULL;