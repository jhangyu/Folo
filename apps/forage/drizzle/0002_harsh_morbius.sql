ALTER TABLE "feeds" ADD COLUMN "checked_at" timestamp;--> statement-breakpoint
ALTER TABLE "feeds" ADD COLUMN "ttl" integer;--> statement-breakpoint
ALTER TABLE "feeds" ADD COLUMN "etag_header" text;--> statement-breakpoint
ALTER TABLE "feeds" ADD COLUMN "last_modified_header" text;