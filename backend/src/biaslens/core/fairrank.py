"""Canonical FairRank scoring formula (0-100, deterministic, pure Python).

Penalties:
  - |Demographic Parity Difference| > 0.10 -> -30 pts
  - |Equalized Odds Difference|     > 0.10 -> -25 pts
  -  Disparate Impact               < 0.80 -> -25 pts (EEOC 4/5ths rule)
  - |False Positive Rate Gap|       > 0.10 -> -20 pts

Score bands:
  - 80-100: Low Bias      (green, PASS)
  - 50-79 : Moderate Bias (amber, FAIL)
  -  0-49 : High Bias     (red,   FAIL)
"""

import math
from typing import Mapping

from biaslens.api.schemas import FairRankResult, PenaltyItem

THRESHOLDS = {
    "demographic_parity_difference": {"limit": 0.10, "penalty": 30},
    "equalized_odds_difference": {"limit": 0.10, "penalty": 25},
    "disparate_impact": {"limit": 0.80, "penalty": 25},
    "false_positive_rate_gap": {"limit": 0.10, "penalty": 20},
}


def safe_float(value: object, fallback: float = 0.0) -> float:
    """Convert numeric values to finite Python float."""
    try:
        num = float(value)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return fallback
    if math.isnan(num) or math.isinf(num):
        return fallback
    return num


def compute_fairrank(metrics: Mapping[str, float]) -> FairRankResult:
    """Compute FairRank score and penalty breakdown from a flat metrics mapping."""
    score = 100
    penalties: list[PenaltyItem] = []

    dpd = safe_float(metrics.get("demographic_parity_difference"), 0.0)
    if abs(dpd) > THRESHOLDS["demographic_parity_difference"]["limit"]:
        p = THRESHOLDS["demographic_parity_difference"]["penalty"]
        score -= p
        penalties.append(
            PenaltyItem(
                metric="Demographic Parity Difference",
                key="demographic_parity_difference",
                value=round(dpd, 4),
                threshold="|DPD| > 0.10",
                penalty=-p,
                interpretation=(
                    "Selection rates differ substantially between privileged "
                    "and unprivileged groups."
                ),
            )
        )

    eod = safe_float(metrics.get("equalized_odds_difference"), 0.0)
    if abs(eod) > THRESHOLDS["equalized_odds_difference"]["limit"]:
        p = THRESHOLDS["equalized_odds_difference"]["penalty"]
        score -= p
        penalties.append(
            PenaltyItem(
                metric="Equalized Odds Difference",
                key="equalized_odds_difference",
                value=round(eod, 4),
                threshold="|EOD| > 0.10",
                penalty=-p,
                interpretation=(
                    "Model error rates (TPR/FPR) are unequal across demographic groups."
                ),
            )
        )

    di = safe_float(metrics.get("disparate_impact"), 1.0)
    if di < THRESHOLDS["disparate_impact"]["limit"]:
        p = THRESHOLDS["disparate_impact"]["penalty"]
        score -= p
        penalties.append(
            PenaltyItem(
                metric="Disparate Impact",
                key="disparate_impact",
                value=round(di, 4),
                threshold="DI < 0.80",
                penalty=-p,
                interpretation=(
                    "Unprivileged group receives favorable outcomes at less than "
                    "80% of the privileged group rate (violates EEOC 4/5ths rule)."
                ),
            )
        )

    fpr_gap = safe_float(metrics.get("false_positive_rate_gap"), 0.0)
    if abs(fpr_gap) > THRESHOLDS["false_positive_rate_gap"]["limit"]:
        p = THRESHOLDS["false_positive_rate_gap"]["penalty"]
        score -= p
        penalties.append(
            PenaltyItem(
                metric="False Positive Rate Gap",
                key="false_positive_rate_gap",
                value=round(fpr_gap, 4),
                threshold="|FPR gap| > 0.10",
                penalty=-p,
                interpretation=(
                    "One group experiences a disproportionately high rate of false positives."
                ),
            )
        )

    score = max(0, min(100, score))

    if score >= 80:
        label, color = "Low Bias", "green"
    elif score >= 50:
        label, color = "Moderate Bias", "amber"
    else:
        label, color = "High Bias", "red"

    gate_pass = score >= 80
    return FairRankResult(
        score=score,
        label=label,
        color=color,
        gate_pass=gate_pass,
        gate_verdict="PASS" if gate_pass else "FAIL",
        penalties=penalties,
        penalties_total=sum(abs(item.penalty) for item in penalties),
        max_possible_penalty=100,
    )
