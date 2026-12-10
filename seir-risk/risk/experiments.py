"""Candidate models tried after `xgb-risk@0.2.0` (development data only).

Every candidate takes the SAME 11 input columns (features@1.0), so any winner could
ship without changing the shared contract. Every candidate is tuned with the same
rule as risk/models.py: fit on train, best validation macro-F1 (ties: lower log loss).

  hgb          scikit-learn HistGradientBoosting: a second boosting implementation.
  ordinal_xgb  LOW < MEDIUM < HIGH is an ORDER. Two binary models answer
               "riskier than LOW?" and "riskier than MEDIUM?"; class scores are
               the differences (Frank & Hall 2001). Often helps a squeezed middle class.
  xgb_ratios   XGBoost plus ratios derived from the same inputs (e.g. co-change per
               commit). Ratios describe a class's change STYLE rather than its size,
               aimed at the "heavily maintained class" errors.
  soft_vote    mean of the logreg / rf / xgb scores from the 0.2.0 development run.
"""

from dataclasses import dataclass

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.utils.class_weight import compute_sample_weight
from xgboost import XGBClassifier

from risk.config import (
    HGB_GRID,
    HGB_MAX_ITER,
    ORDINAL_XGB_GRID,
    RANDOM_SEED,
    SELECTION_METRIC,
    XGB_EARLY_STOPPING_ROUNDS,
    XGB_FIXED,
)
from risk.data import Split
from risk.models import TunedModel, _expand_grid, _fit_xgb, evaluate_on

CANDIDATES = ("hgb", "ordinal_xgb", "xgb_ratios", "soft_vote")
RATIO_BASE = "git_historical_commit_count"
RATIO_NUMERATORS = {
    "ratio_co_change_per_commit": "git_co_change_count",
    "ratio_contributors_per_commit": "git_unique_contributors",
    "ratio_churn_per_commit": "git_total_churn",
}
# Default tuning grid for xgb_ratios: the configuration selected for 0.2.0 plus neighbours.
XGB_RATIOS_GRID = {"max_depth": [2, 3, 4], "learning_rate": [0.1], "min_child_weight": [5]}


def add_ratios(X: pd.DataFrame) -> pd.DataFrame:
    """Append ratio columns. A class without earlier commits gets NaN (unknown), not 0 or inf."""
    out = X.copy()
    base = X[RATIO_BASE].where(X[RATIO_BASE] > 0)
    for name, numerator in RATIO_NUMERATORS.items():
        out[name] = X[numerator] / base
    return out


# --- estimators (module-level classes so they can be pickled) ---------------------------

@dataclass
class RatioXGB:
    estimator: object

    def predict_proba(self, X: pd.DataFrame) -> np.ndarray:
        return self.estimator.predict_proba(add_ratios(X))


@dataclass
class OrdinalXGB:
    above_low: object     # P(class > LOW)
    above_medium: object  # P(class > MEDIUM)

    def predict_proba(self, X: pd.DataFrame) -> np.ndarray:
        p_above_low = self.above_low.predict_proba(X)[:, 1]
        # The two models are fitted separately; force P(>MEDIUM) <= P(>LOW) so no score is negative.
        p_above_medium = np.minimum(self.above_medium.predict_proba(X)[:, 1], p_above_low)
        return np.column_stack([1 - p_above_low, p_above_low - p_above_medium, p_above_medium])


@dataclass
class SoftVote:
    members: tuple

    def predict_proba(self, X: pd.DataFrame) -> np.ndarray:
        return np.mean([m.predict_proba(X) for m in self.members], axis=0)


# --- fitters ---------------------------------------------------------------------------------

def _fit_hgb(params: dict, train: Split, validation: Split):
    model = HistGradientBoostingClassifier(max_iter=HGB_MAX_ITER, class_weight="balanced",
                                           early_stopping=False, random_state=RANDOM_SEED, **params)
    return model.fit(train.X, train.y)


def _binary_xgb(params: dict, **overrides) -> XGBClassifier:
    return XGBClassifier(objective="binary:logistic", eval_metric="logloss", random_state=RANDOM_SEED,
                         n_jobs=-1, **{**XGB_FIXED, **params, **overrides})


def _fit_binary_xgb(params: dict, X_train, y_train, w_train, X_val, y_val, w_val):
    """Early-stop on validation for the tree count, then refit (same recipe as risk/models.py)."""
    probe = _binary_xgb(params, early_stopping_rounds=XGB_EARLY_STOPPING_ROUNDS)
    probe.fit(X_train, y_train, sample_weight=w_train, eval_set=[(X_val, y_val)],
              sample_weight_eval_set=[w_val], verbose=False)
    return _binary_xgb({**params, "n_estimators": probe.best_iteration + 1}).fit(
        X_train, y_train, sample_weight=w_train)


def _fit_ordinal_xgb(params: dict, train: Split, validation: Split) -> OrdinalXGB:
    # Weights balance the THREE original classes, so both binary models see the same balance.
    w_train = compute_sample_weight("balanced", train.y)
    w_val = compute_sample_weight("balanced", validation.y)
    models = [_fit_binary_xgb(params, train.X, (train.y > k).astype(int), w_train,
                              validation.X, (validation.y > k).astype(int), w_val) for k in (0, 1)]
    return OrdinalXGB(*models)


def _with_ratios(split: Split) -> Split:
    return Split(split.name, add_ratios(split.X), split.y, split.groups, split.frame)


def _fit_xgb_ratios(params: dict, train: Split, validation: Split) -> RatioXGB:
    return RatioXGB(_fit_xgb(params, _with_ratios(train), _with_ratios(validation)))


FITTERS = {"hgb": (_fit_hgb, HGB_GRID), "ordinal_xgb": (_fit_ordinal_xgb, ORDINAL_XGB_GRID),
           "xgb_ratios": (_fit_xgb_ratios, XGB_RATIOS_GRID)}


def tune_candidate(name: str, train: Split, validation: Split) -> TunedModel:
    fit, grid = FITTERS[name]
    trials, best = [], None
    for params in _expand_grid(grid):
        estimator = fit(params, train, validation)
        metrics = evaluate_on(estimator, validation)
        trials.append({"params": params, SELECTION_METRIC: metrics[SELECTION_METRIC], "log_loss": metrics["log_loss"]})
        key = (metrics[SELECTION_METRIC], -metrics["log_loss"])
        if best is None or key > best[0]:
            best = (key, params, estimator, metrics)
    _, params, estimator, metrics = best
    return TunedModel(family=name, params=params, estimator=estimator, validation=metrics, trials=trials)


def soft_vote(members: dict[str, TunedModel], validation: Split) -> TunedModel:
    """No tuning: an equal-weight average of already-tuned models."""
    estimator = SoftVote(tuple(m.estimator for m in members.values()))
    return TunedModel(family="soft_vote", params={"members": list(members)}, estimator=estimator,
                      validation=evaluate_on(estimator, validation))
