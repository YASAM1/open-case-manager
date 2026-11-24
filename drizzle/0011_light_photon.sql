ALTER TABLE `intake_form` ADD `public_token` text;--> statement-breakpoint
CREATE UNIQUE INDEX `intake_form_public_token_unique` ON `intake_form` (`public_token`);