# seir-analysis: Integration Guide

For the SEIR backend, risk-model (AI/ML), evidence-AI and frontend modules.
Everything here describes `seir-analysis` 0.1.0 as tested; field lists are pinned by `tests/test_contract.py`.

**What this module provides:** *structural* evidence about a Java repository: which classes are
connected to a selected class, and how. It does **not** score risk (that is the risk model's job), and it
does not observe runtime behaviour. A class missing from the output is not proof that it is unaffected,
and a class present is not proof that it will break.

---

## 1. Python API

```python
from seir_analysis import (analyze_repository, ComponentNotFoundError, AmbiguousComponentError)

analysis = analyze_repository("path/to/repo", include_tests=False)   # parse + build graph: do once per repo/commit
report = analysis.impact("LegacyPaymentService", max_depth=None)     # one query per selected component
data = report.to_dict(include_subgraph=True)                         # plain dict, JSON-serialisable
```

| Call | Input | Returns |
|---|---|---|
| `analyze_repository(root, include_tests=False)` | Repository directory (str or path). Test sources (`src/test/...`, `*Test.java`, ...) are skipped unless `include_tests=True`. | `SoftwareAnalysis` |
| `SoftwareAnalysis.impact(component, max_depth=None)` | `component`: fully-qualified name (`com.shop.payment.PaymentService`), simple name (`PaymentService`), nested name (`Order.Status`), or `.java` path (relative to the repo, absolute, or a bare file name). `max_depth`: positive `int` or `None` (unlimited). | `ImpactReport` |
| `ImpactReport.to_dict(include_subgraph=True)` | | `dict`, see section 2 |
| `ImpactReport.metrics` | | `dict[str, int \| float]`, see section 3 |
| `SoftwareAnalysis.summary(top=10)` | | Repository overview (`scan` output) |
| `SoftwareAnalysis.graph.to_dict()` | | Whole graph `{"nodes", "edges"}` (`graph` output) |
| `SoftwareAnalysis.graph.component_metrics()` | | Per-component rows (`list --format json` output) |
| `SoftwareAnalysis.data_quality()` | | The five data-quality fields of section 2.4 |
| `analyze_sources({path: code})` | In-memory sources | `SoftwareAnalysis` (for tests and APIs) |

**Always query through `analyze_repository(...).impact(...)`.** `ImpactEngine` is exported for advanced
use, but calling `ImpactEngine(graph).analyze(...)` directly leaves the data-quality fields (section 2.4)
empty (`partial_analysis: false`, empty lists), even when the repository was only partially analysed.

The `SoftwareAnalysis` object is read-only after construction and can serve many `impact()` calls.
Analyses of different repositories may run concurrently in threads.

**Component lookup order:** exact FQN, then an FQN ending in `.<query>` (so `Order.Status` works),
then a **case-insensitive** simple-name match. If more than one component matches, the call raises
`AmbiguousComponentError` rather than guessing.

## 2. Output schema: `impact().to_dict()`

Keys always appear in this order. Lists are sorted. Nothing is `null` unless stated.

### 2.1 The selected component

| Field | Type | Meaning |
|---|---|---|
| `component` | str | Resolved fully-qualified name of the target. Nested types use `Outer.Inner`. |
| `name` | str | Simple name. |
| `kind` | str | `class` \| `interface` \| `enum` \| `record` \| `annotation`. |
| `file` | str | Repository-relative path, forward slashes. |
| `annotations` | list[str] | Annotation simple names on the declaration (`["Deprecated", "Service"]`). May be empty. |

### 2.2 Blast radius

Terminology: if **A uses B**, A *depends on* B and A is a *dependent* of B. A change to B can affect A.
Graph edges point `A → B`; impact is computed by walking edges **backwards** (breadth-first) from the target.

| Field | Type | Meaning / how generated |
|---|---|---|
| `direct_dependents` | list[str] | Components that reference the target directly (1 hop). May be empty. |
| `indirect_dependents` | list[str] | Components reached through 2+ hops. May be empty. |
| `impact_size` | int | `len(direct_dependents) + len(indirect_dependents)`. Never counts the target itself. |
| `max_dependency_depth` | int | Largest hop count among affected components; `0` if none. |
| `dependents_by_depth` | dict[str, list[str]] | Affected components grouped by hop count. **Keys are strings** (`"1"`, `"2"`, ...) because JSON object keys are strings. On the Python object (`report.dependents_by_depth`) they are ints. |
| `impact_paths` | dict[str, list[str]] | For every affected component, **exactly one** shortest chain `[affected, ..., target]`. Length 2 means direct. When several shortest chains exist, the one through the alphabetically-first intermediate is reported; the others are not listed. |
| `polymorphic_dependents` | list[str] | Components that use a **direct** supertype (interface or superclass) of the target **without** naming the target, and are not already in the blast radius. They may be wired to the target at runtime (e.g. dependency injection), so they are a separate, weaker category and are **not** counted in `impact_size`. Types that are merely nested in the supertype, or that only extend/implement it (sibling implementations), are excluded. |
| `in_cycle` | bool | Target is part of a mutual-dependency cycle. |
| `cycle_members` | list[str] | All members of that cycle (including the target); empty if none. |
| `affected_files` | list[str] | Files declaring affected components. |
| `affected_packages` | list[str] | Packages of affected components. |
| `max_depth_limit` | int \| **null** | The `max_depth` used; `null` = unlimited. When set, components beyond the limit are omitted from every field above. |

Invariants (tested for every component of the sample and fixture repositories): every affected component
has one path; a path's hop count equals its `dependents_by_depth` level; hop count 1 ⇔ direct; no path
is longer than `max_depth_limit`; direct and indirect sets are disjoint; cycles never loop.

### 2.3 Evidence (how the target is used)

| Field | Type | Meaning |
|---|---|---|
| `dependencies` | list[str] | Repository components the **target** uses (upstream; not part of the blast radius). |
| `external_references` | list[str] | Library / JDK types the target uses (`java.util.List`, `org.slf4j.Logger`). `java.lang` imports are omitted. |
| `relationship_breakdown` | dict[str, int] | Over **direct dependents only**: number of references to the target per relationship kind (section 5). |
| `call_sites` | list[dict] | Over **direct dependents only**: every method call, static call, static field/method reference, or instantiation of the target. Each: `caller` (str, FQN), `caller_member` (str or **null**: method name, `"<init>"` for constructors, `"<field>"` for field initialisers, `"<declaration>"` for the class header; `null` inside initializer blocks), `kind` (`method_call` \| `static_call` \| `static_reference` \| `instantiation`), `target_member` (member name; `"<init>"` for `new`), `file` (str), `line` (int, 1-based). Sorted by caller, then line. |
| `used_members` | dict[str, int] | Same evidence, counted per target member. Shows which parts of the target's API are used. |
| `subgraph` | `{"nodes": [...], "edges": [...]}` | Only with `include_subgraph=True` (default). The target plus affected components and all edges among them. Schema in section 6. |

### 2.4 Data quality (repository-wide)

These fields describe the **whole analysed repository**, not the selected component. A
`partial_analysis: true` result means *something* in the repository was not analysed cleanly, so any
answer may be incomplete. It does not mean the selected component is affected.

| Field | Type | Meaning |
|---|---|---|
| `partial_analysis` | bool | `true` if any of the three lists/dicts below is non-empty. |
| `files_with_syntax_errors` | list[str] | Files tree-sitter could not parse cleanly. They are still analysed with error recovery, so their facts may be incomplete. |
| `analysis_failures` | list[{`file`, `reason`}] | Files that could not be read (`"unreadable: <OS message>"`), or whose nesting was too deep to analyse completely (`"nesting too deep ..."`, partial facts kept). |
| `analysis_failure_count` | int | `len(analysis_failures)`. |
| `duplicate_components` | dict[str, list[str]] | FQN declared more than once → the declaring file of each declaration (so a file can repeat). Causes: the same class in two files, or same-named local classes in different methods of one file (both are named `Outer.Local`). Only the first declaration is analysed. |

These are intentionally **not** in `metrics`: metrics are structural features only.
They are filled in by `SoftwareAnalysis.impact()`. A report produced by `ImpactEngine` directly has them empty.

## 3. Numeric features for the risk model: `metrics`

Exactly 17 keys, always present, always `int` except `impact_ratio` (`float`). Booleans are `0`/`1`.
"↑ exposure" means a larger value indicates more structural exposure of the target.

| Feature | Type | Category | Calculation | ↑ exposure |
|---|---|---|---|---|
| `direct_dependent_count` | int | impact size | `len(direct_dependents)` | yes |
| `indirect_dependent_count` | int | impact size | `len(indirect_dependents)` | yes |
| `impact_size` | int | impact size | direct + indirect | yes |
| `max_dependency_depth` | int | depth | Largest hop count to any affected component | yes (wider propagation) |
| `fan_in` | int | exposure | Distinct components with an edge to the target. Equals `direct_dependent_count`; kept for compatibility. | yes |
| `fan_out` | int | complexity | Distinct repository components the target depends on | indirect: more coupling, not more dependents |
| `external_reference_count` | int | complexity | `len(external_references)` | indirect |
| `polymorphic_dependent_count` | int | exposure | `len(polymorphic_dependents)` | yes (possible runtime wiring) |
| `call_site_count` | int | call sites | `len(call_sites)` | yes (more places to update) |
| `affected_file_count` | int | impact size | `len(affected_files)` | yes |
| `affected_package_count` | int | impact size | `len(affected_packages)`: how far the change spreads across modules | yes |
| `impact_ratio` | float | impact size | `impact_size / (total_components - 1)`, 4 decimals; `0.0` for a one-component repo | yes |
| `in_cycle` | int 0/1 | complexity | Target is in a dependency cycle | yes |
| `inheritance_dependents` | int | exposure | Direct dependents that `extends` / `implements` the target | yes |
| `loc` | int | size | Lines spanned by the target's declaration (including comments/blank lines inside it) | context |
| `method_count` | int | size | Methods + constructors declared directly in the target (not anonymous/nested classes) | context |
| `is_deprecated` | int 0/1 | context | Target is annotated `@Deprecated` | context (often a removal candidate) |

Notes for model building:
- Counts depend on the analysis scope: `max_depth` truncates the impact-size and depth features;
  `include_tests=True` adds test classes as dependents and changes `impact_ratio`'s denominator. Use the
  same settings for training and inference.
- `call_site_count`, `relationship_breakdown` and `used_members` cover direct dependents only.
- `fan_in == direct_dependent_count` always; drop one of them if collinearity matters.
- Check the top-level `partial_analysis` flag and decide whether to exclude or down-weight partial results.
  It is not a feature.

```python
FEATURES = ["direct_dependent_count", "indirect_dependent_count", "impact_size", "max_dependency_depth",
            "fan_in", "fan_out", "external_reference_count", "polymorphic_dependent_count", "call_site_count",
            "affected_file_count", "affected_package_count", "impact_ratio", "in_cycle",
            "inheritance_dependents", "loc", "method_count", "is_deprecated"]

analysis = analyze_repository(repo)
row = [analysis.impact(component).metrics[f] for f in FEATURES]   # one feature vector per component
```

## 4. Error contract

| Situation | Python API | CLI (`python -m seir_analysis` / `seir-analysis`) |
|---|---|---|
| Repository path missing or not a directory | `NotADirectoryError` from `analyze_repository` | `error: ...` on stderr, exit **2** |
| Component not found | `ComponentNotFoundError` (a `LookupError`); `.query`, `.suggestions` (up to 3 FQNs) | `error: No component matches 'X'. Did you mean: ...?`, exit **2** |
| Component name ambiguous | `AmbiguousComponentError` (a `LookupError`); `.query`, `.candidates` (all matching FQNs) | `error: 'X' matches several components; ...`, exit **2** |
| `max_depth` not a positive integer (`0`, `-1`, `1.5`, `True`, `"2"`) | `ValueError` from `impact()` | `--max-depth` rejected by the argument parser, exit **2** |
| Output file cannot be written (`-o missing_dir/x.json`) | n/a | `error: cannot write output file ...`, exit **2** |
| Bad CLI usage | n/a | argparse usage message, exit **2** |
| Unreadable `.java` file | **No exception.** File skipped and listed in `analysis_failures` | Same, plus `warning: partial analysis: ...` on stderr, exit 0 |
| File with syntax errors | **No exception.** Analysed with error recovery; listed in `files_with_syntax_errors` | Same, plus warning, exit 0 |
| Nesting too deep to analyse | **No exception.** Partial facts kept; listed in `analysis_failures` | Same, plus warning, exit 0 |
| Duplicate FQN | **No exception.** First declaration wins; listed in `duplicate_components` | Same, plus warning, exit 0 |
| Empty repository / no `.java` files | **No exception.** Zero components; any `impact()` raises `ComponentNotFoundError` | `scan` prints zeros, exit 0 |

## 5. Relationship kinds

A component depends on another when it references it through any of these (all count as graph edges):

`extends`, `implements`, `field` (incl. record components), `parameter`, `return_type`, `local_variable`,
`instantiation` (`new T()`), `method_call`, `static_call`, `static_reference` (`T.CONST`, `T::method`),
`annotation`, `type_reference` (generics, casts, `instanceof`, `throws`, `catch`, `T.class`),
`import`, `enclosed_by` (nested type → its outer type).

**Import-only edges:** a single-type import of a repository class (`import com.shop.Money;`), or a static
import from it (`import static com.shop.Util.helper;` or `import static com.shop.Util.*;`), creates an `import` edge even if the class is never used in code. Removing
the class would break compilation of that file, so this is a real (if weak) dependency.
`relationship_breakdown` and the subgraph edge `kinds` show whether an edge is import-only.
Non-static wildcard imports (`import com.shop.*;`) create no edge by themselves.

## 6. Graph JSON (`subgraph`, `graph --format json`)

```json
{
  "nodes": [{"id": "com.shop.api.OrderController", "label": "OrderController", "kind": "class",
             "package": "com.shop.api", "file": "src/main/java/com/shop/api/OrderController.java",
             "is_test": false, "annotations": ["RestController", "RequestMapping"]}],
  "edges": [{"source": "com.shop.api.OrderController", "target": "com.shop.order.OrderService",
             "kinds": {"import": 1, "field": 1, "parameter": 1, "method_call": 1}, "weight": 4}]
}
```

`source → target` means *source depends on target*. `weight` is the total number of references.
For an impact view, draw arrows from dependents to the target, colour nodes by their
`dependents_by_depth` level, and mark the target (`component`).

`--format mermaid` (impact or graph) gives a ready-to-render Mermaid `graph LR` with edge-kind labels and
the target highlighted. It is enough for a static diagram in Markdown or a quick dashboard panel. For an
interactive view, use the JSON. `graph --format dot` gives Graphviz.

## 7. CLI outputs other than `impact`

- **`scan REPO`**: `repository`, `files_analyzed`, the five data-quality fields (section 2.4), `components`,
  `relationships` (reference count), `dependency_edges` (distinct component pairs), `packages`,
  `most_depended_on` (`[{component, fan_in, transitive_dependents}]`, top `--top N`),
  `unreferenced_components` (fan-in 0), `dependency_cycles` (lists of FQNs). `--graph` adds `graph`.
- **`list REPO [--format table|json]`**: one row per component: `component`, `name`, `kind`, `file`,
  `fan_in`, `fan_out`, `transitive_dependents`, `external_references` (count), `loc`.
- **`graph REPO [--format json|mermaid|dot]`**: the whole graph (section 6).

All commands accept `--include-tests` and `-o FILE`.

## 8. Integration examples

### Backend (e.g. called from a Python service, or via the CLI from Spring Boot)

```python
import json
from seir_analysis import analyze_repository, ComponentNotFoundError, AmbiguousComponentError

_cache = {}  # (repo path, commit) -> SoftwareAnalysis

def impact_json(repo_path: str, commit: str, component: str, max_depth: int | None = None) -> tuple[int, str]:
    analysis = _cache.get((repo_path, commit))
    if analysis is None:
        analysis = _cache[(repo_path, commit)] = analyze_repository(repo_path)   # NotADirectoryError -> 400
    try:
        report = analysis.impact(component, max_depth=max_depth)
    except ComponentNotFoundError as e:
        return 404, json.dumps({"error": str(e), "suggestions": e.suggestions})
    except AmbiguousComponentError as e:
        return 409, json.dumps({"error": str(e), "candidates": e.candidates})
    except ValueError as e:
        return 400, json.dumps({"error": str(e)})
    return 200, json.dumps(report.to_dict())
```

From Java, the CLI is the simplest boundary: run
`python -m seir_analysis impact <repo> <component> --no-subgraph -o result.json`, read the JSON, and use the
exit code (0 = OK, 2 = user/input error, as in section 4). Store `to_dict()` as JSON (e.g. a PostgreSQL `jsonb`).

### Evidence-grounded AI

Give the model only these facts: `component`, `direct_dependents`, `indirect_dependents`,
`polymorphic_dependents`, `impact_paths`, `call_sites` (file + line), `relationship_breakdown`, `annotations`,
and the data-quality fields. Instruct it that:
- these are static, structural links; runtime wiring (reflection, Spring XML/properties) is not visible;
- `polymorphic_dependents` are *possible* runtime consumers, not confirmed ones;
- a component absent from the output is not proven unaffected, and must not be called "unused";
- if `partial_analysis` is true, say the structural evidence may be incomplete;
- it must not invent dependencies that are not in the evidence.

### Frontend

Use `subgraph` for the impact view, `dependents_by_depth` for rings/levels, `impact_paths[x]` to highlight
"why is x affected", `call_sites` for a clickable file:line list, and `partial_analysis` +
`files_with_syntax_errors` + `analysis_failures` + `duplicate_components` for a warning banner.

## 9. Known limitations

- Java only; class-level graph (methods appear as call-site evidence, not nodes).
- Reflection, Spring XML/properties wiring and other configuration-based wiring are invisible.
- Call sites need a known receiver type. Fields, `this.field`, parameters, locals, `var x = new T()`, casts
  and `new T().m()` are covered. Chained calls (`a.getB().c()`), inherited fields, untyped lambda parameters,
  and pattern variables in `switch` (`case Circle c ->`) are not traced. The class is still a dependent
  through its other edges; only that specific call site is missing.
- `polymorphic_dependents` follows only the target's **direct** supertypes, not the full transitive
  interface/superclass hierarchy.
- Type-variable names (e.g. `T`) can collide with a repository class of the same name.
- Local classes declared inside methods are named as if nested in the enclosing class (`Outer.Local`).
  Same-named local classes in different methods therefore collapse into one component and are listed in
  `duplicate_components` (seen in commons-lang's test sources).
- Names resolve only against the analysed repository; classes in other repositories or modules appear as
  external references.
- Duplicate FQNs: only the first declaration is analysed (reported in `duplicate_components`).
