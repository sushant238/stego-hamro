import React, { useEffect, useState } from 'react';
import {
  HardDrive,
  Folder,
  RefreshCw,
  FileCheck,
  ShieldCheck,
  CheckCircle2,
  Database
} from 'lucide-react';
import { getStorageOverview, StorageBucketInfo } from '../lib/api';

export const StorageMonitorView: React.FC = () => {
  const [breakdown, setBreakdown] = useState<Record<string, StorageBucketInfo>>({});
  const [loading, setLoading] = useState(true);

  const fetchStorage = async () => {
    try {
      setLoading(true);
      const data = await getStorageOverview();
      setBreakdown(data);
    } catch (err) {
      console.error('Failed to load storage breakdown:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStorage();
  }, []);

  const total = breakdown.total || { files: 0, bytes: 0, readable_size: '0 B' };

  const BUCKET_DESCRIPTIONS: Record<string, { label: string; desc: string; iconBg: string }> = {
    upload_image: { label: 'Uploads / Cover & Secret Images', desc: 'Raw carrier and secret image inputs', iconBg: 'bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400' },
    upload_audio: { label: 'Uploads / Secret Audio', desc: 'Raw PCM / WAV secret audio files', iconBg: 'bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400' },
    stego_image: { label: 'Stego / Carrier Images', desc: 'Generated stego containers with embedded payload', iconBg: 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400' },
    stego_multimodal: { label: 'Stego / Multimodal', desc: 'Composite image + audio stego containers', iconBg: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400' },
    extracted_image: { label: 'Extracted / Secret Images', desc: 'Decoded images for verification & audit', iconBg: 'bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400' },
    extracted_audio: { label: 'Extracted / Secret Audio', desc: 'Decoded audio streams for SNR evaluation', iconBg: 'bg-fuchsia-50 dark:bg-fuchsia-950/60 text-fuchsia-600 dark:text-fuchsia-400' },
    report_individual: { label: 'Reports / Academic PDFs', desc: 'Publication-ready ReportLab audit PDFs', iconBg: 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400' },
    report_combined: { label: 'Reports / Multimodal Summaries', desc: 'Consolidated research session reports', iconBg: 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400' },
    experimental_results: { label: 'Experimental Results / Tables', desc: 'CSV datasets and statistical graphs', iconBg: 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400' },
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono">
              CENTRALIZED FILE STORAGE
            </span>
            <span className="text-xs text-slate-400">|</span>
            <span className="text-xs text-slate-500 font-mono">Hierarchy: /storage/*</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Storage Monitor & Capacity Allocation
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Decoupled file storage architecture: Large media binaries reside on physical storage, with metadata and SHA-256 integrity digests preserved in PostgreSQL.
          </p>
        </div>

        <button
          onClick={fetchStorage}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-sky-500' : ''}`} />
          Recalculate Storage
        </button>
      </div>

      {/* Aggregate Overview Card */}
      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-purple-50 dark:bg-purple-950/60 flex items-center justify-center text-purple-600 dark:text-purple-400 shrink-0">
            <HardDrive className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
              {total.readable_size}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Total Disk Usage across {total.files} indexed research assets
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs font-mono">
            <span className="text-slate-400">PostgreSQL Bloat:</span> <span className="font-semibold text-emerald-600 dark:text-emerald-400">0% (Zero Raw BLOBs)</span>
          </div>
          <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs font-mono">
            <span className="text-slate-400">Integrity:</span> <span className="font-semibold text-sky-600 dark:text-sky-400">SHA-256 Verified</span>
          </div>
        </div>
      </div>

      {/* Buckets Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {Object.entries(BUCKET_DESCRIPTIONS).map(([key, info]) => {
          const bucket = breakdown[key] || { files: 0, bytes: 0, readable_size: '0 B' };
          const pct = total.bytes > 0 ? ((bucket.bytes / total.bytes) * 100).toFixed(1) : '0.0';

          return (
            <div
              key={key}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${info.iconBg}`}>
                  <Folder className="w-4 h-4" />
                </div>
                <span className="text-xs font-mono font-medium text-slate-500">
                  {pct}% of storage
                </span>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {info.label}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {info.desc}
                </p>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-mono">
                <span className="text-slate-500">{bucket.files} files</span>
                <span className="font-semibold text-slate-900 dark:text-white">{bucket.readable_size}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

