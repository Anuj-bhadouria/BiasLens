"""Canonical Pydantic v2 API contracts for BiasLens.

Every route declares one of these as its response_model so the OpenAPI schema
and frontend API client stay strictly in sync.
"""

from typing import Any, Literal, Optional
from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str


class CaseSummary(BaseModel):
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
    n_samples: int
    fairrank_score: int
    fairrank_label: str
    fairrank_color: Literal["green", "amber", "red"]
    gate_verdict: Literal["PASS", "FAIL"]


class CasesResponse(BaseModel):
    cases: list[CaseSummary]


class PenaltyItem(BaseModel):
    metric: str
    key: str
    value: float
    threshold: str
    penalty: int
    interpretation: str


class FairRankResult(BaseModel):
    score: int = Field(ge=0, le=100)
    label: Literal["Low Bias", "Moderate Bias", "High Bias"]
    color: Literal["green", "amber", "red"]
    gate_pass: bool
    gate_verdict: Literal["PASS", "FAIL"]
    penalties: list[PenaltyItem]
    penalties_total: int
    max_possible_penalty: int = 100


class GroupMetrics(BaseModel):
    group_name: str
    count: int
    selection_rate: float
    true_positive_rate: float
    false_positive_rate: float
    accuracy: float
    precision: float
    recall: float
    f1: float


class CoreMetrics(BaseModel):
    demographic_parity_difference: float
    demographic_parity_ratio: float
    disparate_impact: float
    equalized_odds_difference: float
    true_positive_rate_gap: float
    false_positive_rate_gap: float
    selection_rate_privileged: float
    selection_rate_unprivileged: float
    accuracy: float
    precision: float
    recall: float
    f1: float
    # Cross-check values from IBM AIF360
    aif360_mean_difference: float
    aif360_disparate_impact: float
    aif360_equalized_odds_difference: float
    aif360_fpr_gap: float


class DatasetInfo(BaseModel):
    n_rows_total: int
    n_train: int
    n_test: int
    n_features: int
    n_dropped: int = 0
    feature_names: list[str]
    privileged_count: int
    unprivileged_count: int
    favorable_rate_overall: float


class FeatureImportanceItem(BaseModel):
    feature: str
    mean_abs_shap: float
    shap_privileged: float
    shap_unprivileged: float
    shap_gap: float
    corr_with_protected: float
    mutual_info_with_protected: float
    proxy_risk: Literal["high", "medium", "low"]


class CounterfactualExample(BaseModel):
    row_index: int
    features: dict[str, Any]
    original_prediction: int
    flipped_prediction: int
    original_probability: float
    flipped_probability: float
    probability_delta: float
    outcome_changed: bool


class CounterfactualReport(BaseModel):
    protected_attribute: str
    privileged_label: str
    unprivileged_label: str
    unprivileged_original_rate: float
    unprivileged_if_privileged_rate: float
    approval_delta: float
    overall_flipped_count: int
    overall_delta: float
    examples: list[CounterfactualExample]


class GenealogyStage(BaseModel):
    stage: str
    order: int
    bias_score: float = Field(ge=0, le=100)
    impact: Literal["High", "Medium", "Low"]
    metric_name: str
    metric_value: float
    finding: str


class DebiasingMethodResult(BaseModel):
    method: str
    stage: Literal["preprocessing", "inprocessing", "postprocessing", "baseline"]
    library: str
    description: str
    metrics: CoreMetrics
    fairrank: FairRankResult
    fairrank_delta: int
    accuracy_delta: float
    sample_weights_summary: Optional[dict[str, float]] = None
    weight_examples: Optional[dict[str, list[dict[str, Any]]]] = None


class AuditResponse(BaseModel):
    case_id: str
    case_name: str
    tag: str
    description: str
    source: str
    protected_attribute: str
    privileged_label: str
    unprivileged_label: str
    favorable_meaning: str
    dataset_info: DatasetInfo
    metrics: CoreMetrics
    groups: dict[str, GroupMetrics]
    fairrank: FairRankResult
    feature_importance: list[FeatureImportanceItem]
    counterfactual: CounterfactualReport
    bias_genealogy: list[GenealogyStage]
    debiasing: list[DebiasingMethodResult]


class UploadPreviewColumn(BaseModel):
    name: str
    dtype: str
    n_unique: int
    n_missing: int
    sample_values: list[str]


class UploadPreviewResponse(BaseModel):
    filename: str
    n_rows: int
    columns: list[UploadPreviewColumn]
    suggested_label_col: str
    suggested_protected_col: str
    suggested_privileged_val: str
    suggested_favorable_val: str


class TextBiasRequest(BaseModel):
    text: str = Field(min_length=1, max_length=10000)


class FlaggedToken(BaseModel):
    word: str
    score: float
    start: int
    end: int
    reason: str


class TextBiasResponse(BaseModel):
    is_biased: bool
    bias_label: str
    bias_score: float = Field(ge=0.0, le=1.0)
    severity: Literal["none", "low", "medium", "high"]
    model_name: str
    method: str
    word_count: int
    sentence_count: int
    flagged_tokens: list[FlaggedToken]
    categories: list[str]
    sentence_scores: list[dict[str, Any]]
    debiased_text: str


class RegulationCheck(BaseModel):
    framework: str
    clause: str
    status: Literal["PASS", "FAIL", "WARNING"]
    evidence: str
    requirement: str


class ComplianceReportResponse(BaseModel):
    case_id: str
    case_name: str
    generated_at: str
    fairrank_score: int
    fairrank_label: str
    gate_verdict: Literal["PASS", "FAIL"]
    checks: list[RegulationCheck]
    recommendations: list[str]
    report_markdown: str
