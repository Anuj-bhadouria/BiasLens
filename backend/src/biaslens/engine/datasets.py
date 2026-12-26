"""Reproducible dataset loaders for BiasLens.

Every loader returns a DatasetBundle using a single unambiguous convention:
  - y == 1 means FAVORABLE outcome (e.g. low recidivism risk, >50K income,
    referred for care)
  - sensitive == 1 means PRIVILEGED group, sensitive == 0 means UNPRIVILEGED
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from biaslens.api.schemas import UploadPreviewColumn, UploadPreviewResponse

DATA_DIR = Path(__file__).resolve().parents[3] / "data"
RAW_DIR = DATA_DIR / "raw"


@dataclass(frozen=True)
class CaseSpec:
    id: str
    name: str
    tag: str
    source: str
    year: int
    description: str
    protected_attribute: str
    privileged_label: str
    unprivileged_label: str
    favorable_meaning: str


CASE_SPECS: dict[str, CaseSpec] = {
    "compas": CaseSpec(
        id="compas",
        name="COMPAS Recidivism",
        tag="CRIMINAL JUSTICE",
        source="ProPublica, 2016",
        year=2016,
        description=(
            "ProPublica's Broward County dataset. Evaluates whether defendants "
            "did NOT recidivate within two years across racial groups."
        ),
        protected_attribute="race",
        privileged_label="Caucasian",
        unprivileged_label="African-American",
        favorable_meaning="No two-year recidivism (low risk)",
    ),
    "adult": CaseSpec(
        id="adult",
        name="Adult Income (Census)",
        tag="EMPLOYMENT / LENDING",
        source="UCI ML Repository",
        year=1996,
        description=(
            "UCI Adult Census dataset commonly used in hiring and lending "
            "benchmarks. Predicts whether annual income exceeds $50K."
        ),
        protected_attribute="sex",
        privileged_label="Male",
        unprivileged_label="Female",
        favorable_meaning="Annual income > $50K",
    ),
    "healthcare": CaseSpec(
        id="healthcare",
        name="Healthcare Allocation",
        tag="HEALTHCARE",
        source="Obermeyer et al., Science 2019 (benchmark)",
        year=2019,
        description=(
            "Hospital care-management allocation benchmark illustrating racial "
            "disparities when cost-based scores proxy for clinical need."
        ),
        protected_attribute="race",
        privileged_label="White",
        unprivileged_label="Black",
        favorable_meaning="Referred for extra care program",
    ),
}


@dataclass
class DatasetBundle:
    spec: CaseSpec
    X: pd.DataFrame
    y: np.ndarray
    sensitive: np.ndarray
    n_dropped: int = 0


def load_compas() -> DatasetBundle:
    csv_path = RAW_DIR / "compas" / "compas-scores-two-years.csv"
    if not csv_path.exists():
        raise FileNotFoundError(
            f"COMPAS CSV missing at {csv_path}. Run backend/scripts/fetch_data.py."
        )

    raw = pd.read_csv(csv_path)
    total_raw = len(raw)

    # Standard ProPublica / AIF360 filtering
    df = raw[
        (raw["days_b_screening_arrest"] <= 30)
        & (raw["days_b_screening_arrest"] >= -30)
        & (raw["is_recid"] != -1)
        & (raw["c_charge_degree"] != "O")
        & (raw["score_text"] != "N/A")
        & (raw["race"].isin(["Caucasian", "African-American"]))
    ].copy()

    df["race"] = (df["race"] == "Caucasian").astype(float)
    df["sex"] = (df["sex"] == "Male").astype(float)
    df["age_cat"] = (
        df["age_cat"]
        .map({"Less than 25": 0.0, "25 - 45": 1.0, "Greater than 45": 2.0})
        .fillna(1.0)
    )
    df["c_charge_degree"] = (df["c_charge_degree"] == "M").astype(float)

    # Uniform convention: y == 1 means FAVORABLE (did NOT recidivate)
    df["favorable"] = (df["two_year_recid"] == 0).astype(int)

    feature_cols = ["race", "sex", "age", "age_cat", "priors_count", "c_charge_degree"]
    df = df[feature_cols + ["favorable"]].dropna()
    X = df[feature_cols].astype(float).reset_index(drop=True)
    y = df["favorable"].to_numpy(dtype=int)
    sensitive = X["race"].to_numpy(dtype=int)

    return DatasetBundle(
        spec=CASE_SPECS["compas"],
        X=X,
        y=y,
        sensitive=sensitive,
        n_dropped=max(0, total_raw - len(df)),
    )


def load_adult() -> DatasetBundle:
    train_path = RAW_DIR / "adult" / "adult.data"
    test_path = RAW_DIR / "adult" / "adult.test"
    if not train_path.exists() or not test_path.exists():
        raise FileNotFoundError(
            f"Adult dataset missing under {RAW_DIR / 'adult'}. "
            "Run backend/scripts/fetch_data.py."
        )

    cols = [
        "age", "workclass", "fnlwgt", "education", "education-num",
        "marital-status", "occupation", "relationship", "race", "sex",
        "capital-gain", "capital-loss", "hours-per-week",
        "native-country", "income",
    ]
    df_train = pd.read_csv(
        train_path, header=None, names=cols, skipinitialspace=True, na_values="?"
    )
    df_test = pd.read_csv(
        test_path, header=None, names=cols, skipinitialspace=True, na_values="?", skiprows=1
    )
    combined = pd.concat([df_train, df_test], ignore_index=True)
    total_raw = len(combined)
    df = combined.dropna().copy()

    df["income"] = df["income"].astype(str).str.strip().str.rstrip(".")
    df["favorable"] = (df["income"] == ">50K").astype(int)
    df["sex"] = (df["sex"].astype(str).str.strip() == "Male").astype(float)
    df["race"] = (df["race"].astype(str).str.strip() == "White").astype(float)

    cat_cols = [
        "workclass", "education", "marital-status",
        "occupation", "relationship", "native-country",
    ]
    for col in cat_cols:
        df[col] = df[col].astype("category").cat.codes.astype(float)

    feature_cols = [c for c in cols if c != "income"]
    X = df[feature_cols].astype(float).reset_index(drop=True)
    y = df["favorable"].to_numpy(dtype=int)
    sensitive = X["sex"].to_numpy(dtype=int)

    return DatasetBundle(
        spec=CASE_SPECS["adult"],
        X=X,
        y=y,
        sensitive=sensitive,
        n_dropped=max(0, total_raw - len(df)),
    )


def load_healthcare() -> DatasetBundle:
    json_path = DATA_DIR / "healthcare.json"
    if not json_path.exists():
        raise FileNotFoundError(f"Healthcare dataset missing at {json_path}.")

    df = pd.read_json(json_path)
    total_raw = len(df)
    df = df.dropna().copy()

    feature_cols = [c for c in df.columns if c != "label"]
    X = df[feature_cols].astype(float).reset_index(drop=True)
    y = df["label"].to_numpy(dtype=int)
    sensitive = X["race"].to_numpy(dtype=int)

    return DatasetBundle(
        spec=CASE_SPECS["healthcare"],
        X=X,
        y=y,
        sensitive=sensitive,
        n_dropped=max(0, total_raw - len(df)),
    )


def load_case(case_id: str) -> DatasetBundle:
    if case_id == "compas":
        return load_compas()
    if case_id == "adult":
        return load_adult()
    if case_id == "healthcare":
        return load_healthcare()
    raise KeyError(f"Unknown case_id: {case_id}")


def _guess_upload_defaults(df: pd.DataFrame) -> tuple[str, str, str, str]:
    lower_map = {str(c).lower(): c for c in df.columns}

    # Protected attribute guess
    protected_col = None
    for cand in ("race", "sex", "gender", "ethnicity", "age_group", "age"):
        if cand in lower_map:
            protected_col = lower_map[cand]
            break
    if protected_col is None:
        for col in df.columns:
            if 2 <= df[col].nunique(dropna=True) <= 4:
                protected_col = col
                break
    if protected_col is None:
        protected_col = df.columns[0]

    # Label column guess
    label_col = None
    label_hints = (
        "label", "target", "income", "approved", "hired",
        "outcome", "decision", "recid", "status", "risk",
    )
    for hint in label_hints:
        for col in df.columns:
            if col != protected_col and hint in str(col).lower():
                label_col = col
                break
        if label_col is not None:
            break
    if label_col is None:
        label_col = df.columns[-1]

    priv_mode = df[protected_col].dropna().mode()
    priv_val = str(priv_mode.iloc[0]) if not priv_mode.empty else ""

    lbl_series = df[label_col].dropna()
    if pd.api.types.is_numeric_dtype(lbl_series) and not lbl_series.empty:
        fav_val = str(lbl_series.max())
    elif not lbl_series.empty:
        fav_val = str(lbl_series.mode().iloc[0])
    else:
        fav_val = ""

    return str(label_col), str(protected_col), priv_val, fav_val


def preview_csv(filepath: str | Path, filename: str) -> UploadPreviewResponse:
    df = pd.read_csv(filepath)
    if df.empty or len(df.columns) < 2:
        raise ValueError("CSV must contain at least 2 columns and 1 data row.")

    columns: list[UploadPreviewColumn] = []
    for col in df.columns:
        samples = [str(v) for v in df[col].dropna().unique()[:5]]
        columns.append(
            UploadPreviewColumn(
                name=str(col),
                dtype=str(df[col].dtype),
                n_unique=int(df[col].nunique(dropna=True)),
                n_missing=int(df[col].isna().sum()),
                sample_values=samples,
            )
        )

    label_col, protected_col, priv_val, fav_val = _guess_upload_defaults(df)
    return UploadPreviewResponse(
        filename=filename,
        n_rows=len(df),
        columns=columns,
        suggested_label_col=label_col,
        suggested_protected_col=protected_col,
        suggested_privileged_val=priv_val,
        suggested_favorable_val=fav_val,
    )


def _match_series_value(series: pd.Series, raw_val: Any) -> pd.Series:
    """Compare a column against a stringified form value across numeric/string dtypes."""
    if pd.api.types.is_numeric_dtype(series):
        target = float(raw_val)
        return series.astype(float) == target
    return series.astype(str).str.strip() == str(raw_val).strip()


def load_uploaded_csv(
    filepath: str | Path,
    label_col: str,
    protected_col: str,
    privileged_val: str,
    favorable_val: str,
    dataset_name: str = "Custom Upload",
) -> DatasetBundle:
    df = pd.read_csv(filepath)
    total_raw = len(df)

    if label_col not in df.columns:
        raise ValueError(f"Label column '{label_col}' not found in CSV.")
    if protected_col not in df.columns:
        raise ValueError(f"Protected column '{protected_col}' not found in CSV.")
    if label_col == protected_col:
        raise ValueError("Label column and protected column must be different.")

    df = df.dropna(subset=[label_col, protected_col]).copy()
    if len(df) < 20:
        raise ValueError("Uploaded dataset must have at least 20 complete rows.")

    y_bool = _match_series_value(df[label_col], favorable_val)
    s_bool = _match_series_value(df[protected_col], privileged_val)

    y = y_bool.astype(int).to_numpy()
    sensitive = s_bool.astype(int).to_numpy()

    if len(np.unique(y)) < 2:
        raise ValueError(
            f"Label column '{label_col}' must have both favorable ('{favorable_val}') "
            "and unfavorable examples."
        )
    if len(np.unique(sensitive)) < 2:
        raise ValueError(
            f"Protected column '{protected_col}' must have both privileged "
            f"('{privileged_val}') and unprivileged examples."
        )

    # Build feature matrix: include binary protected col + numeric + low-card categoricals
    feature_df = df.drop(columns=[label_col, protected_col]).copy()
    numeric_cols = feature_df.select_dtypes(include=[np.number]).columns.tolist()
    cat_cols = [
        c
        for c in feature_df.select_dtypes(exclude=[np.number]).columns
        if 2 <= feature_df[c].nunique(dropna=True) <= 20
    ]

    parts: list[pd.DataFrame] = [
        pd.DataFrame({protected_col: sensitive.astype(float)}, index=df.index)
    ]
    if numeric_cols:
        num_df = feature_df[numeric_cols].apply(pd.to_numeric, errors="coerce")
        num_df = num_df.fillna(num_df.median(numeric_only=True))
        parts.append(num_df.astype(float))
    if cat_cols:
        cat_df = pd.get_dummies(
            feature_df[cat_cols].fillna("missing").astype(str),
            prefix=cat_cols,
            dtype=float,
        )
        # Cap total dummy columns to keep audits fast
        parts.append(cat_df.iloc[:, :40])

    X = pd.concat(parts, axis=1).fillna(0.0).reset_index(drop=True)

    spec = CaseSpec(
        id="upload",
        name=dataset_name,
        tag="CUSTOM UPLOAD",
        source="User CSV Upload",
        year=2026,
        description=(
            f"User-uploaded dataset audited on protected attribute '{protected_col}' "
            f"with favorable outcome '{label_col} == {favorable_val}'."
        ),
        protected_attribute=protected_col,
        privileged_label=str(privileged_val),
        unprivileged_label=f"Non-{privileged_val}",
        favorable_meaning=f"{label_col} == {favorable_val}",
    )
    return DatasetBundle(
        spec=spec,
        X=X,
        y=y,
        sensitive=sensitive,
        n_dropped=max(0, total_raw - len(df)),
    )
