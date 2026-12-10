"""Try new model candidates against the shipped `xgb-risk@0.2.0` (validation only).

Run from seir-risk/:  python -m scripts.experiment_models

The shipped model is never modified. Candidates are judged by the adoption rule
fixed in config (EXPERIMENT_MIN_GAIN + paired CI above zero) BEFORE this ran.
Writes local/reports/<version>/development/EXPERIMENTS.md and experiments.json.
"""

import sys

import joblib
import numpy as np

from risk.config import CLASSES, DEV_REPORTS_DIR, EXPERIMENT_MIN_GAIN, MODELS_DIR, SELECTION_METRIC
from risk.data import get_split, load_cases, load_manifest
from risk.evaluate import bootstrap_ci, classification_metrics, paired_bootstrap, probability_metrics
from risk.experiments import CANDIDATES, soft_vote, tune_candidate
from risk.models import MODEL_FAMILIES
from risk.predictor import RiskPredictor
from risk.reporting import write_json

SHIPPED = "xgb-risk@0.2.0"
WATCHED_PROJECT = "apache/commons-lang"  # weakest HIGH recall in the error analysis
HIGH = CLASSES.index("HIGH")


def adopt(paired: dict) -> bool:
    return paired["difference"] >= EXPERIMENT_MIN_GAIN and paired["ci_low"] > 0


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    shipped = RiskPredictor.load(MODELS_DIR / SHIPPED)
    manifest, df = load_manifest(), load_cases()
    train = get_split(df, manifest, "train", shipped.features)
    val = get_split(df, manifest, "validation", shipped.features)
    dev_run = joblib.load(MODELS_DIR / SHIPPED / "development.joblib")

    models = {}
    for name in CANDIDATES:
        if name == "soft_vote":
            models[name] = soft_vote({f: dev_run.models[f] for f in MODEL_FAMILIES}, val)
        else:
            print(f"tuning {name} ...", flush=True)
            models[name] = tune_candidate(name, train, val)

    base_proba = shipped.estimator.predict_proba(val.X)
    base_pred = base_proba.argmax(axis=1)
    watched = (val.frame["repo_id"] == WATCHED_PROJECT).to_numpy() & (val.y == HIGH)
    rows = {SHIPPED: {"macro_f1": classification_metrics(val.y, base_pred)["macro_f1"],
                      "ci": bootstrap_ci(val.y, base_pred, val.groups),
                      "recall": classification_metrics(val.y, base_pred)["per_class"],
                      "watched_high_recall": float((base_pred[watched] == HIGH).mean()),
                      "log_loss": probability_metrics(val.y, base_proba)["log_loss"],
                      "params": shipped.manifest["params"]}}
    for name, model in models.items():
        pred = model.predict(val.X)
        paired = paired_bootstrap(val.y, pred, base_pred, val.groups)
        rows[name] = {"macro_f1": model.validation[SELECTION_METRIC], "ci": bootstrap_ci(val.y, pred, val.groups),
                      "recall": model.validation["per_class"], "log_loss": model.validation["log_loss"],
                      "watched_high_recall": float((pred[watched] == HIGH).mean()),
                      "params": model.params, "vs_shipped": paired, "adopt": adopt(paired)}

    write_json(DEV_REPORTS_DIR / "experiments.json", rows)
    lines = [f"# Model experiments after `{SHIPPED}` (validation only)", "",
             f"Adoption rule (fixed before running): gain ≥ {EXPERIMENT_MIN_GAIN} macro-F1 **and** "
             "paired 95 % CI above 0.", "",
             f"| Model | Macro-F1 (95% CI) | Recall LOW / MED / HIGH | HIGH recall {WATCHED_PROJECT} "
             f"| Log loss | Δ vs {SHIPPED} (95% CI) | Adopt? |",
             "|---|---|---|---|---|---|---|"]
    for name, r in rows.items():
        rec = " / ".join(f"{r['recall'][c]['recall']:.2f}" for c in CLASSES)
        vs = r.get("vs_shipped")
        delta = f"{vs['difference']:+.3f} ({vs['ci_low']:+.3f} to {vs['ci_high']:+.3f})" if vs else "—"
        decision = ("**yes**" if r["adopt"] else "no") if vs else "shipped"
        lines.append(f"| {name} | {r['macro_f1']:.3f} ({r['ci']['ci_low']:.3f}–{r['ci']['ci_high']:.3f}) "
                     f"| {rec} | {r['watched_high_recall']:.2f} | {r['log_loss']:.3f} | {delta} | {decision} |")
    lines += ["", "Selected settings:", ""] + [f"- `{n}`: {r['params']}" for n, r in rows.items()]
    text = "\n".join(lines) + "\n"
    (DEV_REPORTS_DIR / "EXPERIMENTS.md").write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
