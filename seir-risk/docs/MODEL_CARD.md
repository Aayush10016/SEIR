# Model card — `xgb-risk@0.2.0`

**Owner:** Member 3 (AI/ML risk prediction) · **Dataset:** `v4` (Member 5), labels `labels@1.0`,
features `features@1.0` · **Status:** selected on validation; **final evaluation not yet run**
(test, commons-io holdout and the sealed jsoup project are untouched).

Full numbers: [EVALUATION.md](EVALUATION.md). How to call it: [INTEGRATION.md](INTEGRATION.md).

---

## 1. Intended use

**For:** pointing a developer at changes that deserve a closer look before they modify or delete a
Java class. It is a "look here first" hint shown next to the evidence, inside SEIR.

**Not for:** approving deletions automatically, certifying that a change is safe, gating merges,
ranking developers, or any language other than Java. **LOW never means "safe to delete".**

## 2. What it predicts

One prediction = one Java class + one proposed action (MODIFY / DELETE; DEPRECATE is treated as
MODIFY), using only evidence available **before** the change.

| Class | Label rule (`labels@1.0`, fixed before training) |
|---|---|
| LOW | No other production class changed with it, and no later bug fix was traced back to it |
| MEDIUM | 1–3 other classes changed with it |
| HIGH | 4+ other classes changed with it, **or** a later bug fix was traced back to it (SZZ) |

Output: `risk_class`, per-class `class_scores` (uncalibrated model scores), and the 5 strongest
reasons (SHAP for the predicted class).

## 3. Training data

| | |
|---|---|
| Source | Git history of 9 open-source Java projects at pinned commits: 7 Apache Commons libraries + jsoup (libraries), Apache Syncope + Shiro (applications). Licences: Apache-2.0, jsoup MIT |
| Rows | 27,877 real changes; train 15,451 · validation 3,320 · test 3,334 · holdout 5,772 |
| Classes (train) | LOW 28 % · MEDIUM 22 % · HIGH 50 % |
| Splits | Per project: oldest 70 % train, next 15 % validation, newest 15 % test (by commit time). commons-io and jsoup held out entirely as unseen projects |
| Inputs | 11 columns: the action, 9 Git-history measures, 1 runtime-configuration reference count. No missing values in training |

## 4. Model

XGBoost, 90 trees of depth 2 (learning rate 0.1, min child weight 5), balanced class weights.
Chosen by the rule fixed in advance: best validation macro-F1 among Logistic Regression,
Random Forest and XGBoost tuned with the same budget. The three are statistically tied
(paired CIs include zero); XGBoost won the pre-registered rule.

## 5. Performance (validation, 3,320 changes; 95 % CI over commits)

| Predictor | Macro-F1 | Recall LOW / MEDIUM / HIGH |
|---|---|---|
| Random guessing (stratified) | 0.320 | 0.26 / 0.20 / 0.50 |
| Hand-written rule (literature weights) | 0.289 | 0.12 / 0.20 / 0.59 |
| **xgb-risk@0.2.0** | **0.428 (0.402–0.452)** | **0.58 / 0.18 / 0.55** |

- Beats the rule by +0.139 (CI +0.104 to +0.174) and random by +0.108.
- **About 1 in 4 HIGH changes is shown as LOW** (409 of 1,547), and 29 % of LOW changes get a HIGH
  false alarm. MEDIUM is rarely recognised (recall 0.18).
- Varies by project: macro-F1 from 0.30 (commons-codec) to 0.50 (Shiro); HIGH recall only 0.17 on
  commons-lang.
- Final test/holdout/sealed numbers: **pending** (one-time run, after the team freezes the model).

## 6. Probability semantics

`is_calibrated = false`. Balanced class weights make the raw scores decision scores, not
probabilities. Sigmoid calibration was chosen on validation (log loss 1.047 → 1.005) but may only be
switched on after it is verified on the final sets (ECE ≤ 0.05 on both). Until then: show
**"model score"**, never "probability" or "confidence".

## 7. What drives it

Across v1 and v4 the same pattern holds:
- **More co-change partners → riskier** (coupling predicts propagation).
- **More past commits → safer.** Heavily maintained classes mostly receive small, self-contained
  changes. This is also the model's main blind spot: HIGH changes it misses have a median history of
  60 commits against 14 for the HIGH changes it catches.
- Longer untouched → riskier.
- Read `git_lines_added`, `git_lines_deleted` and `git_total_churn` as one "size" signal (collinear).

Importance is association, not cause.

## 8. Known limitations

1. **It cannot see the change itself.** A typo fix and an API redesign of the same class get the
   same prediction. This is the largest limit, and the reason the score plateaus near 0.43.
2. **Unknown inputs are refused.** Training had no missing values, so the service returns
   `insufficient_evidence` instead of guessing (a retrain with masked inputs would lift this).
3. **Configuration evidence adds no measurable accuracy** (+0.004, CI −0.006 to +0.013): only ~2 % of
   changes involve a class named in configuration.
4. **DELETE is rare** (56 validation cases) and **DEPRECATE has no training data**.
5. **Labels are proxies.** "Changed in the same commit" stands in for "had to change" (tangled
   commits); SZZ bug tracing is heuristic (~44 % precision in an AI-assisted 30-link review, affects ~2 %
   of labels); the ≥ 4 threshold is a fixed operational definition.
6. **Scope:** 9 mostly-Apache Java projects. Results may not transfer to other languages,
   closed-source teams, or very different codebases.
7. **No structural evidence yet** (Member 4's dependency features are pending): the project's main
   research comparison has not been run.

## 9. Operations

| | |
|---|---|
| Entry point | `risk.service.RiskService.predict_risk` (Python; backend wraps it) |
| Latency | p50 68 ms, p95 85 ms with reasons; startup ~9 s incl. warm-up (Core Ultra 7 155H laptop) |
| Artifact | `models/xgb-risk@0.2.0/` = `model.joblib` + `model_manifest.json` + `input_ranges.json` |
| Pinned | numpy 2.5, scikit-learn 1.7, xgboost 3.0 (load refuses other minor versions); Python 3.11+ |
| Safety | Refuses mismatched feature spec / class order / library versions; never returns a default class; load only team-built artifacts (joblib = pickle) |

## 10. Reproduce

```bash
cd seir-risk
python -m scripts.check_dataset        # v4 counts match
python -m scripts.train                # -> models/xgb-risk@0.2.0/
python -m scripts.build_input_ranges   # training ranges for out-of-range warnings
python -m scripts.ablation             # evidence-family ablation (validation)
python -m scripts.error_analysis       # subgroups + error buckets (validation)
python -m scripts.experiment_models    # later candidates vs 0.2.0 (validation)
python -m pytest
```
