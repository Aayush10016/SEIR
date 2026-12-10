import type { Component, Dependency, Repository } from '@/types'
import { activityFor, getMockEvidence, getMockRiskAssessment } from './shopappEngine'
import { edges, seeds } from './shopappData'

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()

export const mockDependencies: Dependency[] = edges.map((e) => ({
  id: `${e.sourceId}->${e.targetId}`,
  sourceId: e.sourceId,
  targetId: e.targetId,
  kind: e.kind,
  location: e.location,
}))

export const mockComponents: Component[] = seeds.map((seed) => ({
  id: seed.id,
  name: seed.name,
  type: seed.type,
  packageName: seed.packageName,
  path: `src/main/java/${seed.packageName.split('.').join('/')}/${seed.name}.java`,
  riskLevel: getMockRiskAssessment(seed.id, 'MODIFY').level,
  dependencyCount: edges.filter((e) => e.sourceId === seed.id).length,
  dependentCount: new Set(edges.filter((e) => e.targetId === seed.id).map((e) => e.sourceId)).size,
  gitActivity: activityFor(seed.commits90d),
  lastModifiedAt: daysAgo(seed.lastModifiedDaysAgo),
  runtimeUsage: 'UNAVAILABLE',
  missingEvidence: getMockEvidence(seed.id)
    .filter((e) => e.status !== 'AVAILABLE')
    .map((e) => e.source),
}))

export const mockRepository: Repository = {
  id: 'shopapp',
  name: 'ShopApp',
  url: 'https://github.com/shopapp-demo/shopapp',
  branch: 'main',
  branches: ['main', 'develop', 'release/2.4'],
  lastAnalyzedAt: minutesAgo(2),
  commitCount: 214,
  contributorCount: 6,
  evidenceCoverage: [
    { source: 'STATIC', status: 'AVAILABLE', detail: 'Source files parsed and dependency relationships extracted.' },
    { source: 'GIT', status: 'AVAILABLE', detail: 'Commit history analyzed for the main branch.' },
    { source: 'CONFIGURATION', status: 'AVAILABLE', detail: 'Application configuration files scanned for component references.' },
    { source: 'RUNTIME', status: 'UNAVAILABLE', detail: 'No runtime telemetry supplied.' },
  ],
}
