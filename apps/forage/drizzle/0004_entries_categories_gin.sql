CREATE INDEX "entries_categories_gin" ON "entries" USING gin ("categories" jsonb_path_ops);
