ALTER TABLE "settings" ADD COLUMN "appearance_updated_at" timestamp;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "general_updated_at" timestamp;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "ai_updated_at" timestamp;--> statement-breakpoint
CREATE UNIQUE INDEX "entries_feed_guid_unique" ON "entries" USING btree ("feed_id","guid");--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_user_feed_unique" UNIQUE("user_id","feed_id");--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_user_list_unique" UNIQUE("user_id","list_id");