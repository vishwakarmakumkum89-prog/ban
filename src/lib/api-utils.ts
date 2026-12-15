import { METHOD_IDS, type ExplorerFilters, type MethodId, type TransactionRecord } from "./types";

export class QueryValidationError extends Error {
  status = 400;
}

function parseNumber(params: URLSearchParams, key: string): number | null {
  const raw = params.get(key);
  if (raw === null || raw.trim() === "") return null;
  const value = Number(raw);
  if (!Number.isFinite(value)) throw new QueryValidationError(`${key} must be a finite number.`);
  return value;
}

export function parseExplorerFilters(params: URLSearchParams): ExplorerFilters {
  const methodParam = params.get("method") ?? "logistic_regression";
  if (!METHOD_IDS.includes(methodParam as MethodId)) throw new QueryValidationError("Unsupported detection method.");
  const classParam = params.get("class") ?? "all";
  if (!["all", "0", "1"].includes(classParam)) throw new QueryValidationError("class must be all, 0, or 1.");
  const flagged = params.get("flagged") ?? "all";
  if (!["all", "flagged", "unflagged"].includes(flagged)) throw new QueryValidationError("flagged must be all, flagged, or unflagged.");
  const sortBy = params.get("sortBy") ?? "probability";
  if (!["reference", "time", "amount", "probability", "actualClass", "predicted"].includes(sortBy)) throw new QueryValidationError("Unsupported sort field.");
  const sortOrder = params.get("sortOrder") ?? "desc";
  if (!["asc", "desc"].includes(sortOrder)) throw new QueryValidationError("sortOrder must be asc or desc.");
  const page = Math.max(1, Math.floor(Number(params.get("page") ?? 1)) || 1);
  const pageSize = Math.min(100, Math.max(5, Math.floor(Number(params.get("pageSize") ?? 25)) || 25));
  const minAmount = parseNumber(params, "minAmount");
  const maxAmount = parseNumber(params, "maxAmount");
  const minTime = parseNumber(params, "minTime");
  const maxTime = parseNumber(params, "maxTime");
  if (minAmount !== null && minAmount < 0) throw new QueryValidationError("minAmount cannot be negative.");
  if (maxAmount !== null && maxAmount < 0) throw new QueryValidationError("maxAmount cannot be negative.");
  if (minAmount !== null && maxAmount !== null && minAmount > maxAmount) throw new QueryValidationError("minAmount cannot exceed maxAmount.");
  if (minTime !== null && maxTime !== null && minTime > maxTime) throw new QueryValidationError("minTime cannot exceed maxTime.");
  return {
    method: methodParam as MethodId,
    search: (params.get("search") ?? "").trim().slice(0, 100),
    classFilter: classParam as ExplorerFilters["classFilter"],
    flagged: flagged as ExplorerFilters["flagged"],
    minAmount,
    maxAmount,
    minTime,
    maxTime,
    sortBy: sortBy as ExplorerFilters["sortBy"],
    sortOrder: sortOrder as ExplorerFilters["sortOrder"],
    page,
    pageSize,
  };
}

export function methodProbability(record: TransactionRecord, method: MethodId): number | null {
  if (method === "logistic_regression") return record.logisticProbability;
  if (method === "logistic_baseline") return record.baselineProbability;
  return null;
}

export function methodScore(record: TransactionRecord, method: MethodId): number {
  if (method === "logistic_regression") return record.logisticProbability;
  if (method === "logistic_baseline") return record.baselineProbability;
  if (method === "isolation_forest") return record.isolationAnomalyScore;
  return record.ruleScore;
}

export function applyExplorerFilters(records: TransactionRecord[], filters: ExplorerFilters) {
  const search = filters.search.toLowerCase();
  const filtered = records.filter((record) => {
    if (search && !record.reference.toLowerCase().includes(search) && !String(record.sourceIndex).includes(search)) return false;
    if (filters.classFilter !== "all" && record.actualClass !== Number(filters.classFilter)) return false;
    const predicted = record.predictions[filters.method];
    if (filters.flagged === "flagged" && predicted !== 1) return false;
    if (filters.flagged === "unflagged" && predicted !== 0) return false;
    if (filters.minAmount !== null && record.amount < filters.minAmount) return false;
    if (filters.maxAmount !== null && record.amount > filters.maxAmount) return false;
    if (filters.minTime !== null && record.time < filters.minTime) return false;
    if (filters.maxTime !== null && record.time > filters.maxTime) return false;
    return true;
  });

  const direction = filters.sortOrder === "asc" ? 1 : -1;
  filtered.sort((left, right) => {
    let a: string | number;
    let b: string | number;
    if (filters.sortBy === "reference") {
      a = left.reference; b = right.reference;
    } else if (filters.sortBy === "time") {
      a = left.time; b = right.time;
    } else if (filters.sortBy === "amount") {
      a = left.amount; b = right.amount;
    } else if (filters.sortBy === "actualClass") {
      a = left.actualClass; b = right.actualClass;
    } else if (filters.sortBy === "predicted") {
      a = left.predictions[filters.method]; b = right.predictions[filters.method];
    } else {
      a = methodScore(left, filters.method); b = methodScore(right, filters.method);
    }
    if (a < b) return -1 * direction;
    if (a > b) return 1 * direction;
    return left.sourceIndex - right.sourceIndex;
  });
  return filtered;
}

export function summarizeFiltered(records: TransactionRecord[], method: MethodId) {
  let fraudCount = 0;
  let flaggedCount = 0;
  let totalAmount = 0;
  for (const record of records) {
    fraudCount += record.actualClass;
    flaggedCount += record.predictions[method];
    totalAmount += record.amount;
  }
  return {
    count: records.length,
    fraudCount,
    legitimateCount: records.length - fraudCount,
    flaggedCount,
    unflaggedCount: records.length - flaggedCount,
    totalAmount: Math.round(totalAmount * 100) / 100,
    fraudRate: records.length ? Math.round((fraudCount / records.length) * 1000000) / 10000 : 0,
  };
}

export function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  if (/[",\n\r]/.test(text)) text = `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function toCsv(rows: Array<Record<string, unknown>>, columns?: string[]): string {
  if (!rows.length) return "";
  const headers = columns ?? Object.keys(rows[0]);
  return [headers.join(","), ...rows.map((row) => headers.map((header) => csvEscape(row[header])).join(","))].join("\n") + "\n";
}

export function errorResponse(error: unknown) {
  if (error instanceof QueryValidationError) return Response.json({ ok: false, error: error.message }, { status: error.status });
  console.error(error);
  return Response.json({ ok: false, error: "TRACE could not process this request. Check that analytics artifacts are present." }, { status: 500 });
}