import { loadArtifact } from "@/lib/artifacts";
import { applyExplorerFilters, errorResponse, methodProbability, methodScore, parseExplorerFilters, toCsv } from "@/lib/api-utils";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-dynamic";

const downloadHeaders = (contentType: string, filename: string) => ({
  "Content-Type": contentType,
  "Content-Disposition": `attachment; filename="${filename}"`,
  "Cache-Control": "no-store",
});

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const type = params.get("type") ?? "transactions";
    if (type === "transactions") {
      const filters = parseExplorerFilters(params);
      const artifact = await loadArtifact("transactions.json");
      const filtered = applyExplorerFilters(artifact.records, filters);
      const rows = filtered.map((record) => ({
        TransactionReference: record.reference,
        ReferenceType: record.referenceType,
        SourceIndex: record.sourceIndex,
        ElapsedSeconds: record.time,
        Amount: record.amount,
        ActualClass: record.actualClass,
        PredictedClass: record.predictions[filters.method],
        Flagged: record.predictions[filters.method] === 1 ? "yes" : "no",
        FraudProbability: methodProbability(record, filters.method) ?? "",
        DetectionScore: methodScore(record, filters.method),
        DetectionMethod: filters.method,
        IsolationAnomalyScore: record.isolationAnomalyScore,
        RuleScore: record.ruleScore,
        RuleAmountFlag: record.ruleAmountFlag ? "yes" : "no",
        RuleExtremeCount: record.ruleExtremeCount,
      }));
      const columns = ["TransactionReference", "ReferenceType", "SourceIndex", "ElapsedSeconds", "Amount", "ActualClass", "PredictedClass", "Flagged", "FraudProbability", "DetectionScore", "DetectionMethod", "IsolationAnomalyScore", "RuleScore", "RuleAmountFlag", "RuleExtremeCount"];
      return new Response(toCsv(rows, columns), { headers: downloadHeaders("text/csv; charset=utf-8", `trace-${filters.method}-transactions.csv`) });
    }
    if (type === "model-comparison") {
      const file = await readFile(path.join(process.cwd(), "powerbi", "data", "model_comparison.csv"), "utf8");
      return new Response(file, { headers: downloadHeaders("text/csv; charset=utf-8", "trace-model-comparison.csv") });
    }
    const allowed = {
      quality: ["data-quality.json", "trace-data-quality.json"],
      evaluation: ["evaluation.json", "trace-model-evaluation.json"],
      analytics: ["analytics.json", "trace-analytics.json"],
    } as const;
    if (type in allowed) {
      const [file, filename] = allowed[type as keyof typeof allowed];
      const content = await readFile(path.join(process.cwd(), "artifacts", file), "utf8");
      return new Response(content, { headers: downloadHeaders("application/json; charset=utf-8", filename) });
    }
    return Response.json({ ok: false, error: "Unknown export type." }, { status: 400 });
  } catch (error) {
    return errorResponse(error);
  }
}