# SEIR frontend

SEIR (Software Evolution Intelligence & Risk Analysis Platform) helps a developer understand the consequences of changing a software component before changing it. This repository is the **frontend only**. It uses typed mock data for a fictional repository, ShopApp, behind a service layer that can be pointed at the backend later.

Workflow the UI is built around: Repository → Evidence → Dependency Graph → Impact Analysis → Risk Assessment → Explanation → Recommendation.

## Status

Phases 1 and 2 of 7 are done: shell, design tokens, base UI, Dashboard, Repository page (analysis form with staged progress) and Analysis results. The remaining routes show an explicit "not implemented yet" screen naming the phase that builds them.

## Tech stack

React 18, TypeScript (strict), Vite, Tailwind CSS 3, React Router 6, TanStack Query 5, Axios, lucide-react (icons).
React Flow (dependency graph) and Recharts (only if a chart earns its place) are added in the phases that use them.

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
  app/          App, providers (TanStack Query), router
  components/   Reusable UI: layout/, navigation/, ui/ (primitives), risk/, evidence/
  features/     Domain features: UI sections + data hooks, grouped by concern
  pages/        Route-level pages; compose features
  services/     apiClient + one service per resource (the only code that talks HTTP)
  mock/         Typed ShopApp mock data
  lib/          env, formatting, labels, pure helpers
  types/        Domain types (single source of truth)
  styles/       Tailwind entry
```

Rule: pages compose features, features compose components, components never call APIs.

## Mock data

`src/mock/shopapp.ts` defines eight components and the dependency edges between them. Component dependency and dependent counts, configuration reference counts, and risk distribution are **derived** from that data, so every page shows the same numbers. Timestamps are generated relative to load time ("2 minutes ago").
Runtime evidence is deliberately unavailable in the mock to exercise the missing-evidence path.

### Mock analysis pipeline

`src/mock/analysisEngine.ts` simulates the backend pipeline. Each stage has its own duration and outcome, and the UI polls the status every 800 ms until it is COMPLETED or FAILED (no percentage bar). Behavior worth knowing when you demo it:

- Unchecked Git history or Configuration shows as "Not configured".
- Runtime evidence, when selected, ends "Unavailable: no runtime telemetry supplied". The UI also supports "Available" and "Failed" for that stage once a real backend sends them.
- Only the ShopApp URL (and its branches `main`, `develop`, `release/2.4`) can be analyzed. Any other URL fails at ingestion and later stages show "Skipped".
- A completed analysis updates the repository's last-analysis time, branch and evidence coverage, so the Dashboard and Analysis page reflect the latest run. A failed one changes nothing.
- Analyses live in memory and reset on page reload.

## Replacing mocks with the backend

Each service has a mock branch and a real Axios branch:

```ts
if (env.useMock) return mockResponse(mockComponents)
const { data } = await apiClient.get<Component[]>(`/repositories/${repositoryId}/components`)
```

1. Confirm paths and payloads with the backend team (see `API_CONTRACT.md`).
   Every service call goes through `src/services/`; the analysis flow lives in `analysisService.ts`.
2. Adjust the paths in `src/services/*`, and the types in `src/types/` if the contract differs.
3. Set `VITE_USE_MOCK=false` and `VITE_API_BASE_URL`.

Components and hooks do not change.

## Integration assumptions

See `API_CONTRACT.md`. The contract is not finalized; every path there is an assumption.
