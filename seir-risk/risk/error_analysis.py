"""Error analysis and subgroup checks (implementation plan §8.5–8.6), on development data only.

Two questions the average score cannot answer:
  1. WHERE does the model work? Scores per project, per action, and per evidence
     situation (configuration known / unknown, class with / without history).
  2. WHY does it fail? The costliest mistakes are HIGH-risk changes shown as LOW.
     Each one is sorted into a likely cause by fixed, written rules (below).

The cause buckets are heuristics over columns the model never sees
(`label_spread`, `label_caused_bug_fix`). They suggest where to look; they are
not a manual review. Reading `label_*` columns here is allowed: this module
scores predictions that were already made, it never feeds them to a model.
"""

from collections.abc import Callable

import numpy as np
import pandas as pd

from risk.config import CLASSES, ERROR_EXAMPLES_PER_BUCKET, HIGH_SPREAD_THRESHOLD, LOW_SUPPORT_ROWS
from risk.data import Split
from risk.evaluate import classification_metrics

LOW, MEDIUM, HIGH = range(len(CLASSES))

# Ordered: the first matching rule names the bucket.
MISSED_HIGH_BUCKETS = (
    ("no_history", "The class had no earlier commits: the model had almost no evidence"),
    ("bug_trace_only", "HIGH only because a later bug fix was traced back (SZZ); the label "
                       "itself may be wrong (review: ~44 % precision)"),
    ("isolated_history_wide_change", "Changed with 4+ classes, but its history shows little "
                                     "co-change: the change itself was unusual (content not visible)"),
    ("other", "None of the above: a genuine model limitation"),
)
FALSE_ALARM_BUCKETS = (
    ("heavy_coupling_history", "Usually changes with many classes, but this change was self-contained"),
    ("delete_action", "Deletion, which the model treats as risky, but nothing else had to change"),
    ("other", "None of the above"),
)
# Columns shown for example rows: identifiers, the main evidence, and the label facts.
EXAMPLE_COLUMNS = ("repo_id", "target_component_id", "action", "git_historical_commit_count",
                   "git_co_change_count", "git_recent_commit_count", "label_spread",
                   "label_caused_bug_fix", "label")
PROFILE_FEATURES = ("git_historical_commit_count", "git_co_change_count", "git_recent_commit_count",
                    "git_days_since_last_change", "git_unique_contributors")


def _no_history(frame: pd.DataFrame) -> pd.Series:
    return frame["git_historical_commit_count"].fillna(0) == 0


def missed_high_bucket(frame: pd.DataFrame) -> pd.Series:
    """Bucket name for each row (meant for rows with true HIGH, predicted LOW)."""
    rules = [
        _no_history(frame),
        (frame["label_spread"] < HIGH_SPREAD_THRESHOLD) & frame["label_caused_bug_fix"],
        frame["git_co_change_count"].fillna(0) < HIGH_SPREAD_THRESHOLD,
    ]
    names = [name for name, _ in MISSED_HIGH_BUCKETS]
    return pd.Series(np.select(rules, names[:-1], default=names[-1]), index=frame.index)


def false_alarm_bucket(frame: pd.DataFrame) -> pd.Series:
    """Bucket name for each row (meant for rows with true LOW, predicted HIGH)."""
    rules = [
        frame["git_co_change_count"].fillna(0) >= HIGH_SPREAD_THRESHOLD,
        frame["action"] == "DELETE",
    ]
    names = [name for name, _ in FALSE_ALARM_BUCKETS]
    return pd.Series(np.select(rules, names[:-1], default=names[-1]), index=frame.index)


def _config_state(frame: pd.DataFrame) -> pd.Series:
    """Unknown (NaN) is a different situation from 'searched, found nothing' (0)."""
    values = frame["config_config_reference_count"]
    return pd.Series(np.select([values.isna(), values == 0], ["unknown", "zero"], default="present"),
                     index=frame.index)


def subgroups(frame: pd.DataFrame) -> dict[str, dict[str, np.ndarray]]:
    """Dimension -> {group name -> row mask}."""
    def by(values: pd.Series) -> dict[str, np.ndarray]:
        return {str(v): (values == v).to_numpy() for v in sorted(values.unique())}

    history = pd.Series(np.where(_no_history(frame), "none", "some"), index=frame.index)
    return {
        "project": by(frame["repo_id"]),
        "action": by(frame["action"]),
        "configuration_evidence": by(_config_state(frame)),
        "git_history": by(history),
    }


def subgroup_table(split: Split, pred: np.ndarray) -> list[dict]:
    rows = []
    for dimension, groups in subgroups(split.frame).items():
        for group, mask in groups.items():
            m = classification_metrics(split.y[mask], pred[mask])
            rows.append({
                "dimension": dimension, "group": group, "n": int(mask.sum()),
                "low_support": bool(mask.sum() < LOW_SUPPORT_ROWS),
                "share_high": float((split.y[mask] == HIGH).mean()),
                "macro_f1": m["macro_f1"],
                "recall": {c: m["per_class"][c]["recall"] for c in CLASSES},
            })
    return rows


def _bucket_summary(rows: pd.DataFrame, bucket_fn: Callable, buckets: tuple, total: int) -> list[dict]:
    names = bucket_fn(rows) if len(rows) else pd.Series(dtype=str)
    summary = []
    for name, meaning in buckets:
        picked = rows[names == name]
        summary.append({
            "bucket": name, "meaning": meaning, "n": int(len(picked)),
            "share_of_errors": float(len(picked) / len(rows)) if len(rows) else 0.0,
            "share_of_class": float(len(picked) / total) if total else 0.0,
            # Fixed, reproducible choice of examples: the first rows in time order.
            "examples": picked.loc[:, list(EXAMPLE_COLUMNS)].head(ERROR_EXAMPLES_PER_BUCKET).to_dict("records"),
        })
    return summary


def _profile(frame: pd.DataFrame, masks: dict[str, np.ndarray]) -> dict[str, dict[str, float]]:
    """Median of the main evidence per group, to compare caught and missed HIGH cases."""
    return {name: {f: float(frame.loc[mask, f].median()) for f in PROFILE_FEATURES}
            for name, mask in masks.items()}


def analyse(split: Split, pred: np.ndarray) -> dict:
    """Everything the error-analysis report needs, for one split and one set of predictions."""
    frame, y = split.frame, split.y
    missed_high = (y == HIGH) & (pred == LOW)
    false_alarm = (y == LOW) & (pred == HIGH)
    caught_high = (y == HIGH) & (pred == HIGH)
    return {
        "n": int(len(y)),
        "overall": classification_metrics(y, pred),
        "subgroups": subgroup_table(split, pred),
        "costly_errors": {
            "high_predicted_low": {"n": int(missed_high.sum()), "rate_of_high": float(missed_high.sum() / max((y == HIGH).sum(), 1))},
            "low_predicted_high": {"n": int(false_alarm.sum()), "rate_of_low": float(false_alarm.sum() / max((y == LOW).sum(), 1))},
        },
        "missed_high_buckets": _bucket_summary(frame[missed_high], missed_high_bucket,
                                               MISSED_HIGH_BUCKETS, int((y == HIGH).sum())),
        "false_alarm_buckets": _bucket_summary(frame[false_alarm], false_alarm_bucket,
                                               FALSE_ALARM_BUCKETS, int((y == LOW).sum())),
        "high_recall_by_cause": _high_recall_by_cause(frame, y, pred),
        "evidence_profile": _profile(frame, {"high_caught": caught_high, "high_missed_as_low": missed_high,
                                             "true_low": y == LOW}),
    }


def _high_recall_by_cause(frame: pd.DataFrame, y: np.ndarray, pred: np.ndarray) -> dict[str, dict]:
    """HIGH has two causes; does the model catch both equally?"""
    wide = (frame["label_spread"] >= HIGH_SPREAD_THRESHOLD).to_numpy()
    bug = frame["label_caused_bug_fix"].to_numpy(dtype=bool)
    causes = {"wide_change_only": wide & ~bug, "bug_trace_only": bug & ~wide, "both": wide & bug}
    out = {}
    for name, mask in causes.items():
        rows = mask & (y == HIGH)
        out[name] = {"n": int(rows.sum()),
                     "recall": float((pred[rows] == HIGH).mean()) if rows.any() else None}
    return out
