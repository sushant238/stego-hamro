/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { motion } from "motion/react";
import { cn } from "@/src/lib/utils";
import { Activity, Eye, Zap } from "lucide-react";

interface MetricsPanelProps {
  psnr: number | null;
  mse: number | null;
  ssim: number | null;
  bitsPerChannel: number;
  capacity: number | null; // max chars
  messageLength: number;
}

interface MetricBarProps {
  label: string;
  value: string;
  unit: string;
  progress: number; // 0–100
  color: "cyan" | "green" | "amber" | "red";
  subtext?: string;
}

function MetricBar({ label, value, unit, progress, color, subtext }: MetricBarProps) {
  const colors = {
    cyan:  { text: "text-cyan-400",   bar: "bg-cyan-400",   glow: "shadow-[0_0_8px_rgba(34,211,238,0.4)]" },
    green: { text: "text-emerald-400", bar: "bg-emerald-400", glow: "shadow-[0_0_8px_rgba(52,211,153,0.4)]" },
    amber: { text: "text-amber-400",  bar: "bg-amber-400",  glow: "" },
    red:   { text: "text-red-400",    bar: "bg-red-400",    glow: "" },
  };
  const c = colors[color];

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[9px] uppercase tracking-[0.2em] text-white/40 font-mono">{label}</span>
        <div className="flex items-baseline gap-1">
          <span className={cn("text-xl font-light font-mono tracking-tight", c.text)}>{value}</span>
          <span className="text-[10px] text-white/30 font-mono">{unit}</span>
        </div>
      </div>
      <div className="h-[2px] bg-white/5 w-full overflow-hidden rounded-full">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className={cn("h-full rounded-full", c.bar, c.glow)}
        />
      </div>
      {subtext && (
        <p className="text-[9px] font-mono text-white/25 mt-0.5">{subtext}</p>
      )}
    </div>
  );
}

export function MetricsPanel({
  psnr, mse, ssim, bitsPerChannel, capacity, messageLength
}: MetricsPanelProps) {
  const hasData = psnr !== null;

  // PSNR quality tiers: >40 excellent, 30–40 good, <30 poor
  const psnrColor = !hasData ? "cyan" : psnr! > 40 ? "green" : psnr! > 30 ? "amber" : "red";
  const psnrProgress = hasData ? Math.min((psnr! / 60) * 100, 100) : 0;

  // SSIM: >0.99 excellent, >0.95 good, <0.95 poor
  const ssimColor = !hasData ? "cyan" : ssim! > 0.99 ? "green" : ssim! > 0.95 ? "amber" : "red";
  const ssimProgress = hasData ? ssim! * 100 : 0;

  // MSE: <0.5 excellent, <2 good, >2 poor
  const mseColor = !hasData ? "cyan" : mse! < 0.5 ? "green" : mse! < 2 ? "amber" : "red";
  const mseProgress = hasData ? Math.max(0, 100 - (mse! / 5) * 100) : 0;

  // Capacity
  const usedPct = capacity ? Math.min((messageLength / capacity) * 100, 100) : 0;
  const capacityColor: "green" | "amber" | "red" = usedPct > 90 ? "red" : usedPct > 70 ? "amber" : "green";

  return (
    <div className="border border-white/10 bg-black/40 p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/5 pb-3">
        <div className="flex items-center gap-2">
          <Activity className="w-3.5 h-3.5 text-cyan-400" />
          <span className="text-[10px] uppercase tracking-[0.25em] font-bold text-white/60 font-mono">
            Image Quality Metrics
          </span>
        </div>
        <div className={cn(
          "text-[8px] font-mono uppercase px-2 py-0.5 border",
          hasData
            ? "text-emerald-400 border-emerald-400/30 bg-emerald-400/5"
            : "text-white/20 border-white/10"
        )}>
          {hasData ? "Computed" : "Awaiting"}
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 gap-4">
        <MetricBar
          label="PSNR — Peak Signal-to-Noise Ratio"
          value={hasData ? (isFinite(psnr!) ? psnr!.toFixed(2) : "∞") : "—"}
          unit="dB"
          progress={psnrProgress}
          color={psnrColor}
          subtext={hasData ? (psnr! > 40 ? "✓ Imperceptible to human eye" : psnr! > 30 ? "⚠ Minor artifacts possible" : "✗ Visible distortion") : "Higher is better (>40 dB ideal)"}
        />

        <MetricBar
          label="SSIM — Structural Similarity Index"
          value={hasData ? ssim!.toFixed(4) : "—"}
          unit=""
          progress={ssimProgress}
          color={ssimColor}
          subtext={hasData ? (ssim! > 0.99 ? "✓ Structural integrity preserved" : ssim! > 0.95 ? "⚠ Minor structural change" : "✗ Notable structural deviation") : "Closer to 1.0 = better"}
        />

        <MetricBar
          label="MSE — Mean Squared Error"
          value={hasData ? mse!.toFixed(4) : "—"}
          unit=""
          progress={mseProgress}
          color={mseColor}
          subtext={hasData ? (mse! < 0.5 ? "✓ Pixel fidelity excellent" : "⚠ Pixel deviation detected") : "Lower is better (0 = identical)"}
        />
      </div>

      {/* Capacity Bar */}
      <div className="pt-2 border-t border-white/5 space-y-2">
        <div className="flex items-center gap-2 mb-1">
          <Zap className="w-3 h-3 text-cyan-400" />
          <span className="text-[9px] uppercase tracking-[0.2em] text-white/40 font-mono">Embedding Capacity</span>
        </div>
        <MetricBar
          label={`${bitsPerChannel}-bit depth · ${capacity ?? 0} chars max`}
          value={capacity ? `${usedPct.toFixed(0)}` : "—"}
          unit="%"
          progress={usedPct}
          color={capacityColor}
          subtext={`${messageLength} / ${capacity ?? 0} characters used`}
        />
      </div>

      {/* Bit Rate Info */}
      <div className="grid grid-cols-3 gap-3 pt-1">
        {[
          { label: "BPP", value: (bitsPerChannel * 0.3).toFixed(1) },
          { label: "Bit Depth", value: `${bitsPerChannel}b` },
          { label: "Channels", value: "RGB" },
        ].map(({ label, value }) => (
          <div key={label} className="text-center p-2 border border-white/5 bg-white/[0.02]">
            <div className="text-[10px] font-mono text-cyan-400 font-semibold">{value}</div>
            <div className="text-[8px] font-mono text-white/25 uppercase tracking-wider mt-0.5">{label}</div>
          </div>
        ))}
      </div>

      {/* Quality Assessment */}
      {hasData && (
        <motion.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          className={cn(
            "flex items-center gap-2 p-3 border text-[10px] font-mono",
            psnr! > 40
              ? "border-emerald-400/20 bg-emerald-400/5 text-emerald-400"
              : psnr! > 30
              ? "border-amber-400/20 bg-amber-400/5 text-amber-400"
              : "border-red-400/20 bg-red-400/5 text-red-400"
          )}
        >
          <Eye className="w-3.5 h-3.5 shrink-0" />
          <span>
            {psnr! > 40
              ? "Stego image is visually indistinguishable from cover"
              : psnr! > 30
              ? "Minor pixel-level changes — may pass casual inspection"
              : "Significant quality loss — reduce message size or increase bit depth"}
          </span>
        </motion.div>
      )}
    </div>
  );
}
