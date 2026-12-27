/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ImageIcon, X, AlertTriangle, Shrink } from "lucide-react";
import { cn } from "@/src/lib/utils";

interface SecretImageEncoderProps {
  carrierData: ImageData | null;
  bitsPerChannel: number;
  onSecretReady: (secretData: ImageData, previewUrl: string) => void;
  onClear: () => void;
  secretPreviewUrl: string | null;
}

/** Resizes an ImageData to fit within maxBytes capacity using a canvas */
async function resizeImageDataToFit(
  originalData: ImageData,
  maxPayloadBytes: number // available bytes after header
): Promise<ImageData> {
  // Raw RGBA = w * h * 4 bytes
  // Start from original size and scale down until it fits
  let targetW = originalData.width;
  let targetH = originalData.height;

  while (targetW * targetH * 4 > maxPayloadBytes && targetW > 4 && targetH > 4) {
    targetW = Math.floor(targetW * 0.8);
    targetH = Math.floor(targetH * 0.8);
  }

  // Cap at 128×128 max (good quality thumbnail)
  targetW = Math.min(targetW, 128);
  targetH = Math.min(targetH, 128);

  // Use canvas to resize
  const srcCanvas = document.createElement("canvas");
  srcCanvas.width  = originalData.width;
  srcCanvas.height = originalData.height;
  srcCanvas.getContext("2d")!.putImageData(originalData, 0, 0);

  const dstCanvas = document.createElement("canvas");
  dstCanvas.width  = targetW;
  dstCanvas.height = targetH;
  const dstCtx = dstCanvas.getContext("2d")!;
  dstCtx.imageSmoothingEnabled = true;
  dstCtx.imageSmoothingQuality = "high";
  dstCtx.drawImage(srcCanvas, 0, 0, targetW, targetH);

  return dstCtx.getImageData(0, 0, targetW, targetH);
}

export function SecretImageEncoder({
  carrierData, bitsPerChannel, onSecretReady, onClear, secretPreviewUrl
}: SecretImageEncoderProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);
  const [thumbnailSize, setThumbnailSize] = useState<{ w: number; h: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const capacityBytes = carrierData
    ? Math.floor((carrierData.data.length / 4) * 3 * bitsPerChannel / 8) - 5
    : 0;

  const processFile = useCallback(async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setStatus("Invalid file type. Please upload an image.");
      setIsError(true);
      return;
    }

    setStatus("Resizing secret image to fit capacity...");
    setIsError(false);

    const reader = new FileReader();
    reader.onload = async (e) => {
      const url = e.target?.result as string;
      const img = new Image();
      img.onload = async () => {
        const tmpCanvas = document.createElement("canvas");
        tmpCanvas.width  = img.width;
        tmpCanvas.height = img.height;
        const tmpCtx = tmpCanvas.getContext("2d")!;
        tmpCtx.drawImage(img, 0, 0);
        const rawData = tmpCtx.getImageData(0, 0, img.width, img.height);

        if (!carrierData) {
          setStatus("Upload a carrier image first.");
          setIsError(true);
          return;
        }

        try {
          const resized = await resizeImageDataToFit(rawData, capacityBytes);
          setThumbnailSize({ w: resized.width, h: resized.height });

          // Generate preview URL for resized image
          const previewCanvas = document.createElement("canvas");
          previewCanvas.width  = resized.width;
          previewCanvas.height = resized.height;
          previewCanvas.getContext("2d")!.putImageData(resized, 0, 0);
          const previewUrl = previewCanvas.toDataURL("image/png");

          onSecretReady(resized, previewUrl);
          setStatus(
            `Secret image scaled to ${resized.width}×${resized.height} ` +
            `(${(resized.width * resized.height * 4 / 1024).toFixed(1)} KB payload)`
          );
          setIsError(false);
        } catch {
          setStatus("Failed to process secret image.");
          setIsError(true);
        }
      };
      img.onerror = () => { setStatus("Failed to load image."); setIsError(true); };
      img.src = url;
    };
    reader.readAsDataURL(file);
  }, [carrierData, bitsPerChannel, capacityBytes, onSecretReady]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  }, [processFile]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  return (
    <div className="space-y-3">
      {/* Capacity info */}
      {carrierData && (
        <div className="flex items-center gap-2 text-[9px] font-mono text-white/30 px-1">
          <Shrink className="w-3 h-3 text-cyan-400/60" />
          <span>
            Carrier capacity: <span className="text-cyan-400/60">{(capacityBytes / 1024).toFixed(1)} KB</span>
            {" "}· Max secret image: ~<span className="text-cyan-400/60">
              {Math.floor(Math.sqrt(capacityBytes / 4))}×{Math.floor(Math.sqrt(capacityBytes / 4))} px
            </span>
          </span>
        </div>
      )}

      {/* Drop Zone */}
      <div
        className={cn(
          "relative border-2 border-dashed transition-all duration-200 cursor-pointer",
          isDragging
            ? "border-cyan-400 bg-cyan-400/10"
            : secretPreviewUrl
            ? "border-emerald-400/30 bg-emerald-400/5"
            : "border-white/10 hover:border-cyan-400/30 hover:bg-white/[0.02]"
        )}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => !secretPreviewUrl && fileInputRef.current?.click()}
      >
        <AnimatePresence mode="wait">
          {secretPreviewUrl ? (
            <motion.div
              key="preview"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex items-center gap-4 p-4"
            >
              <div className="shrink-0 border border-emerald-400/20 bg-black overflow-hidden w-16 h-16 flex items-center justify-center">
                <img src={secretPreviewUrl} className="max-h-full max-w-full object-contain" alt="Secret" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-mono text-emerald-400 font-semibold">Secret Image Ready</p>
                {thumbnailSize && (
                  <p className="text-[9px] font-mono text-white/30 mt-0.5">
                    {thumbnailSize.w}×{thumbnailSize.h}px · {(thumbnailSize.w * thumbnailSize.h * 4 / 1024).toFixed(1)} KB payload
                  </p>
                )}
              </div>
              <button
                onClick={(e) => { e.stopPropagation(); onClear(); setThumbnailSize(null); setStatus(null); }}
                className="shrink-0 w-6 h-6 border border-white/10 flex items-center justify-center text-white/30 hover:text-white/60 hover:border-white/30 transition-all"
              >
                <X className="w-3 h-3" />
              </button>
            </motion.div>
          ) : (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex flex-col items-center justify-center py-8 gap-2 text-center"
            >
              <ImageIcon className={cn("w-8 h-8 transition-colors", isDragging ? "text-cyan-400" : "text-white/15")} />
              <p className="text-[10px] font-mono text-white/25 uppercase tracking-wider">
                {isDragging ? "Drop secret image here" : "Click or drag secret image"}
              </p>
              <p className="text-[9px] font-mono text-white/15">
                Will be auto-scaled to fit carrier capacity
              </p>
            </motion.div>
          )}
        </AnimatePresence>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleChange}
        />
      </div>

      {/* Status message */}
      <AnimatePresence>
        {status && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={cn(
              "flex items-center gap-2 px-3 py-2 text-[9px] font-mono border",
              isError
                ? "border-red-400/20 bg-red-400/5 text-red-400"
                : "border-cyan-400/20 bg-cyan-400/5 text-cyan-400/70"
            )}
          >
            {isError && <AlertTriangle className="w-3 h-3 shrink-0" />}
            {status}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
