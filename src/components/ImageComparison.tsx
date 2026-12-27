/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Eye, EyeOff, Diff, Layers } from "lucide-react";
import { cn } from "@/src/lib/utils";
import { generateDiffHeatmap } from "@/src/lib/metrics";

interface ImageComparisonProps {
  original: string | null;
  stego: string | null;
  originalData: ImageData | null;
  stegoData: ImageData | null;
}

type ViewMode = "side-by-side" | "diff" | "overlay";

export function ImageComparison({
  original, stego, originalData, stegoData
}: ImageComparisonProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("side-by-side");
  const [heatmapUrl, setHeatmapUrl] = useState<string | null>(null);
  const [overlayOpacity, setOverlayOpacity] = useState(50);
  const heatmapCanvasRef = useRef<HTMLCanvasElement>(null);

  // Generate diff heatmap when both images are available
  useEffect(() => {
    if (!originalData || !stegoData) {
      setHeatmapUrl(null);
      return;
    }

    // Generate heatmap
    const heatmap = generateDiffHeatmap(originalData, stegoData, 15);
    const canvas = document.createElement("canvas");
    canvas.width = heatmap.width;
    canvas.height = heatmap.height;
    canvas.getContext("2d")!.putImageData(heatmap, 0, 0);
    setHeatmapUrl(canvas.toDataURL("image/png"));
  }, [originalData, stegoData]);

  const hasImages = !!(original && stego);

  const modes: { id: ViewMode; label: string; icon: React.ReactNode }[] = [
    { id: "side-by-side", label: "Side by Side", icon: <Layers className="w-3 h-3" /> },
    { id: "diff", label: "Diff Heatmap", icon: <Diff className="w-3 h-3" /> },
    { id: "overlay", label: "Overlay", icon: <Eye className="w-3 h-3" /> },
  ];

  return (
    <div className="border border-white/10 bg-black/40 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-white/10 bg-white/[0.02]">
        <div className="flex items-center gap-2">
          <Eye className="w-3.5 h-3.5 text-cyan-400" />
          <span className="text-[10px] uppercase tracking-[0.25em] font-bold text-white/60 font-mono">
            Visual Comparison
          </span>
        </div>
        {/* Mode switcher */}
        <div className="flex gap-1">
          {modes.map(({ id, label, icon }) => (
            <button
              key={id}
              onClick={() => setViewMode(id)}
              disabled={!hasImages || (id === "diff" && !heatmapUrl)}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1 text-[9px] font-mono uppercase tracking-wider transition-all",
                viewMode === id
                  ? "bg-cyan-400 text-black"
                  : "text-white/30 hover:text-white/60 disabled:opacity-20 disabled:cursor-not-allowed"
              )}
            >
              {icon}
              <span className="hidden sm:block">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="p-5">
        {!hasImages ? (
          <div className="h-40 flex items-center justify-center text-white/20 font-mono text-[10px] uppercase tracking-widest">
            <div className="text-center space-y-2">
              <EyeOff className="w-8 h-8 mx-auto opacity-30" />
              <p>Generate a stego image to enable comparison</p>
            </div>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            {viewMode === "side-by-side" && (
              <motion.div
                key="side-by-side"
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="grid grid-cols-2 gap-4"
              >
                <ImagePane label="Original (Cover)" tag="CH_01" src={original} />
                <ImagePane label="Stego Output" tag="CH_02" src={stego} highlight />
              </motion.div>
            )}

            {viewMode === "diff" && (
              <motion.div
                key="diff"
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="space-y-3"
              >
                <div className="relative aspect-video max-h-64 overflow-hidden border border-white/10 flex items-center justify-center bg-black">
                  {heatmapUrl ? (
                    <img src={heatmapUrl} className="max-h-full max-w-full object-contain" alt="Diff Heatmap" />
                  ) : (
                    <p className="text-white/20 text-[10px] font-mono">Computing heatmap...</p>
                  )}
                  <div className="absolute top-2 left-2 text-[9px] font-mono bg-black/80 px-2 py-1 border border-white/10 text-white/40">
                    DIFF_HEATMAP × 15
                  </div>
                </div>
                {/* Heatmap legend */}
                <div className="flex items-center gap-3 text-[9px] font-mono text-white/30">
                  <span>No change</span>
                  <div className="flex-1 h-2 rounded" style={{
                    background: "linear-gradient(to right, #0000ff, #00ff00, #ff0000)"
                  }} />
                  <span>Max change</span>
                </div>
                <p className="text-[9px] font-mono text-white/25">
                  Pixel differences amplified 15× for visibility. Blue = tiny change, Red = large change.
                </p>
              </motion.div>
            )}

            {viewMode === "overlay" && (
              <motion.div
                key="overlay"
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="space-y-3"
              >
                <div className="relative aspect-video max-h-64 border border-white/10 overflow-hidden flex items-center justify-center bg-black">
                  <img src={original!} className="max-h-full max-w-full object-contain absolute" alt="Original" />
                  <img
                    src={stego!}
                    className="max-h-full max-w-full object-contain absolute"
                    style={{ opacity: overlayOpacity / 100 }}
                    alt="Stego overlay"
                  />
                  <div className="absolute top-2 left-2 text-[9px] font-mono bg-black/80 px-2 py-1 border border-white/10 text-white/40">
                    OVERLAY_VIEW
                  </div>
                </div>
                {/* Opacity slider */}
                <div className="flex items-center gap-4">
                  <span className="text-[9px] font-mono text-white/30 w-16">Original</span>
                  <input
                    type="range" min={0} max={100} value={overlayOpacity}
                    onChange={(e) => setOverlayOpacity(parseInt(e.target.value))}
                    className="flex-1 h-1 accent-cyan-400 bg-white/10 appearance-none rounded-none cursor-pointer"
                  />
                  <span className="text-[9px] font-mono text-white/30 w-12 text-right">Stego</span>
                </div>
                <p className="text-[9px] font-mono text-white/25 text-center">
                  Drag slider left/right to cross-fade between original and stego
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </div>
    </div>
  );
}

function ImagePane({
  label, tag, src, highlight = false
}: { label: string; tag: string; src: string | null; highlight?: boolean }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[9px] font-mono text-white/30 uppercase tracking-wider">
        <span>{label}</span>
        <span className={cn(highlight ? "text-cyan-400" : "text-white/20")}>{tag}</span>
      </div>
      <div className={cn(
        "aspect-square overflow-hidden border flex items-center justify-center bg-black/20",
        highlight ? "border-cyan-400/20" : "border-white/10"
      )}>
        {src
          ? <img src={src} className="max-h-full max-w-full object-contain" alt={label} />
          : <span className="text-white/10 text-[10px] font-mono">No image</span>
        }
      </div>
    </div>
  );
}
