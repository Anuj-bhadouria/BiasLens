"""Deterministic regulatory compliance evaluator + real PDF generator.

Maps measured fairness metrics to:
  - EU AI Act (Articles 10, 13, 15)
  - US EEOC Uniform Guidelines (Four-Fifths / 80% Disparate Impact rule)

Generates both structured JSON, Markdown (via Jinja2), and real PDF bytes (ReportLab).
"""

from __future__ import annotations

from datetime import datetime, timezone
from io import BytesIO

from jinja2 import Template
from reportlab.lib import colors
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from biaslens.api.schemas import (
    AuditResponse,
    ComplianceReportResponse,
    RegulationCheck,
)

MARKDOWN_TEMPLATE = Template(
    """# {{ audit.case_name }} — BiasLens Compliance Report

**Generated:** {{ generated_at }}
**FairRank Score:** {{ audit.fairrank.score }}/100 ({{ audit.fairrank.label }}) — Gate: **{{ audit.fairrank.gate_verdict }}**
**Protected Attribute:** {{ audit.protected_attribute }} ({{ audit.unprivileged_label }} vs {{ audit.privileged_label }})

## Executive Summary
Evaluated on **{{ audit.dataset_info.n_test }}** held-out test records ({{ audit.dataset_info.n_rows_total }} total, stratified split).
Accuracy: **{{ (audit.metrics.accuracy * 100) | round(1) }}%** | Selection rate ({{ audit.unprivileged_label }}): **{{ (audit.metrics.selection_rate_unprivileged * 100) | round(1) }}%** vs ({{ audit.privileged_label }}): **{{ (audit.metrics.selection_rate_privileged * 100) | round(1) }}%**.

## Regulatory Checks
{% for c in checks %}- **[{{ c.status }}] {{ c.framework }} — {{ c.clause }}**: {{ c.evidence }} *(Requirement: {{ c.requirement }})*
{% endfor %}

## Debiasing Benchmark (Held-Out Test Set)
| Method | Stage | Library | FairRank | Accuracy | DPD | EOD | DI |
|---|---|---|---|---|---|---|---|
{% for d in audit.debiasing %}| {{ d.method }} | {{ d.stage }} | {{ d.library }} | {{ d.fairrank.score }} | {{ (d.metrics.accuracy * 100) | round(1) }}% | {{ d.metrics.demographic_parity_difference }} | {{ d.metrics.equalized_odds_difference }} | {{ d.metrics.disparate_impact }} |
{% endfor %}

## Recommended Remediation
{% for r in recommendations %}{{ loop.index }}. {{ r }}
{% endfor %}
"""
)


def evaluate_compliance(audit: AuditResponse) -> ComplianceReportResponse:
    m = audit.metrics
    fr = audit.fairrank
    generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")

    di_status = "PASS" if m.disparate_impact >= 0.80 else "FAIL"
    dpd_status = "PASS" if abs(m.demographic_parity_difference) <= 0.10 else "FAIL"
    eod_status = "PASS" if abs(m.equalized_odds_difference) <= 0.10 else "FAIL"
    fpr_status = "PASS" if abs(m.false_positive_rate_gap) <= 0.10 else "FAIL"

    top_non_prot = [
        f for f in audit.feature_importance if f.feature != audit.protected_attribute
    ]
    high_proxies = [f.feature for f in top_non_prot if f.proxy_risk == "high"]
    proxy_status = "FAIL" if high_proxies else ("WARNING" if any(f.proxy_risk == "medium" for f in top_non_prot) else "PASS")

    checks = [
        RegulationCheck(
            framework="US EEOC",
            clause="Four-Fifths (80%) Rule — Disparate Impact",
            status=di_status,  # type: ignore[arg-type]
            evidence=(
                f"Disparate Impact ratio is {m.disparate_impact:.4f} "
                f"(unprivileged rate {m.selection_rate_unprivileged:.1%} / "
                f"privileged rate {m.selection_rate_privileged:.1%})."
            ),
            requirement="Selection rate ratio must be >= 0.80.",
        ),
        RegulationCheck(
            framework="EU AI Act",
            clause="Article 10 — Data & Data Governance",
            status=proxy_status,  # type: ignore[arg-type]
            evidence=(
                f"High-risk proxy features detected: {', '.join(high_proxies)}."
                if high_proxies
                else "No high-correlation non-protected proxy features detected."
            ),
            requirement="Training data must be examined for bias and proxy leakage.",
        ),
        RegulationCheck(
            framework="EU AI Act",
            clause="Article 15 — Fairness, Accuracy & Robustness",
            status=eod_status,  # type: ignore[arg-type]
            evidence=(
                f"Equalized Odds Difference is {m.equalized_odds_difference:.4f}; "
                f"FPR gap is {m.false_positive_rate_gap:+.4f}; overall accuracy is {m.accuracy:.1%}."
            ),
            requirement="|EOD| <= 0.10 and consistent error rates across groups.",
        ),
        RegulationCheck(
            framework="EU AI Act",
            clause="Article 13 — Transparency & Documentation",
            status="PASS",
            evidence=(
                f"SHAP attributions, counterfactual proofs ({audit.counterfactual.overall_flipped_count} "
                "test records flipped), and bias genealogy generated deterministically."
            ),
            requirement="High-risk AI systems must provide interpretable audit documentation.",
        ),
        RegulationCheck(
            framework="Internal Gate",
            clause="Demographic Parity & FPR Thresholds",
            status="PASS" if (dpd_status == "PASS" and fpr_status == "PASS") else "FAIL",
            evidence=(
                f"DPD={m.demographic_parity_difference:+.4f} (limit +/-0.10), "
                f"FPR gap={m.false_positive_rate_gap:+.4f} (limit +/-0.10)."
            ),
            requirement="|DPD| <= 0.10 and |FPR gap| <= 0.10.",
        ),
    ]

    best_debias = max(audit.debiasing, key=lambda d: (d.fairrank.score, d.metrics.accuracy))
    recommendations: list[str] = []
    if best_debias.stage != "baseline" and best_debias.fairrank.score > fr.score:
        recommendations.append(
            f"Deploy {best_debias.method} ({best_debias.library}, {best_debias.stage}): "
            f"improves FairRank from {fr.score} to {best_debias.fairrank.score} "
            f"(accuracy change: {best_debias.accuracy_delta:+.1%})."
        )
    if high_proxies:
        recommendations.append(
            f"Investigate or regularize high-risk proxy feature(s): {', '.join(high_proxies)} "
            "before retraining."
        )
    if di_status == "FAIL":
        recommendations.append(
            "Address EEOC 4/5ths rule violation by auditing outcome labeling and applying "
            "pre-processing reweighing or group-calibrated thresholds."
        )
    recommendations.append(
        "Establish continuous post-deployment monitoring on live demographic parity, "
        "equalized odds, and calibration drift."
    )

    markdown = MARKDOWN_TEMPLATE.render(
        audit=audit,
        generated_at=generated_at,
        checks=checks,
        recommendations=recommendations,
    )

    return ComplianceReportResponse(
        case_id=audit.case_id,
        case_name=audit.case_name,
        generated_at=generated_at,
        fairrank_score=fr.score,
        fairrank_label=fr.label,
        gate_verdict=fr.gate_verdict,
        checks=checks,
        recommendations=recommendations,
        report_markdown=markdown,
    )


def render_compliance_pdf(report: ComplianceReportResponse, audit: AuditResponse) -> bytes:
    """Render a clean downloadable compliance PDF using ReportLab."""
    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=LETTER,
        rightMargin=0.7 * inch,
        leftMargin=0.7 * inch,
        topMargin=0.7 * inch,
        bottomMargin=0.7 * inch,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "BLTitle",
        parent=styles["Heading1"],
        fontSize=18,
        textColor=colors.HexColor("#111827"),
        spaceAfter=6,
    )
    sub_style = ParagraphStyle(
        "BLSub",
        parent=styles["Normal"],
        fontSize=10,
        textColor=colors.HexColor("#4B5563"),
        spaceAfter=14,
    )
    h2_style = ParagraphStyle(
        "BLH2",
        parent=styles["Heading2"],
        fontSize=13,
        textColor=colors.HexColor("#1F2937"),
        spaceBefore=14,
        spaceAfter=6,
    )
    body_style = ParagraphStyle(
        "BLBody",
        parent=styles["Normal"],
        fontSize=9.5,
        leading=13.5,
        textColor=colors.HexColor("#1F2937"),
    )

    story = [
        Paragraph(f"BiasLens Compliance Report — {report.case_name}", title_style),
        Paragraph(
            f"Generated {report.generated_at} &nbsp;|&nbsp; "
            f"FairRank: <b>{report.fairrank_score}/100 ({report.fairrank_label})</b> &nbsp;|&nbsp; "
            f"Gate: <b>{report.gate_verdict}</b>",
            sub_style,
        ),
        Paragraph("Executive Summary", h2_style),
        Paragraph(
            f"Evaluated on <b>{audit.dataset_info.n_test}</b> held-out test records "
            f"({audit.dataset_info.n_rows_total} total). Protected attribute: "
            f"<b>{audit.protected_attribute}</b> ({audit.unprivileged_label} vs "
            f"{audit.privileged_label}). Baseline accuracy: "
            f"<b>{audit.metrics.accuracy:.1%}</b>, selection rate: "
            f"{audit.metrics.selection_rate_unprivileged:.1%} (unprivileged) vs "
            f"{audit.metrics.selection_rate_privileged:.1%} (privileged).",
            body_style,
        ),
        Paragraph("Regulatory Checks", h2_style),
    ]

    check_rows = [["Framework", "Clause", "Status", "Evidence"]]
    for c in report.checks:
        check_rows.append(
            [
                Paragraph(c.framework, body_style),
                Paragraph(c.clause, body_style),
                c.status,
                Paragraph(c.evidence, body_style),
            ]
        )
    check_table = Table(check_rows, colWidths=[1.0 * inch, 1.8 * inch, 0.7 * inch, 3.6 * inch])
    check_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#111827")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#D1D5DB")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F9FAFB")]),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(check_table)

    story.append(Paragraph("Debiasing Comparison (Held-Out Test Set)", h2_style))
    deb_rows = [["Method", "Library", "FairRank", "Acc", "DPD", "EOD", "DI"]]
    for d in audit.debiasing:
        deb_rows.append(
            [
                d.method,
                d.library,
                str(d.fairrank.score),
                f"{d.metrics.accuracy:.1%}",
                f"{d.metrics.demographic_parity_difference:+.3f}",
                f"{d.metrics.equalized_odds_difference:.3f}",
                f"{d.metrics.disparate_impact:.3f}",
            ]
        )
    deb_table = Table(deb_rows, colWidths=[1.7 * inch, 1.5 * inch, 0.75 * inch, 0.65 * inch, 0.75 * inch, 0.75 * inch, 0.7 * inch])
    deb_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1F2937")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#D1D5DB")),
                ("ALIGN", (2, 1), (-1, -1), "CENTER"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F9FAFB")]),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(deb_table)

    story.append(Paragraph("Recommended Remediation", h2_style))
    for i, rec in enumerate(report.recommendations, start=1):
        story.append(Paragraph(f"{i}. {rec}", body_style))
        story.append(Spacer(1, 4))

    doc.build(story)
    return buf.getvalue()
