CREATE TABLE `ai_run` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`action` text NOT NULL,
	`matter_id` text,
	`user_id` text,
	`draft_id` text,
	`outcome` text,
	`model` text NOT NULL,
	`input_tokens` integer DEFAULT 0 NOT NULL,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`cost_micros` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`matter_id`) REFERENCES `matter`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`draft_id`) REFERENCES `ai_draft`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `ai_run_created_idx` ON `ai_run` (`created_at`);--> statement-breakpoint
CREATE TABLE `app_setting` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_by_id` text,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`updated_by_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `ai_run` (`id`, `kind`, `action`, `matter_id`, `user_id`, `draft_id`, `outcome`, `model`, `input_tokens`, `output_tokens`, `cost_micros`, `created_at`)
SELECT 'backfill-' || `id`, `kind`,
  CASE `kind` WHEN 'demand_outline' THEN 'Demand outline' WHEN 'client_update' THEN 'Client update' ELSE `title` END,
  `matter_id`, NULL, `id`, NULL, `model`, `input_tokens`, `output_tokens`,
  CASE WHEN `model` LIKE 'claude-haiku%' THEN CAST(ROUND(`input_tokens` * 0.1 + `output_tokens` * 0.5) AS INTEGER) ELSE `input_tokens` * 4 + `output_tokens` * 20 END,
  `updated_at`
FROM `ai_draft` WHERE `input_tokens` IS NOT NULL AND `model` IS NOT NULL;
