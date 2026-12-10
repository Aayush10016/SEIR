"""Latency of RiskService.predict_risk (prediction + SHAP reasons), after startup warm-up.

Run from seir-risk/:  python -m scripts.benchmark_latency [--requests 200]

Uses real validation rows (development data) as inputs, one request at a time,
single process: the way the backend calls it. Prints startup time and p50/p95/max.
"""

import argparse
import platform
import sys
import time

import numpy as np

from risk.config import MODELS_DIR
from risk.data import get_split, load_cases, load_manifest
from risk.service import RiskService, Status

DEFAULT_MODEL = "xgb-risk@0.2.0"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--requests", type=int, default=200)
    parser.add_argument("--model", default=DEFAULT_MODEL)
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")  # Windows consoles default to cp1252

    started = time.perf_counter()
    service = RiskService(MODELS_DIR / args.model)
    startup = time.perf_counter() - started
    if not service.available:
        raise SystemExit(service.load_error)

    val = get_split(load_cases(), load_manifest(), "validation", service.predictor.features)
    rows = val.frame.head(args.requests)
    timings = []
    for _, row in rows.iterrows():
        response = service.predict_risk({
            "repo_id": row["repo_id"], "component_id": row["target_component_id"], "action": row["action"],
            "features": {f: float(row[f]) for f in service.predictor.features}})
        assert response.status is Status.SUCCESS, response.errors
        timings.append(response.duration_ms)

    p50, p95 = np.percentile(timings, [50, 95])
    print(f"machine   {platform.processor()} · Python {platform.python_version()} · {platform.system()}")
    print(f"startup   {startup:.1f} s (load + warm-up)")
    print(f"requests  {len(timings)} sequential")
    print(f"latency   p50 {p50:.0f} ms · p95 {p95:.0f} ms · max {max(timings):.0f} ms")


if __name__ == "__main__":
    main()
