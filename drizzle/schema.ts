import {
  int,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  varchar,
  json,
  float,
  boolean,
} from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * A journey represents one mystery adventure session.
 * The destination is NEVER exposed to the client — only stored server-side.
 */
export const journeys = mysqlTable("journeys", {
  id: int("id").autoincrement().primaryKey(),
  sessionId: varchar("sessionId", { length: 64 }).notNull().unique(),

  // User preferences (onboarding answers)
  travelMode: mysqlEnum("travelMode", ["walking", "transit", "driving"]).notNull(),
  distanceKm: float("distanceKm").notNull(), // 5, 10, 50, 100, or random for "surprise"
  interests: json("interests").notNull(), // string[]
  limitations: json("limitations").notNull(), // string[]

  // Starting location
  startLat: float("startLat").notNull(),
  startLng: float("startLng").notNull(),

  // Destination — NEVER sent to client
  destinationPlaceId: varchar("destinationPlaceId", { length: 256 }),
  destinationName: text("destinationName"), // revealed only on journey complete
  destinationLat: float("destinationLat"),
  destinationLng: float("destinationLng"),

  // Route data — full encoded polyline stored server-side only
  fullRouteEncoded: text("fullRouteEncoded"),
  totalDistanceMeters: int("totalDistanceMeters"),
  totalSegments: int("totalSegments").default(20),

  // Progress
  currentSegmentIndex: int("currentSegmentIndex").default(0).notNull(),
  status: mysqlEnum("status", ["pending", "active", "completed"]).default("pending").notNull(),

  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Journey = typeof journeys.$inferSelect;
export type InsertJourney = typeof journeys.$inferInsert;

/**
 * Each segment is a 5% slice of the full route.
 * Only the current segment is ever sent to the client.
 */
export const routeSegments = mysqlTable("route_segments", {
  id: int("id").autoincrement().primaryKey(),
  journeyId: int("journeyId").notNull(),
  segmentIndex: int("segmentIndex").notNull(), // 0-based, 0..19 for 20 segments

  // Encoded polyline for this segment only
  encodedPolyline: text("encodedPolyline").notNull(),

  // Waypoints as JSON array of {lat, lng}
  waypoints: json("waypoints").notNull(),

  // The endpoint of this segment (used for proximity detection)
  endLat: float("endLat").notNull(),
  endLng: float("endLng").notNull(),

  // Distance of this segment in meters
  distanceMeters: int("distanceMeters").notNull(),

  isUnlocked: boolean("isUnlocked").default(false).notNull(),
  unlockedAt: timestamp("unlockedAt"),
});

export type RouteSegment = typeof routeSegments.$inferSelect;
export type InsertRouteSegment = typeof routeSegments.$inferInsert;
