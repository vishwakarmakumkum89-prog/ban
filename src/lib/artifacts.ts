import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Analytics, DataQuality, Evaluation, Insights } from "./types";

export const ARTIFACT_NAMES = [
  "analytics.json",
  "data-quality.json",
  "evaluation.json",
  "insights.json",
  "models.json",
  "pipeline-metadata.json",
  "transactions.json",
] as const;

type ArtifactName = (typeof ARTIFACT_NAMES)[number];
type ArtifactMap = {
  "analytics.json": Analytics;
  "data-quality.json": DataQuality;
  "evaluation.json": Evaluation;
  "insights.json": Insights;
  "models.json": Record<string, unknown>;
  "pipeline-metadata.json": Record<string, unknown>;
  "transactions.json": { scope: string; referencePolicy: string; count: number; records: import("./types").TransactionRecord[] };
};

const cache = new Map<ArtifactName, Promise<unknown>>();

export function loadArtifact<Name extends ArtifactName>(name: Name): Promise<ArtifactMap[Name]> {
  if (!cache.has(name)) {
    const filePath = path.join(process.cwd(), "artifacts", name);
    const pending = readFile(filePath, "utf8")
      .then((content) => JSON.parse(content) as ArtifactMap[Name])
      .catch((error: unknown) => {
        cache.delete(name);
        throw new Error(`Unable to load TRACE artifact ${name}: ${error instanceof Error ? error.message : String(error)}`);
      });
    cache.set(name, pending);
  }
  return cache.get(name) as Promise<ArtifactMap[Name]>;
}

export async function loadAllSummaryArtifacts() {
  const [quality, evaluation, metadata] = await Promise.all([
    loadArtifact("data-quality.json"),
    loadArtifact("evaluation.json"),
    loadArtifact("pipeline-metadata.json"),
  ]);
  return { quality, evaluation, metadata };
}