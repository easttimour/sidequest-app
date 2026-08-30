import { describe, expect, it } from "vitest";

// ─── Inline the pure functions for testing ────────────────────────────────────
// These mirror the implementations in server/routers/journey.ts

interface LatLng { lat: number; lng: number; }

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

function splitPolylineIntoSegments(points: LatLng[], numSegments: number): LatLng[][] {
  if (points.length < 2) return [points];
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

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("haversineDistance", () => {
  it("returns 0 for identical points", () => {
    const p = { lat: 51.5, lng: -0.1 };
    expect(haversineDistance(p, p)).toBeCloseTo(0, 1);
  });

  it("computes ~111km per degree of latitude", () => {
    const a = { lat: 0, lng: 0 };
    const b = { lat: 1, lng: 0 };
    const dist = haversineDistance(a, b);
    expect(dist).toBeGreaterThan(110000);
    expect(dist).toBeLessThan(112000);
  });

  it("proximity threshold: 100m apart is within 150m", () => {
    // ~100m north
    const a = { lat: 51.5, lng: -0.1 };
    const b = { lat: 51.5009, lng: -0.1 }; // ~100m
    const dist = haversineDistance(a, b);
    expect(dist).toBeLessThan(150);
  });

  it("proximity threshold: 300m apart is outside 150m", () => {
    const a = { lat: 51.5, lng: -0.1 };
    const b = { lat: 51.503, lng: -0.1 }; // ~333m
    const dist = haversineDistance(a, b);
    expect(dist).toBeGreaterThan(150);
  });
});

describe("polyline encode/decode roundtrip", () => {
  it("encodes and decodes a simple path accurately", () => {
    const original: LatLng[] = [
      { lat: 51.5, lng: -0.1 },
      { lat: 51.51, lng: -0.09 },
      { lat: 51.52, lng: -0.08 },
    ];
    const encoded = encodePolyline(original);
    const decoded = decodePolyline(encoded);
    expect(decoded).toHaveLength(original.length);
    decoded.forEach((p, i) => {
      expect(p.lat).toBeCloseTo(original[i].lat, 4);
      expect(p.lng).toBeCloseTo(original[i].lng, 4);
    });
  });

  it("handles negative coordinates", () => {
    const original: LatLng[] = [
      { lat: -33.87, lng: 151.21 },
      { lat: -33.88, lng: 151.22 },
    ];
    const encoded = encodePolyline(original);
    const decoded = decodePolyline(encoded);
    expect(decoded[0].lat).toBeCloseTo(-33.87, 4);
    expect(decoded[1].lng).toBeCloseTo(151.22, 4);
  });
});

describe("splitPolylineIntoSegments", () => {
  it("returns the correct number of segments", () => {
    const points: LatLng[] = Array.from({ length: 100 }, (_, i) => ({
      lat: 51.5 + i * 0.001,
      lng: -0.1,
    }));
    const segments = splitPolylineIntoSegments(points, 20);
    expect(segments).toHaveLength(20);
  });

  it("each segment has at least one point", () => {
    const points: LatLng[] = Array.from({ length: 40 }, (_, i) => ({
      lat: 51.5 + i * 0.001,
      lng: -0.1,
    }));
    const segments = splitPolylineIntoSegments(points, 20);
    segments.forEach(seg => {
      expect(seg.length).toBeGreaterThan(0);
    });
  });

  it("handles a single-point input gracefully", () => {
    const points: LatLng[] = [{ lat: 51.5, lng: -0.1 }];
    const segments = splitPolylineIntoSegments(points, 5);
    expect(segments.length).toBeGreaterThan(0);
  });

  it("the last segment ends near the last point of the path", () => {
    const points: LatLng[] = Array.from({ length: 50 }, (_, i) => ({
      lat: 51.5 + i * 0.001,
      lng: -0.1,
    }));
    const segments = splitPolylineIntoSegments(points, 20);
    const lastSeg = segments[segments.length - 1];
    const lastPoint = lastSeg[lastSeg.length - 1];
    const expectedEnd = points[points.length - 1];
    // Should be within 500m of the true end
    expect(haversineDistance(lastPoint, expectedEnd)).toBeLessThan(500);
  });
});
