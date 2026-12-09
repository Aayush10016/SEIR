"""Error handling, partial-analysis reporting and the recursion-limit guard."""

import json
import sys
import threading
from pathlib import Path

import pytest

from seir_analysis import analyze_repository, analyze_sources
from seir_analysis.cli import main

from .conftest import SAMPLE_REPO

PARTIAL_KEYS = ("partial_analysis", "files_with_syntax_errors", "analysis_failures",
                "analysis_failure_count", "duplicate_components")


def _deep_calls(n: int) -> str:
    return "f(" * n + "1" + ")" * n


def test_unreadable_file_is_reported_and_does_not_abort(tmp_path, monkeypatch):
    (tmp_path / "A.java").write_text("class A { B b; }")
    (tmp_path / "B.java").write_text("class B {}")
    (tmp_path / "C.java").write_text("class C { A a; }")
    original = Path.read_bytes

    def read_bytes(self):
        if self.name == "B.java":
            raise PermissionError(13, "Permission denied", str(self))
        return original(self)

    monkeypatch.setattr(Path, "read_bytes", read_bytes)
    analysis = analyze_repository(tmp_path)
    assert sorted(analysis.graph.g) == ["A", "C"]
    assert analysis.analysis_failures == [{"file": "B.java", "reason": "unreadable: Permission denied"}]
    assert analysis.files_with_syntax_errors == []
    data = analysis.impact("A").to_dict()
    assert data["direct_dependents"] == ["C"]
    assert data["partial_analysis"] is True and data["analysis_failure_count"] == 1
    assert data["analysis_failures"] == analysis.analysis_failures


def test_long_binary_chains_are_analysed_completely():
    concat = " + ".join(f'"s{i}"' for i in range(120_000))
    analysis = analyze_sources({"d/Dep.java": "package d; class Dep { static String X; }",
                                "d/Big.java": f"package d; class Big {{ String s = {concat} + Dep.X; }}"})
    assert analysis.analysis_failures == [] and analysis.files_with_syntax_errors == []
    # the operand after 120k others is still seen
    assert any(r.source == "d.Big" and r.kind == "static_reference" for r in analysis.extraction.relationships)


def test_too_deep_nesting_is_an_analysis_failure_not_a_syntax_error():
    analysis = analyze_sources({"d/Dep.java": "package d; class Dep {}",
                                "d/Big.java": f"package d; class Big {{ Dep dep; Object o = {_deep_calls(20_000)}; }}"})
    assert analysis.files_with_syntax_errors == []
    assert [f["file"] for f in analysis.analysis_failures] == ["d/Big.java"]
    assert "partial" in analysis.analysis_failures[0]["reason"]
    assert ("d.Big", "d.Dep") in {(r.source, r.target) for r in analysis.extraction.relationships}  # partial facts kept
    assert analysis.partial_analysis is True


def test_recursion_limit_is_restored_after_concurrent_analyses():
    before = sys.getrecursionlimit()
    sources = {"d/Big.java": f"package d; class Big {{ Object o = {_deep_calls(3_000)}; }}"}
    results, errors = [], []

    def work():
        try:
            for _ in range(5):
                results.append(analyze_sources(sources).analysis_failures)
        except Exception as exc:  # pragma: no cover - reported below
            errors.append(exc)

    threads = [threading.Thread(target=work) for _ in range(4)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert errors == []
    # no analysis was cut short by another thread restoring the default limit under it
    assert results == [[]] * 20
    assert sys.getrecursionlimit() == before


def test_duplicate_fqns_are_reported():
    analysis = analyze_sources({"one/X.java": "package a; public class X { void one() {} }",
                                "two/X.java": "package a; public class X { void two() {} }",
                                "a/User.java": "package a; class User { X x; }"})
    assert analysis.duplicate_components == {"a.X": ["one/X.java", "two/X.java"]}
    assert [mth.name for mth in analysis.extraction.types["a.X"].methods] == ["one"]  # first wins
    data = analysis.impact("a.X").to_dict()
    assert data["duplicate_components"] == {"a.X": ["one/X.java", "two/X.java"]}
    assert data["partial_analysis"] is True
    assert data["direct_dependents"] == ["a.User"]


def test_same_named_local_classes_are_reported_as_duplicates():
    # Valid Java, but both local classes are named O.Local (documented limitation), so they collapse.
    analysis = analyze_sources({"p/O.java": "package p; class O { void a() { class Local {} } void b() { class Local {} } }"})
    assert analysis.duplicate_components == {"p.O.Local": ["p/O.java", "p/O.java"]}
    assert analysis.partial_analysis is True


def test_clean_repository_reports_no_partial_analysis(shop):
    data = shop.impact("PaymentService").to_dict()
    assert {k: data[k] for k in PARTIAL_KEYS} == {
        "partial_analysis": False, "files_with_syntax_errors": [], "analysis_failures": [],
        "analysis_failure_count": 0, "duplicate_components": {}}
    summary = shop.summary()
    assert all(k in summary for k in PARTIAL_KEYS) and summary["partial_analysis"] is False


def test_syntax_errors_mark_the_analysis_partial():
    analysis = analyze_sources({"e/Broken.java": "package e; public class Broken { void f( { } }"})
    data = analysis.impact("Broken").to_dict()
    assert data["files_with_syntax_errors"] == ["e/Broken.java"]
    assert data["analysis_failures"] == [] and data["partial_analysis"] is True


@pytest.mark.parametrize("bad", [0, -1, True, 1.5, "2"])
def test_invalid_max_depth_raises_value_error(shop, bad):
    with pytest.raises(ValueError, match="max_depth"):
        shop.impact("LegacyPaymentService", max_depth=bad)


@pytest.mark.parametrize("bad", ["0", "-3", "two"])
def test_cli_rejects_invalid_max_depth(capsys, bad):
    with pytest.raises(SystemExit) as exc:
        main(["impact", str(SAMPLE_REPO), "LegacyPaymentService", "--max-depth", bad])
    assert exc.value.code == 2
    assert "positive integer" in capsys.readouterr().err


def test_cli_invalid_output_path_is_a_clean_error(capsys, tmp_path):
    out = tmp_path / "missing_dir" / "graph.json"
    assert main(["graph", str(SAMPLE_REPO), "-o", str(out)]) == 2
    err = capsys.readouterr().err
    assert err.startswith("error: cannot write output file") and "Traceback" not in err


def test_cli_warns_on_partial_analysis(capsys, tmp_path):
    (tmp_path / "Broken.java").write_text("class Broken { void f( { } }")
    assert main(["scan", str(tmp_path)]) == 0
    captured = capsys.readouterr()
    assert "warning: partial analysis: 1 file(s) with syntax errors" in captured.err
    assert json.loads(captured.out)["partial_analysis"] is True


def test_empty_repository(tmp_path):
    (tmp_path / "README.md").write_text("no java here")
    analysis = analyze_repository(tmp_path)
    summary = analysis.summary()
    assert summary["files_analyzed"] == 0 and summary["components"] == 0
    assert summary["partial_analysis"] is False
    assert analysis.graph.to_dict() == {"nodes": [], "edges": []}
