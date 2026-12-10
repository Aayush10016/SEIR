import type {
  Component, DashboardModel, Dependency, Repository, RepositoryHealthMetrics, RiskAssessmentSummary, RiskDistribution,
} from '@/types'

export function buildRepositoryHealth(
  repository: Repository,
  components: Component[],
  dependencies: Dependency[],
): RepositoryHealthMetrics {
  const configReferenceCount = dependencies.filter((d) => d.kind === 'CONFIG_REFERENCE').length
  return {
    componentCount: components.length,
    dependencyCount: dependencies.length - configReferenceCount,
    configReferenceCount,
    commitCount: repository.commitCount,
    contributorCount: repository.contributorCount,
    highRiskCount: components.filter((c) => c.riskLevel === 'HIGH').length,
  }
}

export function buildRiskDistribution(components: Component[]): RiskDistribution {
  const distribution: RiskDistribution = { LOW: 0, MEDIUM: 0, HIGH: 0, UNKNOWN: 0 }
  for (const component of components) distribution[component.riskLevel] += 1
  return distribution
}

interface DashboardInput {
  repository: Repository
  components: Component[]
  dependencies: Dependency[]
  assessments: RiskAssessmentSummary[]
}

/** Derives every dashboard figure from the same component/dependency lists the other pages use. */
export function buildDashboardModel({ repository, components, dependencies, assessments }: DashboardInput): DashboardModel {
  const namesById = new Map(components.map((c) => [c.id, c.name]))
  return {
    repository,
    health: buildRepositoryHealth(repository, components, dependencies),
    riskDistribution: buildRiskDistribution(components),
    recentAssessments: assessments.map((a) => ({ ...a, componentName: namesById.get(a.componentId) ?? a.componentId })),
  }
}
