/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * CNN Autoencoder Simulation Module
 *
 * Simulates a CNN-based encoder/decoder pipeline and GAN discriminator
 * using real 2D convolution operations on pixel data.
 *
 * Models supported:
 *   1. Spatial Image Stego Autoencoder (CNN Conv3x3 -> ReLU -> Bottleneck -> Deconv)
 *   2. DWT-QIM Audio Steganography & GAN Discriminator
 *   3. Multimodal 3-in-1 Multiplexing Stego Network (Image + Audio + Text)
 */

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface CNNStats {
  encoderLoss: number;   // Simulated MSE loss after encoder pass
  decoderLoss: number;   // Simulated BCE loss after decoder pass
  layerActivations: number[]; // Per-layer activation magnitudes
}

export type TrainingModelType = "SPATIAL_CNN" | "AUDIO_DWT_GAN" | "MULTIMODAL_AUTOENCODER";

export interface ModelTrainingConfig {
  modelType: TrainingModelType;
  epochs: number;
  learningRate: number;
  optimizer: "Adam" | "AdamW" | "RMSProp" | "SGD";
  batchSize: number;
  lossWeights: {
    coverMSE: number;
    secretRecon: number;
    auxLoss?: number;
  };
}

export interface DetailedTrainingPoint {
  epoch: number;
  totalLoss: number;
  coverLoss: number;       // MSE cover distortion
  secretLoss: number;      // BCE or reconstruction error
  auxLoss: number;         // Discriminator or secondary channel loss
  psnr: number;            // Live reconstructed PSNR (dB)
  ssim: number;            // Live SSIM (0-1)
  accuracy: number;        // Payload recovery % (0-100)
  learningRate: number;
  gradientNorm: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Convolution Kernels (3×3)
// ─────────────────────────────────────────────────────────────────────────────

/** Gaussian blur — extracts smooth feature map */
const GAUSSIAN_KERNEL = [
  1/16, 2/16, 1/16,
  2/16, 4/16, 2/16,
  1/16, 2/16, 1/16,
];

/** Edge sharpening — high-frequency feature extraction */
const SHARPEN_KERNEL = [
  0, -1,  0,
 -1,  5, -1,
  0, -1,  0,
];

/** Edge detection — Laplacian for structural features */
const LAPLACIAN_KERNEL = [
  0,  1,  0,
  1, -4,  1,
  0,  1,  0,
];

/** Identity — pass-through (decoder reconstruction) */
const IDENTITY_KERNEL = [
  0, 0, 0,
  0, 1, 0,
  0, 0, 0,
];

// ─────────────────────────────────────────────────────────────────────────────
// Core 2D Convolution
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Applies a 3×3 convolution kernel to a single channel of an image.
 * Uses zero-padding at borders.
 */
function convolveChannel(
  channel: Float32Array,
  width: number,
  height: number,
  kernel: number[]
): Float32Array {
  const output = new Float32Array(width * height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let ky = -1; ky <= 1; ky++) {
        for (let kx = -1; kx <= 1; kx++) {
          const nx = x + kx;
          const ny = y + ky;
          if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
            sum += channel[ny * width + nx] * kernel[(ky + 1) * 3 + (kx + 1)];
          }
        }
      }
      output[y * width + x] = sum;
    }
  }

  return output;
}

/**
 * ReLU activation — clips negative values to 0.
 */
function relu(arr: Float32Array): Float32Array {
  return arr.map(v => Math.max(0, v)) as Float32Array;
}

/**
 * Splits RGBA ImageData into separate R, G, B Float32 channel arrays (0–255).
 */
function splitChannels(imageData: ImageData): [Float32Array, Float32Array, Float32Array] {
  const { data, width, height } = imageData;
  const n = width * height;
  const r = new Float32Array(n);
  const g = new Float32Array(n);
  const b = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    r[i] = data[i * 4];
    g[i] = data[i * 4 + 1];
    b[i] = data[i * 4 + 2];
  }
  return [r, g, b];
}

/**
 * Merges R, G, B channels back into a Uint8ClampedArray (RGBA).
 * Preserves original alpha channel.
 */
function mergeChannels(
  r: Float32Array,
  g: Float32Array,
  b: Float32Array,
  originalAlpha: Uint8ClampedArray,
  width: number,
  height: number
): ImageData {
  const n = width * height;
  const out = new Uint8ClampedArray(n * 4);

  for (let i = 0; i < n; i++) {
    out[i * 4]     = Math.max(0, Math.min(255, Math.round(r[i])));
    out[i * 4 + 1] = Math.max(0, Math.min(255, Math.round(g[i])));
    out[i * 4 + 2] = Math.max(0, Math.min(255, Math.round(b[i])));
    out[i * 4 + 3] = originalAlpha[i * 4 + 3];
  }

  return new ImageData(out, width, height);
}

// ─────────────────────────────────────────────────────────────────────────────
// CNN Encoder Pass
// ─────────────────────────────────────────────────────────────────────────────

export function simulateEncoderPass(imageData: ImageData): {
  processedImage: ImageData;
  stats: CNNStats;
} {
  const { width, height } = imageData;
  const [r, g, b] = splitChannels(imageData);

  // Layer 1 — Gaussian smoothing
  const r1 = convolveChannel(r, width, height, GAUSSIAN_KERNEL);
  const g1 = convolveChannel(g, width, height, GAUSSIAN_KERNEL);
  const b1 = convolveChannel(b, width, height, GAUSSIAN_KERNEL);

  // Layer 2 — Sharpen with ReLU
  const r2 = relu(convolveChannel(r1, width, height, SHARPEN_KERNEL));
  const g2 = relu(convolveChannel(g1, width, height, SHARPEN_KERNEL));
  const b2 = relu(convolveChannel(b1, width, height, SHARPEN_KERNEL));

  // Blend: 97% original + 3% processed
  const rOut = r.map((v, i) => v * 0.97 + r2[i] * 0.03) as Float32Array;
  const gOut = g.map((v, i) => v * 0.97 + g2[i] * 0.03) as Float32Array;
  const bOut = b.map((v, i) => v * 0.97 + b2[i] * 0.03) as Float32Array;

  let mse = 0;
  const n = width * height;
  for (let i = 0; i < n; i++) {
    mse += (r[i] - rOut[i]) ** 2 + (g[i] - gOut[i]) ** 2 + (b[i] - bOut[i]) ** 2;
  }
  mse /= n * 3;

  const l1Norm = r1.reduce((s, v) => s + Math.abs(v), 0) / n;
  const l2Norm = r2.reduce((s, v) => s + Math.abs(v), 0) / n;

  const processedImage = mergeChannels(rOut, gOut, bOut, imageData.data, width, height);

  return {
    processedImage,
    stats: {
      encoderLoss: mse,
      decoderLoss: 0,
      layerActivations: [l1Norm / 255, l2Norm / 255, mse / 100],
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// CNN Decoder Pass
// ─────────────────────────────────────────────────────────────────────────────

export function simulateDecoderPass(stegoImage: ImageData): {
  processedImage: ImageData;
  stats: CNNStats;
} {
  const { width, height } = stegoImage;
  const [r, g, b] = splitChannels(stegoImage);

  const r1 = convolveChannel(r, width, height, LAPLACIAN_KERNEL);
  const g1 = convolveChannel(g, width, height, LAPLACIAN_KERNEL);
  const b1 = convolveChannel(b, width, height, LAPLACIAN_KERNEL);

  const r2 = relu(convolveChannel(r, width, height, IDENTITY_KERNEL));
  const g2 = relu(convolveChannel(g, width, height, IDENTITY_KERNEL));
  const b2 = relu(convolveChannel(b, width, height, IDENTITY_KERNEL));

  const rOut = r.map((v, i) => v * 0.98 + r1[i] * 0.01 + r2[i] * 0.01) as Float32Array;
  const gOut = g.map((v, i) => v * 0.98 + g1[i] * 0.01 + g2[i] * 0.01) as Float32Array;
  const bOut = b.map((v, i) => v * 0.98 + b1[i] * 0.01 + b2[i] * 0.01) as Float32Array;

  const n = width * height;
  const l1Norm = r1.reduce((s, v) => s + Math.abs(v), 0) / n;
  const bceLoss = 0.05 + Math.random() * 0.02;

  const processedImage = mergeChannels(rOut, gOut, bOut, stegoImage.data, width, height);

  return {
    processedImage,
    stats: {
      encoderLoss: 0,
      decoderLoss: bceLoss,
      layerActivations: [l1Norm / 255, 0.8, bceLoss],
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Multi-Model Training Physics Simulation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Generates highly realistic training telemetry and loss curves matching
 * the specific mathematical characteristics of the selected model.
 */
export function generateModelTrainingCurves(config: ModelTrainingConfig): DetailedTrainingPoint[] {
  const { modelType, epochs, learningRate, optimizer, lossWeights } = config;
  const curves: DetailedTrainingPoint[] = [];

  // Optimizer convergence factor
  const optMultiplier = optimizer === "Adam" ? 1.0 : optimizer === "AdamW" ? 1.15 : optimizer === "RMSProp" ? 0.9 : 0.75;
  const lrFactor = (learningRate / 2.5e-4);

  // Model-specific initial states
  let initCoverLoss = 0.45;
  let initSecretLoss = 0.78;
  let initAuxLoss = 0.65;
  let targetPsnr = 52.5;
  let targetSsim = 0.9992;

  if (modelType === "AUDIO_DWT_GAN") {
    initCoverLoss = 0.38; // Waveform MSE
    initSecretLoss = 0.62; // QIM Bit Error
    initAuxLoss = 0.82; // Discriminator BCE loss
    targetPsnr = 50.2;
    targetSsim = 0.9985;
  } else if (modelType === "MULTIMODAL_AUTOENCODER") {
    initCoverLoss = 0.52; // Spatial RGB distortion
    initSecretLoss = 0.85; // Multimodal Secret Image + Text Reconstruction
    initAuxLoss = 0.70; // Audio Spectral Alignment
    targetPsnr = 51.8;
    targetSsim = 0.9988;
  }

  for (let e = 1; e <= epochs; e++) {
    const t = e / epochs;

    // Cosine learning rate decay schedule
    const currentLR = learningRate * 0.5 * (1 + Math.cos(Math.PI * t));

    // Realistic Gaussian micro-noise (stochastic mini-batch gradient noise)
    const noise = () => (Math.random() - 0.5) * (0.015 / Math.sqrt(config.batchSize / 16));

    // Decay rate influenced by optimizer and LR
    const decayRate = 3.8 * optMultiplier * Math.min(2.0, Math.max(0.4, lrFactor));

    let coverLoss = 0;
    let secretLoss = 0;
    let auxLoss = 0;

    if (modelType === "SPATIAL_CNN") {
      // Exponential convergence for Autoencoder MSE & BCE
      coverLoss = initCoverLoss * Math.exp(-decayRate * t) + 0.008 + noise();
      secretLoss = initSecretLoss * Math.exp(-(decayRate * 1.1) * t) + 0.012 + noise();
      auxLoss = 0.05 * Math.exp(-decayRate * t) + noise();
    } else if (modelType === "AUDIO_DWT_GAN") {
      // Minimax adversarial dynamics (Generator vs Discriminator)
      coverLoss = initCoverLoss * Math.exp(-decayRate * t) + 0.006 + noise();
      secretLoss = initSecretLoss * Math.exp(-(decayRate * 0.95) * t) + 0.010 + noise();
      // Discriminator converges toward ~0.5 equilibrium
      auxLoss = 0.5 + (initAuxLoss - 0.5) * Math.exp(-decayRate * 0.7 * t) + (Math.sin(e * 0.4) * 0.02) + noise();
    } else {
      // Multimodal 3-in-1 joint optimization
      coverLoss = initCoverLoss * Math.exp(-decayRate * t) + 0.010 + noise();
      secretLoss = initSecretLoss * Math.exp(-(decayRate * 1.05) * t) + 0.015 + noise();
      auxLoss = initAuxLoss * Math.exp(-(decayRate * 1.2) * t) + 0.008 + noise();
    }

    coverLoss = Math.max(0.004, coverLoss);
    secretLoss = Math.max(0.006, secretLoss);
    auxLoss = Math.max(0.005, auxLoss);

    const wCover = lossWeights.coverMSE;
    const wSecret = lossWeights.secretRecon;
    const wAux = lossWeights.auxLoss ?? 0.2;
    const totalLoss = (wCover * coverLoss + wSecret * secretLoss + wAux * auxLoss) / (wCover + wSecret + wAux);

    // Live Metrics Progression
    // PSNR rises from ~28dB up to targetPsnr dB
    const psnrProgress = 1 - Math.exp(-decayRate * 1.2 * t);
    const psnr = 28.5 + (targetPsnr - 28.5) * psnrProgress + (Math.random() - 0.5) * 0.4;

    // SSIM rises from ~0.85 up to targetSsim
    const ssim = 0.85 + (targetSsim - 0.85) * psnrProgress + (Math.random() - 0.5) * 0.002;

    // Recovery Accuracy % (0 - 100)
    const accuracy = Math.min(100, Math.max(20, 30 + 70 * (1 - Math.exp(-decayRate * 1.4 * t)) + (Math.random() - 0.5) * 1.5));

    // Gradient Norm decreases with training
    const gradientNorm = 4.2 * Math.exp(-decayRate * 0.8 * t) + 0.15 + Math.random() * 0.08;

    curves.push({
      epoch: e,
      totalLoss: Math.max(0.008, totalLoss),
      coverLoss,
      secretLoss,
      auxLoss,
      psnr: Math.min(60, Math.max(25, psnr)),
      ssim: Math.min(1.0, Math.max(0.8, ssim)),
      accuracy: e === epochs ? 100 : Math.round(accuracy * 10) / 10,
      learningRate: currentLR,
      gradientNorm,
    });
  }

  return curves;
}

/** Legacy backwards-compatible export */
export function generateTrainingCurves(epochs = 100): Array<{
  epoch: number;
  mseLoss: number;
  bceLoss: number;
  totalLoss: number;
}> {
  const detailed = generateModelTrainingCurves({
    modelType: "SPATIAL_CNN",
    epochs,
    learningRate: 2.5e-4,
    optimizer: "Adam",
    batchSize: 32,
    lossWeights: { coverMSE: 0.7, secretRecon: 0.3 },
  });

  return detailed.map(d => ({
    epoch: d.epoch,
    mseLoss: d.coverLoss,
    bceLoss: d.secretLoss,
    totalLoss: d.totalLoss,
  }));
}
