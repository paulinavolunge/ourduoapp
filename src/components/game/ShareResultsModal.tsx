import { useState } from "react";
import { Copy, Download, Share2 } from "lucide-react";
import { toast } from "sonner";
import { APP_BRAND } from "@/config/brand";
import {
  AUDIENCE_LIMITS,
  GAME_MODES,
  type Audience,
  type GameSessionState,
  type LeaderboardEntry,
  type SessionSummaryMetrics,
  type SurprisingMoment,
} from "@/game/types";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { sound } from "@/lib/sound";

interface ShareResultsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  session: GameSessionState;
  champions: LeaderboardEntry[];
  metrics: SessionSummaryMetrics[];
  surprisingMoment: SurprisingMoment | null;
}

const CANVAS_GRADIENTS: Record<Audience, [string, string, string]> = {
  couples: ["#FF8B73", "#EC4880", "#9B51E0"],
  friends: ["#7C3AED", "#4F46E5", "#2563EB"],
  family: ["#059669", "#0D9488", "#0284C7"],
};

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

async function generateSharePngBlob(
  session: GameSessionState,
  champions: LeaderboardEntry[],
  metrics: SessionSummaryMetrics[],
  surprisingMoment: SurprisingMoment | null
): Promise<Blob | null> {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 960;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const [c1, c2, c3] = CANVAS_GRADIENTS[session.audience];
  const grad = ctx.createLinearGradient(0, 0, 720, 960);
  grad.addColorStop(0, c1);
  grad.addColorStop(0.55, c2);
  grad.addColorStop(1, c3);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 720, 960);

  // Inner cream card
  ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
  ctx.beginPath();
  ctx.roundRect(48, 64, 624, 832, 44);
  ctx.fill();

  const audMeta = AUDIENCE_LIMITS[session.audience];
  const modeMeta = GAME_MODES.find((m) => m.id === session.mode);

  ctx.textAlign = "center";
  ctx.fillStyle = "#5B3DF5";
  ctx.font = "800 28px Nunito, sans-serif";
  ctx.fillText(APP_BRAND.name.toUpperCase(), 360, 140);

  ctx.fillStyle = "#4B3B5A";
  ctx.font = "700 24px Nunito, sans-serif";
  ctx.fillText(`${audMeta.label} · ${modeMeta?.title ?? ""}`, 360, 184);

  ctx.fillStyle = "#2A173B";
  ctx.font = "700 30px Fredoka, sans-serif";
  ctx.fillText(
    champions.length > 1 ? "CO-CHAMPIONS" : "TABLE CHAMPION",
    360,
    270
  );

  ctx.font = "700 54px Fredoka, sans-serif";
  const champText = champions.map((c) => c.player.name).join(" & ");
  const champLines = wrapCanvasText(ctx, champText, 520).slice(0, 2);
  champLines.forEach((ln, i) => {
    ctx.fillText(ln, 360, 340 + i * 62);
  });

  const scoreY = 365 + champLines.length * 60;
  ctx.fillStyle = c2;
  ctx.font = "800 34px Fredoka, sans-serif";
  ctx.fillText(`${champions[0]?.score ?? 0} pts`, 360, scoreY);

  // Real metrics pills
  if (metrics.length > 0) {
    const startY = scoreY + 58;
    metrics.forEach((m, idx) => {
      const boxW = metrics.length === 1 ? 360 : 252;
      const x =
        metrics.length === 1
          ? 180
          : idx === 0
          ? 96
          : 372;
      ctx.fillStyle = "#F6F0FF";
      ctx.beginPath();
      ctx.roundRect(x, startY, boxW, 112, 24);
      ctx.fill();
      ctx.fillStyle = "#2A173B";
      ctx.font = "700 40px Fredoka, sans-serif";
      ctx.fillText(m.value, x + boxW / 2, startY + 56);
      ctx.fillStyle = "#6B5B7A";
      ctx.font = "700 20px Nunito, sans-serif";
      ctx.fillText(m.label, x + boxW / 2, startY + 88);
    });
  }

  // Surprising moment
  if (surprisingMoment) {
    const boxY = 630;
    ctx.fillStyle = "#FFF8DB";
    ctx.beginPath();
    ctx.roundRect(88, boxY, 544, 175, 28);
    ctx.fill();
    ctx.fillStyle = "#92400E";
    ctx.font = "800 20px Nunito, sans-serif";
    ctx.fillText(surprisingMoment.badge.toUpperCase(), 360, boxY + 42);
    ctx.fillStyle = "#2A173B";
    ctx.font = "700 24px Nunito, sans-serif";
    const lines = wrapCanvasText(ctx, surprisingMoment.detail, 490).slice(0, 3);
    lines.forEach((ln, i) => {
      ctx.fillText(ln, 360, boxY + 86 + i * 32);
    });
  }

  ctx.fillStyle = "#6B5B7A";
  ctx.font = "700 22px Nunito, sans-serif";
  ctx.fillText(APP_BRAND.shareFooter, 360, 860);

  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

export function ShareResultsModal({
  open,
  onOpenChange,
  session,
  champions,
  metrics,
  surprisingMoment,
}: ShareResultsModalProps) {
  const [busy, setBusy] = useState(false);
  const modeMeta = GAME_MODES.find((m) => m.id === session.mode);
  const audMeta = AUDIENCE_LIMITS[session.audience];
  const champLabel = champions.map((c) => c.player.name).join(" & ");

  const shareText = [
    `${APP_BRAND.name} · ${audMeta.label} ${modeMeta?.title ?? ""}`,
    `${champions.length > 1 ? "Co-Champions" : "Winner"}: ${champLabel} (${champions[0]?.score ?? 0} pts)`,
    metrics[0] ? `${metrics[0].label}: ${metrics[0].value}` : "",
    surprisingMoment ? `${surprisingMoment.badge}: ${surprisingMoment.detail}` : "",
    APP_BRAND.heroHeadlineFull,
  ]
    .filter(Boolean)
    .join("\n");

  const handleCopyText = async () => {
    sound.tap();
    try {
      await navigator.clipboard.writeText(shareText);
      toast.success("Results copied!");
    } catch {
      toast.error("Couldn't copy automatically.");
    }
  };

  const handleDownloadImage = async () => {
    setBusy(true);
    sound.tap();
    try {
      const blob = await generateSharePngBlob(
        session,
        champions,
        metrics,
        surprisingMoment
      );
      if (!blob) throw new Error("Canvas unavailable");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${APP_BRAND.name.toLowerCase()}-results.png`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Result card saved!");
    } catch {
      toast.error("Image export unavailable on this browser.");
    } finally {
      setBusy(false);
    }
  };

  const handleNativeShare = async () => {
    setBusy(true);
    sound.tap();
    try {
      const blob = await generateSharePngBlob(
        session,
        champions,
        metrics,
        surprisingMoment
      );
      const file = blob
        ? new File([blob], `${APP_BRAND.name.toLowerCase()}-results.png`, {
            type: "image/png",
          })
        : null;

      if (
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function"
      ) {
        if (
          file &&
          typeof navigator.canShare === "function" &&
          navigator.canShare({ files: [file] })
        ) {
          await navigator.share({
            title: APP_BRAND.name,
            text: shareText,
            files: [file],
          });
        } else {
          await navigator.share({ title: APP_BRAND.name, text: shareText });
        }
      } else {
        await handleCopyText();
      }
    } catch {
      // User dismissed native share sheet
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-audience={session.audience}
        className="max-w-[336px] rounded-[2rem] border-0 aud-surface p-4 shadow-2xl"
      >
        <DialogHeader>
          <DialogTitle className="font-display text-lg font-bold text-center aud-ink-dark">
            Share the Laughs
          </DialogTitle>
        </DialogHeader>

        {/* Branded preview card */}
        <div className="rounded-3xl aud-gradient-bg p-4 shadow-md text-center">
          <div className="rounded-2xl bg-white/95 p-4 aud-ink-dark">
            <p className="font-display text-xs font-bold uppercase tracking-widest aud-text">
              {APP_BRAND.name} · {audMeta.label}
            </p>
            <p className="mt-2 text-[11px] font-extrabold uppercase tracking-wider opacity-60">
              {champions.length > 1 ? "Co-Champions" : "Winner"}
            </p>
            <p className="font-display text-2xl font-bold leading-tight mt-0.5">
              {champLabel}
            </p>
            <p className="font-display text-base font-bold aud-text">
              {champions[0]?.score ?? 0} pts
            </p>
            {metrics[0] && (
              <div className="mt-3 rounded-xl aud-tint-bg py-2 px-3">
                <span className="font-display text-lg font-bold">
                  {metrics[0].value}
                </span>{" "}
                <span className="text-xs font-bold opacity-80">
                  {metrics[0].label}
                </span>
              </div>
            )}
            {surprisingMoment && (
              <p className="mt-2.5 text-[11.5px] font-bold opacity-80 leading-snug">
                {surprisingMoment.detail}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={handleNativeShare}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl soft-cta font-display text-base font-bold disabled:opacity-60"
          >
            <Share2 className="h-4 w-4" />
            Share Card
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleCopyText}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl soft-pill-btn text-xs font-extrabold aud-ink-dark"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy Text
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleDownloadImage}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl soft-pill-btn text-xs font-extrabold aud-ink-dark disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              Save PNG
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
