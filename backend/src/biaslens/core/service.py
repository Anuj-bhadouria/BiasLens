"""Orchestrator tying together data loading, fairness, debiasing, SHAP, and compliance."""

from __future__ import annotations

from pathlib import Path

from biaslens.engine.compliance import evaluate_compliance
from biaslens.engine.datasets import CASE_SPECS, DatasetBundle, load_case, load_uploaded_csv
from biaslens.engine.debiasing import run_debiasing_comparison
from biaslens.engine.explainability import (
    compute_bias_genealogy,
    compute_counterfactuals,
    compute_feature_importance,
)
from biaslens.engine.fairness import (
    build_base_pipeline,
    build_dataset_info,
    evaluate_predictions,
    split_dataset,
)
from biaslens.core.fairrank import compute_fairrank
from biaslens.api.schemas import (
    AuditResponse,
    CaseSummary,
    CasesResponse,
    ComplianceReportResponse,
)

# Simple in-process cache for immutable preloaded benchmark cases
_AUDIT_CACHE: dict[str, AuditResponse] = {}


def audit_bundle(bundle: DatasetBundle) -> AuditResponse:
    """Execute the full deterministic BiasLens audit pipeline on any DatasetBundle."""
    split = split_dataset(bundle)
    model = build_base_pipeline()
    model.fit(split.X_train, split.y_train)
    y_pred = model.predict(split.X_test)

    metrics, groups = evaluate_predictions(
        split.X_test,
        split.y_test,
        y_pred,
        split.s_test,
        bundle.spec.protected_attribute,
        bundle.spec.privileged_label,
        bundle.spec.unprivileged_label,
    )
    fairrank = compute_fairrank(metrics.model_dump())
    dataset_info = build_dataset_info(bundle, split)
    feature_importance = compute_feature_importance(model, bundle.spec, split)
    counterfactual = compute_counterfactuals(model, bundle.spec, split)
    genealogy = compute_bias_genealogy(bundle.spec, split, metrics, feature_importance)
    debiasing = run_debiasing_comparison(bundle.spec, split, model, metrics, fairrank)

    return AuditResponse(
        case_id=bundle.spec.id,
        case_name=bundle.spec.name,
        tag=bundle.spec.tag,
        description=bundle.spec.description,
        source=bundle.spec.source,
        protected_attribute=bundle.spec.protected_attribute,
        privileged_label=bundle.spec.privileged_label,
        unprivileged_label=bundle.spec.unprivileged_label,
        favorable_meaning=bundle.spec.favorable_meaning,
        dataset_info=dataset_info,
        metrics=metrics,
        groups=groups,
        fairrank=fairrank,
        feature_importance=feature_importance,
        counterfactual=counterfactual,
        bias_genealogy=genealogy,
        debiasing=debiasing,
    )


def get_case_audit(case_id: str, use_cache: bool = True) -> AuditResponse:
    if case_id not in CASE_SPECS:
        raise KeyError(f"Unknown case_id: {case_id}")
    if use_cache and case_id in _AUDIT_CACHE:
        return _AUDIT_CACHE[case_id]
    bundle = load_case(case_id)
    result = audit_bundle(bundle)
    if use_cache:
        _AUDIT_CACHE[case_id] = result
    return result


def list_cases() -> CasesResponse:
    summaries: list[CaseSummary] = []
    for case_id, spec in CASE_SPECS.items():
        audit = get_case_audit(case_id)
        summaries.append(
            CaseSummary(
                id=spec.id,
                name=spec.name,
                tag=spec.tag,
                source=spec.source,
                year=spec.year,
                description=spec.description,
                protected_attribute=spec.protected_attribute,
                privileged_label=spec.privileged_label,
                unprivileged_label=spec.unprivileged_label,
                favorable_meaning=spec.favorable_meaning,
                n_samples=audit.dataset_info.n_rows_total,
                fairrank_score=audit.fairrank.score,
                fairrank_label=audit.fairrank.label,
                fairrank_color=audit.fairrank.color,
                gate_verdict=audit.fairrank.gate_verdict,
            )
        )
    return CasesResponse(cases=summaries)


def audit_uploaded_csv(
    filepath: str | Path,
    label_col: str,
    protected_col: str,
    privileged_val: str,
    favorable_val: str,
    dataset_name: str,
) -> AuditResponse:
    bundle = load_uploaded_csv(
        filepath=filepath,
        label_col=label_col,
        protected_col=protected_col,
        privileged_val=privileged_val,
        favorable_val=favorable_val,
        dataset_name=dataset_name,
    )
    return audit_bundle(bundle)


def get_case_compliance(case_id: str) -> ComplianceReportResponse:
    audit = get_case_audit(case_id)
    return evaluate_compliance(audit)
