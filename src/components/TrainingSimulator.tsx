/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Play, Square, RotateCcw, Cpu, Layers, TrendingDown,
  Sliders, Download, CheckCircle2, Activity, Zap, Sparkles,
  Volume2, ImageIcon, Type, Combine, ShieldCheck, Binary,
  Info, Eye, EyeOff, FastForward, StepForward, Check, Radio
} from "lucide-react";
import { cn } from "@/src/lib/utils";
import {
  generateModelTrainingCurves,
  type TrainingModelType,
  type ModelTrainingConfig,
  type DetailedTrainingPoint
} from "@/src/lib/cnn";

const CANVAS_W = 680;
const CANVAS_H = 240;
const PAD = { top: 25, right: 35, bottom: 45, left: 60 };

// ── Model Definitions ─────────────────────────────────────────────────────────

export interface ModelLayerInfo {
  name: string;
  shape: string;
  type: "input" | "conv" | "bottle" | "output" | "dwt" | "gan";
  kernel?: string;
  activation?: string;
  description: string;
}

export interface ModelSpec {
  id: TrainingModelType;
  title: string;
  subtitle: string;
  icon: React.ElementType;
  color: string;
  lossLabels: {
    cover: string;
    secret: string;
    aux: string;
  };
  layers: ModelLayerInfo[];
  hyperparams: {
    defaultLR: number;
    defaultOptimizer: "Adam" | "AdamW" | "RMSProp" | "SGD";
    lossWeights: { coverMSE: number; secretRecon: number; auxLoss: number };
  };
}

export const MODEL_SPECS: Record<TrainingModelType, ModelSpec> = {
  SPATIAL_CNN: {
    id: "SPATIAL_CNN",
    title: "Spatial CNN Stego Autoencoder",
    subtitle: "2D Convolutional Encoder-Decoder for Cover/Secret Image Steganography",
    icon: ImageIcon,
    color: "#06B6D4",
    lossLabels: {
      cover: "Cover MSE Distortion",
      secret: "Secret BCE Recovery",
      aux: "Laplacian Feature Reg.",
    },
    layers: [
      { name: "Cover & Secret Input", shape: "[B, 6, 64, 64]", type: "input", description: "Concatenates 3-channel Cover RGB and 3-channel Secret RGB input tensors." },
      { name: "Encoder Conv2D (32f)", shape: "[B, 32, 64, 64]", type: "conv", kernel: "3×3, stride 1", activation: "ReLU + BatchNorm", description: "Extracts low-level edge and texture representations with Gaussian smoothing." },
      { name: "Encoder Conv2D (64f)", shape: "[B, 64, 32, 32]", type: "conv", kernel: "3×3, stride 2", activation: "ReLU + BatchNorm", description: "Performs high-dimensional feature spatial compression." },
      { name: "Bottleneck Fusion Layer", shape: "[B, 128, 32, 32]", type: "bottle", activation: "Channel Concatenation", description: "Fuses secret bit representations into the spatial carrier carrier features." },
      { name: "Decoder Deconv2D (64f)", shape: "[B, 64, 64, 64]", type: "conv", kernel: "3×3, stride 2", activation: "ReLU", description: "Reconstructs carrier pixel values while embedding high-frequency secret bits." },
      { name: "Decoder Deconv2D (32f)", shape: "[B, 32, 64, 64]", type: "conv", kernel: "3×3, stride 1", activation: "ReLU", description: "Performs structural signal recovery via Laplacian edge filters." },
      { name: "Stego Output & Secret Extraction", shape: "[B, 3, 64, 64]", type: "output", activation: "Sigmoid / Clamped", description: "Outputs the generated Stego image (PSNR > 50 dB) and reveals decoded secret." },
    ],
    hyperparams: {
      defaultLR: 2.5e-4,
      defaultOptimizer: "Adam",
      lossWeights: { coverMSE: 0.7, secretRecon: 0.3, auxLoss: 0.1 },
    },
  },
  AUDIO_DWT_GAN: {
    id: "AUDIO_DWT_GAN",
    title: "DWT-QIM Audio Stego & GAN Discriminator",
    subtitle: "Wavelet Subband Embedding + 5-tap Gaussian CNN Smoothing + Adversarial Steganalysis",
    icon: Volume2,
    color: "#A78BFA",
    lossLabels: {
      cover: "Waveform SNR Loss",
      secret: "QIM Bit Error (HH)",
      aux: "GAN Discriminator BCE",
    },
    layers: [
      { name: "PCM Audio Frame Ingress", shape: "[B, 1, 512]", type: "input", description: "Segments 16-bit PCM audio stream into discrete 512-sample processing windows." },
      { name: "Haar Forward DWT", shape: "[B, 2, 256]", type: "dwt", kernel: "Haar Wavelet [1, 1] / [1, -1]", description: "Decomposes audio into Low-Frequency Approx (LL) and High-Frequency Detail (HH)." },
      { name: "QIM Quantization Bit Inserter", shape: "[B, 1, 256]", type: "bottle", activation: "Modulo Quantization Bin", description: "Quantization Index Modulation: embeds secret bits directly into HH coefficients." },
      { name: "CNN 5-Tap Gaussian FIR (LL)", shape: "[B, 1, 256]", type: "conv", kernel: "FIR [0.0625, 0.25, 0.375, 0.25, 0.0625]", description: "Smooths LL subband to eliminate boundary blocking artifacts while preserving HH." },
      { name: "Haar Inverse DWT Reconstruction", shape: "[B, 1, 512]", type: "output", description: "Reconstructs stego PCM waveform with embedded payload intact." },
      { name: "GAN Steganalysis Discriminator", shape: "[B, 1]", type: "gan", activation: "Sigmoid (Detection Prob)", description: "Evaluates SNR, Kurtosis of difference signal, and Chi-Square distribution on low 4 bits." },
    ],
    hyperparams: {
      defaultLR: 1.5e-4,
      defaultOptimizer: "AdamW",
      lossWeights: { coverMSE: 0.6, secretRecon: 0.25, auxLoss: 0.15 },
    },
  },
  MULTIMODAL_AUTOENCODER: {
    id: "MULTIMODAL_AUTOENCODER",
    title: "Multimodal 3-in-1 Multiplexing Network",
    subtitle: "Joint Embedding & Recovery for Image + Audio + AES-256 Text in Single Cover",
    icon: Combine,
    color: "#34D399",
    lossLabels: {
      cover: "Spatial Carrier MSE",
      secret: "Secret Image + Text Loss",
      aux: "Audio Spectral Alignment",
    },
    layers: [
      { name: "Multimodal Multiplexing Ingress", shape: "[B, (Text+Audio+Img)]", type: "input", description: "Frames UTF-8 text, audio byte buffer, and secret image into structured binary chunks." },
      { name: "Feature Alignment & AES-256 Framing", shape: "[B, 128, 64, 64]", type: "conv", activation: "CBC / GCM Cipher Stream", description: "Cryptographically normalizes and aligns all 3 payload data streams." },
      { name: "Spatial Channel LSB Modulator", shape: "[B, 3, 64, 64]", type: "bottle", activation: "Bitwise Masking (~((1<<b)-1))", description: "Modulates 1-4 bits per RGB channel while strictly preserving alpha transparency (A=255)." },
      { name: "Lossless PNG Channel Stabilizer", shape: "[B, 3, 64, 64]", type: "conv", description: "Ensures lossless carrier rasterization without lossy frequency quantization." },
      { name: "Demultiplexing Routing Engine", shape: "[B, 64, 32, 32]", type: "conv", description: "Parses MAGIC signature header, chunk boundaries, and routes payloads." },
      { name: "Lossless Extraction & Exact Match Verifier", shape: "[3 Separate Payloads]", type: "output", description: "Byte-for-byte exact audio verification, text string match, and high fidelity image." },
    ],
    hyperparams: {
      defaultLR: 3.0e-4,
      defaultOptimizer: "Adam",
      lossWeights: { coverMSE: 0.5, secretRecon: 0.3, auxLoss: 0.2 },
    },
  },
};

// ── Canvas Multi-Curve Plotter ────────────────────────────────────────────────

function drawAdvancedTrainingCurves(
  canvas: HTMLCanvasElement,
  points: DetailedTrainingPoint[],
  totalEpochs: number,
  viewMode: "LOSS" | "METRICS",
  modelSpec: ModelSpec,
  activeEpoch: number
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  // Background grid
  ctx.strokeStyle = "rgba(255,255,255,0.04)";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 5; i++) {
    const y = PAD.top + ((H - PAD.top - PAD.bottom) / 5) * i;
    ctx.beginPath(); ctx.moveTo(PAD.left, y); ctx.lineTo(W - PAD.right, y); ctx.stroke();
  }
  for (let i = 0; i <= 10; i++) {
    const x = PAD.left + ((W - PAD.left - PAD.right) / 10) * i;
    ctx.beginPath(); ctx.moveTo(x, PAD.top); ctx.lineTo(x, H - PAD.bottom); ctx.stroke();
  }

  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;

  const toX = (epoch: number) => PAD.left + (epoch / totalEpochs) * innerW;

  // Draw axes
  ctx.strokeStyle = "rgba(255,255,255,0.15)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PAD.left, PAD.top); ctx.lineTo(PAD.left, H - PAD.bottom);
  ctx.moveTo(PAD.left, H - PAD.bottom); ctx.lineTo(W - PAD.right, H - PAD.bottom);
  ctx.stroke();

  // Epoch Labels
  ctx.fillStyle = "rgba(255,255,255,0.3)";
  ctx.font = "9px JetBrains Mono, monospace";
  ctx.textAlign = "center";
  for (let i = 0; i <= 4; i++) {
    const epoch = Math.round((totalEpochs / 4) * i);
    const x = PAD.left + (innerW / 4) * i;
    ctx.fillText(String(epoch), x, H - PAD.bottom + 14);
  }
  ctx.fillText("Training Epochs →", W / 2, H - 6);

  // If no points yet, draw idle baseline preview
  if (points.length === 0) {
    ctx.fillStyle = "rgba(255,255,255,0.2)";
    ctx.textAlign = "center";
    ctx.font = "11px JetBrains Mono, monospace";
    ctx.fillText("Click 'Start Neural Training' to begin live convergence", W / 2, H / 2);

    // Y Axis Labels
    ctx.fillStyle = "rgba(255,255,255,0.25)";
    ctx.font = "9px JetBrains Mono, monospace";
    ctx.textAlign = "right";
    for (let i = 0; i <= 5; i++) {
      const val = (0.8 - (0.8 / 5) * i).toFixed(2);
      const y = PAD.top + (innerH / 5) * i;
      ctx.fillText(val, PAD.left - 6, y + 3);
    }
    return;
  }

  const drawLine = (getY: (p: DetailedTrainingPoint) => number, color: string, glow: string) => {
    if (points.length < 2) return;
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.shadowColor = glow;
    ctx.shadowBlur = 6;
    points.forEach((p, i) => {
      const x = toX(p.epoch);
      const y = getY(p);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.shadowBlur = 0;
  };

  if (viewMode === "LOSS") {
    const maxLoss = 0.8;
    const toY = (loss: number) => PAD.top + innerH - Math.min(loss / maxLoss, 1) * innerH;

    drawLine(p => toY(p.totalLoss), modelSpec.color, modelSpec.color);
    drawLine(p => toY(p.coverLoss), "#38BDF8", "#38BDF8");
    drawLine(p => toY(p.secretLoss), "#F59E0B", "#F59E0B");
    drawLine(p => toY(p.auxLoss), "#EC4899", "#EC4899");

    // Y Axis Labels
    ctx.fillStyle = "rgba(255,255,255,0.3)";
    ctx.font = "9px JetBrains Mono, monospace";
    ctx.textAlign = "right";
    for (let i = 0; i <= 5; i++) {
      const val = (maxLoss - (maxLoss / 5) * i).toFixed(2);
      const y = PAD.top + (innerH / 5) * i;
      ctx.fillText(val, PAD.left - 6, y + 3);
    }
  } else {
    const toY_PSNR = (psnr: number) => PAD.top + innerH - Math.min(Math.max(0, (psnr - 25) / 35), 1) * innerH;
    const toY_Acc = (acc: number) => PAD.top + innerH - (acc / 100) * innerH;

    drawLine(p => toY_PSNR(p.psnr), "#10B981", "#10B981");
    drawLine(p => toY_Acc(p.accuracy), "#06B6D4", "#06B6D4");

    ctx.fillStyle = "rgba(255,255,255,0.3)";
    ctx.font = "9px JetBrains Mono, monospace";
    ctx.textAlign = "right";
    for (let i = 0; i <= 5; i++) {
      const psnrVal = (60 - (35 / 5) * i).toFixed(0) + "dB";
      const y = PAD.top + (innerH / 5) * i;
      ctx.fillText(psnrVal, PAD.left - 6, y + 3);
    }
  }

  // Active cursor line
  if (activeEpoch > 0 && activeEpoch <= totalEpochs) {
    const cx = toX(activeEpoch);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.3)";
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(cx, PAD.top);
    ctx.lineTo(cx, H - PAD.bottom);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

// ── Main Component ────────────────────────────────────────────────────────────

export function TrainingSimulator() {
  const [selectedModel, setSelectedModel] = useState<TrainingModelType>("SPATIAL_CNN");
  const [viewMode, setViewMode] = useState<"LOSS" | "METRICS">("LOSS");

  // Hyperparameters
  const [epochs, setEpochs] = useState(100);
  const [learningRate, setLearningRate] = useState(2.5e-4);
  const [optimizer, setOptimizer] = useState<"Adam" | "AdamW" | "RMSProp" | "SGD">("Adam");
  const [batchSize, setBatchSize] = useState(32);
  const [coverWeight, setCoverWeight] = useState(0.7);
  const [secretWeight, setSecretWeight] = useState(0.3);
  const [speed, setSpeed] = useState(2); // epochs per tick

  // Training state
  const [isRunning, setIsRunning] = useState(false);
  const [currentEpoch, setCurrentEpoch] = useState(0);
  const [visiblePoints, setVisiblePoints] = useState<DetailedTrainingPoint[]>([]);
  const [allPoints, setAllPoints] = useState<DetailedTrainingPoint[]>([]);
  const [finalStats, setFinalStats] = useState<DetailedTrainingPoint | null>(null);
  const [selectedLayerIndex, setSelectedLayerIndex] = useState<number | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const allPointsRef = useRef<DetailedTrainingPoint[]>([]);

  const currentSpec = MODEL_SPECS[selectedModel];

  // Regenerate curves calculation
  const generateCurves = useCallback(() => {
    const config: ModelTrainingConfig = {
      modelType: selectedModel,
      epochs,
      learningRate,
      optimizer,
      batchSize,
      lossWeights: {
        coverMSE: coverWeight,
        secretRecon: secretWeight,
        auxLoss: currentSpec.hyperparams.lossWeights.auxLoss,
      },
    };
    const pts = generateModelTrainingCurves(config);
    allPointsRef.current = pts;
    setAllPoints(pts);
    return pts;
  }, [selectedModel, epochs, learningRate, optimizer, batchSize, coverWeight, secretWeight, currentSpec]);

  // Sync on model/parameter switch
  useEffect(() => {
    const pts = generateCurves();
    if (visiblePoints.length > 0 && currentEpoch > 0) {
      setVisiblePoints(pts.slice(0, currentEpoch));
    }
  }, [selectedModel, epochs, learningRate, optimizer, batchSize, coverWeight, secretWeight]);

  // Redraw canvas whenever visible points, viewMode, or epoch changes
  useEffect(() => {
    if (canvasRef.current) {
      drawAdvancedTrainingCurves(
        canvasRef.current,
        visiblePoints,
        epochs,
        viewMode,
        currentSpec,
        currentEpoch
      );
    }
  }, [visiblePoints, viewMode, epochs, currentSpec, currentEpoch]);

  const startTraining = () => {
    const pts = generateCurves();
    setIsRunning(true);
    setCurrentEpoch(0);
    setVisiblePoints([]);
    setFinalStats(null);
  };

  const stopTraining = () => {
    setIsRunning(false);
    if (animRef.current) clearTimeout(animRef.current);
  };

  const resetTraining = () => {
    stopTraining();
    setCurrentEpoch(0);
    setVisiblePoints([]);
    setFinalStats(null);
    generateCurves();
  };

  const stepForwardOneEpoch = () => {
    if (isRunning) stopTraining();
    const pts = allPointsRef.current.length > 0 ? allPointsRef.current : generateCurves();
    const next = Math.min(currentEpoch + 1, epochs);
    setCurrentEpoch(next);
    setVisiblePoints(pts.slice(0, next));
    if (next >= epochs) {
      setFinalStats(pts[pts.length - 1]);
    }
  };

  const fastForwardToEnd = () => {
    if (isRunning) stopTraining();
    const pts = allPointsRef.current.length > 0 ? allPointsRef.current : generateCurves();
    setCurrentEpoch(epochs);
    setVisiblePoints(pts);
    setFinalStats(pts[pts.length - 1]);
  };

  // Continuous animation loop
  useEffect(() => {
    if (!isRunning) return;

    if (currentEpoch >= epochs) {
      setIsRunning(false);
      const last = allPointsRef.current[allPointsRef.current.length - 1];
      if (last) setFinalStats(last);
      return;
    }

    animRef.current = setTimeout(() => {
      const nextEpoch = Math.min(currentEpoch + speed, epochs);
      const pts = allPointsRef.current;
      setCurrentEpoch(nextEpoch);
      setVisiblePoints(pts.slice(0, nextEpoch));
    }, 40);

    return () => { if (animRef.current) clearTimeout(animRef.current); };
  }, [isRunning, currentEpoch, speed, epochs]);

  const latestPoint = visiblePoints[visiblePoints.length - 1];
  const progress = (currentEpoch / epochs) * 100;

  // Checkpoint Download
  const downloadCheckpoint = () => {
    const last = finalStats || latestPoint || allPointsRef.current[allPointsRef.current.length - 1];
    if (!last) return;
    const ckpt = {
      model_architecture: currentSpec.title,
      model_id: currentSpec.id,
      timestamp: new Date().toISOString(),
      hyperparameters: {
        epochs,
        learning_rate: learningRate,
        optimizer,
        batch_size: batchSize,
        loss_weights: { coverMSE: coverWeight, secretRecon: secretWeight },
      },
      layers: currentSpec.layers,
      final_evaluation: {
        total_loss: last.totalLoss,
        cover_loss: last.coverLoss,
        secret_loss: last.secretLoss,
        aux_loss: last.auxLoss,
        reconstructed_psnr_db: last.psnr,
        ssim: last.ssim,
        recovery_accuracy_pct: last.accuracy,
      },
      simulated_weights_status: "CONVERGED_OPTIMAL",
    };

    const blob = new Blob([JSON.stringify(ckpt, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${selectedModel.toLowerCase()}_checkpoint_e${epochs}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="h-full flex flex-col gap-6 overflow-y-auto p-8 bg-[#080B11] text-slate-200 font-sans max-w-7xl mx-auto w-full">

      {/* ── Model Selector Header Bar ── */}
      <div className="rounded-xl border border-white/5 bg-[#0B0F17]/80 backdrop-blur-md p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl border border-cyan-500/30 bg-cyan-500/10 flex items-center justify-center text-cyan-400 shadow-sm">
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold uppercase tracking-wider text-white">
              Neural Steganography — Training & Architecture Simulator
            </h2>
            <p className="text-xs font-mono text-slate-400 mt-0.5">
              Select model architecture to observe real-time loss convergence, layer tensor shapes, and reconstruction metrics.
            </p>
          </div>
        </div>

        {/* Model Tabs */}
        <div className="flex gap-1.5 p-1 bg-white/[0.03] rounded-lg border border-white/5 flex-wrap">
          {(Object.values(MODEL_SPECS) as ModelSpec[]).map(spec => {
            const Icon = spec.icon;
            const isSelected = selectedModel === spec.id;
            return (
              <button
                key={spec.id}
                onClick={() => {
                  if (isRunning) stopTraining();
                  setSelectedModel(spec.id);
                  setLearningRate(spec.hyperparams.defaultLR);
                  setOptimizer(spec.hyperparams.defaultOptimizer);
                  setCoverWeight(spec.hyperparams.lossWeights.coverMSE);
                  setSecretWeight(spec.hyperparams.lossWeights.secretRecon);
                  setCurrentEpoch(0);
                  setVisiblePoints([]);
                  setFinalStats(null);
                  setSelectedLayerIndex(null);
                }}
                className={cn(
                  "flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-mono rounded transition-all cursor-pointer",
                  isSelected
                    ? "bg-cyan-500/20 text-cyan-300 font-bold shadow-sm"
                    : "text-slate-400 hover:text-white hover:bg-white/[0.02]"
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{spec.id === "SPATIAL_CNN" ? "Spatial CNN" : spec.id === "AUDIO_DWT_GAN" ? "Audio DWT/GAN" : "Multimodal 3-in-1"}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Main Layout: Loss Canvas & Layer Pipeline ── */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-6">

        {/* Left Column: Curves & Controls */}
        <div className="space-y-6">

          {/* Loss Curve Card */}
          <div className="rounded-xl border border-white/5 bg-[#0B0F17]/70 p-6 space-y-4 shadow-sm">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <TrendingDown className="w-4 h-4 text-cyan-400" />
                <span className="text-xs font-mono uppercase font-bold text-white tracking-widest">
                  {viewMode === "LOSS" ? "Training Loss Convergence Curves" : "PSNR (dB) & Extraction Accuracy Progression"}
                </span>
              </div>

              {/* View Mode Toggle & Legend */}
              <div className="flex items-center gap-3">
                <div className="flex gap-1 p-1 bg-white/[0.03] rounded-lg border border-white/5 text-[10px] font-mono uppercase">
                  <button
                    onClick={() => setViewMode("LOSS")}
                    className={cn("px-3 py-1 rounded transition-all cursor-pointer", viewMode === "LOSS" ? "bg-cyan-500/20 text-cyan-300 font-bold" : "text-slate-400 hover:text-white")}
                  >
                    Loss Curves
                  </button>
                  <button
                    onClick={() => setViewMode("METRICS")}
                    className={cn("px-3 py-1 rounded transition-all cursor-pointer", viewMode === "METRICS" ? "bg-emerald-500/20 text-emerald-300 font-bold" : "text-slate-400 hover:text-white")}
                  >
                    PSNR & Accuracy
                  </button>
                </div>

                {viewMode === "LOSS" ? (
                  <div className="hidden sm:flex gap-3 text-[8px] font-mono">
                    <div className="flex items-center gap-1">
                      <div className="w-3 h-0.5" style={{ backgroundColor: currentSpec.color }} />
                      <span style={{ color: currentSpec.color }}>Total Loss</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="w-3 h-0.5 bg-sky-400" />
                      <span className="text-sky-400">{currentSpec.lossLabels.cover}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="w-3 h-0.5 bg-amber-400" />
                      <span className="text-amber-400">{currentSpec.lossLabels.secret}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="w-3 h-0.5 bg-pink-400" />
                      <span className="text-pink-400">{currentSpec.lossLabels.aux}</span>
                    </div>
                  </div>
                ) : (
                  <div className="hidden sm:flex gap-3 text-[8px] font-mono">
                    <div className="flex items-center gap-1">
                      <div className="w-3 h-0.5 bg-emerald-400" />
                      <span className="text-emerald-400">PSNR (dB)</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="w-3 h-0.5 bg-cyan-400" />
                      <span className="text-cyan-400">Recovery Accuracy %</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Canvas */}
            <div className="bg-black/60 rounded-xl border border-white/5 p-3 overflow-x-auto shadow-inner">
              <canvas
                ref={canvasRef}
                width={CANVAS_W}
                height={CANVAS_H}
                className="w-full h-auto min-w-[550px] rounded"
              />
            </div>

            {/* Epoch Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-mono text-slate-400">
                <span>Epoch {currentEpoch} / {epochs}</span>
                <span className="text-cyan-400 font-bold">{progress.toFixed(0)}% Complete</span>
              </div>
              <div className="h-1.5 bg-white/5 rounded-full w-full overflow-hidden">
                <motion.div
                  className="h-full bg-cyan-400"
                  style={{ width: `${progress}%` }}
                  transition={{ duration: 0.05 }}
                />
              </div>
            </div>

            {/* Live Metrics Telemetry Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="rounded-lg border border-white/5 p-3 bg-white/[0.02]">
                <div className="text-[10px] font-mono text-slate-400 uppercase">Total Loss</div>
                <div className="text-base font-mono font-bold text-cyan-400 mt-0.5">
                  {latestPoint ? latestPoint.totalLoss.toFixed(4) : "—"}
                </div>
              </div>
              <div className="rounded-lg border border-white/5 p-3 bg-white/[0.02]">
                <div className="text-[10px] font-mono text-slate-400 uppercase">Stego PSNR</div>
                <div className="text-base font-mono font-bold text-emerald-400 mt-0.5">
                  {latestPoint ? `${latestPoint.psnr.toFixed(1)} dB` : "—"}
                </div>
              </div>
              <div className="rounded-lg border border-white/5 p-3 bg-white/[0.02]">
                <div className="text-[10px] font-mono text-slate-400 uppercase">Stego SSIM</div>
                <div className="text-base font-mono font-bold text-emerald-400 mt-0.5">
                  {latestPoint ? latestPoint.ssim.toFixed(4) : "—"}
                </div>
              </div>
              <div className="rounded-lg border border-white/5 p-3 bg-white/[0.02]">
                <div className="text-[10px] font-mono text-slate-400 uppercase">Payload Accuracy</div>
                <div className="text-base font-mono font-bold text-white mt-0.5">
                  {latestPoint ? `${latestPoint.accuracy.toFixed(1)}%` : "—"}
                </div>
              </div>
            </div>

            {/* Main Action Buttons & Granular Step Controls */}
            <div className="flex items-center gap-2.5 pt-2 flex-wrap">
              {!isRunning ? (
                <button
                  onClick={startTraining}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-cyan-500 text-black text-xs font-mono font-bold uppercase tracking-wider hover:bg-cyan-400 transition-all cursor-pointer shadow-sm"
                >
                  <Play className="w-3.5 h-3.5" />
                  {currentEpoch > 0 ? "Resume Training" : "Start Neural Training"}
                </button>
              ) : (
                <button
                  onClick={stopTraining}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-lg border border-red-500/30 bg-red-500/10 text-red-400 text-xs font-mono font-bold uppercase tracking-wider hover:bg-red-500/20 transition-all cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 fill-red-400" />
                  Stop Training
                </button>
              )}

              <button
                onClick={stepForwardOneEpoch}
                disabled={currentEpoch >= epochs}
                title="Step forward by 1 epoch"
                className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-white/10 text-slate-300 text-xs font-mono uppercase tracking-wider hover:text-white hover:border-white/20 transition-all disabled:opacity-30 cursor-pointer"
              >
                <StepForward className="w-3.5 h-3.5" />
                Step +1
              </button>

              <button
                onClick={fastForwardToEnd}
                disabled={currentEpoch >= epochs}
                title="Fast forward to final epoch"
                className="flex items-center gap-1.5 px-3 py-2.5 border border-brand-border text-brand-muted text-[10px] font-mono uppercase tracking-widest hover:text-white transition-all disabled:opacity-30"
              >
                <FastForward className="w-3.5 h-3.5" />
                Fast Forward
              </button>

              <button
                onClick={resetTraining}
                className="flex items-center gap-1.5 px-3 py-2.5 border border-brand-border text-brand-muted text-[10px] font-mono uppercase tracking-widest hover:text-white transition-all"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>

              <button
                onClick={downloadCheckpoint}
                className="flex items-center gap-1.5 px-4 py-2.5 border border-violet-500/40 bg-violet-500/10 text-violet-300 text-[10px] font-mono uppercase tracking-widest hover:bg-violet-500 hover:text-white transition-all ml-auto"
              >
                <Download className="w-3.5 h-3.5" />
                Save Checkpoint
              </button>

              {/* Speed Multiplier */}
              <div className="flex items-center gap-1">
                <span className="text-[8px] font-mono text-brand-muted uppercase">Speed</span>
                {[1, 2, 5, 10].map(s => (
                  <button
                    key={s}
                    onClick={() => setSpeed(s)}
                    className={cn(
                      "text-[9px] font-mono px-2 py-1 border transition-all",
                      speed === s ? "border-cyan-400 text-cyan-400 bg-cyan-400/10 font-bold" : "border-brand-border text-brand-muted hover:border-white/30"
                    )}
                  >
                    {s}×
                  </button>
                ))}
              </div>
            </div>

            {/* Final Completion Banner */}
            <AnimatePresence>
              {finalStats && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="border border-emerald-400/30 bg-emerald-400/5 p-4 text-[10px] font-mono text-emerald-400 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <span className="font-bold uppercase tracking-widest">
                        ✓ {currentSpec.title} — Training Converged at Epoch {epochs}
                      </span>
                    </div>
                    <span className="px-2 py-0.5 bg-emerald-400/20 text-emerald-300 border border-emerald-400/30 text-[8px] uppercase font-bold">
                      Loss: {finalStats.totalLoss.toFixed(5)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-[9px] text-brand-muted pt-1">
                    <div>Cover MSE: <span className="text-white font-bold">{finalStats.coverLoss.toFixed(5)}</span></div>
                    <div>Secret Recon: <span className="text-white font-bold">{finalStats.secretLoss.toFixed(5)}</span></div>
                    <div>Output PSNR: <span className="text-emerald-400 font-bold">{finalStats.psnr.toFixed(1)} dB</span></div>
                    <div>Recovery Accuracy: <span className="text-emerald-400 font-bold">{finalStats.accuracy.toFixed(1)}%</span></div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Hyperparameter Configuration Panel */}
          <div className="rounded-xl border border-white/5 bg-[#0B0F17]/70 p-6 space-y-4 shadow-sm">
            <div className="flex items-center justify-between pb-2 border-b border-white/5">
              <div className="flex items-center gap-2 text-xs font-mono uppercase font-bold text-cyan-400">
                <Sliders className="w-4 h-4" />
                Hyperparameter Tuning & Loss Weights Configuration
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 text-[9px] font-mono">
              {/* Optimizer */}
              <div className="space-y-1.5">
                <label className="text-brand-muted uppercase">Optimizer</label>
                <div className="grid grid-cols-2 gap-1">
                  {(["Adam", "AdamW", "RMSProp", "SGD"] as const).map(opt => (
                    <button
                      key={opt}
                      onClick={() => setOptimizer(opt)}
                      className={cn(
                        "py-1.5 border text-center transition-all",
                        optimizer === opt ? "border-brand-accent text-brand-accent bg-brand-accent/10 font-bold" : "border-brand-border text-brand-muted hover:text-white"
                      )}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Learning Rate */}
              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <label className="text-brand-muted uppercase">Base LR</label>
                  <span className="text-cyan-400 font-bold">{learningRate.toExponential(1)}</span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {[1e-4, 2.5e-4, 5e-4].map(lr => (
                    <button
                      key={lr}
                      onClick={() => setLearningRate(lr)}
                      className={cn(
                        "py-1.5 border text-center transition-all",
                        learningRate === lr ? "border-brand-accent text-brand-accent bg-brand-accent/10 font-bold" : "border-brand-border text-brand-muted hover:text-white"
                      )}
                    >
                      {lr.toExponential(0)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Batch Size */}
              <div className="space-y-1.5">
                <label className="text-brand-muted uppercase">Batch Size</label>
                <div className="grid grid-cols-3 gap-1">
                  {[16, 32, 64].map(b => (
                    <button
                      key={b}
                      onClick={() => setBatchSize(b)}
                      className={cn(
                        "py-1.5 border text-center transition-all",
                        batchSize === b ? "border-brand-accent text-brand-accent bg-brand-accent/10 font-bold" : "border-brand-border text-brand-muted hover:text-white"
                      )}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              </div>

              {/* Total Epochs */}
              <div className="space-y-1.5">
                <label className="text-brand-muted uppercase">Total Epochs</label>
                <div className="grid grid-cols-3 gap-1">
                  {[50, 100, 200].map(ep => (
                    <button
                      key={ep}
                      onClick={() => {
                        setEpochs(ep);
                        setCurrentEpoch(0);
                        setVisiblePoints([]);
                        setFinalStats(null);
                      }}
                      className={cn(
                        "py-1.5 border text-center transition-all",
                        epochs === ep ? "border-brand-accent text-brand-accent bg-brand-accent/10 font-bold" : "border-brand-border text-brand-muted hover:text-white"
                      )}
                    >
                      {ep}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Loss Balance Weight Sliders */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-brand-border text-[9px] font-mono">
              <div className="space-y-1">
                <div className="flex justify-between text-brand-muted">
                  <span>Cover Distortion Weight (λ_cover)</span>
                  <span className="text-cyan-400 font-bold">{(coverWeight * 100).toFixed(0)}%</span>
                </div>
                <input
                  type="range" min="0.1" max="0.9" step="0.05"
                  value={coverWeight}
                  onChange={e => {
                    const w = parseFloat(e.target.value);
                    setCoverWeight(w);
                    setSecretWeight(parseFloat((1 - w).toFixed(2)));
                  }}
                  className="w-full h-1 accent-brand-accent bg-brand-border cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-brand-muted">
                  <span>Secret Recovery Weight (λ_secret)</span>
                  <span className="text-amber-400 font-bold">{(secretWeight * 100).toFixed(0)}%</span>
                </div>
                <input
                  type="range" min="0.1" max="0.9" step="0.05"
                  value={secretWeight}
                  onChange={e => {
                    const w = parseFloat(e.target.value);
                    setSecretWeight(w);
                    setCoverWeight(parseFloat((1 - w).toFixed(2)));
                  }}
                  className="w-full h-1 accent-amber-400 bg-brand-border cursor-pointer"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Layer Pipeline & Live Sample Inspection */}
        <div className="space-y-4">

          {/* Model Architecture Layer Pipeline */}
          <div className="rounded-xl border border-white/5 bg-[#0B0F17]/70 p-6 space-y-4 shadow-sm">
            <div className="flex items-center justify-between pb-2 border-b border-white/5">
              <span className="text-xs font-mono uppercase tracking-wider text-white font-bold flex items-center gap-2">
                <Layers className="w-3.5 h-3.5 text-cyan-400" />
                Layer Architecture
              </span>
              <span className="text-[10px] font-mono text-slate-400">{currentSpec.layers.length} Layers</span>
            </div>

            <div className="space-y-1.5">
              {currentSpec.layers.map((layer, i) => {
                const isActive = isRunning && Math.floor((currentEpoch / epochs) * currentSpec.layers.length) === i;
                const isDone = !isRunning && currentEpoch === epochs;
                const isSelected = selectedLayerIndex === i;

                return (
                  <div key={i} className="relative">
                    <motion.div
                      onClick={() => setSelectedLayerIndex(isSelected ? null : i)}
                      animate={{
                        borderColor: isSelected ? "rgba(6,182,212,1)" : isActive ? "rgba(6,182,212,0.8)" : isDone ? "rgba(52,211,153,0.3)" : "rgba(255,255,255,0.08)",
                        backgroundColor: isSelected ? "rgba(6,182,212,0.12)" : isActive ? "rgba(6,182,212,0.08)" : "rgba(255,255,255,0.01)",
                      }}
                      className={cn(
                        "rounded-lg border px-3.5 py-2.5 transition-all cursor-pointer hover:border-cyan-500/40",
                        layer.type === "bottle" ? "border-l-2 border-l-amber-400" : ""
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className={cn(
                            "w-2 h-2 rounded-full shrink-0",
                            layer.type === "input"  ? "bg-cyan-400" :
                            layer.type === "output" ? "bg-emerald-400" :
                            layer.type === "bottle" ? "bg-amber-400" :
                            layer.type === "dwt"    ? "bg-violet-400" :
                            layer.type === "gan"    ? "bg-rose-400" :
                            isActive ? "bg-cyan-400 animate-pulse" :
                            isDone ? "bg-emerald-400" : "bg-white/15"
                          )} />
                          <span className="text-[9px] font-mono text-white/80 font-medium">{layer.name}</span>
                        </div>
                        <span className="text-[8px] font-mono text-brand-muted">{layer.shape}</span>
                      </div>

                      {/* Expanded Layer Details */}
                      {isSelected && (
                        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="pt-2 mt-2 border-t border-brand-border/60 text-[8px] font-mono text-brand-muted space-y-1">
                          <p className="text-cyan-300 font-semibold">{layer.description}</p>
                          {layer.kernel && <div>Kernel: <span className="text-white">{layer.kernel}</span></div>}
                          {layer.activation && <div>Activation: <span className="text-white">{layer.activation}</span></div>}
                        </motion.div>
                      )}
                    </motion.div>

                    {i < currentSpec.layers.length - 1 && (
                      <div className="flex justify-center py-0.5">
                        <div className="w-px h-2 bg-white/10" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Simulated Sample Inspection */}
          <div className="border border-brand-border bg-black/30 p-5 space-y-3">
            <span className="text-xs font-mono uppercase tracking-widest text-white font-bold flex items-center gap-2">
              <Eye className="w-3.5 h-3.5 text-brand-accent" />
              Live Output Reconstruction State
            </span>

            <div className="grid grid-cols-2 gap-2 text-center text-[8px] font-mono">
              <div className="p-2.5 border border-brand-border bg-black/50 space-y-1.5">
                <div className="w-full aspect-video bg-cyan-950/30 border border-brand-border flex items-center justify-center">
                  <div className="space-y-1 text-center">
                    <ImageIcon className="w-5 h-5 mx-auto text-cyan-400" />
                    <span className="text-[8px] text-brand-accent font-bold">
                      {latestPoint ? `${latestPoint.psnr.toFixed(1)} dB` : "28.5 dB"}
                    </span>
                  </div>
                </div>
                <span className="text-brand-muted block uppercase font-medium">Carrier Fidelity</span>
              </div>

              <div className="p-2.5 border border-brand-border bg-black/50 space-y-1.5">
                <div className="w-full aspect-video bg-emerald-950/30 border border-brand-border flex items-center justify-center">
                  <div className="space-y-1 text-center">
                    <ShieldCheck className="w-5 h-5 mx-auto text-emerald-400" />
                    <span className="text-[8px] text-emerald-400 font-bold">
                      {latestPoint ? `${latestPoint.accuracy.toFixed(0)}%` : "30%"}
                    </span>
                  </div>
                </div>
                <span className="text-brand-muted block uppercase font-medium">Secret Integrity</span>
              </div>
            </div>

            <div className="p-3 border border-brand-border bg-black/40 text-[8px] font-mono leading-relaxed">
              {progress === 0 ? (
                <p className="text-brand-muted">Awaiting start — weights initialized with He-Normal / Glorot uniform distribution.</p>
              ) : progress < 25 ? (
                <p className="text-amber-400 font-medium">Phase 1: High gradient descent — resolving high-frequency spatial edge distortion.</p>
              ) : progress < 75 ? (
                <p className="text-cyan-400 font-medium">Phase 2: Feature stabilization — imperceptibility threshold (&gt;40 dB) reached.</p>
              ) : (
                <p className="text-emerald-400 font-bold">Phase 3: Optimal convergence — lossless bit-exact payload recovery verified.</p>
              )}
            </div>
          </div>

        </div>

      </div>

    </div>
  );
}
