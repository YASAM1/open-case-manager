CREATE TABLE `intake_form` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`intro` text,
	`fields` text NOT NULL,
	`created_by_id` text NOT NULL,
	`archived_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`created_by_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
