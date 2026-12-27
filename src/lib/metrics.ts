/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Image Quality Metrics Module
 * Provides real implementations of PSNR, MSE, and SSIM for
 * comparing cover images vs stego images.
 */

// ─────────────────────────────────────────────────────────────────────────────
// MSE — Mean Squared Error
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Calculates MSE between two ImageData objects (RGB channels only).
 * Lower is better (0 = identical).
 */
export function calculateMSE(original: ImageData, stego: ImageData): number {
  let sum = 0;
  let count = 0;
  const n = Math.min(original.data.length, stego.data.length);

  for (let i = 0; i < n; i++) {
    // Skip alpha channel (every 4th byte)
    if ((i + 1) % 4 === 0) continue;
    const diff = original.data[i] - stego.data[i];
    sum += diff * diff;
    count++;
  }

  return count === 0 ? 0 : sum / count;
}

// ─────────────────────────────────────────────────────────────────────────────
// PSNR — Peak Signal-to-Noise Ratio
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Calculates PSNR from MSE.
 * Higher is better (> 40dB is typically imperceptible to human eye).
 * Returns Infinity if images are identical.
 */
export function calculatePSNR(original: ImageData, stego: ImageData): number {
  const mse = calculateMSE(original, stego);
  if (mse === 0) return Infinity;
  return 20 * Math.log10(255 / Math.sqrt(mse));
}

// ─────────────────────────────────────────────────────────────────────────────
// SSIM — Structural Similarity Index
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Converts RGBA ImageData to grayscale luminance array.
 */
function toGrayscale(imageData: ImageData): Float32Array {
  const { data, width, height } = imageData;
  const gray = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    // ITU-R BT.601 luminance coefficients
    gray[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }
  return gray;
}

/**
 * Computes local mean for a window of pixels.
 */
function localMean(
  arr: Float32Array,
  width: number,
  x: number,
  y: number,
  windowSize: number
): number {
  let sum = 0;
  let count = 0;
  const half = Math.floor(windowSize / 2);
  const h = arr.length / width;

  for (let dy = -half; dy <= half; dy++) {
    for (let dx = -half; dx <= half; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && nx < width && ny >= 0 && ny < h) {
        sum += arr[ny * width + nx];
        count++;
      }
    }
  }
  return count === 0 ? 0 : sum / count;
}

/**
 * Simplified SSIM implementation using an 8×8 sliding window.
 * SSIM ∈ [-1, 1], where 1.0 = identical images.
 *
 * Based on: Wang et al. (2004) "Image quality assessment: From error visibility
 * to structural similarity."
 */
export function calculateSSIM(original: ImageData, stego: ImageData): number {
  const { width, height } = original;
  if (stego.width !== width || stego.height !== height) return 0;

  const gray1 = toGrayscale(original);
  const gray2 = toGrayscale(stego);

  // SSIM constants (default K1=0.01, K2=0.03, L=255)
  const L = 255;
  const K1 = 0.01;
  const K2 = 0.03;
  const C1 = (K1 * L) ** 2; // 6.5025
  const C2 = (K2 * L) ** 2; // 58.5225

  const windowSize = 8;
  const step = 4; // Sample every 4 pixels for performance

  let ssimSum = 0;
  let count = 0;

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      // Local means
      const mu1 = localMean(gray1, width, x, y, windowSize);
      const mu2 = localMean(gray2, width, x, y, windowSize);

      // Local variances and covariance
      let sigma1sq = 0;
      let sigma2sq = 0;
      let sigma12 = 0;
      let pixCount = 0;

      const half = Math.floor(windowSize / 2);
      for (let dy = -half; dy <= half; dy++) {
        for (let dx = -half; dx <= half; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
            const p1 = gray1[ny * width + nx] - mu1;
            const p2 = gray2[ny * width + nx] - mu2;
            sigma1sq += p1 * p1;
            sigma2sq += p2 * p2;
            sigma12 += p1 * p2;
            pixCount++;
          }
        }
      }

      if (pixCount > 1) {
        sigma1sq /= pixCount - 1;
        sigma2sq /= pixCount - 1;
        sigma12 /= pixCount - 1;
      }

      // SSIM formula
      const numerator = (2 * mu1 * mu2 + C1) * (2 * sigma12 + C2);
      const denominator = (mu1 ** 2 + mu2 ** 2 + C1) * (sigma1sq + sigma2sq + C2);

      ssimSum += numerator / denominator;
      count++;
    }
  }

  return count === 0 ? 1 : ssimSum / count;
}

// ─────────────────────────────────────────────────────────────────────────────
// Pixel Difference Heatmap
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Generates a heatmap ImageData amplifying pixel differences.
 * Useful for visualizing where steganographic changes occurred.
 * @param amplify - Multiplier for difference visibility (default 10×)
 */
export function generateDiffHeatmap(
  original: ImageData,
  stego: ImageData,
  amplify = 10
): ImageData {
  const { width, height } = original;
  const diff = new Uint8ClampedArray(width * height * 4);

  for (let i = 0; i < original.data.length; i += 4) {
    const dr = Math.abs(original.data[i] - stego.data[i]) * amplify;
    const dg = Math.abs(original.data[i + 1] - stego.data[i + 1]) * amplify;
    const db = Math.abs(original.data[i + 2] - stego.data[i + 2]) * amplify;
    const magnitude = Math.min(255, (dr + dg + db) / 3);

    // Map to a heat color: low=blue, mid=green, high=red
    if (magnitude < 85) {
      diff[i] = 0;
      diff[i + 1] = Math.round(magnitude * 3);
      diff[i + 2] = 255 - Math.round(magnitude * 3);
    } else if (magnitude < 170) {
      const t = (magnitude - 85) / 85;
      diff[i] = Math.round(t * 255);
      diff[i + 1] = 255;
      diff[i + 2] = 0;
    } else {
      const t = (magnitude - 170) / 85;
      diff[i] = 255;
      diff[i + 1] = Math.round((1 - t) * 255);
      diff[i + 2] = 0;
    }
    diff[i + 3] = 255;
  }

  return new ImageData(diff, width, height);
}

// ─────────────────────────────────────────────────────────────────────────────
// Capacity Estimator
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns the maximum number of characters that can be hidden in an image
 * given a bit depth per channel.
 */
export function estimateCapacity(imageData: ImageData, bitsPerChannel: number): number {
  const pixels = (imageData.data.length / 4);
  const totalBits = pixels * 3 * bitsPerChannel; // R, G, B channels
  const payloadBits = totalBits - 32; // 32-bit length header
  return Math.floor(payloadBits / 8); // bytes → chars (ASCII)
}
