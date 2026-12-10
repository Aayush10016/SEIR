"""Error analysis of the packaged model on the VALIDATION split (development data only).

Run from seir-risk/:  python -m scripts.error_analysis [--model-dir models/xgb-risk@0.2.0]

Writes local/reports/<version>/development/ERROR_ANALYSIS.md and error_analysis.json.
Test, holdout and the sealed project are never touched here.
"""

import argparse
import sys
from pathlib import Path

import numpy as np

from risk.config import CLASSES, DEV_REPORTS_DIR, MODELS_DIR
from risk.data import get_split, load_cases, load_manifest
from risk.error_analysis import analyse
from risk.predictor import MANIFEST_FILE, RiskPredictor
from risk.reporting import fmt, write_json


def latest_model_dir() -> Path:
    manifests = sorted(MODELS_DIR.glob(f"*/{MANIFEST_FILE}"))
    if not manifests:
        raise SystemExit("no packaged model; run `python -m scripts.train` first")
    return manifests[-1].parent


def predict_classes(predictor: RiskPredictor, X) -> np.ndarray:
    """Same decision rule as RiskPredictor.predict: argmax of the uncalibrated scores."""
    return predictor.estimator.predict_proba(X[predictor.features]).argmax(axis=1)


def to_markdown(result: dict, model_version: str) -> str:
    out = [f"# Error analysis (validation) — `{model_version}`", "",
           f"{result['n']} validation cases. Overall macro-F1 {result['overall']['macro_f1']:.3f}. "
           "Buckets are rule-based hints, not a manual review.", ""]

    out += ["## 1. Where the model works (subgroups)", "",
            "| Dimension | Group | n | Share HIGH | Macro-F1 | Recall LOW | Recall MED | Recall HIGH |",
            "|---|---|---|---|---|---|---|---|"]
    for r in result["subgroups"]:
        flag = " ⚠" if r["low_support"] else ""
        rec = [fmt(r["recall"][c], 2) for c in CLASSES]
        out.append(f"| {r['dimension']} | {r['group']}{flag} | {r['n']} | {r['share_high']:.0%} "
                   f"| {r['macro_f1']:.3f} | " + " | ".join(rec) + " |")
    out += ["", "⚠ = fewer rows than the low-support limit; treat the score as unstable.", ""]

    ce = result["costly_errors"]
    out += ["## 2. The costly mistakes", "",
            f"- **HIGH shown as LOW:** {ce['high_predicted_low']['n']} cases "
            f"({ce['high_predicted_low']['rate_of_high']:.0%} of all HIGH).",
            f"- **LOW shown as HIGH (false alarm):** {ce['low_predicted_high']['n']} cases "
            f"({ce['low_predicted_high']['rate_of_low']:.0%} of all LOW).", "",
            "### HIGH recall by why the case is HIGH", "", "| Cause | n | Recall HIGH |", "|---|---|---|"]
    for cause, r in result["high_recall_by_cause"].items():
        out.append(f"| {cause} | {r['n']} | {fmt(r['recall'], 2)} |")

    for title, key in (("HIGH shown as LOW — likely causes", "missed_high_buckets"),
                       ("LOW shown as HIGH — likely causes", "false_alarm_buckets")):
        out += ["", f"### {title}", "", "| Bucket | n | Share of these errors | Meaning |", "|---|---|---|---|"]
        for b in result[key]:
            out.append(f"| {b['bucket']} | {b['n']} | {b['share_of_errors']:.0%} | {b['meaning']} |")
        out += ["", "Examples (first in time order):", ""]
        for b in result[key]:
            for e in b["examples"]:
                out.append(f"- `{b['bucket']}` · {e['repo_id']} `{e['target_component_id'].rsplit('.', 1)[-1]}` "
                           f"{e['action']}: history {e['git_historical_commit_count']:.0f} commits, "
                           f"co-change {e['git_co_change_count']:.0f}; actually changed with "
                           f"{e['label_spread']} classes, bug traced = {e['label_caused_bug_fix']}")

    out += ["", "## 3. Evidence profile (medians)", "",
            "| Group | " + " | ".join(next(iter(result["evidence_profile"].values()))) + " |",
            "|---|" + "---|" * len(next(iter(result["evidence_profile"].values())))]
    for group, prof in result["evidence_profile"].items():
        out.append(f"| {group} | " + " | ".join(f"{v:.0f}" for v in prof.values()) + " |")
    return "\n".join(out) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--model-dir", type=Path, default=None)
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")

    predictor = RiskPredictor.load(args.model_dir or latest_model_dir())
    manifest = load_manifest()
    validation = get_split(load_cases(), manifest, "validation", predictor.features)
    result = analyse(validation, predict_classes(predictor, validation.X))

    write_json(DEV_REPORTS_DIR / "error_analysis.json", result)
    markdown = to_markdown(result, predictor.manifest["model_version"])
    (DEV_REPORTS_DIR / "ERROR_ANALYSIS.md").write_text(markdown, encoding="utf-8")
    print(markdown)


if __name__ == "__main__":
    main()
