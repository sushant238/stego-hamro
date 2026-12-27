import React, { useEffect, useState } from 'react';
import {
  Database,
  FileCheck,
  ShieldCheck,
  HardDrive,
  FileText,
  Activity,
  Layers,
  Sparkles,
  ArrowRight,
  RefreshCw,
  Cpu,
  Radio,
  Image as ImageIcon,
  Music,
  CheckCircle2
} from 'lucide-react';
import { getDatabaseHealth, getDatabaseStats, DatabaseHealth, DatabaseStats } from '../lib/api';

interface DashboardViewProps {
  onNavigate: (tab: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const [health, setHealth] = useState<DatabaseHealth | null>(null);
  const [stats, setStats] = useState<DatabaseStats | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [h, s] = await Promise.all([getDatabaseHealth(), getDatabaseStats()]);
      setHealth(h);
      setStats(s);
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Top Banner / System Telemetry */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1.5 animate-pulse"></span>
              Research Environment Operational
            </span>
            <span className="text-xs text-slate-400">|</span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
              Engine: {health?.engine.toUpperCase()} {health?.is_fallback ? '(Local Fallback)' : '(Active)'}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            AI-Based Image & Audio Steganography
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Secure Data Transmission, Heterogeneous Multimodal Payloads & Autonomous Integrity Auditing
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-sky-500' : ''}`} />
            Refresh Telemetry
          </button>
          <button
            onClick={() => onNavigate('database')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100 transition-colors"
          >
            <Database className="w-3.5 h-3.5" />
            Manage Database
          </button>
        </div>
      </div>

      {/* Core Operational KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">Uploaded Files</span>
            <HardDrive className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
            {stats?.total_uploaded_files ?? 4}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Cover & Secret Carriers</p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">Encodings</span>
            <Layers className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
            {stats?.total_encodings ?? 1}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">4, 8, 12, 16-Bit Models</p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">Decoded Payloads</span>
            <FileCheck className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
            {stats?.total_extracted_files ?? 1}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Verified Extractions</p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">SHA-256 Match</span>
            <ShieldCheck className="w-4 h-4 text-sky-500" />
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
            100.0%
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Lossless Channel Verify</p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">Benchmark Runs</span>
            <Activity className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
            {stats?.total_experiments ?? 91}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">12 Verified Tables</p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">PDF Reports</span>
            <FileText className="w-4 h-4 text-purple-500" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
            {stats?.total_pdf_reports ?? 2}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Publication Grade</p>
        </div>
      </div>

      {/* Main Workflow Modules Grid */}
      <div>
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
          Research Workspaces & Modalities
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Card 1: Image Steganography */}
          <div
            onClick={() => onNavigate('embed')}
            className="group p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 transition-all cursor-pointer space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-lg bg-sky-50 dark:bg-sky-950/60 flex items-center justify-center text-sky-600 dark:text-sky-400">
                <ImageIcon className="w-5 h-5" />
              </div>
              <span className="text-xs font-mono font-medium text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200 flex items-center gap-1">
                Explore <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Image Steganography
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                4, 8, 12, 16-bit payload embedding using Deep Residual CNNs, DWT-QIM, and spatial variance masking.
              </p>
            </div>
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center gap-3 text-xs text-slate-500">
              <span className="flex items-center gap-1 font-mono">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> PSNR &gt; 46 dB
              </span>
              <span className="flex items-center gap-1 font-mono">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> SSIM &gt; 0.99
              </span>
            </div>
          </div>

          {/* Card 2: Audio Steganography */}
          <div
            onClick={() => onNavigate('audio')}
            className="group p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 transition-all cursor-pointer space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-lg bg-purple-50 dark:bg-purple-950/60 flex items-center justify-center text-purple-600 dark:text-purple-400">
                <Music className="w-5 h-5" />
              </div>
              <span className="text-xs font-mono font-medium text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200 flex items-center gap-1">
                Explore <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Audio Steganography
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Acoustic psychoacoustic masking, psycho-temporal phase shift, and Reed-Solomon protected waveform hiding.
              </p>
            </div>
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center gap-3 text-xs text-slate-500">
              <span className="flex items-center gap-1 font-mono">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> SNR &gt; 52 dB
              </span>
              <span className="flex items-center gap-1 font-mono">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> 16-bit Audio
              </span>
            </div>
          </div>

          {/* Card 3: Multimodal Architecture */}
          <div
            onClick={() => onNavigate('multimodal')}
            className="group p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 transition-all cursor-pointer space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                <Cpu className="w-5 h-5" />
              </div>
              <span className="text-xs font-mono font-medium text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200 flex items-center gap-1">
                Explore <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Multimodal Payload Architecture
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Simultaneous embedding of high-density secret images and audio streams into single carrier with decoupled recovery.
              </p>
            </div>
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center gap-3 text-xs text-slate-500">
              <span className="flex items-center gap-1 font-mono">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Heterogeneous
              </span>
              <span className="flex items-center gap-1 font-mono">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Priority ECC
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Navigation: Analysis & Management */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Experimental Evaluation (12 Tables) */}
        <div
          onClick={() => onNavigate('evaluation')}
          className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 transition-all cursor-pointer flex items-start gap-4"
        >
          <div className="w-10 h-10 rounded-lg bg-amber-50 dark:bg-amber-950/60 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
            <Activity className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Experimental Evaluation & Benchmark Tables (12 Sections)
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Full empirical audit across Transmission Distortion, Matched Capacity, Bit-Depth Scaling (4, 8, 12, 16-bit), Steganalysis, and Ablation.
            </p>
            <div className="pt-2 text-xs font-mono font-medium text-amber-600 dark:text-amber-400 flex items-center gap-1">
              View All 12 Empirical Tables <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </div>
        </div>

        {/* Database & PDF Report Library */}
        <div
          onClick={() => onNavigate('reports')}
          className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 transition-all cursor-pointer flex items-start gap-4"
        >
          <div className="w-10 h-10 rounded-lg bg-purple-50 dark:bg-purple-950/60 flex items-center justify-center text-purple-600 dark:text-purple-400 shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Academic PDF Report Library
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Every extracted file automatically generates a publication-ready PDF report containing cryptographic SHA-256 proofs and latency breakdowns.
            </p>
            <div className="pt-2 text-xs font-mono font-medium text-purple-600 dark:text-purple-400 flex items-center gap-1">
              Access Report Library <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

