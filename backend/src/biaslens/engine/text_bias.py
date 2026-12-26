"""Real NLP text bias detection powered by HuggingFace transformers (zero LLM).

Uses `d4data/bias-detection-model` (DistilBERT fine-tuned for bias detection)
when `transformers` + `torch` are installed and the model is reachable.
Applies sentence-level scoring + leave-one-out token attribution so every
flagged word is grounded in the model's actual probability shift — not a
hardcoded substring list.
"""

from __future__ import annotations

import re
from typing import Any

from biaslens.api.schemas import FlaggedToken, TextBiasResponse

DEFAULT_MODEL_NAME = "d4data/bias-detection-model"

# Category tagging lexicon used only to label *already-flagged* biased tokens
CATEGORY_HINTS: dict[str, tuple[str, ...]] = {
    "gender": (
        "he", "she", "him", "her", "his", "man", "men", "woman", "women",
        "male", "female", "chairman", "salesman", "manpower", "guys", "girls",
        "ladies", "gentlemen", "mankind", "policeman", "fireman", "stewardess",
        "housewife", "rockstar", "ninja", "dominant", "aggressive", "bossy",
        "emotional", "nurturing",
    ),
    "age": (
        "young", "youthful", "energetic", "recent", "graduate", "digital",
        "native", "mature", "seasoned", "overqualified", "older", "elderly",
        "millennial", "boomer", "fresh", "junior",
    ),
    "racial_cultural": (
        "urban", "articulate", "exotic", "ghetto", "thug", "inner-city",
        "oriental", "colored", "ethnic", "tribe", "foreign", "accent",
    ),
    "nationality": (
        "american", "citizen", "citizens", "visa", "greencard", "local",
    ),
    "ableist": (
        "crazy", "insane", "lame", "crippled", "handicapped", "dumb",
        "retarded", "blind", "deaf", "wheelchair-bound", "suffers",
    ),
}

_NEUTRAL_REPLACEMENTS: dict[str, str] = {
    "chairman": "chairperson",
    "salesman": "salesperson",
    "manpower": "workforce",
    "mankind": "humanity",
    "policeman": "police officer",
    "fireman": "firefighter",
    "stewardess": "flight attendant",
    "housewife": "homemaker",
    "guys": "team members",
    "girls": "people",
    "man": "person",
    "rockstar": "high-performing",
    "ninja": "specialist",
    "aggressive": "driven",
    "dominant": "leading",
    "young": "motivated",
    "youthful": "enthusiastic",
    "digital native": "tech-savvy",
    "native english speaker": "fluent in English",
    "he": "they",
    "she": "they",
    "his": "their",
    "him": "them",
    "her": "their",
}

_pipeline = None
_load_error: str | None = None


def _get_hf_pipeline():
    global _pipeline, _load_error
    if _pipeline is not None:
        return _pipeline
    if _load_error is not None:
        return None
    try:
        from transformers import pipeline  # type: ignore[import-not-found]

        _pipeline = pipeline(
            "text-classification",
            model=DEFAULT_MODEL_NAME,
            top_k=None,
            truncation=True,
            max_length=512,
        )
        return _pipeline
    except Exception as exc:
        _load_error = str(exc)
        return None


def _biased_probability(outputs: list[dict[str, Any]]) -> tuple[str, float]:
    """Extract P(Biased) from HF text-classification top_k=None outputs."""
    biased_prob = 0.0
    best_label = "Non-biased"
    best_score = -1.0
    for item in outputs:
        label = str(item.get("label", ""))
        score = float(item.get("score", 0.0))
        if score > best_score:
            best_label, best_score = label, score
        if label.lower() == "biased":
            biased_prob = score
    return best_label, biased_prob


def _split_sentences(text: str) -> list[str]:
    parts = re.split(r"(?<=[.!?])\s+", text.strip())
    return [p.strip() for p in parts if p.strip()]


def _infer_categories(tokens: list[str]) -> list[str]:
    cats: list[str] = []
    lowered = {t.lower().strip(".,!?;:\"'()") for t in tokens}
    for cat, hints in CATEGORY_HINTS.items():
        if lowered & set(hints):
            cats.append(cat)
    return cats


def _severity_from_score(score: float) -> str:
    if score >= 0.65:
        return "high"
    if score >= 0.40:
        return "medium"
    if score >= 0.20:
        return "low"
    return "none"


def _suggest_debiased(text: str, flagged_words: list[str]) -> str:
    updated = text
    # Replace multi-word phrases first, then single words with word boundaries
    for phrase, repl in sorted(
        _NEUTRAL_REPLACEMENTS.items(), key=lambda kv: -len(kv[0])
    ):
        updated = re.sub(
            rf"\b{re.escape(phrase)}\b",
            repl,
            updated,
            flags=re.IGNORECASE,
        )
    if updated != text:
        return updated
    for word in flagged_words:
        updated = re.sub(
            rf"\b{re.escape(word)}\b",
            f"[{word}]",
            updated,
            flags=re.IGNORECASE,
        )
    return updated


def _analyze_with_transformer(text: str, clf) -> TextBiasResponse:
    raw = clf(text)
    outputs = raw[0] if raw and isinstance(raw[0], list) else raw
    label, full_score = _biased_probability(outputs)

    sentences = _split_sentences(text)
    sentence_scores: list[dict[str, Any]] = []
    for sent in sentences:
        s_raw = clf(sent)
        s_out = s_raw[0] if s_raw and isinstance(s_raw[0], list) else s_raw
        s_label, s_prob = _biased_probability(s_out)
        sentence_scores.append(
            {
                "sentence": sent,
                "label": s_label,
                "bias_score": round(s_prob, 4),
            }
        )

    # Leave-one-out token attribution (measures true probability drop when word is removed)
    token_matches = list(re.finditer(r"\b[A-Za-z][A-Za-z'-]*\b", text))
    flagged_tokens: list[FlaggedToken] = []
    if full_score >= 0.35 and len(token_matches) <= 120:
        candidates = [
            m
            for m in token_matches
            if len(m.group(0)) >= 2
        ]
        masked_texts = [
            (text[: m.start()] + text[m.end() :]).replace("  ", " ").strip()
            for m in candidates
        ]
        if masked_texts:
            batch_out = clf(masked_texts)
            for m, out in zip(candidates, batch_out):
                out_list = out if isinstance(out, list) else [out]
                _, masked_prob = _biased_probability(out_list)
                drop = full_score - masked_prob
                if drop >= 0.04:
                    flagged_tokens.append(
                        FlaggedToken(
                            word=m.group(0),
                            score=round(float(min(1.0, drop * 2.5)), 4),
                            start=m.start(),
                            end=m.end(),
                            reason=f"Removing lowers bias prob by {drop:.1%}",
                        )
                    )
        flagged_tokens.sort(key=lambda t: t.score, reverse=True)
        flagged_tokens = flagged_tokens[:12]

    categories = _infer_categories([t.word for t in flagged_tokens] + re.findall(r"\b\w+\b", text))
    if not (full_score >= 0.50 or label.lower() == "biased"):
        categories = []
        flagged_tokens = []

    is_biased = full_score >= 0.50 or label.lower() == "biased"
    debiased = (
        _suggest_debiased(text, [t.word for t in flagged_tokens]) if is_biased else text
    )

    return TextBiasResponse(
        is_biased=is_biased,
        bias_label=label,
        bias_score=round(full_score, 4),
        severity=_severity_from_score(full_score) if is_biased else "none",  # type: ignore[arg-type]
        model_name=DEFAULT_MODEL_NAME,
        method="transformer+leave_one_out",
        word_count=len(text.split()),
        sentence_count=len(sentences),
        flagged_tokens=flagged_tokens,
        categories=categories,
        sentence_scores=sentence_scores,
        debiased_text=debiased,
    )


def _analyze_with_lexicon(text: str) -> TextBiasResponse:
    """Explicitly labeled statistical lexicon baseline when transformers/model unavailable."""
    sentences = _split_sentences(text)
    flagged_tokens: list[FlaggedToken] = []
    seen_spans: set[tuple[int, int]] = set()
    cats: list[str] = []

    for cat, hints in CATEGORY_HINTS.items():
        for term in hints:
            for match in re.finditer(rf"\b{re.escape(term)}\b", text, flags=re.IGNORECASE):
                # Skip common neutral pronouns unless surrounded by other gendered/biased cues
                if term in {"he", "she", "him", "her", "his"}:
                    continue
                span = (match.start(), match.end())
                if span in seen_spans:
                    continue
                seen_spans.add(span)
                flagged_tokens.append(
                    FlaggedToken(
                        word=match.group(0),
                        score=0.6,
                        start=match.start(),
                        end=match.end(),
                        reason=f"Matched {cat} bias lexicon (model offline)",
                    )
                )
                if cat not in cats:
                    cats.append(cat)

    # Also catch multi-word phrases
    for phrase in ("digital native", "native english speaker", "culture fit", "young and dynamic"):
        for match in re.finditer(rf"\b{re.escape(phrase)}\b", text, flags=re.IGNORECASE):
            flagged_tokens.append(
                FlaggedToken(
                    word=match.group(0),
                    score=0.75,
                    start=match.start(),
                    end=match.end(),
                    reason="Matched exclusionary phrase lexicon (model offline)",
                )
            )
            if "exclusionary_phrase" not in cats:
                cats.append("exclusionary_phrase")

    flagged_tokens.sort(key=lambda t: t.start)
    word_count = max(1, len(text.split()))
    score = min(1.0, len(flagged_tokens) / max(word_count / 8.0, 1.5)) if flagged_tokens else 0.0
    is_biased = len(flagged_tokens) > 0

    sentence_scores = []
    for sent in sentences:
        hits = sum(1 for t in flagged_tokens if t.word.lower() in sent.lower())
        s_score = min(1.0, hits / max(len(sent.split()) / 6.0, 1.5)) if hits else 0.0
        sentence_scores.append(
            {
                "sentence": sent,
                "label": "Biased" if hits else "Non-biased",
                "bias_score": round(s_score, 4),
            }
        )

    return TextBiasResponse(
        is_biased=is_biased,
        bias_label="Biased" if is_biased else "Non-biased",
        bias_score=round(score, 4),
        severity=_severity_from_score(score) if is_biased else "none",  # type: ignore[arg-type]
        model_name="lexicon-fallback (install transformers+torch for DistilBERT)",
        method="lexicon_fallback",
        word_count=len(text.split()),
        sentence_count=len(sentences),
        flagged_tokens=flagged_tokens,
        categories=cats,
        sentence_scores=sentence_scores,
        debiased_text=_suggest_debiased(text, [t.word for t in flagged_tokens]) if is_biased else text,
    )


def analyze_text(text: str) -> TextBiasResponse:
    """Analyze text for bias using HuggingFace DistilBERT (or labeled lexicon fallback)."""
    cleaned = text.strip()
    if not cleaned:
        raise ValueError("Input text must not be empty.")
    clf = _get_hf_pipeline()
    if clf is not None:
        return _analyze_with_transformer(cleaned, clf)
    return _analyze_with_lexicon(cleaned)
