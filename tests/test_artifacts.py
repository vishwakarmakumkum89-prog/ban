from __future__ import annotations

import csv
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ARTIFACTS = ROOT / "artifacts"


def load(name: str):
    return json.loads((ARTIFACTS / name).read_text(encoding="utf-8"))


class ArtifactIntegrityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.quality = load("data-quality.json")
        cls.analytics = load("analytics.json")
        cls.evaluation = load("evaluation.json")
        cls.transactions = load("transactions.json")
        cls.metadata = load("pipeline-metadata.json")

    def test_source_and_cleaning_counts_reconcile(self):
        q = self.quality
        self.assertEqual(q["originalRows"], 284807)
        self.assertEqual(q["originalColumns"], 31)  # 30 predictors plus the Class target
        self.assertEqual(q["originalFraudulentTransactions"], 492)
        self.assertEqual(q["originalLegitimateTransactions"], 284315)
        self.assertEqual(q["processedRows"], q["originalRows"] - q["duplicateRows"] - q["invalidRecords"])
        self.assertEqual(q["processedRows"], q["fraudulentTransactions"] + q["legitimateTransactions"])
        self.assertEqual(q["missingValues"], 0)
        self.assertEqual(q["invalidRecords"], 0)
        self.assertEqual(q["duplicateRows"], 1081)
        self.assertEqual(q["fraudRowsRemovedAsExactDuplicates"], 19)
        self.assertEqual(q["source"]["sha256"], self.metadata["input"]["sha256"])

    def test_schema_contains_no_invented_banking_fields(self):
        names = {column["name"] for column in self.quality["columns"]}
        self.assertEqual(names, {"Time", *(f"V{i}" for i in range(1, 29)), "Amount", "Class"})
        forbidden = {"customer", "card_number", "merchant", "country", "city", "latitude", "longitude"}
        self.assertTrue(forbidden.isdisjoint(names))
        sample = self.transactions["records"][0]
        self.assertIn("Synthetic", sample["referenceType"])
        self.assertNotIn("merchant", sample)
        self.assertNotIn("customer", sample)
        self.assertNotIn("country", sample)

    def test_same_unique_test_records_for_every_method(self):
        records = self.transactions["records"]
        self.assertEqual(len(records), self.evaluation["testRows"])
        self.assertEqual(len({row["reference"] for row in records}), len(records))
        self.assertEqual(sum(row["actualClass"] for row in records), self.evaluation["testFraud"])
        for record in records[::250]:
            self.assertEqual(set(record["predictions"]), set(self.evaluation["methods"]))
            for prediction in record["predictions"].values():
                self.assertIn(prediction, (0, 1))

    def test_confusion_metrics_recompute_from_transaction_predictions(self):
        records = self.transactions["records"]
        for method, values in self.evaluation["methods"].items():
            tp = fp = fn = tn = 0
            for row in records:
                actual = row["actualClass"]
                predicted = row["predictions"][method]
                if actual == 1 and predicted == 1: tp += 1
                elif actual == 0 and predicted == 1: fp += 1
                elif actual == 1 and predicted == 0: fn += 1
                else: tn += 1
            metrics = values["metrics"]
            self.assertEqual([metrics["truePositives"], metrics["falsePositives"], metrics["falseNegatives"], metrics["trueNegatives"]], [tp, fp, fn, tn])
            expected_precision = tp / (tp + fp) if tp + fp else 0
            expected_recall = tp / (tp + fn) if tp + fn else 0
            self.assertAlmostEqual(metrics["precision"], expected_precision, places=5)
            self.assertAlmostEqual(metrics["recall"], expected_recall, places=5)
            self.assertEqual(metrics["flaggedCount"], tp + fp)

    def test_acceptance_flags_match_actual_metrics(self):
        acceptance = self.evaluation["acceptance"]
        champion = self.evaluation["methods"]["logistic_regression"]["metrics"]
        baseline = self.evaluation["methods"]["logistic_baseline"]["metrics"]
        reduction = (baseline["falsePositives"] - champion["falsePositives"]) / baseline["falsePositives"] * 100
        self.assertAlmostEqual(acceptance["falsePositiveReductionPercent"], reduction, places=5)
        self.assertEqual(acceptance["recallTargetMet"], champion["recall"] >= 0.85)
        self.assertEqual(acceptance["precisionTargetMet"], champion["precision"] >= 0.10)
        self.assertEqual(acceptance["falsePositiveReductionTargetMet"], reduction >= 40 and champion["recall"] >= 0.85)

    def test_bi_exports_have_real_rows(self):
        with (ROOT / "powerbi/data/held_out_predictions.csv").open(newline="", encoding="utf-8") as handle:
            rows = list(csv.DictReader(handle))
        self.assertEqual(len(rows), self.evaluation["testRows"])
        self.assertIn("ReferenceType", rows[0])
        self.assertEqual(rows[0]["ReferenceType"], "Synthetic row reference")


if __name__ == "__main__":
    unittest.main()
