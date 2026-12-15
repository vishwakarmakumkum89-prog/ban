import { loadArtifact } from "@/lib/artifacts";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [quality, evaluation] = await Promise.all([loadArtifact("data-quality.json"), loadArtifact("evaluation.json")]);
    let database: "connected" | "not_required" = "not_required";
    try {
      await readFile(path.join(process.cwd(), "artifacts", "transactions.json"), "utf8");
      database = "not_required";
    } catch {
      return Response.json({ ok: false, status: "degraded", error: "Transaction artifact is missing." }, { status: 503 });
    }
    return Response.json({
      ok: true,
      status: "healthy",
      service: "TRACE Next.js analytics API",
      database,
      artifacts: "available",
      dataset: { rows: quality.processedRows, fraud: quality.fraudulentTransactions },
      evaluationScope: evaluation.scope,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error(error);
    return Response.json({ ok: false, status: "unhealthy" }, { status: 503 });
  }
}