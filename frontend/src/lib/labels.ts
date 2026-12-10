import type {
  ActivityLevel, ChangeType, ComponentType, DependencyKind, EvidenceSource, EvidenceStatus,
  ImpactRelationship, RiskFactorKind, RiskLevel, RuntimeUsage,
} from '@/types'

export const RISK_LEVELS: RiskLevel[] = ['LOW', 'MEDIUM', 'HIGH', 'UNKNOWN']
export const CHANGE_TYPES: ChangeType[] = ['REMOVE', 'MODIFY', 'REFACTOR', 'DEPRECATE', 'API_CHANGE']

export const changeTypeLabels: Record<ChangeType, string> = {
  REMOVE: 'Removal',
  MODIFY: 'Modification',
  REFACTOR: 'Refactor',
  DEPRECATE: 'Deprecation',
  API_CHANGE: 'API change',
}

/** Verb-style labels used in forms ("Change type: Remove"). */
export const changeTypeActions: Record<ChangeType, string> = {
  REMOVE: 'Remove',
  MODIFY: 'Modify',
  REFACTOR: 'Refactor',
  DEPRECATE: 'Deprecate',
  API_CHANGE: 'API change',
}

export const evidenceSourceLabels: Record<EvidenceSource, string> = {
  STATIC: 'Static analysis',
  GIT: 'Git history',
  CONFIGURATION: 'Configuration',
  RUNTIME: 'Runtime evidence',
  EXTERNAL: 'External references',
}

export const evidenceStatusLabels: Record<EvidenceStatus, string> = {
  AVAILABLE: 'Available',
  UNAVAILABLE: 'Unavailable',
  UNKNOWN: 'Unknown',
}

export const componentTypeLabels: Record<ComponentType, string> = {
  CONTROLLER: 'Controller',
  SERVICE: 'Service',
  JOB: 'Job',
}

export const activityLabels: Record<ActivityLevel, string> = { LOW: 'Low', MEDIUM: 'Medium', HIGH: 'High' }

export const runtimeUsageLabels: Record<RuntimeUsage, string> = {
  OBSERVED: 'Observed',
  NOT_OBSERVED: 'Not observed',
  UNAVAILABLE: 'Unavailable',
}

export const riskFactorLabels: Record<RiskFactorKind, string> = {
  DEPENDENCY_IMPACT: 'Dependency impact',
  GIT_ACTIVITY: 'Git activity',
  RUNTIME_USAGE: 'Runtime usage',
  CONFIGURATION: 'Configuration references',
  EXTERNAL_REFERENCE: 'External references',
}

export const relationshipLabels: Record<ImpactRelationship, string> = {
  DIRECT_DEPENDENCY: 'Direct dependency',
  INDIRECT_DEPENDENCY: 'Indirect dependency',
  CONFIGURATION_REFERENCE: 'Configuration reference',
  EXTERNAL_REFERENCE: 'External reference',
}

export const dependencyKindLabels: Record<DependencyKind, string> = {
  CALLS: 'calls',
  IMPORTS: 'imports',
  INJECTS: 'injects',
  CONFIG_REFERENCE: 'config reference',
}

/** The evidence source that supports each kind of impact relationship. */
export const relationshipEvidenceSource: Record<ImpactRelationship, EvidenceSource> = {
  DIRECT_DEPENDENCY: 'STATIC',
  INDIRECT_DEPENDENCY: 'STATIC',
  CONFIGURATION_REFERENCE: 'CONFIGURATION',
  EXTERNAL_REFERENCE: 'EXTERNAL',
}

export const riskRank: Record<RiskLevel, number> = { UNKNOWN: 0, LOW: 1, MEDIUM: 2, HIGH: 3 }

export const riskLevelLabels: Record<RiskLevel, string> = { LOW: 'Low', MEDIUM: 'Medium', HIGH: 'High', UNKNOWN: 'Unknown' }
