ALTER TABLE `matter` ADD `government_defendant` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `matter` ADD `sol_date` text;--> statement-breakpoint
ALTER TABLE `matter` ADD `sol_status` text;--> statement-breakpoint
ALTER TABLE `matter` ADD `sol_confirmed_by_id` text;--> statement-breakpoint
ALTER TABLE `matter` ADD `sol_confirmed_at` integer;