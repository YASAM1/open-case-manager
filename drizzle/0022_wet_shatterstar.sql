ALTER TABLE `email_message` ADD `ai_summary` text;--> statement-breakpoint
ALTER TABLE `email_message` ADD `ai_flagged` integer;--> statement-breakpoint
ALTER TABLE `email_message` ADD `ai_flag_note` text;--> statement-breakpoint
ALTER TABLE `email_message` ADD `ai_analyzed_at` integer;--> statement-breakpoint
ALTER TABLE `form_submission` ADD `ai_summary` text;--> statement-breakpoint
ALTER TABLE `form_submission` ADD `ai_flagged` integer;--> statement-breakpoint
ALTER TABLE `form_submission` ADD `ai_flag_note` text;--> statement-breakpoint
ALTER TABLE `form_submission` ADD `ai_analyzed_at` integer;