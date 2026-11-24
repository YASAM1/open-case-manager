CREATE TABLE `email_message` (
	`id` text PRIMARY KEY NOT NULL,
	`matter_id` text,
	`direction` text NOT NULL,
	`from_address` text NOT NULL,
	`to_address` text NOT NULL,
	`subject` text NOT NULL,
	`body` text NOT NULL,
	`sent_at` integer NOT NULL,
	`source` text NOT NULL,
	`gmail_message_id` text,
	`created_by_id` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`matter_id`) REFERENCES `matter`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `email_message_gmail_message_id_unique` ON `email_message` (`gmail_message_id`);--> statement-breakpoint
CREATE INDEX `email_message_matter_idx` ON `email_message` (`matter_id`);