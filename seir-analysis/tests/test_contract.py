"""The output contract other SEIR modules depend on. Changing these assertions is a breaking change."""

import json

from seir_analysis.cli import main

from .conftest import SAMPLE_REPO

IMPACT_KEYS = [
    "component", "name", "kind", "file", "annotations", "direct_dependents", "indirect_dependents",
    "impact_size", "max_dependency_depth", "dependents_by_depth", "impact_paths", "dependencies",
    "external_references", "polymorphic_dependents", "relationship_breakdown", "used_members", "call_sites",
    "in_cycle", "cycle_members", "affected_files", "affected_packages", "max_depth_limit", "metrics",
    "partial_analysis", "files_with_syntax_errors", "analysis_failures", "analysis_failure_count",
    "duplicate_components", "subgraph",
]
METRICS = {
    "direct_dependent_count": int, "indirect_dependent_count": int, "impact_size": int,
    "max_dependency_depth": int, "fan_in": int, "fan_out": int, "external_reference_count": int,
    "polymorphic_dependent_count": int, "call_site_count": int, "affected_file_count": int,
    "affected_package_count": int, "impact_ratio": float, "in_cycle": int, "inheritance_dependents": int,
    "loc": int, "method_count": int, "is_deprecated": int,
}
CALL_SITE_KEYS = {"caller", "caller_member", "kind", "target_member", "file", "line"}


def test_impact_fields_and_types(shop):
    data = shop.impact("LegacyPaymentService").to_dict()
    assert list(data) == IMPACT_KEYS
    assert json.loads(json.dumps(data)) == data          # plain JSON, round-trips unchanged
    assert list(data["dependents_by_depth"]) == ["1", "2", "3"]   # string keys in JSON form
    assert all(set(c) == CALL_SITE_KEYS for c in data["call_sites"])
    assert set(data["subgraph"]) == {"nodes", "edges"}
    assert "subgraph" not in shop.impact("LegacyPaymentService").to_dict(include_subgraph=False)


def test_metrics_are_exactly_the_17_structural_features(shop):
    for component in ("LegacyPaymentService", "com.shop.api.OrderController", "Money"):
        metrics = shop.impact(component).metrics
        assert list(metrics) == list(METRICS)
        assert all(type(metrics[k]) is t for k, t in METRICS.items()), metrics


def test_metrics_are_consistent_with_the_report(shop):
    report = shop.impact("LegacyPaymentService")
    data, mx = report.to_dict(), report.metrics
    assert mx["direct_dependent_count"] == len(data["direct_dependents"])
    assert mx["indirect_dependent_count"] == len(data["indirect_dependents"])
    assert mx["impact_size"] == data["impact_size"]
    assert mx["max_dependency_depth"] == data["max_dependency_depth"]
    assert mx["polymorphic_dependent_count"] == len(data["polymorphic_dependents"])
    assert mx["call_site_count"] == len(data["call_sites"])
    assert mx["affected_file_count"] == len(data["affected_files"])
    assert mx["external_reference_count"] == len(data["external_references"])
    assert mx["impact_ratio"] == round(6 / 18, 4)


def test_scan_list_and_graph_schemas(capsys):
    assert main(["scan", str(SAMPLE_REPO)]) == 0
    scan = json.loads(capsys.readouterr().out)
    assert set(scan) == {"repository", "files_analyzed", "partial_analysis", "files_with_syntax_errors",
                         "analysis_failures", "analysis_failure_count", "duplicate_components", "components",
                         "relationships", "dependency_edges", "packages", "most_depended_on",
                         "unreferenced_components", "dependency_cycles"}
    assert set(scan["most_depended_on"][0]) == {"component", "fan_in", "transitive_dependents"}

    assert main(["list", str(SAMPLE_REPO), "--format", "json"]) == 0
    rows = json.loads(capsys.readouterr().out)
    assert set(rows[0]) == {"component", "name", "kind", "file", "fan_in", "fan_out", "transitive_dependents",
                            "external_references", "loc"}

    assert main(["graph", str(SAMPLE_REPO)]) == 0
    graph = json.loads(capsys.readouterr().out)
    assert set(graph["nodes"][0]) == {"id", "label", "kind", "package", "file", "is_test", "annotations"}
    assert set(graph["edges"][0]) == {"source", "target", "kinds", "weight"}


def test_public_imports():
    import seir_analysis
    for name in ("analyze_repository", "analyze_sources", "SoftwareAnalysis", "ImpactReport",
                 "ComponentNotFoundError", "AmbiguousComponentError", "DependencyGraph", "ImpactEngine"):
        assert hasattr(seir_analysis, name)
