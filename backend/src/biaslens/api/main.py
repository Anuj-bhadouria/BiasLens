"""FastAPI application entry point for BiasLens v2.

Routes (all strictly typed with Pydantic v2 schemas):
  GET  /health                       liveness check
  GET  /cases                        list preloaded benchmark cases + real FairRank
  GET  /audit/{case_id}              full fairness, SHAP, counterfactual, genealogy & debiasing audit
  POST /audit/upload/preview         inspect uploaded CSV columns & suggest config
  POST /audit/upload                 run full audit pipeline on uploaded CSV
  GET  /compliance/{case_id}         deterministic EU AI Act + US EEOC compliance report
  GET  /compliance/{case_id}/pdf     downloadable ReportLab PDF compliance report
  POST /text-bias                    HuggingFace DistilBERT (or labeled lexicon fallback) text bias
"""

from __future__ import annotations

import asyncio
import os
import tempfile
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from biaslens import __version__
from biaslens.engine.compliance import render_compliance_pdf
from biaslens.engine.datasets import preview_csv
from biaslens.api.schemas import (
    AuditResponse,
    CasesResponse,
    ComplianceReportResponse,
    HealthResponse,
    TextBiasRequest,
    TextBiasResponse,
    UploadPreviewResponse,
)
from biaslens.core.service import (
    audit_uploaded_csv,
    get_case_audit,
    get_case_compliance,
    list_cases,
)
from biaslens.engine.text_bias import analyze_text

app = FastAPI(
    title="BiasLens API",
    version=__version__,
    description=(
        "Real-library AI bias auditing, multi-stage debiasing, SHAP explainability, "
        "counterfactual analysis, NLP bias detection, and PDF compliance reporting."
    ),
)

allowed_origins_env = os.getenv("BIASLENS_CORS_ORIGINS", "")
default_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]
origins = (
    [o.strip() for o in allowed_origins_env.split(",") if o.strip()]
    if allowed_origins_env
    else default_origins
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _validate_csv_filename(filename: str | None) -> str:
    safe_name = Path(filename or "upload.csv").name
    if not safe_name.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only .csv files are accepted.")
    return safe_name


@app.get("/health", response_model=HealthResponse, tags=["meta"])
def health() -> HealthResponse:
    return HealthResponse(status="ok", service="biaslens", version=__version__)


@app.get("/cases", response_model=CasesResponse, tags=["audit"])
async def get_cases() -> CasesResponse:
    return await asyncio.to_thread(list_cases)


@app.get("/audit/{case_id}", response_model=AuditResponse, tags=["audit"])
async def audit_case(case_id: str) -> AuditResponse:
    try:
        return await asyncio.to_thread(get_case_audit, case_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post(
    "/audit/upload/preview",
    response_model=UploadPreviewResponse,
    tags=["upload"],
)
async def upload_preview(file: UploadFile = File(...)) -> UploadPreviewResponse:
    safe_name = _validate_csv_filename(file.filename)
    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="Uploaded CSV is empty.")

    with tempfile.NamedTemporaryFile(delete=False, suffix=".csv") as tmp:
        tmp.write(contents)
        tmp_path = tmp.name

    try:
        return await asyncio.to_thread(preview_csv, tmp_path, safe_name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    finally:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)


@app.post("/audit/upload", response_model=AuditResponse, tags=["upload"])
async def upload_audit(
    file: UploadFile = File(...),
    label_col: str = Form(...),
    protected_col: str = Form(...),
    privileged_val: str = Form(...),
    favorable_val: str = Form(...),
    dataset_name: str = Form("Custom Upload"),
) -> AuditResponse:
    _validate_csv_filename(file.filename)
    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="Uploaded CSV is empty.")

    with tempfile.NamedTemporaryFile(delete=False, suffix=".csv") as tmp:
        tmp.write(contents)
        tmp_path = tmp.name

    try:
        return await asyncio.to_thread(
            audit_uploaded_csv,
            tmp_path,
            label_col,
            protected_col,
            privileged_val,
            favorable_val,
            dataset_name,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    finally:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)


@app.get(
    "/compliance/{case_id}",
    response_model=ComplianceReportResponse,
    tags=["compliance"],
)
async def compliance(case_id: str) -> ComplianceReportResponse:
    try:
        return await asyncio.to_thread(get_case_compliance, case_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/compliance/{case_id}/pdf", tags=["compliance"])
async def compliance_pdf(case_id: str) -> Response:
    try:
        audit = await asyncio.to_thread(get_case_audit, case_id)
        report = await asyncio.to_thread(get_case_compliance, case_id)
        pdf_bytes = await asyncio.to_thread(render_compliance_pdf, report, audit)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="biaslens-{case_id}-report.pdf"'
        },
    )


@app.post("/text-bias", response_model=TextBiasResponse, tags=["nlp"])
async def text_bias(req: TextBiasRequest) -> TextBiasResponse:
    try:
        return await asyncio.to_thread(analyze_text, req.text)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
