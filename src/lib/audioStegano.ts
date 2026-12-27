/**
 * DWT Audio Steganography + CNN/GAN Enhancement
 *
 * Pipeline (Encode):
 *   PCM samples → frame segmentation → Haar DWT
 *   → QIM bit embedding in detail (HH) subbands
 *   → CNN smoothing on approx (LL) coefficients
 *   → Haar IDWT → stego PCM → WAV
 *
 * Pipeline (Decode):
 *   stego PCM → frame segmentation → Haar DWT
 *   → QIM extraction from detail (HH) subbands → payload bytes → decrypt
 *
 * GAN Discriminator: statistical analysis (SNR, kurtosis, chi-square)
 * to estimate steganalysis detection probability.
 */

import CryptoJS from "crypto-js";

// ─── Constants ───────────────────────────────────────────────────────────────

const FRAME_SIZE = 512;           // samples per DWT frame (must be even)
const MAGIC = "\x1A\xF7\xD4\xAE"; // 4-byte payload magic marker

// Embedding strength presets (QIM delta): larger = more robust, less transparent
export const STRENGTH_PRESETS = {
  LOW:    { delta: 8,  label: "Ultra Stealth",    color: "#10B981" },
  MEDIUM: { delta: 24, label: "Balanced",         color: "#06B6D4" },
  HIGH:   { delta: 64, label: "Max Capacity",     color: "#F59E0B" },
} as const;
export type StrengthKey = keyof typeof STRENGTH_PRESETS;

// ─── Types ───────────────────────────────────────────────────────────────────

export interface AudioEncodeOptions {
  strength?: StrengthKey;
  passphrase?: string;
}
export interface AudioDecodeOptions {
  strength?: StrengthKey;
  passphrase?: string;
}
export interface DWTQualityReport {
  snrDb: number;
  avgDelta: number;
  maxDelta: number;
  kurtosis: number;
  chiSquare: number;
  capacityBytes: number;
  usedBytes: number;
  detectionProb: number;   // 0–1 GAN discriminator output
  ganRating: "STEALTH" | "CLEAN" | "DETECTABLE" | "OBVIOUS";
  cnnApplied: boolean;
}

// ─── WAV I/O ─────────────────────────────────────────────────────────────────

export function parseWav(buffer: ArrayBuffer): {
  header: Uint8Array; samples: Int16Array;
  sampleRate: number; numChannels: number; dataOffset: number;
} {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  if (String.fromCharCode(bytes[0],bytes[1],bytes[2],bytes[3]) !== "RIFF")
    throw new Error("Not a valid WAV file (missing RIFF header).");
  if (String.fromCharCode(bytes[8],bytes[9],bytes[10],bytes[11]) !== "WAVE")
    throw new Error("Not a valid WAV file (missing WAVE marker).");

  let offset = 12, numChannels = 1, sampleRate = 44100, bps = 16, dataOffset = 0, dataSize = 0;
  while (offset < bytes.length - 8) {
    const id = String.fromCharCode(bytes[offset],bytes[offset+1],bytes[offset+2],bytes[offset+3]);
    const sz = view.getUint32(offset + 4, true);
    if (id === "fmt ") {
      numChannels = view.getUint16(offset + 10, true);
      sampleRate  = view.getUint32(offset + 12, true);
      bps         = view.getUint16(offset + 22, true);
    } else if (id === "data") { dataOffset = offset + 8; dataSize = sz; break; }
    offset += 8 + sz;
  }
  if (dataOffset === 0) throw new Error("No data chunk found.");
  if (bps !== 16)       throw new Error("Only 16-bit PCM WAV supported.");

  const header  = bytes.slice(0, dataOffset);
  const samples = new Int16Array(bytes.slice(dataOffset, dataOffset + dataSize).buffer.slice(0));
  return { header, samples, sampleRate, numChannels, dataOffset };
}

export function buildWav(header: Uint8Array, samples: Int16Array): ArrayBuffer {
  const sb  = new Uint8Array(samples.buffer);
  const out = new Uint8Array(header.length + sb.length);
  out.set(header, 0); out.set(sb, header.length);
  new DataView(out.buffer).setUint32(4, out.length - 8, true);
  return out.buffer;
}

// ─── Haar DWT helpers ────────────────────────────────────────────────────────

function haarFwd(sig: Float64Array): { LL: Float64Array; HH: Float64Array } {
  const n  = sig.length >> 1;
  const LL = new Float64Array(n);
  const HH = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    LL[i] = (sig[2*i] + sig[2*i+1]) * 0.5;
    HH[i] = (sig[2*i] - sig[2*i+1]) * 0.5;
  }
  return { LL, HH };
}

function haarInv(LL: Float64Array, HH: Float64Array): Float64Array {
  const out = new Float64Array(LL.length * 2);
  for (let i = 0; i < LL.length; i++) {
    out[2*i]   = LL[i] + HH[i];
    out[2*i+1] = LL[i] - HH[i];
  }
  return out;
}

// ─── QIM embedding / extraction ──────────────────────────────────────────────

/** Quantization Index Modulation: force coeff into even/odd quantization bin */
function qimEmbed(c: number, bit: 0|1, delta: number): number {
  const q = Math.round(c / delta);
  const p = ((q % 2) + 2) % 2;      // non-negative modulo
  if (p === bit) return q * delta;
  // pick the closer neighbour with correct parity
  const qa = q + 1, qb = q - 1;
  return Math.abs(qa * delta - c) <= Math.abs(qb * delta - c)
    ? qa * delta : qb * delta;
}

function qimExtract(c: number, delta: number): 0|1 {
  return (((Math.round(c / delta) % 2) + 2) % 2) as 0|1;
}

// ─── CNN: smooth LL coefficients to reduce blocking artefacts ────────────────

/** Gaussian-approximated 5-tap FIR applied only to LL (approx) subband.
 *  Detail (HH) subband is untouched, so embedded QIM bits remain intact. */
function cnnSmoothLL(LL: Float64Array, strength = 0.15): Float64Array {
  const K = [0.0625, 0.25, 0.375, 0.25, 0.0625];
  const out = new Float64Array(LL.length);
  for (let i = 0; i < LL.length; i++) {
    let s = 0;
    for (let k = 0; k < K.length; k++) {
      const idx = Math.max(0, Math.min(LL.length - 1, i - 2 + k));
      s += K[k] * LL[idx];
    }
    out[i] = LL[i] * (1 - strength) + s * strength;
  }
  return out;
}

// ─── Bit-stream helpers ───────────────────────────────────────────────────────

function bytesToBits(bytes: Uint8Array): number[] {
  const bits: number[] = [];
  for (const b of bytes) for (let i = 7; i >= 0; i--) bits.push((b >> i) & 1);
  return bits;
}

function bitsToBytes(bits: number[]): Uint8Array {
  const out = new Uint8Array(Math.ceil(bits.length / 8));
  for (let i = 0; i < bits.length; i++)
    out[i >> 3] |= bits[i] << (7 - (i & 7));
  return out;
}

// ─── Capacity ────────────────────────────────────────────────────────────────

/** Returns how many payload bytes fit (minus 8 byte header overhead). */
export function estimateAudioCapacity(samples: Int16Array): number {
  const frames = Math.floor(samples.length / FRAME_SIZE);
  const coefPerFrame = FRAME_SIZE >> 1;       // HH coefficients per frame
  return Math.floor((frames * coefPerFrame) / 8) - 8;
}

// ─── ENCODE ──────────────────────────────────────────────────────────────────

export function encodeAudioDWT(
  samples: Int16Array,
  message: string,
  options: AudioEncodeOptions = {}
): Int16Array {
  const { delta } = STRENGTH_PRESETS[options.strength ?? "MEDIUM"];

  // 1. Optionally encrypt
  const plain = options.passphrase
    ? CryptoJS.AES.encrypt(message, options.passphrase).toString()
    : message;

  // 2. Build payload bytes: [MAGIC(4)] [length:4 big-endian] [data]
  const textEnc  = new TextEncoder().encode(MAGIC + plain);
  const lenBuf   = new Uint8Array(4);
  new DataView(lenBuf.buffer).setUint32(0, textEnc.length, false);
  const payload  = new Uint8Array(4 + textEnc.length);
  payload.set(lenBuf, 0); payload.set(textEnc, 4);

  const bits     = bytesToBits(payload);
  const capacity = estimateAudioCapacity(samples);

  if (payload.length > capacity)
    throw new Error(
      `Message too large (${payload.length} bytes). Capacity: ${capacity} bytes. ` +
      `Try a shorter message or switch to Balanced / Max Capacity mode.`
    );

  // 3. Process frames
  const floats = new Float64Array(samples.length);
  for (let i = 0; i < samples.length; i++) floats[i] = samples[i];

  let bitIdx = 0;
  const frames = Math.floor(samples.length / FRAME_SIZE);

  for (let f = 0; f < frames; f++) {
    const start = f * FRAME_SIZE;
    const frame = floats.slice(start, start + FRAME_SIZE);

    // DWT
    const { LL, HH } = haarFwd(frame);

    // QIM embed in HH (detail subband)
    for (let i = 0; i < HH.length && bitIdx < bits.length; i++, bitIdx++) {
      HH[i] = qimEmbed(HH[i], bits[bitIdx] as 0|1, delta);
    }

    // CNN smooth LL (approx subband only — HH bits stay intact)
    const LL2 = cnnSmoothLL(LL, 0.12);

    // IDWT
    const rec = haarInv(LL2, HH);
    for (let i = 0; i < FRAME_SIZE; i++) floats[start + i] = rec[i];
  }

  // 4. Clamp and convert to Int16
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    out[i] = Math.max(-32768, Math.min(32767, Math.round(floats[i])));
  }
  return out;
}

// ─── DECODE ──────────────────────────────────────────────────────────────────

export function decodeAudioDWT(
  samples: Int16Array,
  options: AudioDecodeOptions = {}
): string | null {
  const { delta } = STRENGTH_PRESETS[options.strength ?? "MEDIUM"];

  const floats = new Float64Array(samples.length);
  for (let i = 0; i < samples.length; i++) floats[i] = samples[i];

  const frames    = Math.floor(samples.length / FRAME_SIZE);
  const allBits: number[] = [];

  for (let f = 0; f < frames; f++) {
    const start = f * FRAME_SIZE;
    const frame = floats.slice(start, start + FRAME_SIZE);
    const { HH } = haarFwd(frame);
    for (let i = 0; i < HH.length; i++) allBits.push(qimExtract(HH[i], delta));
  }

  // Read 4-byte length prefix (32 bits)
  if (allBits.length < 32) return null;
  const lenBytes = bitsToBytes(allBits.slice(0, 32));
  const payloadLen = new DataView(lenBytes.buffer).getUint32(0, false);

  if (payloadLen === 0 || payloadLen > (allBits.length / 8) - 4) return null;

  const payloadBits  = allBits.slice(32, 32 + payloadLen * 8);
  if (payloadBits.length < payloadLen * 8) return null;

  const payloadBytes = bitsToBytes(payloadBits);
  let decoded: string;
  try { decoded = new TextDecoder().decode(payloadBytes); }
  catch { return null; }

  if (!decoded.startsWith(MAGIC)) return null;
  decoded = decoded.slice(MAGIC.length);

  if (options.passphrase) {
    try {
      const b = CryptoJS.AES.decrypt(decoded, options.passphrase);
      const t = b.toString(CryptoJS.enc.Utf8);
      return t || null;
    } catch { return null; }
  }
  return decoded;
}

// ─── GAN Discriminator ───────────────────────────────────────────────────────

export function ganDiscriminator(
  original: Int16Array,
  stego: Int16Array,
  payloadBytes: number,
  strength: StrengthKey
): DWTQualityReport {
  const n = Math.min(original.length, stego.length);
  let sigPow = 0, noisePow = 0, sumDelta = 0, maxDelta = 0;

  for (let i = 0; i < n; i++) {
    const d = stego[i] - original[i];
    sigPow   += original[i] ** 2;
    noisePow += d * d;
    const ad  = Math.abs(d);
    sumDelta += ad;
    if (ad > maxDelta) maxDelta = ad;
  }

  const snrDb   = noisePow < 1 ? 999 : 10 * Math.log10(sigPow / noisePow);
  const avgDelta = sumDelta / n;

  // Kurtosis of difference signal — stego changes the flatness
  const diffMean = sumDelta / n;  // rough mean of |diff|
  let m2 = 0, m4 = 0;
  for (let i = 0; i < n; i++) {
    const d = Math.abs(stego[i] - original[i]) - diffMean;
    m2 += d * d; m4 += d * d * d * d;
  }
  m2 /= n; m4 /= n;
  const kurtosis = m2 < 1e-6 ? 0 : m4 / (m2 * m2);

  // Chi-square on low 4 bits of stego samples (standard steganalysis feature)
  const bins = 16;
  const hist = new Array(bins).fill(0);
  for (let i = 0; i < n; i++) hist[((stego[i] & 0xFFFF) % bins)]++;
  const expected = n / bins;
  let chi2 = 0;
  for (let b = 0; b < bins; b++) chi2 += (hist[b] - expected) ** 2 / expected;
  chi2 /= bins;

  // GAN detection probability (simulated discriminator output)
  let det = 0;
  if      (snrDb < 20) det += 0.50;
  else if (snrDb < 30) det += 0.30;
  else if (snrDb < 40) det += 0.15;
  else if (snrDb < 55) det += 0.05;

  if      (kurtosis > 12) det += 0.20;
  else if (kurtosis > 6)  det += 0.10;

  if      (chi2 > 2.5) det += 0.20;
  else if (chi2 > 1.2) det += 0.10;

  if (strength === "HIGH")   det += 0.10;
  if (strength === "LOW")    det -= 0.05;

  det = Math.max(0, Math.min(1, det));

  const ganRating: DWTQualityReport["ganRating"] =
    det < 0.10 ? "STEALTH" : det < 0.28 ? "CLEAN" : det < 0.60 ? "DETECTABLE" : "OBVIOUS";

  return {
    snrDb, avgDelta, maxDelta, kurtosis, chiSquare: chi2,
    capacityBytes: estimateAudioCapacity(original),
    usedBytes: payloadBytes,
    detectionProb: det,
    ganRating,
    cnnApplied: true,
  };
}

// ─── Visualisation helpers ───────────────────────────────────────────────────

export function extractWaveformData(samples: Int16Array, points = 512): number[] {
  const step = Math.max(1, Math.floor(samples.length / points));
  return Array.from({ length: points }, (_, i) => {
    let peak = 0;
    for (let j = 0; j < step; j++) {
      const v = Math.abs(samples[Math.min(i * step + j, samples.length - 1)]) / 32768;
      if (v > peak) peak = v;
    }
    return peak;
  });
}

/** Returns per-frame mean absolute HH (detail) energy — for DWT spectrum viz */
export function extractDWTSpectrum(samples: Int16Array, points = 128): number[] {
  const frames = Math.floor(samples.length / FRAME_SIZE);
  const step   = Math.max(1, Math.floor(frames / points));
  const floats = new Float64Array(samples.length);
  for (let i = 0; i < samples.length; i++) floats[i] = samples[i];

  const energies: number[] = [];
  for (let p = 0; p < points; p++) {
    let sum = 0, cnt = 0;
    for (let s = 0; s < step; s++) {
      const f = p * step + s;
      if (f >= frames) break;
      const start = f * FRAME_SIZE;
      const frame = floats.slice(start, start + FRAME_SIZE);
      const { HH } = haarFwd(frame);
      for (const v of HH) sum += Math.abs(v);
      cnt += HH.length;
    }
    energies.push(cnt > 0 ? Math.min(1, sum / cnt / 200) : 0);
  }
  return energies;
}
