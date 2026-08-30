import { motion } from "framer-motion";
import { Sparkles, MapPin, Compass, Eye } from "lucide-react";

const steps = [
  { icon: <MapPin className="w-5 h-5" />, label: "Pinpointing your location" },
  { icon: <Compass className="w-5 h-5" />, label: "Scanning nearby places" },
  { icon: <Sparkles className="w-5 h-5" />, label: "AI selecting your destination" },
  { icon: <Eye className="w-5 h-5" />, label: "Sealing the mystery" },
];

export default function Creating({ activeStep = 2 }: { activeStep?: number }) {
  return (
    <div className="min-h-screen bg-background stars-bg flex flex-col items-center justify-center px-8 text-center">
      {/* Animated compass */}
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
        className="w-20 h-20 rounded-full border-2 border-primary/30 flex items-center justify-center mb-8 relative"
      >
        <div className="absolute inset-0 rounded-full bg-primary/5" />
        <Compass className="w-10 h-10 text-primary" />
      </motion.div>

      <div className="space-y-3 mb-10">
        <h1 className="font-display text-3xl font-semibold text-foreground">
          Preparing your<br />
          <span className="text-gold-gradient italic">quest...</span>
        </h1>
        <p className="text-muted-foreground text-sm">
          The path awaits. Let the adventure begin.
        </p>
      </div>

      <div className="w-full max-w-xs space-y-3">
        {steps.map((step, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.2, duration: 0.5, ease: [0.23, 1, 0.32, 1] as [number, number, number, number] }}
            className={`flex items-center gap-3 p-3 rounded-xl transition-all ${
              i < activeStep
                ? "bg-primary/10 border border-primary/20"
                : i === activeStep
                ? "bg-card border border-border"
                : "opacity-40 bg-card border border-border"
            }`}
          >
            <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
              i < activeStep ? "bg-primary/20 text-primary" : "bg-secondary text-muted-foreground"
            }`}>
              {step.icon}
            </div>
            <span className={`text-sm font-medium ${i < activeStep ? "text-foreground" : "text-muted-foreground"}`}>
              {step.label}
            </span>
            {i < activeStep && (
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                className="ml-auto w-4 h-4 rounded-full bg-primary/20 flex items-center justify-center"
              >
                <div className="w-2 h-2 rounded-full bg-primary" />
              </motion.div>
            )}
            {i === activeStep && (
              <div className="ml-auto">
                <div className="w-4 h-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />
              </div>
            )}
          </motion.div>
        ))}
      </div>
    </div>
  );
}
