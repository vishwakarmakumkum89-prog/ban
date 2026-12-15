import type { LucideIcon } from "lucide-react";
import { AlertTriangle, Inbox, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";

export function Card({ title, subtitle, action, children, className = "" }: { title?: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && (
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
          <div>
            {title && <h3 className="m-0 text-sm font-bold text-slate-800">{title}</h3>}
            {subtitle && <p className="mb-0 mt-1 text-xs leading-5 text-slate-500">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function SectionHeading({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-end">
      <div>
        {eyebrow && <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-teal-700">{eyebrow}</p>}
        <h1 className="m-0 text-2xl font-bold tracking-tight text-slate-900 md:text-[28px]">{title}</h1>
        <p className="mb-0 mt-2 max-w-3xl text-sm leading-6 text-slate-500">{description}</p>
      </div>
      {action && <div className="flex shrink-0 flex-wrap gap-2">{action}</div>}
    </div>
  );
}

export function KpiCard({ label, value, detail, icon: Icon, tone = "teal" }: { label: string; value: string; detail: string; icon: LucideIcon; tone?: "teal" | "red" | "navy" | "amber" | "green" }) {
  const tones = {
    teal: "bg-teal-50 text-teal-700",
    red: "bg-rose-50 text-rose-700",
    navy: "bg-slate-100 text-slate-700",
    amber: "bg-amber-50 text-amber-700",
    green: "bg-emerald-50 text-emerald-700",
  };
  return (
    <div className="card card-hover p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="m-0 text-[11px] font-bold uppercase tracking-[0.06em] text-slate-500">{label}</p>
          <p className="mb-0 mt-2 truncate text-[26px] font-bold tracking-tight text-slate-900">{value}</p>
        </div>
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${tones[tone]}`}><Icon size={19} strokeWidth={1.9} /></span>
      </div>
      <p className="mb-0 mt-3 text-xs leading-5 text-slate-500">{detail}</p>
    </div>
  );
}

export function Badge({ children, tone = "slate" }: { children: ReactNode; tone?: "teal" | "red" | "slate" | "amber" | "green" }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function InfoNote({ children, tone = "teal" }: { children: ReactNode; tone?: "teal" | "amber" }) {
  return (
    <div className={`flex gap-3 rounded-xl border p-4 text-xs leading-5 ${tone === "amber" ? "border-amber-200 bg-amber-50 text-amber-900" : "border-teal-200 bg-teal-50 text-teal-950"}`}>
      <AlertTriangle className={`mt-0.5 shrink-0 ${tone === "amber" ? "text-amber-600" : "text-teal-600"}`} size={16} />
      <div>{children}</div>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="grid min-h-[50vh] place-items-center">
      <div className="card max-w-lg p-8 text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-rose-50 text-rose-600"><AlertTriangle size={24} /></span>
        <h2 className="mb-2 mt-4 text-lg font-bold">TRACE data could not be loaded</h2>
        <p className="text-sm leading-6 text-slate-500">{message}</p>
        <button className="btn btn-primary mx-auto mt-4" onClick={onRetry}><RefreshCw size={15} /> Retry</button>
      </div>
    </div>
  );
}

export function EmptyState({ title = "No matching records", description = "Adjust the filters to broaden the result set." }: { title?: string; description?: string }) {
  return (
    <div className="grid place-items-center px-5 py-14 text-center">
      <span className="grid h-11 w-11 place-items-center rounded-full bg-slate-100 text-slate-500"><Inbox size={21} /></span>
      <h3 className="mb-1 mt-3 text-sm font-bold text-slate-700">{title}</h3>
      <p className="m-0 max-w-sm text-xs leading-5 text-slate-500">{description}</p>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-label="Loading TRACE analytics">
      <div className="skeleton h-9 w-64" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 8 }).map((_, index) => <div className="skeleton h-32" key={index} />)}</div>
      <div className="grid gap-5 xl:grid-cols-2"><div className="skeleton h-80" /><div className="skeleton h-80" /></div>
    </div>
  );
}

export function MetricRow({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-slate-100 py-2.5 last:border-0">
      <span className="text-xs text-slate-500">{label}</span>
      <span className="text-right text-xs font-bold text-slate-800">{value}{sub && <span className="ml-1 font-normal text-slate-400">{sub}</span>}</span>
    </div>
  );
}

export function StatusPill({ met, trueLabel = "Target met", falseLabel = "Target missed" }: { met: boolean; trueLabel?: string; falseLabel?: string }) {
  return <Badge tone={met ? "green" : "amber"}>{met ? trueLabel : falseLabel}</Badge>;
}