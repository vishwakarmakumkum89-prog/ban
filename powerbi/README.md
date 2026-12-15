# TRACE Power BI report guide

The repository includes real exports and a theme. A `.pbix` binary is not generated on Linux; follow these steps in Power BI Desktop to build the report without changing any values.

## 1. Import data

Use **Get data → Text/CSV** for:

| File | Suggested table |
|---|---|
| `powerbi/data/held_out_predictions.csv` | `Predictions` |
| `powerbi/data/model_comparison.csv` | `ModelComparison` |
| `powerbi/data/amount_bands.csv` | `AmountBands` |
| `powerbi/data/elapsed_time_analysis.csv` | `ElapsedTime` |
| `powerbi/data/feature_importance.csv` | `FeatureImportance` |
| `powerbi/data/feature_correlations.csv` | `FeatureCorrelations` |
| `powerbi/data/data_quality.json` | `DataQuality` (JSON connector) |

Optional full cleaned data: decompress `data/processed/creditcard_cleaned.csv.gz`, then import it as `Transactions`. Create `Transactions[SOURCE_INDEX]` 1 → * `Predictions[SourceIndex]`, single direction.

Set `Amount`, `ElapsedSeconds`, probabilities, and scores to Decimal number; class and prediction fields to Whole number; reference fields to Text.

## 2. Apply theme

**View → Themes → Browse for themes → `powerbi/trace_theme.json`**.

## 3. Create DAX measures

Create an empty table named `Measures`, then add:

```DAX
Test Records = COUNTROWS('Predictions')
Actual Fraud = SUM('Predictions'[ActualClass])
Actual Legitimate = [Test Records] - [Actual Fraud]
Fraud Prevalence % = DIVIDE([Actual Fraud], [Test Records]) * 100
Flagged Transactions = SUM('Predictions'[LogisticPrediction])

TP = CALCULATE(COUNTROWS('Predictions'), 'Predictions'[ActualClass] = 1, 'Predictions'[LogisticPrediction] = 1)
FP = CALCULATE(COUNTROWS('Predictions'), 'Predictions'[ActualClass] = 0, 'Predictions'[LogisticPrediction] = 1)
FN = CALCULATE(COUNTROWS('Predictions'), 'Predictions'[ActualClass] = 1, 'Predictions'[LogisticPrediction] = 0)
TN = CALCULATE(COUNTROWS('Predictions'), 'Predictions'[ActualClass] = 0, 'Predictions'[LogisticPrediction] = 0)

Accuracy = DIVIDE([TP] + [TN], [Test Records])
Precision = DIVIDE([TP], [TP] + [FP])
Recall = DIVIDE([TP], [TP] + [FN])
F1 = DIVIDE(2 * [Precision] * [Recall], [Precision] + [Recall])
Specificity = DIVIDE([TN], [TN] + [FP])
False Positive Rate = DIVIDE([FP], [FP] + [TN])
Balanced Accuracy = ([Recall] + [Specificity]) / 2
Total Amount = SUM('Predictions'[Amount])
```

For Isolation Forest, replace `LogisticPrediction` with `IsolationForestPrediction`. For rules, use `RulePrediction`. Do not label `IsolationForestAnomalyScore` or `RuleScore` as a probability.

## 4. Build report pages

### Executive overview
- Cards: Test Records, Actual Fraud, Fraud Prevalence %, Flagged Transactions, Precision, Recall, F1.
- Donut: ActualClass using Actual Fraud and Actual Legitimate.
- Combo chart: `AmountBands[band]`, transactions and fraud rate.
- Slicers: ActualClass, Amount range, ElapsedSeconds range.

### Fraud analytics
- Amount band clustered column + fraud-rate line.
- Elapsed Time fraud count and fraud-rate chart. Label axis **Elapsed seconds — not clock time**.
- FeatureCorrelation bar chart sorted by absolute correlation.
- FeatureImportance coefficient chart.
- Optional decomposition tree using ActualClass and prediction fields.

### Transaction explorer
- Table: TransactionReference, ElapsedSeconds, Amount, ActualClass, LogisticPrediction, LogisticProbability, IsolationForestPrediction, RulePrediction.
- Search slicer: TransactionReference.
- Filters: class, prediction, Amount, ElapsedSeconds.
- Add a tooltip page for row details. Keep the “Synthetic row reference” label visible.

### Model performance
- Matrix: ActualClass rows, LogisticPrediction columns, count of records.
- Cards: TP, FP, FN, TN, Accuracy, Precision, Recall, F1, Specificity, False Positive Rate.
- Clustered bar chart from ModelComparison for precision, recall, F1, specificity.
- FP/FN comparison across methods.

### Data quality & methodology
- Original/processed counts, duplicates, invalid records, missing cells, class imbalance.
- Cleaning operations and dataset limitations from DataQuality.
- Workflow: Dataset → Cleaning → EDA → Feature Processing → Model Training → Fraud Detection → Evaluation → Dashboard.

## 5. Refresh

Rerun:

```bash
python scripts/trace_pipeline.py
```

Then use **Refresh** in Power BI Desktop. Values must come from the regenerated exports. Never manually edit exported model results.

## Interpretation controls

- Actual labels and predictions are different columns.
- All model comparison rows are evaluated on the same held-out records.
- Full-dataset EDA counts and held-out test counts are not interchangeable.
- Time is elapsed seconds. Do not create hour, midnight, weekday, or geographic claims.
- There are no real customer, card, merchant, category, or location fields.
