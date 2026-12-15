"use client";

import { useState } from "react";
import Image from "next/image";
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Download, FlaskConical, Info } from "lucide-react";
import { formatAmount, formatNumber, formatPValue, formatRawPercent } from "@/lib/format";
import { Card, InfoNote, MetricRow, SectionHeading } from "../common";
import type { DashboardData } from "../dashboard-types";

const NAVY = "#163d5c";
const TEAL = "#00a6a6";
const RED = "#d94b59";

export function AnalyticsSection({ data }: { data: DashboardData }) {
  const { analytics } = data;
  const [selectedFeature, setSelectedFeature] = useState(analytics.featureDistributions[0]?.feature ?? "");
  const featureDistribution = analytics.featureDistributions.find((item) => item.feature === selectedFeature) ?? analytics.featureDistributions[0];
  const histogram = analytics.amountHistogram.map((item) => ({ ...item, label: `${formatNumber(item.amountStart, 0)}–${formatNumber(item.amountEnd, 0)}` }));
  return (
    <div className="space-y-6">
      <SectionHeading
        eyebrow="Exploratory data analysis"
        title="Fraud analytics & statistical patterns"
        description="Calculated from the cleaned dataset using Pandas, NumPy, SciPy, and Scikit-learn. Interactive charts and downloadable static figures use the same source values."
        action={<a className="btn btn-secondary" href="/api/export?type=analytics" download><Download size={15} /> Analytics JSON</a>}
      />
      <InfoNote>Time spans {formatNumber(analytics.elapsedTimeSummary.min)}–{formatNumber(analytics.elapsedTimeSummary.max)} elapsed seconds from the first transaction. It is not a genuine timestamp; no midnight, weekday, merchant, or geography claim is valid.</InfoNote>
      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Transaction amount distribution" subtitle="Histogram on log1p(Amount), separated by actual Class label">
          <div className="h-[310px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={histogram} margin={{ top: 5, right: 8, left: 0, bottom: 5 }}>
                <CartesianGrid stroke="#edf2f7" vertical={false} />
                <XAxis dataKey="bin" tick={{ fontSize: 10 }} label={{ value: "Log-amount bin (hover for range)", position: "insideBottom", offset: -3, fontSize: 10, fill: "#627d98" }} />
                <YAxis tick={{ fontSize: 10 }} tickFormatter={(value) => formatNumber(Number(value))} width={58} />
                <Tooltip labelFormatter={(bin) => { const row = histogram.find((item) => item.bin === Number(bin)); return row ? `Amount ${row.label}` : `Bin ${bin}`; }} formatter={(value, name) => [formatNumber(Number(value)), name === "legitimate" ? "Legitimate" : "Fraudulent"]} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="legitimate" name="Legitimate" stackId="amount" fill={NAVY} />
                <Bar dataKey="fraud" name="Fraudulent" stackId="amount" fill={RED} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Fraud distribution across elapsed Time" subtitle="Equal-width elapsed-second intervals; bars show fraud rate and line shows fraud count">
          <div className="h-[310px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={analytics.elapsedTime} margin={{ top: 5, right: 5, left: 0, bottom: 5 }}>
                <CartesianGrid stroke="#edf2f7" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 8 }} interval={2} angle={-35} textAnchor="end" height={58} />
                <YAxis yAxisId="rate" tick={{ fontSize: 10 }} tickFormatter={(value) => `${value}%`} width={42} />
                <YAxis yAxisId="fraud" orientation="right" tick={{ fontSize: 10 }} width={35} />
                <Tooltip formatter={(value, name) => name === "Fraud rate" ? `${Number(value).toFixed(3)}%` : formatNumber(Number(value))} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar yAxisId="rate" dataKey="fraudRate" name="Fraud rate" fill="#7fd4d4" radius={[3, 3, 0, 0]} />
                <Line yAxisId="fraud" dataKey="fraud" name="Fraud cases" stroke={RED} dot={false} strokeWidth={2} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-5">
        <Card className="xl:col-span-2" title="Amount statistics by actual Class" subtitle="All values are actual dataset calculations">
          <div className="table-wrap">
            <table className="trace-table">
              <thead><tr><th>Statistic</th><th>All</th><th>Legitimate</th><th>Fraud</th></tr></thead>
              <tbody>{["count", "mean", "std", "min", "q25", "median", "q75", "q95", "q99", "max"].map((key) => <tr key={key}><td className="font-semibold capitalize">{key}</td><td>{key === "count" ? formatNumber(analytics.amountStatistics.all[key]) : formatAmount(analytics.amountStatistics.all[key])}</td><td>{key === "count" ? formatNumber(analytics.amountStatistics.legitimate[key]) : formatAmount(analytics.amountStatistics.legitimate[key])}</td><td>{key === "count" ? formatNumber(analytics.amountStatistics.fraud[key]) : formatAmount(analytics.amountStatistics.fraud[key])}</td></tr>)}</tbody>
            </table>
          </div>
          <div className="mt-4 rounded-xl bg-amber-50 p-4 text-xs leading-5 text-amber-900"><b>Outlier policy:</b> {analytics.amountOutliers.policy} {formatNumber(analytics.amountOutliers.count)} Amount outliers ({formatRawPercent(analytics.amountOutliers.percentage, 2)}) were identified using {analytics.amountOutliers.method}.</div>
        </Card>
        <Card className="xl:col-span-3" title="Important feature associations" subtitle="Point-biserial/Pearson correlation with Class; PCA direction is not a banking explanation">
          <div className="h-[370px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.topFeatures.slice(0, 12)} layout="vertical" margin={{ top: 0, right: 20, left: 15, bottom: 0 }}>
                <CartesianGrid stroke="#edf2f7" horizontal={false} />
                <XAxis type="number" domain={[-1, 1]} tick={{ fontSize: 10 }} />
                <YAxis type="category" dataKey="feature" tick={{ fontSize: 11 }} width={50} />
                <Tooltip formatter={(value, name, item) => [Number(value).toFixed(5), `${item.payload.direction} · p=${formatPValue(item.payload.pValue)}`]} />
                <Bar dataKey="correlation" radius={[0, 4, 4, 0]}>
                  {analytics.topFeatures.slice(0, 12).map((item) => <Cell key={item.feature} fill={item.correlation >= 0 ? RED : NAVY} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card title="Feature correlation heatmap" subtitle="Pearson correlation among the ten strongest Class-associated features plus Time, Amount, and Class" action={<span className="badge badge-slate">Interactive: hover cells</span>}>
        <CorrelationHeatmap labels={analytics.correlationMatrix.labels} values={analytics.correlationMatrix.values} />
      </Card>

      <Card title="Feature distribution explorer" subtitle="1st–99th percentile range; each bin shows actual fraud rate and transaction count" action={<select className="input !w-auto" value={selectedFeature} onChange={(event) => setSelectedFeature(event.target.value)} aria-label="Feature distribution">{analytics.featureDistributions.map((item) => <option key={item.feature} value={item.feature}>{item.feature}</option>)}</select>}>
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={featureDistribution?.bins ?? []} margin={{ top: 5, right: 5, left: 0, bottom: 5 }}>
              <CartesianGrid stroke="#edf2f7" vertical={false} />
              <XAxis dataKey="start" tick={{ fontSize: 9 }} tickFormatter={(value) => Number(value).toFixed(2)} />
              <YAxis yAxisId="count" tick={{ fontSize: 10 }} tickFormatter={(value) => formatNumber(Number(value))} width={55} />
              <YAxis yAxisId="rate" orientation="right" tick={{ fontSize: 10 }} tickFormatter={(value) => `${value}%`} width={42} />
              <Tooltip labelFormatter={(value) => `${featureDistribution?.feature} ≈ ${Number(value).toFixed(4)}`} formatter={(value, name) => name === "Fraud rate" ? `${Number(value).toFixed(3)}%` : formatNumber(Number(value))} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar yAxisId="count" dataKey="transactions" name="Transactions" fill="#bfd7e5" radius={[3, 3, 0, 0]} />
              <Line yAxisId="rate" dataKey="fraudRate" name="Fraud rate" stroke={RED} strokeWidth={2.5} dot={{ r: 2 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        {featureDistribution && <div className="mt-3 grid gap-3 sm:grid-cols-3"><MetricRow label="Feature" value={featureDistribution.feature} /><MetricRow label="Correlation" value={analytics.topFeatures.find((item) => item.feature === featureDistribution.feature)?.correlation.toFixed(5) ?? "—"} /><MetricRow label="Direction" value={analytics.topFeatures.find((item) => item.feature === featureDistribution.feature)?.direction ?? "—"} /></div>}
      </Card>

      <Card title="Statistical hypothesis tests" subtitle="Two-sided Mann–Whitney U tests compare fraud and legitimate distributions; statistical significance is not operational importance">
        <div className="table-wrap">
          <table className="trace-table">
            <thead><tr><th>Feature</th><th>Test</th><th>U statistic</th><th>p-value</th><th>Fraud n</th><th>Legitimate n</th></tr></thead>
            <tbody>{analytics.statisticalTests.map((test) => <tr key={test.feature}><td className="font-bold">{test.feature}</td><td>{test.test}</td><td>{formatNumber(test.statistic, 0)}</td><td>{formatPValue(test.pValue)}</td><td>{formatNumber(test.fraudSampleSize)}</td><td>{formatNumber(test.legitimateSampleSize)}</td></tr>)}</tbody>
          </table>
        </div>
      </Card>

      <div>
        <div className="mb-4"><h2 className="m-0 text-lg font-bold text-slate-800">Generated EDA figures</h2><p className="mb-0 mt-1 text-xs text-slate-500">Matplotlib and Seaborn PNGs generated by the reproducible Python pipeline.</p></div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {["class_distribution", "amount_distribution", "elapsed_time_distribution", "correlation_heatmap", "feature_importance", "model_comparison", "confusion_matrices"].map((name) => <a className="card card-hover block overflow-hidden" href={`/eda/${name}.png`} target="_blank" rel="noreferrer" key={name}><Image src={`/eda/${name}.png`} alt={`TRACE ${name.replaceAll("_", " ")}`} width={800} height={500} className="aspect-[16/10] h-auto w-full bg-white object-contain p-2" loading="lazy" /><span className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs font-semibold capitalize text-slate-600">{name.replaceAll("_", " ")} <Download size={13} /></span></a>)}
        </div>
      </div>
      <div className="flex items-start gap-2 text-[10px] leading-5 text-slate-400"><Info size={13} className="mt-1 shrink-0" /><span>V1–V28 are anonymized PCA components. Association does not establish causality or reveal the original banking meaning.</span></div>
      <FlaskConical className="hidden" />
    </div>
  );
}

function CorrelationHeatmap({ labels, values }: { labels: string[]; values: number[][] }) {
  const color = (value: number) => {
    const alpha = Math.min(0.9, Math.abs(value) * 0.82);
    return value >= 0 ? `rgba(217,75,89,${alpha})` : `rgba(22,61,92,${alpha})`;
  };
  return (
    <div className="scrollbar-thin overflow-x-auto pb-2">
      <div style={{ minWidth: `${105 + labels.length * 47}px` }}>
        <div className="grid" style={{ gridTemplateColumns: `92px repeat(${labels.length}, minmax(42px, 1fr))` }}>
          <div />
          {labels.map((label) => <div className="flex h-16 items-end justify-center pb-2 text-[9px] font-bold text-slate-500" key={label}><span className="origin-center -rotate-45">{label}</span></div>)}
          {labels.map((rowLabel, rowIndex) => [
            <div className="flex items-center pr-2 text-[10px] font-bold text-slate-600" key={`label-${rowLabel}`}>{rowLabel}</div>,
            ...labels.map((columnLabel, columnIndex) => {
              const value = values[rowIndex][columnIndex];
              return <div className="m-[1px] grid h-9 place-items-center rounded text-[8px] font-semibold" style={{ background: color(value), color: Math.abs(value) > 0.45 ? "white" : "#334e68" }} title={`${rowLabel} × ${columnLabel}: ${value.toFixed(5)}`} key={`${rowLabel}-${columnLabel}`}>{value.toFixed(2)}</div>;
            }),
          ])}
        </div>
      </div>
    </div>
  );
}