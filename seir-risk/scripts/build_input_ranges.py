"""Record each feature's training range next to a packaged model (for out-of-range warnings).

Run from seir-risk/:  python -m scripts.build_input_ranges [--model-dir models/xgb-risk@0.2.0]

Uses the TRAIN split only (the data the model actually learned from). Writes
<model-dir>/input_ranges.json; model.joblib and model_manifest.json are not changed.
"""

import argparse
import json
from pathlib import Path

from risk.config import MODELS_DIR
from risk.data import get_split, load_cases, load_manifest
from risk.predictor import MANIFEST_FILE
from risk.service import INPUT_RANGES_FILE, compute_input_ranges


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--model-dir", type=Path, default=None)
    args = parser.parse_args()
    model_dir = args.model_dir or sorted(MODELS_DIR.glob(f"*/{MANIFEST_FILE}"))[-1].parent

    model_manifest = json.loads((model_dir / MANIFEST_FILE).read_text(encoding="utf-8"))
    dataset_manifest = load_manifest()
    if model_manifest["dataset_version"] != dataset_manifest["dataset_version"]:
        raise SystemExit(f"model trained on {model_manifest['dataset_version']}, "
                         f"dataset is {dataset_manifest['dataset_version']}")
    train = get_split(load_cases(), dataset_manifest, "train", model_manifest["feature_columns"])
    ranges = compute_input_ranges(train.X)
    (model_dir / INPUT_RANGES_FILE).write_text(json.dumps(ranges, indent=2), encoding="utf-8")
    print(f"wrote {model_dir / INPUT_RANGES_FILE} ({len(ranges)} features, {len(train.y)} training rows)")


if __name__ == "__main__":
    main()
