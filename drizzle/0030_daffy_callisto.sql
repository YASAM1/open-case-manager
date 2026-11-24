CREATE TABLE `stage_checklist` (
	`case_type` text NOT NULL,
	`stage` text NOT NULL,
	`items` text NOT NULL,
	`updated_by_id` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	PRIMARY KEY(`case_type`, `stage`),
	FOREIGN KEY (`updated_by_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
