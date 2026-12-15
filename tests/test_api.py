from __future__ import annotations

import unittest

from fastapi.testclient import TestClient

from backend.app.main import app


class FastApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)

    def test_health_and_root(self):
        response = self.client.get("/api/health")
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertTrue(payload["ok"])
        self.assertGreater(payload["dataset"]["rows"], 280000)
        self.assertEqual(self.client.get("/").json()["docs"], "/docs")

    def test_artifact_endpoints(self):
        for endpoint in ["summary", "analytics", "models", "evaluation", "data-quality", "insights"]:
            with self.subTest(endpoint=endpoint):
                response = self.client.get(f"/api/{endpoint}")
                self.assertEqual(response.status_code, 200)
                self.assertTrue(response.json()["ok"])
                self.assertIn("data", response.json())

    def test_transaction_pagination_and_filter(self):
        response = self.client.get("/api/transactions", params={"page": 1, "pageSize": 10, "method": "logistic_regression"})
        self.assertEqual(response.status_code, 200)
        data = response.json()["data"]
        self.assertEqual(len(data["records"]), 10)
        self.assertEqual(data["pagination"]["total"], 56746)
        self.assertEqual(data["aggregates"]["count"], 56746)
        reference = data["records"][0]["reference"]
        searched = self.client.get("/api/transactions", params={"search": reference}).json()["data"]
        self.assertGreaterEqual(searched["pagination"]["total"], 1)
        self.assertEqual(searched["records"][0]["reference"], reference)

    def test_flagged_and_class_filters(self):
        data = self.client.get("/api/transactions", params={"class": "1", "flagged": "flagged", "pageSize": 100}).json()["data"]
        self.assertEqual(data["pagination"]["total"], data["aggregates"]["fraudCount"])
        self.assertTrue(all(row["actualClass"] == 1 and row["predictedClass"] == 1 for row in data["records"]))
        self.assertGreater(data["pagination"]["total"], 0)

    def test_non_probability_scores_are_null_probability(self):
        for method, score_key in [("isolation_forest", "isolationAnomalyScore"), ("rule_based", "ruleScore")]:
            row = self.client.get("/api/transactions", params={"method": method, "pageSize": 5}).json()["data"]["records"][0]
            self.assertIsNone(row["fraudProbability"])
            self.assertIsNotNone(row[score_key])

    def test_validation_errors(self):
        self.assertEqual(self.client.get("/api/transactions", params={"method": "invalid"}).status_code, 422)
        self.assertEqual(self.client.get("/api/transactions", params={"class": "2"}).status_code, 422)
        self.assertEqual(self.client.get("/api/transactions", params={"minAmount": 100, "maxAmount": 1}).status_code, 422)
        self.assertEqual(self.client.get("/api/export", params={"type": "unknown"}).status_code, 400)

    def test_exports_and_report(self):
        csv_response = self.client.get("/api/export", params={"type": "transactions", "pageSize": 5})
        self.assertEqual(csv_response.status_code, 200)
        self.assertIn("text/csv", csv_response.headers["content-type"])
        self.assertIn("TransactionReference", csv_response.text.splitlines()[0])
        self.assertIn("Synthetic row reference", csv_response.text)
        comparison = self.client.get("/api/export", params={"type": "model-comparison"})
        self.assertEqual(comparison.status_code, 200)
        self.assertIn("precision", comparison.text)
        report = self.client.get("/api/report")
        self.assertEqual(report.status_code, 200)
        self.assertIn("TRACE", report.text)
        self.assertIn("Data quality", report.text)


if __name__ == "__main__":
    unittest.main()
