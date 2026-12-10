# Integrating the SEIR risk model

**For:** Member 2 (backend), Member 1 (dashboard), Member 5 (explainer).
**Model:** `xgb-risk@0.2.0` · **Feature spec:** `features@1.0` · **Contract:** `RiskAssessment` (contracts 1.2.0)

The risk model is a **Python function**. The backend owns HTTP, persistence and orchestration;
if it exposes an endpoint (e.g. `POST /ai/predict-risk`), the endpoint body is the request
below and the reply is the response below, unchanged.

---

## 1. Call it

```python
from risk.service import RiskService

service = RiskService("seir-risk/models/xgb-risk@0.2.0")   # once, at startup (~9 s, includes warm-up)

response = service.predict_risk({
    "repo_id": "apache/shiro",
    "component_id": "org.apache.shiro.web.mgt.DefaultWebSecurityManager",
    "action": "DELETE",                       # MODIFY | DELETE | DEPRECATE
    "evidence": evidence_items_for_this_class # Evidence Service JSON, ONE class only
})
response.model_dump(mode="json")            # plain dict, ready to store or return
```

- `predict_risk` **never raises**. Every outcome is a `status` (section 3).
- Create the service **once** and reuse it. It is safe to call repeatedly from one thread.
  For parallel requests, use one `RiskService` per worker process.
- Send **either** `evidence` (preferred: the shared `seir_features` conversion is applied, the
  same one used to build the training data) **or** ready `features` (all 10 evidence columns;
  `null` = unknown). Not both.
- Optional `"feature_spec_version": "features@1.0"`: if sent and it differs from the model's,
  the request is rejected instead of silently mis-scored.

**Setup:** `pip install -r seir-risk/requirements.txt && pip install -e seir-risk`. The model folder
must contain `model.joblib`, `model_manifest.json` and `input_ranges.json`. Only load model files
the team produced: joblib files can run code.

## 2. Response

Real output (demo on `apache/shiro`, snapshot `bad00104d81b`):

```json
{
  "prediction_id": "pred-c417c9a3ab11",
  "status": "success",
  "assessment": {
    "repo_id": "apache/shiro",
    "component_id": "org.apache.shiro.web.mgt.DefaultWebSecurityManager",
    "action": "DELETE",
    "risk_class": "HIGH",
    "class_scores": {"LOW": 0.298, "MEDIUM": 0.318, "HIGH": 0.384},
    "is_calibrated": false,
    "top_features": [
      {"feature": "git_co_change_count", "value": 37, "contribution": 0.071},
      {"feature": "config_config_reference_count", "value": 1, "contribution": 0.069},
      {"feature": "git_unique_contributors", "value": 8, "contribution": -0.055},
      {"feature": "git_lines_added", "value": 983, "contribution": -0.051},
      {"feature": "git_days_since_last_change", "value": 104, "contribution": 0.039}
    ],
    "model_version": "xgb-risk@0.2.0",
    "feature_spec_version": "features@1.0"
  },
  "warnings": [{"code": "uncalibrated_scores", "message": "class_scores are model scores, not verified probabilities; show them as 'model score'", "feature": null}],
  "errors": [],
  "model_version": "xgb-risk@0.2.0",
  "feature_spec_version": "features@1.0",
  "duration_ms": 70.03
}
```

`assessment` is exactly the shared `RiskAssessment` contract: pass it to the explainer as is.
`prediction_id` is unique per call; everything inside `assessment` is deterministic.

## 3. Statuses — handle all four

| `status` | `assessment` | Meaning | What the backend should do |
|---|---|---|---|
| `success` | present | A prediction was made | Store and display it, with `warnings` |
| `validation_error` | `null` | The request is malformed (see `errors`) | Fix the caller; do not retry unchanged |
| `insufficient_evidence` | `null` | An input is **unknown**; the model was never trained on unknown inputs, so it declines | Show "Risk not assessed: evidence missing", list `errors[].feature` |
| `unavailable` | `null` | The model failed to load or to run | Show "Risk model unavailable"; alert; never substitute a default class |

There is **no fallback class**. A missing prediction is shown as missing, never as MEDIUM.

### Error codes (`errors[].code`)

| Code | Status | Cause |
|---|---|---|
| `invalid_request` | validation_error | Bad field, bad ID format, unknown action, extra field, both or neither of evidence/features |
| `feature_spec_mismatch` | validation_error | Caller sent a different `feature_spec_version` |
| `invalid_evidence` | validation_error | Evidence mixes classes, or has conflicting values |
| `unknown_feature` / `missing_feature` | validation_error | `features` keys do not match the model inputs |
| `invalid_value` | validation_error | Negative or infinite number |
| `action_conflict` | validation_error | `action_is_delete` contradicts `action` |
| `evidence_missing` | insufficient_evidence | One input is unknown (`null`, `NaN`, or evidence `UNAVAILABLE`/`UNKNOWN`) |
| `model_unavailable` / `prediction_failed` | unavailable | Model folder missing/corrupt/incompatible, or an internal failure (details in the server log) |

### Warning codes (`warnings[].code`, success only)

| Code | Meaning | Show it? |
|---|---|---|
| `uncalibrated_scores` | Scores are model scores, not probabilities | Yes, as the label of the scores |
| `outside_training_range` | An input is larger/smaller than anything seen in training; little support | Yes, next to the risk |
| `deprecate_as_modify` | DEPRECATE has no training data; assessed as MODIFY | Yes |

Error messages never contain stack traces, file paths or the submitted values.

## 4. Display rules (dashboard)

| Show | Do not show |
|---|---|
| "Model estimates **HIGH** risk from the supplied evidence." | "This change is definitely high risk." |
| "Model scores: LOW 0.30 · MEDIUM 0.32 · HIGH 0.38" | "38 % chance" or "38 % confidence" (`is_calibrated` is false) |
| "Risk not assessed: Git history unavailable." | "LOW" or "no risk" when nothing was predicted |
| "Review these findings before removal." | "Safe to delete." |

- Keep the predicted risk visually separate from the explainer's text. The explainer may
  phrase the reasons but **never changes `risk_class`**.
- When the top two scores are close (as above), the explainer flags the rating as borderline (Member 5).
- Show `model_version` somewhere visible (e.g. a footer) for traceability.

## 5. Reading `top_features` (explainer)

Unchanged team rule (2026-09-30): `contribution` is the SHAP value for the **predicted class**.
Positive = pushed the prediction towards `risk_class`; negative = pushed away. Values are in
score points and add up exactly. For HIGH: positive "raises the risk", negative "lowers the risk";
for LOW: positive "keeps the risk low", negative "points to higher risk"; for MEDIUM: positive
"supports a medium rating", negative "argues against a medium rating".

## 6. Performance

Measured with `python -m scripts.benchmark_latency` (200 sequential requests from validation,
Intel Core Ultra 7 155H laptop, Windows 11, Python 3.12.7):

| | Time |
|---|---|
| Startup (load + warm-up) | ~9 s, once |
| Prediction with reasons, p50 / p95 / max | 68 / 85 / 100 ms |

Suggested backend timeout: 2 s per call.

## 7. Versioning

A new model ships as a new folder (`models/<name>@<semver>/`). The service refuses to load a
model whose feature spec, class order or ML library versions do not match. A new feature spec
(e.g. when Member 4's structural features arrive) means a new dataset, a retrained model,
and an updated evidence request: all three move together.

## 8. Try it

```bash
cd seir-risk
python -m scripts.demo                       # repository -> evidence -> risk, plus failure cases
python -m pytest tests/test_service.py       # every status and edge case
```
