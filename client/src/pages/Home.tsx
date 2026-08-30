import { motion } from "framer-motion";
import { useLocation } from "wouter";
import { ArrowRight, EyeOff, LocateFixed, Route } from "lucide-react";
import BrandMark from "@/components/BrandMark";

const principles = [
  { icon: EyeOff, title: "No destination reveal", copy: "You get the next move, not the whole answer." },
  { icon: LocateFixed, title: "Built from where you are", copy: "Every quest begins at your real GPS position." },
  { icon: Route, title: "Stay in the moment", copy: "Less planning. More attention to what is around you." },
];

export default function Home() {
  const [, setLocation] = useLocation();
  const hasActiveJourney = Boolean(localStorage.getItem("wanderblind_journey"));

  return (
    <main className="grid min-h-[100dvh] place-items-center stars-bg p-3 sm:p-6">
      <div className="sq-panel flex max-h-[calc(100dvh-1.5rem)] w-full max-w-[420px] flex-col overflow-hidden sm:max-h-[760px]">
        <header className="flex items-center justify-between border-b border-border/70 px-5 py-4">
          <BrandMark compact />
          <span className="text-[11px] font-bold uppercase text-muted-foreground">Lisbon beta</span>
        </header>

        <section className="flex-1 overflow-y-auto px-5 py-6 sm:py-8">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
          >
            <p className="mb-3 text-xs font-extrabold uppercase text-primary">No plan. <span className="text-[#d8761d]">Go.</span></p>
            <h1 className="max-w-md text-4xl font-black leading-[1.04] text-foreground sm:text-5xl">
              Stop deciding what to do next.
            </h1>
            <p className="mt-5 max-w-md text-base leading-7 text-muted-foreground">
              SideQuest chooses a place from your real location and reveals the route one move at a time. You stay with the day instead of managing it.
            </p>
          </motion.div>

          <div className="mt-8 border-y border-border/70">
            {principles.map(({ icon: Icon, title, copy }) => (
              <div key={title} className="flex gap-3 border-b border-border/70 py-4 last:border-b-0">
                <div className="sq-icon h-9 w-9">
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-extrabold text-foreground">{title}</p>
                  <p className="mt-0.5 text-sm leading-5 text-muted-foreground">{copy}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <footer className="pb-safe-bottom space-y-3 border-t border-border/70 bg-card px-5 py-4">
          <button onClick={() => setLocation("/onboarding")} className="sq-button-primary w-full">
            Start SideQuest
            <ArrowRight className="h-5 w-5" />
          </button>
          {hasActiveJourney && (
            <button onClick={() => setLocation("/navigate")} className="sq-button-secondary w-full">
              Resume current quest
              <Route className="h-5 w-5" />
            </button>
          )}
        </footer>
      </div>
    </main>
  );
}
