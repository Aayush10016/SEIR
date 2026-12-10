# Evaluation report — SEIR risk model (development stage)

**Model:** `xgb-risk@0.2.0` · **Dataset:** `v4` · **Status:** all numbers are on the **validation**
split. The one-time final evaluation (test, commons-io holdout, sealed jsoup) has **not** been run;
it is held until the team agrees the model is final (e.g. after structural features arrive).

Raw outputs: `local/reports/v4/development/` (`VALIDATION.md`, `ABLATION.md`, `ERROR_ANALYSIS.md`,
`EXPERIMENTS.md`, JSON files, figures).

---

## 1. Research question

> Can a supervised model estimate change-related risk from structural and historical software
> metrics, and does it outperform transparent baselines under a leakage-resistant evaluation?

Structural metrics are not available yet, so this report answers it for **historical (Git) and
configuration evidence**.

## 2. Target

One row = one Java class changed in one commit, with the action (MODIFY / DELETE). Label
(`labels@1.0`, Member 5, fixed before training): **HIGH** if 4+ other production classes changed with
it or a later bug fix was traced back to it (SZZ, 180-day censoring); **MEDIUM** if 1–3 changed with
it; **LOW** otherwise. The label is a proxy for "the change spread or caused a defect" (§9).

## 3. Data

| Project | Kind | Cases | HIGH | Role |
|---|---|---|---|---|
| apache/commons-lang | library | 4,702 | 28 % | train/val/test |
| apache/commons-compress | library | 4,845 | 39 % | train/val/test |
| apache/commons-collections | library | 3,491 | 55 % | train/val/test |
| apache/commons-codec | library | 1,408 | 34 % | train/val/test |
| apache/commons-text | library | 822 | 27 % | train/val/test |
| apache/syncope | application | 5,000 (capped) | 78 % | train/val/test |
| apache/shiro | application | 1,837 | 51 % | train/val/test |
| apache/commons-io | library | 3,064 | 35 % | holdout (seen once in v1) |
| jhy/jsoup | library | 2,708 | 38 % | holdout, **sealed** |

| Split | Rows | LOW | MEDIUM | HIGH |
|---|---|---|---|---|
| train | 15,451 | 28 % | 22 % | 50 % |
| validation | 3,320 | 31 % | 23 % | 47 % |
| test | 3,334 | 33 % | 25 % | 42 % |
| holdout | 5,772 | — | — | — (not opened) |

Licences: Apache-2.0 (Apache projects), MIT (jsoup). Repositories pinned by commit; the dataset
rebuilds identically.

## 4. Leakage controls

- Every input describes the class **before** the change; post-change `label_*` columns raise an error if used as features.
- Time-ordered splits per project (train oldest → test newest), plus two whole projects held out.
- Test, holdout and sealed sets are locked in code; the final script refuses to run twice.
- All preprocessing, tuning, thresholds and calibration choices are fitted on train/validation only.
- Uncertainty by bootstrap over **commits** (rows from one commit are not independent).
- Known residual: a training label may use a bug fix that happens during the test period (label side only; features never do).

## 5. Results

### 5.1 Baselines vs models (validation, 95 % CI)

| Predictor | Macro-F1 | 95 % CI | Recall LOW | Recall MED | Recall HIGH | Log loss |
|---|---|---|---|---|---|---|
| Majority class | 0.212 | 0.197–0.225 | 0.00 | 0.00 | 1.00 | — |
| Stratified random | 0.320 | 0.303–0.335 | 0.26 | 0.20 | 0.50 | — |
| Hand-written rule | 0.289 | 0.268–0.310 | 0.12 | 0.20 | 0.59 | — |
| Logistic Regression | 0.418 | 0.393–0.441 | 0.58 | 0.15 | 0.56 | 1.068 |
| Random Forest | 0.418 | 0.393–0.440 | 0.54 | 0.17 | 0.56 | 1.051 |
| **XGBoost (selected)** | **0.428** | **0.402–0.452** | **0.58** | **0.18** | **0.55** | **1.047** |

XGBoost − rule: **+0.139** (+0.104 to +0.174). XGBoost − LogReg: +0.010 (−0.011 to +0.030), a tie.

### 5.2 Ablation: which evidence helps?

| Evidence | Macro-F1 (95 % CI) | Applications only |
|---|---|---|
| Action only (floor) | 0.175 (0.157–0.197) | 0.142 |
| Configuration only | 0.186 (0.167–0.208) | 0.162 |
| Git only | 0.424 (0.399–0.448) | 0.441 |
| Git + configuration | 0.428 (0.402–0.452) | 0.435 |

Paired: Git + config − Git = **+0.004 (−0.006 to +0.013)** overall, −0.006 (−0.028 to +0.015) in
the two applications. **Configuration evidence adds no measurable accuracy.** It is non-zero for
only 79 of 3,320 validation changes. Planned ablation steps with structural and runtime evidence
could not be run: those features do not exist in v4 (runtime is by design never a training column).

### 5.3 Later model candidates (adoption rule fixed before running)

| Model | Macro-F1 | Δ vs 0.2.0 (95 % CI) | Adopted |
|---|---|---|---|
| Ordinal XGBoost (LOW < MEDIUM < HIGH) | 0.437 | +0.009 (−0.005 to +0.022) | no |
| HistGradientBoosting | 0.422 | −0.006 (−0.023 to +0.013) | no |
| Soft vote (LogReg + RF + XGB) | 0.417 | −0.010 (−0.022 to +0.001) | no |
| XGBoost + ratio inputs | 0.416 | −0.012 (−0.025 to +0.002) | no |

Rule: gain ≥ 0.01 **and** paired CI above zero (validation has been reused many times). Nothing
qualifies. Ordinal XGBoost improves MEDIUM recall (0.18 → 0.23) and is the first candidate to retest
when new evidence arrives.

### 5.4 Calibration

Out-of-fold on validation (commit-grouped 5-fold): none 1.047 log loss / ECE 0.029; sigmoid
1.005 / 0.026; isotonic 1.016 / 0.011. Sigmoid is chosen but **not switched on**: it must first be
verified on the final sets. Scores ship as uncalibrated "model scores".

### 5.5 Latency

p50 68 ms, p95 85 ms, max 100 ms per prediction with SHAP reasons (200 sequential requests,
Intel Core Ultra 7 155H laptop, Windows 11, Python 3.12.7); startup ~9 s including warm-up.

## 6. Subgroups (validation)

| Group | n | Macro-F1 | Recall HIGH |
|---|---|---|---|
| Shiro (app) | 271 | 0.495 | 0.82 |
| commons-collections | 518 | 0.452 | 0.56 |
| commons-compress | 726 | 0.412 | 0.50 |
| Syncope (app) | 762 | 0.386 | 0.74 |
| commons-lang | 704 | 0.326 | **0.17** |
| commons-text | 128 | 0.322 | 0.40 |
| commons-codec | 211 | 0.297 | 0.44 |
| MODIFY | 3,264 | 0.426 | 0.54 |
| DELETE (low support) | 56 | 0.421 | 0.88 |
| Class named in config (low support) | 79 | 0.407 | 1.00 |

Not testable in v4: unknown configuration and classes without history (neither occurs in the data).

## 7. Error analysis (validation)

**Costly errors:** 409 HIGH changes shown as LOW (26 % of HIGH); 296 LOW changes shown as HIGH (29 % of LOW).

| HIGH shown as LOW — likely cause (rule-based) | n | Share |
|---|---|---|
| HIGH only via SZZ bug trace (label may be wrong) | 23 | 6 % |
| Wide change in a class with little co-change history | 34 | 8 % |
| Other | 352 | 86 % |

The "other" group has a clear profile (medians):

| | Past commits | Co-change partners | Contributors |
|---|---|---|---|
| HIGH caught | 14 | 11 | 3 |
| **HIGH missed as LOW** | **60** | **33** | **12** |
| True LOW | 33 | 20 | 7 |

**The model misses big changes to heavily maintained classes.** It learned, correctly on average,
that such classes mostly receive small self-contained edits; it cannot tell when one receives a large
one, because nothing about the change itself is an input. This explains commons-lang (hub classes
such as `StringUtils`, `Validate`) having the lowest HIGH recall. Of the false alarms, 68 % are classes
that usually change with many others but this time did not: the mirror image of the same limit.

Bucket rules were written before looking at the errors and were not adjusted afterwards; they are
hints, not a manual review.

## 8. Conclusions

1. **Git history carries real but modest signal.** The model clearly beats random guessing and a
   literature-based rule (+0.14 macro-F1), with every paired CI above zero.
2. **The algorithm is not the bottleneck.** Seven model designs land within ±0.012 of each other; a
   3× larger dataset (m3-v2 experiment) moved scores by at most ±0.02.
3. **Configuration evidence adds nothing measurable** in this corpus, because it is rare.
4. **The main blind spot is the change itself.** The biggest expected gains are (a) structural
   features from Member 4 and (b) describing the planned change (e.g. draft diff size, touched public
   API), a team decision.
5. The model is useful as a **triage hint**, not as a gate: about a quarter of risky changes would
   still be shown as LOW.

## 9. Threats to validity

- **Construct:** "changed in the same commit" ≠ "had to change"; SZZ is heuristic (~44 % precision in an
  AI-assisted 30-link review; a human review is pending with Member 5); the ≥ 4 threshold is a fixed definition.
- **Internal:** validation has been used for selection, ablation, error analysis and experiments, so
  validation scores are optimistic; this is why the final sets stay untouched and why the adoption
  rule demands a CI above zero.
- **External:** 9 mostly-Apache Java projects; two applications; Syncope capped at 5,000 cases.
- **Conclusion:** subgroups under 100 rows (DELETE, config-present) are unstable.

## 10. Remaining before the final run

- [ ] Structural features (Member 4) → dataset v5 → retrain (re-test ordinal XGBoost then).
- [ ] Human review of SZZ links (Member 5).
- [ ] Team agrees the model is final → `python -m scripts.final_evaluation` (once): test, holdout,
      sealed jsoup, calibration verification, final SHAP analysis.

## 11. Reproduce

`python -m scripts.check_dataset`, `scripts.train`, `scripts.ablation`, `scripts.error_analysis`,
`scripts.experiment_models`, `scripts.benchmark_latency` (run from `seir-risk/`). Fixed seed 42; the
dataset rebuilds identically from pinned commits.
