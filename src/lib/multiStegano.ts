/**
 * Multimodal Steganography Library
 *
 * Embeds THREE payloads simultaneously into a single cover image:
 *   1. Text message  (AES-256 encrypted, optional)
 *   2. Audio file    (WAV/MP3, with MIME type header)
 *   3. Secret image  (raw RGBA thumbnail, auto-resized)
 *
 * Packet format (big-endian):
 *   [MAGIC: 10 bytes  "MULTISTG\xFA\xC8"]
 *   [version: 1 byte  = 0x01]
 *   [flags: 1 byte    bit0=has_text, bit1=has_audio, bit2=has_image]
 *   ── per-section blocks (only if flag set) ──
 *   TEXT block:  [length: 4 bytes][utf8 text bytes]
 *   AUDIO block: [length: 4 bytes][mime_len: 1 byte][mime bytes][audio bytes]
 *   IMAGE block: [width: 2 bytes][height: 2 bytes][RGBA bytes: w*h*4]
 *
 * LSB embedding: 2 bits per R/G/B channel (configurable 1-4).
 */

import CryptoJS from "crypto-js";

// ── Constants ────────────────────────────────────────────────────────────────

const MAGIC = new Uint8Array([
  0x4d, 0x55, 0x4c, 0x54, 0x49, 0x53, 0x54, 0x47, 0xfa, 0xc8,
]); // "MULTISTG\xFA\xC8"
const VERSION = 0x01;
const FLAG_TEXT  = 0b001;
const FLAG_AUDIO = 0b010;
const FLAG_IMAGE = 0b100;

// ── Types ────────────────────────────────────────────────────────────────────

export interface MultiPayload {
  text?:  string;       // plain text (will be encrypted if passphrase given)
  audio?: { buffer: ArrayBuffer; mimeType: string };
  image?: ImageData;    // secret image (auto-resized to fit capacity)
}

export type BitDepthConfig = "4-bit" | "8-bit" | "12-bit" | "16-bit";

export const BIT_DEPTH_SPECS: Record<BitDepthConfig, {
  bpp: number;
  alloc: number[];
  label: string;
  description: string;
}> = {
  "4-bit":  { bpp: 4,  alloc: [1, 2, 1], label: "4-bit LSB (Ultra Stealth)", description: "High imperceptibility (PSNR > 52dB), ideal for confidential metadata" },
  "8-bit":  { bpp: 8,  alloc: [3, 3, 2], label: "8-bit LSB (Balanced)",      description: "1 byte/pixel, balanced capacity and perceptual quality" },
  "12-bit": { bpp: 12, alloc: [4, 4, 4], label: "12-bit LSB (High Capacity)", description: "1.5 bytes/pixel, supports large multimodal audio and image payloads" },
  "16-bit": { bpp: 16, alloc: [5, 6, 5], label: "16-bit LSB (Extreme Density)", description: "2 bytes/pixel, maximum throughput with high-frequency noise" },
};

export interface MultiEncodeOptions {
  bitsPerChannel?: number;  // 1–4, default 2 (legacy)
  bitDepth?:       BitDepthConfig;
  passphrase?:     string;
}

export interface MultiDecodeOptions {
  bitsPerChannel?: number;
  bitDepth?:       BitDepthConfig;
  passphrase?:     string;
}

export interface MultiMetrics {
  mse:          number;
  psnr:         number;
  ssim:         number;
  capacityBytes: number;
  usedBytes:    number;
  coverSizeKB:  number;
  stegoSizeKB:  number; // estimated PNG (lossless ≈ cover size)
  textBytes:    number;
  audioBytes:   number;
  imageBytes:   number;
}

export interface MultiEncodeResult {
  stegoImage: ImageData;
  metrics:    MultiMetrics;
  scaledSecretImage?: ImageData; // the resized secret image that was embedded
}

// ── Bit I/O helpers ──────────────────────────────────────────────────────────

export function getBitAllocation(options: { bitDepth?: BitDepthConfig; bitsPerChannel?: number }): number[] {
  if (options.bitDepth && BIT_DEPTH_SPECS[options.bitDepth]) {
    return BIT_DEPTH_SPECS[options.bitDepth].alloc;
  }
  const bpc = options.bitsPerChannel ?? 2;
  return [bpc, bpc, bpc];
}

export function capacityBytes(imgData: ImageData, allocOrBpc: number[] | number): number {
  if (typeof allocOrBpc === "number") {
    return Math.floor((imgData.data.length / 4) * 3 * allocOrBpc / 8);
  }
  const bpp = allocOrBpc.reduce((a, b) => a + b, 0);
  return Math.floor((imgData.data.length / 4) * bpp / 8);
}

function embedBytes(
  pixels: Uint8ClampedArray,
  payload: Uint8Array,
  alloc: number[]
): boolean {
  const totalBits = payload.length * 8;
  const bpp = alloc.reduce((a, b) => a + b, 0);
  const cap = Math.floor(pixels.length / 4) * bpp;
  if (totalBits > cap) return false;

  let bitIdx = 0;
  for (let i = 0; i < pixels.length && bitIdx < totalBits; i += 4) {
    for (let c = 0; c < 3 && bitIdx < totalBits; c++) {
      const k = alloc[c];
      const mask = (~((1 << k) - 1)) & 0xff;
      let chunk = 0;
      for (let b = 0; b < k; b++) {
        if (bitIdx < totalBits) {
          const byte = Math.floor(bitIdx / 8);
          const bit  = 7 - (bitIdx % 8);
          if ((payload[byte] >> bit) & 1) chunk |= 1 << (k - 1 - b);
          bitIdx++;
        }
      }
      pixels[i + c] = (pixels[i + c] & mask) | chunk;
    }
  }
  return true;
}

function extractBytes(
  pixels: Uint8ClampedArray,
  numBytes: number,
  alloc: number[]
): Uint8Array {
  const result = new Uint8Array(numBytes);
  const totalBits = numBytes * 8;
  const bits: number[] = [];

  for (let i = 0; i < pixels.length && bits.length < totalBits; i += 4) {
    for (let c = 0; c < 3 && bits.length < totalBits; c++) {
      const k = alloc[c];
      const v = pixels[i + c];
      for (let b = k - 1; b >= 0; b--) {
        bits.push((v >> b) & 1);
      }
    }
  }

  for (let i = 0; i < numBytes; i++) {
    let byte = 0;
    for (let b = 0; b < 8; b++) {
      byte = (byte << 1) | (bits[i * 8 + b] ?? 0);
    }
    result[i] = byte;
  }
  return result;
}

// ── Image resize helper ───────────────────────────────────────────────────────

export async function resizeImageToFit(
  imgData: ImageData,
  maxBytes: number
): Promise<ImageData> {
  // RGBA: w*h*4 bytes
  let w = imgData.width, h = imgData.height;
  while (w * h * 4 > maxBytes && w > 4 && h > 4) {
    w = Math.floor(w * 0.8);
    h = Math.floor(h * 0.8);
  }
  w = Math.min(w, 128);
  h = Math.min(h, 128);

  const src = document.createElement("canvas");
  src.width = imgData.width; src.height = imgData.height;
  src.getContext("2d")!.putImageData(imgData, 0, 0);

  const dst = document.createElement("canvas");
  dst.width = w; dst.height = h;
  const ctx = dst.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

// ── Packet builder ────────────────────────────────────────────────────────────

function buildPacket(payload: MultiPayload, passphrase?: string): Uint8Array {
  const enc = new TextEncoder();

  // Determine what we have
  const hasText  = !!payload.text;
  const hasAudio = !!(payload.audio?.buffer);
  const hasImage = !!payload.image;

  // --- TEXT block ---
  let textBytes = new Uint8Array(0);
  if (hasText) {
    const plain = payload.text!;
    const encrypted = passphrase
      ? CryptoJS.AES.encrypt(plain, passphrase).toString()
      : plain;
    textBytes = enc.encode(encrypted);
  }

  // --- AUDIO block ---
  let audioPayload = new Uint8Array(0);
  if (hasAudio) {
    const mimeEnc  = enc.encode(payload.audio!.mimeType);
    const audioArr = new Uint8Array(payload.audio!.buffer);
    // [mime_len(1)][mime][audio]
    audioPayload = new Uint8Array(1 + mimeEnc.length + audioArr.length);
    audioPayload[0] = mimeEnc.length;
    audioPayload.set(mimeEnc, 1);
    audioPayload.set(audioArr, 1 + mimeEnc.length);
  }

  // --- IMAGE block ---
  let imageBlock = new Uint8Array(0);
  if (hasImage) {
    const img = payload.image!;
    // [width(2)][height(2)][rgba bytes]
    imageBlock = new Uint8Array(4 + img.data.length);
    const dv = new DataView(imageBlock.buffer);
    dv.setUint16(0, img.width,  false);
    dv.setUint16(2, img.height, false);
    imageBlock.set(new Uint8Array(img.data.buffer), 4);
  }

  // Build flags byte
  const flags =
    (hasText  ? FLAG_TEXT  : 0) |
    (hasAudio ? FLAG_AUDIO : 0) |
    (hasImage ? FLAG_IMAGE : 0);

  // Header = MAGIC(10) + version(1) + flags(1) = 12 bytes
  // TEXT section  = length(4) + data
  // AUDIO section = length(4) + data
  // IMAGE section = data (fixed by dimensions)
  const textSection  = hasText  ? 4 + textBytes.length  : 0;
  const audioSection = hasAudio ? 4 + audioPayload.length : 0;
  const imageSection = hasImage ? imageBlock.length : 0;

  const totalLen = 12 + textSection + audioSection + imageSection;
  const packet = new Uint8Array(totalLen);
  const dv = new DataView(packet.buffer);

  let off = 0;
  packet.set(MAGIC, off);        off += 10;
  packet[off++] = VERSION;
  packet[off++] = flags;

  if (hasText) {
    dv.setUint32(off, textBytes.length, false); off += 4;
    packet.set(textBytes, off);                 off += textBytes.length;
  }
  if (hasAudio) {
    dv.setUint32(off, audioPayload.length, false); off += 4;
    packet.set(audioPayload, off);                 off += audioPayload.length;
  }
  if (hasImage) {
    packet.set(imageBlock, off);
  }

  return packet;
}

// ── ENCODE ───────────────────────────────────────────────────────────────────

export async function multiEncode(
  cover: ImageData,
  payload: MultiPayload,
  options: MultiEncodeOptions = {}
): Promise<MultiEncodeResult> {
  const alloc = getBitAllocation(options);
  const cap = capacityBytes(cover, alloc);
  const bpp = alloc.reduce((a, b) => a + b, 0);

  // Auto-resize secret image to fit
  let scaledSecret: ImageData | undefined;
  let resizedPayload = { ...payload };

  if (payload.image) {
    // Reserve space: cap minus overhead for other payloads
    const textLen  = payload.text
      ? (options.passphrase
          ? CryptoJS.AES.encrypt(payload.text, options.passphrase).toString().length
          : payload.text.length) + 4
      : 0;
    const audioLen = payload.audio ? payload.audio.buffer.byteLength + payload.audio.mimeType.length + 1 + 4 : 0;
    const overhead = 12 + textLen + audioLen + 4; // 4 for image dims
    const imageCapBytes = Math.max(0, cap - overhead);
    scaledSecret = await resizeImageToFit(payload.image, imageCapBytes);
    resizedPayload = { ...payload, image: scaledSecret };
  }

  const packet = buildPacket(resizedPayload, options.passphrase);

  if (packet.length > cap) {
    throw new Error(
      `Payload too large (${(packet.length / 1024).toFixed(1)} KB). ` +
      `Cover capacity at ${options.bitDepth ?? `${bpp} bpp`}: ${(cap / 1024).toFixed(1)} KB. ` +
      `Use a larger image, higher bit-depth configuration, or compress audio.`
    );
  }

  const pixels = new Uint8ClampedArray(cover.data);
  if (!embedBytes(pixels, packet, alloc)) {
    throw new Error("Embedding failed — capacity exceeded.");
  }

  const stego = new ImageData(pixels, cover.width, cover.height);

  // ── Metrics ──
  const mse  = calcMSE(cover, stego);
  const psnr = mse === 0 ? Infinity : 20 * Math.log10(255 / Math.sqrt(mse));
  const ssim = calcSSIM(cover, stego);

  // rough PNG size estimate — lossless PNG ≈ raw pixels * 0.6 for natural images
  const rawKB = (cover.width * cover.height * 4) / 1024;

  const textBytes  = payload.text  ? new TextEncoder().encode(payload.text).length : 0;
  const audioBytes = payload.audio ? payload.audio.buffer.byteLength              : 0;
  const imageBytes = scaledSecret  ? scaledSecret.width * scaledSecret.height * 4 : 0;

  return {
    stegoImage: stego,
    scaledSecretImage: scaledSecret,
    metrics: {
      mse, psnr, ssim,
      capacityBytes: cap,
      usedBytes:     packet.length,
      coverSizeKB:   Math.round(rawKB * 0.6),
      stegoSizeKB:   Math.round(rawKB * 0.6),
      textBytes, audioBytes, imageBytes,
    },
  };
}

// ── DECODE ───────────────────────────────────────────────────────────────────

export interface MultiDecodeResult {
  text?:  string;
  audio?: { buffer: ArrayBuffer; mimeType: string };
  image?: ImageData;
}

export function multiDecode(
  stego: ImageData,
  options: MultiDecodeOptions = {}
): MultiDecodeResult {
  const alloc = getBitAllocation(options);
  const pixels = stego.data;

  // Read header: 12 bytes
  const header = extractBytes(pixels, 12, alloc);

  // Verify magic
  for (let i = 0; i < 10; i++) {
    if (header[i] !== MAGIC[i]) return {};
  }
  // const version = header[10]; // reserved for future
  const flags = header[11];

  const hasText  = !!(flags & FLAG_TEXT);
  const hasAudio = !!(flags & FLAG_AUDIO);
  const hasImage = !!(flags & FLAG_IMAGE);

  const result: MultiDecodeResult = {};
  let byteOff = 12; // track logical byte offset

  const readN = (n: number): Uint8Array => {
    const chunk = extractBytes(pixels, byteOff + n, alloc);
    const slice = chunk.slice(byteOff, byteOff + n);
    byteOff += n;
    return slice;
  };

  if (hasText) {
    const lenBytes = readN(4);
    const len = new DataView(lenBytes.buffer).getUint32(0, false);
    if (len > 0 && len < 10_000_000) {
      const raw = readN(len);
      try {
        const str = new TextDecoder().decode(raw);
        if (options.passphrase) {
          const bytes = CryptoJS.AES.decrypt(str, options.passphrase);
          const plain = bytes.toString(CryptoJS.enc.Utf8);
          result.text = plain || undefined;
        } else {
          result.text = str;
        }
      } catch { /* malformed */ }
    }
  }

  if (hasAudio) {
    const lenBytes = readN(4);
    const len = new DataView(lenBytes.buffer).getUint32(0, false);
    if (len > 0 && len < 50_000_000) {
      const block = readN(len);
      const mimeLen = block[0];
      const mimeType = new TextDecoder().decode(block.slice(1, 1 + mimeLen));
      const audioBuf = block.slice(1 + mimeLen).buffer.slice(
        block.slice(1 + mimeLen).byteOffset,
        block.slice(1 + mimeLen).byteOffset + block.slice(1 + mimeLen).byteLength
      );
      result.audio = { buffer: audioBuf, mimeType };
    }
  }

  if (hasImage) {
    const dimBytes = readN(4);
    const dv = new DataView(dimBytes.buffer);
    const w  = dv.getUint16(0, false);
    const h  = dv.getUint16(2, false);
    if (w > 0 && h > 0 && w <= 512 && h <= 512) {
      const rgbaBytes = readN(w * h * 4);
      try {
        result.image = new ImageData(new Uint8ClampedArray(rgbaBytes), w, h);
      } catch { /* malformed */ }
    }
  }

  return result;
}

// ── Verification helpers ──────────────────────────────────────────────────────

export function verifyImages(original: ImageData, recovered: ImageData): {
  match: boolean; mse: number; psnr: number; ssim: number;
} {
  if (original.width !== recovered.width || original.height !== recovered.height) {
    return { match: false, mse: Infinity, psnr: 0, ssim: 0 };
  }
  const mse = calcMSE(original, recovered);
  const psnr = mse === 0 ? Infinity : 20 * Math.log10(255 / Math.sqrt(mse));
  const ssim = calcSSIM(original, recovered);
  return { match: mse < 0.001, mse, psnr, ssim };
}

export function verifyText(original: string, recovered: string | undefined): boolean {
  return recovered === original;
}

export function verifyAudio(original: ArrayBuffer, recovered: ArrayBuffer | undefined): boolean {
  if (!recovered) return false;
  if (original.byteLength !== recovered.byteLength) return false;
  const a = new Uint8Array(original);
  const b = new Uint8Array(recovered);
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

// ── Internal metric helpers ───────────────────────────────────────────────────

function calcMSE(a: ImageData, b: ImageData): number {
  let sum = 0, count = 0;
  const n = Math.min(a.data.length, b.data.length);
  for (let i = 0; i < n; i++) {
    if ((i + 1) % 4 === 0) continue;
    const d = a.data[i] - b.data[i];
    sum += d * d; count++;
  }
  return count === 0 ? 0 : sum / count;
}

function calcSSIM(a: ImageData, b: ImageData): number {
  const { width, height } = a;
  if (b.width !== width || b.height !== height) return 0;

  const gray1 = toGray(a), gray2 = toGray(b);
  const L = 255, C1 = (0.01 * L) ** 2, C2 = (0.03 * L) ** 2;
  const win = 8, step = 4;
  let ssimSum = 0, count = 0;

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const half = Math.floor(win / 2);
      let s1 = 0, s2 = 0, n = 0;
      for (let dy = -half; dy <= half; dy++) for (let dx = -half; dx <= half; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
          s1 += gray1[ny * width + nx]; s2 += gray2[ny * width + nx]; n++;
        }
      }
      const mu1 = s1 / n, mu2 = s2 / n;
      let v1 = 0, v2 = 0, v12 = 0, pn = 0;
      for (let dy = -half; dy <= half; dy++) for (let dx = -half; dx <= half; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
          const p1 = gray1[ny * width + nx] - mu1, p2 = gray2[ny * width + nx] - mu2;
          v1 += p1 * p1; v2 += p2 * p2; v12 += p1 * p2; pn++;
        }
      }
      if (pn > 1) { v1 /= pn - 1; v2 /= pn - 1; v12 /= pn - 1; }
      ssimSum += ((2 * mu1 * mu2 + C1) * (2 * v12 + C2)) /
                 ((mu1 ** 2 + mu2 ** 2 + C1) * (v1 + v2 + C2));
      count++;
    }
  }
  return count === 0 ? 1 : ssimSum / count;
}

function toGray(img: ImageData): Float32Array {
  const { data, width, height } = img;
  const g = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++)
    g[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  return g;
}
