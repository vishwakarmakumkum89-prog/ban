import { loadAllSummaryArtifacts } from "@/lib/artifacts";
import { METHOD_IDS } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const method = new URL(request.url).searchParams.get("method") ?? "logistic_regression";
    if (!METHOD_IDS.includes(method as (typeof METHOD_IDS)[number])) {
      return Response.json({ ok: false, error: "Unsupported detection method." }, { status: 400 });
    }
    const { quality, evaluation, metadata } = await loadAllSummaryArtifacts();
    const selected = evaluation.methods[method as keyof typeof evaluation.methods];
    return Response.json({
      ok: true,
      data: {
        dataset: {
          totalTransactions: quality.processedRows,
          originalTransactions: quality.originalRows,
          fraudulentTransactions: quality.fraudulentTransactions,
          legitimateTransactions: quality.legitimateTransactions,
          fraudPercentage: quality.fraudPercentage,
          legitimateToFraudRatio: quality.legitimateToFraudRatio,
        },
        detection: {
          method: selected.id,
          name: selected.name,
          family: selected.family,
          scope: "Held-out test predictions",
          testRows: evaluation.testRows,
          flaggedTransactions: selected.metrics.flaggedCount,
          flaggedRate: selected.metrics.flaggedRate,
          precision: selected.metrics.precision,
          recall: selected.metrics.recall,
          f1: selected.metrics.f1,
          falsePositives: selected.metrics.falsePositives,
          falseNegatives: selected.metrics.falseNegatives,
        },
        acceptance: evaluation.acceptance,
        metadata,
      },
    }, { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } });
  } catch (error) {
    console.error(error);
    return Response.json({ ok: false, error: "Summary data is unavailable." }, { status: 500 });
  }
}