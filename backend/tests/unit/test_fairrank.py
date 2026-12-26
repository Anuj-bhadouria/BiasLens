"""Unit tests for the canonical FairRank scoring formula."""

from biaslens.core.fairrank import compute_fairrank


def test_perfect_metrics_score_100_and_pass() -> None:
    result = compute_fairrank(
        {
            "demographic_parity_difference": 0.02,
            "equalized_odds_difference": 0.03,
            "disparate_impact": 0.96,
            "false_positive_rate_gap": -0.01,
        }
    )
    assert result.score == 100
    assert result.label == "Low Bias"
    assert result.color == "green"
    assert result.gate_pass is True
    assert result.gate_verdict == "PASS"
    assert result.penalties == []


def test_negative_gaps_are_penalized_symmetrically() -> None:
    result = compute_fairrank(
        {
            "demographic_parity_difference": -0.15,
            "equalized_odds_difference": -0.12,
            "disparate_impact": 0.72,
            "false_positive_rate_gap": -0.25,
        }
    )
    assert result.score == 0
    assert result.label == "High Bias"
    assert result.color == "red"
    assert result.gate_pass is False
    assert result.gate_verdict == "FAIL"
    assert len(result.penalties) == 4
    assert result.penalties_total == 100


def test_moderate_bias_band() -> None:
    result = compute_fairrank(
        {
            "demographic_parity_difference": 0.05,
            "equalized_odds_difference": 0.04,
            "disparate_impact": 0.71,
            "false_positive_rate_gap": 0.02,
        }
    )
    assert result.score == 75
    assert result.label == "Moderate Bias"
    assert result.color == "amber"
    assert result.gate_pass is False


def test_nan_values_do_not_crash() -> None:
    result = compute_fairrank(
        {
            "demographic_parity_difference": float("nan"),
            "equalized_odds_difference": float("inf"),
            "disparate_impact": float("nan"),
            "false_positive_rate_gap": None,  # type: ignore[dict-item]
        }
    )
    assert 0 <= result.score <= 100
