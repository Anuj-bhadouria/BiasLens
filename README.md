# BiasLens — AI Bias Auditing & Accountability Platform

BiasLens audits tabular ML pipelines and text for hidden unfairness using **real, deterministic fairness, explainability, and reporting libraries** — with zero black-box LLM logic substituting for statistics.

## Why BiasLens Is Different From Regular Bias Detectors

| Dimension | Typical Bias Detectors / LLM Wrappers | BiasLens |
|---|---|---|
| **Evaluation split** | Often measures metrics on training data (`train == test`) | Strict **stratified held-out test split** |
| **Fairness verification** | Single opaque score | Dual-library: **Fairlearn `MetricFrame` + IBM AIF360** cross-checked |
| **Proxy detection** | Drops protected column and assumes fairness | **SHAP + Pearson `r` + Mutual Information** leakage audit |
| **Mitigation** | Generic text suggestions | **3-stage Lab**: AIF360 `Reweighing`, Fairlearn `ExponentiatedGradient` & `ThresholdOptimizer` |
| **Counterfactuals** | Hypothetical LLM prompts | **Real test-set records** whose predicted outcome flips |
| **Compliance & reports** | Hallucination-prone prose | Deterministic **EU AI Act / EEOC 4/5ths** checks + **ReportLab PDF** |

## Stack

| Layer | Library | Purpose |
|---|---|---|
| API & Contracts | **FastAPI + Pydantic v2** | Strictly typed OpenAPI routes shared by backend & frontend |
| Modeling | **pandas + NumPy + scikit-learn** | Reproducible pipelines and out-of-sample evaluation |
| Fairness Metrics | **Fairlearn + IBM AIF360** | DPD, DI, EOD, TPR/FPR gaps, per-group accuracy |
| Debiasing Lab | **AIF360 + Fairlearn** | Pre-, in-, and post-processing compared with accuracy tradeoffs |
| Explainability | **SHAP + SciPy + sklearn MI** | Attributions, group SHAP gaps, proxy risk scoring |
| NLP Text Bias | **HuggingFace `transformers` (`d4data/bias-detection-model`)** | DistilBERT + leave-one-out attribution *(labeled offline lexicon fallback)* |
| Compliance & PDF | **Jinja2 + ReportLab** | Rule-engine audit mapped to EU AI Act & US EEOC + downloadable PDF |
| Frontend | **React 18 + Vite + Tailwind CSS + Recharts + Framer Motion** | High-contrast forensics dashboard wired through `src/lib/api.js` |

## Verified Benchmark Results (Held-Out Test Set)

| Dataset | Rows (Test) | Baseline FairRank | Best Mitigation | New FairRank | Accuracy Δ |
|---|---:|---:|---|---:|---:|
| **COMPAS Recidivism** | 5,278 (1,584) | `0 / 100` (High Bias) | Fairlearn `ExponentiatedGradient` | **`100 / 100`** | `-0.1%` |
| **Adult Income (Census)** | 45,222 (13,567) | `20 / 100` (High Bias) | AIF360 `Reweighing` | **`75 / 100`** | `-1.4%` |
| **Healthcare Allocation** | 1,000 (300) | `20 / 100` (High Bias) | AIF360 `Reweighing` / `ThresholdOptimizer` | `20 / 100` *(EOD `0.258 → 0.170`, DI `0.515 → 0.603`)* | `-0.7%` |

*(Fairlearn and IBM AIF360 agree to 3 decimal places on all three datasets.)*

## Repository Structure

```text
biaslens/
├── .github/workflows/
│   └── ci.yml                       # Automated pytest + Vite build CI
├── backend/
│   ├── Dockerfile
│   ├── .dockerignore
│   ├── .env.example
│   ├── pyproject.toml
│   ├── scripts/
│   │   └── fetch_data.py            # Reproducible public dataset downloader
│   ├── data/
│   │   └── healthcare.json          # Committed benchmark dataset (raw CSVs gitignored)
│   ├── src/biaslens/
│   │   ├── api/
│   │   │   ├── main.py              # FastAPI routes & CORS
│   │   │   └── schemas.py           # Canonical Pydantic v2 contracts
│   │   ├── core/
│   │   │   ├── fairrank.py          # Pure 0-100 FairRank scoring formula
│   │   │   └── service.py           # End-to-end audit orchestrator
│   │   └── engine/
│   │       ├── datasets.py          # COMPAS, Adult, Healthcare & CSV loaders
│   │       ├── fairness.py          # Stratified split + Fairlearn + AIF360
│   │       ├── debiasing.py         # Reweighing, Exp. Gradient, Threshold Opt.
│   │       ├── explainability.py    # SHAP, proxy leakage, counterfactuals, genealogy
│   │       ├── text_bias.py         # DistilBERT + leave-one-out / lexicon fallback
│   │       └── compliance.py        # EU AI Act + US EEOC rules + ReportLab PDF
│   └── tests/
│       ├── unit/
│       │   └── test_fairrank.py
│       └── integration/
│           ├── test_health.py
│           ├── test_fairness_core.py
│           └── test_api.py
├── frontend/
│   ├── .env.example
│   ├── vite.config.js               # Dev proxy (/api -> 127.0.0.1:8000)
│   └── src/
│       ├── lib/api.js               # Single API client
│       ├── components/
│       │   ├── Navbar.jsx
│       │   ├── FairRankGauge.jsx
│       │   └── AuditDashboard.jsx
│       └── pages/
│           ├── Home.jsx
│           ├── CaseAudit.jsx
│           ├── UploadAudit.jsx
│           └── TextBias.jsx
├── Makefile
├── vercel.json
├── LICENSE
└── README.md
```

## Quick Start

### Backend (Python 3.11)

```bash
cd backend
python3.11 -m venv .venv
source .venv/bin/activate            # fish: source .venv/bin/activate.fish
pip install -e ".[dev]"

python scripts/fetch_data.py         # downloads COMPAS & Adult CSVs into data/raw/
pytest -v                            # runs unit + integration suite (14 tests)
PYTHONPATH=src uvicorn biaslens.api.main:app --reload --port 8000
```

Interactive OpenAPI docs: `http://127.0.0.1:8000/docs`

*(Optional: enable transformer-based NLP with `pip install -e ".[nlp]"`.)*

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. For production, set `VITE_API_URL` to your deployed FastAPI URL.

### Make Shortcuts

```bash
make data       # fetch public datasets
make test       # run backend pytest suite
make backend    # start FastAPI dev server
make frontend   # start Vite dev server
make build      # build frontend production bundle
```

## License

MIT — see [LICENSE](LICENSE).
