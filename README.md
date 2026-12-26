<div align="center">

# BiasLens

**Deterministic AI Bias Auditing, Debiasing & Accountability Platform**

Audit tabular ML pipelines and text for hidden unfairness using real statistical, explainability, and fairness libraries — with zero black-box LLM logic substituting for math.

[![CI](https://github.com/Anuj-bhadouria/BiasLens/actions/workflows/ci.yml/badge.svg)](https://github.com/Anuj-bhadouria/BiasLens/actions/workflows/ci.yml)
[![Python 3.11](https://img.shields.io/badge/python-3.11-22C55E?style=flat-square&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-Pydantic%20v2-0E110F?style=flat-square&logo=fastapi&logoColor=22C55E)](https://fastapi.tiangolo.com/)
[![React 18](https://img.shields.io/badge/React-18%20%2B%20Vite-0E110F?style=flat-square&logo=react&logoColor=22C55E)](https://react.dev/)
[![License: MIT](https://img.shields.io/badge/license-MIT-22C55E?style=flat-square)](LICENSE)

[Quick Start](#quick-start) · [Architecture](#architecture) · [Benchmarks](#verified-benchmark-results) · [API Reference](#api-reference) · [Methodology](#fairrank-scoring-formula)

</div>

---

## Overview

Most fairness tools either evaluate metrics on training data (`train == test`), drop the protected attribute and assume fairness, or ask an LLM to generate compliance prose. **BiasLens** runs a reproducible, end-to-end forensic pipeline on **held-out stratified test splits**:

- **Dual-library verification:** Computes group fairness metrics independently with **Fairlearn `MetricFrame`** and **IBM AIF360**, cross-checking agreement.
- **Proxy leakage detection:** Combines **SHAP (`LinearExplainer`)**, **Pearson `r`**, and **scikit-learn mutual information** to catch correlated proxy features.
- **3-stage debiasing lab:** Benchmarks pre-processing (`Reweighing`), in-processing (`ExponentiatedGradient`), and post-processing (`ThresholdOptimizer`) side-by-side with accuracy deltas.
- **Real counterfactual proofs:** Deep-copies and flips the protected attribute on unseen test rows to surface concrete flipped decisions.
- **Quantitative bias genealogy:** Measures disparity across all 4 pipeline stages (`Raw Data → Feature Space → Model Training → Error & Thresholds`).
- **Deterministic compliance reports:** Rule-engine checks mapped to **EU AI Act (Art. 10, 13, 15)** and the **US EEOC Four-Fifths rule**, exported as **ReportLab PDFs**.
- **Interactive heatmaps:** Metric × Benchmark and Method × Metric risk heatmaps across preloaded cases and custom CSV uploads.
- **NLP text bias analyzer:** Uses HuggingFace `d4data/bias-detection-model` (DistilBERT) with leave-one-out token attribution *(falls back to a clearly labeled word-boundary lexicon when transformer weights are not installed)*.

---

## BiasLens vs. Existing Tools

| Capability | LLM Wrappers | Notebook Scripts | Enterprise Suites | **BiasLens** |
|---|:---:|:---:|:---:|:---:|
| Held-out stratified test split | ✕ | — | ✓ | **✓** |
| Dual-library cross-check (Fairlearn + AIF360) | ✕ | ✕ | ✕ | **✓** |
| SHAP + Mutual Info proxy detection | ✕ | — | ✓ | **✓** |
| 3-stage debiasing lab with accuracy Δ | ✕ | — | ✓ | **✓** |
| Real flipped test-set counterfactuals | ✕ | ✕ | — | **✓** |
| Deterministic EU AI Act & EEOC PDF report | ✕ | ✕ | ✓ | **✓** |
| NLP text bias analysis (DistilBERT) | — | ✕ | — | **✓** |
| Free, open-source & runs offline locally | ✕ | ✓ | ✕ | **✓** |

*(✓ Built-in & verified · — Partial / manual setup · ✕ Missing or unavailable)*

---

## Architecture

```mermaid
flowchart LR
    A["Input<br/>(COMPAS / Adult / Healthcare / CSV / Text)"] --> B["Stratified Split<br/>70% Train / 30% Test"]
    B --> C["Fairlearn MetricFrame<br/>+ IBM AIF360"]
    B --> D["SHAP + Pearson r<br/>+ Mutual Info"]
    B --> E["3-Stage Debiasing Lab<br/>Reweighing · Exp. Grad · Threshold Opt."]
    C --> F["FairRank Engine<br/>(0–100 Gate)"]
    D --> F
    E --> F
    F --> G["EU AI Act / EEOC<br/>Rule Engine + ReportLab PDF"]
    F --> H["FastAPI (Pydantic v2)<br/>→ React + Recharts UI"]
```

---

## Verified Benchmark Results

All metrics below are computed on **stratified 30% held-out test splits** using `scikit-learn` logistic regression. Fairlearn and IBM AIF360 agree to 3 decimal places across all three datasets.

| Dataset | Total (Test) | Baseline FairRank | Baseline Metrics (DPD / EOD / DI / Acc) | Best Mitigation | Mitigated FairRank | Accuracy Δ |
|---|---:|---:|---|---|---:|---:|
| **COMPAS Recidivism** | 5,278 (1,584) | `0 / 100` (FAIL) | `-0.227` / `0.240` / `0.674` / `66.3%` | Fairlearn `ExponentiatedGradient` | **`100 / 100` (PASS)** | `-0.1%` |
| **Adult Income (Census)** | 45,222 (13,567) | `20 / 100` (FAIL) | `-0.187` / `0.311` / `0.151` / `82.1%` | AIF360 `Reweighing` | **`75 / 100`** *(EOD `→ 0.006`)* | `-1.4%` |
| **Healthcare Allocation** | 1,000 (300) | `20 / 100` (FAIL) | `-0.165` / `0.258` / `0.515` / `93.7%` | Fairlearn `ThresholdOptimizer` | `20 / 100` *(EOD `→ 0.170`, DI `→ 0.573`)* | `-1.3%` |

**Notable findings surfaced automatically:**
- **COMPAS:** `ExponentiatedGradient` achieves `FairRank 100/100` (`DPD -0.020`, `EOD 0.063`, `DI 0.967`) at virtually zero accuracy cost (`66.3% → 66.2%`).
- **Adult Income:** Flipping only `sex` on unseen test rows flips **1,300** individual predictions.
- **Healthcare:** Demonstrates the **accuracy illusion** — `93.7%` accuracy alongside severe disparity (`DI = 0.515`), with `comorbidities` flagged as a **high-risk proxy** (`r = -0.300`, `MI = 0.081`).

---

## FairRank Scoring Formula

Every model starts at **`100`** and receives deterministic, symmetric penalties:

| Metric | Violation Condition | Penalty |
|---|---|---:|
| Demographic Parity Difference | `\|DPD\| > 0.10` | `-30 pts` |
| Equalized Odds Difference | `\|EOD\| > 0.10` | `-25 pts` |
| Disparate Impact (EEOC 4/5ths) | `DI < 0.80` | `-25 pts` |
| False Positive Rate Gap | `\|FPR gap\| > 0.10` | `-20 pts` |

- **`80–100`** — Low Bias (**`PASS`** pre-deployment gate)
- **`50–79`** — Moderate Bias (`FAIL`)
- **`0–49`** — High Bias (`FAIL`)

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Backend API** | Python 3.11, FastAPI, Pydantic v2, Uvicorn |
| **Fairness & ML** | scikit-learn, Fairlearn, IBM AIF360, NumPy, pandas, SciPy |
| **Explainability** | SHAP (`LinearExplainer`), `mutual_info_classif`, held-out counterfactual perturbation |
| **NLP (Optional Extra)** | HuggingFace `transformers` (`d4data/bias-detection-model`) + PyTorch |
| **Reporting** | Jinja2, ReportLab (PDF generation) |
| **Frontend** | React 18, Vite, Tailwind CSS, Recharts, Framer Motion, Lucide Icons |
| **Testing & CI** | pytest (unit + integration), GitHub Actions, Docker |

---

## API Reference

All endpoints expose strict Pydantic v2 schemas at interactive OpenAPI docs (`/docs`).

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Service liveness & version check |
| `GET` | `/cases` | Lists benchmark cases with live FairRank scores & gate verdicts |
| `GET` | `/audit/{case_id}` | Full audit: metrics, AIF360 cross-check, SHAP, counterfactuals, genealogy & debiasing |
| `POST` | `/audit/upload/preview` | Inspects uploaded CSV columns and suggests target/protected configuration |
| `POST` | `/audit/upload` | Runs the complete audit & debiasing pipeline on a user-uploaded CSV |
| `GET` | `/compliance/{case_id}` | Structured EU AI Act + US EEOC checks and Jinja2 Markdown report |
| `GET` | `/compliance/{case_id}/pdf` | Downloads a formatted ReportLab PDF compliance report |
| `POST` | `/text-bias` | Analyzes text via DistilBERT + leave-one-out attribution *(or labeled lexicon fallback)* |

---

## Repository Structure

```text
BiasLens/
├── .github/workflows/
│   └── ci.yml                       # Automated pytest (Python 3.11) + Vite build (Node 20)
├── backend/
│   ├── Dockerfile
│   ├── .dockerignore
│   ├── .env.example
│   ├── pyproject.toml
│   ├── scripts/
│   │   └── fetch_data.py            # Downloads COMPAS & Adult CSVs into data/raw/
│   ├── data/
│   │   └── healthcare.json          # Committed benchmark dataset
│   ├── src/biaslens/
│   │   ├── api/
│   │   │   ├── main.py              # FastAPI routes & CORS
│   │   │   └── schemas.py           # Canonical Pydantic v2 contracts
│   │   ├── core/
│   │   │   ├── fairrank.py          # Pure 0–100 FairRank scoring engine
│   │   │   └── service.py           # End-to-end audit orchestrator
│   │   └── engine/
│   │       ├── datasets.py          # COMPAS, Adult, Healthcare & CSV loaders
│   │       ├── fairness.py          # Stratified split + Fairlearn + AIF360
│   │       ├── debiasing.py         # Reweighing, Exp. Gradient, Threshold Optimizer
│   │       ├── explainability.py    # SHAP, proxy leakage, counterfactuals, genealogy
│   │       ├── text_bias.py         # DistilBERT + leave-one-out / lexicon fallback
│   │       └── compliance.py        # EU AI Act + EEOC rules + ReportLab PDF
│   └── tests/
│       ├── unit/
│       │   └── test_fairrank.py
│       └── integration/
│           ├── test_health.py
│           ├── test_fairness_core.py
│           └── test_api.py
├── frontend/
│   ├── .env.example
│   ├── vite.config.js               # Dev proxy (/api -> http://127.0.0.1:8000)
│   └── src/
│       ├── lib/api.js               # Centralized API client
│       ├── components/
│       │   ├── Navbar.jsx
│       │   ├── FairRankGauge.jsx
│       │   └── AuditDashboard.jsx   # Live heatmaps, charts, SHAP, counterfactuals & lab
│       └── pages/
│           ├── Home.jsx             # Landing page, interactive heatmap & vs-tools matrix
│           ├── CaseAudit.jsx        # Benchmark audit dashboard
│           ├── UploadAudit.jsx      # 2-step CSV pre-deployment gate
│           └── TextBias.jsx         # NLP text bias analyzer
├── Makefile
├── vercel.json
├── LICENSE
└── README.md
```

---

## Quick Start

### 1. Backend (Python 3.11)

```bash
cd backend
python3.11 -m venv .venv
source .venv/bin/activate            # fish: source .venv/bin/activate.fish
pip install -e ".[dev]"

python scripts/fetch_data.py         # downloads COMPAS & Adult CSVs into data/raw/
pytest -v                            # runs 14 unit + integration tests
PYTHONPATH=src uvicorn biaslens.api.main:app --reload
```

Backend runs at **`http://127.0.0.1:8000`** · OpenAPI docs at **`http://127.0.0.1:8000/docs`**.

*(Optional — enable the DistilBERT transformer model in `/text-bias`: `pip install -e ".[nlp]"`.)*

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend runs at **`http://localhost:5173`** (Vite proxies `/api/*` → `http://127.0.0.1:8000/*`).

For production hosting (e.g., Vercel), set `VITE_API_URL` to your deployed FastAPI base URL.

### Make Shortcuts

```bash
make data       # Download public benchmark datasets
make test       # Run backend pytest suite
make backend    # Start FastAPI dev server (port 8000)
make frontend   # Start Vite dev server (port 5173)
make build      # Build frontend production bundle
```

### Docker (Backend)

```bash
cd backend
docker build -t biaslens-api .
docker run -p 8000:8000 biaslens-api
```

---

## Testing & Verification

- **Backend:** `pytest -v` runs 14 unit and integration tests covering FairRank edge cases (`NaN`/`Inf`/negative gaps), Fairlearn ↔ AIF360 numerical agreement across all 3 benchmarks, 3-stage debiasing execution, CSV schema preview & upload audits, ReportLab PDF generation, and text bias detection.
- **Frontend:** `npm run build` compiles and validates the Vite production bundle.
- **CI:** Both jobs execute automatically on every push and pull request to `main` via [ci.yml](.github/workflows/ci.yml).

---

## Data Provenance & Transparency

- **COMPAS Recidivism:** Public ProPublica dataset fetched via [`backend/scripts/fetch_data.py`](backend/scripts/fetch_data.py) and excluded from git.
- **Adult Income (Census):** Public UCI ML Repository dataset fetched via `fetch_data.py` and excluded from git.
- **Healthcare Allocation:** Preloaded 1,000-row benchmark inspired by Obermeyer et al. (*Science*, 2019), stored in [`backend/data/healthcare.json`](backend/data/healthcare.json).
- **Text Bias Mode:** Always reports the active inference `method` (`transformer+leave_one_out` vs. `lexicon_fallback`) so results are never misrepresented.

---

## License

Released under the [MIT License](LICENSE).
