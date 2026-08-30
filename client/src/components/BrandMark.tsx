import { cn } from "@/lib/utils";

type BrandMarkProps = {
  className?: string;
  compact?: boolean;
};

export default function BrandMark({ className, compact = false }: BrandMarkProps) {
  return (
    <div
      className={cn(
        "relative overflow-hidden bg-[#f6ead2]",
        compact ? "h-10 w-32" : "h-16 w-52",
        className
      )}
      aria-label="SideQuest"
    >
      <img
        src="/brand/sidequest-start.png"
        alt="SideQuest"
        className="absolute inset-0 h-full w-full object-cover object-[50%_39%]"
      />
    </div>
  );
}
