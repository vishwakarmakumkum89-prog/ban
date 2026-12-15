export const METHOD_IDS = ["logistic_regression", "isolation_forest", "rule_based", "logistic_baseline"] as const;
export type MethodId = (typeof METHOD_IDS)[number];

export interface MetricSet {
  truePositives: number;
  falsePositives: number;
  falseNegatives: number;
  trueNegatives: number;
  flaggedCount: number;
  flaggedRate: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  specificity: number;
  falsePositiveRate: number;
  balancedAccuracy: number;
  rocAuc?: number;
  averagePrecision?: number;
  confusionMatrix: { tn: number; fp: number; fn: number; tp: number };
}

export interface MethodInfo {
  id: MethodId;
  name: string;
  shortName: string;
  family: string;
  description: string;
  probabilityOutput: boolean;
  metrics: MetricSet;
  parameters: Record<string, unknown>;
}

export interface TransactionRecord {
  reference: string;
  referenceType: string;
  sourceIndex: number;
  time: number;
  amount: number;
  actualClass: 0 | 1;
  features: Record<string, number>;
  logisticProbability: number;
  baselineProbability: number;
  isolationAnomalyScore: number;
  ruleScore: number;
  ruleAmountFlag: boolean;
  ruleExtremeCount: number;
  predictions: Record<MethodId, 0 | 1>;
}

export interface ExplorerFilters {
  method: MethodId;
  search: string;
  classFilter: "all" | "0" | "1";
  flagged: "all" | "flagged" | "unflagged";
  minAmount: number | null;
  maxAmount: number | null;
  minTime: number | null;
  maxTime: number | null;
  sortBy: "reference" | "time" | "amount" | "probability" | "actualClass" | "predicted";
  sortOrder: "asc" | "desc";
  page: number;
  pageSize: number;
}

export interface DataQuality {
  source: {
    name: string;
    publisher: string;
    kaggleUrl: string;
    downloadMirror: string;
    sha256: string;
    groundTruth: string;
    accessedAt: string;
  };
  originalRows: number;
  originalFraudulentTransactions: number;
  originalLegitimateTransactions: number;
  fraudRowsRemovedAsExactDuplicates: number;
  processedRows: number;
  originalColumns: number;
  processedColumns: number;
  missingValues: number;
  missingByColumn: Record<string, number>;
  duplicateRows: number;
  invalidRecords: number;
  fraudulentTransactions: number;
  legitimateTransactions: number;
  fraudPercentage: number;
  legitimateToFraudRatio: number;
  cleaningOperations: string[];
  checks: Array<{ check: string; status: string; detail: string }>;
  limitations: string[];
  columns: Array<{ name: string; type: string; description: string }>;
}

export interface Analytics {
  classDistribution: Array<{ label: string; class: number; count: number; percentage: number }>;
  amountStatistics: Record<"all" | "legitimate" | "fraud", Record<string, number>>;
  amountBands: Array<{ band: string; transactions: number; legitimate: number; fraud: number; fraudRate: number; meanAmount: number }>;
  amountHistogram: Array<{ bin: number; amountStart: number; amountEnd: number; legitimate: number; fraud: number; transactions: number }>;
  elapsedTime: Array<{ start: number; end: number; label: string; transactions: number; fraud: number; legitimate: number; fraudRate: number }>;
  elapsedTimeSummary: { min: number; max: number; mean: number; median: number; note: string };
  correlationMatrix: { labels: string[]; values: number[][] };
  topFeatures: Array<{
    feature: string;
    correlation: number;
    absoluteCorrelation: number;
    direction: string;
    fraudMean: number;
    legitimateMean: number;
    fraudMedian: number;
    legitimateMedian: number;
    pValue: number;
  }>;
  featureDistributions: Array<{ feature: string; bins: Array<{ start: number; end: number; transactions: number; fraud: number; fraudRate: number }> }>;
  statisticalTests: Array<{ feature: string; test: string; statistic: number; pValue: number; fraudSampleSize: number; legitimateSampleSize: number; interpretation: string }>;
  amountOutliers: { method: string; lowerFence: number; upperFence: number; count: number; percentage: number; fraudCount: number; legitimateCount: number; policy: string };
  split: Record<string, string | number>;
}

export interface Evaluation {
  scope: string;
  testRows: number;
  testFraud: number;
  testLegitimate: number;
  champion: MethodId;
  baseline: MethodId;
  methods: Record<MethodId, MethodInfo>;
  acceptance: {
    targets: { approaches: number; recall: number; precision: number; falsePositiveReduction: number };
    approachCount: number;
    approachTargetMet: boolean;
    recallTargetMet: boolean;
    precisionTargetMet: boolean;
    falsePositiveReductionPercent: number;
    falsePositiveReductionTargetMet: boolean;
    note: string;
  };
  modelSelection: {
    logisticCandidates: Array<{ classWeight: string | number; validationAveragePrecision: number; iterations: number }>;
    selectedClassWeight: string | number;
    thresholdSelection: Record<string, unknown> & { policy: string; threshold: number; precision: number; recall: number; f1: number; fp: number };
    ruleSelectionPolicy: string;
    leakageControl: string;
  };
  curves: {
    precisionRecall: Array<{ precision: number; recall: number }>;
    roc: Array<{ falsePositiveRate: number; truePositiveRate: number }>;
    thresholds: Array<{ threshold: number; precision: number; recall: number; f1: number; falsePositives: number }>;
  };
  logisticFeatureImportance: Array<{ feature: string; coefficient: number; absoluteCoefficient: number; direction: string }>;
  interpretation: Record<string, string>;
}

export interface Insights {
  generatedFrom: string;
  patterns: Array<{ title: string; finding: string; evidence: string }>;
  modelFindings: string[];
  businessInsights: string[];
  highRiskCharacteristics: Array<{ feature: string; direction: string; correlation: number; fraudMedian: number; legitimateMedian: number }>;
}