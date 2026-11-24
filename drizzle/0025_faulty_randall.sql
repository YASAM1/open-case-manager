ALTER TABLE `matter` ADD `fee_type` text;--> statement-breakpoint
ALTER TABLE `matter` ADD `contingency_pct` real;--> statement-breakpoint
ALTER TABLE `matter` ADD `contingency_suit_pct` real;--> statement-breakpoint
ALTER TABLE `matter` ADD `flat_fee_cents` integer;--> statement-breakpoint
-- F127 backfill: matters with a rate are hourly; PI matters without one are contingency (percentage not set yet).
UPDATE `matter` SET `fee_type` = 'hourly' WHERE `hourly_rate_cents` IS NOT NULL AND `fee_type` IS NULL;--> statement-breakpoint
UPDATE `matter` SET `fee_type` = 'contingency' WHERE `case_type` = 'pi' AND `hourly_rate_cents` IS NULL AND `fee_type` IS NULL;
