CREATE TABLE `journeys` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sessionId` varchar(64) NOT NULL,
	`travelMode` enum('walking','transit','driving') NOT NULL,
	`distanceKm` float NOT NULL,
	`interests` json NOT NULL,
	`limitations` json NOT NULL,
	`startLat` float NOT NULL,
	`startLng` float NOT NULL,
	`destinationPlaceId` varchar(256),
	`destinationName` text,
	`destinationLat` float,
	`destinationLng` float,
	`fullRouteEncoded` text,
	`totalDistanceMeters` int,
	`totalSegments` int DEFAULT 20,
	`currentSegmentIndex` int NOT NULL DEFAULT 0,
	`status` enum('pending','active','completed') NOT NULL DEFAULT 'pending',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `journeys_id` PRIMARY KEY(`id`),
	CONSTRAINT `journeys_sessionId_unique` UNIQUE(`sessionId`)
);
--> statement-breakpoint
CREATE TABLE `route_segments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`journeyId` int NOT NULL,
	`segmentIndex` int NOT NULL,
	`encodedPolyline` text NOT NULL,
	`waypoints` json NOT NULL,
	`endLat` float NOT NULL,
	`endLng` float NOT NULL,
	`distanceMeters` int NOT NULL,
	`isUnlocked` boolean NOT NULL DEFAULT false,
	`unlockedAt` timestamp,
	CONSTRAINT `route_segments_id` PRIMARY KEY(`id`)
);
