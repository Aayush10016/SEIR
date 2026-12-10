import type {
  AnalysisRequest, AnalysisStage, AnalysisStageStatus, AnalysisState, AnalysisStatus, EvidenceCoverage, EvidenceStatus,
} from '@/types'
import { mockRepository } from './shopapp'

/**
 * Mock stand-in for the backend analysis pipeline.
 * Progress is derived from elapsed time per stage, so the UI polls a real-looking status
 * rather than counting up a percentage. Only the ShopApp repository is known to this mock.
 */

interface StageDef {
  key: string
  label: string
  durationMs: number
  option?: 'gitHistory' | 'configuration' | 'runtime'
}

const STAGES: StageDef[] = [
  { key: 'ingestion', label: 'Repository ingestion', durationMs: 1200 },
  { key: 'source', label: 'Source analysis', durationMs: 1600 },
  { key: 'dependencies', label: 'Dependency extraction', durationMs: 1400 },
  { key: 'configuration', label: 'Configuration analysis', durationMs: 1000, option: 'configuration' },
  { key: 'git', label: 'Git history analysis', durationMs: 1600, option: 'gitHistory' },
  { key: 'runtime', label: 'Runtime evidence', durationMs: 700, option: 'runtime' },
  { key: 'graph', label: 'Dependency graph', durationMs: 1200 },
  { key: 'risk', label: 'Risk analysis', durationMs: 1400 },
]

const normalizeUrl = (url: string) => url.trim().replace(/\.git$/, '').replace(/\/+$/, '').toLowerCase()

function outcomeFor(def: StageDef, request: AnalysisRequest): { status: AnalysisStageStatus; detail?: string } {
  if (def.option && !request.options[def.option]) {
    return { status: 'NOT_CONFIGURED', detail: 'Not selected for this analysis.' }
  }
  if (def.key === 'ingestion') {
    if (normalizeUrl(request.repositoryUrl) !== normalizeUrl(mockRepository.url)) {
      return { status: 'FAILED', detail: 'Repository could not be accessed. This mock backend only knows the ShopApp repository.' }
    }
    if (!mockRepository.branches.includes(request.branch)) {
      return { status: 'FAILED', detail: `Branch "${request.branch}" was not found.` }
    }
  }
  if (def.key === 'runtime') return { status: 'UNAVAILABLE', detail: 'No runtime telemetry supplied.' }
  return { status: 'COMPLETED' }
}

const isSettled = (status: AnalysisStageStatus) =>
  status === 'COMPLETED' || status === 'UNAVAILABLE' || status === 'NOT_CONFIGURED' || status === 'FAILED' || status === 'SKIPPED'

function computeProgress(request: AnalysisRequest, elapsedMs: number) {
  const stages: AnalysisStage[] = []
  let cursor = 0
  let failed = false

  for (const def of STAGES) {
    if (failed) {
      stages.push({ key: def.key, label: def.label, status: 'SKIPPED', detail: 'Not run because an earlier stage failed.' })
      continue
    }
    const outcome = outcomeFor(def, request)
    if (outcome.status === 'NOT_CONFIGURED') {
      stages.push({ key: def.key, label: def.label, ...outcome })
      continue
    }
    const end = cursor + def.durationMs
    let status: AnalysisStageStatus = 'PENDING'
    let detail: string | undefined
    if (elapsedMs >= end) {
      status = outcome.status
      detail = outcome.detail
    } else if (elapsedMs >= cursor) {
      status = 'RUNNING'
    }
    stages.push({ key: def.key, label: def.label, status, detail })
    if (status === 'FAILED') failed = true
    cursor = end
  }

  const allSettled = stages.every((s) => isSettled(s.status))
  const state: AnalysisState = failed ? 'FAILED' : allSettled ? 'COMPLETED' : 'RUNNING'
  const failureReason = stages.find((s) => s.status === 'FAILED')?.detail
  return { stages, state, endMs: cursor, failureReason }
}

function coverageFromStages(stages: AnalysisStage[], branch: string): EvidenceCoverage[] {
  const stage = (key: string) => stages.find((s) => s.key === key)
  const evidence = (source: EvidenceCoverage['source'], key: string, okDetail: string): EvidenceCoverage => {
    const s = stage(key)
    const ok = s?.status === 'COMPLETED'
    const status: EvidenceStatus = ok ? 'AVAILABLE' : 'UNAVAILABLE'
    return { source, status, detail: ok ? okDetail : (s?.detail ?? 'Not run.') }
  }
  return [
    evidence('STATIC', 'dependencies', 'Source files parsed and dependency relationships extracted.'),
    evidence('GIT', 'git', `Commit history analyzed for the ${branch} branch.`),
    evidence('CONFIGURATION', 'configuration', 'Application configuration files scanned for component references.'),
    evidence('RUNTIME', 'runtime', 'Runtime telemetry ingested.'),
  ]
}

interface Run {
  request: AnalysisRequest
  startedAtMs: number
  committed: boolean
}

const runs = new Map<string, Run>()
let counter = 0

const seedRequest: AnalysisRequest = {
  repositoryUrl: mockRepository.url,
  branch: mockRepository.branch,
  options: { staticAnalysis: true, gitHistory: true, configuration: true, runtime: true },
}
let latest: AnalysisStatus = {
  id: 'an-seed',
  repositoryId: mockRepository.id,
  request: seedRequest,
  state: 'COMPLETED',
  startedAt: new Date(Date.parse(mockRepository.lastAnalyzedAt) - 94_000).toISOString(),
  completedAt: mockRepository.lastAnalyzedAt,
  stages: computeProgress(seedRequest, Number.POSITIVE_INFINITY).stages,
}

function statusFor(id: string, run: Run): AnalysisStatus {
  const elapsed = Date.now() - run.startedAtMs
  const { stages, state, endMs, failureReason } = computeProgress(run.request, elapsed)
  const finished = state !== 'RUNNING'
  const status: AnalysisStatus = {
    id,
    repositoryId: mockRepository.id,
    request: run.request,
    state,
    startedAt: new Date(run.startedAtMs).toISOString(),
    completedAt: finished ? new Date(run.startedAtMs + endMs).toISOString() : undefined,
    stages,
    failureReason,
  }
  if (finished && !run.committed) {
    run.committed = true
    if (state === 'COMPLETED') {
      latest = status
      mockRepository.lastAnalyzedAt = status.completedAt ?? mockRepository.lastAnalyzedAt
      mockRepository.branch = run.request.branch
      mockRepository.evidenceCoverage = coverageFromStages(stages, run.request.branch)
    }
  }
  return status
}

export function startMockAnalysis(request: AnalysisRequest): AnalysisStatus {
  counter += 1
  const id = `an-${counter}`
  const run: Run = { request, startedAtMs: Date.now(), committed: false }
  runs.set(id, run)
  return statusFor(id, run)
}

export function getMockAnalysis(id: string): AnalysisStatus {
  const run = runs.get(id)
  if (!run) throw new Error(`Analysis "${id}" was not found. Mock analyses are kept in memory and reset on page reload.`)
  return statusFor(id, run)
}

export function getMockLatestAnalysis(): AnalysisStatus {
  return latest
}
