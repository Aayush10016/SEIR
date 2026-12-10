# API contract assumptions

Not agreed with the backend team yet. Paths and shapes below are what the frontend currently assumes. Types live in `src/types/`.

## Conventions

- JSON over REST, base URL from `VITE_API_BASE_URL`.
- Enums are uppercase strings, exactly as in `src/types/domain.ts` (`RiskLevel`, `ChangeType`, `EvidenceSource`, `EvidenceStatus`, ...).
- Timestamps are ISO 8601 strings.
- Ids are opaque strings.

## Endpoints used so far

| Method and path | Returns |
| --- | --- |
| `GET /repositories/{repositoryId}` | `Repository` (includes `evidenceCoverage`) |
| `GET /repositories/{repositoryId}/components` | `Component[]` |
| `GET /repositories/{repositoryId}/dependencies` | `Dependency[]` |
| `GET /repositories/{repositoryId}/risk-assessments?limit=n` | `RiskAssessmentSummary[]`, newest first |
| `POST /repositories/{repositoryId}/analyses` | Body `AnalysisRequest`; returns the new `AnalysisStatus` |
| `GET /repositories/{repositoryId}/analyses/{analysisId}` | `AnalysisStatus`; polled every 800 ms until `state` is `COMPLETED` or `FAILED` |
| `GET /repositories/{repositoryId}/analyses/latest` | `AnalysisStatus`; 404 means never analyzed |

Later phases will add: component details and evidence, impact analysis by component and change type, full risk assessment.

## Semantics the UI relies on

- **`confidence`** (0 to 1) is the strength of evidence supporting an assessment. The UI labels it "Evidence support" and never presents it as the probability a change is safe. If the backend means something different, tell the frontend so the label can change.
- **`UNAVAILABLE` vs `UNKNOWN`**: `UNAVAILABLE` means the source was not supplied or could not run (for example, no runtime telemetry). `UNKNOWN` means the source ran but the result is inconclusive. A missing source must never be reported as `LOW` risk.
- **`Dependency`**: `sourceId` depends on `targetId`. Counts such as `dependentCount` should be consistent with the dependency list.
- **`Component.riskLevel`** is a baseline for the component. Risk for a specific change is a `RiskAssessment` (component plus `ChangeType`).
- **Analysis stages**: `AnalysisStatus.stages` is an ordered list. Each stage reports its own status: `COMPLETED`, `RUNNING`, `PENDING`, `UNAVAILABLE`, `NOT_CONFIGURED`, `FAILED` or `SKIPPED` (not run because an earlier stage failed). For the `runtime` stage, `COMPLETED` is shown as "Available". The UI never derives a percentage.
- **Stage keys** the UI treats specially: only `runtime` (label wording). Order and labels are rendered as received.
- **Latest analysis**: when an analysis completes, `Repository.lastAnalyzedAt`, `branch` and `evidenceCoverage` should reflect it. The frontend refetches the repository when a poll first sees `COMPLETED`.
- **Branches**: `Repository.branches` populates the branch selector. Listing branches for an arbitrary URL is not assumed.
- **Static analysis** is always requested (`options.staticAnalysis: true`), because dependencies and the graph depend on it.
- **Errors**: non-2xx responses are shown as a generic error with retry.
- **Not assumed**: authentication, pagination, and sorting/filtering parameters (components are filtered client-side for now).
