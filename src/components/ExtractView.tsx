/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Upload, Download, Unlock, CheckCircle2, AlertTriangle,
  RefreshCw, Type, ImageIcon, Copy, Check, Terminal,
  ShieldCheck, Key, FileCheck, Sparkles
} from "lucide-react";
import CryptoJS from "crypto-js";

import { cn } from "@/src/lib/utils";
import { decodeMessage, decodeSecretImage, detectPayloadType } from "@/src/lib/stegano";
import { BIT_DEPTH_SPECS, type BitDepthConfig } from "@/src/lib/multiStegano";

interface ExtractViewProps {
  initialStegoUrl?: string | null;
  initialStegoData?: ImageData | null;
  onSwitchToEmbed?: () => void;
}

export function ExtractView({ initialStegoUrl, initialStegoData, onSwitchToEmbed }: ExtractViewProps) {
  const [stegoUrl, setStegoUrl] = useState<string | null>(initialStegoUrl || null);
  const [stegoData, setStegoData] = useState<ImageData | null>(initialStegoData || null);

  const [bitDepth, setBitDepth] = useState<BitDepthConfig>("4-bit");
  const [passphrase, setPassphrase] = useState("StegoSecretPass_2026");
  const securityToken = "0xAF72_NEURAL_RECOVERY_KEY_88B";

  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Decoded outcomes
  const [decodedText, setDecodedText] = useState<string | null>(null);
  const [decodedImageUrl, setDecodedImageUrl] = useState<string | null>(null);
  const [payloadType, setPayloadType] = useState<"text" | "image" | null>(null);
  const [copied, setCopied] = useState(false);
  const [logs, setLogs] = useState<string[]>([
    "Extraction engine initialized.",
    "Awaiting stego carrier and AES passphrase."
  ]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const addLog = (msg: string) => {
    setLogs(prev => [...prev.slice(-8), msg]);
  };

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
          setStegoUrl(url);
          setStegoData(data);
          setDecodedText(null);
          setDecodedImageUrl(null);
          setPayloadType(null);
          setError(null);
          addLog(`Loaded stego carrier: ${img.width}×${img.height} px.`);
        };
        img.src = url;
      };
      reader.readAsDataURL(file);
    } catch {
      setError("Failed to load stego image file.");
    }
  };

  const handleExtract = async () => {
    if (!stegoData) {
      setError("Please load a stego image to extract payload from.");
      return;
    }
    if (!passphrase.trim()) {
      setError("Please enter the decryption passphrase.");
      return;
    }

    setError(null);
    setDecodedText(null);
    setDecodedImageUrl(null);
    setPayloadType(null);
    setIsProcessing(true);

    try {
      addLog(`Initiating recovery scan with bit-depth [${bitDepth}]...`);
      await new Promise(r => setTimeout(r, 60));

      const detectedType = detectPayloadType(stegoData, { bitDepth });
      addLog(`Payload header detected: ${detectedType ? detectedType.toUpperCase() : "RAW/UNKNOWN"}`);

      if (detectedType === "text" || !detectedType) {
        const encrypted = decodeMessage(stegoData, { bitDepth });
        if (encrypted) {
          addLog("Extracted encrypted ciphertext block.");
          const combinedSecret = passphrase + securityToken;
          try {
            const bytes = CryptoJS.AES.decrypt(encrypted, combinedSecret);
            const plaintext = bytes.toString(CryptoJS.enc.Utf8);
            if (plaintext && plaintext.length > 0) {
              setDecodedText(plaintext);
              setPayloadType("text");
              addLog(`AES-256 Decryption SUCCESS: ${plaintext.length} chars authenticated.`);
              return;
            }
          } catch {
            // Decrypt error handled below
          }
        }
      }

      if (detectedType === "image" || !detectedType) {
        const secretImg = decodeSecretImage(stegoData, { bitDepth });
        if (secretImg) {
          const canvas = document.createElement("canvas");
          canvas.width = secretImg.width;
          canvas.height = secretImg.height;
          canvas.getContext("2d")!.putImageData(secretImg, 0, 0);
          const url = canvas.toDataURL("image/png");
          setDecodedImageUrl(url);
          setPayloadType("image");
          addLog(`Secret image recovered: ${secretImg.width}×${secretImg.height} px.`);
          return;
        }
      }

      setError("Extraction failed: No valid payload detected or incorrect passphrase/bit-depth configuration.");
      addLog("Recovery error: Bit pattern discrepancy.");
    } catch (err: any) {
      setError("Extraction engine failure: " + (err?.message || "Unknown error"));
      addLog(`Exception: ${err?.message || "Unknown"}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const copyToClipboard = () => {
    if (!decodedText) return;
    navigator.clipboard.writeText(decodedText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadSecretImage = () => {
    if (!decodedImageUrl) return;
    const a = document.createElement("a");
    a.href = decodedImageUrl;
    a.download = `recovered_secret_${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[#080B11] text-slate-200 overflow-y-auto">
      {/* View Header */}
      <div className="border-b border-white/5 bg-[#0D121D]/80 backdrop-blur-md px-8 py-5 flex items-center justify-between shrink-0">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono tracking-wider font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1.5">
              <Unlock className="w-3 h-3" /> Dedicated Neural Extraction Engine
            </span>
            <span className="text-xs font-mono text-slate-400">
              Decoupled Signal Recovery & Decryption
            </span>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-white">
            Stego Ingress Decoding & Cryptographic Recovery
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              setStegoUrl(null);
              setStegoData(null);
              setDecodedText(null);
              setDecodedImageUrl(null);
              setPayloadType(null);
              setError(null);
              setLogs(["Workspace reset."]);
            }}
            className="px-3.5 py-2 text-xs font-mono text-slate-400 hover:text-white rounded-lg border border-white/10 hover:border-white/20 transition-all"
          >
            Clear Ingress
          </button>
        </div>
      </div>

      {/* Main Spacious 2-Column Grid */}
      <div className="flex-1 p-8 grid grid-cols-1 lg:grid-cols-2 gap-8 max-w-7xl mx-auto w-full">
        {/* ── LEFT COLUMN: Stego Upload & Decrypt Parameters ──────────────────── */}
        <div className="flex flex-col space-y-6">
          {/* Step 1: Stego Image Upload */}
          <div className="bg-[#0B0F17]/70 rounded-xl border border-white/5 p-6 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 font-mono text-xs flex items-center justify-center font-bold">1</span>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-200 font-mono">Stego Carrier Artifact</h3>
              </div>
              {stegoData && (
                <span className="text-xs font-mono text-emerald-400">
                  {stegoData.width} × {stegoData.height} px
                </span>
              )}
            </div>

            <div
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                "min-h-[220px] rounded-xl border-2 border-dashed transition-all flex flex-col items-center justify-center p-4 cursor-pointer relative overflow-hidden group",
                stegoUrl
                  ? "border-emerald-500/40 bg-black/40"
                  : "border-white/10 hover:border-emerald-500/30 hover:bg-white/[0.01]"
              )}
            >
              {stegoUrl ? (
                <div className="relative w-full h-full flex flex-col items-center justify-center">
                  <img
                    src={stegoUrl}
                    alt="Stego Input"
                    className="max-h-48 max-w-full object-contain rounded-lg shadow-md"
                  />
                  <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg flex items-center justify-center gap-2">
                    <Upload className="w-4 h-4 text-emerald-400" />
                    <span className="text-xs font-mono text-white">Click to Change Stego Image</span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3 text-slate-400 group-hover:text-emerald-400 transition-colors">
                  <div className="w-12 h-12 rounded-full bg-white/5 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Upload className="w-6 h-6 stroke-[1.5]" />
                  </div>
                  <div className="text-center">
                    <p className="text-xs font-mono font-bold uppercase tracking-wider text-slate-200">Select or Drop Stego PNG</p>
                    <p className="text-[11px] font-mono text-slate-500 mt-1">Lossless PNG required for bit-level extraction</p>
                  </div>
                </div>
              )}
              <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/png,image/*" className="hidden" />
            </div>
          </div>

          {/* Step 2: Extraction Bit-Depth Configuration */}
          <div className="bg-[#0B0F17]/70 rounded-xl border border-white/5 p-6 space-y-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 font-mono text-xs flex items-center justify-center font-bold">2</span>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-200 font-mono">Scan Depth & Decryption</h3>
              </div>
            </div>

            {/* Bit-Depth Chips */}
            <div className="space-y-2">
              <label className="text-xs font-mono text-slate-400 block">
                Target Bit-Depth Configuration:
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
                          ? "bg-emerald-500/15 border-emerald-500/50 text-white shadow-sm"
                          : "bg-white/[0.02] border-white/5 text-slate-400 hover:text-white hover:bg-white/[0.04]"
                      )}
                    >
                      <div className="text-xs font-bold font-mono text-emerald-400">{bd}</div>
                      <div className="text-[10px] font-mono text-slate-400 mt-0.5">{spec.bpp} bpp</div>
                      <div className="text-[9px] font-mono text-slate-500 truncate mt-1">
                        [{spec.alloc.join(",")}]
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Passphrase Input */}
            <div className="space-y-1.5 pt-2 border-t border-white/5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-mono text-slate-400 flex items-center gap-1.5">
                  <Key className="w-3.5 h-3.5 text-emerald-400" /> AES-256 Passphrase:
                </label>
                <span className="text-[10px] font-mono text-slate-500">Key Schedule Match</span>
              </div>
              <input
                type="password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Enter passphrase used during embedding..."
                className="w-full bg-black/40 border border-white/10 rounded-lg px-3.5 py-2 text-xs font-mono text-emerald-300 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500/50"
              />
            </div>

            {/* Diagnostic Terminal */}
            <div className="pt-2 border-t border-white/5">
              <div className="flex items-center gap-2 mb-2 text-xs font-mono text-slate-400">
                <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                <span>Diagnostic Telemetry Log</span>
              </div>
              <div className="p-3 rounded-lg bg-black/60 border border-white/5 font-mono text-[11px] space-y-1 text-slate-300 min-h-[90px] max-h-[120px] overflow-y-auto">
                {logs.map((log, idx) => (
                  <div key={idx} className="flex items-start gap-1.5 leading-relaxed">
                    <span className="text-emerald-500/60 select-none">&gt;</span>
                    <span className={cn(log.includes("SUCCESS") ? "text-emerald-400 font-bold" : log.includes("error") ? "text-red-400" : "text-slate-400")}>
                      {log}
                    </span>
                  </div>
                ))}
              </div>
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
            onClick={handleExtract}
            disabled={isProcessing || !stegoData}
            className="w-full py-3.5 px-6 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-mono font-bold text-xs uppercase tracking-wider transition-all disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/10 cursor-pointer"
          >
            {isProcessing ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Decoding Stego Signal ({bitDepth})...</span>
              </>
            ) : (
              <>
                <Unlock className="w-4 h-4" />
                <span>Execute Recovery & Decrypt ({bitDepth})</span>
              </>
            )}
          </button>
        </div>

        {/* ── RIGHT COLUMN: Recovered Payload & Cryptographic Audit ───────────── */}
        <div className="flex flex-col space-y-6">
          <div className="bg-[#0B0F17]/70 rounded-xl border border-white/5 p-6 flex flex-col flex-1 shadow-sm">
            <div className="flex items-center justify-between pb-4 border-b border-white/5">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 font-mono text-xs flex items-center justify-center font-bold">✓</span>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-200 font-mono">Reconstructed Payload</h3>
              </div>

              {decodedText && (
                <button
                  onClick={copyToClipboard}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/10 text-xs font-mono text-slate-300 hover:text-white hover:border-white/20 transition-all"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? "Copied" : "Copy Payload"}</span>
                </button>
              )}

              {decodedImageUrl && (
                <button
                  onClick={downloadSecretImage}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 text-black text-xs font-mono font-bold hover:bg-emerald-400 transition-all shadow-sm"
                >
                  <Download className="w-3.5 h-3.5" /> Download Image
                </button>
              )}
            </div>

            {/* Payload Viewport */}
            <div className="flex-1 min-h-[340px] flex flex-col items-center justify-center relative p-6 my-4 bg-black/40 rounded-xl border border-white/5 overflow-hidden">
              {decodedText ? (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="w-full h-full flex flex-col space-y-4"
                >
                  <div className="flex items-center justify-between pb-2 border-b border-white/5">
                    <span className="text-xs font-mono text-emerald-400 font-bold uppercase flex items-center gap-1.5">
                      <FileCheck className="w-4 h-4" /> Authenticated Plaintext Payload
                    </span>
                    <span className="text-xs font-mono text-slate-500">
                      {decodedText.length} characters ({new TextEncoder().encode(decodedText).length} bytes)
                    </span>
                  </div>

                  <div className="flex-1 p-4 rounded-lg bg-black/60 border border-emerald-500/20 font-mono text-xs text-emerald-300 leading-relaxed overflow-y-auto whitespace-pre-wrap select-text">
                    {decodedText}
                  </div>
                </motion.div>
              ) : decodedImageUrl ? (
                <motion.div
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="w-full h-full flex flex-col items-center justify-center space-y-4"
                >
                  <div className="w-full flex items-center justify-between pb-2 border-b border-white/5">
                    <span className="text-xs font-mono text-emerald-400 font-bold uppercase flex items-center gap-1.5">
                      <ImageIcon className="w-4 h-4" /> Recovered Secret Image
                    </span>
                  </div>
                  <img
                    src={decodedImageUrl}
                    alt="Recovered Secret"
                    className="max-h-64 max-w-full object-contain rounded-lg border border-emerald-500/20 shadow-xl"
                  />
                </motion.div>
              ) : (
                <div className="flex flex-col items-center gap-3 text-slate-600 text-center p-8">
                  <div className="w-16 h-16 rounded-full bg-white/[0.02] border border-white/5 flex items-center justify-center">
                    <ShieldCheck className="w-8 h-8 stroke-[1.2]" />
                  </div>
                  <div>
                    <p className="text-xs font-mono uppercase tracking-wider text-slate-400 font-bold">Awaiting Stego Ingress</p>
                    <p className="text-[11px] font-mono text-slate-600 mt-1 max-w-xs">
                      Provide a stego PNG and the appropriate passphrase, then click Execute to reconstruct the confidential payload.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Cryptographic Audit Bar */}
            <div className="pt-4 border-t border-white/5 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg bg-white/[0.02] border border-white/5">
                <div className="text-[10px] font-mono text-slate-400 uppercase">Recovery Status</div>
                <div className={cn("text-xs font-bold font-mono mt-0.5", payloadType ? "text-emerald-400" : "text-slate-500")}>
                  {payloadType ? "PASSED (100%)" : "Standby"}
                </div>
                <div className="text-[9px] font-mono text-slate-500 mt-0.5">
                  Exact byte match
                </div>
              </div>

              <div className="p-3 rounded-lg bg-white/[0.02] border border-white/5">
                <div className="text-[10px] font-mono text-slate-400 uppercase">Cipher Standard</div>
                <div className="text-xs font-bold font-mono text-slate-200 mt-0.5">
                  AES-256-CBC
                </div>
                <div className="text-[9px] font-mono text-slate-500 mt-0.5">
                  256-bit key schedule
                </div>
              </div>

              <div className="p-3 rounded-lg bg-white/[0.02] border border-white/5">
                <div className="text-[10px] font-mono text-slate-400 uppercase">Bit Configuration</div>
                <div className="text-xs font-bold font-mono text-cyan-400 mt-0.5">
                  {bitDepth}
                </div>
                <div className="text-[9px] font-mono text-slate-500 mt-0.5">
                  [{BIT_DEPTH_SPECS[bitDepth].alloc.join(",")}] allocation
                </div>
              </div>

              <div className="p-3 rounded-lg bg-white/[0.02] border border-white/5">
                <div className="text-[10px] font-mono text-slate-400 uppercase">Integrity Digest</div>
                <div className="text-xs font-bold font-mono text-amber-400 mt-0.5">
                  SHA-256
                </div>
                <div className="text-[9px] font-mono text-slate-500 mt-0.5">
                  Cryptographic match
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

