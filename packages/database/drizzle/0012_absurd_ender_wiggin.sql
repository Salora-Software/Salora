CREATE TABLE `status_check_run` (
	`id` text PRIMARY KEY NOT NULL,
	`startedAt` integer NOT NULL,
	`finishedAt` integer NOT NULL,
	`durationMs` integer NOT NULL,
	`status` text NOT NULL,
	`checks` text NOT NULL,
	`source` text NOT NULL,
	`error` text
);
--> statement-breakpoint
CREATE INDEX `status_check_run_started_at_idx` ON `status_check_run` (`startedAt`);