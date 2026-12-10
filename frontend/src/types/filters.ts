import type { ComponentType, RiskLevel, RuntimeUsage } from './domain'

export type EvidenceFilter = 'ALL' | 'COMPLETE' | 'INCOMPLETE'

export interface ComponentFilters {
  search: string
  risk: RiskLevel | 'ALL'
  type: ComponentType | 'ALL'
  /** A package name, or 'ALL'. */
  packageName: string
  changedRecently: boolean
  runtimeUsage: RuntimeUsage | 'ALL'
  evidence: EvidenceFilter
}

export type GraphFilterMode = 'ALL' | 'DIRECT_DEPENDENCIES' | 'DEPENDENTS' | 'INDIRECT_IMPACT'
