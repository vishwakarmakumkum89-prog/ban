import { loadArtifact } from "@/lib/artifacts";

export const dynamic = "force-dynamic";

const escapeHtml = (value: unknown) => String(value).replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[character] ?? character);
const pct = (value: number) => `${(value * 100).toFixed(2)}%`;

export async function GET() {
  try {
    const [quality, evaluation, insights, metadata] = await Promise.all([
      loadArtifact("data-quality.json"),
      loadArtifact("evaluation.json"),
      loadArtifact("insights.json"),
      loadArtifact("pipeline-metadata.json"),
    ]);
    const rows = Object.values(evaluation.methods).map((method) => {
      const m = method.metrics;
      return `<tr><td>${escapeHtml(method.name)}</td><td>${m.truePositives.toLocaleString()}</td><td>${m.falsePositives.toLocaleString()}</td><td>${m.falseNegatives.toLocaleString()}</td><td>${m.trueNegatives.toLocaleString()}</td><td>${pct(m.precision)}</td><td>${pct(m.recall)}</td><td>${pct(m.f1)}</td><td>${pct(m.specificity)}</td></tr>`;
    }).join("");
    const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>TRACE Fraud Intelligence Report</title>
<style>
body{font-family:Inter,Arial,sans-serif;color:#172b4d;max-width:1120px;margin:40px auto;padding:0 24px;line-height:1.55}h1{font-size:38px;margin-bottom:4px}h2{margin-top:36px;border-bottom:2px solid #d9e2ec;padding-bottom:8px}.tagline{letter-spacing:.16em;color:#008c95;font-weight:700}.meta{color:#627d98}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}.card{border:1px solid #d9e2ec;border-radius:10px;padding:16px}.card b{display:block;font-size:24px}table{border-collapse:collapse;width:100%;font-size:13px}th,td{padding:9px;border:1px solid #d9e2ec;text-align:right}th{background:#f0f4f8}th:first-child,td:first-child{text-align:left}.note{background:#f0f9fa;border-left:4px solid #00a6a6;padding:14px}.warning{background:#fff8e6;border-left:4px solid #d99100;padding:14px}li{margin:6px 0}footer{margin-top:40px;color:#627d98;font-size:12px}@media print{body{margin:0}.no-print{display:none}}@media(max-width:760px){.grid{grid-template-columns:repeat(2,1fr)}}
</style></head><body>
<p class="tagline">SEE THE PATTERN. STOP THE FRAUD.</p><h1>TRACE — Fraud Intelligence Report</h1>
<p class="meta">Generated ${escapeHtml(metadata.generatedAt)} · Reproducible seed ${escapeHtml(metadata.seed)} · Ground truth: original Class column</p>
<p class="no-print"><button onclick="window.print()">Print / Save as PDF</button></p>
<h2>Executive summary</h2><div class="grid">
<div class="card"><span>Cleaned transactions</span><b>${quality.processedRows.toLocaleString()}</b></div>
<div class="card"><span>Labelled fraud</span><b>${quality.fraudulentTransactions.toLocaleString()}</b></div>
<div class="card"><span>Fraud prevalence</span><b>${quality.fraudPercentage.toFixed(4)}%</b></div>
<div class="card"><span>Held-out test records</span><b>${evaluation.testRows.toLocaleString()}</b></div></div>
<p class="note">All figures come from the ULB European credit-card dataset and the reproducible TRACE pipeline. Transaction references are synthetic row references. Time is elapsed seconds, not a real timestamp.</p>
<h2>Data quality and cleaning</h2><p>Original: ${quality.originalRows.toLocaleString()} rows × ${quality.originalColumns} columns (${quality.originalFraudulentTransactions.toLocaleString()} fraud; ${quality.originalLegitimateTransactions.toLocaleString()} legitimate). Processed: ${quality.processedRows.toLocaleString()} rows. Exact duplicates removed: ${quality.duplicateRows.toLocaleString()}, including ${quality.fraudRowsRemovedAsExactDuplicates.toLocaleString()} fraudulent rows. Invalid records: ${quality.invalidRecords.toLocaleString()}. Missing cells: ${quality.missingValues.toLocaleString()}.</p>
<ul>${quality.cleaningOperations.map((operation) => `<li>${escapeHtml(operation)}</li>`).join("")}</ul>
<h2>Held-out model comparison</h2><p>${escapeHtml(evaluation.scope)}. Every method is evaluated on identical records. Actual Class labels are ground truth; predictions and probabilities are model outputs.</p>
<table><thead><tr><th>Method</th><th>TP</th><th>FP</th><th>FN</th><th>TN</th><th>Precision</th><th>Recall</th><th>F1</th><th>Specificity</th></tr></thead><tbody>${rows}</tbody></table>
<p class="warning">Target assessment: recall ${evaluation.acceptance.recallTargetMet ? "met" : "not met"}; precision ${evaluation.acceptance.precisionTargetMet ? "met" : "not met"}; false-positive reduction ${evaluation.acceptance.falsePositiveReductionPercent.toFixed(2)}% versus baseline. Targets are not guarantees and misses are reported without test-set tuning.</p>
<h2>Principal findings</h2><ul>${[...insights.patterns.map((item) => `${item.title}: ${item.finding} ${item.evidence}`), ...insights.modelFindings].map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
<h2>Methodology</h2><p>Dataset → Cleaning → EDA → Feature Processing → Model Training → Fraud Detection → Evaluation → Dashboard.</p><p>${escapeHtml(evaluation.modelSelection.leakageControl)}</p>
<h3>Detection approaches</h3><ul>${Object.values(evaluation.methods).map((method) => `<li><b>${escapeHtml(method.name)}:</b> ${escapeHtml(method.description)}</li>`).join("")}</ul>
<h2>Limitations</h2><ul>${quality.limitations.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
<footer>Source: <a href="${quality.source.kaggleUrl}">${escapeHtml(quality.source.kaggleUrl)}</a><br>TRACE academic analytics project. Model output is a review signal, not proof of fraud or an approved banking decision.</footer>
</body></html>`;
    return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Content-Disposition": 'attachment; filename="trace-fraud-intelligence-report.html"', "Cache-Control": "no-store" } });
  } catch (error) {
    console.error(error);
    return Response.json({ ok: false, error: "Report generation failed." }, { status: 500 });
  }
}