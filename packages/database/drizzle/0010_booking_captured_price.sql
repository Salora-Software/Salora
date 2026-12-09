ALTER TABLE `booking` ADD `price` real;--> statement-breakpoint
UPDATE `booking` SET `price` = (SELECT `service`.`price` FROM `service` WHERE `service`.`id` = `booking`.`serviceId`) WHERE `price` IS NULL;
