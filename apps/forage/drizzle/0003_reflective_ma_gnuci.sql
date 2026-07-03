CREATE TABLE "rsshub" (
	"id" text PRIMARY KEY NOT NULL,
	"base_url" text NOT NULL,
	"access_key" text,
	"owner_user_id" text NOT NULL,
	"price" integer DEFAULT 0 NOT NULL,
	"description" text,
	"user_limit" integer,
	"error_message" text,
	"error_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "rsshub_usage" (
	"id" text PRIMARY KEY NOT NULL,
	"rsshub_id" text NOT NULL,
	"user_id" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "feeds" ADD COLUMN "median_publish_interval_minutes" integer;--> statement-breakpoint
ALTER TABLE "feeds" ADD COLUMN "next_check_at" timestamp;--> statement-breakpoint
ALTER TABLE "feeds" ADD COLUMN "error_count" integer DEFAULT 0;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN "refresh_interval_minutes" integer;--> statement-breakpoint
ALTER TABLE "rsshub" ADD CONSTRAINT "rsshub_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rsshub_usage" ADD CONSTRAINT "rsshub_usage_rsshub_id_rsshub_id_fk" FOREIGN KEY ("rsshub_id") REFERENCES "public"."rsshub"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rsshub_usage" ADD CONSTRAINT "rsshub_usage_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "rsshub_owner_user_id_idx" ON "rsshub" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "rsshub_usage_rsshub_id_idx" ON "rsshub_usage" USING btree ("rsshub_id");--> statement-breakpoint
CREATE INDEX "rsshub_usage_user_id_idx" ON "rsshub_usage" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "feeds_next_check_at_idx" ON "feeds" USING btree ("next_check_at");