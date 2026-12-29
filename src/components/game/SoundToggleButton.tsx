import { Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/utils";

interface SoundToggleButtonProps {
  muted: boolean;
  onToggle: () => void;
  variant?: "light" | "dark";
  className?: string;
}

export function SoundToggleButton({
  muted,
  onToggle,
  variant = "light",
  className,
}: SoundToggleButtonProps) {
  return (
    <button
      type="button"
      id="sound-toggle-btn"
      onClick={onToggle}
      aria-label={muted ? "Unmute sound effects" : "Mute sound effects"}
      title={muted ? "Sound off — tap to unmute" : "Sound on — tap to mute"}
      className={cn(
        "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl transition-all active:scale-95",
        variant === "dark"
          ? "border border-white/25 bg-white/15 text-white hover:bg-white/25 backdrop-blur-md"
          : "soft-pill-btn text-foreground",
        className
      )}
    >
      {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
    </button>
  );
}
