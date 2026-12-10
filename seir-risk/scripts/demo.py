"""End-to-end demo: repository -> evidence -> features -> risk (implementation plan §22).

Run from seir-risk/:
    python -m scripts.demo                                   # apache/shiro, auto-picked class
    python -m scripts.demo --repo apache/commons-lang --component org.apache.commons.lang3.Validate

Works offline on a repository already cloned by seir-evidence (workspace/repos/), at the
snapshot that is checked out there; nothing is fetched or changed. The demo shows:
  1. the evidence collected for one class (Git + configuration, with availability);
  2. the exact request sent to the risk function and its answer;
  3. missing-data cases: an unknown input -> the model declines (never a guess);
  4. a validation error (an action the contract does not know).
A demo is not an evaluation: the demo projects were part of model development.
"""

import argparse
import json
import sys
import time

from app.config import load_settings
from app.git_cli import run_git
from app.pipeline import analyze_repository
from app.repo_fetcher import RepoCheckout, local_path_for
from risk.config import LOCAL_DIR, MODELS_DIR
from risk.service import RiskService, Status

DEFAULT_REPO = "apache/shiro"  # an application: some classes are named in runtime configuration
DEFAULT_MODEL = "xgb-risk@0.2.0"
SEALED = {"jhy/jsoup"}
DEMO_DIR = LOCAL_DIR / "demo"
WORDING = {  # how the explainer phrases a contribution for the predicted class (contract docstring)
    "HIGH": ("raises the risk", "lowers the risk"),
    "LOW": ("keeps the risk low", "points to higher risk"),
    "MEDIUM": ("supports a medium rating", "argues against a medium rating"),
}


def banner(text: str) -> None:
    print(f"\n{'=' * 78}\n{text}\n{'=' * 78}")


def pick_component(evidence: list[dict]) -> str:
    """A class that is named in configuration AND has history; else the most-changed class."""
    by_component: dict[str, dict] = {}
    for item in evidence:
        by_component.setdefault(item["component_id"], {})[item["evidence_type"]] = item.get("value")
    named = [c for c, v in by_component.items()
             if (v.get("config_reference_count") or 0) > 0 and (v.get("historical_commit_count") or 0) > 0]
    pool = named or list(by_component)
    return max(pool, key=lambda c: by_component[c].get("historical_commit_count") or 0)


def show(response) -> None:
    print(f"status: {response.status}")
    if response.assessment:
        a = response.assessment
        scores = ", ".join(f"{k} {v:.2f}" for k, v in a.class_scores.items())
        print(f"risk class: {a.risk_class}   (model scores: {scores})")
        up, down = WORDING[a.risk_class]
        for f in a.top_features:
            print(f"  - {f.feature} = {f.value}: {up if f.contribution > 0 else down} ({f.contribution:+.3f})")
    for notice in response.errors:
        print(f"  error   [{notice.code}] {notice.message}")
    for notice in response.warnings:
        print(f"  warning [{notice.code}] {notice.message}")
    print(f"model {response.model_version} · features {response.feature_spec_version} · {response.duration_ms} ms")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--repo", default=DEFAULT_REPO)
    parser.add_argument("--component", default=None)
    parser.add_argument("--action", default="DELETE")
    parser.add_argument("--model", default=DEFAULT_MODEL)
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    if args.repo in SEALED:
        raise SystemExit(f"{args.repo} is sealed for the one-time final evaluation; pick another project")

    settings = load_settings()
    path = local_path_for(args.repo, settings)
    if not (path / ".git").exists():
        raise SystemExit(f"{args.repo} is not cloned at {path}; run seir-evidence's run_analysis first")
    checkout = RepoCheckout(args.repo, path, run_git(path, "rev-parse", "HEAD").strip())

    banner(f"1. Evidence for {args.repo} @ {checkout.snapshot[:12]}")
    started = time.perf_counter()
    result = analyze_repository(checkout, settings)
    evidence = [e.model_dump(mode="json") for e in result.evidence]
    print(f"{result.stats['components']} classes, {result.stats['java_commits']} commits, "
          f"{len(evidence)} evidence items in {time.perf_counter() - started:.1f}s")
    component = args.component or pick_component(evidence)
    mine = [e for e in evidence if e["component_id"] == component]
    if not mine:
        raise SystemExit(f"no evidence for {component}")
    print(f"\nselected class: {component}   proposed action: {args.action}\n")
    for e in sorted(mine, key=lambda e: (e["source"], e["evidence_type"])):
        print(f"  {e['source']:<7}{e['evidence_type']:<28}{e['value']!s:>10}  {e['availability']}")

    service = RiskService(MODELS_DIR / args.model)
    base = {"repo_id": args.repo, "component_id": component, "action": args.action}

    banner("2. Request -> risk function -> answer")
    request = {**base, "evidence": mine}
    print(f"request: repo_id, component_id, action={args.action}, evidence=[{len(mine)} items]")
    main_response = service.predict_risk(request)
    show(main_response)

    banner("3a. Missing data: configuration evidence not collected -> model declines")
    show(service.predict_risk({**base, "evidence": [e for e in mine if e["source"] != "CONFIG"]}))

    banner("3b. Missing data: Git history unavailable -> model declines")
    show(service.predict_risk({**base, "evidence": [e for e in mine if e["source"] != "GIT"]}))

    banner("4. Validation error: action the contract does not know")
    show(service.predict_risk({**base, "action": "REMOVE", "evidence": mine}))

    DEMO_DIR.mkdir(parents=True, exist_ok=True)
    out = DEMO_DIR / f"{args.repo.replace('/', '__')}.json"
    out.write_text(json.dumps({"request": request, "response": main_response.model_dump(mode="json")},
                              indent=2), encoding="utf-8")
    banner("Reminder")
    print("The model estimates risk from history; it is a 'look here first' hint, not a guarantee.\n"
          "LOW never means 'safe to delete'. Review the evidence before changing the class.\n"
          f"Full request/response saved to {out}")
    assert main_response.status in (Status.SUCCESS, Status.INSUFFICIENT_EVIDENCE)


if __name__ == "__main__":
    main()
