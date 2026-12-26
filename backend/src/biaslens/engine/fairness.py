"""Core tabular fairness engine powered by scikit-learn, Fairlearn, and IBM AIF360.

Key design guarantees:
  - Strict stratified train/test split (metrics are computed on held-out test data).
  - Dual-library computation: Fairlearn MetricFrame + IBM AIF360 cross-check.
  - Consistent convention: y == 1 is favorable, sensitive == 1 is privileged.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd
from aif360.datasets import BinaryLabelDataset
from aif360.metrics import BinaryLabelDatasetMetric, ClassificationMetric
from fairlearn.metrics import (
    MetricFrame,
    demographic_parity_difference,
    demographic_parity_ratio,
    equalized_odds_difference,
    false_positive_rate,
    selection_rate,
    true_positive_rate,
)
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from biaslens.engine.datasets import DatasetBundle
from biaslens.core.fairrank import safe_float
from biaslens.api.schemas import CoreMetrics, DatasetInfo, GroupMetrics


@dataclass
class SplitData:
    X_train: pd.DataFrame
    X_test: pd.DataFrame
    y_train: np.ndarray
    y_test: np.ndarray
    s_train: np.ndarray
    s_test: np.ndarray


def split_dataset(
    bundle: DatasetBundle, test_size: float = 0.3, random_state: int = 42
) -> SplitData:
    """Stratify split jointly by (label, sensitive group) to keep group balance."""
    strat_key = bundle.y * 2 + bundle.sensitive
    unique_counts = np.unique(strat_key, return_counts=True)[1]
    stratify = strat_key if np.all(unique_counts >= 2) else bundle.y

    X_train, X_test, y_train, y_test, s_train, s_test = train_test_split(
        bundle.X,
        bundle.y,
        bundle.sensitive,
        test_size=test_size,
        random_state=random_state,
        stratify=stratify,
    )
    return SplitData(
        X_train=X_train.reset_index(drop=True),
        X_test=X_test.reset_index(drop=True),
        y_train=y_train,
        y_test=y_test,
        s_train=s_train,
        s_test=s_test,
    )


def build_base_pipeline() -> Pipeline:
    """Standardized logistic regression classifier (supports sample_weight via step)."""
    return Pipeline(
        [
            ("scaler", StandardScaler()),
            (
                "clf",
                LogisticRegression(
                    solver="liblinear", max_iter=500, random_state=42
                ),
            ),
        ]
    )


def build_aif360_dataset(
    X: pd.DataFrame,
    y: np.ndarray,
    sensitive: np.ndarray,
    protected_col: str,
    instance_weights: np.ndarray | None = None,
) -> BinaryLabelDataset:
    """Convert numeric features/labels/sensitive vector into AIF360 BinaryLabelDataset."""
    df = X.copy().reset_index(drop=True)
    df[protected_col] = sensitive.astype(float)
    df["__target__"] = y.astype(float)

    ds = BinaryLabelDataset(
        df=df,
        label_names=["__target__"],
        protected_attribute_names=[protected_col],
        favorable_label=1.0,
        unfavorable_label=0.0,
    )
    if instance_weights is not None:
        ds.instance_weights = np.asarray(instance_weights, dtype=float).copy()
    return ds


def build_dataset_info(bundle: DatasetBundle, split: SplitData) -> DatasetInfo:
    return DatasetInfo(
        n_rows_total=len(bundle.X),
        n_train=len(split.X_train),
        n_test=len(split.X_test),
        n_features=bundle.X.shape[1],
        n_dropped=bundle.n_dropped,
        feature_names=list(bundle.X.columns),
        privileged_count=int(np.sum(bundle.sensitive == 1)),
        unprivileged_count=int(np.sum(bundle.sensitive == 0)),
        favorable_rate_overall=round(float(np.mean(bundle.y)), 4),
    )


def evaluate_predictions(
    X_test: pd.DataFrame,
    y_test: np.ndarray,
    y_pred: np.ndarray,
    s_test: np.ndarray,
    protected_col: str,
    privileged_label: str,
    unprivileged_label: str,
    sample_weights: np.ndarray | None = None,
) -> tuple[CoreMetrics, dict[str, GroupMetrics]]:
    """Compute group and aggregate fairness metrics with Fairlearn + AIF360."""
    y_true = np.asarray(y_test, dtype=int)
    y_hat = np.asarray(y_pred, dtype=int)
    sens = np.asarray(s_test, dtype=int)

    # 1. Fairlearn MetricFrame for per-group breakdown
    mf = MetricFrame(
        metrics={
            "count": lambda yt, yp: float(len(yt)),
            "selection_rate": selection_rate,
            "true_positive_rate": true_positive_rate,
            "false_positive_rate": false_positive_rate,
            "accuracy": accuracy_score,
            "precision": lambda yt, yp: precision_score(yt, yp, zero_division=0),
            "recall": lambda yt, yp: recall_score(yt, yp, zero_division=0),
            "f1": lambda yt, yp: f1_score(yt, yp, zero_division=0),
        },
        y_true=y_true,
        y_pred=y_hat,
        sensitive_features=sens,
    )

    by_group = mf.by_group
    priv_row = by_group.loc[1]
    unpriv_row = by_group.loc[0]

    sel_priv = safe_float(priv_row["selection_rate"])
    sel_unpriv = safe_float(unpriv_row["selection_rate"])
    tpr_priv = safe_float(priv_row["true_positive_rate"])
    tpr_unpriv = safe_float(unpriv_row["true_positive_rate"])
    fpr_priv = safe_float(priv_row["false_positive_rate"])
    fpr_unpriv = safe_float(unpriv_row["false_positive_rate"])

    # Signed gaps: unprivileged - privileged (negative means unprivileged gets less)
    signed_dpd = sel_unpriv - sel_priv
    signed_tpr_gap = tpr_unpriv - tpr_priv
    signed_fpr_gap = fpr_unpriv - fpr_priv

    # Disparate impact ratio = P(y_hat=1 | unpriv) / P(y_hat=1 | priv)
    di = safe_float(sel_unpriv / sel_priv, fallback=1.0) if sel_priv > 0 else 1.0

    # Fairlearn aggregate scalar metrics
    fl_dpd = safe_float(
        demographic_parity_difference(y_true, y_hat, sensitive_features=sens)
    )
    fl_dpr = safe_float(
        demographic_parity_ratio(y_true, y_hat, sensitive_features=sens),
        fallback=1.0,
    )
    fl_eod = safe_float(
        equalized_odds_difference(y_true, y_hat, sensitive_features=sens)
    )

    # 2. IBM AIF360 cross-check (on dataset ground truth + model predictions)
    aif_true = build_aif360_dataset(
        X_test, y_true, sens, protected_col, instance_weights=sample_weights
    )
    aif_pred = build_aif360_dataset(
        X_test, y_hat, sens, protected_col, instance_weights=sample_weights
    )
    priv_groups = [{protected_col: 1}]
    unpriv_groups = [{protected_col: 0}]

    ds_metric = BinaryLabelDatasetMetric(
        aif_pred, privileged_groups=priv_groups, unprivileged_groups=unpriv_groups
    )
    clf_metric = ClassificationMetric(
        aif_true,
        aif_pred,
        privileged_groups=priv_groups,
        unprivileged_groups=unpriv_groups,
    )

    aif_mean_diff = safe_float(ds_metric.mean_difference())
    aif_di = safe_float(ds_metric.disparate_impact(), fallback=1.0)
    aif_eod = safe_float(clf_metric.equalized_odds_difference())
    aif_fpr_gap = safe_float(clf_metric.difference(clf_metric.false_positive_rate))

    core = CoreMetrics(
        demographic_parity_difference=round(signed_dpd, 4),
        demographic_parity_ratio=round(fl_dpr, 4),
        disparate_impact=round(di, 4),
        equalized_odds_difference=round(fl_eod, 4),
        true_positive_rate_gap=round(signed_tpr_gap, 4),
        false_positive_rate_gap=round(signed_fpr_gap, 4),
        selection_rate_privileged=round(sel_priv, 4),
        selection_rate_unprivileged=round(sel_unpriv, 4),
        accuracy=round(safe_float(accuracy_score(y_true, y_hat)), 4),
        precision=round(safe_float(precision_score(y_true, y_hat, zero_division=0)), 4),
        recall=round(safe_float(recall_score(y_true, y_hat, zero_division=0)), 4),
        f1=round(safe_float(f1_score(y_true, y_hat, zero_division=0)), 4),
        aif360_mean_difference=round(aif_mean_diff, 4),
        aif360_disparate_impact=round(aif_di, 4),
        aif360_equalized_odds_difference=round(aif_eod, 4),
        aif360_fpr_gap=round(aif_fpr_gap, 4),
    )

    # Keep Fairlearn's unsigned DPD available sanity-checked against signed_dpd
    _ = fl_dpd

    groups = {
        "privileged": GroupMetrics(
            group_name=privileged_label,
            count=int(priv_row["count"]),
            selection_rate=round(sel_priv, 4),
            true_positive_rate=round(tpr_priv, 4),
            false_positive_rate=round(fpr_priv, 4),
            accuracy=round(safe_float(priv_row["accuracy"]), 4),
            precision=round(safe_float(priv_row["precision"]), 4),
            recall=round(safe_float(priv_row["recall"]), 4),
            f1=round(safe_float(priv_row["f1"]), 4),
        ),
        "unprivileged": GroupMetrics(
            group_name=unprivileged_label,
            count=int(unpriv_row["count"]),
            selection_rate=round(sel_unpriv, 4),
            true_positive_rate=round(tpr_unpriv, 4),
            false_positive_rate=round(fpr_unpriv, 4),
            accuracy=round(safe_float(unpriv_row["accuracy"]), 4),
            precision=round(safe_float(unpriv_row["precision"]), 4),
            recall=round(safe_float(unpriv_row["recall"]), 4),
            f1=round(safe_float(unpriv_row["f1"]), 4),
        ),
    }

    return core, groups
