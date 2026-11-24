CREATE TABLE `form_request` (
	`id` text PRIMARY KEY NOT NULL,
	`form_id` text NOT NULL,
	`token` text NOT NULL,
	`lead_id` text,
	`matter_id` text,
	`status` text DEFAULT 'sent' NOT NULL,
	`created_by_id` text NOT NULL,
	`opened_at` integer,
	`started_at` integer,
	`completed_at` integer,
	`draft` text,
	`submission_id` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`form_id`) REFERENCES `intake_form`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`lead_id`) REFERENCES `lead`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`matter_id`) REFERENCES `matter`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `form_request_token_unique` ON `form_request` (`token`);--> statement-breakpoint
CREATE INDEX `form_request_lead_idx` ON `form_request` (`lead_id`);--> statement-breakpoint
CREATE INDEX `form_request_matter_idx` ON `form_request` (`matter_id`);--> statement-breakpoint
CREATE INDEX `form_request_status_idx` ON `form_request` (`status`);--> statement-breakpoint
ALTER TABLE `form_submission` ADD `matter_id` text REFERENCES matter(id);--> statement-breakpoint
ALTER TABLE `form_submission` ADD `request_id` text;