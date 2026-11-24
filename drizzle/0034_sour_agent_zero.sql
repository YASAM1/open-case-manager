ALTER TABLE `matter` ADD `originated_by_id` text REFERENCES user(id);--> statement-breakpoint
UPDATE `matter` SET `originated_by_id` = `attorney_id` WHERE `originated_by_id` IS NULL;
