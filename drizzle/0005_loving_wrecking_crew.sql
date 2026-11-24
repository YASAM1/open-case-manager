CREATE TABLE `ai_draft` (
	`id` text PRIMARY KEY NOT NULL,
	`matter_id` text NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`status` text NOT NULL,
	`inputs` text NOT NULL,
	`content` text,
	`model` text,
	`input_tokens` integer,
	`output_tokens` integer,
	`error` text,
	`reviewed_by_id` text,
	`reviewed_at` integer,
	`review_note` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`matter_id`) REFERENCES `matter`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`reviewed_by_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `ai_draft_status_idx` ON `ai_draft` (`status`);--> statement-breakpoint
CREATE INDEX `ai_draft_matter_idx` ON `ai_draft` (`matter_id`);