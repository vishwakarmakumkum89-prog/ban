# TRACE — Fraud Intelligence Platform

**SEE THE PATTERN. STOP THE FRAUD.**

TRACE is an academic, end-to-end credit-card fraud analytics application. It combines reproducible data cleaning, EDA, statistical testing, three detection approaches, held-out evaluation, a Next.js analytics API and dashboard, an equivalent FastAPI service, Oracle SQL, Power BI assets, and a downloadable report.

## Implementation audit

The supplied workspace was a minimal Next.js/PostgreSQL starter, not an existing Vite/FastAPI TRACE project. There was no dataset, dashboard, model, Python backend, or useful TRACE code to preserve.

- **Preview root cause:** `/index.html` was not a valid application entry because Next.js App Router serves `/` through `src/app/page.tsx`. `next.config.ts` now redirects `/index.html` to `/`; APIs remain under `/api`.
- **Runtime adaptation:** The supported single-service Arena runtime uses Next.js route handlers. A fully implemented FastAPI service is included for split deployment.
- **Data:** The authentic ULB dataset is downloaded and processed by Python; dashboard values are not hardcoded.
- **Database:** Oracle SQL is provided as requested. The integrated web preview reads versioned analytics artifacts, so it does not require a 284k-row runtime database import.

## Verified dataset result

| Measure | Value |
|---|---:|
| Original rows | 284,807 |
| Original columns | 30 predictors + Class |
| Original fraud / legitimate | 492 / 284,315 |
| Exact duplicates removed | 1,081 (including 19 fraud rows) |
| Cleaned rows | 283,726 |
| Cleaned fraud / legitimate | 473 / 283,253 |
| Missing / invalid | 0 / 0 |
| Cleaned fraud percentage | 0.16671% |
| Held-out test | 56,746 rows; 95 fraud |

Exact duplicates are removed across all analytical columns with the first occurrence retained. The original row index is preserved. Outliers are not removed.

## Actual held-out model results

These values are generated in `artifacts/evaluation.json` and are shown without test-set tuning to force a pass.

| Method | TP | FP | FN | TN | Precision | Recall | F1 | Specificity |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Class-weighted logistic ensemble | 78 | 226 | 17 | 56,425 | 25.66% | 82.11% | 39.10% | 99.60% |
| Isolation Forest | 39 | 242 | 56 | 56,409 | 13.88% | 41.05% | 20.74% | 99.57% |
| Transparent statistical rules | 74 | 865 | 21 | 55,786 | 7.88% | 77.89% | 14.31% | 98.47% |
| Balanced logistic baseline | 83 | 1,389 | 12 | 55,262 | 5.64% | 87.37% | 10.59% | 97.55% |

The tuned ensemble reduces false positives by **83.73%** versus baseline, but its **82.11% recall misses the 85% target**. Therefore the joint false-positive-reduction criterion is also marked missed. Precision exceeds 10%, and all three required approaches are implemented. The app exposes these results directly.

## Architecture

```text
Next.js App Router + React + TypeScript + Tailwind + Recharts
  ├─ Server-rendered shell and client analytics workspace
  ├─ /api/* route handlers for the integrated Arena preview
  └─ artifacts/*.json + public/eda/*.png

Python pipeline (Pandas / NumPy / SciPy / Scikit-learn)
  ├─ Download and validate source data
  ├─ Clean and export data + data-quality report
  ├─ EDA, statistical tests, and chart generation
  ├─ Rule detector + Isolation Forest + logistic ensemble
  └─ Held-out predictions, metrics, model files, BI exports

FastAPI (optional split backend)
  └─ Same endpoints and same artifact source of truth
```

## Quick start

### 1. Install and process

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python scripts/download_data.py
python scripts/trace_pipeline.py
npm install
npm run dev
```

Open `http://localhost:3000`. Open `http://localhost:3000/index.html` to verify the redirect. The health endpoint is `http://localhost:3000/api/health`.

### 2. FastAPI split service

```bash
uvicorn backend.app.main:app --reload --port 8000
```

Open `http://localhost:8000/docs` or `/api/health`. Running from `backend/` with `uvicorn app.main:app` is also supported.

### 3. Validation

```bash
python -m unittest discover -s tests -v
npx next typegen
npm exec tsc -- --noEmit --pretty false
npm run build
```

## API endpoints

Both the integrated Next.js API and FastAPI expose:

- `GET /api/health`
- `GET /api/summary?method=logistic_regression`
- `GET /api/analytics`
- `GET /api/models`
- `GET /api/evaluation`
- `GET /api/data-quality`
- `GET /api/insights`
- `GET /api/transactions?search=&class=all&flagged=all&method=logistic_regression&page=1&pageSize=25`
- `GET /api/export?type=transactions&method=logistic_regression`
- `GET /api/export?type=model-comparison`
- `GET /api/export?type=quality|evaluation|analytics`
- `GET /api/report`

Transaction filters: `search`, `class`, `flagged`, `minAmount`, `maxAmount`, `minTime`, `maxTime`, `sortBy`, `sortOrder`, `page`, `pageSize`. Invalid methods and ranges return validation errors.

## Project structure

```text
artifacts/              Versioned JSON, metrics, and model files
backend/app/main.py     FastAPI service
notebooks/              Academic analysis notebook
oracle/                 Schema, cleaning, analytical SQL, SQL*Loader
powerbi/                Theme, report guide, real CSV/JSON exports
public/eda/             Matplotlib/Seaborn figures
scripts/                Download and full analytics pipeline
src/app/api/            Integrated Next.js route handlers
src/components/         Dashboard and analytical sections
src/lib/                Artifact loading, validation, types, formatting
tests/                  Artifact/model/API tests
```

## Data limitations

- V1–V28 are anonymized PCA components.
- `Time` is elapsed seconds, not a real clock timestamp.
- No genuine customer, card, merchant, category, city, country, or geolocation data exists.
- References such as `TXN-00001234` are synthetic row references, not bank IDs.
- The data covers two days of European cardholder transactions from September 2013 and may not represent current behavior.
- Model output is not proof of fraud or an approved banking rule. Real deployment would need current data, governance, drift monitoring, fairness testing, and human review.

## Deployment

- **Vercel:** The Next.js application and integrated route handlers are deployment-compatible; `outputFileTracingIncludes` includes analytics artifacts.
- **FastAPI container:** `backend/Dockerfile` builds the API service with Uvicorn. Configure `CORS_ORIGINS` for the frontend origin.
- **Power BI:** Follow `powerbi/README.md` with the included theme and real exports.
- **Oracle:** Follow `oracle/README.md`.

## Source

Dataset: [Kaggle — mlg-ulb/creditcardfraud](https://www.kaggle.com/datasets/mlg-ulb/creditcardfraud)

Publisher: ULB Machine Learning Group. The pipeline records the source URL, download mirror, access time, and SHA-256 integrity hash in `artifacts/data-quality.json`.
