import { loadArtifact } from "@/lib/artifacts";
import { applyExplorerFilters, errorResponse, methodProbability, methodScore, parseExplorerFilters, summarizeFiltered } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const filters = parseExplorerFilters(new URL(request.url).searchParams);
    const artifact = await loadArtifact("transactions.json");
    const filtered = applyExplorerFilters(artifact.records, filters);
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / filters.pageSize));
    const page = Math.min(filters.page, totalPages);
    const start = (page - 1) * filters.pageSize;
    const records = filtered.slice(start, start + filters.pageSize).map((record) => ({
      ...record,
      predictedClass: record.predictions[filters.method],
      flagged: record.predictions[filters.method] === 1,
      fraudProbability: methodProbability(record, filters.method),
      selectedScore: methodScore(record, filters.method),
    }));
    return Response.json({
      ok: true,
      data: {
        scope: artifact.scope,
        referencePolicy: artifact.referencePolicy,
        method: filters.method,
        records,
        pagination: { page, pageSize: filters.pageSize, total, totalPages, start: total ? start + 1 : 0, end: Math.min(start + filters.pageSize, total) },
        aggregates: summarizeFiltered(filtered, filters.method),
      },
    }, { headers: { "Cache-Control": "private, max-age=30" } });
  } catch (error) {
    return errorResponse(error);
  }
}