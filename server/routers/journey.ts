import { z } from "zod";
import { publicProcedure, router } from "../_core/trpc";
import { invokeLLM } from "../_core/llm";
import { makeRequest } from "../_core/map";
import { ENV } from "../_core/env";
import {
  createJourney,
  createRouteSegment,
  getJourneyBySessionId,
  getSegment,
  unlockSegment,
  updateJourney,
} from "../db";
import { nanoid } from "nanoid";

// ─── Types ────────────────────────────────────────────────────────────────────

interface LatLng { lat: number; lng: number; }

interface PlacesNearbyResult {
  results: Array<{
    place_id: string;
    name: string;
    geometry: { location: LatLng };
    types: string[];
    vicinity: string;
  }>;
  status: string;
}

interface DirectionsResult {
  routes: Array<{
    overview_polyline: { points: string };
    legs: Array<{
      distance: { value: number };
      steps: Array<{
        polyline: { points: string };
        distance: { value: number };
        start_location: LatLng;
        end_location: LatLng;
      }>;
    }>;
  }>;
  status: string;
}

type CreateJourneyInput = {
  travelMode: "walking" | "transit" | "driving";
  distanceKm: number;
  interests: string[];
  limitations: string[];
  familiarity?: "tourist" | "newcomer" | "local" | "expert";
  mood?: "relaxed" | "adventurous" | "cultural" | "hidden_gems";
  startLat: number;
  startLng: number;
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Decode a Google Maps encoded polyline into an array of LatLng points.
 * Reference: https://developers.google.com/maps/documentation/utilities/polylinealgorithm
 */
function decodePolyline(encoded: string): LatLng[] {
  const points: LatLng[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let b: number;
    let shift = 0;
    let result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlat = (result & 1) ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlng = (result & 1) ? ~(result >> 1) : result >> 1;
    lng += dlng;

    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
}

/**
 * Encode an array of LatLng points back to a Google Maps encoded polyline.
 */
function encodePolyline(points: LatLng[]): string {
  let output = "";
  let prevLat = 0;
  let prevLng = 0;

  for (const point of points) {
    const lat = Math.round(point.lat * 1e5);
    const lng = Math.round(point.lng * 1e5);
    output += encodeValue(lat - prevLat);
    output += encodeValue(lng - prevLng);
    prevLat = lat;
    prevLng = lng;
  }
  return output;
}

function encodeValue(value: number): string {
  let v = value < 0 ? ~(value << 1) : value << 1;
  let output = "";
  while (v >= 0x20) {
    output += String.fromCharCode(((0x20 | (v & 0x1f)) + 63));
    v >>= 5;
  }
  output += String.fromCharCode(v + 63);
  return output;
}

/**
 * Compute the Haversine distance between two lat/lng points in meters.
 */
function haversineDistance(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const c =
    sinDLat * sinDLat +
    Math.cos((a.lat * Math.PI) / 180) *
    Math.cos((b.lat * Math.PI) / 180) *
    sinDLng * sinDLng;
  return R * 2 * Math.atan2(Math.sqrt(c), Math.sqrt(1 - c));
}

/**
 * Split a decoded polyline into N equal segments by cumulative distance.
 * Returns an array of N arrays of LatLng points.
 */
function splitPolylineIntoSegments(points: LatLng[], numSegments: number): LatLng[][] {
  if (points.length < 2) return [points];

  // Compute total path length
  let totalLength = 0;
  const cumulativeDist: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    totalLength += haversineDistance(points[i - 1], points[i]);
    cumulativeDist.push(totalLength);
  }

  const segmentLength = totalLength / numSegments;
  const segments: LatLng[][] = [];

  for (let s = 0; s < numSegments; s++) {
    const segStart = s * segmentLength;
    const segEnd = (s + 1) * segmentLength;
    const seg: LatLng[] = [];

    for (let i = 0; i < points.length; i++) {
      const d = cumulativeDist[i];
      if (d >= segStart && d <= segEnd) {
        seg.push(points[i]);
      }
    }

    // Ensure we always have at least 2 points per segment
    if (seg.length === 0 && segments.length > 0) {
      const prev = segments[segments.length - 1];
      seg.push(prev[prev.length - 1]);
    }
    if (seg.length === 1) {
      const nextPoint = points.find((_p, i) => cumulativeDist[i] > segEnd);
      if (nextPoint) seg.push(nextPoint);
    }

    segments.push(seg.length > 0 ? seg : [points[points.length - 1]]);
  }

  return segments;
}

function hasLiveRouteServices(): boolean {
  return Boolean(ENV.forgeApiUrl && ENV.forgeApiKey);
}

function createMockRoutePoints(start: LatLng, distanceKm: number): LatLng[] {
  const totalKm = Math.min(Math.max(distanceKm, 1), 4);
  const pointCount = 81;
  const lngDegreesPerKm = 1 / Math.max(20, 111 * Math.cos((start.lat * Math.PI) / 180));

  return Array.from({ length: pointCount }, (_unused, index) => {
    const t = index / (pointCount - 1);
    const northKm = totalKm * 0.55 * t + Math.sin(t * Math.PI * 2) * 0.12;
    const eastKm = totalKm * 0.55 * t + Math.sin(t * Math.PI) * 0.18;

    return {
      lat: start.lat + northKm / 111,
      lng: start.lng + eastKm * lngDegreesPerKm,
    };
  });
}

function routeDistanceMeters(points: LatLng[]): number {
  return points.reduce(
    (sum, point, index) => index === 0 ? 0 : sum + haversineDistance(points[index - 1], point),
    0
  );
}

async function createLocalMockJourney(input: CreateJourneyInput, sessionId: string) {
  const allPoints = createMockRoutePoints(
    { lat: input.startLat, lng: input.startLng },
    input.distanceKm
  );
  const NUM_SEGMENTS = 20;
  const segments = splitPolylineIntoSegments(allPoints, NUM_SEGMENTS);
  const overviewPolyline = encodePolyline(allPoints);
  const totalDistanceMeters = Math.round(routeDistanceMeters(allPoints));
  const destination = allPoints[allPoints.length - 1];

  const journey = await createJourney({
    sessionId,
    travelMode: input.travelMode,
    distanceKm: input.distanceKm,
    interests: input.interests,
    limitations: input.limitations,
    startLat: input.startLat,
    startLng: input.startLng,
    destinationPlaceId: `local-mock-${sessionId}`,
    destinationName: "A hidden SideQuest point",
    destinationLat: destination.lat,
    destinationLng: destination.lng,
    fullRouteEncoded: overviewPolyline,
    totalDistanceMeters,
    totalSegments: NUM_SEGMENTS,
    currentSegmentIndex: 0,
    status: "active",
  });

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (!seg || seg.length === 0) continue;
    const endPoint = seg[seg.length - 1];
    const segDistMeters = Math.round(routeDistanceMeters(seg));

    await createRouteSegment({
      journeyId: journey.id,
      segmentIndex: i,
      encodedPolyline: encodePolyline(seg),
      waypoints: seg,
      endLat: endPoint.lat,
      endLng: endPoint.lng,
      distanceMeters: segDistMeters,
      isUnlocked: i === 0,
      unlockedAt: i === 0 ? new Date() : undefined,
    });
  }

  const firstSeg = segments[0];
  return {
    sessionId,
    totalSegments: NUM_SEGMENTS,
    totalDistanceMeters,
    currentSegmentIndex: 0,
    segment: {
      index: 0,
      waypoints: firstSeg,
      encodedPolyline: encodePolyline(firstSeg ?? []),
      endLat: firstSeg?.[firstSeg.length - 1]?.lat ?? input.startLat,
      endLng: firstSeg?.[firstSeg.length - 1]?.lng ?? input.startLng,
    },
  };
}

// ─── Interest → Places type mapping ──────────────────────────────────────────

const INTEREST_TO_TYPES: Record<string, string[]> = {
  water: ["natural_feature", "park", "tourist_attraction"],
  nature: ["park", "natural_feature", "campground"],
  urban: ["tourist_attraction", "point_of_interest", "establishment"],
  culture: ["museum", "art_gallery", "church", "hindu_temple", "mosque", "synagogue", "library"],
  food: ["restaurant", "cafe", "bakery", "food", "meal_takeaway"],
};

const TRAVEL_MODE_MAP: Record<string, string> = {
  walking: "walking",
  transit: "transit",
  driving: "driving",
};

// ─── Router ───────────────────────────────────────────────────────────────────

export const journeyRouter = router({
  /**
   * Create a new journey: select destination via AI + Places, build route, split into segments.
   * Returns the session ID and first segment only — destination is NEVER returned.
   */
  create: publicProcedure
    .input(
      z.object({
        travelMode: z.enum(["walking", "transit", "driving"]),
        distanceKm: z.number().positive(),
        interests: z.array(z.string()),
        limitations: z.array(z.string()),
        familiarity: z.enum(["tourist", "newcomer", "local", "expert"]).optional(),
        mood: z.enum(["relaxed", "adventurous", "cultural", "hidden_gems"]).optional(),
        startLat: z.number(),
        startLng: z.number(),
      })
    )
    .mutation(async ({ input }) => {
      const sessionId = nanoid(16);
      if (!hasLiveRouteServices()) {
        return createLocalMockJourney(input, sessionId);
      }

      const radiusMeters = Math.min(input.distanceKm * 1000, 50000); // Google Places max 50km

      // 1. Find candidate places using Google Places Nearby Search
      const placeTypes = input.interests.flatMap(i => INTEREST_TO_TYPES[i] ?? ["tourist_attraction"]);
      const uniqueTypes = Array.from(new Set(placeTypes));

      // Run a Places search for each type and collect candidates
      const candidatesMap = new Map<string, PlacesNearbyResult["results"][0]>();

      for (const type of uniqueTypes.slice(0, 3)) {
        try {
          const resp = await makeRequest<PlacesNearbyResult>(
            `/maps/api/place/nearbysearch/json?location=${input.startLat},${input.startLng}&radius=${radiusMeters}&type=${type}`
          );
          if (resp.status === "OK" || resp.status === "ZERO_RESULTS") {
            for (const place of (resp.results ?? []).slice(0, 10)) {
              candidatesMap.set(place.place_id, place);
            }
          }
        } catch (e) {
          console.warn(`[Journey] Places search failed for type ${type}:`, e);
        }
      }

      let candidates = Array.from(candidatesMap.values());

      // Fallback: if no candidates found, use tourist attractions
      if (candidates.length === 0) {
        try {
          const resp = await makeRequest<PlacesNearbyResult>(
            `/maps/api/place/nearbysearch/json?location=${input.startLat},${input.startLng}&radius=${radiusMeters}&type=tourist_attraction`
          );
          candidates = resp.results ?? [];
        } catch (e) {
          console.warn("[Journey] Fallback places search failed:", e);
        }
      }

      if (candidates.length === 0) {
        throw new Error("No interesting places found in your area. Try a larger distance or different interests.");
      }

      // 2. Use LLM to pick the best destination from candidates
      // We send only anonymized data to LLM — no place names in the response we return to client
      const candidateList = candidates
        .slice(0, 20)
        .map((c, i) => `${i + 1}. Types: ${c.types.slice(0, 3).join(", ")} | Distance: ~${Math.round(haversineDistance({ lat: input.startLat, lng: input.startLng }, c.geometry.location))}m`)
        .join("\n");

      let chosenIndex = 0;
      try {
        const llmResp = await invokeLLM({
          messages: [
            {
              role: "system",
              content: `You are a mystery adventure planner. Pick the single best destination for a traveler based on their preferences. Return ONLY a JSON object with field "index" (1-based integer).`,
            },
            {
              role: "user",
              content: `Travel mode: ${input.travelMode}
Distance willing to travel: ${input.distanceKm}km
Interests: ${input.interests.join(", ") || "general exploration"}
Limitations: ${input.limitations.join(", ") || "none"}

Candidates:
${candidateList}

Pick the most interesting, surprising, and fitting destination. Return JSON: {"index": <number>}`,
            },
          ],
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "destination_pick",
              strict: true,
              schema: {
                type: "object",
                properties: { index: { type: "integer" } },
                required: ["index"],
                additionalProperties: false,
              },
            },
          },
        });

        const parsed = JSON.parse(llmResp.choices[0].message.content as string);
        chosenIndex = Math.max(0, Math.min((parsed.index ?? 1) - 1, candidates.length - 1));
      } catch (e) {
        console.warn("[Journey] LLM pick failed, using random:", e);
        chosenIndex = Math.floor(Math.random() * candidates.length);
      }

      const destination = candidates[chosenIndex];

      // 3. Get directions from start to destination
      const travelMode = TRAVEL_MODE_MAP[input.travelMode] ?? "walking";
      let directionsData: DirectionsResult | null = null;

      try {
        directionsData = await makeRequest<DirectionsResult>(
          `/maps/api/directions/json?origin=${input.startLat},${input.startLng}&destination=${destination.geometry.location.lat},${destination.geometry.location.lng}&mode=${travelMode}`
        );
      } catch (e) {
        console.warn("[Journey] Directions API failed:", e);
        throw new Error("Could not compute route to destination. Please try again.");
      }

      if (!directionsData || directionsData.status !== "OK" || !directionsData.routes[0]) {
        throw new Error("No route found to destination. Try a different travel mode or distance.");
      }

      const route = directionsData.routes[0];
      const overviewPolyline = route.overview_polyline.points;
      const totalDistanceMeters = route.legs.reduce((sum, leg) => sum + leg.distance.value, 0);

      // 4. Decode polyline and split into 20 segments (5% each)
      const allPoints = decodePolyline(overviewPolyline);
      const NUM_SEGMENTS = 20;
      const segments = splitPolylineIntoSegments(allPoints, NUM_SEGMENTS);

      // 5. Create journey record in DB (destination stored server-side only)
      const journey = await createJourney({
        sessionId,
        travelMode: input.travelMode,
        distanceKm: input.distanceKm,
        interests: input.interests,
        limitations: input.limitations,
        startLat: input.startLat,
        startLng: input.startLng,
        destinationPlaceId: destination.place_id,
        destinationName: destination.name,
        destinationLat: destination.geometry.location.lat,
        destinationLng: destination.geometry.location.lng,
        fullRouteEncoded: overviewPolyline,
        totalDistanceMeters,
        totalSegments: NUM_SEGMENTS,
        currentSegmentIndex: 0,
        status: "active",
      });

      if (!journey) throw new Error("Failed to create journey");

      // 6. Store all segments in DB
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        if (!seg || seg.length === 0) continue;
        const endPoint = seg[seg.length - 1];
        const segDistMeters = seg.length > 1
          ? seg.reduce((sum, p, idx) => idx === 0 ? 0 : sum + haversineDistance(seg[idx - 1], p), 0)
          : 0;

        await createRouteSegment({
          journeyId: journey.id,
          segmentIndex: i,
          encodedPolyline: encodePolyline(seg),
          waypoints: seg,
          endLat: endPoint.lat,
          endLng: endPoint.lng,
          distanceMeters: Math.round(segDistMeters),
          isUnlocked: i === 0, // First segment unlocked immediately
          unlockedAt: i === 0 ? new Date() : undefined,
        });
      }

      // 7. Return session ID and first segment ONLY — no destination info
      const firstSeg = segments[0];
      return {
        sessionId,
        totalSegments: NUM_SEGMENTS,
        totalDistanceMeters,
        currentSegmentIndex: 0,
        segment: {
          index: 0,
          waypoints: firstSeg,
          encodedPolyline: encodePolyline(firstSeg ?? []),
          endLat: firstSeg?.[firstSeg.length - 1]?.lat ?? input.startLat,
          endLng: firstSeg?.[firstSeg.length - 1]?.lng ?? input.startLng,
        },
      };
    }),

  /**
   * Get the current unlocked segment for a journey session.
   * Never returns destination info.
   */
  getCurrentSegment: publicProcedure
    .input(z.object({ sessionId: z.string() }))
    .query(async ({ input }) => {
      const journey = await getJourneyBySessionId(input.sessionId);
      if (!journey) throw new Error("Journey not found");

      const seg = await getSegment(journey.id, journey.currentSegmentIndex);
      if (!seg) throw new Error("Segment not found");

      return {
        sessionId: input.sessionId,
        totalSegments: journey.totalSegments ?? 20,
        totalDistanceMeters: journey.totalDistanceMeters ?? 0,
        currentSegmentIndex: journey.currentSegmentIndex,
        status: journey.status,
        segment: {
          index: seg.segmentIndex,
          waypoints: seg.waypoints as Array<{ lat: number; lng: number }>,
          encodedPolyline: seg.encodedPolyline,
          endLat: seg.endLat,
          endLng: seg.endLng,
          distanceMeters: seg.distanceMeters,
        },
      };
    }),

  /**
   * Unlock the next segment when user is within proximity of current segment end.
   * Returns the new segment. Never returns destination info.
   */
  unlockNext: publicProcedure
    .input(
      z.object({
        sessionId: z.string(),
        userLat: z.number(),
        userLng: z.number(),
      })
    )
    .mutation(async ({ input }) => {
      const journey = await getJourneyBySessionId(input.sessionId);
      if (!journey) throw new Error("Journey not found");
      if (journey.status === "completed") {
        return { alreadyComplete: true, destinationName: journey.destinationName };
      }

      const currentSeg = await getSegment(journey.id, journey.currentSegmentIndex);
      if (!currentSeg) throw new Error("Current segment not found");

      // Check proximity to segment end
      const dist = haversineDistance(
        { lat: input.userLat, lng: input.userLng },
        { lat: currentSeg.endLat, lng: currentSeg.endLng }
      );

      const PROXIMITY_THRESHOLD = 200; // meters
      const totalSegments = journey.totalSegments ?? 20;
      const nextIndex = journey.currentSegmentIndex + 1;

      // If this is the last segment and user is close, journey is complete
      if (nextIndex >= totalSegments) {
        if (dist <= PROXIMITY_THRESHOLD) {
          await updateJourney(input.sessionId, { status: "completed" });
          return {
            alreadyComplete: false,
            journeyComplete: true,
            destinationName: journey.destinationName, // Reveal only on completion
            destinationLat: journey.destinationLat,
            destinationLng: journey.destinationLng,
          };
        }
        return { alreadyComplete: false, journeyComplete: false, tooFar: true, distanceToEnd: Math.round(dist) };
      }

      if (dist > PROXIMITY_THRESHOLD) {
        return { alreadyComplete: false, journeyComplete: false, tooFar: true, distanceToEnd: Math.round(dist) };
      }

      // Unlock next segment
      await unlockSegment(journey.id, nextIndex);
      await updateJourney(input.sessionId, { currentSegmentIndex: nextIndex });

      const nextSeg = await getSegment(journey.id, nextIndex);
      if (!nextSeg) throw new Error("Next segment not found");

      return {
        alreadyComplete: false,
        journeyComplete: false,
        tooFar: false,
        newSegmentIndex: nextIndex,
        segment: {
          index: nextSeg.segmentIndex,
          waypoints: nextSeg.waypoints as Array<{ lat: number; lng: number }>,
          encodedPolyline: nextSeg.encodedPolyline,
          endLat: nextSeg.endLat,
          endLng: nextSeg.endLng,
          distanceMeters: nextSeg.distanceMeters,
        },
      };
    }),
});
