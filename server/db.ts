import { eq, and } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  InsertUser,
  users,
  journeys,
  routeSegments,
  InsertJourney,
  InsertRouteSegment,
  Journey,
  RouteSegment,
} from "../drizzle/schema";
import { ENV } from './_core/env';

let _db: ReturnType<typeof drizzle> | null = null;
let nextJourneyId = 1;
let nextSegmentId = 1;
const memoryJourneys: Journey[] = [];
const memoryRouteSegments: RouteSegment[] = [];

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) { console.warn("[Database] Cannot upsert user: database not available"); return; }
  try {
    const values: InsertUser = { openId: user.openId };
    const updateSet: Record<string, unknown> = {};
    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];
    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };
    textFields.forEach(assignNullable);
    if (user.lastSignedIn !== undefined) { values.lastSignedIn = user.lastSignedIn; updateSet.lastSignedIn = user.lastSignedIn; }
    if (user.role !== undefined) { values.role = user.role; updateSet.role = user.role; }
    else if (user.openId === ENV.ownerOpenId) { values.role = 'admin'; updateSet.role = 'admin'; }
    if (!values.lastSignedIn) values.lastSignedIn = new Date();
    if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();
    await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

// ─── Journey helpers ──────────────────────────────────────────────────────────

export async function createJourney(data: InsertJourney) {
  const db = await getDb();
  if (!db) {
    const now = new Date();
    const journey: Journey = {
      id: nextJourneyId++,
      sessionId: data.sessionId,
      travelMode: data.travelMode,
      distanceKm: data.distanceKm,
      interests: data.interests,
      limitations: data.limitations,
      startLat: data.startLat,
      startLng: data.startLng,
      destinationPlaceId: data.destinationPlaceId ?? null,
      destinationName: data.destinationName ?? null,
      destinationLat: data.destinationLat ?? null,
      destinationLng: data.destinationLng ?? null,
      fullRouteEncoded: data.fullRouteEncoded ?? null,
      totalDistanceMeters: data.totalDistanceMeters ?? null,
      totalSegments: data.totalSegments ?? 20,
      currentSegmentIndex: data.currentSegmentIndex ?? 0,
      status: data.status ?? "pending",
      createdAt: now,
      updatedAt: now,
    };
    memoryJourneys.push(journey);
    return journey;
  }
  await db.insert(journeys).values(data);
  const result = await db.select().from(journeys).where(eq(journeys.sessionId, data.sessionId)).limit(1);
  return result[0];
}

export async function getJourneyBySessionId(sessionId: string) {
  const db = await getDb();
  if (!db) {
    return memoryJourneys.find(journey => journey.sessionId === sessionId) ?? null;
  }
  const result = await db.select().from(journeys).where(eq(journeys.sessionId, sessionId)).limit(1);
  return result.length > 0 ? result[0] : null;
}

export async function updateJourney(sessionId: string, data: Partial<typeof journeys.$inferInsert>) {
  const db = await getDb();
  if (!db) {
    const journey = memoryJourneys.find(item => item.sessionId === sessionId);
    if (!journey) return;
    Object.assign(journey, data, { updatedAt: new Date() });
    return;
  }
  await db.update(journeys).set(data).where(eq(journeys.sessionId, sessionId));
}

export async function createRouteSegment(data: InsertRouteSegment) {
  const db = await getDb();
  if (!db) {
    memoryRouteSegments.push({
      id: nextSegmentId++,
      journeyId: data.journeyId,
      segmentIndex: data.segmentIndex,
      encodedPolyline: data.encodedPolyline,
      waypoints: data.waypoints,
      endLat: data.endLat,
      endLng: data.endLng,
      distanceMeters: data.distanceMeters,
      isUnlocked: data.isUnlocked ?? false,
      unlockedAt: data.unlockedAt ?? null,
    });
    return;
  }
  await db.insert(routeSegments).values(data);
}

export async function getSegmentsByJourneyId(journeyId: number) {
  const db = await getDb();
  if (!db) {
    return memoryRouteSegments.filter(segment => segment.journeyId === journeyId);
  }
  return db.select().from(routeSegments).where(eq(routeSegments.journeyId, journeyId));
}

export async function getSegment(journeyId: number, segmentIndex: number) {
  const db = await getDb();
  if (!db) {
    return memoryRouteSegments.find(
      segment => segment.journeyId === journeyId && segment.segmentIndex === segmentIndex
    ) ?? null;
  }
  const result = await db.select().from(routeSegments)
    .where(and(eq(routeSegments.journeyId, journeyId), eq(routeSegments.segmentIndex, segmentIndex)))
    .limit(1);
  return result.length > 0 ? result[0] : null;
}

export async function unlockSegment(journeyId: number, segmentIndex: number) {
  const db = await getDb();
  if (!db) {
    const segment = memoryRouteSegments.find(
      item => item.journeyId === journeyId && item.segmentIndex === segmentIndex
    );
    if (segment) {
      segment.isUnlocked = true;
      segment.unlockedAt = new Date();
    }
    return;
  }
  await db.update(routeSegments)
    .set({ isUnlocked: true, unlockedAt: new Date() })
    .where(and(eq(routeSegments.journeyId, journeyId), eq(routeSegments.segmentIndex, segmentIndex)));
}
