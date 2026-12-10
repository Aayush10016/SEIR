"""Error-analysis bucket rules and the experimental estimators, on small synthetic data (no dataset needed)."""

import numpy as np
import pandas as pd
import pytest

from risk.data import Split
from risk.error_analysis import analyse, false_alarm_bucket, missed_high_bucket
from risk.experiments import OrdinalXGB, SoftVote, add_ratios

LOW, MEDIUM, HIGH = 0, 1, 2


def frame(**columns) -> pd.DataFrame:
    defaults = {"repo_id": "a/b", "target_component_id": "x.Y", "action": "MODIFY",
                "git_historical_commit_count": 10.0, "git_co_change_count": 10.0,
                "git_recent_commit_count": 1.0, "git_days_since_last_change": 5.0,
                "git_unique_contributors": 2.0, "config_config_reference_count": 0.0,
                "label_spread": 5, "label_caused_bug_fix": False, "label": "HIGH"}
    n = max((len(v) for v in columns.values()), default=1)
    return pd.DataFrame({k: columns.get(k, [v] * n) for k, v in defaults.items()})


def test_missed_high_buckets_follow_the_written_order():
    f = frame(git_historical_commit_count=[0.0, 10.0, 10.0, 10.0],
              label_spread=[5, 1, 5, 5],
              label_caused_bug_fix=[True, True, False, False],
              git_co_change_count=[10.0, 10.0, 0.0, 30.0])
    assert list(missed_high_bucket(f)) == ["no_history", "bug_trace_only", "isolated_history_wide_change", "other"]


def test_false_alarm_buckets():
    f = frame(git_co_change_count=[20.0, 0.0, 0.0], action=["MODIFY", "DELETE", "MODIFY"])
    assert list(false_alarm_bucket(f)) == ["heavy_coupling_history", "delete_action", "other"]


def test_analyse_counts_costly_errors():
    f = frame(label_spread=[5, 5, 0, 0])
    y = np.array([HIGH, HIGH, LOW, LOW])
    pred = np.array([LOW, HIGH, HIGH, LOW])
    split = Split("validation", f, y, np.array(["c1", "c2", "c3", "c4"]), f)
    result = analyse(split, pred)
    assert result["costly_errors"]["high_predicted_low"] == {"n": 1, "rate_of_high": 0.5}
    assert result["costly_errors"]["low_predicted_high"] == {"n": 1, "rate_of_low": 0.5}
    assert sum(b["n"] for b in result["missed_high_buckets"]) == 1


def test_unknown_config_is_its_own_subgroup():
    f = frame(config_config_reference_count=[np.nan, 0.0, 3.0])
    split = Split("validation", f, np.array([HIGH] * 3), np.array(["a", "b", "c"]), f)
    groups = {r["group"] for r in analyse(split, np.array([HIGH] * 3))["subgroups"]
              if r["dimension"] == "configuration_evidence"}
    assert groups == {"unknown", "zero", "present"}


def test_ratios_treat_no_history_as_unknown():
    X = pd.DataFrame({"git_historical_commit_count": [0.0, 4.0], "git_co_change_count": [3.0, 2.0],
                      "git_unique_contributors": [1.0, 2.0], "git_total_churn": [10.0, 40.0]})
    out = add_ratios(X)
    assert np.isnan(out.loc[0, "ratio_co_change_per_commit"])
    assert out.loc[1, "ratio_churn_per_commit"] == pytest.approx(10.0)
    assert list(X.columns) == list(out.columns[:4])  # original inputs untouched


class _Fixed:
    def __init__(self, p):
        self.p = np.asarray(p, dtype=float)

    def predict_proba(self, X):
        return np.column_stack([1 - self.p, self.p])


def test_ordinal_scores_are_a_valid_distribution_even_when_models_disagree():
    # P(>MEDIUM) larger than P(>LOW) is impossible; it must be clipped, not produce a negative score.
    model = OrdinalXGB(above_low=_Fixed([0.3, 0.9]), above_medium=_Fixed([0.6, 0.2]))
    proba = model.predict_proba(pd.DataFrame({"x": [0, 1]}))
    assert (proba >= 0).all()
    assert proba.sum(axis=1) == pytest.approx([1.0, 1.0])
    assert proba[1] == pytest.approx([0.1, 0.7, 0.2])


def test_soft_vote_averages():
    class Member:
        def __init__(self, row):
            self.row = row

        def predict_proba(self, X):
            return np.array([self.row])

    vote = SoftVote((Member([1.0, 0.0, 0.0]), Member([0.0, 0.0, 1.0])))
    assert vote.predict_proba(None)[0] == pytest.approx([0.5, 0.0, 0.5])
