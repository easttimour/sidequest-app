import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { MapView } from "@/components/Map";
import JourneySettings from "@/components/JourneySettings";
import {
  MapPin,
  Navigation as NavIcon,
  ChevronUp,
  Sparkles,
  Trophy,
  RotateCcw,
  Eye,
  Loader2,
  Compass,
  Settings as SettingsIcon,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface LatLng { lat: number; lng: number; }

interface SegmentData {
  index: number;
  waypoints: LatLng[];
  encodedPolyline: string;
  endLat: number;
  endLng: number;
  distanceMeters?: number;
}

interface JourneyState {
  sessionId: string;
  totalSegments: number;
  totalDistanceMeters: number;
  currentSegmentIndex: number;
  segment: SegmentData;
  travelMode: string;
}

const HAS_GOOGLE_MAPS = Boolean(import.meta.env.VITE_FRONTEND_FORGE_API_KEY);

// ─── Haversine (client-side for proximity checks) ─────────────────────────────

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

// ─── Map Styles (dark mystery theme) ─────────────────────────────────────────

const DARK_MAP_STYLES: google.maps.MapTypeStyle[] = [
  { elementType: "geometry", stylers: [{ color: "#1c1410" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#0f0f1a" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#4a4a6a" }] },
  { featureType: "administrative.locality", elementType: "labels.text.fill", stylers: [{ color: "#6a6a8a" }] },
  { featureType: "poi", elementType: "labels.text.fill", stylers: [{ color: "#4a4a6a" }] },
  { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#0d1a0d" }] },
  { featureType: "poi.park", elementType: "labels.text.fill", stylers: [{ color: "#2a4a2a" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#1a1a2e" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#212135" }] },
  { featureType: "road", elementType: "labels.text.fill", stylers: [{ color: "#3a3a5a" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#1e1e35" }] },
  { featureType: "road.highway", elementType: "geometry.stroke", stylers: [{ color: "#2a2a45" }] },
  { featureType: "road.highway", elementType: "labels.text.fill", stylers: [{ color: "#5a5a7a" }] },
  { featureType: "transit", elementType: "geometry", stylers: [{ color: "#1a1a2e" }] },
  { featureType: "transit.station", elementType: "labels.text.fill", stylers: [{ color: "#4a4a6a" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#0a0a1a" }] },
  { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#1a2a4a" }] },
  { featureType: "water", elementType: "labels.text.stroke", stylers: [{ color: "#0a0a1a" }] },
];

function MockMapCanvas({ segment, userPos }: { segment: SegmentData; userPos: LatLng | null }) {
  const path = segment.waypoints.length > 1
    ? segment.waypoints
    : [
        userPos ?? { lat: segment.endLat, lng: segment.endLng },
        { lat: segment.endLat, lng: segment.endLng },
      ];

  const lats = path.map(point => point.lat);
  const lngs = path.map(point => point.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const latRange = Math.max(maxLat - minLat, 0.0001);
  const lngRange = Math.max(maxLng - minLng, 0.0001);

  const toCanvasPoint = (point: LatLng) => ({
    x: 12 + ((point.lng - minLng) / lngRange) * 76,
    y: 88 - ((point.lat - minLat) / latRange) * 76,
  });

  const polyline = path
    .map(point => {
      const canvasPoint = toCanvasPoint(point);
      return `${canvasPoint.x},${canvasPoint.y}`;
    })
    .join(" ");
  const start = toCanvasPoint(path[0]);
  const end = toCanvasPoint(path[path.length - 1]);
  const current = userPos ? toCanvasPoint(userPos) : start;

  return (
    <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(255,140,0,0.12),transparent_34%),linear-gradient(180deg,#15100d_0%,#0b0908_100%)]">
      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
        <defs>
          <pattern id="mock-grid" width="10" height="10" patternUnits="userSpaceOnUse">
            <path d="M 10 0 L 0 0 0 10" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="0.35" />
          </pattern>
        </defs>
        <rect width="100" height="100" fill="url(#mock-grid)" />
        <polyline
          points={polyline}
          fill="none"
          stroke="#FF8C00"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="2.5 2.5"
        />
        <circle cx={start.x} cy={start.y} r="1.8" fill="#5a3920" stroke="#FF8C00" strokeWidth="0.6" />
        <circle cx={end.x} cy={end.y} r="2.2" fill="#FF8C00" stroke="rgba(255,255,255,0.55)" strokeWidth="0.7" />
        <circle cx={current.x} cy={current.y} r="1.6" fill="#f6dfb5" stroke="#FF8C00" strokeWidth="0.8" />
      </svg>
      <div className="absolute inset-x-6 top-28 text-center pointer-events-none">
        <p className="text-primary text-xs uppercase tracking-[0.28em] font-semibold">Local compass mode</p>
        <p className="text-muted-foreground text-xs mt-2">Live Google Maps keys are not connected yet.</p>
      </div>
    </div>
  );
}

// ─── Completion Screen ────────────────────────────────────────────────────────

function CompletionScreen({ destinationName, onRestart }: { destinationName: string; onRestart: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="absolute inset-0 z-50 bg-background/95 backdrop-blur-xl flex flex-col items-center justify-center px-8 text-center"
    >
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.2, duration: 0.6, ease: [0.23, 1, 0.32, 1] as [number, number, number, number] }}
        className="space-y-8"
      >
        <div className="relative flex items-center justify-center w-28 h-28 mx-auto">
          <div className="absolute inset-0 rounded-full bg-primary/20 glow-gold" />
          <Trophy className="w-14 h-14 text-primary relative z-10" />
        </div>

        <div className="space-y-3">
          <p className="text-muted-foreground text-sm uppercase tracking-widest">You have arrived</p>
          <h1 className="font-display text-4xl font-semibold text-foreground leading-tight">
            The mystery<br />
            <span className="text-gold-gradient italic">is revealed</span>
          </h1>
        </div>

        <div className="glass-card rounded-2xl px-6 py-5 space-y-2 border-gradient">
          <div className="flex items-center justify-center gap-2 text-primary">
            <Eye className="w-4 h-4" />
            <span className="text-xs uppercase tracking-widest font-medium">Your destination was</span>
          </div>
          <p className="font-display text-2xl font-semibold text-foreground">{destinationName || "A mystery place"}</p>
        </div>

        <div className="space-y-3 w-full">
          <button
            onClick={onRestart}
            className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl bg-primary text-primary-foreground font-semibold text-base glow-gold-sm hover:brightness-110 active:scale-[0.98] transition-all"
          >
            <RotateCcw className="w-5 h-5" />
            Start a New Adventure
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

// ─── Main Navigation Component ────────────────────────────────────────────────

export default function Navigation() {
  const [, setLocation] = useLocation();
  const mapRef = useRef<google.maps.Map | null>(null);
  const userMarkerRef = useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  const segmentPolylineRef = useRef<google.maps.Polyline | null>(null);
  const waypointMarkerRef = useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const isUnlockingRef = useRef(false);

  const [journey, setJourney] = useState<JourneyState | null>(null);
  const [userPos, setUserPos] = useState<LatLng | null>(null);
  const [distanceToEnd, setDistanceToEnd] = useState<number | null>(null);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [showUnlockFlash, setShowUnlockFlash] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const [destinationName, setDestinationName] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [showSegmentCount, setShowSegmentCount] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [showHUD, setShowHUD] = useState(true);

  const unlockNext = trpc.journey.unlockNext.useMutation();

  // Load journey from localStorage
  useEffect(() => {
    const stored = localStorage.getItem("wanderblind_journey");
    if (!stored) {
      setLocation("/");
      return;
    }
    try {
      const parsed = JSON.parse(stored) as JourneyState;
      setJourney(parsed);
    } catch {
      setLocation("/");
    }
  }, [setLocation]);

  // Load settings from localStorage
  useEffect(() => {
    const saved = localStorage.getItem("sidequest_show_segment_count");
    if (saved !== null) {
      setShowSegmentCount(JSON.parse(saved));
    }
  }, []);

  // Draw segment polyline on map
  const drawSegment = useCallback((segment: SegmentData, map: google.maps.Map) => {
    // Remove old polyline
    if (segmentPolylineRef.current) {
      segmentPolylineRef.current.setMap(null);
    }

    const path = segment.waypoints.map(p => ({ lat: p.lat, lng: p.lng }));
    if (path.length < 2) return;

    // Create dotted line using symbols (similar to Google Maps walking navigation)
    const dottedLineSymbol = {
      path: google.maps.SymbolPath.CIRCLE,
      fillOpacity: 1,
      scale: 2,
      fillColor: "#FF8C00",
      strokeColor: "#FF8C00",
      strokeWeight: 0.5,
    };

    segmentPolylineRef.current = new google.maps.Polyline({
      path,
      geodesic: true,
      strokeColor: "#FF8C00",
      strokeOpacity: 0.3,
      strokeWeight: 2,
      icons: [
        {
          icon: dottedLineSymbol,
          offset: "0",
          repeat: "12px",
        },
      ],
      map,
    });

    // Add pulsing waypoint dot at segment end
    if (waypointMarkerRef.current) {
      waypointMarkerRef.current.map = null;
    }
    const endPoint = path[path.length - 1];
    const style = document.createElement("style");
    style.textContent = `
      @keyframes pulse-waypoint {
        0%, 100% { box-shadow: 0 0 16px rgba(255,140,0,0.6), inset 0 0 8px rgba(255,140,0,0.3); }
        50% { box-shadow: 0 0 24px rgba(255,140,0,0.9), inset 0 0 12px rgba(255,140,0,0.5); }
      }
      .waypoint-pulse { animation: pulse-waypoint 2s ease-in-out infinite; }
    `;
    document.head.appendChild(style);
    const div = document.createElement("div");
    div.className = "waypoint-pulse";
    div.style.cssText = `
      width: 16px; height: 16px;
      background: #FF8C00;
      border-radius: 50%;
      border: 2px solid rgba(255,140,0,0.6);
      box-shadow: 0 0 16px rgba(255,140,0,0.6), inset 0 0 8px rgba(255,140,0,0.3);
    `;
    waypointMarkerRef.current = new google.maps.marker.AdvancedMarkerElement({
      map,
      position: endPoint,
      title: "Next waypoint",
      content: div,
    });

    // Fit map to show full segment
    const bounds = new google.maps.LatLngBounds();
    path.forEach(p => bounds.extend(p));
    map.fitBounds(bounds, { top: 80, right: 20, bottom: 200, left: 20 });
  }, []);

  // Initialize map when ready
  const handleMapReady = useCallback((map: google.maps.Map) => {
    mapRef.current = map;

    map.setOptions({
      styles: DARK_MAP_STYLES,
      disableDefaultUI: true,
      gestureHandling: "greedy",
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: false,
      zoomControl: false,
    });

    setMapReady(true);
  }, []);

  // Draw segment when both map and journey are ready
  useEffect(() => {
    if (mapReady && journey && mapRef.current) {
      drawSegment(journey.segment, mapRef.current);
    }
  }, [mapReady, journey, drawSegment]);

  // Update user marker position
  const updateUserMarker = useCallback((pos: LatLng) => {
    const map = mapRef.current;
    if (!map) return;

    if (userMarkerRef.current) {
      userMarkerRef.current.position = pos;
    } else {
      const el = document.createElement("div");
      el.style.cssText = `
        width: 18px; height: 18px;
        background: #FF8C00;
        border-radius: 50%;
        border: 3px solid rgba(255,140,0,0.3);
        box-shadow: 0 0 0 6px rgba(255,140,0,0.15), 0 2px 8px rgba(0,0,0,0.4);
        position: relative;
      `;
      userMarkerRef.current = new google.maps.marker.AdvancedMarkerElement({
        map,
        position: pos,
        title: "You",
        content: el,
      });
    }
  }, []);

  // Handle GPS position updates
  const handlePositionUpdate = useCallback(async (pos: GeolocationPosition) => {
    const newPos = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    setUserPos(newPos);
    updateUserMarker(newPos);

    const currentJourney = journey;
    if (!currentJourney) return;

    const seg = currentJourney.segment;
    const dist = haversineDistance(newPos, { lat: seg.endLat, lng: seg.endLng });
    setDistanceToEnd(Math.round(dist));

    // Check proximity threshold (150m)
    if (dist <= 150 && !isUnlockingRef.current) {
      isUnlockingRef.current = true;
      setIsUnlocking(true);

      try {
        const result = await unlockNext.mutateAsync({
          sessionId: currentJourney.sessionId,
          userLat: newPos.lat,
          userLng: newPos.lng,
        });

        if (result.journeyComplete) {
          setIsComplete(true);
          setDestinationName((result as { destinationName?: string | null }).destinationName ?? "");
          if (watchIdRef.current !== null) {
            navigator.geolocation.clearWatch(watchIdRef.current);
          }
        } else if (!result.tooFar && result.segment) {
          // New segment unlocked!
          const newSegment = result.segment as SegmentData;
          const updatedJourney: JourneyState = {
            ...currentJourney,
            currentSegmentIndex: result.newSegmentIndex ?? currentJourney.currentSegmentIndex + 1,
            segment: newSegment,
          };
          setJourney(updatedJourney);
          localStorage.setItem("wanderblind_journey", JSON.stringify(updatedJourney));

          if (mapRef.current) {
            drawSegment(newSegment, mapRef.current);
          }

          setShowUnlockFlash(true);
          setTimeout(() => setShowUnlockFlash(false), 2000);
          toast.success("New path unlocked!", { description: `Segment ${(result.newSegmentIndex ?? 0) + 1} of ${currentJourney.totalSegments}` });
        }
      } catch (err) {
        console.warn("[Navigation] Unlock failed:", err);
      } finally {
        setIsUnlocking(false);
        // Allow re-checking after 5 seconds
        setTimeout(() => { isUnlockingRef.current = false; }, 5000);
      }
    }
  }, [journey, unlockNext, drawSegment, updateUserMarker]);

  // Start GPS watch
  useEffect(() => {
    if (!journey) return;

    if (!navigator.geolocation) {
      toast.error("Geolocation not supported");
      return;
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      handlePositionUpdate,
      (err) => console.warn("[GPS] Error:", err),
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
    );

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, [journey?.sessionId]); // Only restart watch when session changes

  // Center map on user
  const centerOnUser = useCallback(() => {
    if (userPos && mapRef.current) {
      mapRef.current.panTo(userPos);
      mapRef.current.setZoom(16);
    }
  }, [userPos]);

  const handleRestart = () => {
    localStorage.removeItem("wanderblind_journey");
    localStorage.removeItem("wanderblind_session");
    setLocation("/");
  };

  if (!journey) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </div>
    );
  }

  const progressPercent = Math.round(((journey.currentSegmentIndex) / journey.totalSegments) * 100);
  const segmentNum = journey.currentSegmentIndex + 1;

  return (
    <div className="relative w-full h-screen overflow-hidden bg-background">
      {/* Full-screen map */}
      {HAS_GOOGLE_MAPS ? (
        <MapView
          className="absolute inset-0 w-full h-full"
          initialCenter={journey.segment.waypoints[0] ?? { lat: 51.5, lng: -0.1 }}
          initialZoom={15}
          onMapReady={handleMapReady}
        />
      ) : (
        <MockMapCanvas segment={journey.segment} userPos={userPos} />
      )}

      {/* Segment unlock flash overlay */}
      <AnimatePresence>
        {showUnlockFlash && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-30 pointer-events-none"
            style={{ background: "radial-gradient(ellipse at center, oklch(0.82 0.12 85 / 0.15) 0%, transparent 70%)" }}
          />
        )}
      </AnimatePresence>

      {/* Top HUD */}
      <AnimatePresence>
        {showHUD && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] as [number, number, number, number] }}
            className="absolute top-0 left-0 right-0 z-20 px-4 pt-safe-top pt-4"
          >
            <div className="glass-card rounded-2xl p-4 space-y-3">
              {/* Title row */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-primary" />
                  <span className="font-display text-sm font-semibold text-foreground">Side Quest</span>
                </div>
                <button
                  onClick={() => setShowSettings(true)}
                  className="p-1.5 hover:bg-secondary rounded-lg transition-colors"
                >
                  <SettingsIcon className="w-4 h-4 text-muted-foreground hover:text-foreground" />
                </button>
              </div>

              {/* Progress bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">
                    Segment <span className="text-foreground font-semibold">{showSegmentCount ? segmentNum : "?"}</span> of {showSegmentCount ? journey.totalSegments : "?"}
                  </span>
                  <span className="text-xs text-primary font-semibold">{progressPercent}%</span>
                </div>
                <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
                  <motion.div
                    className="h-full bg-primary rounded-full"
                    initial={{ width: 0 }}
                    animate={{ width: `${progressPercent}%` }}
                    transition={{ duration: 0.6, ease: [0.23, 1, 0.32, 1] as [number, number, number, number] }}
                  />
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom HUD */}
      <div className="absolute bottom-0 left-0 right-0 z-20 px-4 pb-safe-bottom pb-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.4, ease: [0.23, 1, 0.32, 1] as [number, number, number, number] }}
          className="glass-card rounded-2xl p-4 space-y-4"
        >
          {/* Mystery status */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center flex-shrink-0">
              <Compass className="w-5 h-5 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-foreground font-semibold text-sm">Destination: Unknown</p>
              <p className="text-muted-foreground text-xs truncate">
                {isUnlocking
                  ? "Unlocking next segment..."
                  : distanceToEnd !== null
                  ? distanceToEnd > 150
                    ? `${distanceToEnd}m to next waypoint`
                    : "Approaching waypoint..."
                  : "Follow the golden path"}
              </p>
            </div>
            {isUnlocking && <Loader2 className="w-4 h-4 text-primary animate-spin flex-shrink-0" />}
          </div>

          {/* Proximity indicator */}
          {distanceToEnd !== null && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Proximity to waypoint</span>
                <span className={`text-xs font-semibold ${distanceToEnd <= 150 ? "text-primary" : "text-muted-foreground"}`}>
                  {distanceToEnd <= 150 ? "Close!" : `${distanceToEnd}m`}
                </span>
              </div>
              <div className="h-1 bg-secondary rounded-full overflow-hidden">
                <motion.div
                  className={`h-full rounded-full transition-colors ${distanceToEnd <= 150 ? "bg-primary" : "bg-muted-foreground/40"}`}
                  animate={{ width: `${Math.max(5, Math.min(100, 100 - (distanceToEnd / 500) * 100))}%` }}
                  transition={{ duration: 0.5 }}
                />
              </div>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex gap-2">
            <button
              onClick={centerOnUser}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-secondary text-foreground text-sm font-medium hover:bg-accent transition-colors active:scale-[0.97]"
            >
              <NavIcon className="w-4 h-4" />
              Center
            </button>
            <button
              onClick={() => setShowHUD(h => !h)}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-secondary text-foreground text-sm font-medium hover:bg-accent transition-colors active:scale-[0.97]"
            >
              <ChevronUp className={`w-4 h-4 transition-transform ${showHUD ? "" : "rotate-180"}`} />
              {showHUD ? "Hide" : "Show"} HUD
            </button>
            <button
              onClick={handleRestart}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-secondary text-muted-foreground text-sm font-medium hover:bg-accent transition-colors active:scale-[0.97]"
            >
              <RotateCcw className="w-4 h-4" />
              Restart
            </button>
          </div>
        </motion.div>
      </div>

      {/* GPS acquiring indicator */}
      {!userPos && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20">
          <div className="glass-card rounded-2xl px-6 py-4 flex items-center gap-3">
            <MapPin className="w-5 h-5 text-primary animate-bounce" />
            <span className="text-sm text-foreground">Acquiring GPS signal...</span>
          </div>
        </div>
      )}

      {/* Completion screen */}
      {isComplete && (
        <CompletionScreen destinationName={destinationName} onRestart={handleRestart} />
      )}

      {/* Settings Panel */}
      <JourneySettings
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
        onSettingChange={(value) => setShowSegmentCount(value)}
      />
    </div>
  );
}
