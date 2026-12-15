"use client";

import { AlertTriangle, CheckCircle2, Database, Download, FileCheck2, Fingerprint, Layers3, ListChecks, Rows3, ShieldCheck } from "lucide-react";
import { formatDateTime, formatNumber, formatRawPercent } from "@/lib/format";
import { Badge, Card, InfoNote, KpiCard, SectionHeading } from "../common";
import type { DashboardData } from "../dashboard-types";

export function QualitySection({ data }: { data: DashboardData }) {
  const { quality } = data;
  return (
    <div className="space-y-6">
      <SectionHeading eyebrow="Data quality" title="Validated from source to model" description="A reproducible data-quality record documents what changed, what was retained, and why. No records were removed simply because Amount matched or values were unusual." action={<><a className="btn btn-secondary" href="/api/export?type=quality" download><Download size={15} /> Quality JSON</a><a className="btn btn-primary" href="/api/export?type=evaluation" download><Download size={15} /> Evaluation JSON</a></>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Original rows" value={formatNumber(quality.originalRows)} detail={`${quality.originalColumns} analytical columns`} icon={Rows3} tone="navy" />
        <KpiCard label="Processed rows" value={formatNumber(quality.processedRows)} detail={`${formatNumber(quality.originalRows - quality.processedRows)} rows removed in total`} icon={Database} tone="teal" />
        <KpiCard label="Missing values" value={formatNumber(quality.missingValues)} detail="Across all required analytical columns" icon={FileCheck2} tone="green" />
        <KpiCard label="Duplicate rows" value={formatNumber(quality.duplicateRows)} detail={`${formatNumber(quality.fraudRowsRemovedAsExactDuplicates)} were labelled fraud`} icon={Layers3} tone="amber" />
        <KpiCard label="Invalid records" value={formatNumber(quality.invalidRecords)} detail="Negative values, bad Class, missing or non-finite" icon={ShieldCheck} tone="green" />
        <KpiCard label="Fraudulent" value={formatNumber(quality.fraudulentTransactions)} detail={`${formatRawPercent(quality.fraudPercentage)} of cleaned data`} icon={AlertTriangle} tone="red" />
        <KpiCard label="Legitimate" value={formatNumber(quality.legitimateTransactions)} detail={`${formatNumber(quality.legitimateToFraudRatio, 1)} per fraud case`} icon={CheckCircle2} tone="navy" />
        <KpiCard label="Class imbalance" value={`1 : ${formatNumber(quality.legitimateToFraudRatio, 0)}`} detail="Fraud : legitimate ratio representation" icon={ListChecks} tone="amber" />
      </div>

      <div className="grid gap-5 xl:grid-cols-5">
        <Card className="xl:col-span-3" title="Validation checks" subtitle="Automated checks run against the source and processed data">
          <div className="space-y-3">{quality.checks.map((check) => <div className="flex items-start gap-3 rounded-xl border border-slate-200 p-4" key={check.check}>{check.status === "pass" ? <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-emerald-600" /> : <AlertTriangle size={17} className="mt-0.5 shrink-0 text-amber-600" />}<div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-2"><p className="m-0 text-xs font-bold text-slate-700">{check.check}</p><Badge tone={check.status === "pass" ? "green" : "amber"}>{check.status === "pass" ? "Pass" : "Review"}</Badge></div><p className="mb-0 mt-1 text-[11px] leading-5 text-slate-500">{check.detail}</p></div></div>)}</div>
        </Card>
        <Card className="xl:col-span-2" title="Class distribution" subtitle="Ground truth after exact duplicates are removed">
          <div className="flex h-5 overflow-hidden rounded-full bg-slate-200"><div className="bg-rose-500" style={{ width: `${Math.max(quality.fraudPercentage, 0.7)}%` }} /><div className="flex-1 bg-slate-700" /></div>
          <div className="mt-4 space-y-3"><div className="flex items-center justify-between text-xs"><span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-rose-500" />Fraudulent</span><b>{formatNumber(quality.fraudulentTransactions)} · {formatRawPercent(quality.fraudPercentage)}</b></div><div className="flex items-center justify-between text-xs"><span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-slate-700" />Legitimate</span><b>{formatNumber(quality.legitimateTransactions)}</b></div></div>
          <div className="mt-5 rounded-xl bg-slate-50 p-4"><p className="m-0 text-[10px] font-bold uppercase tracking-wide text-slate-400">Before cleaning</p><p className="mb-0 mt-2 text-xs leading-5 text-slate-600">{formatNumber(quality.originalFraudulentTransactions)} fraud · {formatNumber(quality.originalLegitimateTransactions)} legitimate</p><p className="mb-0 mt-2 text-[10px] leading-5 text-slate-400">The duplicate policy removed {formatNumber(quality.fraudRowsRemovedAsExactDuplicates)} fraud rows. All counts reconcile explicitly.</p></div>
        </Card>
      </div>

      <Card title="Cleaning operations performed" subtitle="The policy is deterministic and reproducible"><ol className="m-0 grid gap-3 p-0 md:grid-cols-2">{quality.cleaningOperations.map((operation, index) => <li className="flex list-none gap-3 rounded-xl bg-slate-50 p-4 text-xs leading-5 text-slate-600" key={index}><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-teal-100 text-[10px] font-bold text-teal-800">{index + 1}</span>{operation}</li>)}</ol></Card>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Source provenance" subtitle="Original source and integrity fingerprint"><div className="space-y-1"><SourceRow label="Dataset" value={quality.source.name} /><SourceRow label="Publisher" value={quality.source.publisher} /><SourceRow label="Ground truth" value={quality.source.groundTruth} /><SourceRow label="Accessed" value={formatDateTime(quality.source.accessedAt)} /></div><div className="mt-4 rounded-xl bg-slate-50 p-4"><p className="m-0 flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-slate-400"><Fingerprint size={13} /> SHA-256</p><p className="mb-0 mt-2 break-all font-mono text-[9px] leading-4 text-slate-500">{quality.source.sha256}</p></div><a className="btn btn-secondary mt-4" href={quality.source.kaggleUrl} target="_blank" rel="noreferrer">Open original dataset source</a></Card>
        <Card title="Dataset limitations" subtitle="Constraints apply to every dashboard section"><div className="space-y-2">{quality.limitations.map((limitation, index) => <div className="flex gap-2 text-xs leading-5 text-slate-600" key={index}><InfoDot />{limitation}</div>)}</div><div className="mt-4"><InfoNote tone="amber">Synthetic references and model scores are generated fields. They are clearly labelled and never presented as bank data or ground truth.</InfoNote></div></Card>
      </div>

      <Card title="Column definitions" subtitle="30 predictors plus the Class target; Time, V1–V28, and Amount"><div className="table-wrap"><table className="trace-table"><thead><tr><th>Column</th><th>Type</th><th>Meaning and limitation</th></tr></thead><tbody>{quality.columns.map((column) => <tr key={column.name}><td className="font-mono text-[11px] font-bold">{column.name}</td><td><Badge tone="slate">{column.type}</Badge></td><td>{column.description}</td></tr>)}</tbody></table></div></Card>
    </div>
  );
}

function SourceRow({ label, value }: { label: string; value: string }) { return <div className="flex flex-col gap-1 border-b border-slate-100 py-2.5 sm:flex-row sm:justify-between sm:gap-4"><span className="text-xs text-slate-500">{label}</span><span className="text-xs font-semibold text-slate-700 sm:text-right">{value}</span></div>; }
function InfoDot() { return <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />; }