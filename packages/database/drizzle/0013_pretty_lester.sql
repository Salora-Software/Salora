DROP INDEX `status_check_run_started_at_idx`;--> statement-breakpoint
ALTER TABLE `status_check_run` ADD `service` text DEFAULT 'app' NOT NULL;--> statement-breakpoint
CREATE INDEX `status_check_run_service_started_at_idx` ON `status_check_run` (`service`,`startedAt`);