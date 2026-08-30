import { motion, AnimatePresence } from "framer-motion";
import { X, Settings as SettingsIcon, Eye, EyeOff } from "lucide-react";
import { useState, useEffect } from "react";

interface JourneySettingsProps {
  isOpen: boolean;
  onClose: () => void;
  onSettingChange?: (showSegmentCount: boolean) => void;
}

export default function JourneySettings({ isOpen, onClose, onSettingChange }: JourneySettingsProps) {
  const [showSegmentCount, setShowSegmentCount] = useState(false);

  // Load settings from localStorage
  useEffect(() => {
    const saved = localStorage.getItem("sidequest_show_segment_count");
    if (saved !== null) {
      setShowSegmentCount(JSON.parse(saved));
    }
  }, []);

  // Save settings to localStorage
  const handleToggle = (value: boolean) => {
    setShowSegmentCount(value);
    localStorage.setItem("sidequest_show_segment_count", JSON.stringify(value));
    onSettingChange?.(value);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40"
          />

          {/* Settings Panel */}
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 300 }}
            className="fixed right-0 top-0 bottom-0 w-full max-w-sm bg-card border-l border-border shadow-2xl z-50 flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-border">
              <div className="flex items-center gap-2">
                <SettingsIcon className="w-5 h-5 text-primary" />
                <h2 className="font-display font-semibold text-lg">Quest Settings</h2>
              </div>
              <button
                onClick={onClose}
                className="p-1 hover:bg-secondary rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-muted-foreground" />
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
              {/* Segment Count Toggle */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <p className="font-semibold text-foreground">Reveal Segment Count</p>
                    <p className="text-sm text-muted-foreground">
                      {showSegmentCount
                        ? "Showing exact segment numbers"
                        : "Segments hidden with question marks"}
                    </p>
                  </div>
                  <button
                    onClick={() => handleToggle(!showSegmentCount)}
                    className={`relative w-12 h-7 rounded-full transition-colors ${
                      showSegmentCount ? "bg-primary" : "bg-secondary"
                    }`}
                  >
                    <motion.div
                      layout
                      className={`absolute top-1 w-5 h-5 rounded-full bg-white transition-colors ${
                        showSegmentCount ? "right-1" : "left-1"
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Info Section */}
              <div className="bg-secondary/50 rounded-lg p-4 space-y-2 border border-border/50">
                <p className="text-sm font-semibold text-foreground">About This Quest</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  The path reveals itself step by step. Each segment brings you closer to your mysterious destination. Trust the journey.
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="border-t border-border px-6 py-4">
              <button
                onClick={onClose}
                className="w-full py-3 rounded-lg bg-primary text-primary-foreground font-medium hover:brightness-110 transition-all active:scale-[0.98]"
              >
                Continue Quest
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
