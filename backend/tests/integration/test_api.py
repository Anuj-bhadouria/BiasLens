"""End-to-end API contract tests for BiasLens v2."""

from io import BytesIO

import numpy as np
import pandas as pd
from fastapi.testclient import TestClient

from biaslens.api.main import app

client = TestClient(app)


def _synthetic_csv() -> bytes:
    rng = np.random.default_rng(7)
    n = 300
    gender = rng.choice(["Male", "Female"], size=n)
    score = rng.normal(loc=60, scale=12, size=n) + np.where(gender == "Male", 10, 0)
    years_exp = rng.integers(0, 12, size=n)
    hired = ((score + years_exp * 2) > 74).astype(int)
    df = pd.DataFrame(
        {
            "gender": gender,
            "score": score.round(2),
            "years_exp": years_exp,
            "department": rng.choice(["Eng", "Sales", "Ops"], size=n),
            "hired": hired,
        }
    )
    buf = BytesIO()
    df.to_csv(buf, index=False)
    return buf.getvalue()


def test_list_cases_returns_real_scores() -> None:
    res = client.get("/cases")
    assert res.status_code == 200
    data = res.json()
    assert len(data["cases"]) == 3
    for case in data["cases"]:
        assert 0 <= case["fairrank_score"] <= 100
        assert case["gate_verdict"] in ("PASS", "FAIL")
        assert case["n_samples"] > 0


def test_audit_healthcare_complete_payload() -> None:
    res = client.get("/audit/healthcare")
    assert res.status_code == 200
    body = res.json()
    assert body["dataset_info"]["n_test"] > 0
    assert len(body["feature_importance"]) > 0
    assert len(body["bias_genealogy"]) == 4
    assert len(body["debiasing"]) >= 3
    assert len(body["counterfactual"]["examples"]) > 0
    assert body["fairrank"]["score"] == body["debiasing"][0]["fairrank"]["score"]


def test_audit_unknown_case_404() -> None:
    assert client.get("/audit/nonexistent").status_code == 404


def test_compliance_json_and_pdf() -> None:
    res_json = client.get("/compliance/compas")
    assert res_json.status_code == 200
    report = res_json.json()
    assert len(report["checks"]) >= 4
    assert "EU AI Act" in report["report_markdown"]

    res_pdf = client.get("/compliance/compas/pdf")
    assert res_pdf.status_code == 200
    assert res_pdf.headers["content-type"] == "application/pdf"
    assert res_pdf.content.startswith(b"%PDF-")


def test_upload_preview_and_audit() -> None:
    csv_bytes = _synthetic_csv()
    prev = client.post(
        "/audit/upload/preview",
        files={"file": ("hiring.csv", csv_bytes, "text/csv")},
    )
    assert prev.status_code == 200
    meta = prev.json()
    assert meta["n_rows"] == 300
    assert meta["suggested_protected_col"] == "gender"
    assert meta["suggested_label_col"] == "hired"

    audit_res = client.post(
        "/audit/upload",
        files={"file": ("hiring.csv", csv_bytes, "text/csv")},
        data={
            "label_col": "hired",
            "protected_col": "gender",
            "privileged_val": "Male",
            "favorable_val": "1",
            "dataset_name": "Hiring Test",
        },
    )
    assert audit_res.status_code == 200
    body = audit_res.json()
    assert body["case_name"] == "Hiring Test"
    assert body["dataset_info"]["n_rows_total"] == 300
    assert 0 <= body["fairrank"]["score"] <= 100
    assert len(body["debiasing"]) >= 3


def test_text_bias_biased_and_neutral() -> None:
    biased = client.post(
        "/text-bias",
        json={"text": "We want a young, aggressive salesman and a digital native rockstar."},
    )
    assert biased.status_code == 200
    b = biased.json()
    assert b["is_biased"] is True
    assert b["bias_score"] > 0.0
    assert len(b["flagged_tokens"]) >= 2

    neutral = client.post(
        "/text-bias",
        json={"text": "We welcome qualified candidates from all backgrounds to apply."},
    )
    assert neutral.status_code == 200
    n = neutral.json()
    assert n["is_biased"] is False
