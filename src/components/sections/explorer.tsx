"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, Eye, FilterX, LoaderCircle, Search, X } from "lucide-react";
import type { MethodId, TransactionRecord } from "@/lib/types";
import { formatAmount, formatNumber, formatPercent, formatRawPercent, formatScore } from "@/lib/format";
import { Badge, Card, EmptyState } from "../common";

type ExplorerRecord = TransactionRecord & { predictedClass: 0 | 1; flagged: boolean; fraudProbability: number | null; selectedScore: number };
type ExplorerResponse = {
  scope: string;
  referencePolicy: string;
  method: MethodId;
  records: ExplorerRecord[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number; start: number; end: number };
  aggregates: { count: number; fraudCount: number; legitimateCount: number; flaggedCount: number; unflaggedCount: number; totalAmount: number; fraudRate: number };
};

const METHOD_LABELS: Record<MethodId, string> = {
  logistic_regression: "Logistic ensemble",
  isolation_forest: "Isolation Forest",
  rule_based: "Statistical rules",
  logistic_baseline: "Logistic baseline",
};

export function ExplorerSection({ method, onMethodChange }: { method: MethodId; onMethodChange: (method: MethodId) => void }) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [flagged, setFlagged] = useState("all");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [sortBy, setSortBy] = useState("probability");
  const [sortOrder, setSortOrder] = useState("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [data, setData] = useState<ExplorerResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<ExplorerRecord | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => { setDebouncedSearch(search); setPage(1); }, 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  const query = useMemo(() => {
    const params = new URLSearchParams({ method, page: String(page), pageSize: String(pageSize), sortBy, sortOrder, class: classFilter, flagged });
    if (debouncedSearch) params.set("search", debouncedSearch);
    if (minAmount) params.set("minAmount", minAmount);
    if (maxAmount) params.set("maxAmount", maxAmount);
    return params.toString();
  }, [method, page, pageSize, sortBy, sortOrder, classFilter, flagged, debouncedSearch, minAmount, maxAmount]);

  useEffect(() => {
    const controller = new AbortController();
    // Loading state belongs to the server request lifecycle for this query.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError(null);
    fetch(`/api/transactions?${query}`, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json() as { ok: boolean; data?: ExplorerResponse; error?: string };
        if (!response.ok || !payload.ok || !payload.data) throw new Error(payload.error ?? `Request failed (${response.status})`);
        setData(payload.data);
        if (payload.data.pagination.page !== page) setPage(payload.data.pagination.page);
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") return;
        setError(caught instanceof Error ? caught.message : "Transaction request failed");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [query, retry, page]);

  const resetFilters = () => {
    setSearch(""); setDebouncedSearch(""); setClassFilter("all"); setFlagged("all"); setMinAmount(""); setMaxAmount(""); setSortBy("probability"); setSortOrder("desc"); setPage(1);
  };
  const updateSort = (field: string) => {
    if (sortBy === field) setSortOrder((order) => order === "asc" ? "desc" : "asc");
    else { setSortBy(field); setSortOrder(field === "reference" ? "asc" : "desc"); }
    setPage(1);
  };
  const exportUrl = `/api/export?type=transactions&${query}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div><p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-teal-700">Held-out test records</p><h1 className="m-0 text-2xl font-bold tracking-tight text-slate-900 md:text-[28px]">Transaction explorer</h1><p className="mb-0 mt-2 max-w-3xl text-sm leading-6 text-slate-500">Search real test records and compare actual Class labels with model outputs. References are synthetic row references; no customer, card, merchant, or location information exists.</p></div>
        <a className="btn btn-teal shrink-0" href={exportUrl} download><Download size={15} /> Export filtered CSV</a>
      </div>

      <Card>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
          <div className="xl:col-span-2"><label className="label" htmlFor="txn-search">Reference or row index</label><div className="relative"><Search size={15} className="absolute left-3 top-3 text-slate-400" /><input id="txn-search" className="input !pl-9" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="TXN-0000123 or 123" /></div></div>
          <div><label className="label" htmlFor="txn-method">Detection method</label><select id="txn-method" className="input" value={method} onChange={(event) => { onMethodChange(event.target.value as MethodId); setPage(1); }}>{(Object.keys(METHOD_LABELS) as MethodId[]).map((id) => <option value={id} key={id}>{METHOD_LABELS[id]}</option>)}</select></div>
          <div><label className="label" htmlFor="txn-class">Actual class</label><select id="txn-class" className="input" value={classFilter} onChange={(event) => { setClassFilter(event.target.value); setPage(1); }}><option value="all">All classes</option><option value="0">Legitimate (0)</option><option value="1">Fraudulent (1)</option></select></div>
          <div><label className="label" htmlFor="txn-flag">Prediction flag</label><select id="txn-flag" className="input" value={flagged} onChange={(event) => { setFlagged(event.target.value); setPage(1); }}><option value="all">All predictions</option><option value="flagged">Flagged</option><option value="unflagged">Not flagged</option></select></div>
          <div className="flex items-end"><button className="btn btn-secondary w-full" onClick={resetFilters}><FilterX size={15} /> Reset filters</button></div>
          <div><label className="label" htmlFor="min-amount">Minimum Amount</label><input id="min-amount" className="input" type="number" min="0" step="0.01" value={minAmount} onChange={(event) => { setMinAmount(event.target.value); setPage(1); }} placeholder="0.00" /></div>
          <div><label className="label" htmlFor="max-amount">Maximum Amount</label><input id="max-amount" className="input" type="number" min="0" step="0.01" value={maxAmount} onChange={(event) => { setMaxAmount(event.target.value); setPage(1); }} placeholder="No maximum" /></div>
          <div><label className="label" htmlFor="page-size">Rows per page</label><select id="page-size" className="input" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}>{[10, 25, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}</select></div>
          <div className="flex items-end text-[10px] leading-5 text-slate-400 xl:col-span-3">All filters and aggregates are calculated server-side. Fraud probability is shown only for logistic methods; other scores are not probabilities.</div>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Aggregate label="Filtered records" value={formatNumber(data?.aggregates.count)} loading={loading} />
        <Aggregate label="Actual fraud" value={formatNumber(data?.aggregates.fraudCount)} detail={data ? `${formatRawPercent(data.aggregates.fraudRate)} of filtered` : undefined} loading={loading} />
        <Aggregate label="Flagged by method" value={formatNumber(data?.aggregates.flaggedCount)} loading={loading} />
        <Aggregate label="Total Amount" value={formatAmount(data?.aggregates.totalAmount)} loading={loading} />
      </div>

      <Card className="overflow-hidden" title="Transactions" subtitle={data ? `${data.scope} · ${data.referencePolicy}` : "Loading held-out predictions…"} action={loading ? <span className="flex items-center gap-2 text-xs text-slate-400"><LoaderCircle size={14} className="animate-spin" /> Updating</span> : <Badge tone="teal">{METHOD_LABELS[method]}</Badge>}>
        <div className="-m-5">
          {error ? <div className="p-8 text-center"><p className="text-sm font-semibold text-rose-700">{error}</p><button className="btn btn-secondary mt-3" onClick={() => setRetry((value) => value + 1)}>Retry request</button></div> : !data?.records.length && !loading ? <EmptyState /> : (
            <div className={loading ? "opacity-55" : ""}>
              <div className="table-wrap">
                <table className="trace-table">
                  <thead><tr>
                    <SortableHeader label="Reference" field="reference" sortBy={sortBy} sortOrder={sortOrder} onSort={updateSort} />
                    <SortableHeader label="Amount" field="amount" sortBy={sortBy} sortOrder={sortOrder} onSort={updateSort} />
                    <SortableHeader label="Elapsed Time" field="time" sortBy={sortBy} sortOrder={sortOrder} onSort={updateSort} />
                    <SortableHeader label="Actual" field="actualClass" sortBy={sortBy} sortOrder={sortOrder} onSort={updateSort} />
                    <SortableHeader label="Predicted" field="predicted" sortBy={sortBy} sortOrder={sortOrder} onSort={updateSort} />
                    <SortableHeader label={method.startsWith("logistic") ? "Fraud probability" : "Detection score"} field="probability" sortBy={sortBy} sortOrder={sortOrder} onSort={updateSort} />
                    <th>Details</th>
                  </tr></thead>
                  <tbody>{data?.records.map((record) => <tr key={record.reference}>
                    <td><span className="font-mono text-[11px] font-bold text-slate-700">{record.reference}</span><span className="mt-0.5 block text-[9px] text-slate-400">Synthetic row ref</span></td>
                    <td className="font-semibold">{formatAmount(record.amount)}</td>
                    <td>{formatNumber(record.time)} s</td>
                    <td><Badge tone={record.actualClass === 1 ? "red" : "slate"}>{record.actualClass === 1 ? "Fraud" : "Legitimate"}</Badge></td>
                    <td><Badge tone={record.predictedClass === 1 ? "red" : "green"}>{record.predictedClass === 1 ? "Flagged" : "Clear"}{record.predictedClass === 1 && record.actualClass === 0 ? " · FP" : record.predictedClass === 0 && record.actualClass === 1 ? " · FN" : ""}</Badge></td>
                    <td className="font-mono text-[11px]">{record.fraudProbability !== null ? formatPercent(record.fraudProbability, 3) : formatScore(record.selectedScore, 5)}</td>
                    <td><button className="btn btn-secondary !px-2.5 !py-2" onClick={() => setSelected(record)} aria-label={`View ${record.reference}`}><Eye size={14} /></button></td>
                  </tr>)}</tbody>
                </table>
              </div>
              {data && <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 px-5 py-4 sm:flex-row"><p className="m-0 text-xs text-slate-500">Showing <b>{formatNumber(data.pagination.start)}–{formatNumber(data.pagination.end)}</b> of <b>{formatNumber(data.pagination.total)}</b> records</p><div className="flex items-center gap-2"><button className="btn btn-secondary !px-2.5" disabled={data.pagination.page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} aria-label="Previous page"><ChevronLeft size={16} /></button><span className="min-w-24 text-center text-xs text-slate-600">Page {data.pagination.page} / {data.pagination.totalPages}</span><button className="btn btn-secondary !px-2.5" disabled={data.pagination.page >= data.pagination.totalPages} onClick={() => setPage((value) => value + 1)} aria-label="Next page"><ChevronRight size={16} /></button></div></div>}
            </div>
          )}
        </div>
      </Card>
      {selected && <TransactionDetail record={selected} method={method} onClose={() => setSelected(null)} />}
    </div>
  );
}

function Aggregate({ label, value, detail, loading }: { label: string; value: string; detail?: string; loading: boolean }) {
  return <div className="card p-4"><p className="m-0 text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}</p><p className={`mb-0 mt-1.5 text-xl font-bold text-slate-800 ${loading ? "opacity-50" : ""}`}>{value}</p>{detail && <p className="mb-0 mt-1 text-[10px] text-slate-400">{detail}</p>}</div>;
}

function SortableHeader({ label, field, sortBy, sortOrder, onSort }: { label: string; field: string; sortBy: string; sortOrder: string; onSort: (field: string) => void }) {
  return <th><button className="flex items-center gap-1 uppercase tracking-[0.045em] hover:text-teal-700" onClick={() => onSort(field)}>{label}{sortBy === field && (sortOrder === "asc" ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}</button></th>;
}

function TransactionDetail({ record, method, onClose }: { record: ExplorerRecord; method: MethodId; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[70] flex justify-end" role="dialog" aria-modal="true" aria-label={`Transaction ${record.reference}`}>
      <button className="absolute inset-0 bg-slate-950/50" onClick={onClose} aria-label="Close transaction details" />
      <div className="relative h-full w-full max-w-xl overflow-y-auto bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-5"><div><p className="m-0 text-[10px] font-bold uppercase tracking-widest text-teal-700">Transaction detail</p><h2 className="mb-0 mt-1 font-mono text-lg font-bold text-slate-900">{record.reference}</h2></div><button className="btn btn-secondary !px-2.5" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <div className="space-y-5 p-6">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-900">Synthetic reference based on original CSV row index {formatNumber(record.sourceIndex)}. This is not a real bank transaction identifier.</div>
          <div className="grid grid-cols-2 gap-3"><DetailMetric label="Amount" value={formatAmount(record.amount)} /><DetailMetric label="Elapsed Time" value={`${formatNumber(record.time)} seconds`} /><DetailMetric label="Actual Class" value={record.actualClass === 1 ? "1 · Fraudulent" : "0 · Legitimate"} /><DetailMetric label="Selected method" value={METHOD_LABELS[method]} /></div>
          <Card title="Model outputs" subtitle="Prediction is separate from actual ground truth"><div className="space-y-1"><ModelOutput label="Class-weighted logistic" prediction={record.predictions.logistic_regression} value={formatPercent(record.logisticProbability, 4)} probability /><ModelOutput label="Balanced logistic baseline" prediction={record.predictions.logistic_baseline} value={formatPercent(record.baselineProbability, 4)} probability /><ModelOutput label="Isolation Forest" prediction={record.predictions.isolation_forest} value={`Anomaly score ${formatScore(record.isolationAnomalyScore, 5)}`} /><ModelOutput label="Statistical rules" prediction={record.predictions.rule_based} value={`Rule score ${formatScore(record.ruleScore, 5)}`} /></div></Card>
          <Card title="Rule evidence"><div className="grid grid-cols-2 gap-3"><DetailMetric label="Amount threshold flag" value={record.ruleAmountFlag ? "Triggered" : "Not triggered"} /><DetailMetric label="Extreme feature count" value={formatNumber(record.ruleExtremeCount)} /></div></Card>
          <Card title="Anonymized PCA features" subtitle="Original V1–V28 values rounded to six decimals for display"><div className="grid grid-cols-3 gap-2 sm:grid-cols-4">{Object.entries(record.features).map(([feature, value]) => <div className="rounded-lg bg-slate-50 p-2.5" key={feature}><p className="m-0 text-[9px] font-bold text-slate-400">{feature}</p><p className="mb-0 mt-1 font-mono text-[10px] text-slate-700">{formatScore(value, 6)}</p></div>)}</div></Card>
        </div>
      </div>
    </div>
  );
}

function DetailMetric({ label, value }: { label: string; value: string }) { return <div className="rounded-xl bg-slate-50 p-4"><p className="m-0 text-[9px] font-bold uppercase tracking-wide text-slate-400">{label}</p><p className="mb-0 mt-1.5 text-sm font-bold text-slate-800">{value}</p></div>; }
function ModelOutput({ label, prediction, value, probability = false }: { label: string; prediction: number; value: string; probability?: boolean }) { return <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-3 last:border-0"><div><p className="m-0 text-xs font-semibold text-slate-700">{label}</p><p className="mb-0 mt-1 font-mono text-[10px] text-slate-400">{value}{!probability && " · not a probability"}</p></div><Badge tone={prediction === 1 ? "red" : "green"}>{prediction === 1 ? "Flagged" : "Clear"}</Badge></div>; }