import { describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";

function createContext(): TrpcContext {
  return {
    user: null,
    req: {
      protocol: "http",
      headers: {},
    } as TrpcContext["req"],
    res: {
      clearCookie: () => undefined,
    } as unknown as TrpcContext["res"],
  };
}

describe("journey local mode", () => {
  it("creates a mock journey when live route services are not configured", async () => {
    vi.stubEnv("BUILT_IN_FORGE_API_URL", "");
    vi.stubEnv("BUILT_IN_FORGE_API_KEY", "");
    vi.stubEnv("DATABASE_URL", "");
    vi.resetModules();

    const { appRouter } = await import("./routers");
    const caller = appRouter.createCaller(createContext());

    const created = await caller.journey.create({
      travelMode: "walking",
      distanceKm: 3,
      interests: ["urban", "culture"],
      limitations: ["none"],
      familiarity: "local",
      mood: "hidden_gems",
      startLat: 38.7223,
      startLng: -9.1393,
    });

    expect(created.totalSegments).toBe(20);
    expect(created.segment.waypoints.length).toBeGreaterThan(0);

    const current = await caller.journey.getCurrentSegment({
      sessionId: created.sessionId,
    });

    expect(current.segment.index).toBe(0);
    expect(current.status).toBe("active");

    vi.unstubAllEnvs();
  });
});
