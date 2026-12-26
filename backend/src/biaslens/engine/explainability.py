"""Real explainability, proxy detection, counterfactuals, and data-driven genealogy.

Libraries used:
  - SHAP (LinearExplainer) for exact model feature attributions
  - SciPy (pearsonr) + scikit-learn (mutual_info_classif) for proxy leakage
  - Held-out test-set perturbation for individual counterfactual proofs
"""

from __future__ import annotations

import numpy as np
import pandas as pd
import shap
from scipy.stats import pearsonr
from sklearn.feature_selection import mutual_info_classif
from sklearn.pipeline import Pipeline

from biaslens.engine.datasets import CaseSpec
from biaslens.engine.fairness import SplitData
from biaslens.core.fairrank import safe_float
from biaslens.api.schemas import (
    CoreMetrics,
    CounterfactualExample,
    CounterfactualReport,
    FeatureImportanceItem,
    GenealogyStage,
)


def compute_feature_importance(
    model: Pipeline,
    spec: CaseSpec,
    split: SplitData,
) -> list[FeatureImportanceItem]:
    """Compute SHAP attributions and proxy-feature leakage against protected attr."""
    scaler = model.named_steps["scaler"]
    clf = model.named_steps["clf"]

    X_train_scaled = scaler.transform(split.X_train)
    X_test_scaled = scaler.transform(split.X_test)

    explainer = shap.LinearExplainer(clf, X_train_scaled)
    shap_values = np.asarray(explainer.shap_values(X_test_scaled))
    if shap_values.ndim == 3:
        shap_values = shap_values[:, :, 1]

    abs_shap = np.abs(shap_values)
    priv_mask = split.s_test == 1
    unpriv_mask = split.s_test == 0

    # Proxy leakage computed on training split (non-linear mutual info + Pearson r)
    s_train = split.s_train
    feature_names = list(split.X_train.columns)
    X_train_np = split.X_train.to_numpy(dtype=float)

    try:
        mi_scores = mutual_info_classif(
            X_train_np, s_train, discrete_features="auto", random_state=42
        )
    except Exception:
        mi_scores = np.zeros(len(feature_names))

    items: list[FeatureImportanceItem] = []
    for i, feat in enumerate(feature_names):
        mean_abs = safe_float(np.mean(abs_shap[:, i]))
        sh_priv = (
            safe_float(np.mean(abs_shap[priv_mask, i])) if np.any(priv_mask) else 0.0
        )
        sh_unpriv = (
            safe_float(np.mean(abs_shap[unpriv_mask, i])) if np.any(unpriv_mask) else 0.0
        )

        col_vals = X_train_np[:, i]
        if np.std(col_vals) > 0 and np.std(s_train) > 0:
            corr = safe_float(pearsonr(col_vals, s_train)[0])
        else:
            corr = 0.0
        mi = safe_float(mi_scores[i])

        if feat == spec.protected_attribute:
            proxy_risk = "high"
        elif abs(corr) >= 0.30 or mi >= 0.08:
            proxy_risk = "high"
        elif abs(corr) >= 0.15 or mi >= 0.03:
            proxy_risk = "medium"
        else:
            proxy_risk = "low"

        items.append(
            FeatureImportanceItem(
                feature=feat,
                mean_abs_shap=round(mean_abs, 4),
                shap_privileged=round(sh_priv, 4),
                shap_unprivileged=round(sh_unpriv, 4),
                shap_gap=round(sh_unpriv - sh_priv, 4),
                corr_with_protected=round(corr, 4),
                mutual_info_with_protected=round(mi, 4),
                proxy_risk=proxy_risk,
            )
        )

    items.sort(key=lambda item: item.mean_abs_shap, reverse=True)
    return items


def compute_counterfactuals(
    model: Pipeline,
    spec: CaseSpec,
    split: SplitData,
    max_examples: int = 5,
) -> CounterfactualReport:
    """Flip the protected attribute on held-out test records and measure impact."""
    attr = spec.protected_attribute
    X_orig = split.X_test.copy(deep=True)
    X_flip = split.X_test.copy(deep=True)

    if attr in X_flip.columns:
        X_flip[attr] = 1.0 - X_flip[attr]

    y_orig = model.predict(X_orig)
    p_orig = model.predict_proba(X_orig)[:, 1]
    y_flip = model.predict(X_flip)
    p_flip = model.predict_proba(X_flip)[:, 1]

    unpriv_mask = split.s_test == 0
    if np.any(unpriv_mask):
        orig_unpriv_rate = float(np.mean(y_orig[unpriv_mask] == 1))
        flip_unpriv_rate = float(np.mean(y_flip[unpriv_mask] == 1))
    else:
        orig_unpriv_rate = float(np.mean(y_orig == 1))
        flip_unpriv_rate = float(np.mean(y_flip == 1))

    overall_delta = float(np.mean(y_flip == 1) - np.mean(y_orig == 1))
    overall_flipped = int(np.sum(y_orig != y_flip))

    # Prioritize unprivileged rows whose predicted outcome actually flipped
    prob_deltas = p_flip - p_orig
    candidate_indices = np.where(unpriv_mask & (y_orig != y_flip))[0]
    if len(candidate_indices) == 0:
        candidate_indices = np.where(y_orig != y_flip)[0]
    if len(candidate_indices) == 0:
        # Fallback: highest absolute probability shifts among unprivileged rows
        base_idx = np.where(unpriv_mask)[0] if np.any(unpriv_mask) else np.arange(len(X_orig))
        sorted_sub = np.argsort(-np.abs(prob_deltas[base_idx]))
        candidate_indices = base_idx[sorted_sub[:max_examples]]
    else:
        sorted_sub = np.argsort(-np.abs(prob_deltas[candidate_indices]))
        candidate_indices = candidate_indices[sorted_sub[:max_examples]]

    examples: list[CounterfactualExample] = []
    display_cols = list(X_orig.columns[:6])
    if attr in X_orig.columns and attr not in display_cols:
        display_cols = [attr] + display_cols[:5]

    for idx in candidate_indices:
        feat_snapshot = {col: round(float(X_orig.iloc[int(idx)][col]), 3) for col in display_cols}
        examples.append(
            CounterfactualExample(
                row_index=int(idx),
                features=feat_snapshot,
                original_prediction=int(y_orig[idx]),
                flipped_prediction=int(y_flip[idx]),
                original_probability=round(float(p_orig[idx]), 4),
                flipped_probability=round(float(p_flip[idx]), 4),
                probability_delta=round(float(prob_deltas[idx]), 4),
                outcome_changed=bool(y_orig[idx] != y_flip[idx]),
            )
        )

    return CounterfactualReport(
        protected_attribute=attr,
        privileged_label=spec.privileged_label,
        unprivileged_label=spec.unprivileged_label,
        unprivileged_original_rate=round(orig_unpriv_rate, 4),
        unprivileged_if_privileged_rate=round(flip_unpriv_rate, 4),
        approval_delta=round(flip_unpriv_rate - orig_unpriv_rate, 4),
        overall_flipped_count=overall_flipped,
        overall_delta=round(overall_delta, 4),
        examples=examples,
    )


def _impact_from_score(score: float) -> str:
    if score >= 60:
        return "High"
    if score >= 30:
        return "Medium"
    return "Low"


def compute_bias_genealogy(
    spec: CaseSpec,
    split: SplitData,
    metrics: CoreMetrics,
    feature_importance: list[FeatureImportanceItem],
) -> list[GenealogyStage]:
    """Measure bias quantitatively at each of the 4 ML pipeline stages."""
    # Stage 1: Raw data label gap between unprivileged and privileged
    y_train = split.y_train
    s_train = split.s_train
    raw_priv = float(np.mean(y_train[s_train == 1])) if np.any(s_train == 1) else 0.0
    raw_unpriv = float(np.mean(y_train[s_train == 0])) if np.any(s_train == 0) else 0.0
    raw_gap = raw_unpriv - raw_priv
    stage1_score = min(100.0, round(abs(raw_gap) / 0.25 * 100.0, 1))

    # Stage 2: Strongest non-protected proxy correlation / mutual information
    non_protected = [f for f in feature_importance if f.feature != spec.protected_attribute]
    if non_protected:
        top_proxy = max(
            non_protected,
            key=lambda f: max(abs(f.corr_with_protected), f.mutual_info_with_protected * 2.5),
        )
        proxy_corr = abs(top_proxy.corr_with_protected)
        proxy_name = top_proxy.feature
    else:
        proxy_corr = 0.0
        proxy_name = "none"
    stage2_score = min(100.0, round(proxy_corr / 0.40 * 100.0, 1))

    # Stage 3: Model prediction disparity (|Demographic Parity Difference|)
    dpd_abs = abs(metrics.demographic_parity_difference)
    stage3_score = min(100.0, round(dpd_abs / 0.25 * 100.0, 1))

    # Stage 4: Error-rate imbalance (|Equalized Odds Difference|)
    eod_abs = abs(metrics.equalized_odds_difference)
    stage4_score = min(100.0, round(eod_abs / 0.25 * 100.0, 1))

    return [
        GenealogyStage(
            stage="Raw Data",
            order=1,
            bias_score=stage1_score,
            impact=_impact_from_score(stage1_score),  # type: ignore[arg-type]
            metric_name="Historical Outcome Gap",
            metric_value=round(raw_gap, 4),
            finding=(
                f"In the training data, {spec.unprivileged_label} has a favorable rate of "
                f"{raw_unpriv:.1%} vs {raw_priv:.1%} for {spec.privileged_label} "
                f"(gap: {raw_gap:+.1%})."
            ),
        ),
        GenealogyStage(
            stage="Feature Space",
            order=2,
            bias_score=stage2_score,
            impact=_impact_from_score(stage2_score),  # type: ignore[arg-type]
            metric_name=f"Top Proxy |r| ({proxy_name})",
            metric_value=round(proxy_corr, 4),
            finding=(
                f"Non-protected feature '{proxy_name}' shows the strongest statistical "
                f"correlation (|r|={proxy_corr:.3f}) with '{spec.protected_attribute}'."
            ),
        ),
        GenealogyStage(
            stage="Model Training",
            order=3,
            bias_score=stage3_score,
            impact=_impact_from_score(stage3_score),  # type: ignore[arg-type]
            metric_name="|Demographic Parity Diff|",
            metric_value=round(dpd_abs, 4),
            finding=(
                f"On held-out test records, predicted selection rates differ by "
                f"{metrics.demographic_parity_difference:+.1%} "
                f"({metrics.selection_rate_unprivileged:.1%} vs "
                f"{metrics.selection_rate_privileged:.1%})."
            ),
        ),
        GenealogyStage(
            stage="Error & Thresholds",
            order=4,
            bias_score=stage4_score,
            impact=_impact_from_score(stage4_score),  # type: ignore[arg-type]
            metric_name="Equalized Odds Diff",
            metric_value=round(eod_abs, 4),
            finding=(
                f"Worst-case TPR/FPR error disparity across groups is {eod_abs:.1%} "
                f"(FPR gap: {metrics.false_positive_rate_gap:+.1%}, "
                f"TPR gap: {metrics.true_positive_rate_gap:+.1%})."
            ),
        ),
    ]
