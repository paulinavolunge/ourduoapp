import { cn } from "@/lib/utils";
import type { Audience, GameMode } from "@/game/types";

export type AvatarReaction = "idle" | "happy" | "excited" | "shocked" | "crowned";

export const AVATAR_IDS = [
  "fox",
  "cat",
  "bear",
  "bunny",
  "sunny",
  "blush",
  "star",
  "wink",
  "dino",
  "owl",
  "cool",
  "alien",
] as const;

export type AvatarId = (typeof AVATAR_IDS)[number];

interface AvatarSpec {
  bg: string;
  accent: string;
  ears: "fox" | "cat" | "bear" | "bunny" | "dino" | "owl" | "alien" | "none";
  cheek: string;
}

const AVATAR_SPECS: Record<AvatarId, AvatarSpec> = {
  fox: { bg: "#FF8B6A", accent: "#FFF1E6", ears: "fox", cheek: "#FF4D6D" },
  cat: { bg: "#C084FC", accent: "#FAF5FF", ears: "cat", cheek: "#F472B6" },
  bear: { bg: "#E09F6B", accent: "#FEF3C7", ears: "bear", cheek: "#F87171" },
  bunny: { bg: "#F9A8D4", accent: "#FFF1F5", ears: "bunny", cheek: "#EC4899" },
  sunny: { bg: "#FBBF24", accent: "#FEF9C3", ears: "none", cheek: "#F97316" },
  blush: { bg: "#FB7185", accent: "#FFE4E6", ears: "none", cheek: "#BE123C" },
  star: { bg: "#818CF8", accent: "#E0E7FF", ears: "none", cheek: "#F472B6" },
  wink: { bg: "#38BDF8", accent: "#E0F2FE", ears: "none", cheek: "#FB7185" },
  dino: { bg: "#34D399", accent: "#D1FAE5", ears: "dino", cheek: "#F59E0B" },
  owl: { bg: "#60A5FA", accent: "#DBEAFE", ears: "owl", cheek: "#F472B6" },
  cool: { bg: "#6366F1", accent: "#E0E7FF", ears: "none", cheek: "#F9A8D4" },
  alien: { bg: "#2DD4BF", accent: "#CCFBF1", ears: "alien", cheek: "#A855F7" },
};

const EMOJI_TO_AVATAR: Record<string, AvatarId> = {
  "🦊": "fox",
  "🐼": "bear",
  "🐙": "alien",
  "🐸": "dino",
  "🦁": "sunny",
  "🐨": "owl",
  "🐯": "cat",
  "🐧": "cool",
  "🦄": "star",
  "🐝": "sunny",
  "🦋": "bunny",
  "🐢": "dino",
  "🦉": "owl",
};

export function resolveAvatarId(value?: string): AvatarId {
  if (value && (AVATAR_IDS as readonly string[]).includes(value)) {
    return value as AvatarId;
  }
  if (value && EMOJI_TO_AVATAR[value]) {
    return EMOJI_TO_AVATAR[value];
  }
  return "fox";
}

export function getNextAvatarId(current?: string): AvatarId {
  const id = resolveAvatarId(current);
  const idx = AVATAR_IDS.indexOf(id);
  return AVATAR_IDS[(idx + 1) % AVATAR_IDS.length];
}

export function getAvatarColor(value?: string): string {
  return AVATAR_SPECS[resolveAvatarId(value)].bg;
}

export function getAvatarEmojiFallback(value?: string): string {
  const map: Record<AvatarId, string> = {
    fox: "🦊",
    cat: "🐱",
    bear: "🐻",
    bunny: "🐰",
    sunny: "☀️",
    blush: "😊",
    star: "⭐",
    wink: "😉",
    dino: "🦕",
    owl: "🦉",
    cool: "😎",
    alien: "👽",
  };
  return map[resolveAvatarId(value)];
}

interface ExpressiveAvatarProps {
  avatar: string;
  reaction?: AvatarReaction;
  size?: number;
  className?: string;
}

export function ExpressiveAvatar({
  avatar,
  reaction = "idle",
  size = 44,
  className,
}: ExpressiveAvatarProps) {
  const id = resolveAvatarId(avatar);
  const spec = AVATAR_SPECS[id];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={cn("shrink-0 select-none overflow-visible", className)}
      aria-hidden="true"
    >
      {/* Optional floating crown for winners */}
      {reaction === "crowned" && (
        <g transform="translate(18, -5)">
          <path
            d="M2 15 L4 4 L11 10 L14 1 L17 10 L24 4 L26 15 Z"
            fill="#FDE047"
            stroke="#92400E"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="14" cy="1" r="2" fill="#FFFBEB" />
        </g>
      )}

      {/* Character ears/crests */}
      {spec.ears === "fox" && (
        <>
          <path d="M12 24 L14 6 L28 16 Z" fill={spec.bg} />
          <path d="M16 20 L17 11 L24 16 Z" fill={spec.accent} />
          <path d="M52 24 L50 6 L36 16 Z" fill={spec.bg} />
          <path d="M48 20 L47 11 L40 16 Z" fill={spec.accent} />
        </>
      )}
      {spec.ears === "cat" && (
        <>
          <path d="M11 26 L16 8 L29 17 Z" fill={spec.bg} />
          <path d="M16 22 L19 13 L25 18 Z" fill="#FBCFE8" />
          <path d="M53 26 L48 8 L35 17 Z" fill={spec.bg} />
          <path d="M48 22 L45 13 L39 18 Z" fill="#FBCFE8" />
        </>
      )}
      {spec.ears === "bear" && (
        <>
          <circle cx="16" cy="16" r="9" fill={spec.bg} />
          <circle cx="16" cy="16" r="5" fill={spec.accent} />
          <circle cx="48" cy="16" r="9" fill={spec.bg} />
          <circle cx="48" cy="16" r="5" fill={spec.accent} />
        </>
      )}
      {spec.ears === "bunny" && (
        <>
          <ellipse cx="22" cy="13" rx="6" ry="13" fill={spec.bg} transform="rotate(-10 22 13)" />
          <ellipse cx="22" cy="13" rx="3" ry="8" fill="#FCE7F3" transform="rotate(-10 22 13)" />
          <ellipse cx="42" cy="13" rx="6" ry="13" fill={spec.bg} transform="rotate(10 42 13)" />
          <ellipse cx="42" cy="13" rx="3" ry="8" fill="#FCE7F3" transform="rotate(10 42 13)" />
        </>
      )}
      {spec.ears === "dino" && (
        <>
          <circle cx="24" cy="10" r="4.5" fill="#10B981" />
          <circle cx="32" cy="8" r="5" fill="#FDE047" />
          <circle cx="40" cy="10" r="4.5" fill="#10B981" />
        </>
      )}
      {spec.ears === "owl" && (
        <>
          <path d="M13 20 L11 8 L25 14 Z" fill="#3B82F6" />
          <path d="M51 20 L53 8 L39 14 Z" fill="#3B82F6" />
        </>
      )}
      {spec.ears === "alien" && (
        <>
          <line x1="22" y1="14" x2="17" y2="5" stroke="#0D9488" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="17" cy="5" r="4" fill="#FDE047" />
          <line x1="42" y1="14" x2="47" y2="5" stroke="#0D9488" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="47" cy="5" r="4" fill="#FDE047" />
        </>
      )}

      {/* Main head silhouette */}
      <rect x="7" y="13" width="50" height="45" rx="22" fill={spec.bg} />
      {/* Subtle glossy highlight */}
      <ellipse cx="22" cy="21" rx="8" ry="3.5" fill="#FFFFFF" opacity="0.28" transform="rotate(-14 22 21)" />

      {/* Soft face patch */}
      <ellipse cx="32" cy="40" rx="18" ry="13" fill={spec.accent} opacity={id === "sunny" || id === "blush" ? 0.32 : 0.72} />

      {/* Cheeks */}
      <circle cx="19" cy="39" r="3.8" fill={spec.cheek} opacity="0.45" />
      <circle cx="45" cy="39" r="3.8" fill={spec.cheek} opacity="0.45" />

      {/* Eyes by reaction state */}
      {reaction === "excited" || reaction === "crowned" ? (
        <>
          <path d="M19 32 Q23 26 27 32" fill="none" stroke="#1E1B2E" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M37 32 Q41 26 45 32" fill="none" stroke="#1E1B2E" strokeWidth="3.2" strokeLinecap="round" />
        </>
      ) : reaction === "shocked" ? (
        <>
          <circle cx="23" cy="31" r="5" fill="#FFFFFF" stroke="#1E1B2E" strokeWidth="2.5" />
          <circle cx="23" cy="31" r="2.2" fill="#1E1B2E" />
          <circle cx="41" cy="31" r="5" fill="#FFFFFF" stroke="#1E1B2E" strokeWidth="2.5" />
          <circle cx="41" cy="31" r="2.2" fill="#1E1B2E" />
        </>
      ) : id === "cool" ? (
        <>
          <rect x="14" y="26" width="16" height="10" rx="4" fill="#1E1B2E" />
          <rect x="34" y="26" width="16" height="10" rx="4" fill="#1E1B2E" />
          <line x1="30" y1="30" x2="34" y2="30" stroke="#1E1B2E" strokeWidth="3" />
          <line x1="17" y1="29" x2="22" y2="29" stroke="#FFFFFF" strokeWidth="1.6" opacity="0.6" strokeLinecap="round" />
        </>
      ) : id === "wink" && reaction === "idle" ? (
        <>
          <circle cx="23" cy="31" r="3.4" fill="#1E1B2E" />
          <circle cx="22" cy="29.8" r="1.2" fill="#FFFFFF" />
          <path d="M37 31 Q41 27.5 45 31" fill="none" stroke="#1E1B2E" strokeWidth="3" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="23" cy="31" r="3.5" fill="#1E1B2E" />
          <circle cx="21.8" cy="29.7" r="1.3" fill="#FFFFFF" />
          <circle cx="41" cy="31" r="3.5" fill="#1E1B2E" />
          <circle cx="39.8" cy="29.7" r="1.3" fill="#FFFFFF" />
        </>
      )}

      {/* Mouth by reaction */}
      {reaction === "shocked" ? (
        <ellipse cx="32" cy="43" rx="4.5" ry="5.5" fill="#1E1B2E" />
      ) : reaction === "excited" || reaction === "crowned" ? (
        <path d="M24 39 Q32 51 40 39 Z" fill="#1E1B2E" stroke="#1E1B2E" strokeWidth="1.5" strokeLinejoin="round" />
      ) : reaction === "happy" ? (
        <path d="M25 40 Q32 47.5 39 40" fill="none" stroke="#1E1B2E" strokeWidth="3" strokeLinecap="round" />
      ) : (
        <path d="M26 41 Q32 45.5 38 41" fill="none" stroke="#1E1B2E" strokeWidth="2.8" strokeLinecap="round" />
      )}

      {/* Sparkles for excited/crowned */}
      {(reaction === "excited" || reaction === "crowned") && (
        <>
          <path d="M6 12 L8 16 L12 18 L8 20 L6 24 L4 20 L0 18 L4 16 Z" fill="#FDE047" />
          <circle cx="58" cy="18" r="2.8" fill="#FDE047" />
        </>
      )}
    </svg>
  );
}

/** Animated brand hero illustration combining overlapping playful hearts/cards/sparks */
export function HeroEmblem({ audience }: { audience: Audience }) {
  const palette: Record<Audience, { c1: string; c2: string; c3: string; spark: string }> = {
    couples: { c1: "#FF8B73", c2: "#EC4880", c3: "#A855F7", spark: "#FDE047" },
    friends: { c1: "#7C3AED", c2: "#4F46E5", c3: "#38BDF8", spark: "#FDE047" },
    family: { c1: "#10B981", c2: "#14B8A6", c3: "#FBBF24", spark: "#FB7185" },
  };
  const p = palette[audience];
  return (
    <svg width="78" height="60" viewBox="0 0 88 68" className="overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id={`emblem-${audience}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={p.c1} />
          <stop offset="55%" stopColor={p.c2} />
          <stop offset="100%" stopColor={p.c3} />
        </linearGradient>
      </defs>
      {/* Back tilted card */}
      <rect
        x="10"
        y="12"
        width="36"
        height="46"
        rx="12"
        fill={p.c3}
        opacity="0.32"
        transform="rotate(-14 28 35)"
      />
      {/* Front tilted card */}
      <rect
        x="38"
        y="10"
        width="36"
        height="46"
        rx="12"
        fill={p.c1}
        opacity="0.38"
        transform="rotate(14 56 33)"
      />
      {/* Center glossy badge */}
      <rect
        x="21"
        y="8"
        width="46"
        height="48"
        rx="16"
        fill={`url(#emblem-${audience})`}
        stroke="#FFFFFF"
        strokeWidth="3"
      />
      {/* Two syncing speech/heart dots inside */}
      {audience === "couples" ? (
        <path
          d="M44 42 s-11-6.5-11-15 a6.2 6.2 0 0 1 11-4.1 a6.2 6.2 0 0 1 11 4.1 c0 8.5-11 15-11 15Z"
          fill="#FFFFFF"
        />
      ) : (
        <g fill="#FFFFFF">
          <circle cx="36" cy="29" r="5" />
          <circle cx="52" cy="29" r="5" />
          <path d="M31 40 Q44 48 57 40" fill="none" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
        </g>
      )}
      {/* Floating sparkles */}
      <path d="M77 6 L79 11 L84 13 L79 15 L77 20 L75 15 L70 13 L75 11 Z" fill={p.spark} />
      <circle cx="9" cy="18" r="3.5" fill={p.spark} />
    </svg>
  );
}

/** Custom SVG illustrations for each of the 5 game mode cards */
export function ModeIllustration({ mode }: { mode: GameMode }) {
  if (mode === "hot_seat") {
    return (
      <svg width="40" height="40" viewBox="0 0 44 44" aria-hidden="true">
        <rect width="44" height="44" rx="14" fill="url(#hs-bg)" />
        <defs>
          <linearGradient id="hs-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FF9A8B" />
            <stop offset="100%" stopColor="#F43F5E" />
          </linearGradient>
        </defs>
        <path
          d="M22 9 C26 15, 31 18, 31 25 C31 30.5 27 34 22 34 C17 34 13 30.5 13 25 C13 20.5 16 17.5 18.5 15.5 C18 18.5 20 20 20 20 C21.5 16.5 22 13 22 9 Z"
          fill="#FFFBEB"
        />
        <path
          d="M22 21 C24.5 23.5, 26 25.5, 26 28 C26 30.5 24.3 32 22 32 C19.7 32 18 30.5 18 28 C18 25.5 20 23.5 22 21 Z"
          fill="#FBBF24"
        />
      </svg>
    );
  }
  if (mode === "most_likely_to") {
    return (
      <svg width="40" height="40" viewBox="0 0 44 44" aria-hidden="true">
        <defs>
          <linearGradient id="ml-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FBBF24" />
            <stop offset="100%" stopColor="#F97316" />
          </linearGradient>
        </defs>
        <rect width="44" height="44" rx="14" fill="url(#ml-bg)" />
        <circle cx="22" cy="22" r="11" fill="#FFFFFF" />
        <circle cx="22" cy="22" r="7" fill="#FB7185" />
        <circle cx="22" cy="22" r="3" fill="#FFFBEB" />
      </svg>
    );
  }
  if (mode === "mind_reader") {
    return (
      <svg width="40" height="40" viewBox="0 0 44 44" aria-hidden="true">
        <defs>
          <linearGradient id="mr-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#A855F7" />
            <stop offset="100%" stopColor="#4F46E5" />
          </linearGradient>
        </defs>
        <rect width="44" height="44" rx="14" fill="url(#mr-bg)" />
        <circle cx="22" cy="20" r="9.5" fill="#E9D5FF" />
        <circle cx="19" cy="17.5" r="2.2" fill="#FFFFFF" opacity="0.85" />
        <rect x="14" y="29" width="16" height="5" rx="2.5" fill="#FDE047" />
      </svg>
    );
  }
  if (mode === "this_or_that") {
    return (
      <svg width="40" height="40" viewBox="0 0 44 44" aria-hidden="true">
        <defs>
          <linearGradient id="tt-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#14B8A6" />
            <stop offset="100%" stopColor="#0EA5E9" />
          </linearGradient>
        </defs>
        <rect width="44" height="44" rx="14" fill="url(#tt-bg)" />
        <path
          d="M25 8 L13 24 H21 L18 36 L31 20 H23 L25 8 Z"
          fill="#FEF08A"
          stroke="#FFFFFF"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg width="42" height="42" viewBox="0 0 44 44" aria-hidden="true">
      <defs>
        <linearGradient id="pm-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="50%" stopColor="#FB7185" />
          <stop offset="100%" stopColor="#8B5CF6" />
        </linearGradient>
      </defs>
      <rect width="44" height="44" rx="14" fill="url(#pm-bg)" />
      <rect x="11" y="12" width="18" height="20" rx="5" fill="#FFFFFF" transform="rotate(-10 20 22)" />
      <rect x="16" y="12" width="18" height="20" rx="5" fill="#FEF08A" transform="rotate(10 25 22)" />
      <path d="M25 16 L26.5 20 L30.5 21.5 L26.5 23 L25 27 L23.5 23 L19.5 21.5 L23.5 20 Z" fill="#EC4880" />
    </svg>
  );
}
