# SEIR frontend

SEIR (Software Evolution Intelligence & Risk Analysis Platform) helps a developer understand the consequences of changing a software component before changing it. This repository is the **frontend only**. It runs on typed mock data for a fictional repository, ShopApp, behind a service layer that can be pointed at the backend later.

The workflow the UI follows: Repository → Evidence → Dependency Graph → Impact Analysis → Risk Assessment → Explanation → Recommendation.

## Screens

| Route | Purpose |
| --- | --- |
| `/dashboard` | Repository health, risk overview, evidence coverage, recent assessments |
| `/repository` | Start an analysis; per-stage progress that reports missing evidence honestly |
| `/analysis` | Results of the latest analysis |
| `/components` | Searchable, filterable, sortable component table with a selection panel |
| `/components/:componentId` | Risk summary, impact summary, evidence, relationships, risk factors, recommendation |
| `/graph` | React Flow dependency graph with filters and a details panel (`?component=` preselects) |
| `/impact` | Blast radius for a component and change type (`?component=&change=`) |
| `/risk` | Risk assessment with factors, evidence and an evidence-grounded explanation (`?component=&change=`) |

## Tech stack

React 18, TypeScript (strict), Vite, Tailwind CSS 3, React Router 6, TanStack Query 5, Axios, React Flow (`@xyflow/react`), lucide-react (icons). Recharts is not installed: no chart earned its place, and the risk distribution is a plain stacked bar.

## Run

```
npm install
cp .env.example .env     # PowerShell: copy .env.example .env
npm run dev
npm run build            # type-checks and builds
```

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `/api` | Backend base URL. Read only in `src/lib/env.ts`. |
| `VITE_USE_MOCK` | `true` | Any value other than `false` serves mock data. |

## Folder structure

```
src/
  app/          App, providers (TanStack Query), router (heavy pages are lazy-loaded)
  components/   Reusable UI: layout/, navigation/, ui/ (primitives), risk/, evidence/,
                impact/, components/, dependency-graph/
  features/     Domain features: sections that compose components, plus their data hooks
  pages/        Route-level pages; compose features
  services/     apiClient + one service per resource (the only code that talks HTTP)
  hooks/        Shared hooks (debounce, page title)
  mock/         ShopApp mock data and the mock "backend" logic
  lib/          env, formatting, labels, filtering, sorting, graph helpers
  types/        Domain types (single source of truth)
  styles/       Tailwind entry
```

Rule: pages compose features, features compose components, components never call APIs.

## Data flow

```
page -> feature hook (TanStack Query) -> service -> mock/ or apiClient (Axios) -> backend
```

Query keys: `['repository', id]`, `['components', repositoryId, filters]`, `['component', id]`, `['dependencies', repositoryId]`, `['evidence', componentId]`, `['impact', componentId, changeType]`, `['risk', componentId, changeType]`, `['analysis', repositoryId, analysisId | 'latest']`. Local React state is used only for UI state: filters, sort, selection, form fields.

## Mock data

`src/mock/shopappData.ts` holds the raw facts: eight components and eleven dependency edges. `src/mock/shopappEngine.ts` derives everything else from them, the way a backend would: evidence per component, impact (direct, indirect via shortest path, configuration references, external references) and risk assessments per change type. Because nothing is typed in twice, a component shows the same counts on every page.

How the mock decides risk, so you can explain it:

- Five factors: dependency impact, Git activity, runtime usage, configuration references, external references.
- The overall level is the **highest known factor**. Unknown factors are never counted as low. If the highest known factor is LOW but two or more factors are unknown, the overall level is UNKNOWN.
- **Evidence support** is a weighted share of the evidence that is available (static 40%, Git 25%, configuration 20%, runtime 10%, external 5%; an unverified source earns 40% of its weight). It is not the probability that a change is safe.
- Runtime evidence is deliberately unavailable for the whole repository, so the missing-evidence path is visible everywhere.
- The mock analysis pipeline (`mock/analysisEngine.ts`) runs stage by stage and is polled; only the ShopApp URL succeeds, other URLs fail at ingestion. Analyses live in memory and reset on reload.

## Replacing mocks with the backend

Each service has a mock branch and a real Axios branch:

```ts
if (env.useMock) return mockResponse(getMockEvidence(componentId))
const { data } = await apiClient.get<Evidence[]>(`/components/${componentId}/evidence`)
```

1. Confirm paths and payloads with the backend team (see `API_CONTRACT.md`; every path there is an assumption).
2. Adjust the paths in `src/services/*` and the types in `src/types/` if the contract differs.
3. Set `VITE_USE_MOCK=false` and `VITE_API_BASE_URL`.

Components, hooks and pages do not change. Component filtering is sent as query parameters; sorting stays in the browser.

## Accessibility notes

Risk and evidence states are always text plus an indicator, never color alone. The graph is keyboard-reachable (each node is a button) and every graph view has a table or list alternative. Tables use real `<table>` markup with `aria-sort` on sortable columns. There is a skip link, visible focus styles and labeled form controls. Animation is limited to the loading spinner and respects reduced-motion settings.
