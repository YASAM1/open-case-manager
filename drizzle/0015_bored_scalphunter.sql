ALTER TABLE `ai_draft` ADD `letter_markdown` text;--> statement-breakpoint
ALTER TABLE `ai_draft` ADD `letter_edited_by_id` text REFERENCES user(id);--> statement-breakpoint
ALTER TABLE `ai_draft` ADD `letter_edited_at` integer;