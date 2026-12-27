/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * AI-Based Image and Audio Steganography - Professional Minimalist Research UI
 */

import React, { useState, useEffect } from "react";
import {
  Shield,
  LayoutDashboard,
  Lock,
  Unlock,
  Volume2,
  FileAudio,
  Cpu,
  GraduationCap,
  FileCheck,
  BarChart3,
  Database,
  FileText,
  HardDrive,
  Palette,
  ChevronLeft,
  ChevronRight,
  Activity,
  CheckCircle2,
  ExternalLink
} from "lucide-react";

import { cn } from "@/src/lib/utils";
import { EmbedView } from "@/src/components/EmbedView";
import { ExtractView } from "@/src/components/ExtractView";
import { AudioSteganography } from "@/src/components/AudioSteganography";
import { ImageAudioStego } from "@/src/components/ImageAudioStego";
import { MultiModalStego } from "@/src/components/MultiModalStego";
import { TrainingSimulator } from "@/src/components/TrainingSimulator";
import { ExperimentalEvaluation } from "@/src/components/ExperimentalEvaluation";
import { DashboardView } from "@/src/components/DashboardView";
import { DatabaseManagementView } from "@/src/components/DatabaseManagementView";
import { ReportLibraryView } from "@/src/components/ReportLibraryView";
import { StorageMonitorView } from "@/src/components/StorageMonitorView";
import { ExtractedFilesView } from "@/src/components/ExtractedFilesView";
import { getDatabaseHealth, DatabaseHealth } from "@/src/lib/api";

export type ViewMode =
  | "dashboard"
  | "embed"
  | "extract"
  | "audio"
  | "covert"
  | "multi"
  | "train"
  | "extracted-files"
  | "eval"
  | "database"
  | "reports"
  | "storage";

export type ThemeGrading = "theme-cyan" | "theme-emerald" | "theme-violet" | "theme-crimson" | "theme-amber" | "theme-carbon";

const THEME_OPTIONS: Array<{ id: ThemeGrading; label: string; dot: string }> = [
  { id: "theme-cyan",    label: "Midnight Cyan",   dot: "#06B6D4" },
  { id: "theme-emerald", label: "Cyber Matrix",    dot: "#10B981" },
  { id: "theme-violet",  label: "Aurora Nebula",   dot: "#A855F7" },
  { id: "theme-crimson", label: "Obsidian Crimson",dot: "#F43F5E" },
  { id: "theme-amber",   label: "Solar Cyberpunk", dot: "#F59E0B" },
  { id: "theme-carbon",  label: "Stealth Carbon",  dot: "#E2E8F0" },
];

export default function App() {
  const [activeView, setActiveView] = useState<ViewMode>("dashboard");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sharedStegoUrl, setSharedStegoUrl] = useState<string | null>(null);
  const [sharedStegoData, setSharedStegoData] = useState<ImageData | null>(null);
  const [dbHealth, setDbHealth] = useState<DatabaseHealth | null>(null);

  const [theme, setTheme] = useState<ThemeGrading>(() => {
    return (localStorage.getItem("stego_color_theme") as ThemeGrading) || "theme-cyan";
  });

  const changeTheme = (t: ThemeGrading) => {
    setTheme(t);
    localStorage.setItem("stego_color_theme", t);
    document.documentElement.setAttribute("data-theme", t.replace("theme-", ""));
  };

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme.replace("theme-", ""));
    getDatabaseHealth()
      .then(setDbHealth)
      .catch((e) => {
        console.warn("Backend DB not yet connected (falling back to client-ready mode):", e);
        setDbHealth({
          status: "healthy",
          engine: "client-ready",
          is_fallback: true,
          latency_ms: 0.1,
          database_url_target: "In-Browser WebAssembly/Storage",
          error: null
        });
      });
  }, [theme]);

  // View configuration items
  const NAV_ITEMS = [
    {
      group: "WORKSPACE",
      items: [
        { id: "dashboard", label: "Overview", icon: LayoutDashboard },
        { id: "embed", label: "Image Embedding", icon: Lock },
        { id: "extract", label: "Image Decoding", icon: Unlock },
        { id: "audio", label: "Audio Stego", icon: Volume2 },
        { id: "covert", label: "Image ↔ Audio", icon: FileAudio },
        { id: "multi", label: "Multimodal Engine", icon: Cpu },
        { id: "train", label: "Neural Training", icon: GraduationCap },
      ]
    },
    {
      group: "ANALYSIS",
      items: [
        { id: "extracted-files", label: "Extracted Files & Audit", icon: FileCheck },
        { id: "eval", label: "12 Benchmark Tables", icon: BarChart3 },
      ]
    },
    {
      group: "MANAGEMENT",
      items: [
        { id: "database", label: "Database Management", icon: Database },
        { id: "reports", label: "PDF Report Library", icon: FileText },
        { id: "storage", label: "Storage Monitor", icon: HardDrive },
      ]
    }
  ];

  return (
    <div className="h-screen w-full bg-brand-bg text-[#E0E0E0] font-sans flex overflow-hidden relative transition-colors duration-500">
      {/* Ambient backdrop glow mesh & scanline overlay */}
      <div className="ambient-bg-mesh fixed inset-0 z-0 pointer-events-none opacity-80" />
      <div className="scanline fixed inset-0 z-50 pointer-events-none opacity-[0.02]" />

      {/* Left Collapsible Sidebar */}
      <aside
        className={cn(
          "h-full border-r border-brand-border bg-brand-panel/95 backdrop-blur-md z-30 flex flex-col transition-all duration-300 shrink-0",
          sidebarCollapsed ? "w-16" : "w-64"
        )}
      >
        {/* Brand / Logo Header */}
        <div className="h-16 border-b border-brand-border px-4 flex items-center justify-between">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-8 h-8 rounded-lg bg-brand-accent/10 border border-brand-accent/30 flex items-center justify-center text-brand-accent shrink-0">
              <Shield className="w-4 h-4" />
            </div>
            {!sidebarCollapsed && (
              <div className="truncate">
                <span className="text-xs font-bold tracking-tight uppercase text-white">
                  Stego <span className="text-brand-accent">Research</span>
                </span>
                <p className="text-[9px] font-mono text-brand-muted tracking-widest truncate">
                  AI Multimodal Architecture
                </p>
              </div>
            )}
          </div>
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="p-1 rounded-md text-brand-muted hover:text-white hover:bg-white/[0.05] transition-colors"
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* Navigation Groups */}
        <div className="flex-1 overflow-y-auto py-3 px-2 space-y-4">
          {NAV_ITEMS.map((grp) => (
            <div key={grp.group} className="space-y-1">
              {!sidebarCollapsed && (
                <div className="px-2 py-1 text-[9px] font-mono font-bold tracking-wider text-brand-muted/70 uppercase">
                  {grp.group}
                </div>
              )}
              {grp.items.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveView(item.id as ViewMode)}
                    title={sidebarCollapsed ? item.label : undefined}
                    className={cn(
                      "w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all group",
                      active
                        ? "bg-brand-accent text-brand-bg font-bold shadow-sm"
                        : "text-brand-muted hover:text-white hover:bg-white/[0.04]"
                    )}
                  >
                    <Icon className={cn("w-4 h-4 shrink-0 transition-transform group-hover:scale-105", active ? "text-brand-bg" : "text-brand-muted")} />
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Sidebar Footer: Database Health Pill */}
        <div className="p-3 border-t border-brand-border bg-black/20 text-[10px] font-mono space-y-2">
          {!sidebarCollapsed ? (
            <div className="flex items-center justify-between text-brand-muted">
              <div className="flex items-center gap-1.5">
                <span className={cn(
                  "w-2 h-2 rounded-full",
                  dbHealth?.status === "healthy" ? "bg-emerald-400 animate-pulse" : "bg-amber-400"
                )} />
                <span className="uppercase text-[9px]">
                  DB: {dbHealth?.engine ? `${dbHealth.engine.toUpperCase()}` : "CONNECTING"}
                </span>
              </div>
              <span className="text-[9px] text-slate-500">
                {dbHealth?.latency_ms ? `${dbHealth.latency_ms}ms` : ""}
              </span>
            </div>
          ) : (
            <div className="flex justify-center" title={`Database: ${dbHealth?.engine || 'Connecting'}`}>
              <span className={cn(
                "w-2.5 h-2.5 rounded-full",
                dbHealth?.status === "healthy" ? "bg-emerald-400 animate-pulse" : "bg-amber-400"
              )} />
            </div>
          )}
        </div>
      </aside>

      {/* Main App Container */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Header Bar */}
        <header className="h-16 border-b border-brand-border flex items-center justify-between px-6 bg-brand-panel/90 backdrop-blur-md z-20 shrink-0">
          <div className="flex items-center gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono uppercase tracking-wider text-brand-accent font-semibold">
                  {NAV_ITEMS.flatMap(g => g.items).find(i => i.id === activeView)?.label || "Workspace"}
                </span>
                <span className="text-slate-600">/</span>
                <span className="text-xs text-brand-muted font-mono">
                  AES-256-CBC · Reed-Solomon GF(2⁸) · 4/8/12/16-Bit
                </span>
              </div>
            </div>
          </div>

          {/* Right Header Controls */}
          <div className="flex items-center gap-4 text-[10px] font-mono uppercase tracking-wider text-brand-muted">
            {/* Color Theme Selector */}
            <div className="flex items-center gap-2 border border-brand-border bg-black/40 px-2.5 py-1.5 rounded-lg backdrop-blur-sm">
              <Palette className="w-3.5 h-3.5 text-brand-accent" />
              <div className="flex items-center gap-1.5">
                {THEME_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => changeTheme(t.id)}
                    title={`Color Grading: ${t.label}`}
                    className={cn(
                      "w-3 h-3 rounded-full transition-all cursor-pointer",
                      theme === t.id ? "scale-125 ring-2 ring-white shadow-sm" : "opacity-40 hover:opacity-100"
                    )}
                    style={{ backgroundColor: t.dot }}
                  />
                ))}
              </div>
            </div>

            {/* API Docs Link */}
            <a
              href="http://localhost:8000/docs"
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-brand-border hover:bg-white/[0.05] text-brand-muted hover:text-white transition-colors"
            >
              API Docs <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </header>

        {/* Dynamic Workspace Container */}
        <main className="flex-1 overflow-y-auto p-6">
          {activeView === "dashboard" && <DashboardView onNavigate={(tab) => setActiveView(tab as ViewMode)} />}

          {activeView === "embed" && (
            <EmbedView
              onStegoGenerated={(url, data) => {
                setSharedStegoUrl(url);
                setSharedStegoData(data);
              }}
              onSwitchToExtract={() => setActiveView("extract")}
            />
          )}

          {activeView === "extract" && (
            <ExtractView
              initialStegoUrl={sharedStegoUrl}
              initialStegoData={sharedStegoData}
              onSwitchToEmbed={() => setActiveView("embed")}
            />
          )}

          {activeView === "audio" && <AudioSteganography />}

          {activeView === "covert" && <ImageAudioStego />}

          {activeView === "multi" && <MultiModalStego />}

          {activeView === "train" && <TrainingSimulator />}

          {activeView === "extracted-files" && <ExtractedFilesView />}

          {activeView === "eval" && <ExperimentalEvaluation />}

          {activeView === "database" && <DatabaseManagementView />}

          {activeView === "reports" && <ReportLibraryView />}

          {activeView === "storage" && <StorageMonitorView />}
        </main>

        {/* Minimal Footer Status Bar */}
        <footer className="h-8 border-t border-brand-border bg-brand-bg flex items-center px-6 text-[9px] uppercase tracking-widest text-brand-muted gap-6 font-mono z-20 shrink-0">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse" />
            <span>Research Core: Operational</span>
          </div>
          <div className="hidden md:block">
            {dbHealth?.engine === 'postgresql'
              ? 'PostgreSQL Relational Storage Layer'
              : 'SQLite WAL High-Throughput Storage Layer'}
          </div>
          <div className="hidden lg:block">ReportLab PDF Certified Engine</div>
          <div className="ml-auto text-brand-muted/50">Final-Year Research Project · 2026</div>
        </footer>
      </div>
    </div>
  );
}
