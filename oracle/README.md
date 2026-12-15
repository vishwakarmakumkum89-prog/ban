# TRACE Oracle SQL guide

## Files

- `schema.sql`: transaction, prediction, and data-quality tables with constraints and indexes.
- `data_cleaning.sql`: exact-duplicate audit and an explicitly commented deletion template.
- `analytics.sql`: Oracle SQL for data quality, EDA, statistical analysis, correlations, confusion matrices, and model comparison.
- `sqlldr.ctl`: SQL*Loader mapping for the cleaned CSV.

## Typical SQLcl workflow

```sql
@oracle/schema.sql
```

Decompress the cleaned export and load it with SQL*Loader, then run:

```sql
@oracle/analytics.sql
```

For `MODEL_PREDICTIONS`, import the long-format prediction rows with one row per `SOURCE_INDEX` and `METHOD_ID`. `FRAUD_PROBABILITY` is populated only for logistic methods; `ANOMALY_SCORE` and `RULE_SCORE` are non-probability scores.

`TIME_ELAPSED` is seconds from the first transaction. Do not convert it to a fabricated clock timestamp. The V1–V28 columns are anonymized PCA values. No customer, card, merchant, or geographic fields are fabricated.
