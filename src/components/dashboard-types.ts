import type { Analytics, DataQuality, Evaluation, Insights, MethodId } from "@/lib/types";

export type SectionId = "overview" | "analytics" | "explorer" | "intelligence" | "models" | "methodology" | "quality";

export interface SummaryData {
  dataset: {
    totalTransactions: number;
    originalTransactions: number;
    fraudulentTransactions: number;
    legitimateTransactions: number;
    fraudPercentage: number;
    legitimateToFraudRatio: number;
  };
  detection: {
    method: MethodId;
    name: string;
    family: string;
    scope: string;
    testRows: number;
    flaggedTransactions: number;
    flaggedRate: number;
    precision: number;
    recall: number;
    f1: number;
    falsePositives: number;
    falseNegatives: number;
  };
  acceptance: Evaluation["acceptance"];
  metadata: { generatedAt?: string; runtimeSeconds?: number; seed?: number };
}

export interface DashboardData {
  summary: SummaryData;
  analytics: Analytics;
  evaluation: Evaluation;
  quality: DataQuality;
  insights: Insights;
  models: Record<string, unknown>;
}