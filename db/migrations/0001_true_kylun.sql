CREATE TABLE `image_assets` (
	`key` varchar(512) NOT NULL,
	`ownerId` varchar(80),
	`fileName` varchar(255) NOT NULL,
	`contentType` varchar(80) NOT NULL,
	`size` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `image_assets_key` PRIMARY KEY(`key`)
);
--> statement-breakpoint
CREATE TABLE `products` (
	`id` varchar(80) NOT NULL,
	`name` varchar(180) NOT NULL,
	`subtitle` varchar(255) NOT NULL,
	`category` enum('newborn','girls','boys') NOT NULL,
	`price` int NOT NULL,
	`oldPrice` int,
	`badge` varchar(80),
	`imageKey` varchar(512) NOT NULL,
	`stock` int NOT NULL DEFAULT 0,
	`active` boolean NOT NULL DEFAULT true,
	`featured` boolean NOT NULL DEFAULT false,
	`sizes` json NOT NULL,
	`colors` json NOT NULL,
	`fabric` text NOT NULL,
	`care` text NOT NULL,
	`description` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `products_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `products_category_idx` ON `products` (`category`);--> statement-breakpoint
CREATE INDEX `products_active_idx` ON `products` (`active`);