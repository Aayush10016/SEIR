import type {
  ActivityLevel, AffectedComponent, ChangeType, Evidence, EvidenceSource, EvidenceStatus, ExternalReference,
  ImpactAnalysis, ImpactRelationship, Recommendation, RiskAssessment, RiskAssessmentSummary, RiskFactor,
  RiskLevel,
} from '@/types'
import { changeTypeLabels } from '@/lib/labels'
import { edges, seeds, type ComponentSeed, type EdgeSeed } from './shopappData'

/**
 * Stand-in for the SEIR backend's analysis. Everything is computed from shopappData, so the same
 * component shows the same numbers on every page.
 */

const DAY_MS = 86_400_000
const daysAgoIso = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString()
const minutesAgoIso = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

const seedsById = new Map(seeds.map((s) => [s.id, s]))
const nameOf = (id: string) => seedsById.get(id)?.name ?? id

export const activityFor = (commits90d: number): ActivityLevel => (commits90d >= 10 ? 'HIGH' : commits90d >= 5 ? 'MEDIUM' : 'LOW')

export function requireSeed(id: string): ComponentSeed {
  const seed = seedsById.get(id)
  if (!seed) throw new Error(`Component "${id}" was not found.`)
  return seed
}

const incoming = (id: string): EdgeSeed[] => edges.filter((e) => e.targetId === id)
const outgoing = (id: string): EdgeSeed[] => edges.filter((e) => e.sourceId === id)

function structure(id: string) {
  const dependents = incoming(id)
  const direct = dependents.filter((e) => e.kind !== 'CONFIG_REFERENCE')
  const config = dependents.filter((e) => e.kind === 'CONFIG_REFERENCE')

  // Breadth-first walk over reverse edges; `parent` points one step closer to `id`.
  const parent = new Map<string, string>()
  const order: string[] = []
  const queue = [id]
  const seen = new Set([id])
  while (queue.length > 0) {
    const current = queue.shift()
    if (current === undefined) break
    for (const edge of incoming(current)) {
      if (!seen.has(edge.sourceId)) {
        seen.add(edge.sourceId)
        parent.set(edge.sourceId, current)
        order.push(edge.sourceId)
        queue.push(edge.sourceId)
      }
    }
  }
  const directIds = new Set(dependents.map((e) => e.sourceId))
  const indirectIds = order.filter((x) => !directIds.has(x))

  const pathFrom = (start: string): string[] => {
    const path = [start]
    let current = start
    while (current !== id) {
      const next = parent.get(current)
      if (next === undefined) break
      path.push(next)
      current = next
    }
    return path
  }
  return { direct, config, indirectIds, pathFrom }
}

// ---------- evidence ----------

export function getMockEvidence(componentId: string): Evidence[] {
  const seed = requireSeed(componentId)
  const { direct, config, indirectIds } = structure(componentId)
  const deps = outgoing(componentId)
  const activity = activityFor(seed.commits90d)
  const ev = (source: EvidenceSource) => `ev-${componentId}-${source}`

  const staticEvidence: Evidence = {
    id: ev('STATIC'),
    componentId,
    source: 'STATIC',
    status: 'AVAILABLE',
    title: 'Static analysis',
    summary: `${plural(deps.length, 'dependency', 'dependencies')}, ${plural(direct.length, 'direct dependent')}, ${plural(indirectIds.length, 'indirect dependent')}.`,
    details: [
      deps.length > 0 ? `Depends on: ${deps.map((e) => nameOf(e.targetId)).join(', ')}` : 'Depends on no other analyzed component.',
      direct.length > 0 ? `Directly used by: ${direct.map((e) => nameOf(e.sourceId)).join(', ')}` : 'No component calls or imports it directly.',
    ],
  }
  const gitEvidence: Evidence = {
    id: ev('GIT'),
    componentId,
    source: 'GIT',
    status: 'AVAILABLE',
    title: 'Git history',
    summary: `Last modified ${plural(seed.lastModifiedDaysAgo, 'day')} ago. ${plural(seed.commits90d, 'commit')} in the last 90 days by ${plural(seed.contributors, 'contributor')}.`,
    severity: activity === 'HIGH' ? 'HIGH' : activity === 'MEDIUM' ? 'MEDIUM' : 'LOW',
    timestamp: daysAgoIso(seed.lastModifiedDaysAgo),
  }
  const configEvidence: Evidence = {
    id: ev('CONFIGURATION'),
    componentId,
    source: 'CONFIGURATION',
    status: 'AVAILABLE',
    title: 'Configuration',
    summary: config.length === 0 ? 'No configuration references detected.' : `${plural(config.length, 'reference')} detected.`,
    details: config.map((e) => `${e.location ?? 'Configuration'} (used by ${nameOf(e.sourceId)})`),
    severity: config.length >= 2 ? 'MEDIUM' : 'LOW',
  }
  const runtimeEvidence: Evidence = {
    id: ev('RUNTIME'),
    componentId,
    source: 'RUNTIME',
    status: 'UNAVAILABLE',
    title: 'Runtime',
    summary: 'No runtime telemetry supplied.',
    details: ['Actual usage in production cannot be determined.'],
  }
  const hasExternal = seed.externalRefs.length > 0
  const externalStatus: EvidenceStatus = hasExternal ? 'UNKNOWN' : 'AVAILABLE'
  const externalEvidence: Evidence = {
    id: ev('EXTERNAL'),
    componentId,
    source: 'EXTERNAL',
    status: externalStatus,
    title: 'External references',
    summary: hasExternal
      ? `${plural(seed.externalRefs.length, 'possible external reference')} could not be verified.`
      : 'No external references detected in the OpenAPI spec or integration documentation.',
    details: seed.externalRefs,
  }
  return [staticEvidence, gitEvidence, configEvidence, runtimeEvidence, externalEvidence]
}

// ---------- impact ----------

const IMPACT_LEVELS: Record<ChangeType, Record<ImpactRelationship, RiskLevel>> = {
  REMOVE: { DIRECT_DEPENDENCY: 'HIGH', INDIRECT_DEPENDENCY: 'MEDIUM', CONFIGURATION_REFERENCE: 'MEDIUM', EXTERNAL_REFERENCE: 'UNKNOWN' },
  API_CHANGE: { DIRECT_DEPENDENCY: 'HIGH', INDIRECT_DEPENDENCY: 'LOW', CONFIGURATION_REFERENCE: 'LOW', EXTERNAL_REFERENCE: 'UNKNOWN' },
  MODIFY: { DIRECT_DEPENDENCY: 'MEDIUM', INDIRECT_DEPENDENCY: 'LOW', CONFIGURATION_REFERENCE: 'LOW', EXTERNAL_REFERENCE: 'UNKNOWN' },
  REFACTOR: { DIRECT_DEPENDENCY: 'MEDIUM', INDIRECT_DEPENDENCY: 'LOW', CONFIGURATION_REFERENCE: 'LOW', EXTERNAL_REFERENCE: 'UNKNOWN' },
  DEPRECATE: { DIRECT_DEPENDENCY: 'LOW', INDIRECT_DEPENDENCY: 'LOW', CONFIGURATION_REFERENCE: 'LOW', EXTERNAL_REFERENCE: 'UNKNOWN' },
}

export function getMockImpact(componentId: string, changeType: ChangeType): ImpactAnalysis {
  const seed = requireSeed(componentId)
  const { direct, config, indirectIds, pathFrom } = structure(componentId)
  const levels = IMPACT_LEVELS[changeType]
  const evidenceId = (source: EvidenceSource) => `ev-${componentId}-${source}`

  const affected: AffectedComponent[] = [
    ...direct.map((e): AffectedComponent => ({
      componentId: e.sourceId, relationship: 'DIRECT_DEPENDENCY', impactLevel: levels.DIRECT_DEPENDENCY,
      path: pathFrom(e.sourceId), evidenceIds: [evidenceId('STATIC')],
    })),
    ...config.map((e): AffectedComponent => ({
      componentId: e.sourceId, relationship: 'CONFIGURATION_REFERENCE', impactLevel: levels.CONFIGURATION_REFERENCE,
      path: pathFrom(e.sourceId), location: e.location, evidenceIds: [evidenceId('CONFIGURATION')],
    })),
    ...indirectIds.map((id): AffectedComponent => ({
      componentId: id, relationship: 'INDIRECT_DEPENDENCY', impactLevel: levels.INDIRECT_DEPENDENCY,
      path: pathFrom(id), evidenceIds: [evidenceId('STATIC')],
    })),
  ]
  const externalReferences: ExternalReference[] = seed.externalRefs.map((description, index) => ({
    id: `ext-${componentId}-${index + 1}`,
    description,
    evidenceId: evidenceId('EXTERNAL'),
  }))
  return {
    componentId,
    changeType,
    directlyAffected: direct.length,
    indirectlyAffected: indirectIds.length,
    configurationReferences: config.length,
    externalReferenceCount: externalReferences.length,
    affected,
    externalReferences,
  }
}

// ---------- risk ----------

const rank: Record<RiskLevel, number> = { UNKNOWN: 0, LOW: 1, MEDIUM: 2, HIGH: 3 }
const lower = (level: RiskLevel): RiskLevel => (level === 'HIGH' ? 'MEDIUM' : level === 'MEDIUM' ? 'LOW' : level)
const isBreaking = (change: ChangeType) => change === 'REMOVE' || change === 'API_CHANGE'

function dependencyLevel(directCount: number, change: ChangeType): RiskLevel {
  const base: RiskLevel = directCount >= 3 ? 'HIGH' : directCount >= 1 ? 'MEDIUM' : 'LOW'
  return isBreaking(change) ? base : lower(base)
}

function configurationLevel(count: number, change: ChangeType): RiskLevel {
  if (isBreaking(change)) return count >= 3 ? 'HIGH' : count >= 1 ? 'MEDIUM' : 'LOW'
  return count >= 2 ? 'MEDIUM' : 'LOW'
}

const CONFIDENCE_WEIGHTS: Record<EvidenceSource, number> = { STATIC: 0.4, GIT: 0.25, CONFIGURATION: 0.2, RUNTIME: 0.1, EXTERNAL: 0.05 }
const STATUS_CREDIT: Record<EvidenceStatus, number> = { AVAILABLE: 1, UNKNOWN: 0.4, UNAVAILABLE: 0 }

const RECOMMENDATIONS: Record<ChangeType, Record<RiskLevel, string>> = {
  REMOVE: {
    HIGH: 'Do not remove yet. Migrate the dependents first, then re-run this analysis.',
    MEDIUM: 'Deprecate before permanent removal.',
    LOW: 'Removal looks low-risk on the available evidence. Review the gaps listed below before merging.',
    UNKNOWN: 'Collect more evidence before deciding. What is available is too thin to call a removal safe.',
  },
  MODIFY: {
    HIGH: 'Proceed with extra care: add or extend tests for the dependents and request a focused review.',
    MEDIUM: 'Proceed with a targeted review of the direct dependents.',
    LOW: 'Standard code review is sufficient.',
    UNKNOWN: 'Collect more evidence before changing this component.',
  },
  REFACTOR: {
    HIGH: 'Refactor in small, separately reviewable steps and keep the public behavior unchanged.',
    MEDIUM: 'Refactor with tests that cover the direct dependents.',
    LOW: 'Standard code review is sufficient.',
    UNKNOWN: 'Collect more evidence before refactoring this component.',
  },
  DEPRECATE: {
    HIGH: 'Deprecate with a documented migration path and notify the owners of the dependents.',
    MEDIUM: 'Deprecate, announce it, and track remaining usage before any removal.',
    LOW: 'Deprecation is low-risk. Announce it and track remaining usage.',
    UNKNOWN: 'Collect more evidence before deprecating this component.',
  },
  API_CHANGE: {
    HIGH: 'Keep the old API available alongside the new one until dependents have migrated.',
    MEDIUM: 'Introduce the change behind a compatibility layer and update the direct dependents.',
    LOW: 'Update the direct callers; a compatibility layer should not be needed.',
    UNKNOWN: 'Collect more evidence before changing the API.',
  },
}

/** [component, change, minutes ago]: assessments shown on the dashboard as recent. */
const RECENT: Array<[string, ChangeType, number]> = [
  ['legacy-payment-service', 'REMOVE', 5],
  ['payment-service', 'REFACTOR', 22],
  ['user-controller', 'MODIFY', 61],
]

export function getMockRiskAssessment(componentId: string, changeType: ChangeType): RiskAssessment {
  const seed = requireSeed(componentId)
  const { direct, config, indirectIds } = structure(componentId)
  const evidence = getMockEvidence(componentId)
  const activity = activityFor(seed.commits90d)
  const id = (source: EvidenceSource) => `ev-${componentId}-${source}`
  const directNames = direct.map((e) => nameOf(e.sourceId))
  const externalCount = seed.externalRefs.length

  const factors: RiskFactor[] = [
    {
      id: `rf-${componentId}-dependency`, kind: 'DEPENDENCY_IMPACT', level: dependencyLevel(direct.length, changeType), evidenceIds: [id('STATIC')],
      summary: direct.length === 0
        ? `No component depends on it directly. ${plural(indirectIds.length, 'indirect dependent')}.`
        : `${plural(direct.length, 'direct dependent')} (${directNames.join(', ')}) and ${plural(indirectIds.length, 'indirect dependent')}.`,
    },
    {
      id: `rf-${componentId}-git`, kind: 'GIT_ACTIVITY', level: activity, evidenceIds: [id('GIT')],
      summary: `${plural(seed.commits90d, 'commit')} in the last 90 days by ${plural(seed.contributors, 'contributor')}; last modified ${plural(seed.lastModifiedDaysAgo, 'day')} ago.`,
    },
    {
      id: `rf-${componentId}-runtime`, kind: 'RUNTIME_USAGE', level: 'UNKNOWN', evidenceIds: [id('RUNTIME')],
      summary: 'Runtime evidence is unavailable, so actual usage is unknown.',
    },
    {
      id: `rf-${componentId}-config`, kind: 'CONFIGURATION', level: configurationLevel(config.length, changeType), evidenceIds: [id('CONFIGURATION')],
      summary: config.length === 0
        ? 'No configuration references detected.'
        : `${plural(config.length, 'configuration reference')}: ${config.map((e) => e.location ?? 'configuration').join('; ')}.`,
    },
    {
      id: `rf-${componentId}-external`, kind: 'EXTERNAL_REFERENCE', level: externalCount > 0 ? 'UNKNOWN' : 'LOW', evidenceIds: [id('EXTERNAL')],
      summary: externalCount > 0 ? `${plural(externalCount, 'possible external reference')} could not be verified.` : 'No external references detected.',
    },
  ]

  const known = factors.filter((f) => f.level !== 'UNKNOWN')
  const unknownCount = factors.length - known.length
  const highest = known.reduce<RiskLevel>((max, f) => (rank[f.level] > rank[max] ? f.level : max), 'UNKNOWN')
  // Too many gaps: a LOW rating would claim more than the evidence supports.
  const level: RiskLevel = highest === 'LOW' && unknownCount >= 2 ? 'UNKNOWN' : highest

  const confidence = Math.round(evidence.reduce((sum, e) => sum + CONFIDENCE_WEIGHTS[e.source] * STATUS_CREDIT[e.status], 0) * 100) / 100

  const drivers = factors.filter((f) => f.level === level)
  const reasoning =
    level === 'UNKNOWN'
      ? `No factor is rated above low, but ${plural(unknownCount, 'factor')} could not be assessed (runtime and external evidence), so a low rating would claim more than the evidence supports.`
      : `${changeTypeLabels[changeType]} is rated ${level} because of: ${drivers.map((f) => f.summary).join(' ')} Factors rated lower do not reduce this rating.`

  const uncertaintyParts = ['Runtime evidence is unavailable, so the absence of observed usage cannot be treated as proof that the component is unused.']
  if (externalCount > 0) uncertaintyParts.push(`${plural(externalCount, 'possible external reference')} could not be verified from the code base.`)
  if (seed.type !== 'SERVICE') uncertaintyParts.push('Controllers and scheduled jobs are started from outside the code base, so having no dependents does not mean they are unused.')

  const investigation: string[] = [
    ...seed.externalRefs.map((r) => `Verify the external reference: ${r}`),
    ...config.map((e) => `Review the configuration entry ${e.location ?? ''} used by ${nameOf(e.sourceId)}.`),
    ...(direct.length > 0 ? [`Review how ${directNames.join(', ')} use${direct.length === 1 ? 's' : ''} ${seed.name}.`] : []),
    `Supply runtime telemetry to confirm whether ${seed.name} is still used in production.`,
  ]
  const recommendation: Recommendation = {
    summary: RECOMMENDATIONS[changeType][level],
    reasoning,
    uncertainty: uncertaintyParts.join(' '),
    suggestedInvestigation: investigation,
  }

  const recent = RECENT.find(([cid, change]) => cid === componentId && change === changeType)
  return {
    id: `ra-${componentId}-${changeType.toLowerCase()}`,
    componentId,
    changeType,
    level,
    confidence,
    assessedAt: recent ? minutesAgoIso(recent[2]) : new Date().toISOString(),
    factors,
    recommendation,
  }
}

export function getMockRecentAssessments(limit: number): RiskAssessmentSummary[] {
  return RECENT.slice(0, limit).map(([componentId, changeType]) => {
    const { id, level, confidence, assessedAt } = getMockRiskAssessment(componentId, changeType)
    return { id, componentId, changeType, level, confidence, assessedAt }
  })
}
