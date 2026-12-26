"""Real multi-stage debiasing comparison lab.

Compares 4 approaches on the SAME held-out test set:
  1. Baseline       - unmitigated sklearn LogisticRegression
  2. Pre-processing - IBM AIF360 Reweighing (properly passes sample_weight!)
  3. In-processing  - Fairlearn ExponentiatedGradient (DemographicParity)
  4. Post-processing- Fairlearn ThresholdOptimizer (equalized_odds)
"""

from __future__ import annotations

import numpy as np
from aif360.algorithms.preprocessing import Reweighing
from fairlearn.postprocessing import ThresholdOptimizer
from fairlearn.reductions import DemographicParity, ExponentiatedGradient
from sklearn.pipeline import Pipeline

from biaslens.engine.datasets import CaseSpec
from biaslens.engine.fairness import (
    SplitData,
    build_aif360_dataset,
    build_base_pipeline,
    evaluate_predictions,
)
from biaslens.core.fairrank import compute_fairrank
from biaslens.api.schemas import CoreMetrics, DebiasingMethodResult, FairRankResult


def _score_result(metrics: CoreMetrics) -> FairRankResult:
    return compute_fairrank(metrics.model_dump())


def _extract_weight_examples(
    X_train, y_train, s_train, weights: np.ndarray, k: int = 3
) -> dict[str, list[dict]]:
    diffs = weights - 1.0
    order = np.argsort(diffs)
    penalized_idx = order[:k]
    boosted_idx = order[-k:][::-1]

    def _pack(indices):
        rows = []
        for idx in indices:
            row = {col: round(float(X_train.iloc[idx][col]), 3) for col in X_train.columns[:5]}
            row["label"] = int(y_train[idx])
            row["group"] = "privileged" if int(s_train[idx]) == 1 else "unprivileged"
            row["weight"] = round(float(weights[idx]), 4)
            row["delta"] = round(float(diffs[idx]), 4)
            rows.append(row)
        return rows

    return {
        "boosted": [r for r in _pack(boosted_idx) if r["delta"] > 0],
        "penalized": [r for r in _pack(penalized_idx) if r["delta"] < 0],
    }


def run_debiasing_comparison(
    spec: CaseSpec,
    split: SplitData,
    base_model: Pipeline,
    base_metrics: CoreMetrics,
    base_fairrank: FairRankResult,
) -> list[DebiasingMethodResult]:
    """Run baseline + 3 real debiasing algorithms on the held-out test set."""
    results: list[DebiasingMethodResult] = [
        DebiasingMethodResult(
            method="Baseline (Unmitigated)",
            stage="baseline",
            library="scikit-learn LogisticRegression",
            description="Standard model trained without any fairness constraint.",
            metrics=base_metrics,
            fairrank=base_fairrank,
            fairrank_delta=0,
            accuracy_delta=0.0,
        )
    ]

    # 1. Pre-processing: IBM AIF360 Reweighing
    try:
        aif_train = build_aif360_dataset(
            split.X_train, split.y_train, split.s_train, spec.protected_attribute
        )
        rw = Reweighing(
            unprivileged_groups=[{spec.protected_attribute: 0}],
            privileged_groups=[{spec.protected_attribute: 1}],
        )
        aif_train_rw = rw.fit_transform(aif_train)
        weights = aif_train_rw.instance_weights.ravel()

        rw_model = build_base_pipeline()
        rw_model.fit(split.X_train, split.y_train, clf__sample_weight=weights)
        rw_pred = rw_model.predict(split.X_test)

        rw_metrics, _ = evaluate_predictions(
            split.X_test,
            split.y_test,
            rw_pred,
            split.s_test,
            spec.protected_attribute,
            spec.privileged_label,
            spec.unprivileged_label,
        )
        rw_fr = _score_result(rw_metrics)
        results.append(
            DebiasingMethodResult(
                method="Reweighing",
                stage="preprocessing",
                library="IBM AIF360",
                description=(
                    "Adjusts training sample weights by (group, label) so privileged "
                    "and unprivileged groups carry balanced statistical influence."
                ),
                metrics=rw_metrics,
                fairrank=rw_fr,
                fairrank_delta=rw_fr.score - base_fairrank.score,
                accuracy_delta=round(rw_metrics.accuracy - base_metrics.accuracy, 4),
                sample_weights_summary={
                    "min": round(float(np.min(weights)), 4),
                    "max": round(float(np.max(weights)), 4),
                    "mean": round(float(np.mean(weights)), 4),
                    "std": round(float(np.std(weights)), 4),
                },
                weight_examples=_extract_weight_examples(
                    split.X_train, split.y_train, split.s_train, weights
                ),
            )
        )
    except Exception as exc:
        print(f"[debiasing] Reweighing failed for {spec.id}: {exc}")

    # 2. In-processing: Fairlearn ExponentiatedGradient (DemographicParity)
    # Pass a plain LogisticRegression on scaled features (ExponentiatedGradient
    # forwards sample_weight directly to estimator.fit).
    try:
        from sklearn.linear_model import LogisticRegression
        from sklearn.preprocessing import StandardScaler

        scaler = StandardScaler()
        X_train_scaled = scaler.fit_transform(split.X_train)
        X_test_scaled = scaler.transform(split.X_test)

        eg = ExponentiatedGradient(
            estimator=LogisticRegression(
                solver="liblinear", max_iter=500, random_state=42
            ),
            constraints=DemographicParity(difference_bound=0.05),
            max_iter=25,
        )
        eg.fit(X_train_scaled, split.y_train, sensitive_features=split.s_train)
        eg_pred = eg.predict(X_test_scaled)

        eg_metrics, _ = evaluate_predictions(
            split.X_test,
            split.y_test,
            eg_pred,
            split.s_test,
            spec.protected_attribute,
            spec.privileged_label,
            spec.unprivileged_label,
        )
        eg_fr = _score_result(eg_metrics)
        results.append(
            DebiasingMethodResult(
                method="Exponentiated Gradient",
                stage="inprocessing",
                library="Fairlearn",
                description=(
                    "Solves a constrained optimization problem during training to "
                    "minimize classification loss subject to Demographic Parity."
                ),
                metrics=eg_metrics,
                fairrank=eg_fr,
                fairrank_delta=eg_fr.score - base_fairrank.score,
                accuracy_delta=round(eg_metrics.accuracy - base_metrics.accuracy, 4),
            )
        )
    except Exception as exc:
        print(f"[debiasing] ExponentiatedGradient failed for {spec.id}: {exc}")

    # 3. Post-processing: Fairlearn ThresholdOptimizer (Equalized Odds)
    try:
        to = ThresholdOptimizer(
            estimator=base_model,
            constraints="equalized_odds",
            predict_method="predict_proba",
            prefit=True,
        )
        to.fit(split.X_train, split.y_train, sensitive_features=split.s_train)
        to_pred = to.predict(
            split.X_test, sensitive_features=split.s_test, random_state=42
        )

        to_metrics, _ = evaluate_predictions(
            split.X_test,
            split.y_test,
            to_pred,
            split.s_test,
            spec.protected_attribute,
            spec.privileged_label,
            spec.unprivileged_label,
        )
        to_fr = _score_result(to_metrics)
        results.append(
            DebiasingMethodResult(
                method="Threshold Optimizer",
                stage="postprocessing",
                library="Fairlearn",
                description=(
                    "Learns group-specific probability decision thresholds after "
                    "training to equalize True Positive and False Positive rates."
                ),
                metrics=to_metrics,
                fairrank=to_fr,
                fairrank_delta=to_fr.score - base_fairrank.score,
                accuracy_delta=round(to_metrics.accuracy - base_metrics.accuracy, 4),
            )
        )
    except Exception as exc:
        print(f"[debiasing] ThresholdOptimizer failed for {spec.id}: {exc}")

    return results
