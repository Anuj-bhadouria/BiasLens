"""Integration tests for Phase 1 (fairness core) and Phase 2 (debiasing lab)."""

import pytest

from biaslens.engine.datasets import load_case
from biaslens.engine.debiasing import run_debiasing_comparison
from biaslens.engine.fairness import (
    build_base_pipeline,
    evaluate_predictions,
    split_dataset,
)
from biaslens.core.fairrank import compute_fairrank


@pytest.mark.parametrize("case_id", ["compas", "adult", "healthcare"])
def test_fairness_and_debiasing_pipeline(case_id: str) -> None:
    bundle = load_case(case_id)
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
    assert set(groups.keys()) == {"privileged", "unprivileged"}
    assert 0.0 <= metrics.accuracy <= 1.0

    # Fairlearn and AIF360 disparate impact / mean diff must closely agree
    assert abs(metrics.demographic_parity_difference - metrics.aif360_mean_difference) < 0.01
    assert abs(metrics.disparate_impact - metrics.aif360_disparate_impact) < 0.01

    fr = compute_fairrank(metrics.model_dump())
    assert 0 <= fr.score <= 100

    debiasing = run_debiasing_comparison(bundle.spec, split, model, metrics, fr)
    stages = {item.stage for item in debiasing}
    assert {"baseline", "preprocessing", "inprocessing", "postprocessing"} <= stages
    # At least one mitigation should strictly improve or match baseline FairRank
    assert max(item.fairrank.score for item in debiasing) >= fr.score
