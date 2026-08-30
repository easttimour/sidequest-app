import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Bus,
  Car,
  Check,
  CheckCircle2,
  Footprints,
  Landmark,
  Loader2,
  LocateFixed,
  MapPin,
  Sparkles,
  Trees,
  UtensilsCrossed,
  Waves,
} from "lucide-react";
import BrandMark from "@/components/BrandMark";
import Creating from "./Creating";

type TravelMode = "walking" | "transit" | "driving";
type DistanceOption = 3 | 10 | 50 | 100 | "surprise";
type Interest = "water" | "nature" | "urban" | "culture" | "food";
type Limitation = "no_stairs" | "no_crowded" | "no_touristy" | "none";
type Familiarity = "tourist" | "newcomer" | "local" | "expert";
type Mood = "relaxed" | "adventurous" | "cultural" | "hidden_gems";

interface OnboardingState {
  travelMode: TravelMode | null;
  distanceKm: DistanceOption | null;
  interests: Interest[];
  limitations: Limitation[];
  familiarity: Familiarity | null;
  mood: Mood | null;
}

type Option<T extends string | number> = {
  id: T;
  label: string;
  sublabel: string;
  icon?: React.ReactNode;
};

const travelModes: Option<TravelMode>[] = [
  { id: "walking", label: "On foot", sublabel: "The whole quest stays walkable", icon: <Footprints className="h-5 w-5" /> },
  { id: "transit", label: "Walk + transport", sublabel: "Metro, bus or train when useful", icon: <Bus className="h-5 w-5" /> },
  { id: "driving", label: "Car", sublabel: "Drive first, explore on foot after", icon: <Car className="h-5 w-5" /> },
];

const distanceOptions: Option<DistanceOption>[] = [
  { id: 3, label: "Close", sublabel: "Up to 3 km" },
  { id: 10, label: "Medium", sublabel: "Up to 10 km" },
  { id: 50, label: "Far", sublabel: "Up to 50 km" },
  { id: 100, label: "Full day", sublabel: "Up to 100 km" },
  { id: "surprise", label: "Surprise me", sublabel: "Anything that fits into one day" },
];

const interestOptions: Option<Interest>[] = [
  { id: "water", label: "Water", sublabel: "Coast, river, viewpoints", icon: <Waves className="h-5 w-5" /> },
  { id: "nature", label: "Nature", sublabel: "Parks, trails, open air", icon: <Trees className="h-5 w-5" /> },
  { id: "urban", label: "City", sublabel: "Streets, architecture, strange corners", icon: <Building2 className="h-5 w-5" /> },
  { id: "culture", label: "Culture", sublabel: "History, art, local character", icon: <Landmark className="h-5 w-5" /> },
  { id: "food", label: "Food", sublabel: "A stop worth tasting", icon: <UtensilsCrossed className="h-5 w-5" /> },
];

const limitationOptions: Option<Limitation>[] = [
  { id: "no_stairs", label: "Avoid steep terrain", sublabel: "Keep climbs and stairs low", icon: <AlertTriangle className="h-5 w-5" /> },
  { id: "no_crowded", label: "Avoid crowds", sublabel: "Prefer quieter places", icon: <AlertTriangle className="h-5 w-5" /> },
  { id: "no_touristy", label: "Skip tourist classics", sublabel: "Look beyond obvious landmarks", icon: <AlertTriangle className="h-5 w-5" /> },
  { id: "none", label: "No restrictions", sublabel: "Keep every direction open", icon: <CheckCircle2 className="h-5 w-5" /> },
];

const familiarityOptions: Option<Familiarity>[] = [
  { id: "tourist", label: "First time here", sublabel: "The city is new to me" },
  { id: "newcomer", label: "Still discovering", sublabel: "I know the main places" },
  { id: "local", label: "Local", sublabel: "I know the city well" },
  { id: "expert", label: "Show me the hidden layer", sublabel: "The obvious routes will not work" },
];

const moodOptions: Option<Mood>[] = [
  { id: "relaxed", label: "Easy", sublabel: "Low effort, room to breathe" },
  { id: "adventurous", label: "Adventure", sublabel: "Give the day some edge" },
  { id: "cultural", label: "Curious", sublabel: "A place with a story" },
  { id: "hidden_gems", label: "Unknown", sublabel: "Avoid the obvious answer" },
];

const stepCopy = [
  { label: "Move", title: "How do you want to move?", copy: "Pick the mode for this quest." },
  { label: "Range", title: "How far can the day go?", copy: "This is the maximum search radius." },
  { label: "Pull", title: "What should pull you forward?", copy: "Choose one or more signals." },
  { label: "Limits", title: "Anything we must avoid?", copy: "Select every boundary that matters." },
  { label: "City", title: "How well do you know this place?", copy: "We use this to avoid predictable picks." },
  { label: "Mood", title: "What kind of day is this?", copy: "One choice is enough." },
] as const;

function ChoiceButton<T extends string | number>({ option, selected, onClick }: { option: Option<T>; selected: boolean; onClick: () => void }) {
  return (
    <motion.button
      variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } }}
      type="button"
      data-selected={selected}
      onClick={onClick}
      className="sq-choice"
    >
      {option.icon && <span className="sq-icon">{option.icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-extrabold text-foreground">{option.label}</span>
        <span className="mt-0.5 block text-sm leading-5 text-muted-foreground">{option.sublabel}</span>
      </span>
      <span className={`flex h-5 w-5 flex-none items-center justify-center border ${selected ? "border-[#d8761d] bg-[#b42d2d] text-[#f8ead1]" : "border-border text-transparent"}`}>
        <Check className="h-3.5 w-3.5" />
      </span>
    </motion.button>
  );
}

function GPSStep({ onLocationAcquired }: { onLocationAcquired: (lat: number, lng: number) => void }) {
  const [status, setStatus] = useState<"idle" | "acquiring" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  const acquireLocation = () => {
    if (!window.isSecureContext && window.location.hostname !== "localhost") {
      setStatus("error");
      setErrorMsg("Location access requires HTTPS. Open the secure version of SideQuest.");
      return;
    }
    if (!navigator.geolocation) {
      setStatus("error");
      setErrorMsg("This browser does not provide GPS access.");
      return;
    }

    setStatus("acquiring");
    setErrorMsg("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        sessionStorage.setItem("sidequest_last_location", JSON.stringify({ lat: latitude, lng: longitude }));
        setStatus("success");
        window.setTimeout(() => onLocationAcquired(latitude, longitude), 500);
      },
      (error) => {
        setStatus("error");
        if (error.code === error.PERMISSION_DENIED) {
          setErrorMsg("Location permission is blocked. Allow it in your browser settings, then try again.");
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          setErrorMsg("No GPS signal yet. Move near a window or try from your phone.");
        } else {
          setErrorMsg("The GPS request took too long. Try again.");
        }
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }
    );
  };

  return (
    <div className="sq-panel p-5 sm:p-6">
      <div className="flex items-start gap-4">
        <div className="relative flex h-14 w-14 flex-none items-center justify-center border border-[#d8761d]/50 bg-[#2b201a] text-[#d8761d]">
          {status === "acquiring" && <span className="pulse-ring absolute inset-0 border border-[#d8761d]" />}
          {status === "acquiring" ? <Loader2 className="h-6 w-6 animate-spin" /> : status === "success" ? <MapPin className="h-6 w-6" /> : <LocateFixed className="h-6 w-6" />}
        </div>
        <div>
          <p className="font-extrabold text-foreground">
            {status === "success" ? "Signal found" : status === "acquiring" ? "Finding your position" : "Use your real starting point"}
          </p>
          <p className="mt-1 text-sm leading-5 text-muted-foreground">
            {status === "success" ? "Building a quest from exactly where you are." : "SideQuest needs GPS to choose a reachable route. Your destination stays hidden."}
          </p>
        </div>
      </div>

      {status === "error" && <p className="mt-4 border-l-2 border-destructive pl-3 text-sm leading-5 text-destructive">{errorMsg}</p>}

      {status !== "success" && (
        <button data-testid="gps-start" type="button" onClick={acquireLocation} disabled={status === "acquiring"} className="sq-button-primary mt-5 w-full">
          {status === "acquiring" ? <Loader2 className="h-5 w-5 animate-spin" /> : <LocateFixed className="h-5 w-5" />}
          {status === "error" ? "Try GPS again" : status === "acquiring" ? "Locating..." : "Use my location"}
        </button>
      )}
    </div>
  );
}

export default function Onboarding() {
  const [, setLocation] = useLocation();
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [state, setState] = useState<OnboardingState>({
    travelMode: null,
    distanceKm: null,
    interests: [],
    limitations: [],
    familiarity: null,
    mood: null,
  });
  const [isCreating, setIsCreating] = useState(false);
  const [creatingStep, setCreatingStep] = useState(0);
  const createJourney = trpc.journey.create.useMutation();

  const canProceed = [
    state.travelMode !== null,
    state.distanceKm !== null,
    state.interests.length > 0,
    state.limitations.length > 0,
    state.familiarity !== null,
    state.mood !== null,
  ][step] ?? false;

  const goNext = () => {
    setDirection(1);
    setStep(current => Math.min(current + 1, 6));
  };

  const goPrev = () => {
    setDirection(-1);
    setStep(current => Math.max(current - 1, 0));
  };

  const toggleInterest = (id: Interest) => {
    setState(current => ({
      ...current,
      interests: current.interests.includes(id) ? current.interests.filter(item => item !== id) : [...current.interests, id],
    }));
  };

  const toggleLimitation = (id: Limitation) => {
    setState(current => id === "none"
      ? { ...current, limitations: ["none"] }
      : {
          ...current,
          limitations: current.limitations.includes(id)
            ? current.limitations.filter(item => item !== id)
            : [...current.limitations.filter(item => item !== "none"), id],
        });
  };

  const startJourney = async (lat: number, lng: number) => {
    if (!state.travelMode || !state.distanceKm || isCreating) return;
    setIsCreating(true);
    const timers = [
      window.setTimeout(() => setCreatingStep(1), 700),
      window.setTimeout(() => setCreatingStep(2), 1700),
      window.setTimeout(() => setCreatingStep(3), 3000),
    ];

    const distanceKm = state.distanceKm === "surprise"
      ? [3, 10, 25, 50, 100][Math.floor(Math.random() * 5)]
      : state.distanceKm;

    try {
      const result = await createJourney.mutateAsync({
        travelMode: state.travelMode,
        distanceKm,
        interests: state.interests,
        limitations: state.limitations,
        familiarity: state.familiarity ?? "local",
        mood: state.mood ?? "hidden_gems",
        startLat: lat,
        startLng: lng,
      });

      localStorage.setItem("wanderblind_session", result.sessionId);
      localStorage.setItem("wanderblind_journey", JSON.stringify({
        sessionId: result.sessionId,
        totalSegments: result.totalSegments,
        totalDistanceMeters: result.totalDistanceMeters,
        currentSegmentIndex: 0,
        segment: result.segment,
        travelMode: state.travelMode,
      }));
      setLocation("/navigate");
    } catch (error) {
      timers.forEach(window.clearTimeout);
      toast.error(error instanceof Error ? error.message : "Could not build this quest");
      setIsCreating(false);
      setCreatingStep(0);
    }
  };

  if (isCreating) return <Creating activeStep={creatingStep} />;

  const renderOptions = () => {
    if (step === 0) return travelModes.map(option => <ChoiceButton key={option.id} option={option} selected={state.travelMode === option.id} onClick={() => setState(current => ({ ...current, travelMode: option.id }))} />);
    if (step === 1) return distanceOptions.map(option => <ChoiceButton key={String(option.id)} option={option} selected={state.distanceKm === option.id} onClick={() => setState(current => ({ ...current, distanceKm: option.id }))} />);
    if (step === 2) return interestOptions.map(option => <ChoiceButton key={option.id} option={option} selected={state.interests.includes(option.id)} onClick={() => toggleInterest(option.id)} />);
    if (step === 3) return limitationOptions.map(option => <ChoiceButton key={option.id} option={option} selected={state.limitations.includes(option.id)} onClick={() => toggleLimitation(option.id)} />);
    if (step === 4) return familiarityOptions.map(option => <ChoiceButton key={option.id} option={option} selected={state.familiarity === option.id} onClick={() => setState(current => ({ ...current, familiarity: option.id }))} />);
    return moodOptions.map(option => <ChoiceButton key={option.id} option={option} selected={state.mood === option.id} onClick={() => setState(current => ({ ...current, mood: option.id }))} />);
  };

  return (
    <main className="grid min-h-[100dvh] place-items-center stars-bg p-3 sm:p-6">
      <div className="sq-panel flex max-h-[calc(100dvh-1.5rem)] w-full max-w-[420px] flex-col overflow-hidden sm:max-h-[760px]">
        <header className="pt-safe-top flex items-center justify-between border-b border-border/70 px-5 py-4">
          <BrandMark compact />
          {step > 0 && (
            <button type="button" onClick={goPrev} className="flex h-10 w-10 items-center justify-center border border-border text-muted-foreground hover:border-[#d8761d] hover:text-foreground" aria-label="Back">
              <ArrowLeft className="h-5 w-5" />
            </button>
          )}
        </header>

        <div className="flex items-center gap-2 px-5 py-4" aria-label={`Step ${Math.min(step + 1, 6)} of 6`}>
          {Array.from({ length: 6 }).map((_, index) => (
            <span key={index} className={`h-1 flex-1 ${index <= step ? "bg-[#d8761d]" : "bg-border"}`} />
          ))}
        </div>

        <section className="flex flex-1 flex-col overflow-y-auto px-5 pb-4">
          <AnimatePresence mode="wait" custom={direction}>
            <motion.div
              key={step}
              custom={direction}
              initial={{ opacity: 0, x: direction * 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * -20 }}
              transition={{ duration: 0.24 }}
              className="flex flex-1 flex-col"
            >
              {step < 6 ? (
                <>
                  <div className="mb-5">
                    <p className="text-xs font-extrabold uppercase text-[#d8761d]">{stepCopy[step].label} · {String(step + 1).padStart(2, "0")}</p>
                    <h1 className="mt-2 text-3xl font-black leading-tight text-foreground">{stepCopy[step].title}</h1>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">{stepCopy[step].copy}</p>
                  </div>
                  <motion.div initial="hidden" animate="show" transition={{ staggerChildren: 0.05 }} className="space-y-2.5">
                    {renderOptions()}
                  </motion.div>
                </>
              ) : (
                <>
                  <div className="mb-6">
                    <p className="text-xs font-extrabold uppercase text-[#d8761d]">Start signal</p>
                    <h1 className="mt-2 text-3xl font-black leading-tight text-foreground">Start from where you actually are.</h1>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">No typed district and no guessed starting point.</p>
                  </div>
                  <GPSStep onLocationAcquired={startJourney} />
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </section>

        {step < 6 && (
          <footer className="pb-safe-bottom border-t border-border/70 bg-card px-5 py-4">
            <button type="button" onClick={goNext} disabled={!canProceed} className="sq-button-primary w-full">
              {step === 5 ? <Sparkles className="h-5 w-5" /> : null}
              {step === 5 ? "Find my starting point" : "Continue"}
              <ArrowRight className="h-5 w-5" />
            </button>
          </footer>
        )}
      </div>
    </main>
  );
}
