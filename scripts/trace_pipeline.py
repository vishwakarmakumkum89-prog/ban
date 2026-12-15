#!/usr/bin/env python3
"""TRACE reproducible fraud analytics and model-training pipeline.

Dataset: ULB Machine Learning Group, European credit card fraud detection.
Source: https://www.kaggle.com/datasets/mlg-ulb/creditcardfraud

The original Class column is the only ground truth. Time is elapsed seconds,
not a clock timestamp. Transaction references are synthetic row references.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import platform
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns
import sklearn
from scipy.stats import mannwhitneyu, pointbiserialr
from sklearn.ensemble import IsolationForest
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    confusion_matrix,
    f1_score,
    precision_recall_curve,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from sklearn.model_selection import StratifiedKFold, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

SEED = 42
TARGET = "Class"
TIME_COL = "Time"
AMOUNT_COL = "Amount"
PCA_FEATURES = [f"V{i}" for i in range(1, 29)]
FEATURES = [TIME_COL, *PCA_FEATURES, AMOUNT_COL]
EXPECTED_COLUMNS = [TIME_COL, *PCA_FEATURES, AMOUNT_COL, TARGET]
DATASET_URL = "https://www.kaggle.com/datasets/mlg-ulb/creditcardfraud"
MIRROR_URL = "https://storage.googleapis.com/download.tensorflow.org/data/creditcard.csv"


def clean_float(value: Any, digits: int = 6) -> float | None:
    if value is None:
        return None
    value = float(value)
    if not math.isfinite(value):
        return None
    return round(value, digits)


def clean_int(value: Any) -> int:
    return int(value)


def json_ready(value: Any) -> Any:
    if isinstance(value, dict):
        return {str(k): json_ready(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [json_ready(v) for v in value]
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (np.floating,)):
        return clean_float(value)
    if isinstance(value, (np.bool_,)):
        return bool(value)
    if isinstance(value, (pd.Timestamp,)):
        return value.isoformat()
    if isinstance(value, float) and not math.isfinite(value):
        return None
    return value


def write_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as handle:
        json.dump(json_ready(payload), handle, ensure_ascii=False, indent=2, allow_nan=False)
        handle.write("\n")


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def metrics_for(y_true: np.ndarray, predicted: np.ndarray, score: np.ndarray | None = None) -> dict[str, Any]:
    tn, fp, fn, tp = confusion_matrix(y_true, predicted, labels=[0, 1]).ravel()
    specificity = tn / (tn + fp) if (tn + fp) else 0.0
    fpr = fp / (fp + tn) if (fp + tn) else 0.0
    result: dict[str, Any] = {
        "truePositives": clean_int(tp),
        "falsePositives": clean_int(fp),
        "falseNegatives": clean_int(fn),
        "trueNegatives": clean_int(tn),
        "flaggedCount": clean_int(np.sum(predicted)),
        "flaggedRate": clean_float(np.mean(predicted) * 100),
        "accuracy": clean_float(accuracy_score(y_true, predicted)),
        "precision": clean_float(precision_score(y_true, predicted, zero_division=0)),
        "recall": clean_float(recall_score(y_true, predicted, zero_division=0)),
        "f1": clean_float(f1_score(y_true, predicted, zero_division=0)),
        "specificity": clean_float(specificity),
        "falsePositiveRate": clean_float(fpr),
        "balancedAccuracy": clean_float((recall_score(y_true, predicted, zero_division=0) + specificity) / 2),
        "confusionMatrix": {"tn": clean_int(tn), "fp": clean_int(fp), "fn": clean_int(fn), "tp": clean_int(tp)},
    }
    if score is not None and len(np.unique(y_true)) == 2:
        result["rocAuc"] = clean_float(roc_auc_score(y_true, score))
        result["averagePrecision"] = clean_float(average_precision_score(y_true, score))
    return result


def describe_amount(frame: pd.DataFrame) -> dict[str, Any]:
    amount = frame[AMOUNT_COL]
    return {
        "count": clean_int(amount.count()),
        "mean": clean_float(amount.mean()),
        "std": clean_float(amount.std()),
        "min": clean_float(amount.min()),
        "q25": clean_float(amount.quantile(0.25)),
        "median": clean_float(amount.median()),
        "q75": clean_float(amount.quantile(0.75)),
        "q95": clean_float(amount.quantile(0.95)),
        "q99": clean_float(amount.quantile(0.99)),
        "max": clean_float(amount.max()),
    }


def amount_band_analysis(frame: pd.DataFrame) -> list[dict[str, Any]]:
    edges = [-0.001, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, float("inf")]
    labels = ["0–10", "10–25", "25–50", "50–100", "100–250", "250–500", "500–1K", "1K–2.5K", "2.5K–5K", "5K–10K", "10K+"]
    bands = pd.cut(frame[AMOUNT_COL], bins=edges, labels=labels, include_lowest=True)
    grouped = frame.assign(band=bands).groupby("band", observed=False)
    rows: list[dict[str, Any]] = []
    for label in labels:
        group = grouped.get_group(label)
        count = len(group)
        fraud = int(group[TARGET].sum())
        rows.append({
            "band": label,
            "transactions": count,
            "legitimate": count - fraud,
            "fraud": fraud,
            "fraudRate": clean_float(fraud / count * 100) if count else 0,
            "meanAmount": clean_float(group[AMOUNT_COL].mean()) if count else 0,
        })
    return rows


def elapsed_time_analysis(frame: pd.DataFrame, bins: int = 24) -> list[dict[str, Any]]:
    categories = pd.cut(frame[TIME_COL], bins=bins, include_lowest=True)
    rows: list[dict[str, Any]] = []
    for interval, group in frame.groupby(categories, observed=False):
        count = len(group)
        fraud = int(group[TARGET].sum())
        rows.append({
            "start": clean_float(interval.left, 2),
            "end": clean_float(interval.right, 2),
            "label": f"{int(interval.left):,}–{int(interval.right):,}s",
            "transactions": count,
            "fraud": fraud,
            "legitimate": count - fraud,
            "fraudRate": clean_float(fraud / count * 100) if count else 0,
        })
    return rows


def log_amount_histogram(frame: pd.DataFrame, bins: int = 28) -> list[dict[str, Any]]:
    log_amount = np.log1p(frame[AMOUNT_COL].to_numpy())
    edges = np.linspace(0, max(log_amount.max(), 0.01), bins + 1)
    rows: list[dict[str, Any]] = []
    for index in range(bins):
        low, high = edges[index], edges[index + 1]
        if index == bins - 1:
            mask = (log_amount >= low) & (log_amount <= high)
        else:
            mask = (log_amount >= low) & (log_amount < high)
        group = frame.loc[mask]
        fraud = int(group[TARGET].sum())
        rows.append({
            "bin": index + 1,
            "logStart": clean_float(low),
            "logEnd": clean_float(high),
            "amountStart": clean_float(np.expm1(low), 2),
            "amountEnd": clean_float(np.expm1(high), 2),
            "legitimate": len(group) - fraud,
            "fraud": fraud,
            "transactions": len(group),
        })
    return rows


def threshold_for_recall(y_true: np.ndarray, probability: np.ndarray, recall_floor: float = 0.87) -> tuple[float, dict[str, Any]]:
    """Select a threshold on development predictions only; test labels are never used.

    The 87% floor deliberately adds a two-point safety margin above the 85%
    acceptance floor because the fraud class is small and split estimates vary.
    """
    candidates = np.unique(np.concatenate([
        np.linspace(0.001, 0.99, 198),
        np.quantile(probability, np.linspace(0.001, 0.999, 250)),
    ]))
    rows: list[dict[str, Any]] = []
    for threshold in candidates:
        predicted = (probability >= threshold).astype(int)
        tn, fp, fn, tp = confusion_matrix(y_true, predicted, labels=[0, 1]).ravel()
        precision = tp / (tp + fp) if (tp + fp) else 0.0
        recall = tp / (tp + fn) if (tp + fn) else 0.0
        f1 = 2 * precision * recall / (precision + recall) if (precision + recall) else 0.0
        rows.append({"threshold": float(threshold), "precision": precision, "recall": recall, "f1": f1, "fp": int(fp)})
    feasible = [r for r in rows if r["recall"] >= recall_floor]
    if feasible:
        selected = max(feasible, key=lambda r: (r["precision"], r["f1"], -r["fp"]))
        policy = f"Five-fold out-of-fold development predictions: maximize precision subject to recall >= {recall_floor:.0%}. This includes a safety margin above the 85% acceptance floor."
    else:
        selected = max(rows, key=lambda r: (r["recall"], r["f1"]))
        policy = f"Five-fold out-of-fold development predictions: maximize recall because the {recall_floor:.0%} selection floor was not attainable."
    return float(selected["threshold"]), {"policy": policy, **selected}


def create_charts(cleaned: pd.DataFrame, test: pd.DataFrame, evaluation: dict[str, Any], analytics: dict[str, Any], output: Path) -> None:
    output.mkdir(parents=True, exist_ok=True)
    sns.set_theme(style="whitegrid", font_scale=0.9)
    navy, cyan, red, muted = "#102a43", "#00a6a6", "#d64550", "#829ab1"
    plt.rcParams.update({"figure.facecolor": "white", "axes.titleweight": "bold", "axes.titlesize": 13})

    fig, ax = plt.subplots(figsize=(7, 4.2))
    counts = cleaned[TARGET].value_counts().sort_index()
    ax.bar(["Legitimate (0)", "Fraudulent (1)"], counts.values, color=[navy, red])
    ax.set_title("Ground-truth class distribution")
    ax.set_ylabel("Transactions")
    for i, value in enumerate(counts.values):
        ax.text(i, value, f"{value:,}", ha="center", va="bottom")
    fig.tight_layout(); fig.savefig(output / "class_distribution.png", dpi=150); plt.close(fig)

    fig, ax = plt.subplots(figsize=(8, 4.5))
    legit = np.log1p(cleaned.loc[cleaned[TARGET] == 0, AMOUNT_COL])
    fraud = np.log1p(cleaned.loc[cleaned[TARGET] == 1, AMOUNT_COL])
    bins = np.linspace(0, np.log1p(cleaned[AMOUNT_COL]).max(), 45)
    ax.hist(legit, bins=bins, density=True, alpha=0.55, label="Legitimate", color=navy)
    ax.hist(fraud, bins=bins, density=True, alpha=0.55, label="Fraudulent", color=red)
    ax.set_title("Transaction amount distribution (log1p scale)")
    ax.set_xlabel("log(1 + Amount)"); ax.set_ylabel("Density"); ax.legend()
    fig.tight_layout(); fig.savefig(output / "amount_distribution.png", dpi=150); plt.close(fig)

    time_rows = pd.DataFrame(analytics["elapsedTime"])
    fig, ax = plt.subplots(figsize=(9, 4.5))
    ax.bar(time_rows["label"], time_rows["fraudRate"], color=cyan)
    ax.set_title("Fraud rate across elapsed Time (not clock time)")
    ax.set_xlabel("Elapsed seconds from first transaction"); ax.set_ylabel("Fraud rate (%)")
    ax.tick_params(axis="x", rotation=75, labelsize=7)
    fig.tight_layout(); fig.savefig(output / "elapsed_time_distribution.png", dpi=150); plt.close(fig)

    matrix = analytics["correlationMatrix"]
    corr = pd.DataFrame(matrix["values"], index=matrix["labels"], columns=matrix["labels"])
    fig, ax = plt.subplots(figsize=(9, 7.5))
    sns.heatmap(corr, cmap="vlag", center=0, square=True, linewidths=0.2, ax=ax, cbar_kws={"shrink": 0.7})
    ax.set_title("Pearson correlation: important features and Class")
    fig.tight_layout(); fig.savefig(output / "correlation_heatmap.png", dpi=150); plt.close(fig)

    importance = pd.DataFrame(evaluation["logisticFeatureImportance"]).head(12).sort_values("coefficient")
    fig, ax = plt.subplots(figsize=(8, 5.5))
    colors = [red if value > 0 else navy for value in importance["coefficient"]]
    ax.barh(importance["feature"], importance["coefficient"], color=colors)
    ax.set_title("Class-weighted logistic regression coefficients")
    ax.set_xlabel("Standardized coefficient (positive increases fraud probability)")
    fig.tight_layout(); fig.savefig(output / "feature_importance.png", dpi=150); plt.close(fig)

    comparison = pd.DataFrame([
        {"method": values["shortName"], "Precision": values["metrics"]["precision"], "Recall": values["metrics"]["recall"], "F1": values["metrics"]["f1"]}
        for values in evaluation["methods"].values()
    ])
    plot_data = comparison.melt(id_vars="method", var_name="Metric", value_name="Score")
    fig, ax = plt.subplots(figsize=(9, 5))
    sns.barplot(data=plot_data, x="method", y="Score", hue="Metric", ax=ax, palette=[cyan, red, navy])
    ax.set_title("Detection methods on the same held-out test records")
    ax.set_xlabel(""); ax.set_ylabel("Score"); ax.set_ylim(0, 1)
    ax.tick_params(axis="x", rotation=12)
    fig.tight_layout(); fig.savefig(output / "model_comparison.png", dpi=150); plt.close(fig)

    methods = list(evaluation["methods"].items())
    fig, axes = plt.subplots(2, 2, figsize=(10, 8))
    for ax, (method_id, values) in zip(axes.ravel(), methods):
        cm = values["metrics"]["confusionMatrix"]
        matrix_values = np.array([[cm["tn"], cm["fp"]], [cm["fn"], cm["tp"]]])
        sns.heatmap(matrix_values, annot=True, fmt=",d", cmap="Blues", cbar=False, ax=ax,
                    xticklabels=["Pred. legitimate", "Pred. fraud"], yticklabels=["Actual legitimate", "Actual fraud"])
        ax.set_title(values["shortName"])
    fig.tight_layout(); fig.savefig(output / "confusion_matrices.png", dpi=150); plt.close(fig)


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the TRACE cleaning, EDA, and model evaluation pipeline.")
    parser.add_argument("--input", type=Path, default=Path("data/raw/creditcard.csv"))
    parser.add_argument("--artifacts", type=Path, default=Path("artifacts"))
    parser.add_argument("--processed", type=Path, default=Path("data/processed"))
    parser.add_argument("--charts", type=Path, default=Path("public/eda"))
    parser.add_argument("--powerbi", type=Path, default=Path("powerbi/data"))
    args = parser.parse_args()
    started = time.time()
    if not args.input.exists():
        raise FileNotFoundError(f"Dataset not found at {args.input}. Run: python scripts/download_data.py")
    for directory in [args.artifacts, args.processed, args.charts, args.powerbi, args.artifacts / "models"]:
        directory.mkdir(parents=True, exist_ok=True)

    print("[1/9] Loading and validating source data...")
    raw = pd.read_csv(args.input)
    original_rows, original_columns = raw.shape
    missing_columns = [column for column in EXPECTED_COLUMNS if column not in raw.columns]
    unexpected_columns = [column for column in raw.columns if column not in EXPECTED_COLUMNS]
    if missing_columns:
        raise ValueError(f"Missing required columns: {missing_columns}")
    raw = raw[EXPECTED_COLUMNS].copy()
    raw.insert(0, "SourceIndex", raw.index.astype(int))
    missing_by_column = {column: int(value) for column, value in raw[EXPECTED_COLUMNS].isna().sum().items() if int(value) > 0}
    total_missing = int(raw[EXPECTED_COLUMNS].isna().sum().sum())
    exact_duplicate_mask = raw.duplicated(subset=EXPECTED_COLUMNS, keep="first")
    duplicate_rows = int(exact_duplicate_mask.sum())

    numeric_nonfinite = ~np.isfinite(raw[FEATURES].to_numpy(dtype=float)).all(axis=1)
    invalid_mask = (
        (raw[AMOUNT_COL] < 0)
        | (raw[TIME_COL] < 0)
        | (~raw[TARGET].isin([0, 1]))
        | raw[EXPECTED_COLUMNS].isna().any(axis=1)
        | numeric_nonfinite
    )
    invalid_records = int(invalid_mask.sum())
    # Exact duplicates are removed first. Invalid records are then removed only for objective validation failures.
    cleaned = raw.loc[~exact_duplicate_mask & ~invalid_mask].copy().reset_index(drop=True)
    cleaned[TARGET] = cleaned[TARGET].astype(int)
    cleaned.to_csv(args.processed / "creditcard_cleaned.csv.gz", index=False, compression="gzip")
    fraud_count = int(cleaned[TARGET].sum())
    legitimate_count = int(len(cleaned) - fraud_count)

    cleaning_operations = [
        "Validated all 30 source fields plus the binary Class target.",
        "Preserved the original zero-based CSV row index as SourceIndex before any row removal.",
        f"Removed {duplicate_rows:,} exact duplicate rows across all 31 analytical columns (first occurrence retained).",
        f"Removed {invalid_records:,} objectively invalid rows (negative Time/Amount, non-binary Class, missing or non-finite values).",
        "Retained statistical outliers and high Amount values; they are not errors by default.",
        "Did not remove records merely because Amount or any other individual field matched.",
        "Exported the cleaned data with SourceIndex to data/processed/creditcard_cleaned.csv.gz.",
    ]
    quality = {
        "source": {
            "name": "European Credit Card Fraud Detection Dataset",
            "publisher": "ULB Machine Learning Group",
            "kaggleUrl": DATASET_URL,
            "downloadMirror": MIRROR_URL,
            "sha256": sha256_file(args.input),
            "groundTruth": "Original Class column (0 = legitimate, 1 = fraud)",
            "accessedAt": datetime.now(timezone.utc).isoformat(),
        },
        "originalRows": original_rows,
        "originalFraudulentTransactions": int(raw[TARGET].sum()),
        "originalLegitimateTransactions": int(original_rows - raw[TARGET].sum()),
        "fraudRowsRemovedAsExactDuplicates": int(raw.loc[exact_duplicate_mask, TARGET].sum()),
        "processedRows": len(cleaned),
        "originalColumns": original_columns,
        "processedColumns": len(FEATURES),
        "missingValues": total_missing,
        "missingByColumn": missing_by_column,
        "duplicateRows": duplicate_rows,
        "invalidRecords": invalid_records,
        "fraudulentTransactions": fraud_count,
        "legitimateTransactions": legitimate_count,
        "fraudPercentage": clean_float(fraud_count / len(cleaned) * 100),
        "legitimateToFraudRatio": clean_float(legitimate_count / fraud_count),
        "cleaningOperations": cleaning_operations,
        "checks": [
            {"check": "Expected 31-field source schema", "status": "pass", "detail": f"{len(EXPECTED_COLUMNS) - 1} predictors + Class target validated."},
            {"check": "Unexpected source columns", "status": "pass" if not unexpected_columns else "review", "detail": ", ".join(unexpected_columns) if unexpected_columns else "None"},
            {"check": "Missing values", "status": "pass" if total_missing == 0 else "review", "detail": f"{total_missing:,} missing cells"},
            {"check": "Exact duplicate policy", "status": "pass", "detail": f"{duplicate_rows:,} rows removed and documented"},
            {"check": "Invalid value validation", "status": "pass", "detail": f"{invalid_records:,} invalid rows"},
            {"check": "Class balance", "status": "review", "detail": f"Fraud prevalence {fraud_count / len(cleaned) * 100:.4f}%"},
        ],
        "limitations": [
            "V1–V28 are anonymized PCA components; their original banking meaning is unavailable.",
            "Time is elapsed seconds from the first transaction, not a real timestamp. Midnight, hour-of-day, and weekday claims are invalid.",
            "The dataset contains no customer, card, merchant, category, city, country, or genuine geolocation fields.",
            "References such as TXN-00001234 are synthetic row references only, not bank transaction identifiers.",
            "The data covers two days of European cardholder transactions from September 2013 and may not represent current banking behavior.",
            "The analysis is academic and is not a live banking integration or an approved bank fraud policy.",
            "Statistical outliers are retained. Amount alone does not establish fraud.",
        ],
        "columns": [
            {"name": "Time", "type": "numeric", "description": "Elapsed seconds from the first transaction; not wall-clock time."},
            *[{"name": f"V{i}", "type": "numeric", "description": "Anonymized PCA feature supplied by the dataset publisher."} for i in range(1, 29)],
            {"name": "Amount", "type": "numeric", "description": "Transaction amount in the dataset's original currency units."},
            {"name": "Class", "type": "binary", "description": "Ground truth: 0 legitimate, 1 fraudulent."},
        ],
    }
    write_json(args.artifacts / "data-quality.json", quality)

    print("[2/9] Running exploratory data analysis and statistical tests...")
    X = cleaned[FEATURES]
    y = cleaned[TARGET].to_numpy(dtype=int)
    train_idx, test_idx = train_test_split(np.arange(len(cleaned)), test_size=0.20, random_state=SEED, stratify=y)
    fit_idx, validation_idx = train_test_split(train_idx, test_size=0.25, random_state=SEED, stratify=y[train_idx])
    X_train, y_train = X.iloc[train_idx], y[train_idx]
    X_test, y_test = X.iloc[test_idx], y[test_idx]

    correlations = cleaned[[*FEATURES, TARGET]].corr(method="pearson")[TARGET].drop(TARGET)
    top_feature_names = correlations.abs().sort_values(ascending=False).head(12).index.tolist()
    top_features: list[dict[str, Any]] = []
    for feature in correlations.abs().sort_values(ascending=False).head(15).index:
        fraud_values = cleaned.loc[cleaned[TARGET] == 1, feature]
        legit_values = cleaned.loc[cleaned[TARGET] == 0, feature]
        correlation = float(correlations[feature])
        p_value = float(pointbiserialr(y, cleaned[feature]).pvalue)
        top_features.append({
            "feature": feature,
            "correlation": clean_float(correlation),
            "absoluteCorrelation": clean_float(abs(correlation)),
            "direction": "Higher in fraud" if correlation > 0 else "Lower in fraud",
            "fraudMean": clean_float(fraud_values.mean()),
            "legitimateMean": clean_float(legit_values.mean()),
            "fraudMedian": clean_float(fraud_values.median()),
            "legitimateMedian": clean_float(legit_values.median()),
            "pValue": p_value,
        })

    heatmap_features = list(dict.fromkeys([*top_feature_names[:10], TIME_COL, AMOUNT_COL, TARGET]))
    corr_matrix = cleaned[heatmap_features].corr(method="pearson")
    cleaned[heatmap_features].corr(method="pearson").to_csv(args.artifacts / "correlation_matrix.csv")

    statistical_tests = []
    for feature in [AMOUNT_COL, *top_feature_names[:5]]:
        fraud_values = cleaned.loc[cleaned[TARGET] == 1, feature]
        legit_values = cleaned.loc[cleaned[TARGET] == 0, feature]
        statistic, p_value = mannwhitneyu(fraud_values, legit_values, alternative="two-sided")
        statistical_tests.append({
            "feature": feature,
            "test": "Mann–Whitney U (two-sided)",
            "statistic": clean_float(statistic, 2),
            "pValue": float(p_value),
            "fraudSampleSize": len(fraud_values),
            "legitimateSampleSize": len(legit_values),
            "interpretation": "The class distributions differ statistically; effect size and operational relevance still require inspection.",
        })

    amount_q1, amount_q3 = cleaned[AMOUNT_COL].quantile([0.25, 0.75])
    amount_iqr = amount_q3 - amount_q1
    outlier_mask = (cleaned[AMOUNT_COL] < amount_q1 - 1.5 * amount_iqr) | (cleaned[AMOUNT_COL] > amount_q3 + 1.5 * amount_iqr)
    amount_outliers = {
        "method": "Tukey 1.5 × IQR on Amount",
        "lowerFence": clean_float(amount_q1 - 1.5 * amount_iqr),
        "upperFence": clean_float(amount_q3 + 1.5 * amount_iqr),
        "count": int(outlier_mask.sum()),
        "percentage": clean_float(outlier_mask.mean() * 100),
        "fraudCount": int(cleaned.loc[outlier_mask, TARGET].sum()),
        "legitimateCount": int((outlier_mask & (cleaned[TARGET] == 0)).sum()),
        "policy": "Explored only; outliers were retained because unusual values can be genuine and can carry fraud signal.",
    }

    feature_distributions = []
    for feature in top_feature_names[:4]:
        low, high = cleaned[feature].quantile([0.01, 0.99])
        if low == high:
            low, high = cleaned[feature].min(), cleaned[feature].max()
        edges = np.linspace(low, high, 17)
        bins_for_feature = []
        for index in range(16):
            left, right = edges[index], edges[index + 1]
            mask = cleaned[feature].between(left, right, inclusive="both" if index == 15 else "left")
            group = cleaned.loc[mask]
            fraud = int(group[TARGET].sum())
            bins_for_feature.append({
                "start": clean_float(left), "end": clean_float(right),
                "transactions": len(group), "fraud": fraud,
                "fraudRate": clean_float(fraud / len(group) * 100) if len(group) else 0,
            })
        feature_distributions.append({"feature": feature, "bins": bins_for_feature})

    analytics = {
        "classDistribution": [
            {"label": "Legitimate", "class": 0, "count": legitimate_count, "percentage": clean_float(legitimate_count / len(cleaned) * 100)},
            {"label": "Fraudulent", "class": 1, "count": fraud_count, "percentage": clean_float(fraud_count / len(cleaned) * 100)},
        ],
        "amountStatistics": {
            "all": describe_amount(cleaned),
            "legitimate": describe_amount(cleaned[cleaned[TARGET] == 0]),
            "fraud": describe_amount(cleaned[cleaned[TARGET] == 1]),
        },
        "amountBands": amount_band_analysis(cleaned),
        "amountHistogram": log_amount_histogram(cleaned),
        "elapsedTime": elapsed_time_analysis(cleaned),
        "elapsedTimeSummary": {
            "min": clean_float(cleaned[TIME_COL].min()),
            "max": clean_float(cleaned[TIME_COL].max()),
            "mean": clean_float(cleaned[TIME_COL].mean()),
            "median": clean_float(cleaned[TIME_COL].median()),
            "note": "Elapsed seconds only. The dataset has no genuine timestamps, so no hour-of-day or midnight analysis is claimed.",
        },
        "correlationMatrix": {"labels": heatmap_features, "values": corr_matrix.to_numpy().tolist()},
        "topFeatures": top_features,
        "featureDistributions": feature_distributions,
        "statisticalTests": statistical_tests,
        "amountOutliers": amount_outliers,
        "split": {
            "strategy": "Stratified random split; fixed seed 42",
            "developmentFitRows": len(fit_idx), "validationRows": len(validation_idx), "testRows": len(test_idx),
            "developmentFitFraud": int(y[fit_idx].sum()), "validationFraud": int(y[validation_idx].sum()), "testFraud": int(y_test.sum()),
            "note": "All model comparisons use the same held-out test records. Transformations and thresholds are fitted/selected without test labels.",
        },
    }
    write_json(args.artifacts / "analytics.json", analytics)

    print("[3/9] Training class-weighted logistic candidates on development data...")
    X_fit, y_fit = X.iloc[fit_idx], y[fit_idx]
    X_validation, y_validation = X.iloc[validation_idx], y[validation_idx]
    development_scaler = StandardScaler().fit(X_fit)
    X_fit_scaled = development_scaler.transform(X_fit)
    X_validation_scaled = development_scaler.transform(X_validation)
    candidates: list[dict[str, Any]] = []
    fitted_candidates: dict[str, LogisticRegression] = {}
    for weight in [5, 10, 20, 30, "balanced"]:
        model = LogisticRegression(class_weight={0: 1, 1: weight} if weight != "balanced" else "balanced", max_iter=1500, solver="lbfgs", random_state=SEED)
        model.fit(X_fit_scaled, y_fit)
        probability = model.predict_proba(X_validation_scaled)[:, 1]
        ap = average_precision_score(y_validation, probability)
        candidates.append({"classWeight": weight, "validationAveragePrecision": clean_float(ap), "iterations": int(model.n_iter_[0])})
        fitted_candidates[str(weight)] = model
    best_candidate = max(candidates, key=lambda row: row["validationAveragePrecision"] or 0)
    selected_weight = best_candidate["classWeight"]

    # Build out-of-fold development predictions for a lower-variance operating threshold.
    oof_probability = np.zeros(len(y_train), dtype=float)
    fold_summaries: list[dict[str, Any]] = []
    fold_models: list[dict[str, Any]] = []
    cross_validation = StratifiedKFold(n_splits=5, shuffle=True, random_state=SEED)
    for fold_number, (fold_fit, fold_validation) in enumerate(cross_validation.split(X_train, y_train), start=1):
        fold_scaler = StandardScaler().fit(X_train.iloc[fold_fit])
        fold_model = LogisticRegression(
            class_weight={0: 1, 1: selected_weight} if selected_weight != "balanced" else "balanced",
            max_iter=1500, solver="lbfgs", random_state=SEED,
        ).fit(fold_scaler.transform(X_train.iloc[fold_fit]), y_train[fold_fit])
        oof_probability[fold_validation] = fold_model.predict_proba(fold_scaler.transform(X_train.iloc[fold_validation]))[:, 1]
        fold_models.append({"scaler": fold_scaler, "model": fold_model})
        fold_summaries.append({"fold": fold_number, "fitRows": len(fold_fit), "validationRows": len(fold_validation), "validationFraud": int(y_train[fold_validation].sum())})
    selected_threshold, threshold_selection = threshold_for_recall(y_train, oof_probability)
    threshold_selection["outOfFoldAveragePrecision"] = clean_float(average_precision_score(y_train, oof_probability))
    threshold_selection["folds"] = fold_summaries

    # Refit the selected specification on all 80% development records. The threshold remains OOF-derived.
    final_scaler = StandardScaler().fit(X_train)
    X_train_scaled = final_scaler.transform(X_train)
    X_test_scaled = final_scaler.transform(X_test)
    final_logistic = LogisticRegression(
        class_weight={0: 1, 1: selected_weight} if selected_weight != "balanced" else "balanced",
        max_iter=1500, solver="lbfgs", random_state=SEED,
    ).fit(X_train_scaled, y_train)
    # Use the same five-member ensemble that produced the OOF calibration.
    logistic_probability = np.mean([
        member["model"].predict_proba(member["scaler"].transform(X_test))[:, 1]
        for member in fold_models
    ], axis=0)
    logistic_prediction = (logistic_probability >= selected_threshold).astype(int)

    baseline = Pipeline([
        ("scaler", StandardScaler()),
        ("model", LogisticRegression(class_weight="balanced", max_iter=1500, solver="lbfgs", random_state=SEED)),
    ]).fit(X_train, y_train)
    baseline_probability = baseline.predict_proba(X_test)[:, 1]
    baseline_prediction = baseline.predict(X_test)
    print(f"      Selected class weight={selected_weight}, validation threshold={selected_threshold:.5f}")

    print("[4/9] Training Isolation Forest on development data...")
    isolation_pipeline = Pipeline([
        ("scaler", StandardScaler()),
        ("model", IsolationForest(n_estimators=220, contamination=0.005, max_samples="auto", random_state=SEED, n_jobs=-1)),
    ])
    isolation_pipeline.fit(X_train, y_train)
    isolation_prediction = (isolation_pipeline.predict(X_test) == -1).astype(int)
    isolation_anomaly_score = -isolation_pipeline.decision_function(X_test)

    print("[5/9] Applying transparent statistical rules...")
    # Use explicit point-biserial values from development data only.
    train_feature_corr = {feature: float(pointbiserialr(y_train, X_train[feature]).statistic) for feature in PCA_FEATURES}
    rule_features = sorted(train_feature_corr, key=lambda feature: abs(train_feature_corr[feature]), reverse=True)[:6]
    legitimate_train = X_train.loc[y_train == 0]
    rule_candidate_rows: list[dict[str, Any]] = []
    rule_candidate_params: dict[str, tuple[float, int]] = {}
    validation_legit = X_validation.loc[y_validation == 0]
    for amount_quantile in [0.95, 0.975, 0.99, 0.995]:
        amount_threshold_candidate = float(legitimate_train[AMOUNT_COL].quantile(amount_quantile))
        medians = legitimate_train[rule_features].median()
        iqrs = (legitimate_train[rule_features].quantile(0.75) - legitimate_train[rule_features].quantile(0.25)).replace(0, np.nan)
        scales = (iqrs / 1.349).fillna(legitimate_train[rule_features].std().replace(0, 1.0))
        robust_z = ((X_validation[rule_features] - medians) / scales).abs()
        extreme_count_validation = (robust_z > 6).sum(axis=1).to_numpy()
        for minimum_extremes in [1, 2, 3]:
            amount_flag_validation = (X_validation[AMOUNT_COL] > amount_threshold_candidate).to_numpy()
            prediction_validation = (amount_flag_validation | (extreme_count_validation >= minimum_extremes)).astype(int)
            candidate_metrics = metrics_for(y_validation, prediction_validation)
            key = f"{amount_quantile}-{minimum_extremes}"
            rule_candidate_params[key] = (amount_threshold_candidate, minimum_extremes)
            rule_candidate_rows.append({
                "key": key, "amountQuantile": amount_quantile, "minimumExtremes": minimum_extremes,
                "amountThreshold": clean_float(amount_threshold_candidate), **candidate_metrics,
            })
    feasible_rules = [row for row in rule_candidate_rows if (row["recall"] or 0) >= 0.85]
    if feasible_rules:
        selected_rule = max(feasible_rules, key=lambda row: (row["precision"] or 0, row["f1"] or 0))
        rule_policy = "Validation: maximize precision among transparent rules with recall >= 85%."
    else:
        selected_rule = max(rule_candidate_rows, key=lambda row: (row["f1"] or 0, row["recall"] or 0))
        rule_policy = "Validation: maximize F1 because no candidate reached 85% recall."
    amount_threshold, minimum_extremes = rule_candidate_params[selected_rule["key"]]
    rule_medians = legitimate_train[rule_features].median()
    rule_iqrs = (legitimate_train[rule_features].quantile(0.75) - legitimate_train[rule_features].quantile(0.25)).replace(0, np.nan)
    rule_scales = (rule_iqrs / 1.349).fillna(legitimate_train[rule_features].std().replace(0, 1.0))
    test_robust_z = ((X_test[rule_features] - rule_medians) / rule_scales).abs()
    test_extreme_count = (test_robust_z > 6).sum(axis=1).to_numpy()
    test_amount_flag = (X_test[AMOUNT_COL] > amount_threshold).to_numpy()
    test_pattern_flag = test_extreme_count >= minimum_extremes
    rule_prediction = (test_amount_flag | test_pattern_flag).astype(int)
    amount_component = (X_test[AMOUNT_COL] / amount_threshold).clip(upper=2).to_numpy()
    rule_score = np.maximum(amount_component, test_extreme_count / minimum_extremes)
    train_extreme_count = ((X_train[rule_features] - rule_medians).abs().div(rule_scales) > 6).sum(axis=1).to_numpy()
    train_amount_flag = (X_train[AMOUNT_COL] > amount_threshold).to_numpy()
    train_rule_prediction = (train_amount_flag | (train_extreme_count >= minimum_extremes)).astype(int)

    print("[6/9] Evaluating every method on identical held-out records...")
    method_metrics = {
        "logistic_regression": metrics_for(y_test, logistic_prediction, logistic_probability),
        "logistic_baseline": metrics_for(y_test, baseline_prediction, baseline_probability),
        "isolation_forest": metrics_for(y_test, isolation_prediction, isolation_anomaly_score),
        "rule_based": metrics_for(y_test, rule_prediction, rule_score),
    }
    champion_fp = method_metrics["logistic_regression"]["falsePositives"]
    baseline_fp = method_metrics["logistic_baseline"]["falsePositives"]
    fp_reduction = (baseline_fp - champion_fp) / baseline_fp * 100 if baseline_fp else 0
    acceptance = {
        "targets": {"approaches": 3, "recall": 0.85, "precision": 0.10, "falsePositiveReduction": 40},
        "champion": "logistic_regression",
        "baseline": "logistic_baseline",
        "approachCount": 3,
        "approachTargetMet": True,
        "recallTargetMet": method_metrics["logistic_regression"]["recall"] >= 0.85,
        "precisionTargetMet": method_metrics["logistic_regression"]["precision"] >= 0.10,
        "falsePositiveReductionPercent": clean_float(fp_reduction),
        "falsePositiveReductionTargetMet": fp_reduction >= 40 and method_metrics["logistic_regression"]["recall"] >= 0.85,
        "note": "Targets are evaluated on the untouched test set. Misses are reported without tuning on test labels.",
    }

    precision_curve, recall_curve, pr_thresholds = precision_recall_curve(y_test, logistic_probability)
    fpr_curve, tpr_curve, roc_thresholds = roc_curve(y_test, logistic_probability)
    curve_indices = np.unique(np.linspace(0, len(precision_curve) - 1, min(120, len(precision_curve))).astype(int))
    roc_indices = np.unique(np.linspace(0, len(fpr_curve) - 1, min(120, len(fpr_curve))).astype(int))
    threshold_curve = []
    for threshold in np.linspace(0.05, 0.95, 91):
        pred = (logistic_probability >= threshold).astype(int)
        values = metrics_for(y_test, pred)
        threshold_curve.append({"threshold": clean_float(threshold, 3), "precision": values["precision"], "recall": values["recall"], "f1": values["f1"], "falsePositives": values["falsePositives"]})

    coefficients = final_logistic.coef_[0]
    feature_importance = sorted([
        {"feature": feature, "coefficient": clean_float(coefficient), "absoluteCoefficient": clean_float(abs(coefficient)),
         "direction": "Increases fraud probability" if coefficient > 0 else "Decreases fraud probability"}
        for feature, coefficient in zip(FEATURES, coefficients)
    ], key=lambda row: row["absoluteCoefficient"], reverse=True)

    methods = {
        "logistic_regression": {
            "id": "logistic_regression", "name": "Class-weighted Logistic Regression", "shortName": "Logistic (tuned)",
            "family": "Supervised linear classifier", "probabilityOutput": True,
            "description": "Five-fold class-weighted logistic ensemble with standardized Time, Amount, and V1–V28. Weight and threshold were selected on development data only; test probabilities are the mean of fold-model probabilities.",
            "metrics": method_metrics["logistic_regression"],
            "parameters": {"classWeight": selected_weight, "threshold": clean_float(selected_threshold), "solver": "lbfgs", "maxIterations": 1500, "ensembleMembers": 5, "probabilityAggregation": "Arithmetic mean of five fold-model probabilities"},
        },
        "isolation_forest": {
            "id": "isolation_forest", "name": "Isolation Forest", "shortName": "Isolation Forest",
            "family": "Unsupervised anomaly detection", "probabilityOutput": False,
            "description": "Ensemble isolation of unusual multivariate patterns. Higher anomaly scores indicate more unusual records; scores are not probabilities.",
            "metrics": method_metrics["isolation_forest"],
            "parameters": {"trees": 220, "contamination": 0.005, "randomState": SEED},
        },
        "rule_based": {
            "id": "rule_based", "name": "Transparent Statistical Rules", "shortName": "Statistical rules",
            "family": "Rule-based statistical anomaly detection", "probabilityOutput": False,
            "description": f"Flag Amount above the development legitimate {selected_rule['amountQuantile']:.1%} quantile or at least {minimum_extremes} of six features beyond a robust |z| > 6 boundary.",
            "metrics": method_metrics["rule_based"],
            "parameters": {"amountThreshold": clean_float(amount_threshold), "amountQuantile": selected_rule["amountQuantile"], "minimumExtremeFeatures": minimum_extremes, "robustZBoundary": 6, "features": rule_features, "selectionPolicy": rule_policy},
        },
        "logistic_baseline": {
            "id": "logistic_baseline", "name": "Balanced Logistic Baseline", "shortName": "Logistic baseline",
            "family": "Baseline supervised classifier", "probabilityOutput": True,
            "description": "Class-balanced logistic regression with the conventional 0.50 probability threshold; used as the false-positive reduction comparator.",
            "metrics": method_metrics["logistic_baseline"],
            "parameters": {"classWeight": "balanced", "threshold": 0.5},
        },
    }
    evaluation = {
        "scope": "Held-out test set only; identical records for every method",
        "testRows": len(test_idx), "testFraud": int(y_test.sum()), "testLegitimate": int(len(test_idx) - y_test.sum()),
        "champion": "logistic_regression", "baseline": "logistic_baseline",
        "methods": methods,
        "acceptance": acceptance,
        "modelSelection": {
            "logisticCandidates": candidates, "selectedClassWeight": selected_weight,
            "thresholdSelection": threshold_selection,
            "ruleSelectionPolicy": rule_policy,
            "leakageControl": "Scalers were fitted on development records only. Candidate weights used a validation split and operating thresholds used five-fold out-of-fold development predictions. Test labels were reserved for final evaluation.",
        },
        "curves": {
            "precisionRecall": [{"precision": clean_float(precision_curve[i]), "recall": clean_float(recall_curve[i])} for i in curve_indices],
            "roc": [{"falsePositiveRate": clean_float(fpr_curve[i]), "truePositiveRate": clean_float(tpr_curve[i])} for i in roc_indices],
            "thresholds": threshold_curve,
        },
        "logisticFeatureImportance": feature_importance,
        "ruleCandidates": rule_candidate_rows,
        "interpretation": {
            "precision": "Of transactions flagged by a method, the proportion that are actually labelled fraudulent.",
            "recall": "Of all actual fraudulent transactions in the held-out test set, the proportion detected.",
            "falsePositives": "Legitimate transactions incorrectly flagged; these create review friction.",
            "falseNegatives": "Fraudulent transactions missed by the method; these are the most direct detection gap.",
            "specificity": "Of actual legitimate transactions, the proportion correctly left unflagged.",
            "probabilityWarning": "Isolation Forest scores and rule scores are not calibrated fraud probabilities. Actual labels and predictions are separate fields.",
        },
    }
    write_json(args.artifacts / "evaluation.json", evaluation)

    model_metadata = {
        "champion": "logistic_regression",
        "dataset": {"rowsAfterCleaning": len(cleaned), "features": FEATURES, "target": TARGET, "source": DATASET_URL},
        "split": analytics["split"],
        "methods": methods,
        "selection": evaluation["modelSelection"],
        "limitations": [
            "A model prediction is not proof of fraud. It is a prioritization signal requiring review.",
            "Performance is measured on historical labelled data and does not guarantee future performance.",
            "The Isolation Forest anomaly score and rule score are not calibrated probabilities.",
            "The academic model must not be used as the sole basis for declining a real transaction.",
        ],
    }
    write_json(args.artifacts / "models.json", model_metadata)
    joblib.dump({
        "foldModels": fold_models,
        "fullDataScaler": final_scaler,
        "fullDataModel": final_logistic,
        "threshold": selected_threshold,
        "features": FEATURES,
        "prediction": "Mean of foldModels probabilities",
    }, args.artifacts / "models" / "logistic_regression.joblib")
    joblib.dump(isolation_pipeline, args.artifacts / "models" / "isolation_forest.joblib")
    rule_model = {"features": rule_features, "medians": rule_medians.to_dict(), "scales": rule_scales.to_dict(), "amountThreshold": amount_threshold, "minimumExtremes": minimum_extremes, "robustZBoundary": 6}
    joblib.dump(rule_model, args.artifacts / "models" / "rule_based.joblib")

    print("[7/9] Exporting transaction-level test predictions and BI files...")
    test_frame = cleaned.iloc[test_idx].copy()
    references = [f"TXN-{index:07d}" for index in test_frame["SourceIndex"]]
    transaction_records = []
    feature_values = test_frame[PCA_FEATURES].round(6)
    for position, (_, row) in enumerate(test_frame.iterrows()):
        transaction_records.append({
            "reference": references[position],
            "referenceType": "Synthetic row reference; not a bank identifier",
            "sourceIndex": int(row["SourceIndex"]),
            "time": clean_float(row[TIME_COL], 2),
            "amount": clean_float(row[AMOUNT_COL], 2),
            "actualClass": int(row[TARGET]),
            "features": {feature: clean_float(feature_values.iloc[position][feature], 6) for feature in PCA_FEATURES},
            "logisticProbability": clean_float(logistic_probability[position], 6),
            "baselineProbability": clean_float(baseline_probability[position], 6),
            "isolationAnomalyScore": clean_float(isolation_anomaly_score[position], 6),
            "ruleScore": clean_float(rule_score[position], 6),
            "ruleAmountFlag": bool(test_amount_flag[position]),
            "ruleExtremeCount": int(test_extreme_count[position]),
            "predictions": {
                "logistic_regression": int(logistic_prediction[position]),
                "logistic_baseline": int(baseline_prediction[position]),
                "isolation_forest": int(isolation_prediction[position]),
                "rule_based": int(rule_prediction[position]),
            },
        })
    write_json(args.artifacts / "transactions.json", {
        "scope": "Held-out test records only",
        "referencePolicy": "Synthetic references based on original zero-based CSV row index.",
        "count": len(transaction_records), "records": transaction_records,
    })

    bi_frame = pd.DataFrame({
        "TransactionReference": references,
        "ReferenceType": "Synthetic row reference",
        "SourceIndex": test_frame["SourceIndex"].to_numpy(),
        "ElapsedSeconds": test_frame[TIME_COL].to_numpy(),
        "Amount": test_frame[AMOUNT_COL].to_numpy(),
        "ActualClass": y_test,
        "LogisticProbability": logistic_probability,
        "LogisticPrediction": logistic_prediction,
        "BaselinePrediction": baseline_prediction,
        "IsolationForestAnomalyScore": isolation_anomaly_score,
        "IsolationForestPrediction": isolation_prediction,
        "RuleScore": rule_score,
        "RuleAmountFlag": test_amount_flag.astype(int),
        "RuleExtremeCount": test_extreme_count,
        "RulePrediction": rule_prediction,
    })
    bi_frame.to_csv(args.powerbi / "held_out_predictions.csv", index=False)
    pd.DataFrame([{"Method": values["name"], **values["metrics"]} for values in methods.values()]).to_csv(args.powerbi / "model_comparison.csv", index=False)
    pd.DataFrame(analytics["amountBands"]).to_csv(args.powerbi / "amount_bands.csv", index=False)
    pd.DataFrame(analytics["elapsedTime"]).to_csv(args.powerbi / "elapsed_time_analysis.csv", index=False)
    pd.DataFrame(feature_importance).to_csv(args.powerbi / "feature_importance.csv", index=False)
    pd.DataFrame(analytics["topFeatures"]).to_csv(args.powerbi / "feature_correlations.csv", index=False)
    write_json(args.powerbi / "data_quality.json", quality)

    print("[8/9] Generating actual charts and narrative findings...")
    create_charts(cleaned, test_frame, evaluation, analytics, args.charts)
    top = analytics["topFeatures"][0]
    fraud_median = analytics["amountStatistics"]["fraud"]["median"]
    legit_median = analytics["amountStatistics"]["legitimate"]["median"]
    champion_metrics = method_metrics["logistic_regression"]
    insights = {
        "generatedFrom": "Actual cleaned dataset and held-out model evaluation",
        "patterns": [
            {"title": "Strongest linear association", "finding": f"{top['feature']} has the largest absolute Pearson correlation with Class (r = {top['correlation']:.4f}); values tend to be {top['direction'].lower()}.", "evidence": f"Fraud median {top['fraudMedian']:.4f}; legitimate median {top['legitimateMedian']:.4f}."},
            {"title": "Amount distribution", "finding": f"Median Amount is {fraud_median:.2f} for fraud versus {legit_median:.2f} for legitimate transactions.", "evidence": "Distributions overlap substantially; Amount alone is not a reliable fraud rule."},
            {"title": "Class imbalance", "finding": f"Only {fraud_count:,} of {len(cleaned):,} cleaned transactions are labelled fraud ({fraud_count / len(cleaned) * 100:.4f}%).", "evidence": f"There are {legitimate_count / fraud_count:.1f} legitimate transactions for every fraudulent one."},
            {"title": "Elapsed Time limitation", "finding": "Time is elapsed seconds from the first transaction.", "evidence": "No midnight, hour-of-day, weekday, geographic, or merchant claim is made."},
        ],
        "modelFindings": [
            f"Tuned logistic regression detected {champion_metrics['truePositives']:,} of {int(y_test.sum()):,} held-out fraud cases (recall {champion_metrics['recall']:.3%}).",
            f"It produced {champion_metrics['falsePositives']:,} false positives and {champion_metrics['falseNegatives']:,} false negatives on the same {len(test_idx):,} test records.",
            f"False positives changed by {fp_reduction:.2f}% versus the balanced logistic baseline under the required recall constraint.",
            f"Isolation Forest flagged {method_metrics['isolation_forest']['flaggedCount']:,} records and achieved recall {method_metrics['isolation_forest']['recall']:.3%}; its anomaly score is not a probability.",
            f"The selected rule uses Amount > {amount_threshold:.2f} or >= {minimum_extremes} extreme features among {', '.join(rule_features)}.",
        ],
        "businessInsights": [
            "Review queues should prioritize high-probability cases while tracking missed fraud separately from investigator workload.",
            "Precision and recall must be read together under extreme imbalance; accuracy alone is not evidence of useful detection.",
            "Rules are interpretable baselines, not bank-approved policies. Thresholds require local validation and governance before any operational use.",
            "PCA feature findings support model analysis but do not reveal customer identity, merchant type, or transaction location.",
        ],
        "highRiskCharacteristics": [
            {"feature": row["feature"], "direction": row["direction"], "correlation": row["correlation"], "fraudMedian": row["fraudMedian"], "legitimateMedian": row["legitimateMedian"]}
            for row in analytics["topFeatures"][:8]
        ],
    }
    write_json(args.artifacts / "insights.json", insights)

    metadata = {
        "project": "TRACE – Fraud Intelligence Platform",
        "tagline": "SEE THE PATTERN. STOP THE FRAUD.",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "pipelineVersion": "1.0.0",
        "seed": SEED,
        "runtimeSeconds": clean_float(time.time() - started, 2),
        "environment": {"python": platform.python_version(), "pandas": pd.__version__, "numpy": np.__version__, "scikitLearn": sklearn.__version__},
        "input": {"path": str(args.input), "sha256": quality["source"]["sha256"], "rows": original_rows, "columns": original_columns},
        "outputs": ["data-quality.json", "analytics.json", "models.json", "evaluation.json", "transactions.json", "insights.json", "correlation_matrix.csv"],
        "workflow": ["Dataset", "Cleaning", "EDA", "Feature Processing", "Model Training", "Fraud Detection", "Evaluation", "Dashboard"],
    }
    write_json(args.artifacts / "pipeline-metadata.json", metadata)
    print(f"[9/9] Complete in {time.time() - started:.1f}s. Champion metrics: {champion_metrics}")


if __name__ == "__main__":
    main()