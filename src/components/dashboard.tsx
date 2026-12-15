"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity, BarChart3, BrainCircuit, ChevronLeft, ChevronRight, CircleHelp, Crosshair,
  Database, Download, FileSearch, LayoutDashboard, Menu, RefreshCw, ShieldCheck, Sparkles, X,
} from "lucide-react";
import type { Analytics, DataQuality, Evaluation, Insights, MethodId } from "@/lib/types";
import { DashboardSkeleton, ErrorState } from "./common";
import type { DashboardData, SectionId, SummaryData } from "./dashboard-types";
import { OverviewSection } from "./sections/overview";
import { AnalyticsSection } from "./sections/analytics";
import { ExplorerSection } from "./sections/explorer";
import { IntelligenceSection } from "./sections/intelligence";
import { ModelsSection } from "./sections/models";
import { MethodologySection } from "./sections/methodology";
import { QualitySection } from "./sections/quality";
import { formatDateTime } from "@/lib/format";

const NAVIGATION: Array<{ id: SectionId; label: string; icon: typeof LayoutDashboard; description: string }> = [
  { id: "overview", label: "Executive overview", icon: LayoutDashboard, description: "Portfolio and detection KPIs" },
  { id: "analytics", label: "Fraud analytics", icon: BarChart3, description: "EDA and statistical patterns" },
  { id: "explorer", label: "Transaction explorer", icon: FileSearch, description: "Search held-out predictions" },
  { id: "intelligence", label: "Fraud intelligence", icon: Sparkles, description: "Evidence-led findings" },
  { id: "models", label: "Model performance", icon: BrainCircuit, description: "Metrics and comparison" },
  { id: "methodology", label: "Methodology", icon: CircleHelp, description: "Workflow and limitations" },
  { id: "quality", label: "Data quality", icon: Database, description: "Cleaning and validation" },
];

const METHODS: Array<{ id: MethodId; label: string }> = [
  { id: "logistic_regression", label: "Class-weighted logistic ensemble" },
  { id: "isolation_forest", label: "Isolation Forest" },
  { id: "rule_based", label: "Transparent statistical rules" },
  { id: "logistic_baseline", label: "Balanced logistic baseline" },
];

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  const payload = await response.json() as { ok: boolean; data?: T; error?: string };
  if (!response.ok || !payload.ok || !payload.data) throw new Error(payload.error ?? `Request failed (${response.status})`);
  return payload.data;
}

export function TraceDashboard() {
  const [section, setSection] = useState<SectionId>("overview");
  const [method, setMethod] = useState<MethodId>("logistic_regression");
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const loadData = useCallback(async (selectedMethod: MethodId) => {
    setLoading(true);
    setError(null);
    try {
      const [summary, analytics, evaluation, quality, insights, models] = await Promise.all([
        fetchJson<SummaryData>(`/api/summary?method=${selectedMethod}`),
        fetchJson<Analytics>("/api/analytics"),
        fetchJson<Evaluation>("/api/evaluation"),
        fetchJson<DataQuality>("/api/data-quality"),
        fetchJson<Insights>("/api/insights"),
        fetchJson<Record<string, unknown>>("/api/models"),
      ]);
      setData({ summary, analytics, evaluation, quality, insights, models });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unknown API error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Initial data is fetched from an external HTTP API; state updates after the request starts.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData(method);
  }, [loadData, method]);
  useEffect(() => {
    const hash = window.location.hash.replace("#", "") as SectionId;
    // Synchronize client-only URL state after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (NAVIGATION.some((item) => item.id === hash)) setSection(hash);
    const onHashChange = () => {
      const next = window.location.hash.replace("#", "") as SectionId;
      if (NAVIGATION.some((item) => item.id === next)) setSection(next);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const navigate = (next: SectionId) => {
    setSection(next);
    setMobileOpen(false);
    window.history.pushState(null, "", `#${next}`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const sidebar = (
    <div className="flex h-full flex-col bg-[#0b1f33] text-white">
      <div className="flex h-[74px] items-center gap-3 border-b border-white/10 px-5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-500/15 text-teal-300 ring-1 ring-teal-300/20"><Crosshair size={23} /></span>
        {!sidebarCollapsed && <div><div className="text-lg font-extrabold tracking-[0.17em]">TRACE</div><div className="mt-0.5 text-[8px] font-semibold tracking-[0.13em] text-slate-400">SEE THE PATTERN. STOP THE FRAUD.</div></div>}
        <button className="ml-auto text-slate-400 hover:text-white lg:hidden" onClick={() => setMobileOpen(false)} aria-label="Close navigation"><X size={20} /></button>
      </div>
      <div className={`px-4 pb-2 pt-5 ${sidebarCollapsed ? "hidden" : ""}`}>
        <p className="px-3 text-[9px] font-bold uppercase tracking-[0.16em] text-slate-500">Intelligence workspace</p>
      </div>
      <nav className="scrollbar-thin flex-1 space-y-1 overflow-y-auto px-3 py-2" aria-label="TRACE sections">
        {NAVIGATION.map((item) => {
          const Icon = item.icon;
          return (
            <button key={item.id} className={`nav-item ${section === item.id ? "active" : ""} ${sidebarCollapsed ? "justify-center px-2" : ""}`} onClick={() => navigate(item.id)} title={item.label} aria-current={section === item.id ? "page" : undefined}>
              <Icon size={18} strokeWidth={1.8} className="shrink-0" />
              {!sidebarCollapsed && <span className="min-w-0"><span className="block">{item.label}</span><span className="mt-0.5 block truncate text-[10px] font-normal text-slate-500">{item.description}</span></span>}
            </button>
          );
        })}
      </nav>
      {!sidebarCollapsed && (
        <div className="m-3 rounded-xl border border-white/10 bg-white/[0.035] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-teal-300"><ShieldCheck size={15} /> Evidence first</div>
          <p className="mb-0 mt-2 text-[10px] leading-5 text-slate-400">Historical academic analysis. No live banking connection. Labels and predictions are explicitly separated.</p>
        </div>
      )}
      <button className="hidden h-11 items-center justify-center border-t border-white/10 text-slate-500 hover:text-white lg:flex" onClick={() => setSidebarCollapsed((value) => !value)} aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}>
        {sidebarCollapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
      </button>
    </div>
  );

  return (
    <div className="min-h-screen">
      <aside className={`fixed inset-y-0 left-0 z-40 hidden transition-all lg:block ${sidebarCollapsed ? "w-[76px]" : "w-[270px]"}`}>{sidebar}</aside>
      {mobileOpen && <div className="fixed inset-0 z-50 lg:hidden"><button className="absolute inset-0 bg-slate-950/55" onClick={() => setMobileOpen(false)} aria-label="Close menu overlay" /><aside className="relative h-full w-[270px] shadow-2xl">{sidebar}</aside></div>}
      <div className={`transition-all ${sidebarCollapsed ? "lg:pl-[76px]" : "lg:pl-[270px]"}`}>
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
          <div className="flex min-h-[68px] items-center gap-3 px-4 md:px-7">
            <button className="btn btn-secondary !px-2.5 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={18} /></button>
            <div className="hidden min-w-0 sm:block">
              <div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-emerald-500" /><span className="text-xs font-semibold text-slate-700">Analytics workspace</span></div>
              <p className="mb-0 mt-1 truncate text-[10px] text-slate-400">ULB dataset · Reproducible historical analysis</p>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <label className="hidden items-center gap-2 md:flex"><span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Detection</span>
                <select className="input !w-[245px] !py-2" value={method} onChange={(event) => setMethod(event.target.value as MethodId)} aria-label="Global detection method">
                  {METHODS.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}
                </select>
              </label>
              <button className="btn btn-secondary !px-2.5" onClick={() => void loadData(method)} disabled={loading} title="Refresh all analytics" aria-label="Refresh all analytics"><RefreshCw size={16} className={loading ? "animate-spin" : ""} /></button>
              <a className="btn btn-primary" href="/api/report" download><Download size={15} /><span className="hidden sm:inline">Report</span></a>
            </div>
          </div>
          <div className="border-t border-slate-100 px-4 py-2 md:hidden">
            <label className="label" htmlFor="mobile-method">Global detection method</label>
            <select id="mobile-method" className="input" value={method} onChange={(event) => setMethod(event.target.value as MethodId)}>{METHODS.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}</select>
          </div>
        </header>
        <main className="mx-auto max-w-[1700px] p-4 md:p-7">
          <div className="mb-5 flex items-center gap-2 text-[10px] text-slate-400"><Activity size={12} className="text-teal-600" /><span>TRACE / {NAVIGATION.find((item) => item.id === section)?.label}</span>{data?.summary.metadata.generatedAt && <span className="ml-auto hidden sm:inline">Pipeline generated {formatDateTime(data.summary.metadata.generatedAt)}</span>}</div>
          {loading && !data ? <DashboardSkeleton /> : error && !data ? <ErrorState message={error} onRetry={() => void loadData(method)} /> : data ? (
            <div className={loading ? "opacity-60 transition-opacity" : "transition-opacity"}>
              {section === "overview" && <OverviewSection data={data} method={method} onNavigate={navigate} />}
              {section === "analytics" && <AnalyticsSection data={data} />}
              {section === "explorer" && <ExplorerSection method={method} onMethodChange={setMethod} />}
              {section === "intelligence" && <IntelligenceSection data={data} />}
              {section === "models" && <ModelsSection data={data} method={method} onMethodChange={setMethod} />}
              {section === "methodology" && <MethodologySection data={data} />}
              {section === "quality" && <QualitySection data={data} />}
            </div>
          ) : null}
          <footer className="mt-9 flex flex-col gap-2 border-t border-slate-200 py-6 text-[10px] leading-5 text-slate-400 sm:flex-row sm:items-center sm:justify-between">
            <span>TRACE · Academic fraud intelligence · Source: ULB Machine Learning Group</span>
            <span>Model output is not proof of fraud. No invented customer, merchant, or location data.</span>
          </footer>
        </main>
      </div>
    </div>
  );
}