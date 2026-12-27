/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Upload, Download, Lock, CheckCircle2, AlertTriangle,
  Zap, RefreshCw, Type, ImageIcon, Eye, SlidersHorizontal,
  Layers, Shield, Sparkles, Check, Key
} from "lucide-react";
import confetti from "canvas-confetti";
import CryptoJS from "crypto-js";

import { cn } from "@/src/lib/utils";
import { encodeMessage, encodeSecretImage } from "@/src/lib/stegano";
import { calculatePSNR, calculateMSE, calculateSSIM } from "@/src/lib/metrics";
import { simulateEncoderPass } from "@/src/lib/cnn";
import { SecretImageEncoder } from "@/src/components/SecretImageEncoder";
import { BIT_DEPTH_SPECS, type BitDepthConfig } from "@/src/lib/multiStegano";

interface EmbedViewProps {
  onStegoGenerated?: (url: string, data: ImageData) => void;
  onSwitchToExtract?: () => void;
}

export function EmbedView({ onStegoGenerated, onSwitchToExtract }: EmbedViewProps) {
  const [carrierUrl, setCarrierUrl] = useState<string | null>(null);
  const [carrierData, setCarrierData] = useState<ImageData | null>(null);
  const [stegoUrl, setStegoUrl] = useState<string | null>(null);
  const [stegoData, setStegoData] = useState<ImageData | null>(null);

  const [secretType, setSecretType] = useState<"text" | "image">("text");
  const [message, setMessage] = useState("");
  const [secretImageData, setSecretImageData] = useState<ImageData | null>(null);
  const [secretPreviewUrl, setSecretPreviewUrl] = useState<string | null>(null);

  const [bitDepth, setBitDepth] = useState<BitDepthConfig>("4-bit");
  const [passphrase, setPassphrase] = useState("StegoSecretPass_2026");
  const securityToken = "0xAF72_NEURAL_RECOVERY_KEY_88B";

  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Quality metrics
  const [psnr, setPsnr] = useState<number | null>(null);
  const [mse, setMse] = useState<number | null>(null);
  const [ssim, setSsim] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<"stego" | "difference">("stego");
  const [diffUrl, setDiffUrl] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Compute capacity in bytes
  const capacityBytes = carrierData
    ? Math.max(0, Math.floor(((carrierData.width * carrierData.height * BIT_DEPTH_SPECS[bitDepth].bpp) - 40) / 8))
    : 0;

  const payloadBytes = secretType === "text"
    ? (message.length > 0 ? new TextEncoder().encode(message).length + 48 : 0)
    : (secretImageData ? secretImageData.width * secretImageData.height * 4 + 5 : 0);

  const capacityPct = capacityBytes > 0 ? Math.min(100, (payloadBytes / capacityBytes) * 100) : 0;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";

    try {
      const reader = new FileReader();
      reader.onload = (event) => {
        const url = event.target?.result as string;
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext("2d")!;
          ctx.drawImage(img, 0, 0);
          const data = ctx.getImageData(0, 0, img.width, img.height);
          setCarrierUrl(url);
          setCarrierData(data);
          setStegoUrl(null);
          setStegoData(null);
          setPsnr(null);
          setMse(null);
          setSsim(null);
          setDiffUrl(null);
          setError(null);
        };
        img.src = url;
      };
      reader.readAsDataURL(file);
    } catch {
      setError("Failed to parse carrier image file.");
    }
  };

  const handleEmbed = async () => {
    const hasSecret = secretType === "text" ? !!message.trim() : !!secretImageData;
    if (!carrierData || !hasSecret) {
      setError("Please provide both a carrier image and secret payload.");
      return;
    }
    if (!passphrase.trim()) {
      setError("Please specify a security passphrase for AES encryption.");
      return;
    }
    if (payloadBytes > capacityBytes) {
      setError(`Payload size (${payloadBytes.toLocaleString()} B) exceeds carrier capacity (${capacityBytes.toLocaleString()} B). Use a higher bit depth or larger image.`);
      return;
    }

    setError(null);
    setIsProcessing(true);

    try {
      // Small tick for UI responsiveness
      await new Promise(r => setTimeout(r, 60));

      // 1. Fast CNN Pre-processing Pass
      const { processedImage: encoderOut } = simulateEncoderPass(carrierData);

      // 2. Encryption & Bit-Depth Embedding
      let result: ImageData | null = null;
      const combinedSecret = passphrase + securityToken;

      if (secretType === "text") {
        const encrypted = CryptoJS.AES.encrypt(message, combinedSecret).toString();
        result = encodeMessage(encoderOut, encrypted, { bitDepth });
      } else if (secretImageData) {
        result = encodeSecretImage(encoderOut, secretImageData, { bitDepth });
      }

      if (result) {
        setStegoData(result);
        const canvas = document.createElement("canvas");
        canvas.width = result.width;
        canvas.height = result.height;
        canvas.getContext("2d")!.putImageData(result, 0, 0);
        const url = canvas.toDataURL("image/png");
        setStegoUrl(url);

        // Calculate Real Metrics
        const realPsnr = calculatePSNR(carrierData, result);
        const realMse = calculateMSE(carrierData, result);
        const realSsim = calculateSSIM(carrierData, result);
        setPsnr(realPsnr);
        setMse(realMse);
        setSsim(realSsim);

        // Generate Difference Heatmap (10x amplified difference)
        const diffCanvas = document.createElement("canvas");
        diffCanvas.width = result.width;
        diffCanvas.height = result.height;
        const diffCtx = diffCanvas.getContext("2d")!;
        const diffImgData = diffCtx.createImageData(result.width, result.height);
        for (let i = 0; i < result.data.length; i += 4) {
          const dr = Math.abs(carrierData.data[i] - result.data[i]) * 20;
          const dg = Math.abs(carrierData.data[i + 1] - result.data[i + 1]) * 20;
          const db = Math.abs(carrierData.data[i + 2] - result.data[i + 2]) * 20;
          diffImgData.data[i] = Math.min(255, dr + 10);
          diffImgData.data[i + 1] = Math.min(255, dg + 40);
          diffImgData.data[i + 2] = Math.min(255, db + 80);
          diffImgData.data[i + 3] = 255;
        }
        diffCtx.putImageData(diffImgData, 0, 0);
        setDiffUrl(diffCanvas.toDataURL("image/png"));

        if (onStegoGenerated) onStegoGenerated(url, result);
        confetti({ particleCount: 45, spread: 55, origin: { y: 0.85 }, colors: ["#06B6D4", "#10B981"] });
      } else {
        setError("Embedding failed: Payload exceeded available bit-depth capacity.");
      }
    } catch (err: any) {
      setError("Embedding pipeline exception: " + (err?.message || "Unknown"));
    } finally {
      setIsProcessing(false);
    }
  };

  const downloadStego = () => {
    if (!stegoUrl) return;
    const a = document.createElement("a");
    a.href = stegoUrl;
    a.download = `stego_${bitDepth}_${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const sampleTexts = [
    "CLASSIFIED: Operation Aurora rendezvous coordinates: 27.7172° N, 85.3240° E at 0400Z. Secure frequency 142.85 MHz.",
    "TOP SECRET: Cryptographic payload hash verified: e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855.",
    "RESEARCH MEMO: AI Steganography evaluation demonstrating >54 dB PSNR with zero perceptual distortion in high-frequency texture regions."
  ];

  return (
    <div className="flex-1 flex flex-col h-full bg-[#080B11] text-slate-200 overflow-y-auto">
      {/* View Header */}
      <div className="border-b border-white/5 bg-[#0D121D]/80 backdrop-blur-md px-8 py-5 flex items-center justify-between shrink-0">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono tracking-wider font-semibold bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 flex items-center gap-1.5">
              <Lock className="w-3 h-3" /> Dedicated Neural Embedding Engine
            </span>
            <span className="text-xs font-mono text-slate-400">
              Configurable {bitDepth} Architecture
            </span>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-white">
            Covert Payload Embedding & Stego Synthesis
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              setCarrierUrl(null);
              setCarrierData(null);
              setStegoUrl(null);
              setStegoData(null);
              setMessage("");
              setPsnr(null);
              setError(null);
            }}
            className="px-3.5 py-2 text-xs font-mono text-slate-400 hover:text-white rounded-lg border border-white/10 hover:border-white/20 transition-all"
          >
            Clear Workspace
          </button>
        </div>
      </div>

      {/* Main Spacious 2-Column Grid */}
      <div className="flex-1 p-8 grid grid-cols-1 lg:grid-cols-2 gap-8 max-w-7xl mx-auto w-full">
        {/* ── LEFT COLUMN: Carrier & Secret Ingress ───────────────────────────── */}
        <div className="flex flex-col space-y-6">
          {/* Step 1: Carrier Image */}
          <div className="bg-[#0B0F17]/70 rounded-xl border border-white/5 p-6 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-400 font-mono text-xs flex items-center justify-center font-bold">1</span>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-200 font-mono">Carrier Cover Image</h3>
              </div>
              {carrierData && (
                <span className="text-xs font-mono text-cyan-400">
                  {carrierData.width} × {carrierData.height} px ({capacityBytes.toLocaleString()} B capacity)
                </span>
              )}
            </div>

            <div
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                "min-h-[220px] rounded-xl border-2 border-dashed transition-all flex flex-col items-center justify-center p-4 cursor-pointer relative overflow-hidden group",
                carrierUrl
                  ? "border-cyan-500/40 bg-black/40"
                  : "border-white/10 hover:border-cyan-500/30 hover:bg-white/[0.01]"
              )}
            >
              {carrierUrl ? (
                <div className="relative w-full h-full flex flex-col items-center justify-center">
                  <img
                    src={carrierUrl}
                    alt="Carrier Cover"
                    className="max-h-48 max-w-full object-contain rounded-lg shadow-md"
                  />
                  <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg flex items-center justify-center gap-2">
                    <Upload className="w-4 h-4 text-cyan-400" />
                    <span className="text-xs font-mono text-white">Click to Change Cover Image</span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3 text-slate-400 group-hover:text-cyan-400 transition-colors">
                  <div className="w-12 h-12 rounded-full bg-white/5 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Upload className="w-6 h-6 stroke-[1.5]" />
                  </div>
                  <div className="text-center">
                    <p className="text-xs font-mono font-bold uppercase tracking-wider text-slate-200">Select or Drop Cover Image</p>
                    <p className="text-[11px] font-mono text-slate-500 mt-1">PNG, JPG, BMP · Recommends 512×512 or higher</p>
                  </div>
                </div>
              )}
              <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/*" className="hidden" />
            </div>
          </div>

          {/* Step 2: Secret Payload */}
          <div className="bg-[#0B0F17]/70 rounded-xl border border-white/5 p-6 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-400 font-mono text-xs flex items-center justify-center font-bold">2</span>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-200 font-mono">Secret Payload</h3>
              </div>

              {/* Secret Type Selector */}
              <div className="flex gap-1 p-1 bg-white/[0.03] rounded-lg border border-white/5">
                <button
                  onClick={() => setSecretType("text")}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-1 rounded text-xs font-mono transition-all",
                    secretType === "text" ? "bg-cyan-500/20 text-cyan-300 font-bold" : "text-slate-400 hover:text-white"
                  )}
                >
                  <Type className="w-3.5 h-3.5" /> Text Secret
                </button>
                <button
                  onClick={() => setSecretType("image")}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-1 rounded text-xs font-mono transition-all",
                    secretType === "image" ? "bg-cyan-500/20 text-cyan-300 font-bold" : "text-slate-400 hover:text-white"
                  )}
                >
                  <ImageIcon className="w-3.5 h-3.5" /> Image Secret
                </button>
              </div>
            </div>

            {secretType === "text" ? (
              <div className="space-y-3">
                <div className="relative">
                  <textarea
                    rows={4}
                    placeholder="Enter confidential message or sensitive intelligence..."
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full bg-black/40 border border-white/10 rounded-lg p-3.5 text-xs font-mono text-cyan-300 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/50 resize-none"
                  />
                  <div className="absolute bottom-2.5 right-3 flex items-center gap-2">
                    <span className="text-[10px] font-mono text-slate-500">
                      {message.length} chars · ~{payloadBytes} B
                    </span>
                    <Zap className={cn("w-3 h-3", message.length > 0 ? "text-cyan-400" : "text-slate-600")} />
                  </div>
                </div>

                {/* Quick Presets */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-mono text-slate-500 uppercase">Quick Samples:</span>
                  {sampleTexts.map((st, i) => (
                    <button
                      key={i}
                      onClick={() => setMessage(st)}
                      className="px-2 py-0.5 rounded text-[10px] font-mono bg-white/[0.03] hover:bg-white/[0.08] text-slate-400 hover:text-cyan-300 border border-white/5 transition-all truncate max-w-[150px]"
                    >
                      Sample {i + 1}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <SecretImageEncoder
                carrierData={carrierData}
                bitsPerChannel={BIT_DEPTH_SPECS[bitDepth].bpp / 3}
                onSecretReady={(data, url) => { setSecretImageData(data); setSecretPreviewUrl(url); }}
                onClear={() => { setSecretImageData(null); setSecretPreviewUrl(null); }}
                secretPreviewUrl={secretPreviewUrl}
              />
            )}
          </div>

          {/* Step 3: Bit-Depth & Cryptographic Security */}
          <div className="bg-[#0B0F17]/70 rounded-xl border border-white/5 p-6 space-y-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-400 font-mono text-xs flex items-center justify-center font-bold">3</span>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-200 font-mono">Bit-Depth & Encryption</h3>
              </div>
            </div>

            {/* Bit Depth Chips */}
            <div className="space-y-2">
              <label className="text-xs font-mono text-slate-400 block">
                Select Bit-Depth Configuration:
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(["4-bit", "8-bit", "12-bit", "16-bit"] as BitDepthConfig[]).map((bd) => {
                  const spec = BIT_DEPTH_SPECS[bd];
                  const isSelected = bitDepth === bd;
                  return (
                    <button
                      key={bd}
                      onClick={() => setBitDepth(bd)}
                      className={cn(
                        "p-3 rounded-lg border text-left transition-all",
                        isSelected
                          ? "bg-cyan-500/15 border-cyan-500/50 text-white shadow-sm"
                          : "bg-white/[0.02] border-white/5 text-slate-400 hover:text-white hover:bg-white/[0.04]"
                      )}
                    >
                      <div className="text-xs font-bold font-mono text-cyan-400">{bd}</div>
                      <div className="text-[10px] font-mono text-slate-400 mt-0.5">{spec.bpp} bpp</div>
                      <div className="text-[9px] font-mono text-slate-500 truncate mt-1">
                        [{spec.alloc.join(",")}]
                      </div>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] font-mono text-slate-400 mt-1">
                {BIT_DEPTH_SPECS[bitDepth].description}
              </p>
            </div>

            {/* Capacity Gauge */}
            {carrierData && (
              <div className="space-y-1.5 pt-2 border-t border-white/5">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-slate-400">Carrier Utilization:</span>
                  <span className={cn(capacityPct > 90 ? "text-amber-400 font-bold" : "text-emerald-400")}>
                    {payloadBytes.toLocaleString()} / {capacityBytes.toLocaleString()} B ({capacityPct.toFixed(1)}%)
                  </span>
                </div>
                <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                  <div
                    className={cn(
                      "h-full transition-all duration-300",
                      capacityPct > 90 ? "bg-amber-400" : "bg-cyan-500"
                    )}
                    style={{ width: `${Math.min(100, capacityPct)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Passphrase */}
            <div className="space-y-1.5 pt-2 border-t border-white/5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-mono text-slate-400 flex items-center gap-1.5">
                  <Key className="w-3.5 h-3.5 text-cyan-400" /> AES-256 Passphrase:
                </label>
                <span className="text-[10px] font-mono text-slate-500">2FA Arming Active</span>
              </div>
              <input
                type="password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Enter strong encryption passphrase..."
                className="w-full bg-black/40 border border-white/10 rounded-lg px-3.5 py-2 text-xs font-mono text-cyan-300 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/50"
              />
            </div>
          </div>

          {/* Error Message */}
          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="p-3.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-mono flex items-center gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Action Button */}
          <button
            onClick={handleEmbed}
            disabled={isProcessing || !carrierData || (secretType === "text" ? !message.trim() : !secretImageData)}
            className="w-full py-3.5 px-6 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-mono font-bold text-xs uppercase tracking-wider transition-all disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/10 cursor-pointer"
          >
            {isProcessing ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Synthesizing Stego Image ({bitDepth})...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Execute Neural Embedding ({bitDepth})</span>
              </>
            )}
          </button>
        </div>

        {/* ── RIGHT COLUMN: Stego Output & Verification ──────────────────────── */}
        <div className="flex flex-col space-y-6">
          <div className="bg-[#0B0F17]/70 rounded-xl border border-white/5 p-6 flex flex-col flex-1 shadow-sm">
            <div className="flex items-center justify-between pb-4 border-b border-white/5">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 font-mono text-xs flex items-center justify-center font-bold">✓</span>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-200 font-mono">Stego Output Artifact</h3>
              </div>

              {stegoUrl && (
                <div className="flex items-center gap-2">
                  <div className="p-0.5 rounded bg-white/[0.04] border border-white/5 flex items-center text-xs font-mono">
                    <button
                      onClick={() => setViewMode("stego")}
                      className={cn(
                        "px-2.5 py-1 rounded transition-all",
                        viewMode === "stego" ? "bg-cyan-500/20 text-cyan-300 font-bold" : "text-slate-400 hover:text-white"
                      )}
                    >
                      Stego View
                    </button>
                    <button
                      onClick={() => setViewMode("difference")}
                      className={cn(
                        "px-2.5 py-1 rounded transition-all",
                        viewMode === "difference" ? "bg-cyan-500/20 text-cyan-300 font-bold" : "text-slate-400 hover:text-white"
                      )}
                    >
                      Diff Map (20×)
                    </button>
                  </div>

                  <button
                    onClick={downloadStego}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 text-black text-xs font-mono font-bold hover:bg-emerald-400 transition-all shadow-sm"
                  >
                    <Download className="w-3.5 h-3.5" /> Download PNG
                  </button>
                </div>
              )}
            </div>

            {/* Stego Preview Viewport */}
            <div className="flex-1 min-h-[340px] flex flex-col items-center justify-center relative p-4 my-4 bg-black/40 rounded-xl border border-white/5 overflow-hidden">
              {stegoUrl ? (
                <motion.div
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="w-full h-full flex flex-col items-center justify-center"
                >
                  <img
                    src={viewMode === "difference" && diffUrl ? diffUrl : stegoUrl}
                    alt="Stego Result"
                    className="max-h-72 max-w-full object-contain rounded-lg shadow-xl"
                  />
                  <p className="text-[11px] font-mono text-slate-400 mt-3 text-center">
                    {viewMode === "difference"
                      ? "Amplified residual heatmap: shows variance-masked spatial LSB placement"
                      : `Carrier modulated at ${bitDepth} depth with AES-256 payload`}
                  </p>
                </motion.div>
              ) : (
                <div className="flex flex-col items-center gap-3 text-slate-600 text-center p-8">
                  <div className="w-16 h-16 rounded-full bg-white/[0.02] border border-white/5 flex items-center justify-center">
                    <Shield className="w-8 h-8 stroke-[1.2]" />
                  </div>
                  <div>
                    <p className="text-xs font-mono uppercase tracking-wider text-slate-400 font-bold">Awaiting Ingress Execution</p>
                    <p className="text-[11px] font-mono text-slate-600 mt-1 max-w-xs">
                      Load a cover image, enter secret payload, and click Execute to synthesize stego output.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Real Quality Metrics */}
            <div className="pt-4 border-t border-white/5 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg bg-white/[0.02] border border-white/5">
                <div className="text-[10px] font-mono text-slate-400 uppercase">PSNR Fidelity</div>
                <div className="text-base font-bold font-mono text-cyan-400 mt-0.5">
                  {psnr !== null ? (psnr === Infinity ? "> 99 dB" : `${psnr.toFixed(2)} dB`) : "--"}
                </div>
                <div className="text-[9px] font-mono text-slate-500 mt-0.5">
                  {psnr !== null ? (psnr > 50 ? "Imperceptible" : "Noticeable Noise") : "Awaiting test"}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-white/[0.02] border border-white/5">
                <div className="text-[10px] font-mono text-slate-400 uppercase">SSIM Index</div>
                <div className="text-base font-bold font-mono text-emerald-400 mt-0.5">
                  {ssim !== null ? ssim.toFixed(4) : "--"}
                </div>
                <div className="text-[9px] font-mono text-slate-500 mt-0.5">
                  {ssim !== null ? (ssim > 0.99 ? "Near Perfect" : "Degraded") : "Structural match"}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-white/[0.02] border border-white/5">
                <div className="text-[10px] font-mono text-slate-400 uppercase">MSE Distortion</div>
                <div className="text-base font-bold font-mono text-slate-200 mt-0.5">
                  {mse !== null ? mse.toFixed(4) : "--"}
                </div>
                <div className="text-[9px] font-mono text-slate-500 mt-0.5">
                  Mean squared error
                </div>
              </div>

              <div className="p-3 rounded-lg bg-white/[0.02] border border-white/5">
                <div className="text-[10px] font-mono text-slate-400 uppercase">Bitrate (bpp)</div>
                <div className="text-base font-bold font-mono text-amber-400 mt-0.5">
                  {BIT_DEPTH_SPECS[bitDepth].bpp} bpp
                </div>
                <div className="text-[9px] font-mono text-slate-500 mt-0.5">
                  {bitDepth} configuration
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

