CREATE TABLE `matter_template` (
	`case_type` text PRIMARY KEY NOT NULL,
	`tasks` text NOT NULL,
	`key_dates` text NOT NULL,
	`updated_by_id` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`updated_by_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
