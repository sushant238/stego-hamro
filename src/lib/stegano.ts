/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Steganography Utility
 * Implements Least Significant Bit (LSB) embedding and extraction.
 * Supports both text messages and raw image payloads.
 */

import { BitDepthConfig, BIT_DEPTH_SPECS } from "./multiStegano";

export interface SteganoOptions {
  bitsPerChannel?: number; // 1–4 bits per RGB channel (legacy)
  bitDepth?: BitDepthConfig; // "4-bit" | "8-bit" | "12-bit" | "16-bit"
}

const DEFAULT_OPTIONS: SteganoOptions = {
  bitDepth: "4-bit",
  bitsPerChannel: 2,
};

export function getChannelAlloc(options?: SteganoOptions): [number, number, number] {
  if (options?.bitDepth && BIT_DEPTH_SPECS[options.bitDepth]) {
    const alloc = BIT_DEPTH_SPECS[options.bitDepth].alloc;
    return [alloc[0], alloc[1], alloc[2]];
  }
  const bpc = options?.bitsPerChannel ?? 2;
  return [bpc, bpc, bpc];
}

// ─────────────────────────────────────────────────────────────────────────────
// Internal Bit I/O
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Embeds a byte array into the LSBs of a pixel data array using channel-specific bit allocations.
 * @param pixelData - Mutable copy of ImageData.data (Uint8ClampedArray)
 * @param payload   - Bytes to embed (length-prefixed: 5-byte header + body)
 * @param alloc     - Bit depth allocation per RGB channel [R, G, B]
 * @returns true if successful, false if capacity exceeded
 */
function embedBytes(
  pixelData: Uint8ClampedArray,
  payload: Uint8Array,
  alloc: [number, number, number]
): boolean {
  const totalBits = payload.length * 8;
  const numPixels = Math.floor(pixelData.length / 4);
  const bpp = alloc[0] + alloc[1] + alloc[2];
  const capacityBits = numPixels * bpp;

  if (totalBits > capacityBits) return false;

  let bitIndex = 0;

  for (let i = 0; i < pixelData.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      if (bitIndex >= totalBits) return true;

      const bitsForChannel = alloc[c];
      const mask = ~((1 << bitsForChannel) - 1) & 0xff;
      let channelValue = pixelData[i + c] & mask; // clear target LSBs
      let msgBits = 0;

      for (let b = 0; b < bitsForChannel; b++) {
        if (bitIndex < totalBits) {
          const bytePos = Math.floor(bitIndex / 8);
          const bitPos  = 7 - (bitIndex % 8);
          if ((payload[bytePos] >> bitPos) & 1) {
            msgBits |= 1 << (bitsForChannel - 1 - b);
          }
          bitIndex++;
        }
      }

      pixelData[i + c] = channelValue | msgBits;
    }
  }

  return true;
}

/**
 * Extracts LSB bits from pixel data and returns raw bytes using channel-specific allocations.
 * @param pixelData  - ImageData.data
 * @param totalBytes - Number of bytes to extract
 * @param alloc      - Bit depth allocation per RGB channel [R, G, B]
 */
function extractBytes(
  pixelData: Uint8ClampedArray,
  totalBytes: number,
  alloc: [number, number, number]
): Uint8Array {
  const result = new Uint8Array(totalBytes);
  const totalBits = totalBytes * 8;
  const extracted: number[] = [];

  for (let i = 0; i < pixelData.length && extracted.length < totalBits; i += 4) {
    for (let c = 0; c < 3 && extracted.length < totalBits; c++) {
      const val = pixelData[i + c];
      const bitsForChannel = alloc[c];
      for (let b = bitsForChannel - 1; b >= 0; b--) {
        extracted.push((val >> b) & 1);
      }
    }
  }

  for (let i = 0; i < totalBytes; i++) {
    let byte = 0;
    for (let b = 0; b < 8; b++) {
      byte = (byte << 1) | (extracted[i * 8 + b] ?? 0);
    }
    result[i] = byte;
  }

  return result;
}

// ─────────────────────────────────────────────────────────────────────────────
// Payload Type Markers
// ─────────────────────────────────────────────────────────────────────────────
// Header format: [TYPE: 1 byte] [LENGTH: 4 bytes] [PAYLOAD: n bytes]
// TYPE: 0x54 = 'T' (text), 0x49 = 'I' (image)

const TYPE_TEXT  = 0x54; // 'T'
const TYPE_IMAGE = 0x49; // 'I'

// ─────────────────────────────────────────────────────────────────────────────
// Text Encoding / Decoding
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Encodes an encrypted text string into an ImageData object using LSB.
 */
export function encodeMessage(
  imageData: ImageData,
  message: string,
  options: SteganoOptions = DEFAULT_OPTIONS
): ImageData | null {
  const alloc = getChannelAlloc(options);
  const pixelData = new Uint8ClampedArray(imageData.data);

  const encoder = new TextEncoder();
  const msgBytes = encoder.encode(message);

  // Build header + payload
  const payload = new Uint8Array(5 + msgBytes.length);
  payload[0] = TYPE_TEXT;
  const view = new DataView(payload.buffer);
  view.setUint32(1, msgBytes.length, false); // big-endian length
  payload.set(msgBytes, 5);

  if (!embedBytes(pixelData, payload, alloc)) return null;

  return new ImageData(pixelData, imageData.width, imageData.height);
}

/**
 * Decodes a hidden text message from an ImageData object.
 */
export function decodeMessage(
  imageData: ImageData,
  options: SteganoOptions = DEFAULT_OPTIONS
): string | null {
  const alloc = getChannelAlloc(options);
  const { data } = imageData;

  // Read header: 5 bytes = [TYPE (1)] + [LENGTH (4)]
  const headerBytes = extractBytes(data, 5, alloc);
  const type = headerBytes[0];
  const view = new DataView(headerBytes.buffer);
  const length = view.getUint32(1, false);

  if (type !== TYPE_TEXT) return null;
  if (length === 0 || length > 2_000_000) return null;

  const bodyBytes = extractBytes(data, 5 + length, alloc);
  const msgBytes = bodyBytes.slice(5);

  try {
    return new TextDecoder().decode(msgBytes);
  } catch {
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Image Payload Encoding / Decoding
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Encodes a secret image (as raw RGBA bytes) into a carrier image.
 * The secret image should be pre-resized to fit within carrier capacity.
 */
export function encodeSecretImage(
  carrier: ImageData,
  secret: ImageData,
  options: SteganoOptions = DEFAULT_OPTIONS
): ImageData | null {
  const alloc = getChannelAlloc(options);
  const pixelData = new Uint8ClampedArray(carrier.data);

  // Pack: [TYPE_IMAGE (1)] [width (2)] [height (2)] [raw RGBA bytes (w*h*4)]
  const w = secret.width;
  const h = secret.height;
  const rawBytes = secret.data; // Uint8ClampedArray

  const payload = new Uint8Array(5 + rawBytes.length);
  payload[0] = TYPE_IMAGE;
  const view = new DataView(payload.buffer);
  view.setUint16(1, w, false);
  view.setUint16(3, h, false);
  payload.set(rawBytes, 5);

  if (!embedBytes(pixelData, payload, alloc)) return null;

  return new ImageData(pixelData, carrier.width, carrier.height);
}

/**
 * Extracts a hidden image from a stego carrier.
 */
export function decodeSecretImage(
  stego: ImageData,
  options: SteganoOptions = DEFAULT_OPTIONS
): ImageData | null {
  const alloc = getChannelAlloc(options);
  const { data } = stego;

  // Read 5-byte header
  const headerBytes = extractBytes(data, 5, alloc);
  const type = headerBytes[0];
  const view = new DataView(headerBytes.buffer);
  const w = view.getUint16(1, false);
  const h = view.getUint16(3, false);

  if (type !== TYPE_IMAGE) return null;
  if (w === 0 || h === 0 || w > 256 || h > 256) return null;

  const totalBytes = 5 + w * h * 4;
  const allBytes = extractBytes(data, totalBytes, alloc);
  const rawPixels = allBytes.slice(5);

  try {
    return new ImageData(new Uint8ClampedArray(rawPixels), w, h);
  } catch {
    return null;
  }
}

/**
 * Detects whether the stego image contains a text or image payload.
 * Returns 'text', 'image', or null.
 */
export function detectPayloadType(
  imageData: ImageData,
  options: SteganoOptions = DEFAULT_OPTIONS
): 'text' | 'image' | null {
  const alloc = getChannelAlloc(options);
  const headerBytes = extractBytes(imageData.data, 1, alloc);
  if (headerBytes[0] === TYPE_TEXT)  return 'text';
  if (headerBytes[0] === TYPE_IMAGE) return 'image';
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Legacy export (kept for backwards compat)
// ─────────────────────────────────────────────────────────────────────────────

/** @deprecated Use metrics.ts calculatePSNR instead */
export function calculatePSNR(original: ImageData, stego: ImageData): number {
  let mse = 0;
  const n = original.data.length;
  for (let i = 0; i < n; i++) {
    const diff = original.data[i] - stego.data[i];
    mse += diff * diff;
  }
  mse /= n;
  if (mse === 0) return Infinity;
  return 20 * Math.log10(255 / Math.sqrt(mse));
}
