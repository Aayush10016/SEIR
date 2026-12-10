export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'UNKNOWN'
export type ChangeType = 'REMOVE' | 'MODIFY' | 'REFACTOR' | 'DEPRECATE' | 'API_CHANGE'
export type EvidenceSource = 'STATIC' | 'GIT' | 'CONFIGURATION' | 'RUNTIME' | 'EXTERNAL'
export type EvidenceStatus = 'AVAILABLE' | 'UNAVAILABLE' | 'UNKNOWN'
export type ComponentType = 'CONTROLLER' | 'SERVICE' | 'JOB'
export type DependencyKind = 'CALLS' | 'IMPORTS' | 'INJECTS' | 'CONFIG_REFERENCE'
export type ActivityLevel = 'LOW' | 'MEDIUM' | 'HIGH'
export type RuntimeUsage = 'OBSERVED' | 'NOT_OBSERVED' | 'UNAVAILABLE'

/** Which evidence sources were available for a repository analysis, and why not if missing. */
export interface EvidenceCoverage {
  source: EvidenceSource
  status: EvidenceStatus
  detail: string
}

export interface Repository {
  id: string
  name: string
  url: string
  branch: string
  branches: string[]
  lastAnalyzedAt: string // ISO 8601
  commitCount: number
  contributorCount: number
  evidenceCoverage: EvidenceCoverage[]
}

export interface Component {
  id: string
  name: string
  path: string
  type: ComponentType
  packageName: string
  /** Baseline risk: the component's assessment for a generic modification. */
  riskLevel: RiskLevel
  dependencyCount: number // components this one depends on
  dependentCount: number // components that depend on this one
  gitActivity: ActivityLevel
  lastModifiedAt: string // ISO 8601
  runtimeUsage: RuntimeUsage
  /** Evidence sources that are not fully available for this component. */
  missingEvidence: EvidenceSource[]
}

/** `sourceId` depends on `targetId`. */
export interface Dependency {
  id: string
  sourceId: string
  targetId: string
  kind: DependencyKind
  /** Where the relationship was found, e.g. a configuration key. */
  location?: string
}

export interface Evidence {
  id: string
  componentId: string
  source: EvidenceSource
  status: EvidenceStatus
  title: string
  summary: string
  details?: string[]
  severity?: Exclude<RiskLevel, 'UNKNOWN'>
  timestamp?: string // ISO 8601
}

export type RiskFactorKind =
  | 'DEPENDENCY_IMPACT'
  | 'GIT_ACTIVITY'
  | 'RUNTIME_USAGE'
  | 'CONFIGURATION'
  | 'EXTERNAL_REFERENCE'

export interface RiskFactor {
  id: string
  kind: RiskFactorKind
  level: RiskLevel
  summary: string
  evidenceIds: string[]
}

export interface Recommendation {
  /** What to do. */
  summary: string
  /** Why the risk level was assigned. */
  reasoning: string
  /** What the evidence cannot tell us. */
  uncertainty: string
  suggestedInvestigation: string[]
}

export interface RiskAssessment {
  id: string
  componentId: string
  changeType: ChangeType
  level: RiskLevel
  /** 0-1. Strength of the evidence supporting the assessment. NOT the probability that the change is safe. */
  confidence: number
  assessedAt: string // ISO 8601
  factors: RiskFactor[]
  recommendation: Recommendation
}

export type ImpactRelationship =
  | 'DIRECT_DEPENDENCY'
  | 'INDIRECT_DEPENDENCY'
  | 'CONFIGURATION_REFERENCE'
  | 'EXTERNAL_REFERENCE'

export interface AffectedComponent {
  componentId: string
  relationship: ImpactRelationship
  impactLevel: RiskLevel
  /** Component ids from the affected component down to the changed one. */
  path: string[]
  /** Where a configuration reference was found. */
  location?: string
  evidenceIds: string[]
}

export interface ExternalReference {
  id: string
  description: string
  evidenceId: string
}

export interface ImpactAnalysis {
  componentId: string
  changeType: ChangeType
  directlyAffected: number
  indirectlyAffected: number
  configurationReferences: number
  externalReferenceCount: number
  affected: AffectedComponent[]
  externalReferences: ExternalReference[]
}

export interface AnalysisOptions {
  /** Always true: dependency extraction and the graph depend on it. */
  staticAnalysis: boolean
  gitHistory: boolean
  configuration: boolean
  runtime: boolean
}

export interface AnalysisRequest {
  repositoryUrl: string
  branch: string
  options: AnalysisOptions
}

export type AnalysisStageStatus =
  | 'COMPLETED'
  | 'RUNNING'
  | 'PENDING'
  | 'UNAVAILABLE'
  | 'NOT_CONFIGURED'
  | 'FAILED'
  | 'SKIPPED' // not run because an earlier stage failed

export interface AnalysisStage {
  key: string
  label: string
  status: AnalysisStageStatus
  detail?: string
}

export type AnalysisState = 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED'

export interface AnalysisStatus {
  id: string
  repositoryId: string
  request: AnalysisRequest
  state: AnalysisState
  startedAt: string // ISO 8601
  completedAt?: string // ISO 8601, set once COMPLETED or FAILED
  stages: AnalysisStage[]
  failureReason?: string
}
