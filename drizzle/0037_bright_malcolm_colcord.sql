ALTER TABLE `user` ADD `ai_limit_cents` integer;--> statement-breakpoint
UPDATE `user` SET `ai_limit_cents` = CASE `id` WHEN 'u_masai' THEN 600000 WHEN 'u_jordan' THEN 500000 WHEN 'u_renee' THEN 500000 WHEN 'u_dev' THEN 200000 ELSE NULL END WHERE `ai_limit_cents` IS NULL;
