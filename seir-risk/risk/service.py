"""The one function the backend calls: `RiskService.predict_risk(request) -> RiskResponse`.

The backend (Member 2) owns HTTP, persistence and orchestration; this module is the
Python boundary of the risk model (implementation plan §9.4–9.5, §11.3).

What it adds around `RiskPredictor`:
  * input validation with actionable messages (no stack traces, no input echoed back);
  * an explicit status, so a failure can never look like a prediction:
        success                a RiskAssessment is attached
        validation_error       the request is malformed; fix and resend
        insufficient_evidence  the model declines: it was never trained on this input
        unavailable            the model could not be loaded or failed; never a made-up class
  * non-fatal warnings (values outside the training range, DEPRECATE treated as
    MODIFY, uncalibrated scores).

`RiskAssessment` (the shared contract) is left unchanged; status and warnings live in
this envelope.

Abstention policy (why `insufficient_evidence` exists): the v4 training data has no
missing values at all, so the model never learned what an unknown input means. XGBoost
sends an unknown value down a branch it never trained (found in the demo: an unknown
configuration count "raised the risk" more than a real count of 1). So ANY unknown
input -> abstain, never a guess. Unknown is still never turned into 0.
Lifting this needs a model retrained with deliberately masked inputs (open item).
"""

import json
import logging
import math
import time
import uuid
from collections.abc import Mapping
from enum import StrEnum
from pathlib import Path
from typing import Any

import pandas as pd
import seir_features
from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator

from app.schema import ChangeAction, RiskAssessment
from app.schema.common import COMPONENT_ID_PATTERN, REPO_ID_PATTERN
from risk.config import ACTION_FEATURE
from risk.predictor import RiskPredictor

log = logging.getLogger("seir_risk.service")

INPUT_RANGES_FILE = "input_ranges.json"
# Identifiers for the startup warm-up prediction (never returned to anyone).
WARM_UP_REPO, WARM_UP_COMPONENT = "seir/warm-up", "WarmUp"


class Status(StrEnum):
    SUCCESS = "success"
    VALIDATION_ERROR = "validation_error"
    INSUFFICIENT_EVIDENCE = "insufficient_evidence"
    UNAVAILABLE = "unavailable"


class Notice(BaseModel):
    """A warning or an error: a stable machine `code` plus a human `message`."""

    code: str
    message: str
    feature: str | None = None


class RiskRequest(BaseModel):
    """Give EITHER `evidence` (Evidence Service items for one component) OR ready `features`."""

    model_config = ConfigDict(extra="forbid")

    repo_id: str = Field(pattern=REPO_ID_PATTERN)
    component_id: str = Field(pattern=COMPONENT_ID_PATTERN)
    action: ChangeAction
    evidence: list[dict[str, Any]] | None = None
    features: dict[str, float | None] | None = None
    # If given, must equal the model's spec: protects against a caller built for another version.
    feature_spec_version: str | None = None

    @model_validator(mode="after")
    def _exactly_one_input(self) -> "RiskRequest":
        if (self.evidence is None) == (self.features is None):
            raise ValueError("give exactly one of 'evidence' or 'features'")
        return self


class RiskResponse(BaseModel):
    prediction_id: str
    status: Status
    assessment: RiskAssessment | None = None
    warnings: list[Notice] = Field(default_factory=list)
    errors: list[Notice] = Field(default_factory=list)
    model_version: str | None = None
    feature_spec_version: str | None = None
    duration_ms: float


class _Rejected(Exception):
    """Internal: stop processing and answer with this status."""

    def __init__(self, status: Status, *notices: Notice):
        super().__init__(status)
        self.status, self.notices = status, list(notices)


def compute_input_ranges(train_X: pd.DataFrame) -> dict[str, dict[str, float]]:
    """Per-feature min/max seen in TRAINING data (used for out-of-range warnings)."""
    return {c: {"min": float(train_X[c].min()), "max": float(train_X[c].max())} for c in train_X.columns}


class RiskService:
    """Load once at startup, then call `predict_risk` per request. Never raises."""

    def __init__(self, model_dir: Path | str):
        self.model_dir = Path(model_dir)
        self.predictor: RiskPredictor | None = None
        self.input_ranges: dict[str, dict[str, float]] = {}
        self.load_error: str | None = None
        try:
            self.predictor = RiskPredictor.load(self.model_dir)
        except Exception as exc:  # any load failure means "unavailable", never a guess
            # Details go to the server log only; the caller gets a safe message.
            log.error("risk model could not be loaded from %s: %s", self.model_dir, exc)
            self.load_error = "the risk model could not be loaded; see the service log"
            return
        ranges_file = self.model_dir / INPUT_RANGES_FILE
        if ranges_file.exists():
            self.input_ranges = json.loads(ranges_file.read_text(encoding="utf-8"))
        else:
            log.warning("%s missing: out-of-range warnings disabled", ranges_file)
        self._warm_up()

    def _warm_up(self) -> None:
        """One throw-away prediction at startup.

        The first SHAP call is slow (~7 s: the explainer sets itself up); afterwards a
        prediction takes ~0.1 s. Paying that here keeps the first real request fast.
        It doubles as a startup smoke test: a model that cannot predict is unavailable.
        """
        try:
            self.predictor.predict({f: 0.0 for f in self.predictor.features}, WARM_UP_REPO, WARM_UP_COMPONENT,
                                   ChangeAction.MODIFY)
        except Exception as exc:
            log.error("risk model failed its startup prediction: %s", exc)
            self.predictor, self.load_error = None, "the risk model failed its startup check; see the service log"

    @property
    def available(self) -> bool:
        return self.predictor is not None

    # --- public API -----------------------------------------------------------------------
    def predict_risk(self, request: RiskRequest | Mapping[str, Any]) -> RiskResponse:
        started = time.perf_counter()
        prediction_id = f"pred-{uuid.uuid4().hex[:12]}"
        warnings: list[Notice] = []
        assessment, status, errors = None, Status.SUCCESS, []
        try:
            if not self.available:
                raise _Rejected(Status.UNAVAILABLE, Notice(code="model_unavailable", message=self.load_error))
            req = self._parse(request)
            features = self._features(req)
            self._check_evidence(features)
            warnings += self._check_ranges(features)
            if req.action is ChangeAction.DEPRECATE:
                warnings.append(Notice(code="deprecate_as_modify", message=(
                    "DEPRECATE has no training examples; it was assessed as MODIFY (the class is kept)")))
            assessment = self.predictor.predict(features, req.repo_id, req.component_id, req.action)
            if not assessment.is_calibrated:
                warnings.append(Notice(code="uncalibrated_scores", message=(
                    "class_scores are model scores, not verified probabilities; show them as 'model score'")))
        except _Rejected as rejected:
            status, errors = rejected.status, rejected.notices
        except Exception as exc:  # unexpected: report unavailable, never fabricate a class
            log.exception("prediction %s failed", prediction_id)
            status = Status.UNAVAILABLE
            errors = [Notice(code="prediction_failed", message=f"prediction failed ({type(exc).__name__}); "
                                                               "see the service log")]
        duration_ms = (time.perf_counter() - started) * 1000
        # Safe metadata only: no feature values, no evidence.
        log.info("prediction %s status=%s model=%s %.1fms", prediction_id, status,
                 self._manifest("model_version"), duration_ms)
        return RiskResponse(
            prediction_id=prediction_id, status=status, assessment=assessment,
            warnings=warnings if status is Status.SUCCESS else [], errors=errors,
            model_version=self._manifest("model_version"),
            feature_spec_version=self._manifest("feature_spec_version"),
            duration_ms=round(duration_ms, 2),
        )

    # --- steps --------------------------------------------------------------------------
    def _manifest(self, key: str) -> str | None:
        return self.predictor.manifest.get(key) if self.predictor else None

    def _parse(self, request) -> RiskRequest:
        if isinstance(request, RiskRequest):
            return self._check_spec(request)
        try:
            return self._check_spec(RiskRequest.model_validate(request))
        except ValidationError as exc:
            # Location + reason only; pydantic's own text would echo the submitted input.
            notices = [Notice(code="invalid_request",
                              message=f"{'.'.join(map(str, e['loc'])) or 'request'}: {e['msg']}")
                       for e in exc.errors()]
            raise _Rejected(Status.VALIDATION_ERROR, *notices) from None

    def _check_spec(self, req: RiskRequest) -> RiskRequest:
        expected = self._manifest("feature_spec_version")
        if req.feature_spec_version is not None and req.feature_spec_version != expected:
            raise _Rejected(Status.VALIDATION_ERROR, Notice(
                code="feature_spec_mismatch",
                message=f"request uses {req.feature_spec_version}, model expects {expected}"))
        return req

    def _features(self, req: RiskRequest) -> dict[str, float]:
        if req.evidence is not None:
            try:
                return seir_features.evidence_to_features(req.evidence, action=req.action.value)
            except (seir_features.FeatureError, KeyError, TypeError, ValueError) as exc:
                raise _Rejected(Status.VALIDATION_ERROR, Notice(code="invalid_evidence", message=str(exc))) from None

        expected = set(self.predictor.features) - {ACTION_FEATURE}
        supplied = set(req.features) - {ACTION_FEATURE}
        problems = [Notice(code="unknown_feature", feature=f, message=f"'{f}' is not a model input")
                    for f in sorted(supplied - expected)]
        problems += [Notice(code="missing_feature", feature=f,
                            message=f"'{f}' not supplied; send null if it is unknown")
                     for f in sorted(expected - supplied)]
        for name in sorted(supplied & expected):
            value = req.features[name]
            if value is not None and (math.isinf(value) or value < 0):
                problems.append(Notice(code="invalid_value", feature=name,
                                       message=f"'{name}' must be a finite, non-negative number or null"))
        if problems:
            raise _Rejected(Status.VALIDATION_ERROR, *problems)
        is_delete = 1.0 if req.action is ChangeAction.DELETE else 0.0
        if ACTION_FEATURE in req.features and req.features[ACTION_FEATURE] != is_delete:
            raise _Rejected(Status.VALIDATION_ERROR, Notice(
                code="action_conflict", feature=ACTION_FEATURE,
                message=f"{ACTION_FEATURE}={req.features[ACTION_FEATURE]} contradicts action {req.action}"))
        # NaN and None both mean "unknown".
        return {**{k: (math.nan if v is None else float(v)) for k, v in req.features.items()},
                ACTION_FEATURE: is_delete}

    def _check_evidence(self, features: Mapping[str, float]) -> None:
        unknown = [f for f in self.predictor.features if f != ACTION_FEATURE and math.isnan(features[f])]
        if unknown:
            raise _Rejected(Status.INSUFFICIENT_EVIDENCE, *[
                Notice(code="evidence_missing", feature=f,
                       message=f"'{f}' is unknown; the model was never trained with unknown inputs, "
                               "so no risk class is given") for f in unknown])

    def _check_ranges(self, features: Mapping[str, float]) -> list[Notice]:
        out = []
        for name, bounds in self.input_ranges.items():
            value = features.get(name, math.nan)
            if not math.isnan(value) and not bounds["min"] <= value <= bounds["max"]:
                out.append(Notice(code="outside_training_range", feature=name, message=(
                    f"'{name}'={value:g} is outside the training range "
                    f"{bounds['min']:g}–{bounds['max']:g}; the prediction has little support")))
        return out
