# API contract assumptions

Not agreed with the backend team yet. Paths and shapes below are what the frontend currently assumes. Types live in `src/types/`; the mock backend in `src/mock/` shows a consistent example of every payload.

## Conventions

- JSON over REST, base URL from `VITE_API_BASE_URL`.
- Enums are uppercase strings exactly as in `src/types/domain.ts` (`RiskLevel`, `ChangeType`, `EvidenceSource`, `EvidenceStatus`, `ComponentType`, `DependencyKind`, ...).
- Timestamps are ISO 8601 strings; ids are opaque strings.
- Not assumed: authentication, pagination.

## Endpoints

| Method and path | Returns |
| --- | --- |
| `GET /repositories/{repositoryId}` | `Repository` (includes `branches` and `evidenceCoverage`) |
| `GET /repositories/{repositoryId}/components` | `Component[]`. Optional query params: `search`, `risk`, `type`, `package`, `changedRecently`, `runtimeUsage`, `evidence` (`COMPLETE` or `INCOMPLETE`). Omitted means no filter. |
| `GET /repositories/{repositoryId}/dependencies` | `Dependency[]` |
| `GET /repositories/{repositoryId}/risk-assessments?limit=n` | `RiskAssessmentSummary[]`, newest first |
| `POST /repositories/{repositoryId}/analyses` | Body `AnalysisRequest`; returns the new `AnalysisStatus` |
| `GET /repositories/{repositoryId}/analyses/{analysisId}` | `AnalysisStatus`, polled every 800 ms until `COMPLETED` or `FAILED` |
| `GET /repositories/{repositoryId}/analyses/latest` | `AnalysisStatus`; 404 means never analyzed |
| `GET /components/{componentId}` | `Component` |
| `GET /components/{componentId}/evidence` | `Evidence[]`, one per evidence source |
| `GET /components/{componentId}/impact?changeType=` | `ImpactAnalysis` |
| `GET /components/{componentId}/risk-assessment?changeType=` | `RiskAssessment` |

Errors: any non-2xx response is shown as an error state with a Retry button. A 404 on a component is shown as "Unable to load component analysis".

## Semantics the UI relies on

- **`confidence`** (0 to 1) is the strength of the evidence supporting an assessment. The UI labels it "Evidence support" and always says it is not the probability that a change is safe. If the backend means something else, tell the frontend so the label can change.
- **`UNAVAILABLE` vs `UNKNOWN`**: `UNAVAILABLE` means a source was not supplied or could not run (for example no runtime telemetry). `UNKNOWN` means the source ran but the result is inconclusive (for example a possible external reference that could not be verified). A missing source must never be reported as `LOW` risk; use `UNKNOWN` for the factor.
- **Overall level**: the UI displays `RiskAssessment.level` as given. The mock rates it as the highest known factor, and `UNKNOWN` when nothing above `LOW` is known and two or more factors are unknown. The backend is free to differ; only the factors and their evidence links are rendered as traceability.
- **Traceability**: every `RiskFactor.evidenceIds` entry must match an `Evidence.id` returned by the evidence endpoint for the same component. The UI links factors and the recommendation to those evidence rows. `AffectedComponent.evidenceIds` is informational.
- **`Recommendation`**: `reasoning` answers "Why this risk?", `uncertainty` states what the evidence cannot show, `summary` is the recommended action, `suggestedInvestigation` is a list of concrete next steps. It is rendered as a structured explanation, not a chat.
- **`Dependency`**: `sourceId` depends on `targetId`. `CONFIG_REFERENCE` edges carry the configuration key in `location`. `Component.dependencyCount` and `dependentCount` should be consistent with the dependency list.
- **`ImpactAnalysis`**: `directlyAffected` counts direct code dependents; configuration referrers are counted separately in `configurationReferences`; `indirectlyAffected` counts the rest of the transitive dependents. `AffectedComponent.path` runs from the affected component down to the changed one. External references are not components and are listed in `externalReferences`.
- **`Component.riskLevel`** is a baseline (the assessment for a generic modification). Risk for a specific change is a `RiskAssessment` (component plus `ChangeType`).
- **Analysis stages**: ordered, each with its own status (`COMPLETED`, `RUNNING`, `PENDING`, `UNAVAILABLE`, `NOT_CONFIGURED`, `FAILED`, `SKIPPED`). For the stage keyed `runtime`, `COMPLETED` is shown as "Available". The UI never derives a percentage. When an analysis completes, `Repository.lastAnalyzedAt`, `branch` and `evidenceCoverage` should reflect it; the UI refetches the repository on first seeing `COMPLETED`.
- **Static analysis** is always requested (`options.staticAnalysis: true`).
