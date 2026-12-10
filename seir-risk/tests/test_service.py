"""The backend-facing function: every status, every edge case from the plan (§11.3), no fabricated answers.

Needs a model packaged for the current shared feature spec; skipped otherwise.
"""

import json
import math
import shutil
from datetime import datetime, timezone
from pathlib import Path

import pytest
import seir_features

from app.schema import Availability, EvidenceItem, Provenance, RiskAssessment, Source
from risk.config import CLASSES, MODELS_DIR
from risk.predictor import MANIFEST_FILE, MODEL_FILE
from risk.service import INPUT_RANGES_FILE, RiskService, Status

MODEL_DIRS = sorted(p.parent for p in MODELS_DIR.glob(f"*/{MANIFEST_FILE}")
                    if json.loads(p.read_text(encoding="utf-8")).get("feature_spec_version")
                    == seir_features.FEATURE_SPEC_VERSION)
pytestmark = pytest.mark.skipif(not MODEL_DIRS, reason="no model for the current feature spec; run scripts.train")

REGRESSION = json.loads((Path(__file__).parent / "fixtures" / "regression_cases.json").read_text(encoding="utf-8"))
REPO, COMPONENT = "apache/commons-lang", "org.apache.commons.lang3.Validate"
FEATURES = REGRESSION["cases"][0]["features"]


def request(**overrides) -> dict:
    return {"repo_id": REPO, "component_id": COMPONENT, "action": "MODIFY", "features": dict(FEATURES), **overrides}


def with_features(**changes) -> dict:
    return request(features={**FEATURES, **changes})


@pytest.fixture(scope="module")
def service() -> RiskService:
    return RiskService(MODEL_DIRS[-1])


def codes(notices) -> set[str]:
    return {n.code for n in notices}


# --- success path ----------------------------------------------------------------------------

def test_success_returns_a_valid_contract(service):
    response = service.predict_risk(request())
    assert response.status is Status.SUCCESS and not response.errors
    RiskAssessment.model_validate(response.assessment.model_dump())
    assert response.model_version == response.assessment.model_version
    assert response.feature_spec_version == seir_features.FEATURE_SPEC_VERSION
    assert math.isclose(sum(response.assessment.class_scores.values()), 1.0, abs_tol=1e-6)


def test_uncalibrated_scores_are_flagged(service):
    response = service.predict_risk(request())
    assert response.assessment.is_calibrated is False
    assert "uncalibrated_scores" in codes(response.warnings)


def test_same_request_gives_the_same_answer(service):
    first, second = service.predict_risk(request()), service.predict_risk(request())
    assert first.prediction_id != second.prediction_id
    assert first.assessment == second.assessment


def test_evidence_json_and_features_agree(service):
    def item(column, value):
        source, evidence_type = column.split("_", 1)
        return EvidenceItem(
            repo_id=REPO, snapshot="a" * 40, component_id=COMPONENT, source=Source(source.upper()),
            evidence_type=evidence_type, value=value, unit="count", availability=Availability.AVAILABLE,
            as_of=datetime(2026, 3, 21, tzinfo=timezone.utc), provenance=Provenance(note="test"),
            extraction_method="test@0.0.0").model_dump(mode="json")

    evidence = [item(k, v) for k, v in FEATURES.items()]
    from_evidence = service.predict_risk({**request(), "features": None, "evidence": evidence})
    from_features = service.predict_risk(request())
    assert from_evidence.status is Status.SUCCESS
    assert from_evidence.assessment.class_scores == pytest.approx(from_features.assessment.class_scores)


def test_deprecate_is_assessed_as_modify_with_a_warning(service):
    deprecate = service.predict_risk(request(action="DEPRECATE"))
    modify = service.predict_risk(request())
    assert "deprecate_as_modify" in codes(deprecate.warnings)
    assert deprecate.assessment.class_scores == modify.assessment.class_scores


# --- missing evidence: unknown is not zero ------------------------------------------------------

def test_missing_config_abstains_but_zero_config_predicts(service):
    """Unknown is not zero: 0 = searched and found nothing (predict); None = not known (abstain)."""
    unknown = service.predict_risk(with_features(config_config_reference_count=None))
    assert unknown.status is Status.INSUFFICIENT_EVIDENCE and unknown.assessment is None
    assert {n.feature for n in unknown.errors} == {"config_config_reference_count"}
    assert service.predict_risk(with_features(config_config_reference_count=0)).status is Status.SUCCESS


def test_missing_git_evidence_abstains(service):
    response = service.predict_risk(with_features(git_total_churn=None))
    assert response.status is Status.INSUFFICIENT_EVIDENCE
    assert response.assessment is None
    assert {n.feature for n in response.errors} == {"git_total_churn"}


def test_nan_means_unknown_too(service):
    assert service.predict_risk(with_features(git_total_churn=float("nan"))).status is Status.INSUFFICIENT_EVIDENCE


def test_all_evidence_missing_abstains(service):
    response = service.predict_risk(request(features={f: None for f in FEATURES}))
    assert response.status is Status.INSUFFICIENT_EVIDENCE and response.assessment is None


def test_empty_evidence_list_abstains(service):
    response = service.predict_risk({**request(), "features": None, "evidence": []})
    assert response.status is Status.INSUFFICIENT_EVIDENCE


# --- validation errors ---------------------------------------------------------------------------

@pytest.mark.parametrize("bad, code", [
    ({"action": "REMOVE"}, "invalid_request"),
    ({"repo_id": "not a repo"}, "invalid_request"),
    ({"component_id": "has spaces in it"}, "invalid_request"),
    ({"feature_spec_version": "features@9.9"}, "feature_spec_mismatch"),
    ({"surprise": 1}, "invalid_request"),
])
def test_malformed_requests_are_rejected(service, bad, code):
    response = service.predict_risk(request(**bad))
    assert response.status is Status.VALIDATION_ERROR and response.assessment is None
    assert code in codes(response.errors)


def test_both_or_neither_input_is_rejected(service):
    assert service.predict_risk({**request(), "evidence": []}).status is Status.VALIDATION_ERROR
    assert service.predict_risk({**request(), "features": None}).status is Status.VALIDATION_ERROR


@pytest.mark.parametrize("value", [-1, math.inf])
def test_impossible_values_are_rejected(service, value):
    response = service.predict_risk(with_features(git_co_change_count=value))
    assert response.status is Status.VALIDATION_ERROR
    assert codes(response.errors) == {"invalid_value"}


def test_unknown_and_missing_feature_names_are_listed(service):
    features = {k: v for k, v in FEATURES.items() if k != "git_lines_added"} | {"static_fan_in": 3}
    response = service.predict_risk(request(features=features))
    assert {(n.code, n.feature) for n in response.errors} == {
        ("missing_feature", "git_lines_added"), ("unknown_feature", "static_fan_in")}


def test_errors_do_not_echo_the_input(service):
    secret = "Secret.Internal.Name with spaces"
    response = service.predict_risk(request(component_id=secret))
    assert secret not in response.model_dump_json()


def test_evidence_for_two_components_is_rejected(service):
    item = {"component_id": "a.A", "evidence_type": "total_churn", "source": "GIT",
            "availability": "AVAILABLE", "value": 1}
    response = service.predict_risk({**request(), "features": None,
                                     "evidence": [item, {**item, "component_id": "b.B"}]})
    assert response.status is Status.VALIDATION_ERROR and "invalid_evidence" in codes(response.errors)


# --- out of distribution ----------------------------------------------------------------------------

def test_values_beyond_training_range_are_flagged(service):
    assert service.input_ranges, f"{INPUT_RANGES_FILE} missing; run scripts.build_input_ranges"
    response = service.predict_risk(with_features(git_total_churn=1e9))
    assert response.status is Status.SUCCESS
    flagged = [n for n in response.warnings if n.code == "outside_training_range"]
    assert [n.feature for n in flagged] == ["git_total_churn"]
    assert "outside_training_range" not in codes(service.predict_risk(request()).warnings)


# --- model unavailable: never a made-up class ---------------------------------------------------------

def _broken_copy(tmp_path: Path, breaker) -> Path:
    target = tmp_path / "model"
    shutil.copytree(MODEL_DIRS[-1], target, ignore=shutil.ignore_patterns("development.joblib"))
    breaker(target)
    return target


@pytest.mark.parametrize("breaker", [
    pytest.param(lambda d: shutil.rmtree(d), id="missing-folder"),
    pytest.param(lambda d: (d / MODEL_FILE).write_bytes(b"not a model"), id="corrupt-file"),
    pytest.param(lambda d: (d / MANIFEST_FILE).write_text(
        (d / MANIFEST_FILE).read_text(encoding="utf-8").replace(
            seir_features.FEATURE_SPEC_VERSION, "features@0.9"), encoding="utf-8"), id="spec-mismatch"),
])
def test_broken_model_reports_unavailable(tmp_path, breaker):
    service = RiskService(_broken_copy(tmp_path, breaker))
    response = service.predict_risk(request())
    assert response.status is Status.UNAVAILABLE and response.assessment is None
    assert codes(response.errors) == {"model_unavailable"}
    assert str(tmp_path) not in response.model_dump_json()  # no internal paths leak


# --- regression: pinned answers for the shipped model --------------------------------------------------

@pytest.mark.parametrize("case", REGRESSION["cases"], ids=lambda c: c["name"])
def test_regression_cases(service, case):
    response = service.predict_risk({k: case[k] for k in ("repo_id", "component_id", "action", "features")})
    assert response.status is Status.SUCCESS
    assert list(response.assessment.class_scores) == list(CLASSES)  # stable class order
    expected = case["expected"].get(response.model_version)
    if expected is None:
        pytest.skip(f"no pinned answer for {response.model_version}")
    assert response.assessment.risk_class == expected


def test_prediction_is_fast_after_startup(service):
    assert service.predict_risk(request()).duration_ms < 1_000
