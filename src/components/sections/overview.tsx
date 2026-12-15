"use client";

import { Activity, ArrowRight, BrainCircuit, CheckCircle2, Database, Flag, Gauge, ShieldAlert, Target, TrendingUp } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { MethodId } from "@/lib/types";
import { formatNumber, formatPercent, formatRawPercent } from "@/lib/format";
import { Badge, Card, InfoNote, KpiCard, MetricRow, SectionHeading, StatusPill } from "../common";
import type { DashboardData, SectionId } from "../dashboard-types";

const TEAL = "#00a6a6";
const NAVY = "#163d5c";
const RED = "#d94b59";

export function OverviewSection({ data, method, onNavigate }: { data: DashboardData; method: MethodId; onNavigate: (section: SectionId) => void }) {
  const { summary, analytics, evaluation } = data;
  const selected = evaluation.methods[method];
  const classData = analytics.classDistribution.map((item) => ({ ...item, fill: item.class === 1 ? RED : NAVY }));
  const amountBands = analytics.amountBands.map((item) => ({ ...item, fraudRatePercent: item.fraudRate }));
  return (
    <div className="space-y-6">
      <SectionHeading
        eyebrow="Executive overview"
        title="Fraud intelligence at a glance"
        description="Portfolio-level ground truth is shown separately from held-out detection performance. Filters change the detection method without mixing actual labels and predictions."
        action={<><button className="btn btn-secondary" onClick={() => onNavigate("analytics")}>Explore EDA <ArrowRight size={14} /></button><button className="btn btn-teal" onClick={() => onNavigate("explorer")}>Open transactions <ArrowRight size={14} /></button></>}
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Total transactions" value={formatNumber(summary.dataset.totalTransactions)} detail={`${formatNumber(summary.dataset.originalTransactions)} original rows after documented cleaning`} icon={Database} tone="navy" />
        <KpiCard label="Labelled fraud cases" value={formatNumber(summary.dataset.fraudulentTransactions)} detail={`${formatNumber(summary.dataset.legitimateTransactions)} legitimate transactions`} icon={ShieldAlert} tone="red" />
        <KpiCard label="Fraud percentage" value={formatRawPercent(summary.dataset.fraudPercentage)} detail={`1 fraud : ${formatNumber(summary.dataset.legitimateToFraudRatio, 1)} legitimate`} icon={Activity} tone="amber" />
        <KpiCard label="Flagged transactions" value={formatNumber(summary.detection.flaggedTransactions)} detail={`${formatRawPercent(summary.detection.flaggedRate, 3)} of ${formatNumber(summary.detection.testRows)} held-out records`} icon={Flag} tone="teal" />
        <KpiCard label="Detection model" value={selected.shortName} detail={selected.family} icon={BrainCircuit} tone="navy" />
        <KpiCard label="Model precision" value={formatPercent(summary.detection.precision)} detail={`${formatNumber(selected.metrics.truePositives)} TP · ${formatNumber(selected.metrics.falsePositives)} FP`} icon={Target} tone="green" />
        <KpiCard label="Model recall" value={formatPercent(summary.detection.recall)} detail={`${formatNumber(selected.metrics.falseNegatives)} fraudulent transactions missed`} icon={TrendingUp} tone={summary.detection.recall >= 0.85 ? "green" : "amber"} />
        <KpiCard label="Model F1-score" value={formatPercent(summary.detection.f1)} detail={`Accuracy ${formatPercent(selected.metrics.accuracy, 3)}`} icon={Gauge} tone="teal" />
      </div>

      <InfoNote>Evaluation scope: {evaluation.scope.toLowerCase()}. The full-dataset class counts include development and test records; flagged counts and all precision/recall figures are test-only. Transaction references are synthetic row references, not banking identifiers.</InfoNote>

      <div className="grid gap-5 xl:grid-cols-5">
        <Card className="xl:col-span-2" title="Fraud vs legitimate" subtitle="Ground-truth Class distribution after documented exact-duplicate removal">
          <div className="h-[275px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={classData} dataKey="count" nameKey="label" innerRadius={65} outerRadius={98} paddingAngle={3} strokeWidth={0}>
                  {classData.map((entry) => <Cell key={entry.label} fill={entry.fill} />)}
                </Pie>
                <Tooltip formatter={(value) => formatNumber(Number(value))} />
                <Legend verticalAlign="bottom" iconType="circle" />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {analytics.classDistribution.map((item) => <div className="rounded-xl bg-slate-50 p-3" key={item.class}><p className="m-0 text-[10px] uppercase tracking-wide text-slate-500">{item.label}</p><p className="mb-0 mt-1 text-lg font-bold text-slate-800">{formatRawPercent(item.percentage, 3)}</p></div>)}
          </div>
        </Card>

        <Card className="xl:col-span-3" title="Amount bands and fraud rate" subtitle="Real Amount values; overlapping distributions mean Amount alone is not proof of fraud">
          <div className="h-[330px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={amountBands} margin={{ top: 8, right: 5, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#edf2f7" vertical={false} />
                <XAxis dataKey="band" tick={{ fontSize: 10, fill: "#627d98" }} interval={0} angle={-28} textAnchor="end" height={55} />
                <YAxis yAxisId="count" tick={{ fontSize: 10, fill: "#627d98" }} tickFormatter={(value) => formatNumber(Number(value))} width={58} />
                <YAxis yAxisId="rate" orientation="right" tick={{ fontSize: 10, fill: "#d94b59" }} tickFormatter={(value) => `${value}%`} width={45} />
                <Tooltip formatter={(value, name) => name === "Fraud rate" ? `${Number(value).toFixed(3)}%` : formatNumber(Number(value))} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar yAxisId="count" dataKey="transactions" name="Transactions" fill="#bfd7e5" radius={[4, 4, 0, 0]} />
                <Line yAxisId="rate" dataKey="fraudRatePercent" name="Fraud rate" stroke={RED} strokeWidth={2.5} dot={{ r: 2.5 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <Card title="Selected method: confusion matrix" subtitle={`${selected.name} · ${evaluation.testRows.toLocaleString()} identical test records`}>
          <div className="grid grid-cols-2 gap-3">
            <ConfusionCell label="True negatives" value={selected.metrics.trueNegatives} tone="slate" />
            <ConfusionCell label="False positives" value={selected.metrics.falsePositives} tone="amber" />
            <ConfusionCell label="False negatives" value={selected.metrics.falseNegatives} tone="red" />
            <ConfusionCell label="True positives" value={selected.metrics.truePositives} tone="green" />
          </div>
          <div className="mt-4"><MetricRow label="Specificity" value={formatPercent(selected.metrics.specificity)} /><MetricRow label="False positive rate" value={formatPercent(selected.metrics.falsePositiveRate)} /><MetricRow label="Balanced accuracy" value={formatPercent(selected.metrics.balancedAccuracy)} /></div>
        </Card>
        <Card title="Acceptance target assessment" subtitle="Targets are evaluated, never forced or fabricated" className="xl:col-span-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <TargetRow label="Three detection approaches" actual={`${evaluation.acceptance.approachCount} implemented`} met={evaluation.acceptance.approachTargetMet} />
            <TargetRow label="Recall ≥ 85%" actual={formatPercent(selected.metrics.recall)} met={evaluation.acceptance.recallTargetMet} />
            <TargetRow label="Precision ≥ 10%" actual={formatPercent(selected.metrics.precision)} met={evaluation.acceptance.precisionTargetMet} />
            <TargetRow label="FP reduction ≥ 40% with recall ≥ 85%" actual={`${formatNumber(evaluation.acceptance.falsePositiveReductionPercent, 2)}%`} met={evaluation.acceptance.falsePositiveReductionTargetMet} />
          </div>
          <div className="mt-4"><InfoNote tone="amber">{evaluation.acceptance.note} The false-positive reduction figure compares the tuned logistic ensemble with the balanced logistic baseline on the same test records.</InfoNote></div>
        </Card>
      </div>
    </div>
  );
}

function ConfusionCell({ label, value, tone }: { label: string; value: number; tone: "slate" | "amber" | "red" | "green" }) {
  const tones = { slate: "bg-slate-50 text-slate-800", amber: "bg-amber-50 text-amber-800", red: "bg-rose-50 text-rose-800", green: "bg-emerald-50 text-emerald-800" };
  return <div className={`rounded-xl p-4 ${tones[tone]}`}><p className="m-0 text-[10px] font-semibold uppercase tracking-wide opacity-70">{label}</p><p className="mb-0 mt-1 text-xl font-bold">{formatNumber(value)}</p></div>;
}

function TargetRow({ label, actual, met }: { label: string; actual: string; met: boolean }) {
  return <div className="rounded-xl border border-slate-200 p-4"><div className="flex items-start justify-between gap-2"><p className="m-0 text-xs font-semibold text-slate-700">{label}</p><StatusPill met={met} /></div><p className="mb-0 mt-3 text-lg font-bold text-slate-900">{actual}</p>{met ? <CheckCircle2 size={15} className="mt-2 text-emerald-500" /> : <p className="mb-0 mt-2 text-[10px] leading-4 text-amber-700">Reported honestly on the untouched test set.</p>}</div>;
}