"use client";

import { AlertTriangle, ArrowDownRight, ArrowUpRight, BrainCircuit, Lightbulb, Radar, ShieldAlert, TrendingUp } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatNumber, formatPercent, formatRawPercent } from "@/lib/format";
import { Badge, Card, InfoNote, SectionHeading } from "../common";
import type { DashboardData } from "../dashboard-types";

export function IntelligenceSection({ data }: { data: DashboardData }) {
  const { insights, evaluation, analytics } = data;
  const comparison = Object.values(evaluation.methods).map((method) => ({ name: method.shortName, precision: method.metrics.precision, recall: method.metrics.recall, f1: method.metrics.f1 }));
  const isolation = evaluation.methods.isolation_forest;
  const rules = evaluation.methods.rule_based;
  return (
    <div className="space-y-6">
      <SectionHeading eyebrow="Fraud intelligence" title="Patterns, anomalies & decision intelligence" description="Findings are generated from actual feature distributions and held-out predictions. They prioritize investigation; they do not prove intent or establish causality." />
      <InfoNote><b>Evidence boundary:</b> V1–V28 are anonymized PCA components. TRACE does not invent merchant categories, customer profiles, countries, card numbers, or transaction locations.</InfoNote>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {insights.patterns.map((pattern, index) => <Card key={pattern.title} className="h-full"><div className="flex h-full flex-col"><span className="grid h-9 w-9 place-items-center rounded-xl bg-teal-50 text-teal-700">{index === 0 ? <TrendingUp size={18} /> : index === 1 ? <ShieldAlert size={18} /> : index === 2 ? <Radar size={18} /> : <AlertTriangle size={18} />}</span><h3 className="mb-0 mt-4 text-sm font-bold text-slate-800">{pattern.title}</h3><p className="mb-0 mt-2 text-xs leading-5 text-slate-600">{pattern.finding}</p><p className="mb-0 mt-3 border-t border-slate-100 pt-3 text-[10px] leading-5 text-slate-400">{pattern.evidence}</p></div></Card>)}
      </div>

      <div className="grid gap-5 xl:grid-cols-5">
        <Card className="xl:col-span-3" title="High-risk transaction characteristics" subtitle="Strongest absolute feature associations with actual fraud labels">
          <div className="table-wrap">
            <table className="trace-table">
              <thead><tr><th>Feature</th><th>Direction</th><th>Correlation</th><th>Fraud median</th><th>Legitimate median</th><th>Contrast</th></tr></thead>
              <tbody>{insights.highRiskCharacteristics.map((item) => <tr key={item.feature}><td className="font-bold">{item.feature}</td><td><Badge tone={item.direction === "Higher in fraud" ? "red" : "slate"}>{item.direction === "Higher in fraud" ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}{item.direction}</Badge></td><td className="font-mono text-[11px]">{item.correlation.toFixed(5)}</td><td>{item.fraudMedian.toFixed(4)}</td><td>{item.legitimateMedian.toFixed(4)}</td><td><div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-teal-500" style={{ width: `${Math.min(100, Math.abs(item.correlation) * 250)}%` }} /></div></td></tr>)}</tbody>
            </table>
          </div>
        </Card>
        <Card className="xl:col-span-2" title="Anomaly patterns" subtitle="Unsupervised and rule-based signals on the same test records">
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 p-4"><div className="flex items-center justify-between"><span className="flex items-center gap-2 text-xs font-bold text-slate-700"><Radar size={16} className="text-teal-600" /> Isolation Forest</span><Badge tone="teal">{formatNumber(isolation.metrics.flaggedCount)} flagged</Badge></div><p className="mb-0 mt-3 text-xs leading-5 text-slate-500">{formatPercent(isolation.metrics.recall)} recall · {formatPercent(isolation.metrics.precision)} precision · {formatNumber(isolation.metrics.falsePositives)} false positives.</p><p className="mb-0 mt-2 text-[10px] leading-4 text-slate-400">Anomaly scores rank unusual patterns; they are not calibrated probabilities.</p></div>
            <div className="rounded-xl border border-slate-200 p-4"><div className="flex items-center justify-between"><span className="flex items-center gap-2 text-xs font-bold text-slate-700"><ShieldAlert size={16} className="text-amber-600" /> Statistical rules</span><Badge tone="amber">{formatNumber(rules.metrics.flaggedCount)} flagged</Badge></div><p className="mb-0 mt-3 text-xs leading-5 text-slate-500">{formatPercent(rules.metrics.recall)} recall · {formatPercent(rules.metrics.precision)} precision · {formatNumber(rules.metrics.falsePositives)} false positives.</p><p className="mb-0 mt-2 text-[10px] leading-4 text-slate-400">{rules.description}</p></div>
            <div className="rounded-xl bg-slate-50 p-4"><p className="m-0 text-[10px] font-bold uppercase tracking-wide text-slate-400">Amount outlier context</p><p className="mb-0 mt-2 text-xs leading-5 text-slate-600">{formatNumber(analytics.amountOutliers.fraudCount)} fraud and {formatNumber(analytics.amountOutliers.legitimateCount)} legitimate rows fall outside the Tukey fences. Outliers were retained, not treated as errors.</p></div>
          </div>
        </Card>
      </div>

      <Card title="Detection method comparison" subtitle="Precision, recall, and F1 on identical held-out records; higher is not universally better without reviewing both error types">
        <div className="h-[330px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={comparison} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
              <CartesianGrid stroke="#edf2f7" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} />
              <YAxis domain={[0, 1]} tick={{ fontSize: 10 }} tickFormatter={(value) => `${Number(value) * 100}%`} />
              <Tooltip formatter={(value) => formatPercent(Number(value))} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="precision" name="Precision" fill="#00a6a6" radius={[4, 4, 0, 0]} />
              <Bar dataKey="recall" name="Recall" fill="#d94b59" radius={[4, 4, 0, 0]} />
              <Bar dataKey="f1" name="F1" fill="#163d5c" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Model findings" subtitle="Generated from the exported evaluation"><ul className="m-0 space-y-3 p-0">{insights.modelFindings.map((finding, index) => <li className="flex list-none gap-3 rounded-xl bg-slate-50 p-4 text-xs leading-5 text-slate-600" key={index}><BrainCircuit size={16} className="mt-0.5 shrink-0 text-teal-600" />{finding}</li>)}</ul></Card>
        <Card title="Business insights & controls" subtitle="Interpretation for an academic fraud-analytics workflow"><ul className="m-0 space-y-3 p-0">{insights.businessInsights.map((insight, index) => <li className="flex list-none gap-3 rounded-xl border border-slate-200 p-4 text-xs leading-5 text-slate-600" key={index}><Lightbulb size={16} className="mt-0.5 shrink-0 text-amber-500" />{insight}</li>)}</ul><div className="mt-4"><InfoNote tone="amber">A high model score is a review prioritization signal, not proof of fraud. Any real use would require current data, governance, human review, fairness testing, and ongoing drift monitoring.</InfoNote></div></Card>
      </div>
      <p className="m-0 text-[10px] text-slate-400">Generated from: {insights.generatedFrom} · Held-out fraud prevalence {formatRawPercent(evaluation.testFraud / evaluation.testRows * 100)}.</p>
    </div>
  );
}