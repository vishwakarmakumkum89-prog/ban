"use client";

import { Activity, BarChart3, BrainCircuit, Download, Layers3, Target } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { MethodId } from "@/lib/types";
import { formatNumber, formatPercent } from "@/lib/format";
import { Badge, Card, InfoNote, MetricRow, SectionHeading, StatusPill } from "../common";
import type { DashboardData } from "../dashboard-types";

export function ModelsSection({ data, method, onMethodChange }: { data: DashboardData; method: MethodId; onMethodChange: (method: MethodId) => void }) {
  const { evaluation } = data;
  const selected = evaluation.methods[method];
  const m = selected.metrics;
  const comparison = Object.values(evaluation.methods).map((item) => ({ name: item.shortName, falsePositives: item.metrics.falsePositives, falseNegatives: item.metrics.falseNegatives, precision: item.metrics.precision, recall: item.metrics.recall, f1: item.metrics.f1 }));
  return (
    <div className="space-y-6">
      <SectionHeading eyebrow="Model performance" title="Evaluation without hidden trade-offs" description={`All approaches are scored on ${formatNumber(evaluation.testRows)} identical held-out records containing ${formatNumber(evaluation.testFraud)} actual fraud cases. Actual Class labels are ground truth; model outputs are predictions.`} action={<a className="btn btn-secondary" href="/api/export?type=model-comparison" download><Download size={15} /> Comparison CSV</a>} />
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {Object.values(evaluation.methods).map((item) => <button className={`card p-4 text-left transition-all ${method === item.id ? "ring-2 ring-teal-500" : "card-hover"}`} onClick={() => onMethodChange(item.id)} key={item.id}><div className="flex items-start justify-between gap-2"><span className="grid h-9 w-9 place-items-center rounded-xl bg-slate-100 text-slate-600"><BrainCircuit size={17} /></span>{method === item.id && <Badge tone="teal">Selected</Badge>}</div><h3 className="mb-0 mt-3 text-xs font-bold text-slate-800">{item.shortName}</h3><p className="mb-0 mt-1 text-[10px] text-slate-400">{item.family}</p><div className="mt-3 flex gap-3 text-[10px]"><span>P <b>{formatPercent(item.metrics.precision, 1)}</b></span><span>R <b>{formatPercent(item.metrics.recall, 1)}</b></span><span>F1 <b>{formatPercent(item.metrics.f1, 1)}</b></span></div></button>)}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Precision" value={formatPercent(m.precision)} detail="Flagged records that are actual fraud" icon={Target} />
        <MetricCard label="Recall / sensitivity" value={formatPercent(m.recall)} detail="Actual fraud cases detected" icon={Activity} />
        <MetricCard label="F1-score" value={formatPercent(m.f1)} detail="Harmonic mean of precision and recall" icon={BarChart3} />
        <MetricCard label="Accuracy" value={formatPercent(m.accuracy, 3)} detail="Can be misleading under imbalance" icon={Layers3} />
      </div>

      <div className="grid gap-5 xl:grid-cols-5">
        <Card className="xl:col-span-2" title={`${selected.shortName} confusion matrix`} subtitle="Rows are actual Class; model output determines flagged/clear">
          <div className="grid grid-cols-[76px_1fr_1fr] gap-2 text-center">
            <div />
            <div className="pb-1 text-[9px] font-bold uppercase tracking-wide text-slate-400">Predicted clear</div>
            <div className="pb-1 text-[9px] font-bold uppercase tracking-wide text-slate-400">Predicted fraud</div>
            <div className="flex items-center text-left text-[9px] font-bold uppercase tracking-wide text-slate-400">Actual legitimate</div>
            <MatrixValue value={m.trueNegatives} label="True negative" tone="slate" />
            <MatrixValue value={m.falsePositives} label="False positive" tone="amber" />
            <div className="flex items-center text-left text-[9px] font-bold uppercase tracking-wide text-slate-400">Actual fraud</div>
            <MatrixValue value={m.falseNegatives} label="False negative" tone="red" />
            <MatrixValue value={m.truePositives} label="True positive" tone="green" />
          </div>
          <div className="mt-4"><MetricRow label="Specificity" value={formatPercent(m.specificity)} /><MetricRow label="False positive rate" value={formatPercent(m.falsePositiveRate)} /><MetricRow label="Balanced accuracy" value={formatPercent(m.balancedAccuracy)} /><MetricRow label="Flagged rate" value={formatPercent(m.flaggedRate)} /></div>
        </Card>
        <Card className="xl:col-span-3" title="Error burden comparison" subtitle="False positives create review load; false negatives are missed fraud">
          <div className="h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparison} margin={{ top: 5, right: 5, left: 0, bottom: 5 }}>
                <CartesianGrid stroke="#edf2f7" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 9 }} />
                <YAxis tick={{ fontSize: 10 }} tickFormatter={(value) => formatNumber(Number(value))} width={50} />
                <Tooltip formatter={(value) => formatNumber(Number(value))} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="falsePositives" name="False positives" fill="#d69e2e" radius={[4, 4, 0, 0]} />
                <Bar dataKey="falseNegatives" name="False negatives" fill="#d94b59" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Selected method specification" subtitle="Parameters and validation-derived operating policy">
          <div className="mb-4 flex flex-wrap gap-2"><Badge tone="slate">{selected.family}</Badge><Badge tone={selected.probabilityOutput ? "teal" : "amber"}>{selected.probabilityOutput ? "Calibrated probability output" : "Score is not a probability"}</Badge></div>
          <p className="text-xs leading-6 text-slate-600">{selected.description}</p>
          <div className="mt-3 rounded-xl bg-slate-50 p-4">{Object.entries(selected.parameters).map(([key, value]) => <MetricRow key={key} label={key.replace(/([A-Z])/g, " $1")} value={Array.isArray(value) ? value.join(", ") : String(value)} />)}</div>
          {method === "logistic_regression" && <div className="mt-4 space-y-3"><InfoNote><b>Selection policy:</b> {evaluation.modelSelection.thresholdSelection.policy}</InfoNote><InfoNote><b>Leakage control:</b> {evaluation.modelSelection.leakageControl}</InfoNote></div>}
        </Card>
        <Card title="What the metrics mean" subtitle="Fraud-specific interpretation">
          <div className="space-y-3">{Object.entries(evaluation.interpretation).map(([key, value]) => <div className="rounded-xl border border-slate-200 p-4" key={key}><p className="m-0 text-xs font-bold capitalize text-slate-700">{key.replace(/([A-Z])/g, " $1")}</p><p className="mb-0 mt-1.5 text-xs leading-5 text-slate-500">{value}</p></div>)}</div>
        </Card>
      </div>

      {method === "logistic_regression" && <>
        <div className="grid gap-5 xl:grid-cols-2">
          <Card title="Precision–recall curve" subtitle={`Average precision ${formatPercent(m.averagePrecision ?? 0)} · threshold-independent test diagnostic`}>
            <div className="h-[285px]"><ResponsiveContainer width="100%" height="100%"><LineChart data={evaluation.curves.precisionRecall}><CartesianGrid stroke="#edf2f7" /><XAxis dataKey="recall" type="number" domain={[0, 1]} tick={{ fontSize: 10 }} tickFormatter={(value) => Number(value).toFixed(1)} /><YAxis domain={[0, 1]} tick={{ fontSize: 10 }} /><Tooltip formatter={(value) => formatPercent(Number(value))} labelFormatter={(value) => `Recall ${Number(value).toFixed(3)}`} /><Line dataKey="precision" stroke="#00a6a6" dot={false} strokeWidth={2.5} /></LineChart></ResponsiveContainer></div>
          </Card>
          <Card title="ROC curve" subtitle={`ROC AUC ${formatPercent(m.rocAuc ?? 0)} · accuracy alone is not sufficient under imbalance`}>
            <div className="h-[285px]"><ResponsiveContainer width="100%" height="100%"><LineChart data={evaluation.curves.roc}><CartesianGrid stroke="#edf2f7" /><XAxis dataKey="falsePositiveRate" type="number" domain={[0, 1]} tick={{ fontSize: 10 }} tickFormatter={(value) => Number(value).toFixed(1)} /><YAxis domain={[0, 1]} tick={{ fontSize: 10 }} /><Tooltip formatter={(value) => formatPercent(Number(value))} labelFormatter={(value) => `FPR ${Number(value).toFixed(3)}`} /><Line dataKey="truePositiveRate" stroke="#163d5c" dot={false} strokeWidth={2.5} /></LineChart></ResponsiveContainer></div>
          </Card>
        </div>
        <Card title="Logistic threshold sensitivity" subtitle="Descriptive post-evaluation curve only; the production threshold was selected on development predictions, not by optimizing this test curve">
          <div className="h-[300px]"><ResponsiveContainer width="100%" height="100%"><LineChart data={evaluation.curves.thresholds}><CartesianGrid stroke="#edf2f7" vertical={false} /><XAxis dataKey="threshold" tick={{ fontSize: 10 }} /><YAxis domain={[0, 1]} tick={{ fontSize: 10 }} tickFormatter={(value) => `${Number(value) * 100}%`} /><Tooltip formatter={(value, name) => name === "False positives" ? formatNumber(Number(value)) : formatPercent(Number(value))} /><Legend wrapperStyle={{ fontSize: 11 }} /><Line dataKey="precision" name="Precision" stroke="#00a6a6" dot={false} /><Line dataKey="recall" name="Recall" stroke="#d94b59" dot={false} /><Line dataKey="f1" name="F1" stroke="#163d5c" dot={false} /></LineChart></ResponsiveContainer></div>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500"><Badge tone="teal">Selected threshold {formatPercent(Number(evaluation.modelSelection.thresholdSelection.threshold), 2)}</Badge><span>Development selection recall {formatPercent(evaluation.modelSelection.thresholdSelection.recall)} · precision {formatPercent(evaluation.modelSelection.thresholdSelection.precision)}</span></div>
        </Card>
        <Card title="Standardized logistic coefficients" subtitle="Positive coefficients increase fraud probability; coefficients describe model association, not causation">
          <div className="h-[430px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={evaluation.logisticFeatureImportance.slice(0, 15)} layout="vertical" margin={{ left: 15, right: 20 }}><CartesianGrid stroke="#edf2f7" horizontal={false} /><XAxis type="number" tick={{ fontSize: 10 }} /><YAxis type="category" dataKey="feature" tick={{ fontSize: 10 }} width={55} /><Tooltip formatter={(value) => Number(value).toFixed(6)} /><Bar dataKey="coefficient" radius={[0, 4, 4, 0]}>{evaluation.logisticFeatureImportance.slice(0, 15).map((item) => <Cell key={item.feature} fill={item.coefficient >= 0 ? "#d94b59" : "#163d5c"} />)}</Bar></BarChart></ResponsiveContainer></div>
        </Card>
      </>}

      <Card title="Acceptance criteria assessment" subtitle="Targets are not guaranteed results; all outcomes are test-set facts">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <AcceptanceCard label="Approaches" target="At least 3" actual={`${evaluation.acceptance.approachCount}`} met={evaluation.acceptance.approachTargetMet} />
          <AcceptanceCard label="Recall" target="≥ 85%" actual={formatPercent(evaluation.methods.logistic_regression.metrics.recall)} met={evaluation.acceptance.recallTargetMet} />
          <AcceptanceCard label="Precision" target="≥ 10%" actual={formatPercent(evaluation.methods.logistic_regression.metrics.precision)} met={evaluation.acceptance.precisionTargetMet} />
          <AcceptanceCard label="FP reduction vs baseline" target="≥ 40% with recall ≥ 85%" actual={`${evaluation.acceptance.falsePositiveReductionPercent.toFixed(2)}%`} met={evaluation.acceptance.falsePositiveReductionTargetMet} />
        </div>
        <div className="mt-4"><InfoNote tone="amber">{evaluation.acceptance.note} Baseline recall is {formatPercent(evaluation.methods.logistic_baseline.metrics.recall)} with {formatNumber(evaluation.methods.logistic_baseline.metrics.falsePositives)} false positives. The FP reduction percentage alone does not satisfy the joint recall condition.</InfoNote></div>
      </Card>
    </div>
  );
}

function MetricCard({ label, value, detail, icon: Icon }: { label: string; value: string; detail: string; icon: typeof Activity }) { return <div className="card p-5"><div className="flex items-center justify-between"><p className="m-0 text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}</p><Icon size={17} className="text-teal-600" /></div><p className="mb-0 mt-2 text-2xl font-bold text-slate-900">{value}</p><p className="mb-0 mt-2 text-[10px] leading-4 text-slate-400">{detail}</p></div>; }
function MatrixValue({ value, label, tone }: { value: number; label: string; tone: "slate" | "amber" | "red" | "green" }) { const tones = { slate: "bg-slate-100 text-slate-800", amber: "bg-amber-100 text-amber-900", red: "bg-rose-100 text-rose-900", green: "bg-emerald-100 text-emerald-900" }; return <div className={`rounded-xl p-4 ${tones[tone]}`}><p className="m-0 text-xl font-bold">{formatNumber(value)}</p><p className="mb-0 mt-1 text-[9px] font-semibold uppercase tracking-wide opacity-70">{label}</p></div>; }
function AcceptanceCard({ label, target, actual, met }: { label: string; target: string; actual: string; met: boolean }) { return <div className="rounded-xl border border-slate-200 p-4"><div className="flex items-center justify-between gap-2"><p className="m-0 text-xs font-bold text-slate-700">{label}</p><StatusPill met={met} /></div><p className="mb-0 mt-3 text-xl font-bold text-slate-900">{actual}</p><p className="mb-0 mt-1 text-[10px] text-slate-400">Target {target}</p></div>; }