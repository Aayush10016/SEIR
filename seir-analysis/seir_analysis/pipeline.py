"""Public entry point: run all five stages over a repository."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

from .ast_analyzer import analyze_file
from .extractor import ExtractionResult, extract_dependencies
from .graph import DependencyGraph
from .impact import ImpactEngine, ImpactReport
from .models import FileFacts
from .repository import RepositoryParser


@dataclass
class SoftwareAnalysis:
    root: Path
    files: list[FileFacts]
    extraction: ExtractionResult
    graph: DependencyGraph
    unreadable_files: list[dict[str, str]] = field(default_factory=list)

    @property
    def files_with_syntax_errors(self) -> list[str]:
        return [f.path for f in self.files if f.has_syntax_errors]

    @property
    def analysis_failures(self) -> list[dict[str, str]]:
        """Files that could not be read, or were only partially analysed: [{"file", "reason"}]."""
        failures = list(self.unreadable_files)
        failures += [{"file": f.path, "reason": f.analysis_error} for f in self.files if f.analysis_error]
        return sorted(failures, key=lambda f: f["file"])

    @property
    def duplicate_components(self) -> dict[str, list[str]]:
        return self.extraction.duplicate_components

    @property
    def partial_analysis(self) -> bool:
        """True if anything in the repository was not analysed cleanly (repository-wide)."""
        return bool(self.files_with_syntax_errors or self.analysis_failures or self.duplicate_components)

    def data_quality(self) -> dict:
        return {
            "partial_analysis": self.partial_analysis,
            "files_with_syntax_errors": self.files_with_syntax_errors,
            "analysis_failures": self.analysis_failures,
            "analysis_failure_count": len(self.analysis_failures),
            "duplicate_components": self.duplicate_components,
        }

    def impact(self, component: str, max_depth: int | None = None) -> ImpactReport:
        report = ImpactEngine(self.graph).analyze(component, max_depth=max_depth)
        report.files_with_syntax_errors = self.files_with_syntax_errors
        report.analysis_failures = self.analysis_failures
        report.duplicate_components = {fqn: list(files) for fqn, files in self.duplicate_components.items()}
        return report

    def summary(self, top: int = 10) -> dict:
        metrics = self.graph.component_metrics()
        return {
            "repository": str(self.root),
            "files_analyzed": len(self.files),
            **self.data_quality(),
            "components": len(self.graph),
            "relationships": len(self.extraction.relationships),
            "dependency_edges": self.graph.g.number_of_edges(),
            "packages": len({t.package for t in self.extraction.types.values()}),
            "most_depended_on": [
                {"component": r["component"], "fan_in": r["fan_in"], "transitive_dependents": r["transitive_dependents"]}
                for r in sorted(metrics, key=lambda r: (-r["transitive_dependents"], -r["fan_in"], r["component"]))[:top]
            ],
            "unreferenced_components": [r["component"] for r in metrics if r["fan_in"] == 0],
            "dependency_cycles": self.graph.cycles(),
        }


def analyze_repository(root: str | os.PathLike, include_tests: bool = False) -> SoftwareAnalysis:
    parser = RepositoryParser()
    parsed = parser.parse_repository(root, include_tests=include_tests)
    files = [analyze_file(p) for p in parsed]
    extraction = extract_dependencies(files)
    return SoftwareAnalysis(root=Path(root).resolve(), files=files, extraction=extraction,
                            graph=DependencyGraph(extraction), unreadable_files=parser.failures)


def analyze_sources(sources: dict[str, str]) -> SoftwareAnalysis:
    """Analyse in-memory sources ({relative path: Java code}); handy for tests and APIs."""
    parser = RepositoryParser()
    files = [analyze_file(parser.parse_source(code.encode("utf-8"), path)) for path, code in sources.items()]
    extraction = extract_dependencies(files)
    return SoftwareAnalysis(root=Path("<memory>"), files=files, extraction=extraction,
                            graph=DependencyGraph(extraction))
