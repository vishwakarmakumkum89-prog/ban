"use client";

import { ArrowRight, BookOpen, Braces, CheckCircle2, ChevronRight, Database, FileCode2, GitBranch, Layers3, Route, Server, ShieldCheck, Table2, Workflow } from "lucide-react";
import type { Analytics } from "@/lib/types";
import { formatNumber } from "@/lib/format";
import { Card, InfoNote, MetricRow, SectionHeading } from "../common";
import type { DashboardData } from "../dashboard-types";

const WORKFLOW = ["Dataset", "Cleaning", "EDA", "Feature Processing", "Model Training", "Fraud Detection", "Evaluation", "Dashboard"];

export function MethodologySection({ data }: { data: DashboardData }) {
  const { analytics, evaluation, quality } = data;
  return (
    <div className="space-y-6">
      <SectionHeading eyebrow="Methodology" title="Reproducible analytics, end to end" description="Every stage is traceable from the source CSV to exported model predictions and the interactive dashboard. The academic design favors transparent calculations over black-box claims." />
      <Card title="TRACE workflow" subtitle="The same pipeline powers the API, static EDA figures, Power BI exports, and academic report">
        <div className="grid gap-2 md:grid-cols-4 xl:grid-cols-8">{WORKFLOW.map((step, index) => <div className="relative rounded-xl border border-slate-200 bg-slate-50 p-4 text-center" key={step}><span className="mx-auto grid h-8 w-8 place-items-center rounded-full bg-teal-600 text-xs font-bold text-white">{index + 1}</span><p className="mb-0 mt-2 text-[11px] font-bold text-slate-700">{step}</p>{index < WORKFLOW.length - 1 && <ChevronRight size={15} className="absolute -right-2 top-1/2 z-10 hidden -translate-y-1/2 text-slate-300 xl:block" />}</div>)}</div>
      </Card>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="1. Dataset source & authenticity" subtitle="European credit-card transactions from September 2013">
          <div className="space-y-3 text-xs leading-6 text-slate-600"><p><b>Publisher:</b> {quality.source.publisher}</p><p><b>Source:</b> <a className="font-semibold text-teal-700 underline" href={quality.source.kaggleUrl} target="_blank" rel="noreferrer">Kaggle dataset page</a></p><p><b>Original structure:</b> {formatNumber(quality.originalRows)} rows × {quality.originalColumns} columns; {formatNumber(quality.originalFraudulentTransactions)} fraud and {formatNumber(quality.originalLegitimateTransactions)} legitimate.</p><p><b>Ground truth:</b> {quality.source.groundTruth}</p><p><b>SHA-256:</b> <code className="break-all rounded bg-slate-100 px-1.5 py-1 text-[9px]">{quality.source.sha256}</code></p></div>
        </Card>
        <Card title="2. Cleaning & preprocessing" subtitle="Reproducible, documented transformations"><ul className="m-0 space-y-2 p-0">{quality.cleaningOperations.map((operation, index) => <li className="flex list-none gap-2 text-xs leading-5 text-slate-600" key={index}><CheckCircle2 size={14} className="mt-0.5 shrink-0 text-teal-600" />{operation}</li>)}</ul><div className="mt-4"><MetricRow label="Missing cells" value={formatNumber(quality.missingValues)} /><MetricRow label="Exact duplicates removed" value={formatNumber(quality.duplicateRows)} /><MetricRow label="Invalid records" value={formatNumber(quality.invalidRecords)} /></div></Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <Card title="3. Exploratory analysis" subtitle="Pandas, NumPy, SciPy, Matplotlib, Seaborn"><div className="space-y-3 text-xs leading-5 text-slate-600"><p>Class distribution and imbalance</p><p>Amount and elapsed-Time distributions</p><p>Fraud/legitimate statistical summaries</p><p>Pearson and point-biserial associations</p><p>Mann–Whitney U distribution tests</p><p>Tukey outlier exploration without deletion</p><p>Feature correlation and conditional fraud rates</p></div></Card>
        <Card title="4. Split & leakage controls" subtitle={String(analytics.split.strategy)}><MetricRow label="Development fit rows" value={formatNumber(Number(analytics.split.developmentFitRows))} /><MetricRow label="Validation rows" value={formatNumber(Number(analytics.split.validationRows))} /><MetricRow label="Held-out test rows" value={formatNumber(Number(analytics.split.testRows))} /><MetricRow label="Test fraud cases" value={formatNumber(Number(analytics.split.testFraud))} /><p className="mb-0 mt-4 text-xs leading-5 text-slate-500">{evaluation.modelSelection.leakageControl}</p></Card>
        <Card title="5. Feature processing" subtitle="Numeric features only"><p className="text-xs leading-5 text-slate-600">Time, Amount, and V1–V28 are supplied to the models. Logistic models use StandardScaler fitted within development folds. Isolation Forest uses the same feature set and a separate development-fitted scaler.</p><InfoNote>No test labels are used to fit scalers, select class weights, construct rule thresholds, or choose the logistic operating threshold.</InfoNote></Card>
      </div>

      <Card title="6. Detection approaches & evaluation" subtitle="Independent approaches compared on the same held-out records">
        <div className="grid gap-4 xl:grid-cols-3">
          <MethodExplanation number="A" title="Transparent statistical rules" text="Amount boundaries are quantiles of development legitimate transactions. Robust feature boundaries use development medians and IQR. Validation chooses among a small documented candidate set." />
          <MethodExplanation number="B" title="Isolation Forest" text="220 isolation trees learn unusual multivariate patterns without using Class in the fit. Contamination is fixed at 0.005; anomaly scores are not probabilities." />
          <MethodExplanation number="C" title="Class-weighted Logistic Regression" text="A five-fold class-weighted logistic ensemble outputs mean fraud probability. The threshold is selected on out-of-fold development predictions with a recall safety margin." />
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">{["TP / FP / FN / TN", "Accuracy", "Precision", "Recall", "F1-score", "Specificity", "False positive rate"].map((metric) => <div className="rounded-lg bg-slate-50 p-3 text-center text-[10px] font-semibold text-slate-600" key={metric}>{metric}</div>)}</div>
      </Card>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Reproduce the pipeline" subtitle="Commands run from the project root"><div className="space-y-3"><CodeBlock code="python -m venv .venv\nsource .venv/bin/activate\npip install -r requirements.txt" /><CodeBlock code="python scripts/download_data.py\npython scripts/trace_pipeline.py" /><CodeBlock code="uvicorn backend.app.main:app --host 0.0.0.0 --port 8000" /><CodeBlock code="npm install\nnpm run dev" /></div></Card>
        <Card title="Reporting, database & deployment" subtitle="Integrated preview plus portable academic assets"><div className="space-y-3"><ArchitectureRow icon={Server} title="Arena / Next.js runtime" text="Next.js route handlers serve the same artifacts for a single-service preview. /index.html redirects to /; /api requests stay on API routes." /><ArchitectureRow icon={Braces} title="FastAPI split service" text="backend/app/main.py exposes equivalent endpoints for local or split deployment. CORS origins are environment-configurable." /><ArchitectureRow icon={Table2} title="Oracle SQL" text="oracle/schema.sql and oracle/analytics.sql define the schema, validation, and analytical queries. A SQL*Loader control file is included." /><ArchitectureRow icon={FileCode2} title="Power BI" text="powerbi/data contains real CSV/JSON exports and powerbi/README.md contains the report build steps and metric definitions." /></div></Card>
      </div>

      <Card title="Limitations that constrain interpretation"><div className="grid gap-3 md:grid-cols-2">{quality.limitations.map((limitation, index) => <div className="flex gap-3 rounded-xl bg-slate-50 p-4 text-xs leading-5 text-slate-600" key={index}><ShieldCheck size={15} className="mt-0.5 shrink-0 text-amber-600" />{limitation}</div>)}</div></Card>
      <div className="hidden"><BookOpen /><GitBranch /><Layers3 /><Route /><Workflow /><ArrowRight /><Database /></div>
    </div>
  );
}

function MethodExplanation({ number, title, text }: { number: string; title: string; text: string }) { return <div className="rounded-xl border border-slate-200 p-5"><span className="grid h-8 w-8 place-items-center rounded-lg bg-teal-50 text-xs font-bold text-teal-700">{number}</span><h3 className="mb-0 mt-3 text-sm font-bold text-slate-800">{title}</h3><p className="mb-0 mt-2 text-xs leading-5 text-slate-500">{text}</p></div>; }
function CodeBlock({ code }: { code: string }) { return <pre className="m-0 overflow-x-auto rounded-xl bg-[#0b1f33] p-4 font-mono text-[11px] leading-6 text-teal-100"><code>{code}</code></pre>; }
function ArchitectureRow({ icon: Icon, title, text }: { icon: typeof Server; title: string; text: string }) { return <div className="flex gap-3 rounded-xl border border-slate-200 p-4"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-600"><Icon size={17} /></span><div><p className="m-0 text-xs font-bold text-slate-700">{title}</p><p className="mb-0 mt-1 text-[11px] leading-5 text-slate-500">{text}</p></div></div>; }
function UnusedType({ data }: { data: Analytics }) { return <span>{data.elapsedTimeSummary.note}</span>; }