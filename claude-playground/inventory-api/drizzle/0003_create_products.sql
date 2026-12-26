CREATE TABLE `products` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`sku` text NOT NULL,
	`unit` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT "products_unit_check" CHECK("products"."unit" IN ('pcs', 'kg', 'l', 'm'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `products_sku_lower_unique` ON `products` (lower("sku"));